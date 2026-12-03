import {hexColor} from './appearanceColors';
import type {SleepPostureId} from './sleepPosture.js';
import {APPEARANCE_REST,AppearanceShuffleBag,sampleHandover,type HandoverFrame,type AppearancePose,type AppearanceVariant} from './appearanceMotion.js';
import {normalizeKeyboardColors,type KeyboardColors} from './keyboardColors';
import {clampRenderScale,renderLayout} from './renderFrame';
import { TapPetEngine, type KeyboardOrientation } from './catEngine';
import { DEFAULT_BUILTIN_CATS, type CatSkinConfig } from './catSkins';
import {resolveKeyByVk,type KeyboardLayoutId,type BubbleInputMode} from './keyboardLayout';
import {HeldInputTracker} from './heldInputTracker';
import type { TapPetEngine3D, CollarColorId } from './catEngine3d';
import type { RenderPerformance } from './motion';
import { catAudio } from './audio';
import {IdleMotionController,type IdleMotionId} from './idleMotion';
import {KeyReactionController,MusicMotionController,prepareMusicPreview,type MusicPreviewId,type MusicMode} from './signalMotion';
import {LifeMotionController,prepareLifePreview,type LifePreviewId} from './lifeMotion';
import type {CompanionCommand} from './companionSession';
import type {CalendarHistory,CalendarAction} from './contextMotion';
import {SocialMotionController,prepareSocialPreview,type SocialPreviewId} from './socialMotion';
import type {SpatialSample} from './spatialMotion.js';
import type { TailKeyMode } from './tailKeys';

export type RenderMode = '2d' | '3d';

/** One active renderer, same event contract. The original canvas remains the hit target. */
export class RendererHost {
  private originalEngine:TapPetEngine|null=null;
  /** 只在 2.5D 真正需要顯示或明確取樣時建立；3D 啟動不配置 Canvas 引擎。 */
  get original():TapPetEngine{
    if(this.originalEngine)return this.originalEngine;
    const create=()=>{
      const e=new TapPetEngine(this.canvas,{...this.options,managedResize:true,idleMotion:this.idleMotion,lifeMotion:this.lifeMotion,socialMotion:this.socialMotion,keyReaction:this.keyReaction,musicMotion:this.musicMotion});
      e.setCatAppearance(this.skin.id,this.skin);e.setKeyboardConfig(this.layout,this.orientation);e.setKeyboardColors(this.keyboardColors);
      e.setRenderScale(this.scale);e.setPerformanceMode(this.performance);e.setFrameRateLimit(this.frameRateLimit);
      if(this.pixelRatioLimit!==undefined)e.setPixelRatioLimit(this.pixelRatioLimit);
      e.setGameActive(this.gameActive);e.setSleepDelay(this.sleepDelay);e.setCollar(this.collar);e.setBell(this.bellColor,this.bellVisible);e.setKinkTail(this.kinkTail);
      e.setTailKeyConfig(this.tailMode,this.tailIds);e.showKeyBubbles=this._show;e.bubbleInputMode=this._bubble;e.setDemoReplayClock(this.demoReplayClock);
      e.setAppearancePose(this.appearancePose);e.setPrivacyMode(this._privacy);e.syncLifePose();e.syncSocialPose();e.syncMotionPose();
      return e;
    };
    this.originalEngine=this._privacy?create():this.idleMotion.preserveDuring(()=>this.keyReaction.preserveHeldDuring(create));
    this.canvas.dataset.renderer2dReady='true';
    if(this.active==='3d')this.schedule2DRelease();
    return this.originalEngine;
  }
  private readonly idleMotion=new IdleMotionController();
  private readonly heldInputs=new HeldInputTracker();
  private readonly lifeMotion=new LifeMotionController();
  private readonly socialMotion=new SocialMotionController();
  private readonly keyReaction=new KeyReactionController();
  private readonly musicMotion=new MusicMotionController();
  private three: TapPetEngine3D | null = null;
  private surface: HTMLCanvasElement | null = null;
  private loading: Promise<TapPetEngine3D> | null = null;
  private generation = 0;
  private releaseTimer:number|null=null;
  private release2DTimer:number|null=null;
  private desired: RenderMode = '2d';
  private active: RenderMode = '2d';
  private running = false;
  private skin: CatSkinConfig = DEFAULT_BUILTIN_CATS[0];
  private appearanceTarget:CatSkinConfig=DEFAULT_BUILTIN_CATS[0];
  private appearanceMode:RenderMode='2d';
  private appearanceReady=false;
  private appearanceModeReady=false;
  private appearancePose:Readonly<AppearancePose>=APPEARANCE_REST;
  private readonly appearanceBag=new AppearanceShuffleBag();
  private appearancePlayed=0;
  private appearancePreviewVariant:AppearanceVariant|null=null;
  private readonly completedAppearanceVariants=new Set<AppearanceVariant>();
  private reservedAppearanceVariant:AppearanceVariant|null=null;
  private appearanceEpoch=0;
  private appearanceTask:Promise<void>|null=null;
  private appearanceFrame=0;
  private appearanceWake:(()=>void)|null=null;
  private readonly reducedAppearance=window.matchMedia('(prefers-reduced-motion: reduce)');
  get appearanceChanging():boolean{return this.appearanceTask!==null;}
  getAppearancePose():Readonly<AppearancePose>{return this.appearancePose;}
  private keyboardColors=normalizeKeyboardColors();
  private layout: KeyboardLayoutId = 'laptop';
  private orientation: KeyboardOrientation = 'cat';
  private scale = 1;
  private performance: RenderPerformance = 'auto';
  private frameRateLimit=60;
  private pixelRatioLimit:number|undefined;
  private gameActive=false;
  private sleepDelay = 28;
  private collar: CollarColorId = 'none';
  private bellColor='#edb938';private bellVisible=true;
  private kinkTail=false;
  private headphones = false;
  private tailMode: TailKeyMode = 'off';
  private tailIds: string[] = [];
  private _show = true;
  private _bubble: BubbleInputMode = 'auto';
  private _privacy = false;
  private demoReplayClock:number|null=null;
  private demoSaved:{tailMode:TailKeyMode;tailIds:string[];game:boolean;headphones:boolean}|null=null;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly options?: { embedded?: boolean; pixelRatioLimit?:number }) {
    this.pixelRatioLimit=options?.pixelRatioLimit;
    canvas.dataset.renderer2dReady='false';
    canvas.dataset.renderMode = '2d';canvas.dataset.appearancePhase='idle';canvas.dataset.appearanceSkin=this.skin.id;canvas.dataset.appearanceChanging='false';canvas.dataset.appearanceBoth='false';canvas.dataset.appearanceActors='1';
    this.reducedAppearance.addEventListener('change',()=>{if(this.reducedAppearance.matches&&this.appearanceChanging)this.finishAppearanceNow();});
    window.addEventListener('resize', () => this.resize());
  }
  get renderMode(): RenderMode { return this.active; }
  /** 不含鍵碼或輸入文字，供雙模式驗收確認動作時間軸。 */
  getIdleMotionPose(){return this.idleMotion.sample();}
  getLifePose(){return this.lifeMotion.sample();}
  getTailDemoKey(){return this.current.getTailDemoKey();}
  tailDemoUsesTail(){return this.current.tailDemoUsesTail();}
  getSocialPose(){return this.socialMotion.sample();}
  getMusicPose(){return this.musicMotion.sample();}
  getKeyReactionPose(){return this.keyReaction.sample();}
  playIdleAction(id:IdleMotionId):boolean{return this.current.playIdleAction(id);}
  /** 僅官網情境使用：真實輸入、手動選項及防窺不應被模擬覆寫。 */
  setDemoControlled(on:boolean):void{
    if(on===!!this.demoSaved)return;
    if(on){this.demoSaved={tailMode:this.tailMode,tailIds:[...this.tailIds],game:this.gameActive,headphones:this.headphones};this.idleMotion.setDemoControlled(true);return;}
    this.resetDemoScene();const saved=this.demoSaved!;this.demoSaved=null;this.idleMotion.setDemoControlled(false);
    this.setTailKeyConfig(saved.tailMode,saved.tailIds);this.setGameActive(saved.game);this.setHeadphones(saved.headphones);
  }
  setDemoReplayClock(now:number|null):void{this.demoReplayClock=now;this.originalEngine?.setDemoReplayClock(now);this.three?.setDemoReplayClock(now);}
  advanceDemoReplay(dt:number,now:number,draw:boolean):void{if(this.demoSaved)this.current.advanceDemoReplay(dt,now,draw);}
  resetDemoScene():void{
    if(!this.demoSaved)return;
    this.resetTransient();this.current.resetDemoInputPose(this.demoReplayClock??performance.now());this.lifeMotion.reset();this.lifeMotion.setCometEnabled(false);this.musicMotion.resetPreview();
    this.setGameActive(false);this.setHeadphones(this.demoSaved.headphones);this.setTailKeyConfig('off',[]);
    this.current.syncLifePose();this.current.syncSocialPose();this.current.syncMotionPose();
  }
  releaseDemoScene():void{
    if(!this.demoSaved)return;
    this.clearHeldInputs();this.idleMotion.interrupt();this.socialMotion.interrupt();
    this.lifeMotion.setDragging(false);this.lifeMotion.setCometEnabled(false);this.lifeMotion.activity('move');
    this.setGameActive(false);this.setMusicMode('off');this.setHeadphones(this.demoSaved.headphones);this.setTailKeyConfig('off',[]);
  }
  playDemoAction(id:IdleMotionId,miss=false):void{if(this.demoSaved&&!this._privacy){this.lifeMotion.activity('move');this.idleMotion.requestDemoAction(id,miss);}}
  prepareDemoLife(id:LifePreviewId|'sleep'):void{if(this.demoSaved&&!this._privacy){prepareLifePreview(this.lifeMotion,id);this.current.syncLifePose();}}
  prepareDemoSleep():void{if(this.demoSaved&&!this._privacy){this.lifeMotion.seekIdleForPreview();this.current.syncLifePose();}}
  requestDemoSleepPosture(id:SleepPostureId):void{if(this.demoSaved&&!this._privacy){this.lifeMotion.requestSleepPostureForDemo(id);this.current.syncLifePose();}}
  prepareDemoSocial(id:SocialPreviewId):void{if(this.demoSaved&&!this._privacy){prepareSocialPreview(this.socialMotion,id);this.current.syncSocialPose();}}
  prepareDemoMusic(id:MusicPreviewId):void{if(this.demoSaved&&!this._privacy){prepareMusicPreview(this.musicMotion,id);this.current.syncMotionPose();}}
  renderSpatialDemo(sample:SpatialSample):void{if(this.demoSaved&&!this._privacy)this.current.renderSpatialDemo(sample);}
  setCompanion(command:CompanionCommand):void{this.idleMotion.setCompanion(command);}
  getCompanionMode(){return this.idleMotion.companionMode;}
  setAiEnabled(enabled:boolean):void{this.idleMotion.setAiEnabled(enabled);}
  reportAi(event:unknown):boolean{if(this._privacy)return false;return this.idleMotion.reportAi(event);}
  clearAi():void{this.idleMotion.clearAi();}
  setKeyboardComet(active:boolean){const e=this.existingCurrent;if(e)e.setKeyboardComet(active);else this.lifeMotion.setCometEnabled(active);}
  setDragging(active:boolean){
    if(active){if(this.appearanceChanging)this.finishAppearanceNow();this.clearHeldInputs();this.idleMotion.interrupt(true);this.socialMotion.interrupt();}
    else if(this.lifeMotion.sample().dragging){this.clearHeldInputs();this.lifeMotion.activity('move');}
    this.current.setDragging(active);this.current.syncLifePose();
  }
  resetTransient(){this.clearHeldInputs();this.lifeMotion.clearTransient();this.musicMotion.clearEnvironment();this.idleMotion.interrupt(true);this.idleMotion.clearAi();this.socialMotion.reset();this.keyReaction.reset();this.existingCurrent?.syncLifePose();this.existingCurrent?.syncMotionPose();}
  configureCalendar(config:unknown,history?:unknown,save?:(h:CalendarHistory)=>void,onAction?:(id:CalendarAction)=>void){this.idleMotion.configureCalendar(config,history,save,onAction);}
  setPowerEnabled(on:boolean){this.idleMotion.setPowerEnabled(on);}
  reportPower(value:unknown){if(!this._privacy)this.idleMotion.reportPower(value);}
  setEnvironmentEnabled(on:boolean){this.musicMotion.setEnvironmentEnabled(on);}
  reportEnvironment(value:unknown){return !this._privacy&&this.musicMotion.reportEnvironment(value);}
  clearEnvironment(){this.musicMotion.clearEnvironment();}
  addOrbitDelta(dx:number,dy:number,height?:number):void{if(this.active==='3d')this.three?.addOrbitDelta(dx,dy,height);}
  resetOrbit():void{if(this.active==='3d')this.three?.resetOrbit();}
  getOrbitView(){return this.active==='3d'?this.three?.getOrbitView()??null:null;}
  setOrbitView(azimuth:number,elevation:number):void{if(this.active==='3d')this.three?.setOrbitView(azimuth,elevation);}
  get showKeyBubbles(): boolean { return this._show; }
  set showKeyBubbles(value: boolean) {
    this._show = value; if(this.originalEngine)this.originalEngine.showKeyBubbles=value;
    if (this.three) this.three.showKeyBubbles = value;
  }
  get bubbleInputMode(): BubbleInputMode { return this._bubble; }
  set bubbleInputMode(value: BubbleInputMode) {
    this._bubble = value; if(this.originalEngine)this.originalEngine.bubbleInputMode=value;
    if (this.three) this.three.bubbleInputMode = value;
  }
  get privacyMode(): boolean { return this._privacy; }
  private get existingCurrent():TapPetEngine|TapPetEngine3D|null{return this.active==='3d'&&this.three?this.three:this.originalEngine;}
  private get current(): TapPetEngine | TapPetEngine3D {return this.existingCurrent??this.original;}
  start(): void { this.running = true;if(this.desired==='3d'&&this.active==='2d'&&!this.originalEngine)return;this.current.start(); }
  stop(): void { this.running = false; if(this.appearanceChanging)this.finishAppearanceNow();this.originalEngine?.stop(); this.three?.stop(); catAudio.setPurrIntensity(0); }
  resize(): void { this.originalEngine?.resize(); this.three?.resize(); }
  getLogicalSize(): {w:number;h:number} { const {width,height}=renderLayout(this.layout);return {w:width,h:height}; }

  private cancel2DRelease():void{
    if(this.release2DTimer!==null){window.clearTimeout(this.release2DTimer);this.release2DTimer=null;}
  }
  private schedule2DRelease():void{
    this.cancel2DRelease();
    if(!this.originalEngine)return;
    this.release2DTimer=window.setTimeout(()=>{
      this.release2DTimer=null;
      if(this.active==='3d'&&this.desired==='3d'&&this.three)this.originalEngine?.setParked(true);
    },8000);
  }
  private cancel3DRelease():void{
    if(this.releaseTimer!==null){window.clearTimeout(this.releaseTimer);this.releaseTimer=null;}
  }
  private release3D():void{
    this.cancel3DRelease();
    const engine=this.three,surface=this.surface;
    this.three=null;this.surface=null;
    // Unlink first: deliberate context loss must not trigger fallback again.
    engine?.dispose();surface?.remove();
  }
  private schedule3DRelease():void{
    this.cancel3DRelease();
    if(!this.three)return;
    this.releaseTimer=window.setTimeout(()=>{
      this.releaseTimer=null;
      if(this.desired==='2d'&&this.active==='2d')this.release3D();
    },8000);
  }

  private async load(): Promise<TapPetEngine3D> {
    if (this.three) return this.three;
    if (!this.loading) this.loading = (async () => {
      const { TapPetEngine3D } = await import('./catEngine3d');
      const surface = document.createElement('canvas');
      surface.dataset.renderer = '3d';
      surface.setAttribute('aria-hidden','true');
      Object.assign(surface.style, { position:'absolute', inset:'0', width:'100%', height:'100%', pointerEvents:'none', visibility:'hidden' });
      this.canvas.insertAdjacentElement('afterend', surface);
      try {
        const create=()=>new TapPetEngine3D(surface,{...this.options,idleMotion:this.idleMotion,lifeMotion:this.lifeMotion,socialMotion:this.socialMotion,keyReaction:this.keyReaction,musicMotion:this.musicMotion});
        const engine=this._privacy?create():this.idleMotion.preserveDuring(()=>this.keyReaction.preserveHeldDuring(create));
        this.surface = surface;
        this.three = engine;
        surface.addEventListener('webglcontextlost', event => {
          event.preventDefault();
          if(this.three!==engine)return;
          this.release3D();this.appearanceMode='2d';this.finishAppearanceNow();
        });
        return engine;
      } catch (e) { surface.remove(); throw e; }
    })();
    try { return await this.loading; } finally { this.loading = null; }
  }

  private async switchRenderModeNow(mode: RenderMode): Promise<RenderMode> {
    if(mode==='3d')this.cancel3DRelease();else this.cancel2DRelease();
    if (mode === this.desired && mode === this.active){if(mode==='2d'&&this.running)this.original.start();return this.active;}
    this.desired = mode;
    const version = ++this.generation;
    if (mode === '3d') {
      try {
        const engine = await this.load();
        if (version !== this.generation) {if(this.desired==='2d')this.schedule3DRelease();return this.active;}
        const configure=()=>{
        this.clearRendererInputs();
        this.originalEngine?.stop();
        engine.setCatSkin(this.skin);engine.setAppearancePose(this.appearancePose);
        engine.setKeyboardConfig(this.layout,this.orientation);
        engine.setKeyboardColors(this.keyboardColors);
        engine.setRenderScale(this.scale);
        engine.setPerformanceMode(this.performance);
        engine.setFrameRateLimit(this.frameRateLimit);
        if(this.pixelRatioLimit!==undefined)engine.setPixelRatioLimit(this.pixelRatioLimit);
        engine.setGameActive(this.gameActive);
        engine.setSleepDelay(this.sleepDelay);
        engine.setCollar(this.collar);engine.setBell(this.bellColor,this.bellVisible);engine.setKinkTail(this.kinkTail);
        engine.setHeadphones(this.headphones);
        engine.setTailKeyConfig(this.tailMode,this.tailIds);
        engine.showKeyBubbles = this._show;
        engine.bubbleInputMode = this._bubble;
        engine.setPrivacyMode(this._privacy);
        engine.resize();
        };
        if(this._privacy)configure();else this.idleMotion.preserveDuring(()=>this.keyReaction.preserveHeldDuring(configure));
        if(!this._privacy&&!this.appearanceChanging){const held=this.heldInputs.snapshot();engine.restoreHeldInputs(held.keys,held.buttons);}
        engine.syncLifePose();engine.syncSocialPose();engine.syncMotionPose();
        this.active = '3d';
        this.canvas.style.opacity = '0';
        if(this.surface) this.surface.style.visibility = 'visible';
        this.canvas.dataset.renderMode = '3d';
        if (this.running) engine.start();
        this.schedule2DRelease();
        return this.active;
      } catch (error) {
        if (version !== this.generation) return this.active;
        console.warn('WebGL 無法初始化，維持 2.5D 模式',error);
        this.desired = '2d';
      }
    }
    const configure2D=()=>{
    this.clearRendererInputs();
    this.three?.stop();
    if (this.surface) this.surface.style.visibility = 'hidden';
    this.cancel2DRelease();this.original.setParked(false);this.original.resize();
    this.canvas.style.opacity = '';
    this.canvas.dataset.renderMode = '2d';
    this.active = '2d';
    catAudio.setPurrIntensity(0);
    this.original.setPrivacyMode(this._privacy);
    };
    if(this._privacy)configure2D();else this.idleMotion.preserveDuring(()=>this.keyReaction.preserveHeldDuring(configure2D));
    if(!this._privacy&&!this.appearanceChanging){const held=this.heldInputs.snapshot();this.original.restoreHeldInputs(held.keys,held.buttons);}
    this.original.syncLifePose();this.original.syncSocialPose();this.original.syncMotionPose();
    if (this.running) this.original.start();
    this.schedule3DRelease();
    return this.active;
  }
  private applyAppearanceSkin(skin:CatSkinConfig):void{
    this.skin=skin;this.originalEngine?.setCatAppearance(skin.id,skin);this.three?.setCatSkin(skin);
    this.canvas.dataset.appearanceSkin=skin.id;
  }
  private publishAppearance(p:Readonly<AppearancePose>):void{
    this.appearancePose=p;this.originalEngine?.setAppearancePose(p);this.three?.setAppearancePose(p);
    this.canvas.dataset.appearancePhase=p.phase;
    if(p.active)this.canvas.dataset.appearanceVariant=p.variant;
    this.canvas.dataset.appearanceTravel=String(p.travel);
  }
  private canAnimateAppearance():boolean{
    return this.running&&!this._privacy&&!document.hidden&&!this.reducedAppearance.matches&&!this.lifeMotion.sample().dragging&&this.lifeMotion.sample().drag<=.015;
  }
  private prepareAppearance():void{
    // Keep physical held-input ownership in the host; release the outgoing pet's paws.
    this.clearRendererInputs();this.idleMotion.interrupt();this.socialMotion.interrupt();
    this.lifeMotion.setDragging(false);this.lifeMotion.activity('move');
    this.current.syncSocialPose();this.current.syncMotionPose();
  }
  private restoreAppearanceInputs():void{
    if(this._privacy||!this.running)return;
    const held=this.heldInputs.snapshot();
    if(held.keys.length||held.buttons.length)this.current.restoreHeldInputs(held.keys,held.buttons);
  }
  private clearAppearancePair():void{
    this.originalEngine?.endAppearanceHandover();this.three?.endAppearanceHandover();
    this.canvas.dataset.appearanceBoth='false';this.canvas.dataset.appearanceActors='1';
    delete this.canvas.dataset.appearanceIncomingSkin;delete this.canvas.dataset.appearanceIncomingTravel;delete this.canvas.dataset.appearanceIncomingShift;
  }
  private publishHandover(frame:HandoverFrame):void{
    this.publishAppearance(frame.outgoing);
    this.current.setAppearanceHandover(frame);
    const d=this.canvas.dataset;d.appearancePhase=frame.phase;d.appearanceBoth=String(frame.bothVisible);
    d.appearanceActors=String(Number(!frame.outgoing.hidden)+Number(!frame.incoming.hidden));
    d.appearanceIncomingTravel=String(frame.incoming.travel);d.appearanceIncomingShift=String(frame.incoming.shift);d.appearanceOutgoingStand=String(frame.outgoing.stand);d.appearanceIncomingStand=String(frame.incoming.stand);
  }
  private playHandover(epoch:number,variant:AppearanceVariant,incoming:CatSkinConfig,random:boolean):Promise<void>{
    // One incoming actor, one desk, one timeline. Neither skin is swapped while both are visible.
    this.current.beginAppearanceHandover(incoming);
    this.canvas.dataset.appearanceIncomingSkin=incoming.id;this.canvas.dataset.appearancePromoted='false';this.canvas.dataset.appearanceTerminalRendered='false';
    const initial=sampleHandover(variant,0),duration=initial.duration;
    return new Promise((resolve,reject)=>{
      let elapsed=0,last=performance.now(),promoted=false;
      const end=()=>{if(this.appearanceWake===end)this.appearanceWake=null;this.appearanceFrame=0;resolve();};
      this.appearanceWake=end;this.publishHandover(initial);
      const tick=(now:number)=>{
        if(epoch!==this.appearanceEpoch){end();return;}
        try{
          elapsed=Math.min(duration,elapsed+Math.min(80,Math.max(0,now-last)));last=now;
          const frame=sampleHandover(variant,elapsed);
          if(!promoted&&frame.outgoing.hidden){
            // Transfer ownership during the incoming walk, not at the idle endpoint.
            this.current.promoteAppearanceIncoming(incoming,frame.incoming);
            this.skin=incoming;
            if(this.active==='2d')this.three?.setCatSkin(incoming);else this.originalEngine?.setCatAppearance(incoming.id,incoming);
            this.canvas.dataset.appearanceSkin=incoming.id;this.clearAppearancePair();
            promoted=true;this.canvas.dataset.appearancePromoted='true';
          }
          if(promoted){
            this.publishAppearance(frame.incoming);
            const d=this.canvas.dataset;d.appearancePhase=frame.phase;d.appearanceActors='1';d.appearanceBoth='false';
            d.appearanceOutgoingStand=String(frame.outgoing.stand);d.appearanceIncomingStand=String(frame.incoming.stand);
            d.appearanceIncomingTravel=String(frame.incoming.travel);d.appearanceIncomingShift=String(frame.incoming.shift);
          }else this.publishHandover(frame);
          if(elapsed>=duration){
            this.current.renderAppearanceTerminal();
            this.canvas.dataset.appearanceTerminalRendered='true';
            if(random)this.reservedAppearanceVariant=null;
            this.completedAppearanceVariants.add(variant);this.appearancePlayed++;
            const d=this.canvas.dataset;d.appearancePlayed=String(this.appearancePlayed);
            d.appearanceLastCompleted=variant;d.appearanceCompletedVariants=[...this.completedAppearanceVariants].join(',');
            end();return;
          }
          this.appearanceFrame=requestAnimationFrame(tick);
        }catch(error){this.appearanceWake=null;this.appearanceFrame=0;reject(error);}
      };
      this.appearanceFrame=requestAnimationFrame(tick);
    });
  }
  /** Coalesce rapid requests. Once a newcomer is visible, its appearance remains fixed
   * until seated; any later choice becomes the next handover rather than recolouring it. */
  private queueAppearance():Promise<void>{
    if(this.appearanceTask)return this.appearanceTask;
    const epoch=++this.appearanceEpoch;
    this.canvas.dataset.appearanceChanging='true';
    const task=Promise.resolve().then(async()=>{
      try{
        while(epoch===this.appearanceEpoch){
          if(this.skin.id===this.appearanceTarget.id&&this.active===this.appearanceMode&&this.desired===this.appearanceMode){
            if(JSON.stringify(this.skin)!==JSON.stringify(this.appearanceTarget))this.applyAppearanceSkin(this.appearanceTarget);
            break;
          }
          const incoming=this.appearanceTarget;
          if(incoming.id!==this.skin.id&&this.canAnimateAppearance()){
            const forced=this.appearancePreviewVariant;this.appearancePreviewVariant=null;
            const variant=forced??this.reservedAppearanceVariant??this.appearanceBag.next();
            if(forced===null)this.reservedAppearanceVariant=variant;
            this.prepareAppearance();
            await this.playHandover(epoch,variant,incoming,forced===null);
            if(epoch!==this.appearanceEpoch)return;
          }
          // A completed animation already owns the live renderer at the ordinary idle pose.
          if(this.skin.id!==incoming.id||JSON.stringify(this.skin)!==JSON.stringify(incoming))this.applyAppearanceSkin(incoming);
          this.clearAppearancePair();if(this.appearancePose!==APPEARANCE_REST)this.publishAppearance(APPEARANCE_REST);
          const requested=this.appearanceMode;
          if(requested!==this.active||this.desired!==requested){
            const actual=await this.switchRenderModeNow(requested);
            if(epoch!==this.appearanceEpoch)return;
            if(this.appearanceMode===requested&&actual!==requested)this.appearanceMode=actual;
          }
        }
      }catch(error){
        console.warn('外觀交接無法完成，回復正常姿態',error);this.canvas.dataset.appearanceError='true';
        if(epoch===this.appearanceEpoch){this.applyAppearanceSkin(this.appearanceTarget);this.appearanceMode=this.active;}
      }finally{
        if(epoch===this.appearanceEpoch){
          this.clearAppearancePair();this.appearanceTask=null;
          if(this.appearancePose!==APPEARANCE_REST)this.publishAppearance(APPEARANCE_REST);
          this.canvas.dataset.appearanceChanging='false';this.restoreAppearanceInputs();
        }
      }
    });
    this.appearanceTask=task;return task;
  }
  /** Hidden, privacy, reduced motion, or WebGL loss: settle immediately, never leave a pet offscreen. */
  private finishAppearanceNow():void{
    ++this.appearanceEpoch;this.appearancePreviewVariant=null;
    if(this.appearanceFrame)cancelAnimationFrame(this.appearanceFrame);
    this.appearanceFrame=0;const wake=this.appearanceWake;this.appearanceWake=null;wake?.();
    this.clearAppearancePair();this.appearanceTask=null;this.publishAppearance(APPEARANCE_REST);
    this.canvas.dataset.appearanceChanging='false';this.applyAppearanceSkin(this.appearanceTarget);
    const requested=this.appearanceMode;
    if(requested!==this.active||this.desired!==requested)void this.switchRenderModeNow(requested).then(actual=>{if(!this.appearanceChanging&&this.appearanceMode===requested&&actual!==requested)this.appearanceMode=actual;});
    else this.restoreAppearanceInputs();
  }
  /** Explicit website preview is independent of the normal shuffle bag. A
   * completed result means the entire real handover ran, not just a click. */
  async previewAppearance(skin:CatSkinConfig,variant:AppearanceVariant):Promise<boolean>{
    if(this.appearanceChanging||!this.canAnimateAppearance()||skin.id===this.skin.id)return false;
    const before=this.appearancePlayed;
    delete this.canvas.dataset.appearanceError;
    this.appearanceTarget=skin;this.appearancePreviewVariant=variant;
    await this.queueAppearance();
    this.appearancePreviewVariant=null;
    return this.appearancePlayed===before+1&&this.canvas.dataset.appearanceLastCompleted===variant;
  }
  setCatAppearance(id:string,skin?:CatSkinConfig|null):void{
    const next=skin??DEFAULT_BUILTIN_CATS.find(s=>s.id===id)??DEFAULT_BUILTIN_CATS[0];
    this.appearanceTarget=next;
    if(!this.appearanceReady){this.appearanceReady=true;this.applyAppearanceSkin(next);return;}
    if(this.appearanceChanging)return;
    if(next.id===this.skin.id||!this.canAnimateAppearance()){
      if(JSON.stringify(this.skin)!==JSON.stringify(next))this.applyAppearanceSkin(next);
      return;
    }
    void this.queueAppearance();
  }
  async setRenderMode(mode:RenderMode):Promise<RenderMode>{
    this.appearanceMode=mode;
    const initial=!this.appearanceModeReady;this.appearanceModeReady=true;
    if(this.appearanceChanging){await this.appearanceTask;return this.active;}
    if(mode===this.active&&this.desired===mode){if(mode==='2d'&&this.running)this.original.start();return this.active;}
    if(initial||!this.appearanceReady||!this.canAnimateAppearance()||mode===this.active||this.lifeMotion.sample().sleep>.001){
      const actual=await this.switchRenderModeNow(mode);
      if(this.appearanceMode===mode&&actual!==mode)this.appearanceMode=actual;
      return actual;
    }
    await this.queueAppearance();return this.active;
  }
  setKeyboardColors(colors:Partial<KeyboardColors>):void{this.keyboardColors=normalizeKeyboardColors(colors);this.originalEngine?.setKeyboardColors(this.keyboardColors);this.three?.setKeyboardColors(this.keyboardColors);}
  setKeyboardConfig(layout:KeyboardLayoutId,orientation:KeyboardOrientation):void {
    const nextLayout=layout==='108'?'108':'laptop';
    if(nextLayout!==this.layout||orientation!==this.orientation)this.clearHeldInputs();
    this.layout=nextLayout; this.orientation=orientation;
    this.originalEngine?.setKeyboardConfig(this.layout,orientation);
    this.three?.setKeyboardConfig(this.layout,orientation);
  }
  setRenderScale(scale:number):void {this.scale=clampRenderScale(scale);this.originalEngine?.setRenderScale(this.scale);this.three?.setRenderScale(this.scale);}
  setFrameRateLimit(fps:number):void{if(this.frameRateLimit===fps)return;this.frameRateLimit=fps;this.originalEngine?.setFrameRateLimit(fps);this.three?.setFrameRateLimit(fps);}
  setPixelRatioLimit(limit:number):void{if(this.pixelRatioLimit===limit)return;this.pixelRatioLimit=limit;this.originalEngine?.setPixelRatioLimit(limit);this.three?.setPixelRatioLimit(limit);}
  setPerformanceMode(mode:RenderPerformance):void { this.performance=mode;this.originalEngine?.setPerformanceMode(mode);this.three?.setPerformanceMode(mode); }
  setGameActive(active:boolean):void{this.gameActive=active;this.originalEngine?.setGameActive(active);this.three?.setGameActive(active);}
  setSleepDelay(seconds:number):void { this.sleepDelay=seconds;this.originalEngine?.setSleepDelay(seconds);this.lifeMotion.setSleepDelay(seconds);this.three?.setSleepDelay(seconds); }
  setKinkTail(active:boolean):void{this.kinkTail=Boolean(active);this.originalEngine?.setKinkTail(this.kinkTail);this.three?.setKinkTail(this.kinkTail);this.canvas.dataset.kinkTail=String(this.kinkTail);}
  setBell(color:string,visible=true):void{this.bellColor=hexColor(color,'#edb938');this.bellVisible=visible;this.originalEngine?.setBell(this.bellColor,visible);this.three?.setBell(this.bellColor,visible);}
  setCollar(color:CollarColorId):void { this.collar=color;this.originalEngine?.setCollar(color);this.three?.setCollar(color); }
  setHeadphones(active:boolean):void {this.headphones=active;const e=this.existingCurrent;if(e)e.setHeadphones(active);else this.musicMotion.setHeadphones(active);}
  setMusicMode(mode:MusicMode):void{const e=this.existingCurrent;if(e)e.setMusicMode(mode);else this.musicMotion.setMode(mode);}
  setTailKeyConfig(mode:TailKeyMode,ids:readonly string[]):void {
    const normalized=[...new Set(ids.map(id=>String(id).trim().toLowerCase()).filter(Boolean))];
    if(mode!==this.tailMode||normalized.length!==this.tailIds.length||normalized.some(id=>!this.tailIds.includes(id)))this.clearHeldInputs();
    this.tailMode=mode;this.tailIds=normalized;this.originalEngine?.setTailKeyConfig(mode,normalized);this.three?.setTailKeyConfig(mode,normalized);
  }
  setPrivacyMode(active:boolean):void { this._privacy=active;this.heldInputs.setPrivacy(active);if(active){this.clearRendererInputs();this.socialMotion.reset();this.idleMotion.clearAi();this.musicMotion.clearEnvironment();}this.originalEngine?.setPrivacyMode(active);this.three?.setPrivacyMode(active);if(active&&!this.originalEngine&&!this.three){this.idleMotion.interrupt(true);this.lifeMotion.reset();this.keyReaction.reset();}if(active&&this.appearanceChanging)this.finishAppearanceNow(); }
  /** 原生安全閘門和閉眼呈現分離；未知焦點只清除輸入，不改動貓咪造型。 */
  setPrivacyPresentation(blocked:boolean,closeEyes:boolean):void{
    if(blocked){
      this.resetTransient();this.originalEngine?.clearSensitiveInputs();this.three?.resetDemoInputPose(performance.now());
      if(this.appearanceChanging)this.finishAppearanceNow();
    }
    this.setPrivacyMode(blocked&&closeEyes);
  }
  private clearRendererInputs():void {this.socialMotion.resetPointer();this.originalEngine?.clearHeldInputs();this.three?.clearHeldInputs();}
  clearHeldInputs():void {this.heldInputs.clear();this.clearRendererInputs();}
  onKeyDown(vk:number,repeat:boolean,imeZhuyin:boolean|null=null):void {
    if(this.lifeMotion.sample().dragging)return;
    if(!this._privacy&&resolveKeyByVk(vk,this.layout)){this.heldInputs.keyDown(vk);if(!repeat)this.idleMotion.noteActivity();}
    if(this.appearanceChanging)return;
    this.socialMotion.cancelTap();this.socialMotion.cancelHeadTap();this.current.onKeyDown(vk,repeat,imeZhuyin);
  }
  onKeyUp(vk:number):void {this.heldInputs.keyUp(vk);if(!this.appearanceChanging)this.current.onKeyUp(vk);}
  onGlobalMouseMove(x:number,y:number):void {if(this.appearanceChanging||this.lifeMotion.sample().dragging)return;this.socialMotion.rawMove(x,y);this.current.onGlobalMouseMove(x,y);}
  onWindowCursor(x:number,y:number,over:boolean,allowTouch=true):void {
    if(this.appearanceChanging||this.lifeMotion.sample().dragging)return;
    const allowed=allowTouch&&!this._privacy&&this.current.canSocialReact();
    const region=allowed?this.current.getSocialTarget(x,y,over):null;
    this.socialMotion.observe(x,y,region,this.demoReplayClock??performance.now(),allowed);
    this.current.onWindowCursor(x,y,over&&allowTouch);
  }
  /** 網頁 3D 左鍵環視的短按：不改變原本拖曳操作。 */
  onLocalPetTap():void {if(this.appearanceChanging)return;this.socialMotion.tap(!this._privacy&&this.current.canSocialReact());}
  cancelPetTap():void {this.socialMotion.finishPointer();}
  onMouseDown(button:string):void {if(this.lifeMotion.sample().dragging)return;if(!this._privacy)this.idleMotion.noteActivity();this.heldInputs.mouseDown(button);if(this.appearanceChanging)return;if(button==='left'&&!this._privacy&&this.current.canSocialReact())this.socialMotion.press(this.demoReplayClock??performance.now());else this.socialMotion.cancelTap();this.current.onMouseDown(button);}
  onMouseUp(button:string,allowPetTap=true):void {this.heldInputs.mouseUp(button);if(this.appearanceChanging||this.lifeMotion.sample().dragging)return;this.current.onMouseUp(button);if(button==='left'){if(allowPetTap)this.socialMotion.release(this.demoReplayClock??performance.now(),!this._privacy&&this.current.canSocialReact());else this.socialMotion.finishPointer();}}
  onMouseWheel():void {if(!this.appearanceChanging&&!this.lifeMotion.sample().dragging)this.current.onMouseWheel();}
  onPrivacyTyping():void {this.current.onPrivacyTyping();}
}

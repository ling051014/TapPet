import {bellPalette,hexColor} from './appearanceColors';
import {STRETCH_SHAPE,sleepCanvasLayout,sleepLeg,sleepLegPoint,sleepTail,sleepCubic,sleepProject,sleepTorsoPoint,type SleepShape,type SleepCanvasLayout} from './sleepPosture.js';
import {handoverTravelBounds,handoverRearLane,handoverGround2D} from './handoverGround.js';
import {CAT_RIG,chestInfluence,solveChestReach,limitChestLean,solveForelimb,limitForepaw,limitCompanionPaw,solveMousePosture} from './catPoseRig.js';
import {sampleScruffPose} from './scruffPose.js';
import {drawScruff2D} from './scruffView2d';
import {felineGaitPlan,sampleFelineFeet,type FelineGaitPlan} from './felineGait.js';
import {tailSegments2D,tailPoint2D,traceTail2D,tailPoseControls,tailControlsPose,fitTailLength,limitTailBend,tailTapControls,wrapTailControls,TAIL_SCREEN_LENGTH} from './tailMotion.js';
import {handoverTailControls} from './handoverForm.js';
import {handoverOutline2D,handoverLegShape2D,traceHandoverOutline2D,traceHandoverLegShape2D,seatedBodyCubics,blendHandoverOutline2D,handoverBodyStation2D,handoverHeadYaw2D,handoverEyeVisibility2D,fitHandoverEye2D,handoverRump2D,handoverEyeWidth2D,traceHandoverHead2D,handoverFootHome2D} from './handoverShape2d.js';
import {APPEARANCE_REST,appearanceFoot,appearanceGroundFoot,appearanceGroundPosition,type AppearancePose,type HandoverFrame} from './appearanceMotion.js';
import { normalizeKeyboardColors, keyboardCapColor, keyboardLegendColor, shadeKeyboardColor, isKeyboardBreathing, keyboardBreathingLevel, keyboardRainbowColor, KEYCAP_RGB_WALL_LOW, KEYCAP_RGB_WALL_HIGH, KEYCAP_TOP_LIGHT,KEYCAP_EDGE_LIGHT,KEYCAP_EDGE_DARK,mouseTheme, type KeyboardColors } from './keyboardColors';
import { dampedStep, frameIntervalMs, FramePacer, DesktopFrameWatchdog, PetStrokeGate, type RenderPerformance } from './motion';
import {TABBY_FLANKS,TABBY_FOREHEAD,traceCoatPatch,traceCattaLeaf,PAW_COAT_BLEND} from './catCoatPatterns';
import {
  KEYBOARD_KEYS_LAPTOP,
  KEYBOARD_KEYS_108,
  getKeyboardLayout,
  type KeySpec,
  type KeyboardLayoutId,
  type BubbleInputMode,
  formatBubbleForVk,
  resolveKeyByVk,
} from './keyboardLayout';
import { catAudio } from './audio';
import { resolveCustomSkin, type CatSkinConfig, type ResolvedSkin } from './catSkins';
import { InteractionBehavior, PAW_MOUSE_ACTIVE_MS, type InteractionKeys } from './interactionBehavior';
import type { PreviewStateId } from './previewStates';
import {isSpatialId,spatialPreview,type SpatialSample} from './spatialMotion.js';
import {drawSpatial2d} from './spatialView2d';
import {DEFAULT_BUILTIN_CATS} from './catSkins';
import {IdleMotionController,IDLE_REST,idlePreviewFrames,preparePlayPreview,preparePropPreview,isHeldProp,type IdleMotionPose,type IdleMotionId} from './idleMotion';
import {LifeMotionController,prepareLifePreview,type LifePose} from './lifeMotion';
import {prepareInputPreview} from './inputScenarios';
import {snowParticle} from './contextMotion';
import {keyboardCometLevel} from './keyboardColors';
import {KeyReactionController,MusicMotionController,prepareKeyReactionPreview,prepareMusicPreview,type MusicMode,type MusicPose,type KeyReactionPose} from './signalMotion';
import {drawMotionGlyph} from './motionGlyph';
import {SocialMotionController,SOCIAL_REST,prepareSocialPreview,type SocialPose,type SocialTarget} from './socialMotion';
import {clampRenderScale,renderLayout,renderViewport,deskProjection,projectDesk,sharedRenderFrame} from './renderFrame';
import { isTailKey, tailDemoKey, type TailKeyMode } from './tailKeys';
import {expressionLidAmount,eyeClosureTarget,eyesFullyClosed,eyeOpeningRatio,closedLidColor} from './eyeClosure';
import {normalizeCollarColor,resolveCollarColor,type CollarColorId} from './collarColors';

export const LOGICAL_W = 420;
export const LOGICAL_H = 440;
export type CatBreed = 'black' | 'ragdoll';
export type KeyboardOrientation = 'cat' | 'viewer';

interface Vec2 {
  x: number;
  y: number;
}

interface KeyboardQuad {
  tl: Vec2;
  tr: Vec2;
  br: Vec2;
  bl: Vec2;
}

interface SmearFrame {
  sx: number;
  sy: number;
  px: number;
  py: number;
  alpha: number;
}

type PawMode = 'idle' | 'curled' | 'poke' | 'mouse' | 'gesture';

interface PawState {
  side: 'left' | 'right';
  shoulderNormY: number; // 沿脊椎的垂直比例（0 為耳尖，1 為身體底部）
  shoulderHalfX: number;
  pos: Vec2;
  vel: Vec2;
  target: Vec2;
  mode: PawMode;
  idleWeight: number;
  curlWeight: number;
  pokeTime: number;
  impactSquash: number;
  lastActiveAt: number;
  smears: SmearFrame[];
}

interface KeyBubble {
  id: number;
  label: string;
  isSpace: boolean;
  // 出現時直接對齊實際鍵帽 X；生命週期內不重新排隊或水平移動。
  readonly x: number;
  readonly y: number;
  rot: number;
  createdAt: number;
  lifetime: number;
}

interface KeyAnim {
  pressed: boolean;
  pressAmount: number;
  lastHitAt: number;
}

// 根據原始影片 0.3 秒畫面測得的貓咪輪廓半寬設定（緊湊、圓潤的坐姿）
// t = 0.0 為耳尖，t = 1.0 為與鍵盤貼齊的身體底部
const BODY_SLICES: Array<{ t: number; hw: number }> = [
  { t: 0.12, hw: 49 }, // 前額與耳根
  { t: 0.21, hw: 56 }, // 眼睛高度
  { t: 0.30, hw: 60 }, // 最寬的圓潤臉頰
  { t: 0.38, hw: 52 }, // 頸部柔和內縮處
  { t: 0.47, hw: 54 }, // 上胸部
  { t: 0.57, hw: 62 }, // 胸部中段
  { t: 0.68, hw: 70 }, // 圓潤腹部
  { t: 0.79, hw: 73 }, // 最寬的柔軟大腿
  { t: 0.90, hw: 69 }, // 大腿下緣曲線
  { t: 0.97, hw: 58 }, // 向內漸縮的身體底部
  { t: 1.00, hw: 46 }, // 舒適的坐姿底端
];

export class TapPetEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private rafId = 0;
  private idleTimer = 0;
  private running = false;
  private lastRenderActivity = -100000;
  private frameTick = (now: number) => this.tickFrame(now);
  private performanceMode: RenderPerformance = 'auto';
  private gameActive=false;
  private readonly framePacer=new FramePacer();
  private readonly frameWatchdog=new DesktopFrameWatchdog();
  private requestFrame():number{return this.frameWatchdog.request(this.frameTick,this.renderInterval,!this.embedded);}
  private renderInterval=1000/60;
  private frameRateLimit=60;
  private readonly petStroke = new PetStrokeGate();
  private lastTime = 0;
  private elapsed = 0;
  private previewNow:number|null=null;
  private inputNow():number{return this.previewNow??performance.now();}

  public showKeyBubbles = true;
  public bubbleInputMode: BubbleInputMode = 'auto';
  public privacyMode = false;
  public catBreed: CatBreed = 'black';
  public customSkin: ResolvedSkin | null = null;
  public keyboardLayout: KeyboardLayoutId = 'laptop';
  public keyboardOrientation: KeyboardOrientation = 'cat';
  private renderScale = 1.0;
  private collarColor:CollarColorId='none';
  private bellColor='#edb938';private bellVisible=true;
  public setBell(color:string,visible=true):void{const next=hexColor(color,'#edb938');if(next===this.bellColor&&visible===this.bellVisible)return;this.bellColor=next;this.bellVisible=visible;this.appearancePartner?.setBell(next,visible);this.wakeRender();}
  private kinkTail=false;
  public setKinkTail(active:boolean):void{const next=Boolean(active);if(next===this.kinkTail)return;this.kinkTail=next;this.appearancePartner?.setKinkTail(next);this.wakeRender();}
  public setCollar(color:CollarColorId):void{
    const next=normalizeCollarColor(color);if(next===this.collarColor)return;
    this.collarColor=next;this.appearancePartner?.setCollar(next);this.wakeRender();
  }
  private embedded = false;
  private pixelRatioLimit=Infinity;
  private readonly interaction = new InteractionBehavior();
  private readonly idleMotion:IdleMotionController;
  private idlePose:Readonly<IdleMotionPose>=IDLE_REST;
  private readonly keyReaction:KeyReactionController;
  private readonly musicMotion:MusicMotionController;
  private keyReactionPose:KeyReactionPose;
  private musicPose:MusicPose;
  public syncMotionPose():void{this.idlePose=this.idleMotion.sample();this.keyReactionPose=this.keyReaction.sample();this.musicPose=this.musicMotion.sample();}
  public setHeadphones(active:boolean):void{this.musicMotion.setHeadphones(active);this.wakeRender();}
  public setMusicMode(mode:MusicMode):void{this.musicMotion.setMode(mode);this.wakeRender();}
  public playIdleAction(id:IdleMotionId):boolean{if(this.privacyMode||this.musicMotion.sample().mode!=='off')return false;this.lifeMotion.activity('move');this.idleMotion.requestAction(id);this.wakeRender();return true;}
  private readonly lifeMotion:LifeMotionController;
  private readonly socialMotion:SocialMotionController;
  private socialPose:Readonly<SocialPose>=SOCIAL_REST;
  public syncSocialPose():void{this.socialPose=this.socialMotion.sample();}
  public canSocialReact():boolean{return !this.privacyMode&&this.interaction.snapshot().pressedKeys===0&&this.lifeMotion.sample().phase==='awake';}
  public getSocialTarget(relX:number,relY:number,overCat:boolean):SocialTarget{
    const x=relX*this.logicalW,y=relY*this.logicalH;
    if(relX<0||relX>1||relY<0||relY>1)return null;
    const h=this.spinePoint(.24,0),a=this.headTilt;
    const face=(dy:number)=>{const q=this.projectHeadSurface(this.faceTurnX*.72,dy,12);return {x:h.x+q.x*Math.cos(a)-q.y*Math.sin(a),y:h.y+q.x*Math.sin(a)+q.y*Math.cos(a)};};
    const nose=face(12),chin=face(33);
    if(Math.hypot(x-nose.x,y-nose.y)<10)return 'nose';
    if(Math.hypot(x-chin.x,y-chin.y)<16)return 'chin';
    if(overCat&&Math.hypot((x-h.x)/65,(y-h.y)/57)<1)return 'head';
    if(!this.tailHeld.size){const segments=tailSegments2D(this.getTailPose(),this.kinkTail?1:0);for(let i=6;i<=16;i++){
      const q=tailPoint2D(segments,i/16);if(Math.hypot(x-q.x,y-q.y)<12&&Math.abs(x-this.catCenterX)>60)return 'tail';}}
    return overCat?'body':null;
  }
  private lifePose:LifePose;
  private lastLifeSlam=0;
  /** 切換模式僅採樣，不推進共用時計或重新觸發動作。 */
  public syncLifePose():void{
    this.lifePose=this.lifeMotion.sample();this.sleepPose=this.lifePose.sleep;
    this.sleepiness=Math.max(this.lifePose.sleep,this.lifePose.drowsy*.2);
    this.typingEnergy=this.lifePose.typing;this.lastLifeSlam=this.lifePose.slamSerial;
  }
  private privacyClose = 0;
  private privacyTypingAt = -10000;
  private lastDt = 1 / 60;

  public setPrivacyMode(active: boolean): void {
    if (active !== this.privacyMode) this.wakeRender();
    this.privacyMode = active;
    if (active) {
      this.idleMotion.interrupt(true);this.idlePose=IDLE_REST;
      this.lifeMotion.reset();this.syncLifePose();this.socialMotion.reset();this.syncSocialPose();this.keyReaction.reset();this.syncMotionPose();
      this.interaction.reset();
      this.tailHeld.clear();
      this.tailPressWeight=0;
      this.heldKeys = { left: null, right: null, hind: null };
      this.leftPaw.mode = 'idle';
      this.rightPaw.mode = 'idle';
      this.bubbles.length = 0;
      for (const anim of this.keyAnims.values()) {
        anim.pressed = false;
        anim.pressAmount = 0;
      }
    }
  }

  /** 清除真實輸入的殘留畫面；不強制閉眼，也不變更模型。 */
  public clearSensitiveInputs():void{
    this.clearHeldInputs();this.resetDemoInputPose(this.inputNow());
    for(const anim of this.keyAnims.values()){anim.pressed=false;anim.pressAmount=0;}
    this.wakeRender();
  }

  public onPrivacyTyping(): void {
    this.wakeRender();
    this.privacyTypingAt = this.inputNow();
  }

  public setRenderScale(scale: number): void {
    this.wakeRender();
    this.renderScale=clampRenderScale(scale);
  }

  public getLogicalSize(): { w: number; h: number } {
    return { w: this.logicalW, h: this.logicalH };
  }

  private syncLayoutPositions(): void {
    this.mouseSeat={x:0,y:0};
    const m=renderLayout(this.keyboardLayout);
    this.logicalW=m.width;this.logicalH=m.height;
    this.kbCenterX=m.kbX;this.kbCenterY=m.kbY;this.kbWidth=m.kbW;this.kbHeight=m.kbH;this.kbTiltRad=0;
    if (this.keyboardLayout === '108') {
      this.catCenterX = 278;
      // 原坐姿不變，鍵盤略往前移，留給靜止前爪自然放置的空間。
      this.catTopY = 66;
      this.catBaseY = 292;
      this.mouseBaseX = 46;
      this.mouseBaseY = 360;
    } else {
      this.catCenterX = 217;
      // 保留 420×440 桌寵尺寸，筆電鍵盤採較寬的六排緊湊配列。
      this.catTopY = 76;
      this.catBaseY = 302;
      this.mouseBaseX = 42;
      this.mouseBaseY = 358;
    }
  }

  private appearancePose:Readonly<AppearancePose>=APPEARANCE_REST;
  private appearanceGroundX=0;
  private appearanceGroundY=0;
  private appearanceRearLane=0;
  private appearanceGroundLeft=1.6;
  private appearanceGroundRight=1.6;
  private appearanceGaitPlan:FelineGaitPlan|null=null;
  private appearancePartner:TapPetEngine|null=null;
  private appearanceBlendLayers:[HTMLCanvasElement,HTMLCanvasElement]|null=null;
  public renderAppearanceTerminal():void{this.render();}
  private appearanceActor=false;
  public beginAppearanceHandover(skin:CatSkinConfig):void{
    this.endAppearanceHandover();
    const partner=new TapPetEngine(document.createElement('canvas'),{embedded:true,snapshot:true,pixelRatioLimit:1});
    partner.appearanceActor=true;
    partner.idleMotion.reset(false);
    partner.setKeyboardConfig(this.keyboardLayout,this.keyboardOrientation);
    partner.setCatAppearance(skin.id,skin);partner.setCollar(this.collarColor);partner.setBell(this.bellColor,this.bellVisible);partner.setKinkTail(this.kinkTail);
    partner.setHeadphones(this.musicPose.headphones>.5);
    partner.appearancePose={...APPEARANCE_REST,active:true,hidden:true};
    partner.resetAppearanceInput();partner.syncLifePose();
    this.appearancePartner=partner;
  }
  public setAppearanceHandover(frame:HandoverFrame):void{
    if(!this.appearancePartner)throw Error('換場尚未建立第二角色');
    this.appearancePartner.appearancePose=frame.incoming;
    this.setAppearancePose(frame.outgoing);
  }
  public promoteAppearanceIncoming(skin:CatSkinConfig,p:Readonly<AppearancePose>):void{
    const incoming=this.appearancePartner;if(!incoming)throw Error('缺少接班角色');
    this.lifeMotion.adoptHandoverActor(incoming.lifeMotion);this.syncLifePose();
    for(const key of ['eyeLookX','eyeLookY','faceTurnX','headTilt','headYaw','headPitch','spineLean','typingHunch','typingSway','typingSwayVel','strikeRock','strikeRockVel','bodyBob','huntIntensity','sleepiness','sleepPose','squintAmount','earTwitchLeft','earTwitchRight','petEnergy','petHeadEnergy','petBodyEnergy','typingEnergy','cursorRelX','cursorRelY'] as const)this[key]=incoming[key];
    this.leftPaw={...incoming.leftPaw,pos:{...incoming.leftPaw.pos},vel:{...incoming.leftPaw.vel},target:{...incoming.leftPaw.target},smears:[]};
    this.rightPaw={...incoming.rightPaw,pos:{...incoming.rightPaw.pos},vel:{...incoming.rightPaw.vel},target:{...incoming.rightPaw.target},smears:[]};
    this.appearanceGroundX=incoming.appearanceGroundX;this.appearanceGroundY=incoming.appearanceGroundY;this.appearanceRearLane=incoming.appearanceRearLane;
    this.setCatAppearance(skin.id,skin);this.endAppearanceHandover();this.setAppearancePose(p);
  }
  public endAppearanceHandover():void{this.appearancePartner?.stop();this.appearancePartner=null;}

  public setAppearancePose(p:Readonly<AppearancePose>):void{this.appearancePose=p;this.wakeRender();}
  public resetAppearanceInput():void{
    const now=this.inputNow();this.interaction.resetTimeline(now);this.petStroke.reset();this.cursorOverCat=false;
    this.petEnergy=this.petHeadEnergy=this.petBodyEnergy=this.squintAmount=this.huntIntensity=0;
    this.lastAnyKeyAt=this.lastMouseMoveAt=now-100000;this.lastPetCursorX=this.lastPetCursorY=null;
    this.tailPressWeight=0;this.bubbles.length=0;this.petSparkles.length=0;
    this.reachOffset={x:0,y:0};this.applyMouseSeat(0,0);
  }
  private spatialSkin:CatSkinConfig=DEFAULT_BUILTIN_CATS[0];
  public setCatAppearance(breedId: string, skin?: CatSkinConfig | null): void {
    this.spatialSkin=skin??DEFAULT_BUILTIN_CATS.find(x=>x.id===breedId)??DEFAULT_BUILTIN_CATS[0];
    this.wakeRender();
    if ((breedId === 'black' || breedId === 'ragdoll') && (!skin || skin.builtin)) {
      this.catBreed = breedId;
      this.customSkin = null;
    } else if (skin) {
      this.catBreed = 'black';
      this.customSkin = resolveCustomSkin(skin);
    } else {
      this.catBreed = 'black';
      this.customSkin = null;
    }
    this.syncLayoutPositions();
  }

  private keyboardColors=normalizeKeyboardColors();
  private keyLayoutCacheKey='';
  private keyFootprints=new Map<KeySpec,KeyboardQuad>();
  private keyOrderCache:KeySpec[]=[];
  private idleCapGeometries=new Map<KeyboardQuad,ReturnType<TapPetEngine['computeKeycapGeometry']>>();
  private legendMetrics=new Map<string,{width:number;inkHeight:number}>();
  private rgbSidePaths=new WeakMap<KeyboardQuad,{lower:KeyboardQuad;paths:Path2D[]}>();
  private gradientCache=new WeakMap<CanvasRenderingContext2D,Map<string,CanvasGradient>>();
  private fixedGradient(ctx:CanvasRenderingContext2D,x0:number,y0:number,x1:number,y1:number,stops:readonly (readonly [number,string])[]):CanvasGradient{
    let cache=this.gradientCache.get(ctx);if(!cache){cache=new Map();this.gradientCache.set(ctx,cache);}
    const m=ctx.getTransform(),key=JSON.stringify([x0,y0,x1,y1,stops,m.a,m.b,m.c,m.d,m.e,m.f]);
    const old=cache.get(key);if(old)return old;
    const gradient=ctx.createLinearGradient(x0,y0,x1,y1);for(const [at,color] of stops)gradient.addColorStop(at,color);
    if(cache.size>=512)cache.clear();cache.set(key,gradient);return gradient;
  }
  private idleKeyboardCache:{key:string;canvas:HTMLCanvasElement}|null=null;
  private chassisCache:{key:string;canvas:HTMLCanvasElement;left:number;top:number;scale:number}|null=null;
  public setKeyboardColors(colors:Partial<KeyboardColors>):void{this.keyboardColors=normalizeKeyboardColors(colors);this.wakeRender();}
  /** 以實際 2D 鍵盤繪圖產生配色縮圖。 */
  public captureKeyboardPreview(colors:Partial<KeyboardColors>,phase=1.4):string{
    this.setKeyboardConfig('laptop','viewer');this.setKeyboardColors(colors);
    const image=document.createElement('canvas');image.width=320;image.height=96;
    const ctx=image.getContext('2d')!;
    // 以正式曲面渲染鍵鼠組合，維持既有縮圖尺寸及選單排列。
    const fit=Math.min(1,(image.width-12)/this.logicalW,(image.height-8)/106);
    ctx.translate(image.width/2,image.height/2);ctx.scale(fit,fit);
    ctx.translate(-this.logicalW/2,-this.kbCenterY);
    const previous=this.elapsed;
    if(isKeyboardBreathing(this.keyboardColors))this.elapsed=phase;
    this.drawMiniMouse(ctx);this.drawKeyboard(ctx);this.elapsed=previous;
    return image.toDataURL('image/png');
  }
  /** 從正式 2D 畫法裁切頭像，而不是使用 emoji 或另一套插畫。 */
  public captureHeadAvatar():string{
    const portrait=document.createElement('canvas');portrait.width=192;portrait.height=192;
    const ctx=portrait.getContext('2d')!;const head=this.spinePoint(.24,0);
    ctx.scale(192/148,192/148);ctx.translate(74-head.x,67-head.y);
    this.drawCatBody(ctx,0,0);ctx.setTransform(1,0,0,1,0,0);ctx.globalCompositeOperation='destination-in';
    const mask=ctx.createLinearGradient(0,0,0,192);mask.addColorStop(0,'#fff');mask.addColorStop(.72,'#fff');mask.addColorStop(1,'rgba(255,255,255,0)');ctx.fillStyle=mask;ctx.fillRect(0,0,192,192);
    return portrait.toDataURL('image/png');
  }
  public setKeyboardConfig(layout: KeyboardLayoutId, orientation: KeyboardOrientation): void {
    const nextLayout: KeyboardLayoutId = layout === '108' ? '108' : 'laptop';
    const nextOrientation: KeyboardOrientation = orientation === 'viewer' ? 'viewer' : 'cat';
    const layoutChanged = this.keyboardLayout !== nextLayout;
    const orientationChanged = this.keyboardOrientation !== nextOrientation;
    this.keyboardLayout = nextLayout;
    this.keyboardOrientation = nextOrientation;
    if (layoutChanged || orientationChanged) {
      this.clearHeldInputs();
      this.wakeRender();
    }
    // 變更配置或視角時，舊氣泡的位置已不再對應現有鍵帽。
    if (layoutChanged || orientationChanged) this.bubbles.length = 0;

    this.syncLayoutPositions();

    if (layoutChanged) {
      this.leftPaw.pos = { x: this.catCenterX - 18, y: this.catBaseY };
      this.leftPaw.target = { x: this.catCenterX - 18, y: this.catBaseY };
      this.rightPaw.pos = { x: this.catCenterX + 18, y: this.catBaseY };
      this.rightPaw.target = { x: this.catCenterX + 18, y: this.catBaseY };
    }
  }

  // 動態邏輯尺寸（筆電鍵盤為 420×440；全108鍵為 540×456）
  private logicalW = 420;
  private logicalH = 440;
  private catCenterX = 217;
  private catTopY = 76;
  private catBaseY = 302;
  private readonly catHeight = CAT_RIG.bodyHeight2D;
  private reachOffset:Vec2={x:0,y:0};
  private mouseSeat:Vec2={x:0,y:0};
  private applyMouseSeat(x:number,y:number):void{
    this.mouseSeat={x,y};
    this.catCenterX=(this.keyboardLayout==='108'?278:217)+x;
    this.catTopY=(this.keyboardLayout==='108'?66:76)+y;
    this.catBaseY=this.catTopY+this.catHeight;
  }

  // 坐在貓咪下方的機械鍵盤底座
  private kbCenterX = 241;
  private kbCenterY = 370;
  private kbWidth = 306;
  private kbHeight = 90;
  private kbTiltRad = 0;

  // 鍵盤左側、依實際比例繪製的白色橢圓滑鼠
  private mouseBaseX = 42;
  private mouseBaseY = 358;
  private mouseOffsetX = 0;
  private mouseOffsetY = 0;
  private mouseTargetOffsetX = 0;
  private mouseTargetOffsetY = 0;
  private mouseLeftDown = false;
  private mouseRightDown = false;
  private mouseMiddleDown = false;
  private mouseLeftPress = 0;
  private mouseRightPress = 0;
  private mouseMiddlePress = 0;
  private mouseScrollFlash = 0;
  private lastMouseMoveAt = -10000;
  // 游標追蹤、即時眼球追視與 2.5D 頭部轉向
  private cursorRelX = 0.5;
  private cursorRelY = 0.5;
  private cursorOverCat = false;
  private eyeLookX = 0;
  private eyeLookY = 0;
  private faceTurnX = 0;

  // 脊椎剪切變形狀態（依量測所得的柔軟脊椎，模擬打字時身體及頭部搖擺）
  private spineLean = 0;    // -1 為伸向滑鼠（頭部向左偏移 46px，臀部保持固定），最大值為 +1
  private headTilt = 0;
  private typingHunch = 0;  // 0～1，打字時頭部稍微下壓、背部略為拱起
  private typingSway = 0;   // -1～+1，打字時軀幹與頭部活潑的左右搖擺
  private typingSwayVel = 0;
  private typingGroovePhase = 0;
  private lastKeyBias = 0;
  private strikeRock = 0;
  private strikeRockVel = 0;
  private bodyBob = 0;
  private kbBounce = 0;

  // 眨眼、撫摸、耳朵微動與打字節奏


  private lastPetCursorX: number | null = null;
  private lastPetCursorY: number | null = null;
  private petEnergy = 0;
  private squintAmount = 0;
  private earTwitchLeft = 0;
  private earTwitchRight = 0;
  private typingEnergy = 0;
  private lastAnyKeyAt = -10000;

  // 跨鍵鼠操作共用的行為狀態；不影響現有鍵盤及滑鼠繪製。
  private huntIntensity = 0;
  private sleepiness = 0;
  private sleepPose = 0;
  private get stretchRigWeight():number{return this.appearancePose.active||this.privacyMode||this.lifePose.drag>.015||this.sleepPose>.001?0:this.idlePose.stretch;}
  private get restRigWeight():number{return this.appearancePose.active?0:Math.max(this.sleepPose,this.stretchRigWeight);}
  private get restRigShape():Readonly<SleepShape>{return this.stretchRigWeight>0?STRETCH_SHAPE:this.lifePose.sleepPosture.shape;}
  private sleepLayoutShape:Readonly<SleepShape>|null=null;
  private sleepLayoutCache:SleepCanvasLayout|null=null;
  private getSleepLayout():SleepCanvasLayout{
    const p=this.restRigShape;
    if(this.sleepLayoutShape!==p||!this.sleepLayoutCache){this.sleepLayoutShape=p;this.sleepLayoutCache=sleepCanvasLayout(p);}
    return this.sleepLayoutCache;
  }
  private headYaw = 0;
  private headPitch = 0;
  private heldKeys: InteractionKeys = { left: null, right: null, hind: null };
  private hindFootPos: Vec2 = { x: 0, y: 0 };
  private hindFootVel: Vec2 = { x: 0, y: 0 };
  private hindFootTarget: Vec2 = { x: 0, y: 0 };
  private hindFootAlpha = 0;
  private tailKeyMode: TailKeyMode = 'off';
  private tailKeyIds = new Set<string>();
  private tailHeld = new Map<number,KeySpec>();
  private tailPressTarget: Vec2 = {x:0,y:0};
  private tailPressPos: Vec2 = {x:0,y:0};
  private tailPressVel: Vec2 = {x:0,y:0};
  private tailPressWeight = 0;

  public setTailKeyConfig(mode:TailKeyMode,ids:readonly string[]):void {
    const normalized = new Set(ids.map(x=>x.trim().toLowerCase()).filter(Boolean));
    if(mode===this.tailKeyMode && normalized.size===this.tailKeyIds.size && [...normalized].every(x=>this.tailKeyIds.has(x)))return;
    this.clearHeldInputs();this.tailKeyMode=mode;this.tailKeyIds=normalized;
  }
  private petHeadEnergy = 0;
  private petBodyEnergy = 0;
  private lastPetSparkleAt = -100000;
  private petSparkles: Array<{ x: number; y: number; age: number; life: number; radius: number }> = [];

  // 貓爪
  private leftPaw: PawState;
  private rightPaw: PawState;

  // 按鍵與浮動氣泡
  private keyAnims = new Map<string, KeyAnim>();
  private bubbles: KeyBubble[] = [];
  private nextBubbleId = 1;

  constructor(canvas: HTMLCanvasElement, options?: { embedded?: boolean; snapshot?: boolean; managedResize?:boolean; pixelRatioLimit?:number; idleMotion?:IdleMotionController;lifeMotion?:LifeMotionController;socialMotion?:SocialMotionController;keyReaction?:KeyReactionController;musicMotion?:MusicMotionController }) {
    this.canvas = canvas;
    this.idleMotion=options?.idleMotion??new IdleMotionController();
    this.lifeMotion=options?.lifeMotion??new LifeMotionController();this.lifePose=this.lifeMotion.sample();
    this.keyReaction=options?.keyReaction??new KeyReactionController();this.musicMotion=options?.musicMotion??new MusicMotionController();
    this.keyReactionPose=this.keyReaction.sample();this.musicPose=this.musicMotion.sample();
    this.socialMotion=options?.socialMotion??new SocialMotionController();
    this.embedded = Boolean(options?.embedded);
    this.pixelRatioLimit=options?.pixelRatioLimit??Infinity;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Could not initialize 2D canvas context');
    this.ctx = ctx;
    this.interaction.begin(performance.now());

    for (const k of KEYBOARD_KEYS_LAPTOP) {
      this.keyAnims.set(k.id, { pressed: false, pressAmount: 0, lastHitAt: -10000 });
    }
    for (const k of KEYBOARD_KEYS_108) {
      if (!this.keyAnims.has(k.id)) {
        this.keyAnims.set(k.id, { pressed: false, pressAmount: 0, lastHitAt: -10000 });
      }
    }

    this.leftPaw = {
      side: 'left',
      shoulderNormY: 0.50,
      shoulderHalfX: -32,
      pos: { x: this.catCenterX - 18, y: this.catBaseY },
      vel: { x: 0, y: 0 },
      target: { x: this.catCenterX - 18, y: this.catBaseY },
      mode: 'idle',
      idleWeight: 1,
      curlWeight: 0,
      pokeTime: 1,
      impactSquash: 0,
      lastActiveAt: -10000,
      smears: [],
    };

    this.rightPaw = {
      side: 'right',
      shoulderNormY: 0.50,
      shoulderHalfX: 32,
      pos: { x: this.catCenterX + 18, y: this.catBaseY },
      vel: { x: 0, y: 0 },
      target: { x: this.catCenterX + 18, y: this.catBaseY },
      mode: 'idle',
      idleWeight: 1,
      curlWeight: 0,
      pokeTime: 1,
      impactSquash: 0,
      lastActiveAt: -10000,
      smears: [],
    };

    this.resize();
    if (!options?.snapshot) {
      if(!options?.managedResize)window.addEventListener('resize', () => this.resize());
      document.fonts?.ready.then(()=>{this.legendMetrics.clear();this.idleKeyboardCache=null;});
    }
  }

  private parked=false;
  /** 3D 使用中回收隱藏 Canvas 的像素緩衝與可重建快取，保留狀態控制器及事件介面。 */
  public setParked(parked:boolean):void{
    if(this.parked===parked)return;
    this.parked=parked;this.canvas.dataset.renderer2dParked=String(parked);
    if(!parked){this.resize();return;}
    this.stop();this.endAppearanceHandover();
    if(this.idleKeyboardCache){this.idleKeyboardCache.canvas.width=1;this.idleKeyboardCache.canvas.height=1;}
    if(this.chassisCache){this.chassisCache.canvas.width=1;this.chassisCache.canvas.height=1;}
    this.idleKeyboardCache=null;this.chassisCache=null;this.gradientCache=new WeakMap();this.rgbSidePaths=new WeakMap();
    this.keyLayoutCacheKey='';this.keyFootprints.clear();this.keyOrderCache=[];this.idleCapGeometries.clear();this.legendMetrics.clear();this.sleepLayoutShape=null;this.sleepLayoutCache=null;
    this.canvas.width=1;this.canvas.height=1;
  }
  public resize(): void {
    if(this.parked)return;
    const dpr = Math.min(this.pixelRatioLimit,Math.max(window.devicePixelRatio || 1,1));
    const {w:cssW,h:cssH}=renderViewport(this.canvas,this.embedded);
    const w=Math.round(cssW*dpr),h=Math.round(cssH*dpr);
    if(this.canvas.width!==w)this.canvas.width=w;
    if(this.canvas.height!==h)this.canvas.height=h;
  }

  public setDragging(active:boolean):void{this.lifeMotion.setDragging(active);this.wakeRender();}
  public setKeyboardComet(active:boolean):void{this.lifeMotion.setCometEnabled(active);this.wakeRender();}
  public setFrameRateLimit(fps:number):void{if(this.frameRateLimit===fps)return;this.frameRateLimit=fps;this.wakeRender();}
  public setPixelRatioLimit(limit:number):void{if(this.pixelRatioLimit===limit)return;this.pixelRatioLimit=limit;this.resize();this.wakeRender();}
  public setPerformanceMode(mode: RenderPerformance): void {
    this.performanceMode=mode==='smooth'?'smooth':'auto';
    this.wakeRender();
  }

  public setGameActive(active:boolean):void{
    if(this.gameActive===active)return;
    this.gameActive=active;this.wakeRender();
  }

  public setSleepDelay(seconds: number): void {
    this.interaction.setSleepDelay(seconds);this.lifeMotion.setSleepDelay(seconds);
    this.wakeRender();
  }

  private wakeRender(): void {
    this.lastRenderActivity=performance.now();
    this.renderInterval=frameIntervalMs(0,false,true,this.performanceMode,this.gameActive,this.frameRateLimit);
    if (this.running && this.idleTimer) {
      window.clearTimeout(this.idleTimer);
      this.idleTimer = 0;
      this.rafId = this.requestFrame();
    }
  }

  private tickFrame(now: number): void {
    this.rafId = 0;
    if(!this.running)return;
    if(!this.framePacer.ready(now,this.renderInterval)){
      this.rafId=this.requestFrame();return;
    }
    const dt = Math.min(0.2, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    // 閒置降頻也要保持物理穩定，且不能讓睡眠時間變慢。
    const count = Math.max(1, Math.ceil(dt / 0.05));
    for (let i = 0; i < count; i++) this.update(dt / count, now - dt * 1000 * (count - i - 1) / count);
    if(this.appearancePartner){const partner=this.appearancePartner;if(partner.keyboardLayout!==this.keyboardLayout||partner.keyboardOrientation!==this.keyboardOrientation)partner.setKeyboardConfig(this.keyboardLayout,this.keyboardOrientation);for(let i=0;i<count;i++)partner.update(dt/count,now-dt*1000*(count-i-1)/count);}
    this.render();
    const busy = this.lifePose.dragging || this.lifePose.drag>.015 || this.appearancePose.active || this.interaction.snapshot().pressedKeys > 0 || this.mouseLeftDown || this.mouseRightDown ||
      this.mouseMiddleDown || this.bubbles.length > 0 ||
      this.lifePose.sleepPosture.transitioning || this.idleMotion.active || this.socialMotion.active || this.keyReaction.active || (this.musicPose.weight>.01&&this.sleepPose<.98) || Math.abs(this.lifePose.dreamTwitch)>.01 || this.lifePose.anger>.01 || this.lifePose.blinkActive || this.lifePose.startleWake>.001 || this.lifePose.phase==='wake' || this.lifePose.phase==='doze' || this.petSparkles.length > 0 || this.huntIntensity > 0.03 || this.petEnergy > 0.04 ||
      (this.sleepPose > 0.001 && this.sleepPose < 0.999);
    this.renderInterval=frameIntervalMs(now-this.lastRenderActivity,this.sleepPose>.98,busy,this.performanceMode,this.gameActive,this.frameRateLimit);
    const wait=Math.max(0,this.renderInterval-17-(performance.now()-now));
    if(wait<=1)this.rafId=this.requestFrame();
    else this.idleTimer=window.setTimeout(()=>{
      this.idleTimer=0;
      if(this.running)this.rafId=this.requestFrame();
    },wait);
  }

  /** 官網時間軸跳轉：停止 RAF 後以真實控制器重播選定情境。 */
  setDemoReplayClock(now:number|null):void{this.previewNow=now;}
  advanceDemoReplay(dt:number,now:number,draw:boolean):void{this.previewNow=now;this.update(dt,now);if(draw)this.render();}
  resetDemoInputPose(now:number):void{
    this.interaction.resetTimeline(now);this.petStroke.reset();this.cursorOverCat=false;this.cursorRelX=this.cursorRelY=.5;
    this.petEnergy=this.petHeadEnergy=this.petBodyEnergy=this.squintAmount=this.huntIntensity=0;
    this.lastAnyKeyAt=this.lastMouseMoveAt=this.lastPetSparkleAt=now-100000;this.lastPetCursorX=this.lastPetCursorY=null;
    this.mouseLeftPress=this.mouseRightPress=this.mouseMiddlePress=this.mouseScrollFlash=this.tailPressWeight=0;
    this.mouseOffsetX=this.mouseOffsetY=this.mouseTargetOffsetX=this.mouseTargetOffsetY=0;
    this.bubbles.length=0;this.petSparkles.length=0;
    for(const paw of [this.leftPaw,this.rightPaw]){paw.mode='idle';paw.lastActiveAt=now-100000;paw.smears.length=0;}
  }
  public start(): void {
    if (this.running) return;
    this.setParked(false);
    this.running = true;
    this.lastTime=performance.now();
    this.framePacer.reset();
    this.renderInterval=frameIntervalMs(0,false,true,this.performanceMode,this.gameActive,this.frameRateLimit);
    this.lastRenderActivity=this.lastTime;
    this.rafId = this.requestFrame();
  }

  public stop(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
    this.frameWatchdog.clear();
    window.clearTimeout(this.idleTimer);
    this.rafId = this.idleTimer = 0;
  }

  /**
   * 以桌寵本身的 Canvas 引擎產生獨立姿態畫面，非網站 UI 截圖。
   * 每個預覽使用新實例；只模擬正式支援的鍵盤、滑鼠及撫摸事件。
   * 型別由 src/previewStates.ts 衍生，新狀態未補對應行為會編譯失敗。
   */
  public renderSpatialDemo(sample:SpatialSample):void{
    this.ctx.save();this.ctx.setTransform(1,0,0,1,0,0);drawSpatial2d(this.ctx,sample,[this.spatialSkin,DEFAULT_BUILTIN_CATS.find(s=>s.id!==this.spatialSkin.id)!]);this.ctx.restore();
  }
  public renderStatePreview(state: PreviewStateId): void {
    if(isSpatialId(state)){this.ctx.save();this.ctx.setTransform(1,0,0,1,0,0);drawSpatial2d(this.ctx,spatialPreview(state),[this.spatialSkin,DEFAULT_BUILTIN_CATS.find(s=>s.id!==this.spatialSkin.id)!]);this.ctx.restore();return;}
    const now = performance.now();this.previewNow=now;this.lifeMotion.setSnapshotRandom(true);
    try{
    this.setGameActive(false);this.lifeMotion.setCometEnabled(false);
    const statesWithBubbles: PreviewStateId[] = [
      'typing', 'typing-fast', 'typing-mash','typing-annoy','typing-alternate','key-impact','typing-flow','enter-tail','key-gaze','game', 'two-keys', 'four-keys', 'key-hold', 'key-repeat', 'three-keys', 'combo', 'mouse-left', 'mouse-right', 'mouse-middle', 'tail-key',
    ];
    this.showKeyBubbles = statesWithBubbles.includes(state);
    this.setPrivacyMode(false);
    this.clearHeldInputs();
    this.setTailKeyConfig('off',[]);
    this.onWindowCursor(0.5, 0.5, false);
    this.interaction.begin(state === 'sleep' ? now - 90000 : now);
    this.idleMotion.reset(false);this.idlePose=IDLE_REST;
    this.socialMotion.reset();this.syncSocialPose();
    this.lifeMotion.reset();this.syncLifePose();this.keyReaction.reset();this.musicMotion.resetPreview();this.syncMotionPose();
    let frames = state === 'sleep' ? 180 : state === 'idle' ? 20 : 25;

    const advance=(n:number)=>{for(let i=0;i<n;i++){this.previewNow=(this.previewNow??now)+1000/60;this.update(1/60,this.previewNow);}};
    const press = (...keys: number[]): void => {
      keys.forEach(vk => this.onKeyDown(vk, false));
    };
    const move = (x: number, y: number): void => {
      this.onWindowCursor(x, y, false);
      this.onGlobalMouseMove(x, y);
    };
    const rub = (head: boolean): void => {
      // 模擬一段實際的滑鼠撫摸，並讓能量收斂至可辨識的姿態。
      const y = head ? 0.28 : 0.61;
      this.onWindowCursor(0.43, y, true);
      this.onWindowCursor(0.47, y + 0.01, true);
      this.onWindowCursor(0.43, y, true);
      this.onWindowCursor(0.47, y + 0.01, true);
      this.petEnergy = 1;
      if (head) this.petHeadEnergy = 1;
      else this.petBodyEnergy = 1;
      this.interaction.pet(now);
    };

    switch (state) {
      case 'idle':break;
      case 'typing-alternate':case 'key-impact':case 'typing-flow':case 'enter-tail':case 'mouse-follow':case 'mouse-grip':case 'key-gaze':case 'curious':case 'game':
        frames=prepareInputPreview({advance,down:vk=>this.onKeyDown(vk,false),up:vk=>this.onKeyUp(vk),move,mouseDown:b=>this.onMouseDown(b),mouseUp:b=>this.onMouseUp(b),tailEnter:()=>{const key=this.getTailDemoKey();this.setTailKeyConfig('custom',[key.id]);return key.vkCodes[0];},game:()=>{this.setGameActive(true);this.musicMotion.setHeadphones(true);}},state);break;
      case 'keyboard-comet':case 'scruff-reaction':case 'breathing':case 'blink':case 'sleep':case 'doze':case 'sleep-enter':case 'sleep-loaf':case 'sleep-prone':case 'sleep-curl':case 'sleep-side':case 'sleep-face':case 'sleep-stretch':case 'sleep-belly':case 'sleep-turn':case 'deep-sleep':case 'sleep-twitch':case 'wake':case 'startle-wake':case 'wake-grump':
      case 'typing-annoy':case 'annoyed':case 'airplane-ears':case 'tail-lash':case 'angry':case 'desk-thump':case 'thump-fx':case 'calm-down':case 'typing-fast':case 'typing-mash':
        frames=prepareLifePreview(this.lifeMotion,state);this.syncLifePose();
        if(state==='typing-fast'||state==='typing-mash'||state==='typing-annoy')press(0x4b,0x55);
        break;
      case 'look-up':
        move(0.16, 0.16);
        break;
      case 'look-down':
        move(0.85, 0.80);
        break;
      case 'typing':
        press(0x4b, 0x55); // K、U
        break;
      case 'two-keys':press(0x41,0x4c);break;
      case 'four-keys':{const key=this.getTailDemoKey();this.setTailKeyConfig('custom',[key.id]);press(0x41,0x44,0x4c,key.vkCodes[0]);break;}
      case 'key-hold':press(0x41);frames=120;break;
      case 'key-repeat':press(0x41);for(let i=0;i<8;i++)this.onKeyDown(0x41,true);frames=55;break;
      case 'mouse-both':move(.40,.53);this.onMouseDown('left');this.onMouseDown('right');break;
      case 'three-keys':
        // 左右前腳分別按 L、A，第三個 D 由右後腳按下；
        // 鍵位保持分開，方便驗證後腳不是第三隻前臂。
        press(0x4c, 0x44, 0x41);
        break;
      case 'tail-key':{const key=this.getTailDemoKey();this.setTailKeyConfig('custom',[key.id]);press(key.vkCodes[0]);break;}
      case 'combo':
        // 左前爪握滑鼠、右前爪按 D、右後腳按 A（各有獨立鍵位）。
        press(0x41, 0x44);
        this.onMouseDown('left');
        break;
      case 'hunt':
        this.onWindowCursor(0.88, 0.24, false);
        this.onGlobalMouseMove(0.13, 0.32);
        this.onGlobalMouseMove(0.88, 0.24);
        break;
      case 'mouse-left':
        move(0.40, 0.53);
        this.onMouseDown('left');
        break;
      case 'mouse-right':
        move(0.40, 0.53);
        this.onMouseDown('right');
        break;
      case 'mouse-middle':
        move(0.40, 0.53);
        this.onMouseDown('middle');
        break;
      case 'mouse-wheel':
        move(0.40, 0.53);
        this.onMouseWheel();
        break;
      case 'pet-head':
        rub(true);
        break;
      case 'pet-back':
        rub(false);
        break;
      case 'privacy-look-away':
      case 'privacy':
        this.setPrivacyMode(true);
        this.onPrivacyTyping();
        break;
      case 'startle':case 'puff-up':case 'alert':case 'happy':case 'chin-scratch':case 'nose-boop':case 'tail-poke':case 'knead':case 'blink-reply':
        frames=prepareSocialPreview(this.socialMotion,state);break;
      case 'backspace-sweat':case 'shortcut-save':case 'shortcut-copy':case 'shortcut-paste':case 'shortcut-screenshot':
        frames=prepareKeyReactionPreview(this.keyReaction,state);break;
      case 'music-detect':case 'music-spectrum':case 'meeting':case 'meeting-shush':case 'headphones':case 'music-nod':case 'music-sway':case 'music-dance':case 'music-bounce':case 'music-fallback':
        frames=prepareMusicPreview(this.musicMotion,state);break;
      case 'feed-offer':case 'feed-hold':case 'feed-burp':case 'cup-watch':case 'cup-test':frames=preparePropPreview(this.idleMotion,state);break;
      case 'firefly-watch':case 'hunt-aim':case 'hunt-wiggle':case 'hunt-pounce':case 'hunt-hit':case 'hunt-miss':
        frames=preparePlayPreview(this.idleMotion,state);break;
      case 'head-tilt':case 'ear-twitch':case 'slow-blink':case 'look-around':case 'tail-watch':case 'tail-wrap':
      case 'stretch':case 'lick':case 'yawn':
      case 'camera-groom':case 'groom-face':case 'groom-body':case 'fur-shake':case 'tail-play':case 'side-eye':case 'bored':case 'slack-off':case 'seek-petting':case 'loaf':case 'sneeze':case 'shy':case 'blush':case 'laugh':case 'smug':case 'confused':case 'rub-cursor':case 'purr':case 'firefly-chase':case 'light-chase':case 'prey-play':case 'prey-mouse':case 'prey-spider':case 'feed-eat':case 'feed-full':case 'object-push':case 'caught':case 'innocent':case 'gift':case 'pet-note':case 'water-reminder':case 'coffee':case 'typing-record':case 'bond-celebrate':case 'work-break':case 'keyboard-occupy':case 'focus':case 'focus-complete':case 'ai-working':case 'ai-command':case 'ai-wait':case 'ai-done':case 'ai-error':case 'ai-interrupt':case 'ai-multi':case 'greeting':case 'sulk':case 'anniversary':case 'birthday':case 'christmas':case 'halloween':case 'lunar-new-year':case 'winter-curl':case 'late-night':case 'self-type':case 'snowfall':case 'low-battery':case 'charging':
        this.idleMotion.play(state);frames=idlePreviewFrames(state);break;
      default: {
        const unhandled: never = state;
        throw new Error(`尚未實作預覽狀態：${unhandled}`);
      }
    }

    advance(frames);this.render();
    }finally{this.previewNow=null;this.lifeMotion.setSnapshotRandom(false);}
  }

  // ---- 可彎曲脊椎座標系統（對照原始影片 0.3～2.2 秒的剪切變形）----

  private awakeSpinePoint(t: number, breath: number, stand=this.appearancePose.stand): Vec2 {
    // t 範圍為 [0..1]：0 代表耳尖，1 代表桌面上的坐姿底部
    const u = Math.max(0, Math.min(1, 1 - t)); // 臀部為 0，頭部為 1
    const shearCurve = u * u * (3 - 2 * u); // 從臀部向頭部平滑過渡的 smoothstep 函式
    // 量測所得伸向滑鼠的頭部偏移（-46px），加上打字時軀幹與頭部的左右搖擺（約 ±25px）
    const leanAmp = this.keyboardLayout === '108' ? 76 : 46;
    const leanX = (this.appearancePose.lean*30+this.spineLean * leanAmp + this.typingSway * 9 + this.strikeRock * 4 + 36*this.idlePose.lean+36*this.musicPose.lean) * shearCurve;
    const swayDipY = Math.abs(this.typingSway) * 1.5 * shearCurve;
    const hunchY = (this.typingHunch * 5 + this.bodyBob * 2 + breath + this.huntIntensity * 10.5 + this.sleepiness * 5 + this.idlePose.stretch * 9 - this.socialPose.startle*12 - this.socialPose.puff*9 + this.socialPose.nose*6 - 19*this.idlePose.lift-19*this.musicPose.bounce-23*this.lifePose.startleWake-14*this.lifePose.drag+10*this.appearancePose.hunch) * shearCurve + swayDipY;
    // 身體大幅靠向滑鼠時，頭部稍微往前下降
    const leanDropY = Math.abs(this.spineLean) * 6 * shearCurve;
    const p=this.appearancePose,w=stand;
    const reach=chestInfluence((1-t)/.5)*(1-this.sleepPose);
    const seatedX=this.catCenterX+leanX+this.reachOffset.x*reach,seatedY=this.catTopY+t*this.catHeight+hunchY+leanDropY+this.reachOffset.y*reach;
    if(w<=0)return {x:seatedX,y:seatedY};
    // Keep the legacy face, markings and ears anchored to the new actual perimeter.
    if(t<=.38){const head=handoverOutline2D({...p,stand:1}).head;const x=this.catCenterX+head.x,y=this.catBaseY+head.y+(t-.24)*this.catHeight*(1-.14*Math.abs(p.facing));return {x:seatedX+(x-seatedX)*w,y:seatedY+(y-seatedY)*w};}
    const shape=handoverBodyStation2D(p,t);
    const standingX=this.catCenterX+shape.x,standingY=this.catBaseY+shape.y;
    return {x:seatedX+(standingX-seatedX)*w,y:seatedY+(standingY-seatedY)*w};

  }

  // 睡姿輪廓由共用立體截面投影，頭、胸、臀使用相同的當前翻身進度。
  private getSleepBodyEdge(t:number,side:-1|1,breath:number):Vec2{
    const q=this.getSleepLayout().edge(t,side);
    return {x:this.catCenterX+q[0],y:this.catBaseY+q[1]};
  }
  private spinePoint(t:number,breath:number,stand=this.appearancePose.stand):Vec2{
    const awake=this.awakeSpinePoint(t,breath,stand),w=this.restRigWeight;
    if(w<=0||stand>0)return awake;
    const q=this.getSleepLayout().spine(t);
    return {x:awake.x+(this.catCenterX+q[0]-awake.x)*w,y:awake.y+(this.catBaseY+q[1]-awake.y)*w};
  }

  private blendSleepContour(t: number, side: -1 | 1, awake: Vec2, breath: number): Vec2 {
    const w=this.restRigWeight;if(w<=0)return awake;
    const sleep = this.getSleepBodyEdge(t, side, breath);
    return { x: awake.x + (sleep.x - awake.x) * w, y: awake.y + (sleep.y - awake.y) * w };
  }

  /**
   * 全部品種共用同一條輪廓。先完成清醒姿態的頭部投影，再一次性混合至
   * 完整伏睡輪廓；避免頭頰與頸部各自變形，在入睡時產生凹陷或折角。
   */
  private getBodyContour(breath: number, purrShift: number, stand=this.appearancePose.stand,ignoreSleep=false): { leftPts: Vec2[]; rightPts: Vec2[] } {
    const leftPts: Vec2[] = [];
    const rightPts: Vec2[] = [];
    const bellySwell = 1 + this.typingHunch * 0.008;
    const awakeHead = this.awakeSpinePoint(0.24, breath,stand);
    const hcx = awakeHead.x + purrShift;
    const hcy = awakeHead.y;
    for (const slice of BODY_SLICES) {
      const sp = this.awakeSpinePoint(slice.t, breath,stand);
      const furWeight=Math.sin(Math.PI*Math.max(0,Math.min(1,(slice.t-.32)/.68)));
      const tuft=(slice.t>.4&&slice.t<.97)?(Math.round(slice.t*20)%2?1:.55):0;
      const hw = slice.hw * (slice.t > 0.45 ? bellySwell : 1) + this.socialPose.puff*furWeight*(9+tuft*8);
      for (const side of [-1, 1] as const) {
        const shape=stand>0?handoverBodyStation2D(this.appearancePose,slice.t):null;
        const edge=shape?(side<0?shape.left:shape.right):{x:side*hw,y:0};
        let pt: Vec2 = {x:sp.x+purrShift+side*hw*(1-stand)+edge.x*stand,y:sp.y+edge.y*stand};
        if (slice.t <= 0.38) {
          const tiltW = slice.t <= 0.30 ? 1 : (0.42 - slice.t) / 0.12;
          const ang = this.headTilt * tiltW;
          const cosA = Math.cos(ang), sinA = Math.sin(ang);
          const relY = sp.y-hcy+(pt.y-sp.y)*stand;
          const relX = (pt.x - hcx) * (1 - Math.abs(this.headYaw) * 0.11*(1-stand)) + this.headYaw * 4*(1-stand);
          pt = { x: hcx + relX * cosA - relY * sinA, y: hcy + relX * sinA + relY * cosA };
        }
        (side < 0 ? leftPts : rightPts).push(ignoreSleep?pt:this.blendSleepContour(slice.t, side, pt, breath));
      }
    }
    return { leftPts, rightPts };
  }

  /** 以原坐姿 25 段 cubic 和睡姿對應的 25 段共用輪廓連續變形。
   * 原面部五官、耳朵、毛色、花紋及項圈仍由正式畫家繪製。
   */
  private traceSleepBodyPath(ctx:CanvasRenderingContext2D,breath:number,purrShift:number,includeCrown=true):boolean{
    const w=this.restRigWeight;if(w<=0||this.appearancePose.active)return false;
    const {leftPts,rightPts}=this.getBodyContour(breath,purrShift,0,true),head=this.awakeSpinePoint(.24,breath,0),hy=this.awakeSpinePoint(.11,breath,0).y-head.y;
    const crown={x:head.x+purrShift-hy*Math.sin(this.headTilt),y:head.y+hy*Math.cos(this.headTilt)};
    const base=this.awakeSpinePoint(1,breath,0),normal=seatedBodyCubics(leftPts,rightPts,crown,{x:base.x+purrShift,y:base.y},this.headTilt);
    const target=this.getSleepLayout(),x=this.catCenterX+purrShift,y=this.catBaseY;
    const blend=(a:number,b:number,k:number)=>a+(b+(k%2?y:x)-a)*w;
    ctx.beginPath();
    if(includeCrown)ctx.moveTo(blend(normal.start[0],target.start[0],0),blend(normal.start[1],target.start[1],1));
    else ctx.moveTo(blend(normal.segments[0][4],target.segments[0][4],4),blend(normal.segments[0][5],target.segments[0][5],5));
    for(let i=includeCrown?0:1;i<normal.segments.length;i++){
      const q=normal.segments[i].map((v,k)=>blend(v,target.segments[i][k],k));
      ctx.bezierCurveTo(q[0],q[1],q[2],q[3],q[4],q[5]);
    }
    if(includeCrown)ctx.closePath();return true;
  }

  // 參照球面透視旋轉：深度 z 不同的耳朵、眼睛與鬍鬚會有一致視差。
  private appearanceHeadAngle():number{
    const p=this.appearancePose;
    const angle=handoverHeadYaw2D(p);
    return this.headYaw*.50*(1-p.stand)+angle*p.stand;
  }
  private projectHeadSurface(x: number, y: number, z: number): Vec2 {
    const yaw = this.appearanceHeadAngle();
    const stand=this.appearancePose.stand;
    // Orthographic projection of a curved face rather than sliding two flat eyes.
    const surface=35*Math.sqrt(Math.max(.035,1-(x/57)**2-(y/54)**2));
    z=z+(surface-z)*stand;
    // 睡眠時增加獨立的低頭俯仰，讓眼鼻口與鬍鬚一起朝前爪轉下去。
    // 清醒時投影完全不變；睡姿進度同時控制骨架及俯仰，不做突兀切換。
    const pitch = this.headPitch * 0.36 + this.sleepPose * 0.56+this.appearancePose.headDip*.22*this.appearancePose.stand;
    const cy = Math.cos(yaw);
    const sy = Math.sin(yaw);
    const x1 = x * cy + z * sy;
    const z1 = -x * sy + z * cy;
    return {x:x1,y:y*Math.cos(pitch)+z1*Math.sin(pitch)};
  }

  /**
   * 耳根與頭部外輪廓共用偏航縮放及平移值。
   * 耳尖 / 內耳的原始形狀、花紋與獨立抖耳動畫均保持不變。
   */
  private getHeadEarAnchor(sideSign: -1 | 1): Vec2 {
    const p=this.appearancePose,angle=this.appearanceHeadAngle();
    const headScale=1-Math.abs(this.headYaw)*.11;
    return {
      x:(sideSign*31.5*headScale*(1-p.stand)+this.headYaw*4*(1-p.stand)+(sideSign*31.5*Math.cos(angle)-16*Math.sin(angle)+Math.sign(Math.sin(angle))*Math.max(0,sideSign*Math.sin(angle))*9)*p.stand+sideSign*9*p.ears),
      y:(-26+this.sleepPose*2-Math.max(0,sideSign*Math.sin(angle))*7*p.stand+11*p.ears),
    };
  }

  private paintProjectedEars(ctx:CanvasRenderingContext2D,trace:()=>void,hx:number,hy:number,draw:(side:-1|1,twitch:number,farWeight?:number)=>void,l:number,r:number):void{
    const yaw=this.appearanceHeadAngle(),s=Math.sin(yaw),w=this.appearancePose.stand;
    const u=Math.min(1,Math.abs(s)*1.3)*w,occlusion=u*u*(3-2*u);
    if(occlusion<=.00001){draw(-1,l);draw(1,r);return;}
    const far:-1|1=s>0?1:-1,near:-1|1=far===1?-1:1,tw=(side:-1|1)=>side<0?l:r;
    const mask=(outside:boolean,alpha:number)=>{
      if(alpha<=.00001)return;
      ctx.save();ctx.rotate(-this.headTilt);ctx.translate(-hx,-hy);trace();
      if(outside)ctx.rect(-2000,-2000,4000,4000);
      ctx.clip(outside?'evenodd':'nonzero');ctx.translate(hx,hy);ctx.rotate(this.headTilt);
      ctx.globalAlpha*=alpha;draw(far,tw(far),occlusion);ctx.restore();
    };
    // Far ear is obscured by the head, never overpainted as a second near ear.
    mask(true,1);mask(false,1-occlusion);draw(near,tw(near),0);
  }
  private updateKeyboardReach(dt:number):void{
    const h=CAT_RIG.shoulderHeight2D,previous=this.reachOffset,seat=this.mouseSeat;
    const enabled=!this.privacyMode&&!this.appearancePose.active&&this.sleepPose<.01;
    const mousing=enabled&&this.leftPaw.mode==='mouse';
    const goals=enabled?[this.leftPaw,this.rightPaw].filter(p=>p.mode==='mouse'||p.mode==='poke').map(p=>{
      const sh=this.getLiveShoulder(p,0),w=chestInfluence((1-p.shoulderNormY)/.5)*(1-this.sleepPose);
      return {shoulder:[sh.x-previous.x*w-seat.x,sh.y-previous.y*w-seat.y],target:[p.target.x,p.target.y],weight:p.mode==='mouse'?2:1};
    }):[];
    const pose=mousing?solveMousePosture(goals,h):{chest:limitChestLean(solveChestReach(goals,h,[[-h*.32,h*.32],[0,h*.12]]),h),seat:[0,0]};
    const a=1-Math.exp(-12*Math.max(0,dt)),b=1-Math.exp(-9*Math.max(0,dt));
    this.reachOffset={x:previous.x+(pose.chest[0]-previous.x)*a,y:previous.y+(pose.chest[1]-previous.y)*a};
    this.applyMouseSeat(seat.x+(pose.seat[0]-seat.x)*b,seat.y+(pose.seat[1]-seat.y)*b);
  }

  private getLiveShoulder(paw: PawState, breath: number): Vec2 {
    const sp = this.spinePoint(paw.shoulderNormY, breath);
    return {
      x: sp.x + paw.shoulderHalfX,
      y: sp.y,
    };
  }

  private getLiveCurledPawPos(paw: PawState, breath: number): Vec2 {
    // 彎曲前臂的手肘連接至下腹部附近蜷曲的貓爪（對照影片 8.3 / 10.6 秒）
    const sp = this.spinePoint(0.84, breath);
    const bob = Math.sin(this.elapsed * 12 + (paw.side === 'left' ? 0 : Math.PI)) * (1.5 + this.typingEnergy * 2.0);
    const xOff = paw.side === 'left' ? -24 : 24;
    return {
      x: sp.x + xOff,
      y: sp.y + bob,
    };
  }

  // ---- 輸入事件處理 ----

  private mouseEngagedForPaws(now: number): boolean {
    return !this.privacyMode && (this.mouseLeftDown || this.mouseRightDown || this.mouseMiddleDown || now - this.lastMouseMoveAt < PAW_MOUSE_ACTIVE_MS);
  }

  private syncKeyAssignments(now: number): void {
    this.heldKeys = this.interaction.chooseKeys(this.mouseEngagedForPaws(now), this.keyboardOrientation, this.keyboardLayout, new Set([...this.tailHeld.values()].map(s => s.id)));
  }

  public onKeyDown(vk: number, repeat: boolean, imeZhuyin: boolean | null = null): void {
    if (this.privacyMode) {
      if (!repeat) this.onPrivacyTyping();
      return;
    }
    const now = this.inputNow();
    const spec = resolveKeyByVk(vk, this.keyboardLayout);
    if (!spec) return;
    this.wakeRender();
    const keyPoint = this.getKeyWorldCenter(spec);
    this.idleMotion.interrupt();
    const alreadyHeld = this.interaction.hasHeldSpec(spec.id);
    this.lifeMotion.keyStroke(repeat||this.interaction.hasHeldKey(vk));
    this.keyReaction.keyDown(vk,repeat);
    this.interaction.keyDown(vk, spec, now, keyPoint.x / this.logicalW, keyPoint.y / this.logicalH);

    const anim = this.keyAnims.get(spec.id);
    if (anim) {
      anim.pressed = true;
      anim.pressAmount = 1;
      anim.lastHitAt = now;
    }

    if ([...this.tailHeld.values()].some(key => key.id === spec.id) || (!alreadyHeld && isTailKey(spec,this.tailKeyMode,this.tailKeyIds,this.keyboardLayout,this.keyboardOrientation)&&this.canReachTailKey(spec))) {
      this.tailHeld.set(vk,spec);
      this.syncKeyAssignments(now);
      if (!repeat && !alreadyHeld && this.showKeyBubbles) {
        const label=formatBubbleForVk(vk,spec,this.bubbleInputMode==='zhuyin'||(this.bubbleInputMode==='auto'&&imeZhuyin===true));
        if(label)this.spawnBubble(label,spec.id==='space',this.getKeyWorldCenter(spec).x,now);
      }
      return;
    }
    this.syncKeyAssignments(now);
    if (repeat || alreadyHeld) return;

    this.lastAnyKeyAt = now;

    this.bodyBob = Math.min(1.15, this.bodyBob + 0.65);
    this.kbBounce = Math.min(1, this.kbBounce + 0.45);

    if (Math.random() < 0.16) {
      if (Math.random() < 0.5) this.earTwitchLeft = 1;
      else this.earTwitchRight = 1;
    }

    const layout = getKeyboardLayout(this.keyboardLayout);
    const isCatFacing = this.keyboardOrientation === 'cat';
    const keyColCenter = spec.uStart + spec.uWidth * 0.5;
    const screenKeyCol = isCatFacing ? layout.totalUnits - keyColCenter : keyColCenter;
    const midCol = layout.totalUnits * 0.5;
    const keyBias = Math.max(-1, Math.min(1, (screenKeyCol - midCol) / (layout.totalUnits * 0.34)));
    this.lastKeyBias = keyBias;
    this.typingGroovePhase += 1.22;

    // 即時敲擊也必須遵守共用分工；後腳或等待中的鍵不得改寫前爪目標。
    const chosen = this.heldKeys.left?.id === spec.id ? this.leftPaw
      : this.heldKeys.right?.id === spec.id ? this.rightPaw : null;
    const activelyMousing = this.mouseEngagedForPaws(now) && !this.heldKeys.left;
    if (chosen) {
      let targetPoint = this.getKeyWorldCenter(spec);
      if (spec.id === 'space') {
        const spaceU = isCatFacing
          ? spec.uStart + spec.uWidth * (chosen.side === 'left' ? 0.68 : 0.32)
          : spec.uStart + spec.uWidth * (chosen.side === 'left' ? 0.32 : 0.68);
        targetPoint = this.projectKeyboardPoint(spaceU, (spec.rowY ?? spec.row) + (isCatFacing ? 0.57 : 0.43));
      }
      const sideSign = chosen.side === 'left' ? -1 : 1;
      this.strikeRockVel += sideSign * (1.75 + this.typingEnergy * 1.25);
      if (!activelyMousing) {
        this.typingSwayVel += (keyBias * 2.1 + Math.cos(this.typingGroovePhase) * 1.65) * (0.9 + this.typingEnergy * 0.45);
      }

      const prevShoulder = this.getLiveShoulder(chosen, 0);
      if (chosen.mode === 'poke' && Math.hypot(targetPoint.x - chosen.pos.x, targetPoint.y - chosen.pos.y) > 22) {
        chosen.smears.push({
          sx: prevShoulder.x,
          sy: prevShoulder.y,
          px: chosen.pos.x,
          py: chosen.pos.y,
          alpha: 0.28,
        });
        if (chosen.smears.length > 3) chosen.smears.shift();
      }
      // 保留原敲擊動畫及連續的腳掌座標，只改變分工來源。
      if (chosen.mode === 'idle' && chosen.idleWeight > 0.98) {
        chosen.pos = this.getRestingFrontPawPos(chosen.side, 0);
      }
      chosen.mode = 'poke';
      chosen.target = this.clampToKeyboardSurface(targetPoint);
      chosen.pokeTime = 0;
      chosen.impactSquash = 0.85;
      chosen.lastActiveAt = now;

      const other = chosen.side === 'left' ? this.rightPaw : this.leftPaw;
      if (!this.heldKeys[other.side] && other.mode === 'idle' && !activelyMousing) {
        other.mode = 'curled';
        other.lastActiveAt = now;
      }
    }

    if (this.showKeyBubbles) {
      const useZhuyin = this.bubbleInputMode === 'zhuyin' ||
        (this.bubbleInputMode === 'auto' && imeZhuyin === true);
      const label = formatBubbleForVk(vk, spec, useZhuyin);
      if (label) {
        // 以實際鍵帽中心作為定位來源，不受前爪選擇或空白鍵敲擊點影響。
        this.spawnBubble(label, spec.id === 'space', this.getKeyWorldCenter(spec).x, now);
      }
    }
  }

  /** 恢復目前按壓，不重送 keyDown、氣泡、音效、情緒或快捷鍵。 */
  public restoreHeldInputs(keys:readonly number[],buttons:readonly string[]):void {
    if(this.privacyMode)return;
    const now=performance.now();
    this.bubbles.length=0;
    for(const vk of keys){
      const spec=resolveKeyByVk(vk,this.keyboardLayout);if(!spec)continue;
      const point=this.getKeyWorldCenter(spec);
      this.interaction.keyDown(vk,spec,now,point.x/this.logicalW,point.y/this.logicalH);
      const anim=this.keyAnims.get(spec.id);if(anim){anim.pressed=true;anim.pressAmount=1;anim.lastHitAt=now;}
      if(isTailKey(spec,this.tailKeyMode,this.tailKeyIds,this.keyboardLayout,this.keyboardOrientation)&&this.canReachTailKey(spec))this.tailHeld.set(vk,spec);
    }
    this.lastAnyKeyAt=keys.length?now:-10000;
    this.lastMouseMoveAt=buttons.length?now:-10000;
    this.mouseLeftDown=buttons.includes('left');this.mouseRightDown=buttons.includes('right');this.mouseMiddleDown=buttons.includes('middle');
    this.syncKeyAssignments(now);
    if(buttons.length&&!this.heldKeys.left){this.leftPaw.mode='mouse';this.leftPaw.lastActiveAt=now;}
    this.wakeRender();
  }

  /** 網頁預覽失去焦點時，清除未收到放開事件的暫存按鍵。 */
  public clearHeldInputs(): void {
    this.idleMotion.interrupt();
    this.keyReaction.clearHeld();this.interaction.reset();
    this.tailHeld.clear();
    this.heldKeys = { left: null, right: null, hind: null };
    for (const anim of this.keyAnims.values()) anim.pressed = false;
    this.mouseLeftDown = this.mouseRightDown = this.mouseMiddleDown = false;
    this.petStroke.reset();
    this.wakeRender();
  }

  public onKeyUp(vk: number): void {
    this.keyReaction.keyUp(vk);this.interaction.keyUp(vk);
    this.tailHeld.delete(vk);
    this.wakeRender();
    if (this.privacyMode) return;
    const spec = resolveKeyByVk(vk, this.keyboardLayout);
    if (!spec) return;
    const anim = this.keyAnims.get(spec.id);
    if (anim && !this.interaction.hasHeldSpec(spec.id)) anim.pressed = false;
    this.syncKeyAssignments(this.inputNow());
  }

  public onGlobalMouseMove(nx: number, ny: number): void {
    const now = this.inputNow();
    if (!this.interaction.mouseMove(nx, ny, now, this.logicalW, this.logicalH)) return;
    this.lifeMotion.activity('move');this.idleMotion.interrupt();
    this.wakeRender();
    this.mouseTargetOffsetX = (nx - 0.5) * 28;
    this.mouseTargetOffsetY = (ny - 0.5) * 20;
    this.lastMouseMoveAt = now;

    if (!this.heldKeys.left) {
      this.leftPaw.mode = 'mouse';
      this.leftPaw.lastActiveAt = now;
    }
  }

  public onMouseDown(button: string): void {
    if(!this.privacyMode)this.lifeMotion.activity('click');
    const now = this.inputNow();
    this.interaction.mouseClick(now);
    this.idleMotion.interrupt();
    this.wakeRender();
    if (button === 'left') {
      this.mouseLeftDown = true;
      this.mouseLeftPress = 1;
    } else if (button === 'right') {
      this.mouseRightDown = true;
      this.mouseRightPress = 1;
    } else if (button === 'middle') {
      this.mouseMiddleDown = true;
      this.mouseMiddlePress = 1;
    }

    this.lastMouseMoveAt = now;
    if (!this.heldKeys.left) {
      this.leftPaw.mode = 'mouse';
      this.leftPaw.impactSquash = 0.16; // 點擊只回饋爪尖，不擠壓整隻貓
      this.leftPaw.lastActiveAt = now;
    }
  }

  public onMouseUp(button: string): void {
    this.wakeRender();
    if (button === 'left') this.mouseLeftDown = false;
    else if (button === 'right') this.mouseRightDown = false;
    else if (button === 'middle') this.mouseMiddleDown = false;
  }

  public onMouseWheel(): void {
    if(!this.privacyMode)this.lifeMotion.activity('move');
    const now = this.inputNow();
    this.interaction.mouseClick(now);
    this.idleMotion.interrupt();
    this.wakeRender();
    this.mouseScrollFlash = 1;
    this.lastMouseMoveAt = now;
    if (!this.heldKeys.left) {
      this.leftPaw.mode = 'mouse';
      this.leftPaw.lastActiveAt = now;
    }
  }

  public onWindowCursor(relX: number, relY: number, overCat: boolean): void {
    if (Math.hypot(relX - this.cursorRelX, relY - this.cursorRelY) > 0.003 ||
      this.cursorOverCat !== overCat) this.wakeRender();
    this.cursorRelX = relX;
    this.cursorRelY = relY;
    this.cursorOverCat = overCat;

    if (overCat && !this.privacyMode && !this.mouseLeftDown && !this.mouseRightDown && !this.mouseMiddleDown) {
      const px = relX * this.logicalW;
      const py = relY * this.logicalH;
      const now = this.inputNow();
      const headY = this.spinePoint(0.35, 0).y;
      const region = py < headY + 12 ? 'head' : 'back';
      const dist = this.petStroke.sample(px, py, now, region);
      if (dist > 0) {
        const energy = dist * 0.011;
        this.petEnergy = Math.min(1, this.petEnergy + energy);
        if (region === 'head') this.petHeadEnergy = Math.min(1, this.petHeadEnergy + energy * 1.25);
        else this.petBodyEnergy = Math.min(1, this.petBodyEnergy + energy);
        this.interaction.pet(now);this.lifeMotion.activity('pet');
        this.idleMotion.interrupt();
        this.wakeRender();
        if (now - this.lastPetSparkleAt > 145 && this.petSparkles.length < 10) {
          this.lastPetSparkleAt = now;
          this.petSparkles.push({
            x: px + (Math.random() - 0.5) * 13, y: py - 3, age: 0,
            life: 0.8 + Math.random() * 0.35, radius: 1.3 + Math.random() * 1.5,
          });
        }
      }
      this.lastPetCursorX = px;
      this.lastPetCursorY = py;
    } else {
      this.lastPetCursorX = null;
      this.lastPetCursorY = null;
      this.petStroke.reset();
    }
  }

  // ---- 鍵盤、鍵帽與貓爪共用的透視投影 ----

  // 同一台透視相機：X 是桌面左右，D 是朝向觀眾的桌面深度，Z 是離桌面的高度。
  // 黑色外殼、灰色底板、白色鍵帽和滑鼠全部使用這個三維座標系，不再各畫一個梯形。
  private getDeskCamera() {
    return deskProjection(this.keyboardLayout,this.kbWidth,this.kbHeight);
  }

  private projectDeskPoint(x:number,depth:number,height:number,camera=this.getDeskCamera()):Vec2{
    return projectDesk(x,depth,height,camera);
  }

  private keyboardRectangle(insetX: number, insetDepth: number, height: number): KeyboardQuad {
    const camera = this.getDeskCamera();
    const x = camera.halfWidth - insetX;
    const d = camera.halfDepth - insetDepth;
    return {
      tl: this.projectDeskPoint(-x, -d, height, camera),
      tr: this.projectDeskPoint(x, -d, height, camera),
      br: this.projectDeskPoint(x, d, height, camera),
      bl: this.projectDeskPoint(-x, d, height, camera),
    };
  }

  private keyboardPlanePoint(screenU: number, screenRow: number): Vec2 {
    const layout = getKeyboardLayout(this.keyboardLayout);
    const camera = this.getDeskCamera();
    const u = Math.max(0, Math.min(1, screenU / layout.totalUnits));
    const t = Math.max(0, Math.min(1, screenRow / layout.totalRows));
    // 先在實際桌面座標中留固定的實體邊框，再做透視；不從螢幕梯形各自減像素。
    return { x: (2 * u - 1) * (camera.halfWidth - 5.2), y: (2 * t - 1) * (camera.halfDepth - 4.8) };
  }

  private projectKeyboardLocalPoint(screenU: number, screenRow: number): Vec2 {
    const p = this.keyboardPlanePoint(screenU, screenRow);
    const camera = this.getDeskCamera();
    return this.projectDeskPoint(p.x, p.y, camera.wallHeight, camera);
  }

  private keyboardLocalToWorld(local: Vec2): Vec2 {
    const cos = Math.cos(this.kbTiltRad);
    const sin = Math.sin(this.kbTiltRad);
    return {
      x: this.kbCenterX + local.x * cos - local.y * sin,
      y: this.kbCenterY + this.kbBounce * 1.1 + local.x * sin + local.y * cos,
    };
  }

  // 這個四邊形是尚未投影的鍵帽實體底面，y 表示桌面深度。
  private refreshKeyLayoutCache():void{
    const id=[this.keyboardLayout,this.keyboardOrientation,this.kbWidth,this.kbHeight].join(':');
    if(this.keyLayoutCacheKey===id)return;
    this.keyLayoutCacheKey=id;this.keyFootprints.clear();this.idleCapGeometries.clear();
    const layout=getKeyboardLayout(this.keyboardLayout),cat=this.keyboardOrientation==='cat';
    const row=(k:KeySpec)=>cat?layout.totalRows-(k.rowY??k.row)-(k.rowSpan??1):(k.rowY??k.row);
    this.keyOrderCache=[...layout.keys].sort((a,b)=>row(a)-row(b));
  }
  private getKeyFootprint(key: KeySpec): KeyboardQuad {
    this.refreshKeyLayoutCache();
    const existing=this.keyFootprints.get(key);if(existing)return existing;
    const layout = getKeyboardLayout(this.keyboardLayout);
    const catFacing = this.keyboardOrientation === 'cat';
    const row = key.rowY ?? key.row;
    const span = key.rowSpan ?? 1;
    const screenRow = catFacing ? layout.totalRows - row - span : row;
    const screenU = catFacing ? layout.totalUnits - key.uStart - key.uWidth : key.uStart;
    const gapU = this.keyboardLayout === '108' ? 0.052 : 0.055;
    const gapRow = this.keyboardLayout === '108' ? 0.085 : 0.09;
    const quad={
      tl: this.keyboardPlanePoint(screenU + gapU / 2, screenRow + gapRow / 2),
      tr: this.keyboardPlanePoint(screenU + key.uWidth - gapU / 2, screenRow + gapRow / 2),
      br: this.keyboardPlanePoint(screenU + key.uWidth - gapU / 2, screenRow + span - gapRow / 2),
      bl: this.keyboardPlanePoint(screenU + gapU / 2, screenRow + span - gapRow / 2),
    };
    this.keyFootprints.set(key,quad);return quad;
  }

  private keycapRise(press: number): number {
    return 4.9 - 1.7 * Math.max(0, Math.min(1, press));
  }

  private getKeycapGeometry(footprint: KeyboardQuad, press: number) {
    this.refreshKeyLayoutCache();
    if(press!==0)return this.computeKeycapGeometry(footprint,press);
    const cached=this.idleCapGeometries.get(footprint);if(cached)return cached;
    const geo=this.computeKeycapGeometry(footprint,press);
    if(this.idleCapGeometries.size<128)this.idleCapGeometries.set(footprint,geo);
    return geo;
  }
  private computeKeycapGeometry(footprint: KeyboardQuad, press: number) {
    const camera = this.getDeskCamera();
    const lerp = (a: Vec2, b: Vec2, t: number): Vec2 => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    const point = (u: number, v: number): Vec2 => lerp(lerp(footprint.tl, footprint.tr, u), lerp(footprint.bl, footprint.br, u), v);
    const inset = Math.min(0.16, 1.65 / Math.max(1, footprint.tr.x - footprint.tl.x));
    const z = camera.wallHeight + this.keycapRise(press);
    const basePoint = (p: Vec2) => this.projectDeskPoint(p.x, p.y, camera.wallHeight, camera);
    const upper = (u: number, v: number) => {
      const p = point(u, v);
      return this.projectDeskPoint(p.x, p.y, z, camera);
    };
    const base = { tl: basePoint(footprint.tl), tr: basePoint(footprint.tr), br: basePoint(footprint.br), bl: basePoint(footprint.bl) };
    // 鍵帽的斜邊和頂面有實際高度；先建立三維頂面才投影，保持和底座相同的消失點。
    const top = { tl: upper(inset, 0.20), tr: upper(1 - inset, 0.20), br: upper(1 - inset, 0.82), bl: upper(inset, 0.82) };
    // 在底面與頂面的原始三維角點之間切出指定高度的截面，再經過同一部相機投影。
    // 不用螢幕上的頂面輪廓描邊，也不在桌面平面貼一張 RGB 圖。
    const sections=new Map<number,KeyboardQuad>();
    const wallSection=(t:number):KeyboardQuad=>{
      const cached=sections.get(t);if(cached)return cached;
      const pz=camera.wallHeight+this.keycapRise(press)*t;
      const corner=(a:Vec2,u:number,v:number):Vec2=>{
        const p=lerp(a,point(u,v),t);
        return this.projectDeskPoint(p.x,p.y,pz,camera);
      };
      const section={
        tl:corner(footprint.tl,inset,.20),
        tr:corner(footprint.tr,1-inset,.20),
        br:corner(footprint.br,1-inset,.82),
        bl:corner(footprint.bl,inset,.82),
      };
      sections.set(t,section);return section;
    };
    return {
      base, top, wallSection, center: upper(0.5, 0.51),
      width: Math.min(top.tr.x - top.tl.x, top.br.x - top.bl.x),
      height: top.bl.y - top.tl.y,
    };
  }

  private projectKeyboardPoint(uCol: number, rowPos: number): Vec2 {
    const layout = getKeyboardLayout(this.keyboardLayout);
    const catFacing = this.keyboardOrientation === 'cat';
    const p = this.keyboardPlanePoint(catFacing ? layout.totalUnits - uCol : uCol, catFacing ? layout.totalRows - rowPos : rowPos);
    const camera = this.getDeskCamera();
    return this.keyboardLocalToWorld(this.projectDeskPoint(p.x, p.y, camera.wallHeight + this.keycapRise(this.keyAnims.get('space')?.pressAmount ?? 0), camera));
  }

  private getKeyWorldCenter(spec: KeySpec): Vec2 {
    const press = this.keyAnims.get(spec.id)?.pressAmount ?? 0;
    return this.keyboardLocalToWorld(this.getKeycapGeometry(this.getKeyFootprint(spec), press).center);
  }

  private clampToKeyboardSurface(pt: Vec2): Vec2 {
    const centerY = this.kbCenterY + this.kbBounce * 1.1;
    const dx = pt.x - this.kbCenterX;
    const dy = pt.y - centerY;
    const cos = Math.cos(-this.kbTiltRad);
    const sin = Math.sin(-this.kbTiltRad);
    const lx = dx * cos - dy * sin;
    const ly = dx * sin + dy * cos;
    const camera = this.getDeskCamera();
    const rear = this.keyboardRectangle(2, 0, camera.wallHeight + this.keycapRise(0)).tr;
    const front = this.keyboardRectangle(2, 0, camera.wallHeight).br;
    const cy = Math.max(rear.y, Math.min(front.y - 1, ly));
    const t = (cy - rear.y) / (front.y - rear.y);
    const maxX = rear.x + (front.x - rear.x) * t;
    return this.keyboardLocalToWorld({ x: Math.max(-maxX, Math.min(maxX, lx)), y: cy });
  }

  private spawnBubble(label: string, isSpace: boolean, keyX: number, now: number): void {
    // 保留各自獨立上浮、淡出的氣泡；高頻輸入時限制暫存數，避免無限累積。
    if (this.bubbles.length >= 48) this.bubbles.shift();

    // 靠邊的數字鍵 Enter 也必須對準原鍵帽，不能以氣泡寬度推動定位。
    const anchorX = Number.isFinite(keyX) ? keyX : this.logicalW / 2;
    this.bubbles.push({
      id: this.nextBubbleId++,
      label,
      isSpace,
      x: anchorX,
      y: 258, // 保留現有鍵帽氣泡的水平線，所有按鍵使用相同高度。
      rot: ((Math.random() - 0.5) * 4.5 * Math.PI) / 180,
      createdAt: now,
      lifetime: 940,
    });
  }

  // ---- 模擬狀態更新 ----

  private update(dt: number, now: number): void {
    this.elapsed += dt;

    const mLerp = 1 - Math.exp(-28 * dt);
    this.mouseOffsetX += (this.mouseTargetOffsetX - this.mouseOffsetX) * mLerp;
    this.mouseOffsetY += (this.mouseTargetOffsetY - this.mouseOffsetY) * mLerp;
    if (!this.mouseLeftDown && this.mouseLeftPress > 0) {
      this.mouseLeftPress = Math.max(0, this.mouseLeftPress - dt * 5.8);
    }
    if (!this.mouseRightDown && this.mouseRightPress > 0) {
      this.mouseRightPress = Math.max(0, this.mouseRightPress - dt * 5.8);
    }
    if (!this.mouseMiddleDown && this.mouseMiddlePress > 0) {
      this.mouseMiddlePress = Math.max(0, this.mouseMiddlePress - dt * 5.8);
    }
    this.mouseScrollFlash = Math.max(0, this.mouseScrollFlash - dt * 4.5);
    // 撫摸產生的微光粒子只保留短暫的動畫狀態，不寫入任何儲存空間。
    for (const light of this.petSparkles) {
      light.age += dt;
      light.y -= dt * 12;
    }
    this.petSparkles = this.petSparkles.filter(light => light.age < light.life);

    this.lifePose=this.lifeMotion.step(dt,{privacy:this.privacyMode,held:this.interaction.snapshot().pressedKeys>0||this.mouseLeftDown||this.mouseRightDown||this.mouseMiddleDown,petting:this.petEnergy>.25,tailBusy:this.tailHeld.size>0||this.socialPose.alert>.1||this.socialPose.tailRetract>.1,keepAwake:this.appearancePose.active||this.musicMotion.sample().mode!=='off',blinkBlocked:this.idleMotion.active||this.socialMotion.active||this.huntIntensity>.35});
    this.typingEnergy=this.lifePose.typing;
    this.socialPose=this.socialMotion.step(dt,{privacy:this.privacyMode,held:this.interaction.snapshot().pressedKeys>0||this.mouseLeftDown||this.mouseRightDown||this.mouseMiddleDown,sleeping:this.lifePose.phase!=='awake'});
    if(this.appearancePose.active)this.socialPose={...this.socialPose,puff:Math.max(this.socialPose.puff,this.appearancePose.puff)};
    this.keyReactionPose=this.keyReaction.step(dt,this.privacyMode);
    this.musicPose=this.musicMotion.step(dt,this.appearancePose.active||this.interaction.snapshot().pressedKeys>0||this.mouseLeftDown||this.mouseRightDown||this.mouseMiddleDown||this.socialMotion.active,this.lifePose.sleep,this.privacyMode,this.lifePose.cps);
    if(this.lifePose.slamSerial!==this.lastLifeSlam){this.lastLifeSlam=this.lifePose.slamSerial;this.kbBounce=Math.max(this.kbBounce,.75);this.bodyBob=Math.max(this.bodyBob,.32);}

    const isTypingRecently = now - this.lastAnyKeyAt < 650 || this.interaction.snapshot().pressedKeys > 0;
    const targetHunch = isTypingRecently ? 0.45 + this.typingEnergy * 0.55 : 0;
    this.typingHunch += (targetHunch - this.typingHunch) * (1 - Math.exp(-10 * dt));

    [this.strikeRock, this.strikeRockVel] = dampedStep(this.strikeRock, this.strikeRockVel, 0, 140, 14, dt, 1);

    this.bodyBob = Math.max(0, this.bodyBob - dt * 11.5);
    this.kbBounce = Math.max(0, this.kbBounce - dt * 15);

    // 純打字時身體與頭部左右擺動（對照原始影片前半段）
    const pureTypingActive = isTypingRecently && this.leftPaw.mode !== 'mouse';
    if (pureTypingActive) {
      this.typingGroovePhase += dt * (4.8 + this.typingEnergy * 5.2);
    }
    const grooveWave = Math.sin(this.typingGroovePhase) * (0.58 + this.typingEnergy * 0.44);
    const targetTypingSway = pureTypingActive
      ? Math.max(-1.1, Math.min(1.1, grooveWave * 0.72 + this.lastKeyBias * 0.55))
      : this.leftPaw.mode === 'mouse' && isTypingRecently
        ? Math.sin(this.typingGroovePhase) * 0.16
        : 0;
    [this.typingSway, this.typingSwayVel] = dampedStep(this.typingSway, this.typingSwayVel, targetTypingSway, 118, 12.5, dt, 1.2);

    // 量測所得的脊椎剪切傾斜：頭部及胸口往左前方滑鼠移動，臀部保持固定
    let targetLean = 0;
    if (this.leftPaw.mode === 'mouse') {
      const mouseSweepBias = (this.mouseOffsetX / 18) * 0.22;
      // 握鼠的主要身體傾斜由 solveMousePosture 統一求解，
      // 不再與舊版固定側傾重複疊加。
      targetLean = (this.rightPaw.mode === 'poke' ? -.12 : -.20)+mouseSweepBias*.15;
    }
    this.spineLean += (targetLean - this.spineLean) * (1 - Math.exp(-10 * dt));

    const desiredHeadTilt =
      this.typingSway * 0.18 +
      this.typingHunch * (this.strikeRock * 0.065 - 0.02) +
      this.spineLean * 0.085 + this.headYaw * (0.11 + this.huntIntensity * 0.05) + this.sleepPose * 0.055;
    // 頭部姿態在共用時間軸取樣後一併更新。

    this.petEnergy = Math.max(0, this.petEnergy - dt * (this.cursorOverCat ? 0.22 : 0.65));
    this.petHeadEnergy = Math.max(0, this.petHeadEnergy - dt * (this.cursorOverCat ? 0.24 : 0.64));
    this.petBodyEnergy = Math.max(0, this.petBodyEnergy - dt * (this.cursorOverCat ? 0.25 : 0.64));
    this.lastDt = dt;

    // 行為協調器與現有貓咪動畫共用狀態，不改動桌面輸入監聽方式。
    const eyeOrigin = this.spinePoint(0.24, 0);
    const behavior = this.interaction.update(
      dt, now, this.cursorRelX, this.cursorRelY,
      eyeOrigin.x / this.logicalW, eyeOrigin.y / this.logicalH,
      Math.max(this.petEnergy, this.petHeadEnergy, this.petBodyEnergy),
      this.privacyMode, this.mouseLeftDown || this.mouseRightDown || this.mouseMiddleDown,
      Math.max(this.lifePose.sleep,this.lifePose.drowsy*.2),
    );
    this.huntIntensity = behavior.hunting;
    this.sleepiness=behavior.sleepiness;this.sleepPose=this.lifePose.sleep*(1-this.appearancePose.stand);
    const mouseEngaged = this.mouseEngagedForPaws(now);
    this.idleMotion.observeContext(this.socialPose.phase,this.lifePose.phase,this.cursorRelX<.5?-1:1);
    const idleBlocked=this.lifePose.dragging||this.lifePose.drag>.015||this.appearancePose.active||this.musicPose.weight>.01||this.musicPose.mode!=='off'||this.privacyMode||this.socialMotion.active||this.lifePose.phase!=='awake'||this.lifePose.anger>.12||isTypingRecently||mouseEngaged||this.petEnergy>.25||this.huntIntensity>.1;
    this.idleMotion.observeCompanion(dt,{privacy:this.privacyMode,game:this.gameActive,idleSeconds:this.lifePose.idleSeconds,cps:this.lifePose.cps,social:this.socialPose.phase,angry:this.lifePose.angry},idleBlocked);
    this.idleMotion.observeAi(idleBlocked||this.gameActive,this.privacyMode);
    this.idleMotion.observeEnvironment(idleBlocked||this.gameActive,this.privacyMode,this.lifePose.idleSeconds);
    if(this.musicMotion.takeCameraGroom(!idleBlocked&&!this.idleMotion.active&&!this.gameActive&&!this.privacyMode))this.idleMotion.requestAction('camera-groom');
    this.idlePose=this.idleMotion.step(dt,idleBlocked);
    this.headYaw = this.privacyMode?-.82:Math.max(-1,Math.min(1,behavior.headYaw+this.idlePose.headYaw/.50+this.socialPose.tailRetract*.36+this.appearancePose.look*.8));
    this.headPitch = Math.max(-1,Math.min(1,behavior.headPitch+this.idlePose.headPitch/.36-this.socialPose.chin*.48-this.socialPose.nose*.30+(this.keyReactionPose.pitch+this.musicPose.nod-.19*this.lifePose.startleWake)/.36));
    const awakeTilt=desiredHeadTilt+this.idlePose.headRoll+this.socialPose.nose*.16+this.socialPose.tailRetract*.12+this.musicPose.roll;
    const restShape=this.restRigShape,sleepTilt=restShape.canvasTilt;
    this.headYaw+=(Math.max(-1,Math.min(1,restShape.headTurn/.9))-this.headYaw)*this.restRigWeight;
    this.headTilt += (awakeTilt+(sleepTilt-awakeTilt)*this.restRigWeight-this.headTilt) * (1 - Math.exp(-12 * dt));
    // 鍵盤移動或姿態改變後重新確認可達性；被排除的尾巴鍵仍在原始輸入清冊，直接交還腳掌。
    for(const [vk,key] of this.tailHeld)if(!this.canReachTailKey(key))this.tailHeld.delete(vk);
    this.syncKeyAssignments(now);
    const tailKey=[...this.tailHeld.values()].pop();
    const tailActive=!!tailKey&&!this.privacyMode;
    if(tailActive && tailKey){
      this.tailPressTarget=this.getKeyWorldCenter(tailKey);
      if(this.tailPressWeight<0.001){this.tailPressPos={...this.tailPressTarget};this.tailPressVel={x:0,y:0};}
      this.followPawSmoothly(this.tailPressPos,this.tailPressTarget,this.tailPressVel,dt,28);
    }
    this.tailPressWeight+=(Number(tailActive)-this.tailPressWeight)*(1-Math.exp(-(tailActive?22:12)*dt));
    if(!tailActive&&this.tailPressWeight<0.001)this.tailPressWeight=0;
    this.coordinateHeldPaws(dt, now, mouseEngaged);
    const wantSquint = Math.max(this.petEnergy > 0.3 ? 1 : 0,this.socialPose.joy*.9,this.socialPose.chin)*(1-this.socialPose.alert);
    this.squintAmount += (wantSquint - this.squintAmount) * (1 - Math.exp(-12 * dt));
    const wantPrivacy = this.privacyMode ? 1 : 0;
    this.privacyClose += (wantPrivacy - this.privacyClose) * (1 - Math.exp(-14 * dt));
    if(!this.appearanceActor)catAudio.setPurrIntensity(this.privacyMode?0:Math.max(this.squintAmount>.25?this.squintAmount:0,this.idlePose.purr));

    this.earTwitchLeft = Math.max(0, this.earTwitchLeft - dt * 8);
    this.earTwitchRight = Math.max(0, this.earTwitchRight - dt * 8);

    // 自然眨眼已由 LifeMotionController 取樣。

    // 眼睛即時追蹤游標；純打字時則自然向下看鍵盤
    const eyePos = this.spinePoint(0.24, 0);
    const eyeCenterRelX = eyePos.x / this.logicalW;
    const eyeCenterRelY = eyePos.y / this.logicalH;
    let dx = this.cursorRelX - eyeCenterRelX;
    let dy = this.cursorRelY - eyeCenterRelY;
    const dist = Math.hypot(dx, dy);
    if (dist > 0.001) {
      const mag = Math.min(1, dist * 1.9);
      dx = (dx / dist) * mag;
      dy = (dy / dist) * mag;
    }
    const mouseRecentlyMoved = now - this.lastMouseMoveAt < 2400;
    const pureTypingGlance = mouseRecentlyMoved ? 0 : this.typingHunch;
    const targetEyeX =
      dx * 7.0 * (1 - pureTypingGlance * 0.45) +
      pureTypingGlance * (this.typingSway * 3.8 + this.lastKeyBias * 2.2);
    const targetEyeY = dy * 5.2 * (1 - pureTypingGlance * 0.45) + pureTypingGlance * 5.8;
    const eyeLerp = 1 - Math.exp(-20 * dt);
    const ap=this.appearancePose,aw=Math.min(1,Math.max(ap.stand,Math.abs(ap.look),ap.walk)*4),gazeMix=aw*aw*(3-2*aw);
    const normalGaze=targetEyeX+(this.idlePose.gazeX*7-targetEyeX)*this.idlePose.gazeWeight;
    const gestureGaze=normalGaze+(ap.look*7-normalGaze)*gazeMix;
    this.eyeLookX += (gestureGaze - this.eyeLookX) * eyeLerp;
    this.eyeLookY += (targetEyeY+(this.idlePose.gazeY*5-targetEyeY)*this.idlePose.gazeWeight - this.eyeLookY) * eyeLerp;

    const normalFaceTurn=dx * 4.0 + this.spineLean * 8.0 + this.typingSway * 8.5 + pureTypingGlance * 1.5 + this.headYaw * 5.5;
    const targetFaceTurn=normalFaceTurn+(ap.look*12-normalFaceTurn)*gazeMix;
    this.faceTurnX += (targetFaceTurn*(1-.72*this.appearancePose.stand) - this.faceTurnX) * (1 - Math.exp(-11 * dt));

    for (const anim of this.keyAnims.values()) {
      if (!anim.pressed && anim.pressAmount > 0) {
        anim.pressAmount = Math.max(0, anim.pressAmount - dt * 5.0);
      }
    }

    this.updatePaw(this.leftPaw, dt, now);
    this.updatePaw(this.rightPaw, dt, now);
    this.updateKeyboardReach(dt);

    // 每個按鍵氣泡各自計時，移除過期項目；新按鍵不影響舊氣泡定位。
    this.bubbles = this.bubbles.filter((b) => now - b.createdAt < b.lifetime);
  }

  /**
   * 同步持續按住的鍵與左右前爪及後腳。
   * 單鍵維持原本的敲擊動畫；多鍵時，爪子會持續跟隨各自的實際鍵位。
   */
  /**
   * 連續姿勢共用解析式臨界阻尼：保留速度慣性，但不產生彈簧過衝，
   * 避免快速敲鍵 / 滑鼠切換時前爪或後爪忽快忽慢、折返瞬移。
   */
  private followPawSmoothly(pos: Vec2, target: Vec2, velocity: Vec2, dt: number, rate: number): void {
    const step = Math.min(0.08, Math.max(0, dt));
    const decay = Math.exp(-rate * step);
    for (const axis of ['x', 'y'] as const) {
      const offset = pos[axis] - target[axis];
      const stepVelocity = (velocity[axis] + rate * offset) * step;
      pos[axis] = target[axis] + (offset + stepVelocity) * decay;
      velocity[axis] = (velocity[axis] - rate * stepVelocity) * decay;
    }
  }

  private coordinateHeldPaws(dt: number, now: number, mouseEngaged: boolean): void {
    if (this.privacyMode) {
      this.hindFootAlpha += (0 - this.hindFootAlpha) * (1 - Math.exp(-15 * dt));
      return;
    }
    const hold = (paw: PawState, key: KeySpec | null): void => {
      if (!key) return;
      paw.mode = 'poke';
      paw.pokeTime = 0;
      paw.target = this.clampToKeyboardSurface(this.getKeyWorldCenter(key));
      paw.lastActiveAt = now;
      paw.impactSquash = Math.max(paw.impactSquash, 0.15);
    };
    if (mouseEngaged && !this.heldKeys.left) {
      this.leftPaw.mode = 'mouse';
      this.leftPaw.lastActiveAt = now;
    }
    hold(this.leftPaw, this.heldKeys.left);
    hold(this.rightPaw, this.heldKeys.right);

    const third = this.heldKeys.hind;
    const alphaTarget = third ? 1 : 0;
    this.hindFootAlpha += (alphaTarget - this.hindFootAlpha) * (1 - Math.exp(-(third ? 18 : 13) * dt));
    if (third) {
      this.hindFootTarget = this.clampToKeyboardSurface(this.getKeyWorldCenter(third));
      if (this.hindFootPos.x === 0 && this.hindFootPos.y === 0) {
        // 原本的右後腳掌就是按鍵腳掌，從同一座標開始移動。
        this.hindFootPos = this.getRightHindFootAnchor(0);
      }
    } else {
      // 鬆開按鍵後收回原本後腳掌位置，沒有第二個「固定腳掌」。
      this.hindFootTarget = this.getRightHindFootAnchor(0);
    }
    this.followPawSmoothly(this.hindFootPos, this.hindFootTarget, this.hindFootVel, dt, 34);
  }

  /**
   * 直接沿用舊版身體繪製器的後腳掌橢圓尺寸及毛色。
   * 待機也顯示短圓腳掌，不新增長後腿；第三腳按鍵時原動畫照舊。
   */
  /** 右後腳按鍵時沿用待機後腳掌的唯一座標，不得另外指定「肩膀」。 */
  private getRightHindFootAnchor(breath: number): Vec2 {
    const base = this.spinePoint(1, breath);
    return { x: base.x + 48, y: base.y + 1 };
  }

  /**
   * 右後腳從原坐姿右後腳掌往軀幹內延長一段後起筆，
   * 讓前景的完整後腿與身體自然銜接；沒有額外的弧形根部。
   */
  private getHindFootGeometry(breath: number): { root: Vec2; toe: Vec2 } {
    const anchor = this.getRightHindFootAnchor(breath);
    return {
      root: { x: anchor.x - 24, y: anchor.y - 18 },
      toe: this.hindFootPos,
    };
  }

  private drawRestingHindPaws(ctx: CanvasRenderingContext2D, breath: number): void {
    const base = this.spinePoint(1, breath);
    const skin = this.customSkin;
    const ragdoll = this.catBreed === 'ragdoll';
    const fill = skin?.pawColor ?? (ragdoll ? '#f7f5f0' : '#141314');
    const stroke = skin?.pawOutlineColor ?? skin?.outlineColor ?? (ragdoll ? '#5d5148' : null);
    // 保留舊版兩隻小圓後腳的半徑與畫法，僅微調到能從身體兩側露出的位置。
    const rearRight = this.getRightHindFootAnchor(breath);
    const feet = [
      { x: base.x - 50, y: base.y + 1, rx: 14.5, ry: 11.5, alpha: 1 },
      // 同一隻右後腳伸出時不再保留待機腳掌，避免根部疊加兩隻腳。
      { x: rearRight.x, y: rearRight.y, rx: 15.0, ry: 11.5,
        alpha: this.hindFootAlpha < 0.025 ? 1 : 0 },
    ];
    ctx.save();
    ctx.fillStyle = fill;
    ctx.lineWidth = skin ? 1.85 : 1.9;
    for (const foot of feet) {
      if (foot.alpha < 0.025) continue;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, foot.alpha));
      // 後腳沿桌面收進身體後方，由臀部自然遮住，而非原地透明消失。
      const tuck = this.sleepPose;
      ctx.beginPath();
      const step=appearanceFoot(this.appearancePose,foot.x<base.x?2:3);
      ctx.ellipse(foot.x + (base.x - foot.x) * tuck * 0.48+step.x*6,
        foot.y - tuck * 15-step.lift*7, foot.rx, foot.ry, 0, 0, Math.PI * 2);
      ctx.fill();
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  }

  /**
   * 前腳在閒置時保持自然放下，而非只在身體上畫到一半的腿部線條。
   * 腳掌位於身體底部與鍵盤上緣之間，無論摸頭、睡眠或隱私狀態都可見。
   */
  private getRestingFrontPawPos(side: 'left' | 'right', breath = 0): Vec2 {
    const base=this.awakeSpinePoint(1,breath),pawDrop=this.keyboardLayout==='108'?23:19,sign=side==='left'?-1:1,step=appearanceFoot(this.appearancePose,side==='left'?0:1);
    const x=base.x+sign*24+step.x*8-sign*7*this.idlePose.tuck,y=base.y+pawDrop-11*this.idlePose.tuck-step.lift*9,w=this.sleepPose;
    if(w<=0)return {x,y};
    const p=this.lifePose.sleepPosture,q=sleepProject(sleepLeg(p.shape,sign<0?0:1,p.adjust)[3]);
    return {x:x+(this.catCenterX+q[0]-x)*w,y:y+(this.catBaseY+q[1]-y)*w+(side==='right'?2.8*this.lifePose.dreamTwitch:0)*w};
  }

  /**
   * 身體內側前腿曲線原封不動（在 drawPaw / drawCustomIdleLegDetails）。
   * 只補身體下緣往腳掌延伸的前臂，從原本兩條輪廓的端點接上。
   */
  /**
   * 待機前腳與扁圓腳掌是同一塊完整輪廓，沒有腳掌陰影或方形截斷。
   * 身體內既有的四條前腿線條保留，不在身體外額外加線。
   */
  /** 四腳使用同一條圓頭連續肢體輪廓；翻身時跟隨真正關節，沒有第二隻貓或透明交叉淡化。 */
  private drawSleepLimbs(ctx:CanvasRenderingContext2D,breath:number,near:boolean):void{
    const w=this.restRigWeight,posture=this.lifePose.sleepPosture,p=this.restRigShape,skin=this.customSkin,rag=this.catBreed==='ragdoll';
    const base=this.awakeSpinePoint(1,breath,0),drop=this.keyboardLayout==='108'?23:19;
    const entries=[0,1,2,3].map(i=>({i,q:sleepLeg(p,i,this.stretchRigWeight>0?0:posture.adjust)})).sort((a,b)=>a.q[3][2]-b.q[3][2]);
    for(const {i,q} of entries){
      const front=i<2,side=i%2===0?-1:1,paw=i===0?this.leftPaw:this.rightPaw;
      const frontLayer=p.roll>1.88||front&&i===1&&p.face>.05||q[3][2]>=q[0][2]-.04;
      if(near!==frontLayer)continue;
      const active=front&&(this.lifePose.phase==='wake'||this.stretchRigWeight>0)&&(paw.mode==='poke'||paw.mode==='mouse');
      const end:Vec2=active?paw.pos:{x:base.x+side*(front?24:50),y:base.y+(front?drop:1)};
      const sh=active?this.awakeSpinePoint(paw.shoulderNormY,breath,0):{x:base.x+side*(front?22:43),y:base.y-(front?2:9)};
      if(active)sh.x+=paw.shoulderHalfX;
      // 共用 3D 固定骨長中心線，先解關節再投影；不可重新對關節點畫整段 cubic。
      const samples=Array.from({length:21},(_,k)=>{
        const u=k/20,v=sleepProject(sleepLegPoint(q,u,!!p.arch)),x=sh.x+(end.x-sh.x)*u,y=sh.y+(end.y-sh.y)*u;
        return [x+(this.catCenterX+v[0]-x)*w,y+(this.catBaseY+v[1]-y)*w,0] as [number,number,number];
      }),left:Vec2[]=[],right:Vec2[]=[];
      let dx=0,dy=1;
      for(let k=0;k<samples.length;k++){
        const a=samples[Math.max(0,k-1)],b=samples[Math.min(20,k+1)],len=Math.max(.0001,Math.hypot(b[0]-a[0],b[1]-a[1]));dx=(b[0]-a[0])/len;dy=(b[1]-a[1])/len;
        const u=k/20,r=(front?13.2:14.2)-(front?3.6:4.6)*Math.sin(Math.PI*u)**2;
        left.push({x:samples[k][0]-dy*r,y:samples[k][1]+dx*r});right.push({x:samples[k][0]+dy*r,y:samples[k][1]-dx*r});
      }
      const last=samples[20],a=samples[0],stroke=skin?.pawOutlineColor??skin?.outlineColor??(rag?'#5d5148':null);
      const arm=front?(skin?.armColor??(rag?'#f9f6ef':'#141314')):(skin?.furColor??(rag?'#f5f1e8':'#141314')),foot=skin?.pawColor??(rag?'#fcfaf4':'#141314');
      const trace=()=>{ctx.beginPath();ctx.moveTo(left[0].x,left[0].y);for(const v of left.slice(1))ctx.lineTo(v.x,v.y);
        ctx.quadraticCurveTo(last[0]+dx*17,last[1]+dy*17,right[20].x,right[20].y);for(let k=19;k>=0;k--)ctx.lineTo(right[k].x,right[k].y);ctx.closePath();};
      const paint=(inside:boolean)=>{trace();const g=ctx.createLinearGradient(a[0],a[1],last[0]+.001,last[1]+.001);g.addColorStop(0,inside?'transparent':arm);g.addColorStop(.30,inside?'transparent':arm);g.addColorStop(.55,arm);g.addColorStop(.84,foot);g.addColorStop(1,foot);ctx.fillStyle=g;ctx.fill();
        if(stroke){const line=ctx.createLinearGradient(a[0],a[1],last[0]+.001,last[1]+.001);line.addColorStop(0,'transparent');line.addColorStop(.42,stroke);line.addColorStop(1,stroke);ctx.strokeStyle=line;ctx.lineWidth=1.65;ctx.lineJoin='round';ctx.stroke();}};
      ctx.save();
      if(!near)paint(false);
      else{ctx.save();this.traceSleepBodyPath(ctx,breath,0);ctx.rect(-1500,-1500,3000,3000);ctx.clip('evenodd');paint(false);ctx.restore();
        ctx.save();this.traceSleepBodyPath(ctx,breath,0);ctx.clip();paint(true);ctx.restore();}
      ctx.restore();
    }
  }

  private drawRestingFrontPaw(ctx: CanvasRenderingContext2D, paw: PawState, breath: number): void {
    // 同一雙前腳使用同一條連續曲線，由自然坐姿逐漸收成伏睡，不切換獨立圖形。
    const w = this.sleepPose;
    const base = this.spinePoint(1, breath);
    const top = this.awakeSpinePoint(0.66, breath);
    const mid = this.awakeSpinePoint(0.84, breath);
    const sign = paw.side === 'left' ? -1 : 1;
    const tip = this.getRestingFrontPawPos(paw.side, breath);
    const skin = this.customSkin;
    const isRagdoll = this.catBreed === 'ragdoll';
    const armColor = skin?.armColor ?? (isRagdoll ? '#f9f6ef' : '#141314');
    const pawColor = skin?.pawColor ?? (isRagdoll ? '#fcfaf4' : '#141314');
    const mix = (a:number,b:number) => a+(b-a)*w;
    const outerAtBody = base.x + sign * 35;
    const innerAtBody = base.x + sign * 9.5;
    const joinY = base.y - 1;
    const bendY = base.y + 10;
    const outerControlX = outerAtBody +
      (outerAtBody - (mid.x + sign * 41)) * (bendY - joinY) / Math.max(1, joinY - mid.y);
    const innerControlX = innerAtBody +
      (innerAtBody - (top.x + sign * 6.5)) * (bendY - joinY) / Math.max(1, joinY - (top.y + 10));
    // 伏睡時保留原雙爪位置，但將露出的腕部縮短至下巴下方。
    // 舊根部高達鼻口附近，兩條前臂會疊在臉上，像兩根直立手指。
    const rootOuterX = mix(outerAtBody, base.x - 27 + sign * 28);
    const rootInnerX = mix(innerAtBody, base.x - 27 + sign * 4);
    const rootOuterY = mix(joinY, base.y - 13);
    const rootInnerY = mix(joinY, base.y - 12);
    const ctrlOuterX = mix(outerControlX, tip.x + sign * 16);
    const ctrlInnerX = mix(innerControlX, tip.x - sign * 9);
    const ctrlOuterY = mix(bendY, base.y - 9);
    const ctrlInnerY = mix(bendY, base.y - 10);
    const pawOuter = tip.x + sign * mix(13.5,14.2);
    const pawInner = tip.x - sign * mix(13.5,12.8);
    const toeY = tip.y + mix(10.5,10);
    const trace = () => {
      ctx.beginPath();
      ctx.moveTo(rootOuterX, rootOuterY);
      ctx.quadraticCurveTo(ctrlOuterX, ctrlOuterY, pawOuter, tip.y - mix(2,1));
      ctx.bezierCurveTo(pawOuter, tip.y + 5, tip.x + sign * 8, toeY, tip.x, toeY);
      ctx.bezierCurveTo(tip.x - sign * 8, toeY, pawInner, tip.y + 5, pawInner, tip.y - mix(2,1));
      ctx.quadraticCurveTo(ctrlInnerX, ctrlInnerY, rootInnerX, rootInnerY);
    };
    ctx.save();
    const coat = ctx.createLinearGradient(0, rootOuterY, 0, toeY);
    // 根部保留原胸毛，前臂逐步顯露，手套色從腕部延伸到腳掌。
    coat.addColorStop(0, armColor);
    coat.addColorStop(0.22, armColor);
    coat.addColorStop(mix(PAW_COAT_BLEND.start,.57),armColor);
    coat.addColorStop(mix(PAW_COAT_BLEND.end,.78),pawColor);
    coat.addColorStop(1,pawColor);
    trace();ctx.closePath();
    ctx.fillStyle=coat;ctx.fill();
    if(w>0){
      const edge=skin?.legLineColor ?? (isRagdoll?'rgba(93,81,72,0.72)':'rgba(210,212,216,0.72)');
      const outline=ctx.createLinearGradient(0,rootOuterY,0,toeY);
      outline.addColorStop(0,'rgba(0,0,0,0)');outline.addColorStop(.38,edge);outline.addColorStop(1,edge);
      ctx.globalAlpha *= w;
      ctx.strokeStyle=outline;ctx.lineWidth=1.55;ctx.lineCap='round';ctx.lineJoin='round';
      trace();ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * 按鍵的右後腳是一塊連續的肢體。
   * 一次畫在鍵盤上層（活動前腳下層），腳掌直接是肢體末端，
   * 不將腿放在鍵盤背後，也不另外疊一顆橢圓腳掌或弧形接點。
   */
  /**
   * 後腿與扁圓腳掌共用一次填色，不額外描邊或疊陰影。
   * 繪製於鍵盤上方，但裁掉身體輪廓內的部分，不會把後腿畫在腹部上。
   */
  private drawHindFoot(ctx: CanvasRenderingContext2D, breath: number): void {
    if (this.hindFootAlpha < 0.025 || this.privacyMode) return;
    const { root, toe } = this.getHindFootGeometry(breath);
    const skin = this.customSkin;
    const isRagdoll = this.catBreed === 'ragdoll';
    const pawColor = skin?.pawColor ?? (isRagdoll ? '#f7f4ed' : '#141314');
    const legColor = skin?.pattern === 'calico' ? (skin.calicoPatchColor ?? skin.furColor)
      : skin?.pattern === 'siamese' ? skin.armColor
      : skin?.furColor ?? (isRagdoll ? '#f6f2ea' : '#141314');

    ctx.save();
    // 整條後腿仍在鍵盤前景；只有被身體遮住的根部需要退到身體後面。
    this.clipHindOutsideBody(ctx, breath);
    ctx.globalAlpha = Math.min(1, this.hindFootAlpha);
    const coat = ctx.createLinearGradient(root.x, root.y, toe.x, toe.y);
    coat.addColorStop(0, legColor);
    coat.addColorStop(0.76, legColor);
    coat.addColorStop(1, pawColor);
    ctx.fillStyle = coat;
    this.traceHindFootPath(ctx, root, toe);
    ctx.fill();
    // 後腳和腳掌共用同一條外緣，不對腳掌另外疊畫圓框。
    // 黑貓維持原本無外框；其餘品種採用各自已配置的爪 / 身體輪廓色。
    const outline = skin?.pawOutlineColor ?? skin?.outlineColor ??
      (isRagdoll ? '#5d5148' : null);
    if (outline) {
      ctx.strokeStyle = outline;
      ctx.lineWidth = 1.35;
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * 與前腳同樣使用水平扁圓腳掌 (13.5 × 10.5)，
   * 腿的末端深入掌心，讓同一次 fill 形成沒有縫隙的連續形狀。
   */
  /**
   * 後腿與水平扁圓腳掌共用一條連續封閉輪廓。
   * 圓弧只用作末端外緣；橢圓的兩個端點直接銜接後腿兩側，
   * 不再有獨立的圓形子路徑、縫隙或額外疊加的腳掌。
   */
  private traceHindFootPath(ctx: CanvasRenderingContext2D, root: Vec2, toe: Vec2): void {
    const dx = toe.x - root.x;
    const dy = toe.y - root.y;
    const length = Math.max(1, Math.hypot(dx, dy));
    const ux = dx / length;
    const uy = dy / length;
    const nx = -uy;
    const ny = ux;
    const rootRadius = 12.5;
    const ankleRadius = 9.5;
    const pawRx = 13.5;
    const pawRy = 10.5;

    // 後側左右兩端在同一顆扁圓腳掌上；沿面向鍵帽的一側走外弧。
    // 使用橢圓參數角度，確保曲線的起點就是後腿的終點。
    const rear = 0.38;
    const spread = Math.sqrt(1 - rear * rear);
    const angleOnPaw = (side: number): number =>
      Math.atan2(
        (-uy * rear + ny * side * spread) / pawRy,
        (-ux * rear + nx * side * spread) / pawRx,
      );
    const entryAngle = angleOnPaw(1);
    const exitAngle = angleOnPaw(-1);
    const onPaw = (angle: number): Vec2 => ({
      x: toe.x + pawRx * Math.cos(angle),
      y: toe.y + pawRy * Math.sin(angle),
    });
    const entry = onPaw(entryAngle);
    const exit = onPaw(exitAngle);
    // 與橢圓外緣相同的切線方向，腳踝進入腳掌時沒有折角。
    const tangent = (angle: number): Vec2 => ({
      x: pawRx * Math.sin(angle),
      y: -pawRy * Math.cos(angle),
    });
    const enterTangent = tangent(entryAngle);
    const leaveTangent = tangent(exitAngle);

    ctx.beginPath();
    ctx.moveTo(root.x + nx * rootRadius, root.y + ny * rootRadius);
    ctx.quadraticCurveTo(
      entry.x - enterTangent.x * 0.85, entry.y - enterTangent.y * 0.85,
      entry.x, entry.y,
    );
    // 逆時針沿腳掌外緣繞過前端，不畫完整圓圈，也不另起子路徑。
    ctx.ellipse(toe.x, toe.y, pawRx, pawRy, 0, entryAngle, exitAngle, true);
    ctx.quadraticCurveTo(
      exit.x + leaveTangent.x * 0.85, exit.y + leaveTangent.y * 0.85,
      root.x - nx * rootRadius, root.y - ny * rootRadius,
    );
    ctx.closePath();
  }

  /**
   * 僅遮掉落在既有身體輪廓內的後腳；沒有把整條腿移到鍵盤後面。
   * 沿用 BODY_SLICES 下半身尺寸，補上小幅抗鋸齒餘量。
   */
  private clipHindOutsideBody(ctx: CanvasRenderingContext2D, breath: number): void {
    const bellySwell = 1 + this.typingHunch * 0.008;
    const torso = BODY_SLICES.filter(slice => slice.t >= 0.47);
    const left: Vec2[] = [];
    const right: Vec2[] = [];
    const purrShift = this.squintAmount > 0.4
      ? Math.sin(this.elapsed * 22) * 0.45 * this.squintAmount : 0;
    for (const slice of torso) {
      // 入睡 / 醒來時活動後腳與尾巴的遮罩必須跟著實際變形的軀幹。
      const sp = this.awakeSpinePoint(slice.t, breath);
      const hw = slice.hw * bellySwell + 1.5;
      left.push(this.blendSleepContour(slice.t, -1, { x: sp.x + purrShift - hw, y: sp.y }, breath));
      right.push(this.blendSleepContour(slice.t, 1, { x: sp.x + purrShift + hw, y: sp.y }, breath));
    }
    ctx.beginPath();
    ctx.rect(-64, -64, this.logicalW + 128, this.logicalH + 128);
    // 偶奇裁切：矩形內減掉貓咪軀幹，僅容許外側後腿露出。
    ctx.moveTo(left[0].x, left[0].y - 12);
    ctx.lineTo(right[0].x, right[0].y - 12);
    for (const p of right) ctx.lineTo(p.x, p.y);
    const lastR = right[right.length - 1];
    const lastL = left[left.length - 1];
    const base = this.spinePoint(1, breath);
    // 身體真正底部只在中軸往下鼓約 6px：遮罩不能另加 8px
    // 否則會把已經伸出身體的後腿從中間切斷。
    ctx.quadraticCurveTo(base.x + purrShift, base.y + 3.5, lastL.x, lastL.y);
    for (let i = left.length - 1; i >= 0; i--) {
      ctx.lineTo(left[i].x, left[i].y);
    }
    ctx.closePath();
    ctx.clip('evenodd');
  }

  private drawPetSparkles(ctx: CanvasRenderingContext2D): void {
    if (this.privacyMode || this.petSparkles.length === 0) return;
    ctx.save();
    ctx.fillStyle = this.customSkin?.eyeColorBottom || (this.catBreed === 'ragdoll' ? '#a7ddff' : '#d4f044');
    for (const light of this.petSparkles) {
      const life = Math.max(0, 1 - light.age / light.life);
      ctx.globalAlpha = life * 0.72;
      ctx.beginPath();
      ctx.arc(light.x, light.y, light.radius * life, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawSleepMarks(ctx: CanvasRenderingContext2D): void {
    if (this.sleepiness < 0.55 || this.privacyMode) return;
    const head = this.spinePoint(0.12, 0);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = '700 13px "Segoe UI", system-ui, sans-serif';
    ctx.fillStyle = this.getClosedEyeColor(this.customSkin ?? undefined);
    for (let i = 0; i < 3; i++) {
      const phase = (this.elapsed * 0.55 + i / 3) % 1;
      ctx.globalAlpha = this.sleepiness * (1 - phase) * 0.72;
      ctx.fillText('Z', head.x + 60 + i * 8, head.y - 6 - phase * 35 - i * 4);
    }
    ctx.restore();
  }

  private updatePaw(paw: PawState, dt: number, now: number): void {
    const liveMouseX = this.mouseBaseX + this.mouseOffsetX;
    const liveMouseY = this.mouseBaseY + this.mouseOffsetY;

    if((this.socialPose.knead>.015||this.idlePose.pawReach>.015||Math.abs(this.musicPose.paw)>.015)&&paw.mode==='mouse'&&!this.mouseLeftDown&&!this.mouseRightDown&&!this.mouseMiddleDown&&!this.heldKeys[paw.side])paw.mode='idle';
    if (paw.mode === 'mouse') {
      const lrBias = this.mouseLeftPress - this.mouseRightPress;
      const anyClickPress = Math.max(this.mouseLeftPress, this.mouseRightPress, this.mouseMiddlePress);
      // 握持落點跟著同一個滑鼠立體模型，而不是另外對平面橢圓估算。
      const grip = this.projectMouseSurfacePoint(1 + lrBias * 6.4, -0.12 + anyClickPress * 0.18);
      paw.target = { x: liveMouseX + grip.x, y: liveMouseY + grip.y };
      const stillHolding =
        this.mouseLeftDown ||
        this.mouseRightDown ||
        this.mouseMiddleDown ||
        now - this.lastMouseMoveAt < 2200;
      if (!stillHolding) {
        paw.mode = 'idle';
      }
    } else if (paw.mode === 'poke') {
      paw.pokeTime += dt;
      if (paw.pokeTime > 0.13) {
        if (paw.side === 'left' && (this.mouseLeftDown || this.mouseRightDown || now - this.lastMouseMoveAt < 450)) {
          paw.mode = 'mouse';
        } else if (now - this.lastAnyKeyAt < 650) {
          paw.mode = 'curled';
        } else {
          paw.mode = 'idle';
        }
      }
    } else if (paw.mode === 'curled') {
      if (now - this.lastAnyKeyAt > 680) {
        paw.mode = 'idle';
      }
    }

    const p=this.idlePose,extra=paw.side==='right'?p.pawReach:p.leftPawReach,dance=Math.max(0,(paw.side==='right'?1:-1)*this.musicPose.paw);
    const drag=this.lifePose.drag;
    const gesture = Math.max(p.stretch,paw.side==='right'?p.lickReach:0,this.socialPose.knead,extra,dance,drag);
    if (!this.privacyMode && !this.heldKeys[paw.side] && paw.mode==='idle' && gesture>.015) paw.mode='gesture';
    if(paw.mode==='gesture' && (gesture<=.015||this.privacyMode))paw.mode='idle';
    if(paw.mode==='gesture'){
      const rest=this.getRestingFrontPawPos(paw.side,0),sign=paw.side==='left'?-1:1;
      if(drag>.015){paw.target={x:rest.x+sign*9*drag,y:rest.y+34*drag};}
      else if(this.socialPose.knead>.015){const k=paw.side==='left'?this.socialPose.kneadLeft:this.socialPose.kneadRight;
        paw.target={x:rest.x+sign*5*this.socialPose.knead,y:rest.y-7*this.socialPose.knead+16*k};
      }else if(extra>.015&&p.pawTarget){
        const head=this.spinePoint(.24,0),tail=this.getTailPose();let x=rest.x+sign*4,y=rest.y-24;
        if(p.pawTarget==='face'){const q=this.projectHeadSurface(this.faceTurnX*.72+p.pawX*42,p.pawY*52,12),a=this.headTilt;x=head.x+q.x*Math.cos(a)-q.y*Math.sin(a);y=head.y+q.x*Math.sin(a)+q.y*Math.cos(a);}
        else if(p.pawTarget==='tail'){x=tail.endX;y=tail.endY;const sh=this.getLiveShoulder(paw,0);[x,y]=limitForepaw([sh.x,sh.y],[x,y],CAT_RIG.shoulderHeight2D);}
        else if(p.pawTarget==='play'){const target=this.getPlayPoint(p.pawX,p.pawY);x=target.x;y=target.y;}
        else if(p.pawTarget==='keyboard'){const id=(paw.side==='left')===(this.keyboardOrientation==='cat')?'l':'a',spec=getKeyboardLayout(this.keyboardLayout).keys.find(k=>k.id===id);if(spec){const q=this.getKeyWorldCenter(spec);x=q.x;y=q.y;}}
        else if(p.pawTarget==='hold'){const target=this.getFoodPoint(p.playY),half=p.playTarget==='note'?20:p.playTarget==='gift'?14:11;x=target.x+sign*half;y=target.y+6;}
        const sh=this.getLiveShoulder(paw,0);
        const [limitedX,limitedY]=limitCompanionPaw([sh.x,sh.y],[rest.x+(x-rest.x)*extra,rest.y+(y-rest.y)*extra],CAT_RIG.shoulderHeight2D);
        paw.target={x:limitedX,y:limitedY};
      }else if(dance>.015){paw.target={x:rest.x+sign*7*dance,y:rest.y-25*dance};
      }else if(paw.side==='right'&&this.idlePose.lickReach>0){
        const head=this.spinePoint(.24,0),mouth=this.projectHeadSurface(this.faceTurnX*.72+5,23,12),a=this.headTilt;
        const x=head.x+mouth.x*Math.cos(a)-mouth.y*Math.sin(a)+8;
        const y=head.y+mouth.x*Math.sin(a)+mouth.y*Math.cos(a)+8;
        const w=this.idlePose.lickReach;
        paw.target={x:rest.x+(x-rest.x)*w,y:rest.y+(y-rest.y)*w};
      }else paw.target={x:rest.x+sign*12*this.idlePose.stretch,y:rest.y+14*this.idlePose.stretch};
    }else if (paw.mode === 'curled') {
      paw.target = this.getLiveCurledPawPos(paw, 0);
    } else if (paw.mode === 'idle') {
      paw.target = this.getRestingFrontPawPos(paw.side, 0);
    }

    const wantIdle = paw.mode === 'idle' ? 1 : 0;
    const wantCurl = paw.mode === 'curled' ? 1 : 0;
    const blendRate = 1 - Math.exp(-20 * dt);
    paw.idleWeight += (wantIdle - paw.idleWeight) * blendRate;
    paw.curlWeight += (wantCurl - paw.curlWeight) * blendRate;

    // 與後腳共用具速度連續性的臨界阻尼；不在每幀清空前爪速度。
    const followRate = paw.mode === 'poke' ? 36 : paw.mode === 'mouse' ? 30 : 24;
    this.followPawSmoothly(paw.pos, paw.target, paw.vel, dt, followRate);

    // 確保貓爪敲擊鍵盤時，爪尖始終保持在鍵盤表面之內
    if (paw.mode === 'poke') {
      const clamped = this.clampToKeyboardSurface(paw.pos);
      if (clamped.y < paw.pos.y || Math.abs(clamped.x - paw.pos.x) > 0.01) {
        paw.pos.x = clamped.x;
        paw.pos.y = Math.min(paw.pos.y, clamped.y);
        paw.vel.x = 0;
        paw.vel.y = 0;
      }
    }

    paw.impactSquash = Math.max(0, paw.impactSquash - dt * 7.5);

    for (const s of paw.smears) {
      s.alpha -= dt * 3.8;
    }
    paw.smears = paw.smears.filter((s) => s.alpha > 0.02);
  }

  // ---- 高擬真比例繪製 ----

  private getRenderFrame(){
    const {w}=renderViewport(this.canvas,this.embedded);
    return sharedRenderFrame(this.keyboardLayout,this.canvas.width,this.canvas.height,this.embedded,this.renderScale,this.canvas.width/w);
  }

  /** Draw an actual character layer to the shared canvas. The second actor has its own
   * skin, limbs, controllers and pose; neither actor renders a second desk. */
  /** Walking limb roots follow the deformed torso. Paw targets stay on the floor
   * during stance and use the shared distance-based swing trajectory. */
  /** All four limbs use one continuous shape, including the seated endpoint.
   * The back pass preserves the external silhouette; the front pass covers the
   * torso edge where the chest/thigh and near leg are actually connected. */
  private handoverShape(breath=this.lifePose.breath,purrShift=0){
    const p=this.appearancePose;
    const {leftPts,rightPts}=this.getBodyContour(breath,purrShift,0);
    const h=this.spinePoint(.24,breath,0),hy=this.spinePoint(.11,breath,0).y-h.y;
    const local=(v:Vec2)=>({x:v.x-this.catCenterX-purrShift,y:v.y-this.catBaseY});
    const crown=local({x:h.x+purrShift-hy*Math.sin(this.headTilt),y:h.y+hy*Math.cos(this.headTilt)});
    const base=this.spinePoint(1,breath,0);
    const seated=seatedBodyCubics(leftPts.map(local),rightPts.map(local),crown,local({x:base.x+purrShift,y:base.y}),this.headTilt);
    const face=this.spinePoint(.24,breath);
    const outline=blendHandoverOutline2D(seated,p,this.headTilt,local({x:face.x+purrShift,y:face.y}));
    const drop=this.keyboardLayout==='108'?23:19;
    const home=(pose:Readonly<AppearancePose>,i:number)=>handoverFootHome2D(pose,i,drop);
    const ground=(pose:Readonly<AppearancePose>)=>handoverGround2D(pose,this.appearanceGroundLeft,this.appearanceGroundRight,this.appearanceRearLane,306);
    this.appearanceGaitPlan=felineGaitPlan(this.appearanceGaitPlan,p,this.appearanceGroundLeft,this.appearanceGroundRight,home,[this.keyboardLayout,drop,this.appearanceRearLane].join(':'),ground);
    const feet=sampleFelineFeet(this.appearanceGaitPlan,p,this.appearanceGroundX,this.appearanceGroundY);
    const legs=[0,1,2,3].map(i=>handoverLegShape2D(p,i,feet[i]??appearanceGroundFoot(p,i,this.appearanceGroundX),this.keyboardLayout==='108'?23:19,outline.points));
    return {outline,legs};
  }
  /** Torso and face paint share exactly one closed contour. Legs are painted
   * separately by drawWalkingLegs, never unioned into a face clipping path. */
  private traceHandoverTorso(ctx:CanvasRenderingContext2D,breath:number,purrShift:number):void{
    const g=this.handoverShape(breath,purrShift);ctx.beginPath();ctx.save();ctx.translate(this.catCenterX+purrShift,this.catBaseY);
    traceHandoverOutline2D(ctx,g.outline);ctx.restore();
  }
  private traceHandoverHead(ctx:CanvasRenderingContext2D,breath:number,purrShift:number):void{
    const g=this.handoverShape(breath,purrShift);ctx.beginPath();ctx.save();ctx.translate(this.catCenterX+purrShift,this.catBaseY);
    traceHandoverHead2D(ctx,g.outline);ctx.restore();
  }
  /** Base coat must be opaque even if the decorative radial gradient has an
   * uncovered region when the head and rump move apart. Idle is unchanged. */
  private fillBodyCoat(ctx:CanvasRenderingContext2D,color:string,gradient:CanvasGradient):void{
    if(this.appearancePose.stand>0){
      ctx.fillStyle=color;ctx.fill();
      ctx.save();ctx.shadowBlur=0;ctx.shadowOffsetX=ctx.shadowOffsetY=0;
      ctx.fillStyle=gradient;ctx.fill();ctx.restore();
    }else{ctx.fillStyle=gradient;ctx.fill();}
  }
  private strokeHandoverBoundary(ctx:CanvasRenderingContext2D,purrShift:number,color:string|null):void{
    if(!color)return;const g=this.handoverShape(this.lifePose.breath,purrShift);ctx.save();ctx.translate(this.catCenterX+purrShift,this.catBaseY);
    ctx.shadowBlur=0;ctx.shadowOffsetX=ctx.shadowOffsetY=0;ctx.strokeStyle=color;ctx.lineWidth=1.8;ctx.lineJoin='round';ctx.lineCap='round';
    // Draw all outlines below the united fill so internal root edges disappear.
    ctx.beginPath();traceHandoverOutline2D(ctx,g.outline);ctx.stroke();
    for(const leg of g.legs)if(leg.depth>=.5){ctx.beginPath();traceHandoverLegShape2D(ctx,leg);ctx.stroke();}
    ctx.restore();
  }
  private drawWalkingLegs(ctx:CanvasRenderingContext2D,breath:number,frontLayer:boolean,purrShift=0):void{
    const skin=this.customSkin,rag=this.catBreed==='ragdoll',g=this.handoverShape(breath,purrShift);
    const arm=skin?.armColor??(rag?'#f9f6ef':'#141314'),paw=skin?.pawColor??(rag?'#fcfaf4':'#141314');
    const edge=skin?.pawOutlineColor??skin?.outlineColor??(rag?'#5d5148':null);
    const legLine=skin?.legLineColor??(rag?'rgba(93,81,72,.68)':'rgba(210,212,216,.62)');
    ctx.save();ctx.translate(this.catCenterX+purrShift,this.catBaseY);ctx.shadowBlur=0;
    const torso=()=>{ctx.beginPath();traceHandoverOutline2D(ctx,g.outline);};
    for(const leg of [...g.legs].sort((a,b)=>a.depth-b.depth)){
      const near=leg.depth>=.5;if(frontLayer!==near)continue;
      const {rx,ry,fx,fy}=leg;
      const legPath=()=>{ctx.beginPath();traceHandoverLegShape2D(ctx,leg);};
      const coat=(rootBlend:boolean)=>{
        const grad=ctx.createLinearGradient(rx,ry,fx,fy+10);
        grad.addColorStop(0,rootBlend?'transparent':arm);
        grad.addColorStop(.28,rootBlend?'transparent':arm);grad.addColorStop(.48,arm);
        grad.addColorStop(PAW_COAT_BLEND.start,arm);grad.addColorStop(PAW_COAT_BLEND.end,paw);grad.addColorStop(1,paw);
        return grad;
      };
      if(!near){
        ctx.save();legPath();ctx.fillStyle=coat(false);ctx.fill();
        ctx.globalAlpha*=.10*(1-leg.depth);ctx.fillStyle='#201a18';ctx.fill();ctx.restore();
        if(edge){legPath();ctx.strokeStyle=edge;ctx.lineWidth=1.6;ctx.lineJoin='round';ctx.stroke();}
        continue;
      }
      // The exposed limb is opaque, while the shoulder and thigh blend only
      // INSIDE the already painted torso. No straight white cut at the root.
      ctx.save();torso();ctx.rect(-1000,-1000,2000,2000);ctx.clip('evenodd');
      legPath();ctx.fillStyle=coat(false);ctx.fill();ctx.restore();
      ctx.save();torso();ctx.clip();
      // Near shoulders/thighs may overlap the lowered head in projection.
      // Paint the exposed leg normally, but never overpaint facial fur.
      ctx.beginPath();traceHandoverHead2D(ctx,g.outline);ctx.rect(-1000,-1000,2000,2000);ctx.clip('evenodd');
      legPath();ctx.fillStyle=coat(true);ctx.fill();
      const line=ctx.createLinearGradient(rx,ry,fx,fy+10);
      line.addColorStop(0,'transparent');line.addColorStop(.23,'transparent');line.addColorStop(.48,legLine);line.addColorStop(1,legLine);
      ctx.strokeStyle=line;ctx.lineWidth=rag?1.55:skin?1.5:1.4;ctx.lineJoin='round';ctx.lineCap='round';ctx.stroke();ctx.restore();
    }
    ctx.restore();
  }
  /** Exact normal seated painter is the endpoint of the geometric morph.
   * Blend aligned actor layers only, never the desk or the animation clock. */
  private paintAppearanceLayer(ctx:CanvasRenderingContext2D,frame:ReturnType<typeof sharedRenderFrame>,cw:number,layer:'tail'|'body'|'front'):void{
    const p=this.appearancePose,w=Math.max(0,Math.min(1,p.stand/.24));
    if(p.hidden||layer==='tail'||w<=0||w>=1){this.paintAppearanceLayerRaw(ctx,frame,cw,layer);return;}
    const amount=w*w*(3-2*w);
    const pair=this.appearanceBlendLayers??(this.appearanceBlendLayers=[document.createElement('canvas'),document.createElement('canvas')]);
    const matrix=ctx.getTransform(),width=ctx.canvas.width,height=ctx.canvas.height;
    const prepare=(c:HTMLCanvasElement)=>{
      if(c.width!==width||c.height!==height){c.width=width;c.height=height;}
      const target=c.getContext('2d')!;
      target.setTransform(1,0,0,1,0,0);target.globalAlpha=1;target.globalCompositeOperation='source-over';target.clearRect(0,0,width,height);
      target.setTransform(matrix);return target;
    };
    const standing=prepare(pair[0]),seated=prepare(pair[1]);
    this.paintAppearanceLayerRaw(standing,frame,cw,layer);
    try{
      this.appearancePose={...p,stand:0,facing:0,walk:0,turnStep:0,headDip:0,headReach:0,arch:0};
      this.paintAppearanceLayerRaw(seated,frame,cw,layer);
    }finally{this.appearancePose=p;}
    // Premultiplied RGBA weighted sum avoids a transparent overlapping torso.
    seated.setTransform(1,0,0,1,0,0);
    seated.globalCompositeOperation='destination-in';seated.globalAlpha=1-amount;seated.fillStyle='#fff';seated.fillRect(0,0,width,height);
    seated.globalCompositeOperation='lighter';seated.globalAlpha=amount;seated.drawImage(pair[0],0,0);
    seated.globalCompositeOperation='source-over';seated.globalAlpha=1;
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(pair[1],0,0);ctx.restore();
  }
  private paintAppearanceLayerRaw(ctx:CanvasRenderingContext2D,frame:ReturnType<typeof sharedRenderFrame>,cw:number,layer:'tail'|'body'|'front'):void{
    const p=this.appearancePose;
    if(p.hidden)return;
    const breath=this.lifePose.breath;
    const purrShift=this.squintAmount>.4?Math.sin(this.elapsed*22)*.45*this.squintAmount:0;
    ctx.save();
    try{
      if(p.active||p.shift!==0||p.travel!==0){
        // 使用正式鍵盤底面投影與滑鼠的最大移動包絡，而非固定畫布距離。
        const camera=this.getDeskCamera(),board=this.keyboardRectangle(0,0,0);
        const boardLeft=this.kbCenterX+Math.min(board.tl.x,board.bl.x),boardRight=this.kbCenterX+Math.max(board.tr.x,board.br.x);
        const rear=this.kbCenterY+board.tl.y;
        const floorY=this.mouseBaseY-16+5-this.kbCenterY-camera.originY;
        const mouseDepth=floorY*camera.focal/(camera.focal*camera.sin+floorY*camera.cos);
        const mouseRear=this.kbCenterY+this.projectDeskPoint(0,mouseDepth-45,0,camera).y;
        const limits=handoverTravelBounds(this.catCenterX,-frame.offsetX/frame.scale,(cw-frame.offsetX)/frame.scale,Math.min(boardLeft,this.mouseBaseX-40),Math.max(boardRight,this.mouseBaseX+40),155,306);
        this.appearanceGroundLeft=limits.left;this.appearanceGroundRight=limits.right;
        this.appearanceRearLane=handoverRearLane(Math.min(rear,mouseRear),this.catBaseY,43,4);
        const [x,y]=handoverGround2D(p,limits.left,limits.right,this.appearanceRearLane,306);
        this.appearanceGroundX=x;this.appearanceGroundY=y;
        ctx.translate(x*306,y*306);
      }
      if(layer==='tail'){this.drawTail(ctx);return;}
      if(layer==='body'){
        const standing=p.stand>.0001;
        if(standing)this.drawWalkingLegs(ctx,breath,false,purrShift);else if(this.restRigWeight>.001&&!p.active)this.drawSleepLimbs(ctx,breath,false);else this.drawRestingHindPaws(ctx,breath);
        this.drawCatBody(ctx,breath,purrShift);this.drawHeadphones(ctx,breath,purrShift);
        if(!standing){this.drawPaw(ctx,this.leftPaw,breath,'resting');this.drawPaw(ctx,this.rightPaw,breath,'resting');}return;
      }
      if(this.tailPressWeight>0.001&&!this.privacyMode&&!p.active){
        ctx.save();this.clipHindOutsideBody(ctx,breath);this.drawTail(ctx,true);ctx.restore();
      }
      if(this.restRigWeight>.001&&!p.active)this.drawSleepLimbs(ctx,breath,true);
      else{if(!p.active)this.drawHindFoot(ctx,breath);
      if(p.stand<=.0001){this.drawPaw(ctx,this.leftPaw,breath,'active');this.drawPaw(ctx,this.rightPaw,breath,'active');}}
      if(!p.active&&!this.appearanceActor){this.drawSleepMarks(ctx);this.drawLifeFx(ctx);this.drawMotionExtras(ctx);this.drawPetSparkles(ctx);}
    }finally{ctx.restore();}
  }

  private render(): void {
    const ctx=this.ctx,cw=this.canvas.width,ch=this.canvas.height;
    ctx.clearRect(0,0,cw,ch);ctx.save();
    const frame=this.getRenderFrame();ctx.translate(frame.offsetX,frame.offsetY);ctx.scale(frame.scale,frame.scale);
    const scruff=sampleScruffPose(this.lifePose.drag,this.lifePose.dragging,this.elapsed,this.kinkTail);
    this.canvas.dataset.scruffPhase=scruff.phase;
    this.canvas.dataset.sleepPosture=this.sleepPose>.001?this.lifePose.sleepPosture.id:'awake';
    this.canvas.dataset.sleepTransition=this.lifePose.sleepPosture.transitioning?'true':'false';
    this.canvas.dataset.stretchRig=String(this.stretchRigWeight);
    if(scruff.active&&!this.appearancePose.active&&!this.appearancePartner){
      const breath=this.lifePose.breath,head=this.spinePoint(.24,breath);
      ctx.translate(this.catCenterX,this.catTopY+12);
      drawScruff2D(ctx,scruff,this.spatialSkin,this.collarColor,()=>{
        // 正式頭部的五官、毛色及耳朵不重畫；圓弧遮罩只取頭部，避免坐姿胸腹殘留。
        ctx.beginPath();ctx.moveTo(-92,-96);ctx.lineTo(92,-96);ctx.lineTo(92,9);
        ctx.bezierCurveTo(65,10,58,26,38,36);ctx.quadraticCurveTo(0,55,-38,36);
        ctx.bezierCurveTo(-58,26,-65,10,-92,9);ctx.closePath();ctx.clip();
        ctx.rotate(-this.headTilt);ctx.translate(-head.x,-head.y);
        const collar=this.collarColor;this.collarColor='none';
        try{this.drawCatBody(ctx,breath,0);}finally{this.collarColor=collar;}
      },this.bellColor,this.bellVisible);
      ctx.restore();return; // 拎起 / 放下期間不繪製任何鍵鼠、氣泡或一般四肢。
    }
    const actors=this.appearancePartner?[this,this.appearancePartner]:[this];
    for(const actor of actors)actor.paintAppearanceLayer(ctx,frame,cw,'tail');
    this.drawMiniMouse(ctx);
    for(const actor of actors)actor.paintAppearanceLayer(ctx,frame,cw,'body');
    this.drawCachedKeyboard(ctx);
    for(const actor of actors)actor.paintAppearanceLayer(ctx,frame,cw,'front');
    if(this.showKeyBubbles&&!this.privacyMode&&!this.appearancePose.active&&!this.appearancePartner)this.drawKeyBubbles(ctx);
    ctx.restore();
  }

  private getPlayPoint(x:number,y:number):Vec2{
    const root=this.spinePoint(.76,0);return {x:Math.max(18,Math.min(this.logicalW-18,root.x+82*x)),y:root.y-45-55*y};
  }
  private getFoodPoint(y:number):Vec2{
    const h=this.spinePoint(.24,0),q=this.projectHeadSurface(this.faceTurnX*.72,32,12),a=this.headTilt;
    return {x:h.x+q.x*Math.cos(a)-q.y*Math.sin(a),y:h.y+q.x*Math.sin(a)+q.y*Math.cos(a)+12-y*65};
  }
  private drawMotionExtras(ctx:CanvasRenderingContext2D):void{
    if(this.privacyMode)return;
    const p=this.idlePose,k=this.keyReactionPose,h=this.spinePoint(.24,0);
    if(p.playTarget&&p.playAlpha>.001){
      const q=isHeldProp(p.playTarget)?this.getFoodPoint(p.playY):this.getPlayPoint(p.playX,p.playY);
      if(isHeldProp(p.playTarget)&&p.propGrip>.001){q.x+=(.5*(this.leftPaw.pos.x+this.rightPaw.pos.x)-q.x)*p.propGrip;q.y+=(.5*(this.leftPaw.pos.y+this.rightPaw.pos.y)-6-q.y)*p.propGrip;}
      const size=p.playTarget==='note'?50:p.playTarget==='gift'?36:p.playTarget==='water'||p.playTarget==='coffee'?33:p.playTarget==='cup'?35:p.playTarget==='fish'?33:p.playTarget==='treat'?24:28;
      drawMotionGlyph(ctx,p.playTarget,q.x,q.y,size*p.propScale,p.playAlpha,p.propRotation);
    }
    if(p.glyph)drawMotionGlyph(ctx,p.glyph,h.x+58,h.y-48,p.glyph==='break-note'||p.glyph==='cake'?52:27,p.glyphAlpha);
    if(p.snow>.001)for(let i=0;i<12;i++){const s=snowParticle(i,p.progress);drawMotionGlyph(ctx,'snow-flake',this.logicalW*s.x,this.logicalH*s.y,9*s.size,p.snow*s.alpha);}
    if(k.glyph)drawMotionGlyph(ctx,k.glyph,h.x-57,h.y-40+k.offset,29,k.alpha);
    const env=this.musicPose.environment;if(env.shush>.01)drawMotionGlyph(ctx,'meeting-shush',h.x+59,h.y-46,31,env.shush);
    if(env.bands){ctx.save();ctx.fillStyle='rgba(174,147,217,.75)';for(let i=0;i<8;i++){const height=2+env.bands[i]*24;ctx.fillRect(h.x-94+i*7,h.y-47-height,4,height);}ctx.restore();}
  }
  private drawHeadphones(ctx:CanvasRenderingContext2D,breath:number,purrShift:number):void{
    const w=this.musicPose.headphones;if(w<.005)return;
    const h=this.spinePoint(.24,breath);ctx.save();ctx.translate(h.x+purrShift,h.y-17*(1-w));ctx.rotate(this.headTilt);ctx.globalAlpha=w;
    // 以頭部曲線與透視控制耳罩位置；不改變耳朵、毛色及原始臉部。
    ctx.strokeStyle='#242638';ctx.lineWidth=9;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(-53,-5);ctx.bezierCurveTo(-57,-68,57,-68,53,-5);ctx.stroke();
    ctx.strokeStyle='#58596e';ctx.lineWidth=3;ctx.beginPath();ctx.moveTo(-52,-10);ctx.bezierCurveTo(-50,-62,50,-62,52,-10);ctx.stroke();
    for(const side of [-1,1]){const x=side*(51-this.headYaw*2);ctx.fillStyle='#303344';ctx.beginPath();ctx.ellipse(x,4,11,20,side*.1,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#77758f';ctx.lineWidth=1.7;ctx.stroke();ctx.fillStyle='#a8dfd6';ctx.beginPath();ctx.ellipse(x+side*3,5,3.5,12,side*.1,0,Math.PI*2);ctx.fill();}
    ctx.restore();
  }

  private drawLifeFx(ctx:CanvasRenderingContext2D):void{
    if(this.privacyMode)return;
    const p=this.lifePose;
    if(p.anger>.25){
      const head=this.spinePoint(.12,0);ctx.save();ctx.translate(head.x-66,head.y-12);
      ctx.globalAlpha=Math.min(1,(p.anger-.25)/.4);ctx.strokeStyle='#e26370';ctx.lineWidth=2.3;ctx.lineCap='round';
      for(let i=0;i<4;i++){ctx.save();ctx.rotate(i*Math.PI/2);ctx.beginPath();ctx.moveTo(-8,-2);ctx.quadraticCurveTo(-2,-2,-2,-8);ctx.stroke();ctx.restore();}ctx.restore();
    }
    if(p.impact>.04&&this.tailHeld.size===0){
      const tail=this.getTailPose();
      drawMotionGlyph(ctx,'thump',tail.endX,tail.endY+6,38*(1.1-.25*p.impact),p.impact);
    }
  }

  public getTailDemoKey():KeySpec{return tailDemoKey(this.keyboardLayout,this.keyboardOrientation,key=>this.canReachTailKey(key));}
  public tailDemoUsesTail():boolean{return this.canReachTailKey(this.getTailDemoKey());}
  private canReachTailKey(spec:KeySpec):boolean{
    const hip=this.awakeSpinePoint(.84,0),target=this.getKeyWorldCenter(spec);
    // 只判定固定弧長是否可解；真正繪製時才建立完整曲線。
    return !!tailTapControls([hip.x+43,hip.y-2],[target.x,target.y],TAIL_SCREEN_LENGTH,[1,-.4]);
  }
  private getTailPose() {
    const speed = 0.9 + this.huntIntensity * 2.7 + this.typingEnergy * 0.65 - this.sleepiness * 0.45;
    const drift = Math.sin(this.elapsed * Math.max(0.35,speed)) * (1.4 + this.huntIntensity*2.5 + 7*this.idlePose.tailSway + 5*this.lifePose.typing);
    const thump=this.tailHeld.size===0?this.lifePose.anger*(1-this.sleepPose)*(1-this.socialPose.alert):0;
    const retract=this.tailHeld.size===0?this.socialPose.tailRetract:0,puff=this.tailHeld.size===0?this.socialPose.puff:0,near=this.tailHeld.size===0?this.idlePose.tailNear:0;
    const lift=this.lifePose.thumpLift,lash=this.lifePose.thumpLash;
    const p=this.appearancePose;
    const hip = this.awakeSpinePoint(0.84,0);
    const hipX=hip.x+(this.catCenterX-hip.x)*p.stand;
    const hipY=hip.y+(this.catTopY+.84*this.catHeight-hip.y)*p.stand;
    const w = 0; // 睡姿由下方的共用尾巴關節完整取代，不再套用固定伏睡目標。
    const x = hipX+56, y=hipY-2;
    const mix=(a:number,b:number)=>a+(b-a)*w;
    // 保留原根部與單一尾巴，只有睡眠曲線外擴：中段實際繞過臀部，
    // 尾尖沿身體下緣收回，不再整條藏在身體後方或疊加第二條尾巴。
    const seated={
      startX:mix(x-13,this.catCenterX+48),startY:mix(y,this.catBaseY-38),
      cp1X:mix(x+40,this.catCenterX+134),cp1Y:mix(y+4+drift*.25-lift*12*thump,this.catBaseY-44),
      cp2X:mix(x+57+lash*17*thump,this.catCenterX+122),cp2Y:mix(y-34+drift*.45+(32-lift*46)*thump,this.catBaseY+7),
      endX:mix(x+88+drift*.35+lash*23*thump-30*retract-12*puff-63*near+this.appearancePose.tail*14,this.catCenterX+37),endY:mix((y-35+drift-29*puff+15*retract-20*near)*(1-thump)+(this.catBaseY-4-lift*54)*thump,this.catBaseY+10),
    };
    // A relaxed seated tail is curved outward; joy raises it, alarm lowers it,
    // sleep retains the original wrap, and angry desk thumps keep priority.
    const joy=Math.max(this.socialPose.joy,this.squintAmount*.65)*(1-w)*(1-thump)*(1-retract);
    const alarm=Math.max(this.huntIntensity*.70,retract*.80)*(1-w)*(1-thump);
    seated.cp2X-=joy*20;seated.cp2Y-=joy*43;seated.endX-=joy*35;seated.endY-=joy*75;
    seated.cp2Y+=alarm*25;seated.endY+=alarm*30;
    // 一般尾巴維持單一向上柔弧；不以尾端折返製造情緒。
    if(thump<.01){seated.cp2Y-=32*(1-retract);seated.endY-=54*(1-retract);seated.cp2X-=10;seated.endX-=31;}
    Object.assign(seated,tailControlsPose(fitTailLength(thump<.01?limitTailBend(tailPoseControls(seated)):tailPoseControls(seated),TAIL_SCREEN_LENGTH,false,true)));
    if(p.stand<=0){
      const wrap=this.idlePose.tailWrap*(1-this.restRigWeight)*(1-thump)*(1-retract)*(this.tailHeld.size||this.privacyMode||p.active?0:1);
      if(wrap>0){const c=tailPoseControls(seated),[x,y]=c[0];Object.assign(seated,tailControlsPose(wrapTailControls(c[0],TAIL_SCREEN_LENGTH,wrap,c,[[x+51,y+5],[x+73,this.catBaseY+7],[this.catCenterX+12,this.catBaseY+10]])));}
      const a=this.restRigWeight;if(a<=0)return seated;
      const q=sleepTail(this.restRigShape).map(sleepProject),keys=['start','cp1','cp2','end'] as const;
      for(let i=0;i<4;i++){const x=keys[i]+'X' as keyof typeof seated,y=keys[i]+'Y' as keyof typeof seated;seated[x]+=(this.catCenterX+q[i][0]-seated[x])*a;seated[y]+=(this.catBaseY+q[i][1]-seated[y])*a;}
      return tailControlsPose(fitTailLength(tailPoseControls(seated),TAIL_SCREEN_LENGTH,false,true));
    }
    const rump=handoverRump2D(p),yaw=p.facing*Math.PI/2,co=Math.cos(yaw),si=Math.sin(yaw);
    const bx=this.catCenterX+rump.x,by=this.catBaseY+rump.y;
    const controls=handoverTailControls(p);
    const project=(v:[number,number,number])=>({x:bx+110*(v[0]*co+v[2]*si),y:by+110*(-v[1]+.20*(v[2]*co-v[0]*si))});
    const q=controls.map(project);
    const walking={startX:q[0].x,startY:q[0].y,cp1X:q[1].x,cp1Y:q[1].y,cp2X:q[2].x,cp2Y:q[2].y,endX:q[3].x,endY:q[3].y};
    return tailControlsPose(fitTailLength(tailPoseControls({startX:seated.startX+(walking.startX-seated.startX)*p.stand,startY:seated.startY+(walking.startY-seated.startY)*p.stand,
      cp1X:seated.cp1X+(walking.cp1X-seated.cp1X)*p.stand,cp1Y:seated.cp1Y+(walking.cp1Y-seated.cp1Y)*p.stand,
      cp2X:seated.cp2X+(walking.cp2X-seated.cp2X)*p.stand,cp2Y:seated.cp2Y+(walking.cp2Y-seated.cp2Y)*p.stand,
      endX:seated.endX+(walking.endX-seated.endX)*p.stand,endY:seated.endY+(walking.endY-seated.endY)*p.stand}),TAIL_SCREEN_LENGTH,false,true));
  }

  private drawTail(ctx: CanvasRenderingContext2D, activeLayer = false): void {
    if(!activeLayer&&this.tailPressWeight>0.001&&!this.privacyMode)return;
    const {startX,startY,cp1X:initialCP1X,cp1Y:initialCP1Y,cp2X:initialCP2X,cp2Y:initialCP2Y,endX:initialEndX,endY:initialEndY}=this.getTailPose();
    let cp1X=initialCP1X,cp1Y=initialCP1Y,cp2X=initialCP2X,cp2Y=initialCP2Y,endX=initialEndX,endY=initialEndY;
    if(activeLayer){
      const a=this.tailPressWeight,lerp=(p:number,q:number)=>p+(q-p)*a;
      const target=tailTapControls([startX,startY],[this.tailPressPos.x,this.tailPressPos.y],TAIL_SCREEN_LENGTH,[1,-.4]);
      if(target){
        cp1X=lerp(cp1X,target[1][0]);cp1Y=lerp(cp1Y,target[1][1]);
        cp2X=lerp(cp2X,target[2][0]);cp2Y=lerp(cp2Y,target[2][1]);
        endX=lerp(endX,target[3][0]);endY=lerp(endY,target[3][1]);
      }
      const fitted=fitTailLength([[startX,startY],[cp1X,cp1Y],[cp2X,cp2Y],[endX,endY]],TAIL_SCREEN_LENGTH,false,true);
      [cp1X,cp1Y]=fitted[1];[cp2X,cp2Y]=fitted[2];[endX,endY]=fitted[3];
    }

    const segments=tailSegments2D({startX,startY,cp1X,cp1Y,cp2X,cp2Y,endX,endY},this.kinkTail?1:0);
    const tip=tailPoint2D(segments,1);endX=tip.x;endY=tip.y;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (this.customSkin) {
      const s = this.customSkin;
      const tailW = (s.tailFluffy ? 20.0 : 16.0)*(1+.75*this.socialPose.puff*(1-this.tailPressWeight));
      if (s.outlineColor) {
        ctx.shadowColor = 'rgba(30, 32, 40, 0.22)';
        ctx.shadowBlur = 4;
        ctx.shadowOffsetY = 1.5;
        ctx.strokeStyle = s.outlineColor;
        ctx.lineWidth = tailW + 3.4;
        traceTail2D(ctx,segments);
        ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;
      } else {
        ctx.shadowColor = 'rgba(18, 17, 18, 0.42)';
        ctx.shadowBlur = 1.6;
      }

      const tailGrad = ctx.createLinearGradient(startX, startY, endX, endY);
      tailGrad.addColorStop(0.0, s.tailColor);
      tailGrad.addColorStop(1.0, s.tailTipColor);
      ctx.strokeStyle = tailGrad;
      ctx.lineWidth = tailW;
      traceTail2D(ctx,segments);
      ctx.stroke();

      if (s.tailFluffy) {
        ctx.fillStyle = s.tailTipColor;
        ctx.beginPath();
        ctx.ellipse(endX + 1, endY, 11.8, 10.2, -0.15, 0, Math.PI * 2);
        ctx.fill();
      }

      // 啟用 tailStripes 時，繪製可愛的虎斑尾巴環紋
      if (s.tailStripes && (s.stripeColor || s.tailTipColor)) {
        const ringColor = s.stripeColor || s.tailTipColor;
        ctx.strokeStyle = ringColor;
        ctx.lineWidth = 3.2;
        ctx.shadowBlur = 0;
        for (const t of [0.24, 0.44, 0.64, 0.82]) {
          const point=tailPoint2D(segments,t),before=tailPoint2D(segments,t-.006),after=tailPoint2D(segments,t+.006);
          const bx=point.x,by=point.y,tx=after.x-before.x,ty=after.y-before.y;
          const tLen = Math.max(1, Math.hypot(tx, ty));
          const nx = (-ty / tLen) * (tailW * 0.42);
          const ny = (tx / tLen) * (tailW * 0.42);
          ctx.beginPath();
          ctx.moveTo(bx - nx, by - ny);
          ctx.lineTo(bx + nx, by + ny);
          ctx.stroke();
        }
      }

      ctx.restore();
      return;
    }

    if (this.catBreed === 'ragdoll') {
      // 蓬鬆的暖可可灰褐色布偶貓尾巴，參考實際貓咪照片
      ctx.shadowColor = 'rgba(48, 38, 30, 0.22)';
      ctx.shadowBlur = 4;
      ctx.shadowOffsetY = 1.5;
      ctx.strokeStyle = '#4e4239';
      ctx.lineWidth = 23.5*(1+.75*this.socialPose.puff*(1-this.tailPressWeight));
      traceTail2D(ctx,segments);
      ctx.stroke();

      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      const tailGrad = ctx.createLinearGradient(startX, startY, endX, endY);
      tailGrad.addColorStop(0.0, '#8d7e6f');
      tailGrad.addColorStop(0.5, '#726356');
      tailGrad.addColorStop(1.0, '#584b40');
      ctx.strokeStyle = tailGrad;
      ctx.lineWidth = 20.2*(1+.75*this.socialPose.puff*(1-this.tailPressWeight));
      traceTail2D(ctx,segments);
      ctx.stroke();

      // 同一條圓端漸層尾巴自然收尾，不再疊加硬質高光線或獨立尾尖色塊。
    } else {
      ctx.shadowColor = 'rgba(18, 17, 18, 0.45)';
      ctx.shadowBlur = 1.6;
      ctx.strokeStyle = '#141314';
      ctx.lineWidth = 16.0*(1+.75*this.socialPose.puff*(1-this.tailPressWeight));
      traceTail2D(ctx,segments);
      ctx.stroke();
    }

    ctx.restore();
  }

  /** 項圈沿既有頸部變形繪製，獨立於毛色；不改動角色姿勢、五官或輪廓。 */
  private drawCollar(ctx:CanvasRenderingContext2D,breath:number,purrShift:number,traceBodyPath:()=>void):void{
    const color=resolveCollarColor(this.collarColor);if(!color)return;
    const head=this.awakeSpinePoint(.24,breath),neck=this.awakeSpinePoint(.38,breath);
    const ang=this.headTilt/3,cs=Math.cos(ang),sn=Math.sin(ang);
    const awake=(side:number):Vec2=>{
      const x=(neck.x-head.x+side*49)*(1-Math.abs(this.headYaw)*.11)+this.headYaw*4;
      const y=neck.y-head.y;
      return {x:head.x+purrShift+x*cs-y*sn,y:head.y+x*sn+y*cs};
    };
    const posture=this.restRigShape,neckPoint=(nx:number,nz:number):Vec2=>{const q=sleepProject(sleepTorsoPoint(posture,.83,nx,nz));return {x:this.catCenterX+purrShift+q[0],y:this.catBaseY+q[1]};};
    const w=this.restRigWeight;
    const lerp=(a:Vec2,b:Vec2):Vec2=>({x:a.x+(b.x-a.x)*w,y:a.y+(b.y-a.y)*w});
    const left=lerp(awake(-1),neckPoint(-1,0));
    const right=lerp(awake(1),neckPoint(1,0));
    const bend=lerp({x:(left.x+right.x)*.5+this.headYaw*3,y:(awake(-1).y+awake(1).y)*.5+17},neckPoint(0,1));
    const bell={x:(left.x+2*bend.x+right.x)*.25,y:(left.y+2*bend.y+right.y)*.25};
    ctx.save();ctx.shadowBlur=0;ctx.shadowOffsetX=ctx.shadowOffsetY=0;
    traceBodyPath();ctx.clip();
    if(this.appearancePose.stand>0){
      // The collar belongs to the neck, never the face in a low head pose.
      this.traceHandoverHead(ctx,breath,purrShift);ctx.rect(-1000,-1000,2000,2000);ctx.clip('evenodd');
    }
    ctx.strokeStyle=color;ctx.lineWidth=6.2;ctx.lineCap='round';
    ctx.beginPath();ctx.moveTo(left.x,left.y);ctx.quadraticCurveTo(bend.x,bend.y,right.x,right.y);ctx.stroke();
    // 保持原有鈴鐺形狀、大小、掛點；顏色獨立，預設色完全沿用原值。
    if(!this.bellVisible){ctx.restore();return;}const colors=bellPalette(this.bellColor);
    ctx.strokeStyle=colors.loop;ctx.lineWidth=1.6;
    ctx.beginPath();ctx.ellipse(bell.x,bell.y+4,2.4,3,0,0,Math.PI*2);ctx.stroke();
    const y=bell.y+10;
    ctx.fillStyle=colors.base;ctx.beginPath();ctx.arc(bell.x,y,5.3,0,Math.PI*2);ctx.fill();
    ctx.fillStyle=colors.highlight;ctx.beginPath();ctx.arc(bell.x-1.6,y-1.8,1.4,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle=colors.shadow;ctx.lineWidth=1.25;ctx.beginPath();ctx.moveTo(bell.x-2.5,y+2.1);ctx.lineTo(bell.x+2.5,y+2.1);ctx.stroke();
    ctx.restore();
  }

  private drawCatBody(ctx: CanvasRenderingContext2D, breath: number, purrShift: number): void {
    if (this.customSkin) {
      this.drawCustomCatBody(ctx, this.customSkin, breath, purrShift);
      return;
    }
    const isRagdoll = this.catBreed === 'ragdoll';
    const catBlack = '#141314';
    const inkOutline = '#5d5148';

    const { leftPts, rightPts } = this.getBodyContour(breath, purrShift);
    const headCenter = this.spinePoint(0.24, breath);
    const hcx = headCenter.x + purrShift;
    const hcy = headCenter.y;

    const crownRelY = this.spinePoint(0.11, breath).y - hcy;
    const crownPt = {
      x: hcx - crownRelY * Math.sin(this.headTilt),
      y: hcy + crownRelY * Math.cos(this.headTilt),
    };
    const basePt = this.spinePoint(1.0, breath);

    ctx.save();
    if (isRagdoll) {
      ctx.shadowColor = 'rgba(26, 30, 40, 0.24)';
      ctx.shadowBlur = 5;
      ctx.shadowOffsetY = 2;
    } else {
      ctx.shadowColor = 'rgba(18, 17, 18, 0.42)';
      ctx.shadowBlur = 1.6;
    }

    // 2）利用量測後的輪廓切片建立平滑曲線（左上→右上→右下→底部→左上）
    const traceBodyPath = (includeCrown = true) => {
      if(this.traceSleepBodyPath(ctx,breath,purrShift,includeCrown))return;
      if(this.appearancePose.stand>.0001){this.traceHandoverTorso(ctx,breath,purrShift);return;}
      ctx.beginPath();
      const crownCos = Math.cos(this.headTilt);
      const crownSin = Math.sin(this.headTilt);
      const crownY = crownPt.y - 2;
      const topLeft = {
        x: leftPts[0].x + 14 * crownCos + 6 * crownSin,
        y: leftPts[0].y + 14 * crownSin - 6 * crownCos,
      };
      const topRight = {
        x: rightPts[0].x - 14 * crownCos + 6 * crownSin,
        y: rightPts[0].y - 14 * crownSin - 6 * crownCos,
      };
      if (includeCrown) {
        ctx.moveTo(topLeft.x, topLeft.y);
        ctx.quadraticCurveTo(crownPt.x, crownY, topRight.x, topRight.y);
      } else {
        // 頭頂兩耳間的外框線不繪製；兩側臉部輪廓仍沿原曲線。
        ctx.moveTo(topRight.x, topRight.y);
      }
      // 頭頂右側與輪廓切片使用切線方向一致的曲線，不再硬轉折。
      ctx.bezierCurveTo(
        topRight.x + (topRight.x - crownPt.x) * 0.25,
        topRight.y + (topRight.y - crownY) * 0.25,
        rightPts[0].x - (rightPts[1].x - rightPts[0].x) * 0.28,
        rightPts[0].y - (rightPts[1].y - rightPts[0].y) * 0.28,
        rightPts[0].x, rightPts[0].y,
      );

      for (let i = 0; i < rightPts.length - 1; i++) {
        const p0 = rightPts[i];
        const p1 = rightPts[i + 1];
        const mx = (p0.x + p1.x) * 0.5;
        const my = (p0.y + p1.y) * 0.5;
        ctx.quadraticCurveTo(p0.x, p0.y, mx, my);
      }
      const lastR = rightPts[rightPts.length - 1];
      ctx.lineTo(lastR.x, lastR.y);

      const lastL = leftPts[leftPts.length - 1];
      ctx.quadraticCurveTo(basePt.x + purrShift, basePt.y + 6, lastL.x, lastL.y);

      for (let i = leftPts.length - 1; i > 0; i--) {
        const p0 = leftPts[i];
        const p1 = leftPts[i - 1];
        const mx = (p0.x + p1.x) * 0.5;
        const my = (p0.y + p1.y) * 0.5;
        ctx.quadraticCurveTo(p0.x, p0.y, mx, my);
      }
      // 左側最後一段接回頭頂；首尾切線一致，避免左耳根缺角與凸角。
      ctx.bezierCurveTo(
        leftPts[0].x, leftPts[0].y,
        topLeft.x - (crownPt.x - topLeft.x) * 0.25,
        topLeft.y - (crownY - topLeft.y) * 0.25,
        topLeft.x, topLeft.y,
      );
      // 填色 / 裁切仍使用封閉身體形狀；描線只畫兩側而不封回頭頂。
      if (includeCrown) ctx.closePath();
    };

    if(this.appearancePose.stand>.0001&&isRagdoll)this.strokeHandoverBoundary(ctx,purrShift,inkOutline);
    traceBodyPath();
    if (isRagdoll) {
      // 柔和的暖象牙奶油色底毛，參照實際布偶貓照片
      const furGrad = ctx.createRadialGradient(hcx, hcy + 68, 18, basePt.x, basePt.y - 60, 148);
      furGrad.addColorStop(0.0, '#fbf9f3');
      furGrad.addColorStop(0.68, '#f4f0e6');
      furGrad.addColorStop(1.0, '#e8e2d6');
      this.fillBodyCoat(ctx,'#fbf9f3',furGrad);

      // 在身體輪廓內裁切並繪製自訂的暖奶茶灰褐色布偶貓斑紋
      ctx.save();
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      ctx.clip();

      // 2a）柔軟的暖灰褐色後腰與臀部色塊，包覆兩側大腿
      const midTorso = this.spinePoint(0.72, breath);
      const w = this.sleepPose;
      for (const sgn of [-1, 1]) {
        ctx.save();
        // 伏睡時左側已是低下來的臉頰，原本的左大腿斑紋不可蓋住臉。
        if (sgn < 0) ctx.globalAlpha *= 1 - 0.74 * w;
        const profile=this.appearancePose.stand*Math.abs(this.appearancePose.facing),dir=this.appearancePose.facing<0?-1:1;
        const fx = ((midTorso.x + sgn * 60) * (1-w) + (this.catCenterX + (sgn < 0 ? -60 : 64)) * w)*(1-profile)+(this.catCenterX-dir*65)*profile+purrShift;
        const fy = ((midTorso.y + 8) * (1-w) + (this.catBaseY - (sgn < 0 ? 12 : 42)) * w)*(1-profile)+(this.catBaseY-88)*profile;
        if(profile>0)ctx.globalAlpha*=1-profile*(sgn===dir?.12:.72);
        const flankGrad = ctx.createRadialGradient(
          fx + sgn * 10,
          fy,
          14,
          fx - sgn * 10,
          fy + 2,
          72,
        );
        flankGrad.addColorStop(0.0, 'rgba(130, 115, 100, 0.78)');
        flankGrad.addColorStop(0.50, 'rgba(156, 141, 126, 0.45)');
        flankGrad.addColorStop(0.82, 'rgba(178, 165, 150, 0.14)');
        flankGrad.addColorStop(1.0, 'rgba(190, 178, 164, 0.0)');
        ctx.fillStyle = flankGrad;
        ctx.beginPath();
        ctx.ellipse(fx, fy, 52, 84 * (1 - 0.48 * w), sgn * -0.14, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 胸前不再疊加半透明的三條弧線，保留原本底毛漸層與色塊。

      // 2c）自訂奶茶灰褐色頭頂與寬闊奶油白額紋（依實際布偶貓照片還原）
      ctx.save();
      ctx.translate(hcx, hcy);
      ctx.rotate(this.headTilt);
      this.clipSleepHeadMarkings(ctx,hcx,hcy,breath,purrShift);

      const maskShift=this.headMarkingShift();
      // 暖拿鐵灰褐色頭部色塊，涵蓋頭頂、耳根、太陽穴及臉頰外緣
      const capGrad = ctx.createLinearGradient(0, -40, 0, 22);
      capGrad.addColorStop(0.0, '#8d7d6e');
      capGrad.addColorStop(0.42, '#9e8e7f');
      capGrad.addColorStop(0.84, '#b3a495');
      capGrad.addColorStop(1.0, 'rgba(186, 173, 158, 0.14)');

      ctx.fillStyle = capGrad;
      ctx.shadowColor = 'rgba(138, 122, 108, 0.45)';
      ctx.shadowBlur = 4.8;

      // 完整奶茶色頭部斑紋，環繞眼睛外緣與臉頰，中央保留寬大的白色額紋
      ctx.beginPath();
      const coatExtent=this.appearancePose.stand*24;
      ctx.moveTo(-74-coatExtent,-44-coatExtent);
      ctx.lineTo(74+coatExtent,-44-coatExtent);
      ctx.lineTo(70+coatExtent,20);
      ctx.quadraticCurveTo(maskShift + 42, 18, maskShift + 26, 9);
      ctx.quadraticCurveTo(maskShift + 17, 0, maskShift + 13.5, -13);
      // 雙眉之間隆起的奶油白色柔軟額紋（暖拿鐵色鼻樑仍連接前額）
      ctx.quadraticCurveTo(maskShift + 7, -21.5, maskShift, -22.5);
      ctx.quadraticCurveTo(maskShift - 7, -21.5, maskShift - 13.5, -13);
      ctx.quadraticCurveTo(maskShift - 17, 0, maskShift - 26, 9);
      ctx.quadraticCurveTo(maskShift - 42,18,-70-coatExtent,20);
      ctx.closePath();
      ctx.fill();

      // 耳朵之間較淺的香檳米色前額光澤（對照近拍照片）
      ctx.shadowBlur = 5.5;
      ctx.fillStyle = 'rgba(208, 194, 176, 0.58)';
      ctx.beginPath();
      ctx.ellipse(maskShift, -32, 18, 9, 0, 0, Math.PI * 2);
      ctx.fill();

      // 兩側太陽穴下方較深的灰褐色陰影
      ctx.fillStyle = 'rgba(116, 100, 86, 0.40)';
      ctx.beginPath();
      ctx.ellipse(-44 + maskShift * 0.4, -10, 21, 22, -0.18, 0, Math.PI * 2);
      ctx.ellipse(44 + maskShift * 0.4, -10, 21, 22, 0.18, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore(); // 結束頭部局部座標遮罩
      ctx.restore(); // 結束身體裁切區域

      // 精緻的暖棕色身體輪廓，讓奶油色毛髮在明暗桌布上都保持清楚
      ctx.save();
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      traceBodyPath(false);
      ctx.strokeStyle = inkOutline;
      ctx.lineWidth = 1.8;
      ctx.lineJoin = 'round';
      if(this.appearancePose.stand<=.0001)ctx.stroke();
      ctx.restore();
    } else {
      ctx.fillStyle = catBlack;
      ctx.fill();
    }

    if(this.appearancePose.stand>.0001)this.drawWalkingLegs(ctx,breath,true,purrShift);
    this.drawCollar(ctx,breath,purrShift,traceBodyPath);

    // 3）圓潤的貓耳（依原始影片 0.3 秒比例，比兔耳更短更可愛）
    ctx.save();
    ctx.translate(hcx, hcy);
    ctx.rotate(this.headTilt);

    const lTwitch = Math.sin(this.earTwitchLeft * Math.PI) * 0.12 + this.idlePose.earLeft;
    const rTwitch = Math.sin(this.earTwitchRight * Math.PI) * 0.12 + this.idlePose.earRight;

    const drawOneEar = (sideSign: -1 | 1, twitch: number, farWeight=0) => {
      ctx.save();
      const earPoint = this.getHeadEarAnchor(sideSign);
      ctx.translate(earPoint.x, earPoint.y);
      ctx.rotate(sideSign * (0.08 + twitch + this.sleepPose * 0.11 + this.lifePose.anger*.55 + this.socialPose.alert*.47+this.appearancePose.ears*1.40));
      // 只在入睡時稍微放低耳尖；原本耳形、內耳、耳根筆觸保持不變。
      ctx.scale((1-.12*this.appearancePose.ears)*(1-.18*farWeight),(1-this.sleepPose*.10-.20*this.appearancePose.ears)*(1-.12*farWeight));

      const earPath = () => {
        ctx.beginPath();
        ctx.moveTo(sideSign * 19, 20);
        ctx.bezierCurveTo(sideSign * 19, -8, sideSign * 12, -23, sideSign * 3, -21);
        ctx.bezierCurveTo(sideSign * -8, -18, sideSign * -16, -6, sideSign * -21, 8);
        ctx.closePath();
      };

      if (isRagdoll) {
        // 耳根不要繼承身體陰影，避免閉合填色邊產生水平接縫。
        ctx.shadowColor = 'rgba(0, 0, 0, 0)';
        ctx.shadowBlur = 0;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;
        // 由深咖啡灰褐色耳緣漸層至暖拿鐵色底部（參照實際貓咪）
        const earGrad = ctx.createLinearGradient(0, -23, 0, 18);
        earGrad.addColorStop(0.0, '#463b33');
        earGrad.addColorStop(0.42, '#625449');
        earGrad.addColorStop(0.82, '#8b7c6e');
        // 下緣淡出，避免耳朵閉合路徑在額頭上留下硬橫線。
        earGrad.addColorStop(1.0, 'rgba(156, 141, 126, 0)');
        ctx.fillStyle = earGrad;
        earPath();
        ctx.fill();

        // 清楚描繪外耳邊緣，底部與頭部銜接處不畫接縫
        ctx.save();
        ctx.shadowBlur = 0;
        ctx.shadowOffsetY = 0;
        ctx.strokeStyle = '#473c34';
        ctx.lineWidth = 1.9;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sideSign * 19, 17);
        ctx.bezierCurveTo(sideSign * 19, -8, sideSign * 12, -23, sideSign * 3, -21);
        ctx.bezierCurveTo(sideSign * -8, -18, sideSign * -16, -6, sideSign * -19, 5);
        ctx.stroke();

        ctx.globalAlpha*=1-farWeight;
        ctx.fillStyle = '#dec4be';
        ctx.beginPath();
        ctx.moveTo(sideSign * 11, 10);
        ctx.bezierCurveTo(sideSign * 11, -3, sideSign * 7, -13, sideSign * 2, -11);
        ctx.bezierCurveTo(sideSign * -4, -9, sideSign * -9, -1, sideSign * -10, 8);
        ctx.closePath();
        ctx.fill();

        ctx.restore();
      } else {
        ctx.fillStyle = catBlack;
        earPath();
        ctx.fill();
      }
      ctx.restore();
    };

    this.paintProjectedEars(ctx,traceBodyPath,hcx,hcy,drawOneEar,lTwitch,rTwitch);
    ctx.save();this.clipStandingFace(ctx,hcx,hcy,breath,purrShift);

    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    const wShift = this.faceTurnX * 0.72;

    // 4）布偶貓被撫摸時的粉紅臉頰、迷你粉色鼻子與微笑表情
    if (isRagdoll) {
      if (Math.max(this.squintAmount,this.idlePose.blush) > 0.12) {
        ctx.fillStyle = `rgba(244, 146, 166, ${(0.42 * Math.max(this.squintAmount,this.idlePose.blush)).toFixed(3)})`;
        ctx.beginPath();
        const leftBlush = this.projectHeadSurface(wShift - 30, 13, 14);
        const rightBlush = this.projectHeadSurface(wShift + 30, 13, 14);
        const cheekWidth = 8.5 * Math.cos(this.headYaw * 0.50);
        ctx.ellipse(leftBlush.x, leftBlush.y, cheekWidth, 4.6, -0.08, 0, Math.PI * 2);
        ctx.ellipse(rightBlush.x, rightBlush.y, cheekWidth, 4.6, 0.08, 0, Math.PI * 2);
        ctx.fill();
      }

      // 保留原鼻口顏色，改採真正的頭部曲面投影。
      this.drawProjectedMuzzle(ctx, wShift, '#ee8e9e', 'rgba(72, 77, 92, 0.80)');
    }else if(this.idlePose.yawn>.02||this.idlePose.lickReach>.02||this.idlePose.mouthOpen>.02||this.idlePose.smile>.02){
      this.drawProjectedMuzzle(ctx,wShift,null,null);
    }

    // 鬍鬚只隨頭部曲面轉向，不再額外疊加視線造成的水平位移。
    const whiskerColor = isRagdoll ? 'rgba(98, 86, 76, 0.52)' : 'rgba(205, 208, 214, 0.54)';
    ctx.lineWidth = isRagdoll ? 1.15 : 1.05;
    this.drawCheekWhiskers(ctx, whiskerColor, traceBodyPath, hcx, hcy);

    // 6）富有表情的眼睛（黑貓為檸檬黃綠色；布偶貓為明亮藍寶石色）
    this.drawEyes(ctx,wShift,-1);ctx.restore();

    ctx.restore(); // 結束頭部繪製

    ctx.restore();
  }

  /**
   * 採用前臂輪廓的透明漸層與圓角筆觸，但不修改任何鬍鬚幾何。
   * 根部、線寬、色值及漸層筆觸不變；長度由呼叫端控制。
   */
  /**
   * 橘貓虎斑沿用鬍鬚的視覺筆觸：圓角、同色透明漸層與兩端淡出。
   * 路徑用三次貝茲曲線而不是直線；不影響既有鬍鬚本身的長度或線寬。
   */
  private drawSoftTabbyCurve(
    ctx: CanvasRenderingContext2D,
    from: Vec2, control1: Vec2, control2: Vec2, to: Vec2,
    color: string, width: number, opacity: number,
  ): void {
    ctx.save();
    const stripeColor = color.trim();
    const fadeColor = /^#[0-9a-f]{6}$/i.test(stripeColor)
      ? `${stripeColor}00`
      : /^#[0-9a-f]{3}$/i.test(stripeColor)
        ? `#${[...stripeColor.slice(1)].map(c => c + c).join('')}00`
        : `rgb(from ${stripeColor} r g b / 0)`;
    const fade = ctx.createLinearGradient(from.x, from.y, to.x, to.y);
    fade.addColorStop(0.0, fadeColor);
    fade.addColorStop(0.22, stripeColor);
    fade.addColorStop(0.84, stripeColor);
    fade.addColorStop(1.0, fadeColor);
    ctx.strokeStyle = fade;
    ctx.globalAlpha *= opacity;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = width;
    ctx.shadowBlur = 0;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
    // Catta 原始葉狀筆觸：兩端收束，中心曲線仍跟隨 TW 既有身體與頭部座標。
    // 保留鬍鬚式透明端點、不增加原有紋路數量或覆蓋其他五官。
    ctx.fillStyle=fade;
    const dx=to.x-from.x,dy=to.y-from.y,len=Math.max(.001,Math.hypot(dx,dy));
    const mid={x:(from.x+3*control1.x+3*control2.x+to.x)/8,y:(from.y+3*control1.y+3*control2.y+to.y)/8};
    const bend=(mid.x-(from.x+to.x)/2)*(-dy/len)+(mid.y-(from.y+to.y)/2)*(dx/len);
    if(Math.abs(bend)<.15)traceCattaLeaf(ctx,from.x,from.y,to.x,to.y,width);
    else{
      const nx=-dy/len*width*.65,ny=dx/len*width*.65;
      ctx.beginPath();ctx.moveTo(from.x,from.y);
      ctx.bezierCurveTo(control1.x+nx,control1.y+ny,control2.x+nx,control2.y+ny,to.x,to.y);
      ctx.bezierCurveTo(control2.x-nx*.9,control2.y-ny*.9,control1.x-nx*.9,control1.y-ny*.9,from.x,from.y);
      ctx.closePath();
    }
    ctx.fill();
    ctx.restore();
  }

  /**
   * 固定在臉頰的六根鬍鬚，共用頭部偏航 / 俯仰投影。
   * 先依當前真實輪廓收束線段，再繪製完整漸層；不以硬裁切製造斷尾。
   * 根部不使用 faceTurnX，避免游標追視與身體傾斜重複推移鬍鬚。
   */
  private drawCheekWhiskers(
    ctx: CanvasRenderingContext2D, color: string, traceBodyPath: () => void,
    headX: number, headY: number,
  ): void {
    // traceBodyPath 接受的是身體座標。以同一畫布變換重建實際輪廓，
    // 再回到目前頭部局部座標；Canvas 路徑會保留已轉換的座標。
    ctx.save();
    ctx.rotate(-this.headTilt);
    ctx.translate(-headX, -headY);
    traceBodyPath();
    ctx.restore();
    const matrix = ctx.getTransform();
    const margin = 1.6;
    const inside = (p: Vec2): boolean => {
      // 鬍鬚不能向下延伸到頸部或睡姿的臀部。
      if (p.y > 31 - margin) return false;
      for (const [dx,dy] of [[0,0],[-margin,0],[margin,0],[0,-margin],[0,margin]]) {
        const x=p.x+dx,y=p.y+dy;
        if (!ctx.isPointInPath(matrix.a*x+matrix.c*y+matrix.e,
          matrix.b*x+matrix.d*y+matrix.f)) return false;
      }
      return true;
    };
    const mix = (a:Vec2,b:Vec2,t:number):Vec2 =>
      ({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
    // 沿預定鬍鬚線找完整的可見區段；邊緣不足時把根部往臉頰內收，
    // 避免根部剛好在邊界而讓整根鬍鬚縮成零長度。
    const fit = (anchor: Vec2, desired: Vec2): { root:Vec2;tip:Vec2 } => {
      const test = (t:number) => inside(mix(anchor,desired,t));
      if(test(0)&&test(.25)&&test(.5)&&test(.75)&&test(1))return {root:anchor,tip:desired};
      const ranges: [number,number][]=[];
      let start:number|null=null,prev=-1.25;
      for(let i=0;i<=36;i++){
        const t=-1.25+2.25*i/36,ok=test(t);
        if(ok&&start===null){
          let lo=prev,hi=t;
          for(let j=0;j<9;j++){const m=(lo+hi)/2;if(test(m))hi=m;else lo=m;}
          start=hi;
        }
        if(!ok&&start!==null){
          let lo=prev,hi=t;
          for(let j=0;j<9;j++){const m=(lo+hi)/2;if(test(m))lo=m;else hi=m;}
          ranges.push([start,lo]);start=null;
        }
        prev=t;
      }
      if(start!==null)ranges.push([start,1]);
      ranges.sort((a,b)=>b[1]-a[1]);
      const [lo,hi]=ranges[0]??[0,0];
      return {root:mix(anchor,desired,Math.max(lo,Math.min(0,hi-.5))),tip:mix(anchor,desired,hi)};
    };
    const segments: {root:Vec2;tip:Vec2}[]=[];
    // 俯仰時同側三根一起微調，保持原有間距及長度，不讓最低一根掉到頸部。
    for(let row=0;row<3;row++){
      const y=14+row*4.5;
      const slant=2+row*1.1;
      for(const side of [-1,1]){
        const anchor=this.projectHeadSurface(side*30,y,18);
        const desired=this.projectHeadSurface(side*50,y+slant,10);
        const bottom=Math.max(this.projectHeadSurface(side*30,23,18).y,
          this.projectHeadSurface(side*50,27.2,10).y);
        const shift=Math.max(0,bottom-28);
        anchor.y-=shift;desired.y-=shift;
        segments.push(fit(anchor,desired));
      }
    }
    // 極端動作的最後一道保護；正常情況整根線及漸層都已在輪廓內。
    ctx.save();
    ctx.clip();
    for(const {root,tip} of segments)this.drawSoftWhisker(ctx,root,tip,color);
    ctx.restore();
  }

  private drawSoftWhisker(
    ctx: CanvasRenderingContext2D, root: Vec2, tip: Vec2, color: string,
  ): void {
    const fade = ctx.createLinearGradient(root.x, root.y, tip.x, tip.y);
    fade.addColorStop(0.0, 'rgba(0, 0, 0, 0)');
    fade.addColorStop(0.22, color);
    fade.addColorStop(0.84, color);
    fade.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
    ctx.strokeStyle = fade;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(root.x, root.y);
    ctx.lineTo(tip.x, tip.y);
    ctx.stroke();
  }

  /**
   * 所有完整閉眼姿態使用相同的外觀色值，避免睡眠把虹膜壓扁後
   * 呈現不同色澤和厚度。臉部表情的弧度可不同，但筆觸配色保持一致。
   */
  private getClosedEyeColor(skin?: ResolvedSkin): string {
    return closedLidColor(skin?.maskColor??skin?.furColor??(this.catBreed==='ragdoll'?'#887568':'#141314'));
  }

  private drawClosedEyeLid(
    ctx: CanvasRenderingContext2D,
    color: string,
    expression: 'relaxed' | 'privacy',
  ): void {
    ctx.strokeStyle = color;
    ctx.lineWidth = expression === 'privacy' ? 1.7 : 1.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (expression === 'privacy') {
      ctx.moveTo(-13.5, -0.5);
      ctx.quadraticCurveTo(0, 5.2, 13.5, -0.5);
    } else {
      ctx.moveTo(-11.5, 0.4);
      ctx.quadraticCurveTo(0, 4.5, 11.5, 0.4);
    }
    ctx.stroke();
  }

  /**
   * 鼻尖與嘴角採用與眼睛、鬍鬚一致的 2.5D 臉部投影。
   * 只修幾何透視，不更換每種貓原本的鼻色、嘴色與表情比例。
   */
  // 頭部斑紋在伏睡時留在俯下的臉上，不跨到隆起的背部。
  // 從大範圍逐步收至頭部，保留清醒時原本的色塊與陰影。
  private headMarkingShift():number{
    const w=this.appearancePose.stand;
    // Markings move with the facial surface, not an additional full faceTurnX.
    return this.faceTurnX*.72*(1-w)+this.projectHeadSurface(0,0,13).x*w;
  }
  private clipSleepHeadMarkings(ctx: CanvasRenderingContext2D,hx:number,hy:number,breath:number,purrShift:number): void {
    if(this.appearancePose.stand>0){
      ctx.save();ctx.rotate(-this.headTilt);ctx.translate(-hx,-hy);
      this.traceHandoverHead(ctx,breath,purrShift);ctx.restore();ctx.clip();
      return;
    }
    const maskWeight=this.sleepPose;
    if (maskWeight === 0) return;
    const pad = 180 * (1 - maskWeight) ** 2;
    ctx.beginPath();
    ctx.ellipse(0, -4, 57 + pad, 38 + pad, 0, 0, Math.PI * 2);
    ctx.clip();
  }

  private drawProjectedMuzzle(
    ctx: CanvasRenderingContext2D,
    shift: number,
    noseColor?: string | null,
    mouthColor?: string | null,
  ): void {
    const point = (x: number, y: number, depth = 12): Vec2 =>
      this.projectHeadSurface(x+shift*(1-this.appearancePose.stand),y,depth);

    if (noseColor) {
      const left = point(-4.1, 9.6);
      const top = point(0, 8.5);
      const right = point(4.1, 9.6);
      const lowerRight = point(3.2, 13.8);
      const tip = point(0, 14.3);
      const lowerLeft = point(-3.2, 13.8);
      ctx.fillStyle = noseColor;
      ctx.beginPath();
      ctx.moveTo(left.x, left.y);
      ctx.quadraticCurveTo(top.x, top.y, right.x, right.y);
      ctx.quadraticCurveTo(lowerRight.x, lowerRight.y, tip.x, tip.y);
      ctx.quadraticCurveTo(lowerLeft.x, lowerLeft.y, left.x, left.y);
      ctx.closePath();
      ctx.fill();
    }

    const lick=this.privacyMode?0:Math.max(this.idlePose.lickReach,this.idlePose.groomTongue);
    const open=this.privacyMode?0:Math.max(this.idlePose.yawn,this.idlePose.mouthOpen,lick*(.32+.24*this.idlePose.lickCycle));
    if(open>.025){
      const center=point(0,18+5*open);
      ctx.save();ctx.fillStyle='#572e38';
      ctx.beginPath();ctx.ellipse(center.x,center.y,2+7*open,.8+9*open,0,0,Math.PI*2);ctx.fill();
      if(lick>.025){
        const tongue=point(0,22+5*this.idlePose.lickCycle*lick);
        ctx.fillStyle='#f08a98';ctx.globalAlpha=lick;
        ctx.beginPath();ctx.ellipse(tongue.x,tongue.y,3.5*lick,(3+3*this.idlePose.lickCycle)*lick,0,0,Math.PI*2);ctx.fill();
      }
      ctx.restore();
    }else if (mouthColor||this.idlePose.smile>.02) {
      const left = point(-5.8-2*this.idlePose.smile, 16.6-2*this.idlePose.smile);
      const leftCurve = point(-2.9, 19.6);
      const center = point(0, 16.4);
      const rightCurve = point(2.9, 19.6);
      const right = point(5.8+2*this.idlePose.smile, 16.6-2*this.idlePose.smile);
      ctx.strokeStyle = mouthColor||'#6b5969';
      ctx.lineWidth = 1.35;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(left.x, left.y);
      ctx.quadraticCurveTo(leftCurve.x, leftCurve.y, center.x, center.y);
      ctx.quadraticCurveTo(rightCurve.x, rightCurve.y, right.x, right.y);
      ctx.stroke();
    }
  }

  /** All features are clipped by the same head path used by the coat. */
  private clipStandingFace(ctx:CanvasRenderingContext2D,headX:number,headY:number,breath:number,purrShift:number):void{
    if(this.appearancePose.stand<=0)return;
    ctx.save();ctx.rotate(-this.headTilt);ctx.translate(-headX,-headY);
    this.traceHandoverTorso(ctx,breath,purrShift);ctx.restore();ctx.clip();
    ctx.save();ctx.rotate(-this.headTilt);ctx.translate(-headX,-headY);
    this.traceHandoverHead(ctx,breath,purrShift);ctx.restore();ctx.clip();
  }
  private drawEyes(ctx: CanvasRenderingContext2D, cx: number, eyeY: number): void {
    const isRagdoll = this.catBreed === 'ragdoll';
    const closedEyeColor = this.getClosedEyeColor();
    const blinkVal = this.lifePose.blink;
    const expressionLid=expressionLidAmount(this.idlePose.id,this.idlePose.blink,this.lifePose.annoyance,this.lifePose.anger)*(1-this.socialPose.alert);
    const closedness = eyeClosureTarget(Math.max(
      blinkVal, this.appearancePose.blink, this.squintAmount * 0.85, this.petBodyEnergy * 0.6,
      this.petHeadEnergy * 0.9, this.sleepPose * 1.12, this.privacyClose, expressionLid>0&&this.idlePose.blink<.82?0:this.idlePose.blink, this.socialPose.blink, this.keyReactionPose.blink, this.lifePose.drowsy*.70, this.lifePose.anger*.38*(1-this.socialPose.alert)*(1-expressionLid), this.socialPose.joy*.94, this.socialPose.chin*.96, this.socialPose.nose*.85,
    ));

    // 依原始影片 0.3 與 10.6 秒畫面量測眼距與大小
    const eyeXs = [cx - 23.0, cx + 23.0];
    const rx = 14.8 + this.typingHunch * 1.0 + Math.max(this.huntIntensity,this.socialPose.alert) * 0.85;
    const ry = 13.4 - this.typingHunch * 0.5 + Math.max(this.huntIntensity,this.socialPose.alert) * 1.4;

    for (let idx = 0; idx < 2; idx++) {
      const ex = eyeXs[idx];
      ctx.save();
      // 遠側眼睛隨頭部轉向略為壓縮，保留原本的虹膜顏色。
      const side = idx === 0 ? -1 : 1;
      const visibility=handoverEyeVisibility2D(this.appearancePose,side);
      if(visibility<.015){ctx.restore();continue;}
      ctx.globalAlpha*=visibility;
      const eyePoint = this.projectHeadSurface(ex - cx, eyeY, 13);
      const eyeWidth=handoverEyeWidth2D(this.appearancePose,side);
      const fit=fitHandoverEye2D(this.appearancePose,cx*(1-this.appearancePose.stand)+eyePoint.x,eyePoint.y,rx,ry,eyeWidth);
      ctx.translate(fit.x,fit.y);
      // Surface width is applied exactly once; visibility only controls
      // occlusion. The far eye no longer shrinks by two independent factors.
      ctx.scale((1-Math.max(0,side*this.headYaw)*.18*(1-this.appearancePose.stand))*eyeWidth*fit.scale,(1-Math.abs(this.headPitch)*.07)*fit.scale);

      if (this.privacyMode || this.privacyClose > 0.45) {
        this.drawClosedEyeLid(ctx, closedEyeColor, 'privacy');
        ctx.restore();
        continue;
      }

      // 摸頭與熟睡都使用同一套眼皮色彩及線條，不再把虹膜壓扁充當閉眼。
      if (this.petHeadEnergy > 0.54 && blinkVal < 0.3 && this.socialPose.alert < .1) {
        this.drawClosedEyeLid(ctx, closedEyeColor, 'relaxed');
        ctx.restore();
        continue;
      }
      if (this.sleepPose > 0.88) {
        this.drawClosedEyeLid(ctx, closedEyeColor, 'relaxed');
        ctx.restore();
        continue;
      }
      if(eyesFullyClosed(closedness)){this.drawClosedEyeLid(ctx,closedEyeColor,'relaxed');ctx.restore();continue;}
      // Partial closure keeps both the pupil and iris inside the shrinking eye aperture.
      const openRy = ry * eyeOpeningRatio(closedness);
      if(openRy<.95){this.drawClosedEyeLid(ctx,closedEyeColor,'relaxed');ctx.restore();continue;}
      const curiousTilt = (idx === 0 ? -0.1 : 0.1) * (0.25 + this.typingHunch * 0.75) + (idx===0?1:-1)*.32*this.lifePose.anger;
      ctx.rotate(curiousTilt*(1-expressionLid*.9));
      // 眼皮遮住原本的虹膜、瞳孔、高光，保留下方半圓，不把整顆眼睛壓扁。
      if(expressionLid>.001){ctx.beginPath();ctx.rect(-rx-4,-openRy*(1-expressionLid),2*rx+8,2*openRy+8);ctx.clip();}

      const irisOverride=hexColor(idx===0?this.spatialSkin.rightIrisColor:this.spatialSkin.leftIrisColor);
      if(irisOverride)ctx.fillStyle=irisOverride;
      else if (isRagdoll) {
        // 溫柔的天空藍布偶貓眼睛，參照實際布偶貓照片
        const irisGrad = ctx.createLinearGradient(0, -openRy, 0, openRy);
        irisGrad.addColorStop(0.0, '#2c5594');
        irisGrad.addColorStop(0.50, '#5a94d6');
        irisGrad.addColorStop(1.0, '#a3d2f2');
        ctx.fillStyle = irisGrad;
      } else {
        ctx.fillStyle = '#d4f044';
      }

      ctx.beginPath();
      ctx.ellipse(0, 0, rx, openRy, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.clip();

      {
        // 眼睛向下看鍵盤時，瞳孔貼近虹膜下緣
        const px = this.eyeLookX;
        const py = Math.max(-openRy*.45,Math.min(openRy*.45,this.eyeLookY));
        // 捕獵時由細長瞳孔漸變成大圓瞳。
        const pupilRx = 6.2 + Math.max(this.huntIntensity,this.socialPose.alert) * 5.0;
        const pupilRy = 8.8 + Math.max(this.huntIntensity,this.socialPose.alert) * 2.6;

        ctx.fillStyle = isRagdoll ? '#101624' : '#0e0e10';
        ctx.beginPath();
        ctx.ellipse(px, py, pupilRx, pupilRy, 0, 0, Math.PI * 2);
        ctx.fill();

        // 原作者的捕獵大圓眼：平時沒有亮點，捕獵時每眼只有一顆小反光。
        if(openRy>3.2)this.drawAuthorHuntingGlint(ctx, px, py, pupilRx, pupilRy);
      }

      ctx.restore();

      if (isRagdoll && openRy > 2.2) {
        // 細緻的眼部絨毛邊線，讓藍寶石色虹膜在藍灰斑紋中清楚呈現
        ctx.strokeStyle = 'rgba(34, 39, 54, 0.85)';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, openRy, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  // 滑鼠使用同一相機，但放在鍵盤左側的實際桌面位置。
  // 透視會讓遠側向畫面中心收斂、近側露出外殼；不是縮放正上方的橢圓。
  private getMouseDeskOrigin(camera = this.getDeskCamera()) {
    const mx = this.mouseBaseX + this.mouseOffsetX;
    const my = this.mouseBaseY + this.mouseOffsetY;
    const floorY = my + 5 - this.kbCenterY - camera.originY;
    const depth = floorY * camera.focal / (camera.focal * camera.sin + floorY * camera.cos);
    const scale = camera.focal / (camera.focal - depth * camera.cos);
    return { x: (mx - this.kbCenterX) / scale, depth, mx, my, sign: this.keyboardOrientation === 'cat' ? 1 : -1 };
  }

  private mouseWorldPoint(x: number, q: number, z: number, origin = this.getMouseDeskOrigin()) {
    // 原實體滑鼠寬約 38、長約 80；其前端朝外，沿桌面微轉 6°，掌根仍靠貓咪。
    const yaw = 6 * Math.PI / 180;
    const side = x * origin.sign;
    const along = 40 * q * origin.sign;
    return {
      x: origin.x + side * Math.cos(yaw) - along * Math.sin(yaw),
      depth: origin.depth + side * Math.sin(yaw) + along * Math.cos(yaw),
      z,
    };
  }

  private mouseHalfWidth(q: number): number {
    return 19.2 * Math.pow(Math.max(0, 1 - q * q), 0.40) * (1 - 0.075 * q);
  }

  private mouseSurfaceHeight(x: number, q: number): number {
    const w = this.mouseHalfWidth(q);
    const u = Math.max(-1, Math.min(1, x / Math.max(0.001, w)));
    const section = Math.sqrt(Math.max(0, 1 - u * u));
    const dome = (12.4 - 3.3 * q) * Math.sqrt(Math.max(0, 1 - q * q));
    const rim = 3.7 + 0.65 * (1 - q);
    // 真正的隆起掌根、較低按鍵和薄底殼，按下時曲面局部下沉。
    const press = x >= 0 ? this.mouseLeftPress : this.mouseRightPress;
    const down = 0.8 * press * Math.max(0, Math.min(1, (q - 0.04) / 0.3)) * section;
    return rim + dome * section - down;
  }

  private projectMouseSurfacePoint(x: number, q: number, z = this.mouseSurfaceHeight(x, q)): Vec2 {
    const camera = this.getDeskCamera();
    const origin = this.getMouseDeskOrigin(camera);
    const p = this.mouseWorldPoint(x, q, z, origin);
    const v = this.projectDeskPoint(p.x, p.depth, p.z, camera);
    return { x: this.kbCenterX + v.x - origin.mx, y: this.kbCenterY + v.y - origin.my };
  }

  private drawMiniMouse(ctx: CanvasRenderingContext2D): void {
    const camera = this.getDeskCamera();
    const origin = this.getMouseDeskOrigin(camera);
    const colors=mouseTheme(this.keyboardColors);
    const level=colors.rgb?keyboardBreathingLevel(this.elapsed):0;
    const point = (x: number, q: number, z: number) => {
      const p = this.mouseWorldPoint(x, q, z, origin);
      const v = this.projectDeskPoint(p.x, p.depth, p.z, camera);
      return { x: this.kbCenterX + v.x - origin.mx, y: this.kbCenterY + v.y - origin.my, depth: p.depth * camera.cos + p.z * camera.sin };
    };
    // 曲面採用同一組投影後的輪廓及連續光影，不讓細分網格顯示在鼠殼表面。
    const qs = Array.from({ length: 41 }, (_, i) => -Math.cos(i * Math.PI / 40));
    const us = Array.from({ length: 25 }, (_, i) => -Math.cos(i * Math.PI / 24));
    const surface = (q: number, u: number) => {
      const x = this.mouseHalfWidth(q) * u;
      return point(x, q, this.mouseSurfaceHeight(x, q));
    };
    const rim = (q: number, side: number) => point(this.mouseHalfWidth(q) * side * 0.965, q * 0.985, 0);
    // 投影輪廓由實際三維取樣點求得；不使用固定螢幕橢圓。
    const hull = (points: Vec2[]): Vec2[] => {
      const sorted = [...points].sort((a,b)=>a.x-b.x || a.y-b.y);
      const cross = (a:Vec2,b:Vec2,c:Vec2)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
      const chain = (p:Vec2[]) => {
        const out:Vec2[]=[];
        for(const v of p){
          while(out.length>=2 && cross(out[out.length-2],out[out.length-1],v)<=0.000001) out.pop();
          out.push(v);
        }
        return out;
      };
      const lo=chain(sorted), hi=chain([...sorted].reverse());
      return [...lo.slice(0,-1),...hi.slice(0,-1)];
    };
    const topSamples = qs.flatMap(q=>us.map(u=>surface(q,u)));
    const bottomSamples = qs.flatMap(q=>[rim(q,-1),rim(q,1)]);
    const shellTop = hull(topSamples);
    const shellFull = hull([...topSamples,...bottomSamples]);
    const shellBase = hull(bottomSamples);
    const left = Math.min(...shellFull.map(p=>p.x));
    const right = Math.max(...shellFull.map(p=>p.x));
    const top = Math.min(...shellFull.map(p=>p.y));
    const bottom = Math.max(...shellFull.map(p=>p.y));
    const w = right-left, h = bottom-top;

    ctx.save();
    ctx.translate(origin.mx, origin.my);
    ctx.save();
    this.roundedPolygon(ctx, shellBase, 0.4);
    ctx.shadowColor = 'rgba(0,0,0,0.28)';
    ctx.shadowBlur = 7;
    ctx.shadowOffsetY = 3;
    ctx.fillStyle = colors.base;
    ctx.fill();
    ctx.restore();

    this.roundedPolygon(ctx, shellFull, 0.65);
    const side = ctx.createLinearGradient(left,top,right,bottom);
    side.addColorStop(0,colors.side[0]);
    side.addColorStop(0.56,colors.side[1]);
    side.addColorStop(1,colors.side[2]);
    ctx.fillStyle = side;
    ctx.fill();
    ctx.strokeStyle = 'rgba(64,76,69,0.32)';
    ctx.lineWidth = 0.65;
    ctx.stroke();

    // 光帶只沿鼠殼薄底座的立體側壁，先畫後遮擋；不使用桌面發光平面。
    if(colors.rgb){
      ctx.save();
      this.roundedPolygon(ctx,shellFull,.65);ctx.clip();
      ctx.globalAlpha=.25+.75*level;
      ctx.fillStyle=keyboardRainbowColor(.78,this.elapsed);
      for(const sign of [-1,1]){
        const lower=qs.map(q=>point(this.mouseHalfWidth(q)*sign*.96,q*.985,.8));
        const upper=qs.map(q=>point(this.mouseHalfWidth(q)*sign*.96,q*.985,2.8));
        this.roundedPolygon(ctx,[...upper,...lower.reverse()],.15);ctx.fill();
      }
      ctx.restore();
    }
    this.roundedPolygon(ctx, shellTop, 0.65);
    const dome = ctx.createRadialGradient(left+w*0.39,top+h*0.28,1,left+w*0.43,top+h*0.36,Math.max(w,h)*0.77);
    dome.addColorStop(0,colors.dome[0]);
    dome.addColorStop(0.46,colors.dome[1]);
    dome.addColorStop(0.8,colors.dome[2]);
    dome.addColorStop(1,colors.dome[3]);
    ctx.fillStyle = dome;
    ctx.fill();

    // 按鍵色只沿著該側實際曲面出現，與掌根分界和方向同步。
    ctx.save();
    this.roundedPolygon(ctx,shellTop,0.65);
    ctx.clip();
    for (const sign of [-1,1]) {
      const press = sign === 1 ? this.mouseLeftPress : this.mouseRightPress;
      if (press <= 0.015) continue;
      const samples = Array.from({length:25},(_,i)=>0.04+0.96*i/24);
      const boundary = hull(samples.flatMap(q=>us.filter(u=>u*sign>=-0.00001).map(u=>surface(q,u))));
      this.roundedPolygon(ctx,boundary,0.55);
      ctx.fillStyle = sign === 1 ? colors.left : colors.right;
      ctx.globalAlpha = 0.5 * press;
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    ctx.restore();

    // 分隔線和滾輪貼合鼠殼，而非在畫面上另外疊平面圖案。
    const trace = (pts: Vec2[]) => {
      ctx.beginPath();
      ctx.moveTo(pts[0].x,pts[0].y);
      for (const p of pts.slice(1)) ctx.lineTo(p.x,p.y);
      ctx.stroke();
    };
    ctx.strokeStyle = colors.classic?'rgba(55,63,67,0.35)':colors.seam;
    ctx.lineWidth = 0.72;
    ctx.lineCap = 'round';
    trace(Array.from({length:17},(_,i)=>surface(0.04,-0.91 + 1.82*i/16)));
    trace(Array.from({length:16},(_,i)=>surface(0.04+0.90*i/15,0)));
    const scrollQ = 0.47;
    const roller = surface(scrollQ, 0);
    const rollerFar = surface(scrollQ - 0.10, 0);
    const rollerNear = surface(scrollQ + 0.10, 0);
    // 滾輪隨桌面方向旋轉，維持立體透視與互動色。
    ctx.save();
    ctx.translate(roller.x, roller.y);
    ctx.rotate(Math.atan2(rollerNear.y-rollerFar.y,rollerNear.x-rollerFar.x)-Math.PI/2);
    ctx.fillStyle = '#2d2f36';
    this.roundRect(ctx,-2.4,-3.4,4.8,6.8,2);
    ctx.fill();
    const wheelActive=Math.max(this.mouseMiddlePress,this.mouseScrollFlash)>0.12;
    ctx.fillStyle = wheelActive?colors.middle:colors.wheel;
    this.roundRect(ctx,-1.55,-2.55,3.1,5.1,1.4);
    ctx.fill();
    if(colors.rgb){
      ctx.save();ctx.globalAlpha=.25+.75*level;
      ctx.fillStyle=keyboardRainbowColor(.94,this.elapsed);
      this.roundRect(ctx,-1.2,-2.2,2.4,4.4,1);ctx.fill();ctx.restore();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.48)';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(-0.85,-0.6);
    ctx.lineTo(0.85,-0.6);
    ctx.stroke();
    ctx.restore();
    ctx.restore();
  }

  /** 發光材質是鍵帽斜側壁中下段的四邊環帶，而非頂面描邊。
   *  2D 相機從前上方觀看，後側被不透明鍵帽遮住；依原有側壁繪製順序呈現可見側。
   */
  private drawKeycapRgbSidewall(ctx:CanvasRenderingContext2D,lower:KeyboardQuad,upper:KeyboardQuad,color:string,level:number):void{
    ctx.save();
    ctx.globalAlpha=.25+.75*level;
    ctx.fillStyle=color;
    let cached=this.rgbSidePaths.get(upper);
    if(!cached||cached.lower!==lower){
      const paths:Path2D[]=[];
      for(const [a,b] of [['tl','bl'],['tr','br'],['bl','br']] as const){
        const path=new Path2D();this.traceRoundedPolygon(path,[upper[a],upper[b],lower[b],lower[a]],.14);paths.push(path);
      }
      cached={lower,paths};this.rgbSidePaths.set(upper,cached);
    }
    for(const path of cached.paths)ctx.fill(path);
    ctx.restore();
  }

  /** 非 RGB 且沒有任何按壓或隱私遮罩時，整副鍵盤像素直接重用。 */
  private drawCachedKeyboard(ctx:CanvasRenderingContext2D):void{
    if(this.lifePose.cometStrength>.003||this.idlePose.virtualTap||isKeyboardBreathing(this.keyboardColors)||this.privacyClose>.001||this.privacyMode||
      this.kbBounce!==0||[...this.keyAnims.values()].some(k=>k.pressAmount>0||k.pressed)){
      this.drawKeyboard(ctx);return;
    }
    const m=ctx.getTransform();
    const key=JSON.stringify([this.keyboardLayout,this.keyboardOrientation,this.keyboardColors,
      this.kbCenterX,this.kbCenterY,this.kbWidth,this.kbHeight,this.kbTiltRad,ctx.canvas.width,ctx.canvas.height,
      m.a,m.b,m.c,m.d,m.e,m.f]);
    if(!this.idleKeyboardCache||this.idleKeyboardCache.key!==key){
      const canvas=this.idleKeyboardCache?.canvas??document.createElement('canvas');
      canvas.width=ctx.canvas.width;canvas.height=ctx.canvas.height;
      const c=canvas.getContext('2d')!;
      c.setTransform(m.a,m.b,m.c,m.d,m.e,m.f);
      this.drawKeyboard(c);this.idleKeyboardCache={key,canvas};
    }
    ctx.save();ctx.setTransform(1,0,0,1,0,0);ctx.drawImage(this.idleKeyboardCache.canvas,0,0);ctx.restore();
  }

  /** 活動、RGB 與按壓時仍逐鍵依原透視繪製；只快取不動的底座及陰影。 */
  private drawCachedChassis(ctx:CanvasRenderingContext2D):void{
    const m=ctx.getTransform(),scale=Math.max(.5,Math.hypot(m.a,m.b));
    const key=JSON.stringify([this.keyboardLayout,this.kbWidth,this.kbHeight,this.keyboardColors.shell,scale]);
    if(!this.chassisCache||this.chassisCache.key!==key){
      const camera=this.getDeskCamera();
      const top=this.keyboardRectangle(0,0,camera.wallHeight),bottom=this.keyboardRectangle(0,0,0);
      const pts=[top.tl,top.tr,top.br,top.bl,bottom.tl,bottom.tr,bottom.br,bottom.bl];
      const left=Math.floor(Math.min(...pts.map(p=>p.x))-24),right=Math.ceil(Math.max(...pts.map(p=>p.x))+24);
      const upper=Math.floor(Math.min(...pts.map(p=>p.y))-24),lower=Math.ceil(Math.max(...pts.map(p=>p.y))+28);
      const canvas=this.chassisCache?.canvas??document.createElement('canvas');
      canvas.width=Math.ceil((right-left)*scale);canvas.height=Math.ceil((lower-upper)*scale);
      const c=canvas.getContext('2d')!;c.setTransform(scale,0,0,scale,-left*scale,-upper*scale);
      this.drawKeyboardChassis(c);
      this.chassisCache={key,canvas,left,top:upper,scale};
    }
    const cache=this.chassisCache;
    ctx.drawImage(cache.canvas,cache.left,cache.top,cache.canvas.width/cache.scale,cache.canvas.height/cache.scale);
  }

  private drawKeyboardChassis(ctx:CanvasRenderingContext2D):void{
    const camera=this.getDeskCamera(),colors=this.keyboardColors;
    const top=this.keyboardRectangle(0,0,camera.wallHeight),bottom=this.keyboardRectangle(0,0,0);
    const plate=this.keyboardRectangle(2.8,2.8,camera.wallHeight);
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.30)';
    ctx.shadowBlur = 9;
    ctx.shadowOffsetY = 4;
    this.roundedPolygon(ctx, [bottom.tl, bottom.tr, bottom.br, bottom.bl], 3);
    ctx.fillStyle = shadeKeyboardColor(colors.shell,.66);
    ctx.fill();
    ctx.restore();

    const wall = ctx.createLinearGradient(0, top.bl.y, 0, bottom.bl.y);
    wall.addColorStop(0, shadeKeyboardColor(colors.shell,1.15));
    wall.addColorStop(.28, colors.shell);
    wall.addColorStop(1, shadeKeyboardColor(colors.shell,.68));
    this.roundedPolygon(ctx, [top.bl, top.br, bottom.br, bottom.bl], 1.8);
    ctx.fillStyle = wall;
    ctx.fill();
    ctx.strokeStyle = shadeKeyboardColor(colors.shell,.72);
    ctx.lineWidth = 0.75;
    ctx.stroke();

    this.roundedPolygon(ctx, [top.tl, top.tr, top.br, top.bl], 3.0);
    ctx.fillStyle = colors.shell;
    ctx.fill();
    ctx.strokeStyle = shadeKeyboardColor(colors.shell,1.18);
    ctx.lineWidth = 0.85;
    ctx.stroke();
    this.roundedPolygon(ctx, [plate.tl, plate.tr, plate.br, plate.bl], 1.8);
    ctx.fillStyle = shadeKeyboardColor(colors.shell,.86);
    ctx.fill();

    // 前側的水平高光緊貼外殼頂面前緣，和白色鍵帽排列保持同一透視。
    ctx.beginPath();
    ctx.moveTo(top.bl.x + 2.8, top.bl.y);
    ctx.lineTo(top.br.x - 2.8, top.br.y);
    ctx.strokeStyle = shadeKeyboardColor(colors.shell,1.22);
    ctx.lineWidth = 0.65;
    ctx.stroke();

  }

  private drawKeyboard(ctx: CanvasRenderingContext2D): void {
    const layout = getKeyboardLayout(this.keyboardLayout);
    const isCatFacing = this.keyboardOrientation === 'cat';
    const is108 = this.keyboardLayout === '108';
    ctx.save();
    ctx.translate(this.kbCenterX, this.kbCenterY + this.kbBounce * 1.1);
    ctx.rotate(this.kbTiltRad);

    const camera = this.getDeskCamera();
    const colors=this.keyboardColors;
    const breathing=isKeyboardBreathing(colors);
    const breath=breathing?keyboardBreathingLevel(this.elapsed):0;
    this.drawCachedChassis(ctx);

    // 遠排先畫、近排後畫，前排鍵帽自然遮住後排鍵帽的部分立面。
    // 筆電鍵盤 / 全108鍵及兩個方向都保留各自實體鍵位與按壓事件。
    this.refreshKeyLayoutCache();
    const orderedKeys=this.keyOrderCache;
    for (const key of orderedKeys) {
      const anim = this.keyAnims.get(key.id);
      const tap=this.idlePose.virtualTap;
      const virtualId=tap?((tap==='left')===(this.keyboardOrientation==='cat')?'l':'a'):null;
      const press = Math.max(anim?.pressAmount??0,!this.privacyMode&&key.id===virtualId?.86:0);
      const quad = this.getKeyFootprint(key);

      const topColor=press>.14?colors.pressed:keyboardCapColor(colors,key.id);
      const sideColor=shadeKeyboardColor(topColor,.80);
      const column=(key.uStart+key.uWidth*.5)/layout.totalUnits;
      const comet=keyboardCometLevel(column,this.lifePose.cometPhase,this.lifePose.cometStrength);
      const rgbWall=!this.privacyMode&&(breathing||comet>.05)?{
        color:keyboardRainbowColor(column,this.lifePose.cometStrength>.003?this.lifePose.cometPhase*8.4:this.elapsed),
        level:Math.max(breath,comet),
      }:undefined;
      const legendFace=this.drawRaisedKeycap(ctx,quad,topColor,sideColor,press,rgbWall);

      // 文字貼在實際頂面平面：先裁切，再依頂面左右與前後投影軸縮放。
      const legend=key.id==='space'?'':key.id==='esc'?'Esc':key.label;
      if(legend){
        const face=legendFace.top;
        const cx=legendFace.x,cy=legendFace.y;
        const ux={x:(face.tr.x-face.tl.x+face.br.x-face.bl.x)/2,y:(face.tr.y-face.tl.y+face.br.y-face.bl.y)/2};
        const vy={x:(face.bl.x-face.tl.x+face.br.x-face.tr.x)/2,y:(face.bl.y-face.tl.y+face.br.y-face.tr.y)/2};
        const width=Math.hypot(ux.x,ux.y),height=Math.hypot(vy.x,vy.y);
        if(width>0.5&&height>0.5){
          ctx.save();
          this.roundedPolygon(ctx,[face.tl,face.tr,face.br,face.bl],.5);ctx.clip();
          ctx.translate(cx,cy);
          // 將等寬字形沿實際平面的前後方向壓扁，保持字體不超出鍵帽頂面。
          const depthScale=Math.min(.72,height/Math.max(1,width)*1.85);
          ctx.transform(ux.x/width,ux.y/width,vy.x/height*depthScale,vy.y/height*depthScale,0,0);
          if(isCatFacing)ctx.rotate(Math.PI);
          const size=is108?5.0:5.5;
          ctx.font=`600 ${size}px "Segoe UI", system-ui, sans-serif`;
          const metricKey=ctx.font+'|'+legend;
          let metrics=this.legendMetrics.get(metricKey);
          if(!metrics){
            const m=ctx.measureText(legend);
            metrics={width:m.width,inkHeight:m.actualBoundingBoxAscent+m.actualBoundingBoxDescent};
            if(this.legendMetrics.size>=512)this.legendMetrics.clear();
            this.legendMetrics.set(metricKey,metrics);
          }
          const inkHeight=metrics.inkHeight;
          const fitted=size*Math.min(1,width*.68/Math.max(1,metrics.width),height*.62/Math.max(1,inkHeight*depthScale));
          ctx.font=`600 ${fitted}px "Segoe UI", system-ui, sans-serif`;
          ctx.fillStyle=keyboardLegendColor(breathing?colors.key:topColor);ctx.textAlign='center';ctx.textBaseline='middle';
          ctx.fillText(legend,0,0);ctx.restore();
        }
      }
    }

    if (this.privacyClose > 0.08) {
      ctx.save();
      ctx.globalAlpha = this.privacyClose;
      ctx.fillStyle = 'rgba(15, 20, 32, 0.74)';
      const cover = this.keyboardRectangle(2.0, 2.0, camera.wallHeight + this.keycapRise(0));
      this.roundedPolygon(ctx, [cover.tl, cover.tr, cover.br, cover.bl], 2.2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(244, 114, 182, 0.45)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.font = '700 11.5px "Segoe UI", "Microsoft JhengHei", "PingFang TC", "Noto Sans CJK TC", sans-serif';
      ctx.fillStyle = '#fbcfe8';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const dots = this.inputNow() - this.privacyTypingAt < 350 ? ' • • •' : '';
      const label = '🔒 密碼防窺 · 已隱藏按鍵';
      const center = this.projectDeskPoint(0, 0, camera.wallHeight + this.keycapRise(0), camera);
      ctx.fillText(label + dots, center.x, center.y);
      ctx.restore();
    }

    ctx.restore();
  }

  /**
   * 依實際比例繪製柔軟的貓咪手臂與圓潤貓爪（對照影片 8.3、13.2、31.0 秒）
   */
  /**
   * 活動前腳也沿用後腳的「單一路徑直接轉入扁圓腳掌」：
   * 保留原手臂肩膀、手腕及腳掌尺寸，只取代手腕平切加獨立橢圓的接法。
   * closeRoot=false 用來只描可見外緣，不畫一條橫線封住肩膀。
   */
  private traceConnectedFrontPawPath(
    ctx: CanvasRenderingContext2D,
    sx: number, sy: number, px: number, py: number,
    rShoulder: number, midArmRadius: number, rWrist: number,
    pawRx: number, pawRy: number, closeRoot = true,
  ): void {
    const dx = px - sx;
    const dy = py - sy;
    const len = Math.max(1, Math.hypot(dx, dy));
    const ux = dx / len, uy = dy / len;
    const nx = -uy, ny = ux;
    const wristDist = Math.max(6, len - 8);
    const wx = sx + ux * wristDist, wy = sy + uy * wristDist;

    // 胸前原本的肩寬、前臂中段曲率與原腳掌尺寸皆不變；
    // 只將手腕末端直接接到後腳採用的同一種扁圓外弧。
    const joint=solveForelimb([sx,sy],[px,py],CAT_RIG.shoulderHeight2D,[dx<0?1:-1,1]);
    const flex=Math.max(0,Math.min(1,(len-70)/55))*(Math.abs(rShoulder-rWrist)<.01?.18:.60);
    const mx=(sx+wx)*.5+(joint.elbow[0]-(sx+wx)*.5)*flex,my=(sy+wy)*.5+(joint.elbow[1]-(sy+wy)*.5)*flex;
    const midUpper={x:mx+nx*midArmRadius,y:my+ny*midArmRadius};
    const midLower={x:mx-nx*midArmRadius,y:my-ny*midArmRadius};

    // 完全沿用 traceHindFootPath 的腳掌弧線取點，不新增第二顆橢圓。
    const rear = 0.38;
    const spread = Math.sqrt(1 - rear * rear);
    const angleOnPaw = (side: number): number =>
      Math.atan2(
        (-uy * rear + ny * side * spread) / pawRy,
        (-ux * rear + nx * side * spread) / pawRx,
      );
    const entryAngle = angleOnPaw(1);
    const exitAngle = angleOnPaw(-1);
    const onPaw = (angle: number): Vec2 => ({
      x: px + pawRx * Math.cos(angle),
      y: py + pawRy * Math.sin(angle),
    });
    // 與後腳相同的弧線切線方向，避免手腕控制點過衝而形成尖角 / 鼓包。
    const tangent = (angle: number): Vec2 => ({
      x: pawRx * Math.sin(angle),
      y: -pawRy * Math.cos(angle),
    });
    const entry = onPaw(entryAngle), exit = onPaw(exitAngle);
    const enterTangent = tangent(entryAngle);
    const leaveTangent = tangent(exitAngle);
    // 保留鍵盤打字 / 滑鼠兩種既有手腕厚度，但不因此增加額外折點。
    const joinHandle = Math.max(0.70, Math.min(1.05, 0.85 * rWrist / 9.4));

    ctx.beginPath();
    ctx.moveTo(sx + nx * rShoulder, sy + ny * rShoulder);
    ctx.bezierCurveTo(
      midUpper.x, midUpper.y,
      entry.x - enterTangent.x * joinHandle,
      entry.y - enterTangent.y * joinHandle,
      entry.x, entry.y,
    );
    ctx.ellipse(px, py, pawRx, pawRy, 0, entryAngle, exitAngle, true);
    ctx.bezierCurveTo(
      exit.x + leaveTangent.x * joinHandle,
      exit.y + leaveTangent.y * joinHandle,
      midLower.x, midLower.y,
      sx - nx * rShoulder, sy - ny * rShoulder,
    );
    // 描線不封肩膀，填色與斑點裁切仍是一整塊連續封閉輪廓。
    if (closeRoot) ctx.closePath();
  }

  private drawPlumpCatArm(
    ctx: CanvasRenderingContext2D,
    side: 'left' | 'right',
    sx: number,
    sy: number,
    px: number,
    py: number,
    squash: number,
    withCrease: boolean,
  ): void {
    const dx = px - sx;
    const dy = py - sy;
    const len = Math.max(1, Math.hypot(dx, dy));
    const ux = dx / len;
    const uy = dy / len;
    const nx = -uy;
    const ny = ux;

    const wristDist = Math.max(6, len - 8);
    const wx = sx + ux * wristDist;
    const wy = sy + uy * wristDist;

    // 依 248px 貓咪身高設定的柔軟身體比例
    // 打字 / 多鍵沿用原有粗細；滑鼠前臂改為整段與原中段等粗。
    const rShoulder = withCrease ? 14.2 : 11.9;
    const rWrist = withCrease ? 9.4 : 11.9;
    const midArmRadius = withCrease ? rShoulder * 0.84 : rShoulder;
    const pawRx = 14.5 * (1 + squash * 0.14);
    const pawRy = 11.8 * (1 - squash * 0.12);

    if (this.customSkin) {
      this.drawCustomPlumpArm(ctx, this.customSkin, side, sx, sy, px, py, squash, withCrease);
      return;
    }

    const isRagdoll = this.catBreed === 'ragdoll';
    ctx.save();

    if (isRagdoll) {
      // 從白色胸前自然延伸的奶油白色布偶貓手套前臂
      const armGrad = ctx.createLinearGradient(sx, sy, px, py);
      armGrad.addColorStop(0.0, '#f5f1e8');
      armGrad.addColorStop(0.28, '#f5f1e8');
      armGrad.addColorStop(0.5, '#f9f6ef');
      armGrad.addColorStop(1.0, '#fcfaf4');

      ctx.fillStyle = armGrad;

      // 前臂與腳掌使用同一塊輪廓，手腕不再有平切線。
      const traceArmPath = () =>
        this.traceConnectedFrontPawPath(
          ctx, sx, sy, px, py, rShoulder, midArmRadius, rWrist, pawRx, pawRy,
        );
      traceArmPath();
      ctx.fill();

      // 觀眾視角右側前臂的暖灰褐色橢圓斑紋，參照實際布偶貓照片
      if (side === 'right' && len > 26) {
        ctx.save();
        traceArmPath();
        ctx.clip();
        const spotX = sx + ux * (len * 0.64) + nx * 2.0;
        const spotY = sy + uy * (len * 0.64) + ny * 2.0;
        const armAngle = Math.atan2(dy, dx);
        ctx.fillStyle = 'rgba(134, 118, 102, 0.84)';
        ctx.shadowColor = 'rgba(134, 118, 102, 0.45)';
        ctx.shadowBlur = 2.5;
        ctx.beginPath();
        ctx.ellipse(spotX, spotY, Math.min(13.5, len * 0.16), 8.2, armAngle, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // 手臂側邊線與腳掌外緣一次連續描繪，不在手腕留下重疊線。
      const edgeGrad = ctx.createLinearGradient(sx, sy, px, py);
      edgeGrad.addColorStop(0.0, 'rgba(93, 81, 72, 0.0)');
      edgeGrad.addColorStop(0.24, 'rgba(93, 81, 72, 0.78)');
      edgeGrad.addColorStop(1.0, 'rgba(93, 81, 72, 0.92)');
      ctx.strokeStyle = edgeGrad;
      ctx.lineWidth = 1.65;
      ctx.lineCap = 'round';
      this.traceConnectedFrontPawPath(
        ctx, sx, sy, px, py, rShoulder, midArmRadius, rWrist, pawRx, pawRy, false,
      );
      ctx.stroke();

      ctx.restore();
      return;
    }

    ctx.shadowColor = 'rgba(18, 17, 18, 0.42)';
    ctx.shadowBlur = 1.6;
    ctx.fillStyle = '#141314';

    // 黑貓也和後腳一樣：手腕與扁圓前爪一筆相連，不加獨立橢圓。
    this.traceConnectedFrontPawPath(
      ctx, sx, sy, px, py, rShoulder, midArmRadius, rWrist, pawRx, pawRy,
    );
    ctx.fill();

    ctx.shadowBlur = 0;

    // 只有手臂跨越黑色身體時才畫出淺灰色分隔線（對照影片 2.2、8.3、13.2 秒）
    if (withCrease && len > 28) {
      const startFrac = 0.18;
      const endFrac = 0.72;
      for (const sgn of [-1, 1]) {
        const csx = sx + ux * (len * startFrac) + nx * sgn * (rShoulder * 0.86);
        const csy = sy + uy * (len * startFrac) + ny * sgn * (rShoulder * 0.86);
        const cex = sx + ux * (len * endFrac) + nx * sgn * (rWrist * 1.02);
        const cey = sy + uy * (len * endFrac) + ny * sgn * (rWrist * 1.02);

        const creaseGrad = ctx.createLinearGradient(csx, csy, cex, cey);
        creaseGrad.addColorStop(0.0, 'rgba(216, 218, 222, 0.0)');
        creaseGrad.addColorStop(0.22, 'rgba(216, 218, 222, 0.65)');
        creaseGrad.addColorStop(0.84, 'rgba(216, 218, 222, 0.56)');
        creaseGrad.addColorStop(1.0, 'rgba(216, 218, 222, 0.0)');

        ctx.strokeStyle = creaseGrad;
        ctx.lineWidth = 1.3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(csx, csy);
        ctx.lineTo(cex, cey);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  /**
   * 真正具有肩膀、手肘及胸前蜷爪的兩段式貓咪前臂
   * 對照原始影片 8.3 秒（左爪）、10.6 秒（雙爪）、23.2 秒與 26.2 秒
   */
  private drawBentCurledArm(ctx: CanvasRenderingContext2D, paw: PawState, breath: number, alpha: number): void {
    const sh = this.getLiveShoulder(paw, breath);
    const cp = paw.pos;
    const sign = paw.side === 'left' ? -1 : 1;
    // 手肘自然稍微向外、向下彎曲，再讓前臂向內上方收起
    const elbowX = sh.x + sign * 8;
    const elbowY = cp.y + 8;

    if (this.customSkin) {
      this.drawCustomBentArm(ctx, this.customSkin, paw, breath, alpha);
      return;
    }

    const isRagdoll = this.catBreed === 'ragdoll';
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 連續的彎曲絨毛前臂與圓潤蜷爪
    ctx.strokeStyle = isRagdoll ? '#f6f2ea' : '#141314';
    ctx.lineWidth = 20;
    ctx.beginPath();
    ctx.moveTo(sh.x, sh.y);
    ctx.quadraticCurveTo(elbowX, elbowY, cp.x, cp.y);
    ctx.stroke();

    // 觀眾視角右側蜷曲前臂同樣具有暖灰褐色斑紋
    if (isRagdoll && paw.side === 'right') {
      ctx.save();
      ctx.fillStyle = 'rgba(134, 118, 102, 0.78)';
      ctx.beginPath();
      ctx.ellipse((elbowX + cp.x) * 0.5 + 2, (elbowY + cp.y) * 0.5 + 1, 7.5, 5.2, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.fillStyle = isRagdoll ? '#fcfaf4' : '#141314';
    ctx.beginPath();
    ctx.ellipse(cp.x, cp.y, 12.5, 11.0, sign * 0.2, 0, Math.PI * 2);
    ctx.fill();

    // 清楚呈現彎曲前臂與貓爪的輪廓
    const grad = ctx.createLinearGradient(elbowX, elbowY - 12, cp.x, cp.y + 12);
    if (isRagdoll) {
      grad.addColorStop(0.0, 'rgba(93, 81, 72, 0.0)');
      grad.addColorStop(0.28, 'rgba(93, 81, 72, 0.68)');
      grad.addColorStop(0.86, 'rgba(93, 81, 72, 0.78)');
      grad.addColorStop(1.0, 'rgba(93, 81, 72, 0.35)');
    } else {
      grad.addColorStop(0.0, 'rgba(214, 216, 220, 0.0)');
      grad.addColorStop(0.30, 'rgba(214, 216, 220, 0.65)');
      grad.addColorStop(0.85, 'rgba(220, 222, 226, 0.72)');
      grad.addColorStop(1.0, 'rgba(220, 222, 226, 0.25)');
    }

    ctx.strokeStyle = grad;
    ctx.lineWidth = isRagdoll ? 1.65 : 1.4;
    ctx.beginPath();
    ctx.moveTo(elbowX + sign * 8, elbowY - 16);
    ctx.quadraticCurveTo(elbowX + sign * 4, elbowY + 12, cp.x + sign * 2, cp.y + 10);
    ctx.quadraticCurveTo(cp.x - sign * 11, cp.y + 8, cp.x - sign * 12, cp.y - 4);
    ctx.stroke();

    ctx.restore();
  }

  private drawPaw(
    ctx: CanvasRenderingContext2D,
    paw: PawState,
    breath: number,
    layer: 'resting' | 'active',
  ): void {
    const activeArmWeight = Math.max(0, 1 - paw.idleWeight - paw.curlWeight);
    const resting = this.appearancePose.walk>.001||paw.idleWeight >= Math.max(paw.curlWeight, activeArmWeight);
    const curled = !resting && paw.curlWeight >= activeArmWeight;
    if (layer === 'resting' && resting) {
      ctx.save();
      ctx.globalAlpha = 1;
      ctx.save();
      // 伏睡時胸口長線收起，短圓腳掌依同一前腳路徑銜接。
      ctx.globalAlpha *= 1 - this.restRigWeight;
      const topSp = this.spinePoint(0.66, breath);
      const midSp = this.spinePoint(0.84, breath);
      const botSp = this.spinePoint(1.0, breath);
      const sign = paw.side === 'left' ? -1 : 1;
      const outerTopX = topSp.x + sign * 41;
      const outerBotX = botSp.x + sign * 35;
      const innerTopX = topSp.x + sign * 6.5;
      const innerBotX = botSp.x + sign * 9.5;

      if (this.customSkin) {
        this.drawCustomIdleLegDetails(
          ctx, this.customSkin, paw, topSp, midSp, botSp,
          sign, outerTopX, outerBotX, innerTopX, innerBotX,
        );
      } else {
        const isRagdoll = this.catBreed === 'ragdoll';
        if (isRagdoll && paw.side === 'right') {
          ctx.save();
          ctx.fillStyle = 'rgba(134, 118, 102, 0.80)';
          ctx.beginPath();
          ctx.ellipse(midSp.x + 21, midSp.y + 12, 9.5, 13.5, 0.22, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // 六款貓咪均保留同樣的原始前腿弧度。布偶貓用原奶茶灰線色，
        // 僅描胸前四條真正的前腿輪廓，不加回舊胸毛裝飾線。
        const lineGrad = ctx.createLinearGradient(topSp.x, topSp.y, botSp.x, botSp.y);
        if (isRagdoll) {
          lineGrad.addColorStop(0.0, 'rgba(93, 81, 72, 0.0)');
          lineGrad.addColorStop(0.18, 'rgba(93, 81, 72, 0.62)');
          lineGrad.addColorStop(0.92, 'rgba(93, 81, 72, 0.68)');
          lineGrad.addColorStop(1.0, 'rgba(93, 81, 72, 0.28)');
        } else {
          lineGrad.addColorStop(0.0, 'rgba(210, 212, 216, 0.0)');
          lineGrad.addColorStop(0.18, 'rgba(210, 212, 216, 0.64)');
          lineGrad.addColorStop(0.92, 'rgba(210, 212, 216, 0.62)');
          lineGrad.addColorStop(1.0, 'rgba(210, 212, 216, 0.25)');
        }
        ctx.strokeStyle = lineGrad;
        ctx.lineWidth = isRagdoll ? 1.55 : 1.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(outerTopX, topSp.y);
        ctx.quadraticCurveTo(midSp.x + sign * 41, midSp.y, outerBotX, botSp.y - 1);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(innerTopX, topSp.y + 10);
        ctx.lineTo(innerBotX, botSp.y - 1);
        ctx.stroke();
      }
      ctx.restore();
      if(this.restRigWeight<=.001)this.drawRestingFrontPaw(ctx, paw, breath);
      ctx.restore();
    }

    // 2）胸前連續彎曲的關節式手臂（對照影片 8.3、10.6、23.2、26.2 秒）
    if (layer === 'active' && curled) {
      this.drawBentCurledArm(ctx, paw, breath, 1);
    }

    // 3）柔軟圓潤的敲鍵或握鼠手臂
    if (layer === 'active' && !resting && !curled) {
      // 前腳維持原本肩膀的定位；不可把前臂改接到下腹或後腳。
      const sh = this.getLiveShoulder(paw, breath);
      const mouseClickDrop =
        paw.mode === 'mouse'
          ? Math.max(this.mouseLeftPress, this.mouseRightPress, this.mouseMiddlePress) * .9
          : 0;
      const [px,py]=limitForepaw([sh.x,sh.y],[paw.pos.x,paw.pos.y+mouseClickDrop],CAT_RIG.shoulderHeight2D);

      ctx.save();
      ctx.globalAlpha = 1;

      // 每隻前爪只畫一條目前姿勢的連續前臂，不再額外重畫殘影手臂。
      // 原本的 smear 疊線會讓移動時出現多餘的輪廓與錯位色塊。
      // 伸向滑鼠時仍保留原毛色與肩膀位置。
      const withCrease = paw.mode !== 'mouse';
      this.drawPlumpCatArm(ctx, paw.side, sh.x, sh.y, px, py, paw.impactSquash, withCrease);
      ctx.restore();
    }
  }

  private drawKeyBubbles(ctx: CanvasRenderingContext2D): void {
    const now = this.inputNow();

    for (const b of this.bubbles) {
      const age = now - b.createdAt;
      const t = Math.min(1, age / b.lifetime);

      let scale = 1;
      if (t < 0.11) {
        const p = t / 0.11;
        scale = 0.62 + Math.sin(p * Math.PI * 0.65) * 0.44;
      } else if (t > 0.76) {
        scale = 1 - ((t - 0.76) / 0.24) * 0.1;
      }
      // 氣泡從生成後的第一幀起就「同時」上浮與淡出，
      // 不先停留全不透明、也不等上移完才開始消失。
      const alpha = Math.max(0, 1 - t);
      // 水平錨點保持在對應鍵帽，垂直移動與透明度共用同一生命週期 t。
      const rise = 18 * (1 - (1 - t) * (1 - t));

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(b.x, b.y - rise);
      ctx.rotate(b.rot);
      ctx.scale(scale, scale);

      // 注音使用繁中字型，其他鍵名仍依照原本樣式繪製。
      const isZhuyinGlyph = /[ㄅ-ㄩˊˇˋ˙]/.test(b.label);
      ctx.font = isZhuyinGlyph
        ? '700 13px "Microsoft JhengHei UI", "Noto Sans TC", system-ui, sans-serif'
        : '700 12px "Segoe UI", system-ui, sans-serif';
      const textW = ctx.measureText(b.label).width;
      const boxW = b.isSpace ? 40 : Math.max(24, textW + 13);
      const boxH = 24;
      const bx = -boxW / 2;
      const by = -boxH / 2;

      ctx.shadowColor = 'rgba(0, 0, 0, 0.22)';
      ctx.shadowBlur = 5;
      ctx.shadowOffsetY = 2;

      ctx.fillStyle = '#c8cac6';
      this.roundRect(ctx, bx, by + 2.2, boxW, boxH, 5.5);
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = 'rgba(38, 40, 46, 0.42)';
      ctx.lineWidth = 1.05;
      this.roundRect(ctx, bx, by, boxW, boxH - 1.3, 5.5);
      ctx.fill();
      ctx.stroke();

      if (b.isSpace) {
        ctx.strokeStyle = '#222429';
        ctx.lineWidth = 1.55;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(-9, -1);
        ctx.lineTo(-9, 2.0);
        ctx.lineTo(9, 2.0);
        ctx.lineTo(9, -1);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#1e2025';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(b.label, 0, -0.5);
      }

      ctx.restore();
    }
  }

  private drawCustomCatBody(
    ctx: CanvasRenderingContext2D,
    s: ResolvedSkin,
    breath: number,
    purrShift: number,
  ): void {
    const { leftPts, rightPts } = this.getBodyContour(breath, purrShift);
    const bellySwell = 1 + this.typingHunch * 0.008;
    const headCenter = this.spinePoint(0.24, breath);
    const hcx = headCenter.x + purrShift;
    const hcy = headCenter.y;

    const crownRelY = this.spinePoint(0.11, breath).y - hcy;
    const crownPt = {
      x: hcx - crownRelY * Math.sin(this.headTilt),
      y: hcy + crownRelY * Math.cos(this.headTilt),
    };
    const basePt = this.spinePoint(1.0, breath);

    ctx.save();
    ctx.shadowColor = s.isDarkBase ? 'rgba(18, 17, 18, 0.42)' : 'rgba(30, 32, 42, 0.22)';
    ctx.shadowBlur = s.isDarkBase ? 1.6 : 5;
    if (!s.isDarkBase) ctx.shadowOffsetY = 2;

    // 2）整合後的柔性身體路徑
    const traceBodyPath = (includeCrown = true) => {
      if(this.traceSleepBodyPath(ctx,breath,purrShift,includeCrown))return;
      if(this.appearancePose.stand>.0001){this.traceHandoverTorso(ctx,breath,purrShift);return;}
      ctx.beginPath();
      const crownCos = Math.cos(this.headTilt);
      const crownSin = Math.sin(this.headTilt);
      const crownY = crownPt.y - 2;
      const topLeft = {
        x: leftPts[0].x + 14 * crownCos + 6 * crownSin,
        y: leftPts[0].y + 14 * crownSin - 6 * crownCos,
      };
      const topRight = {
        x: rightPts[0].x - 14 * crownCos + 6 * crownSin,
        y: rightPts[0].y - 14 * crownSin - 6 * crownCos,
      };
      if (includeCrown) {
        ctx.moveTo(topLeft.x, topLeft.y);
        ctx.quadraticCurveTo(crownPt.x, crownY, topRight.x, topRight.y);
      } else {
        // 頭頂兩耳間的外框線不繪製；兩側臉部輪廓仍沿原曲線。
        ctx.moveTo(topRight.x, topRight.y);
      }
      // 頭頂右側與輪廓切片使用切線方向一致的曲線，不再硬轉折。
      ctx.bezierCurveTo(
        topRight.x + (topRight.x - crownPt.x) * 0.25,
        topRight.y + (topRight.y - crownY) * 0.25,
        rightPts[0].x - (rightPts[1].x - rightPts[0].x) * 0.28,
        rightPts[0].y - (rightPts[1].y - rightPts[0].y) * 0.28,
        rightPts[0].x, rightPts[0].y,
      );
      for (let i = 0; i < rightPts.length - 1; i++) {
        const p0 = rightPts[i];
        const p1 = rightPts[i + 1];
        ctx.quadraticCurveTo(p0.x, p0.y, (p0.x + p1.x) * 0.5, (p0.y + p1.y) * 0.5);
      }
      ctx.lineTo(rightPts[rightPts.length - 1].x, rightPts[rightPts.length - 1].y);
      ctx.quadraticCurveTo(basePt.x + purrShift, basePt.y + 6, leftPts[leftPts.length - 1].x, leftPts[leftPts.length - 1].y);
      for (let i = leftPts.length - 1; i > 0; i--) {
        const p0 = leftPts[i];
        const p1 = leftPts[i - 1];
        ctx.quadraticCurveTo(p0.x, p0.y, (p0.x + p1.x) * 0.5, (p0.y + p1.y) * 0.5);
      }
      // 左側最後一段接回頭頂；首尾切線一致，避免左耳根缺角與凸角。
      ctx.bezierCurveTo(
        leftPts[0].x, leftPts[0].y,
        topLeft.x - (crownPt.x - topLeft.x) * 0.25,
        topLeft.y - (crownY - topLeft.y) * 0.25,
        topLeft.x, topLeft.y,
      );
      // 填色 / 裁切仍使用封閉身體形狀；描線只畫兩側而不封回頭頂。
      if (includeCrown) ctx.closePath();
    };

    if(this.appearancePose.stand>.0001)this.strokeHandoverBoundary(ctx,purrShift,s.outlineColor);
    traceBodyPath();
    const furGrad = ctx.createRadialGradient(hcx, hcy + 65, 18, basePt.x, basePt.y - 60, 150);
    furGrad.addColorStop(0.0, s.furColor);
    furGrad.addColorStop(1.0, s.furSecondaryColor);
    this.fillBodyCoat(ctx,s.furColor,furGrad);

    // 3）經裁切的毛色花紋與自訂斑點
    ctx.save();
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.clip();

    const midTorso = this.spinePoint(0.70, breath);
    const chestSp = this.spinePoint(0.56, breath);

    if (s.flankColor) {
      for (const sgn of [-1, 1]) {
        ctx.save();
        ctx.globalAlpha = 0.62 * (sgn < 0 ? 1 - 0.74 * this.sleepPose : 1);
        ctx.fillStyle = s.flankColor;
        ctx.shadowColor = s.flankColor;
        ctx.shadowBlur = 10;
        ctx.beginPath();
        const w = this.sleepPose;
        const fx = (midTorso.x + sgn * 62) * (1-w) + (this.catCenterX + (sgn < 0 ? -60 : 64)) * w + purrShift;
        const fy = (midTorso.y + 6) * (1-w) + (this.catBaseY - (sgn < 0 ? 12 : 42)) * w;
        ctx.ellipse(fx, fy, 48, 82 * (1 - 0.48 * w), sgn * -0.14, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    if (s.bellyBibColor) {
      ctx.fillStyle = s.bellyBibColor;
      ctx.beginPath();
      const w = this.sleepPose;
      const awakeChest = this.awakeSpinePoint(0.56, breath);
      // 白胸隨前爪收在頭下，不把胸前花紋移到屁股上。
      ctx.ellipse(awakeChest.x + (this.catCenterX - 27 - awakeChest.x) * w + purrShift,
        (awakeChest.y + 38) * (1 - w) + (this.catBaseY - 10) * w,
        36 - 5 * w, 62 - 45 * w, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    if (s.pattern === 'tabby' && s.stripeColor) {
      if (s.id === 'orange-tabby' || s.id === 'american-shorthair') {
        // 內建虎斑：左右各四條短斜紋，沿身體微彎，絕不回勾。
        // 胸前的原始前腿輪廓維持不變。
        const flankStripes=TABBY_FLANKS;
        for (const sign of [-1, 1]) {
          for (const stripe of flankStripes) {
            const lower = BODY_SLICES.findIndex(slice => slice.t >= stripe.t);
            const right = BODY_SLICES[Math.max(1, lower)];
            const left = BODY_SLICES[Math.max(0, lower - 1)];
            const progress = Math.min(1, Math.max(0,
              (stripe.t - left.t) / Math.max(0.001, right.t - left.t),
            ));
            const halfWidth = (left.hw + (right.hw - left.hw) * progress) * bellySwell;
            const awake = this.awakeSpinePoint(stripe.t, breath);
            const oldEdge = this.blendSleepContour(stripe.t, sign as -1 | 1,
              { x: awake.x + purrShift + sign * halfWidth, y: awake.y }, breath);
            const p=this.appearancePose,profile=Math.abs(p.facing)*p.stand;
            const shape=handoverBodyStation2D(p,stripe.t),surface=sign<0?shape.left:shape.right;
            const edge={x:oldEdge.x+(awake.x+purrShift+surface.x-oldEdge.x)*profile,y:oldEdge.y+surface.y*profile};
            const from = { x: edge.x - sign * 4*(1-profile), y: edge.y+Math.sign(-surface.y)*4*profile };
            const to = { x: from.x - sign * stripe.reach*(1-profile)+p.facing*stripe.drop*profile, y: from.y + stripe.drop*(1-profile)-Math.sign(surface.y)*stripe.reach*profile };
            // 控制點都落在起點到終點之間；不允許形成 U/C 形彎鉤。
            const c1 = { x: from.x+(to.x-from.x)*.23+stripe.bend*profile, y: from.y+(to.y-from.y)*.27+stripe.bend*(1-profile) };
            const c2 = { x: from.x+(to.x-from.x)*.71+stripe.bend*profile, y: from.y+(to.y-from.y)*.75+stripe.bend*(1-profile) };
            this.drawSoftTabbyCurve(ctx, from, c1, c2, to, s.stripeColor, stripe.width, stripe.opacity);
          }
        }
      } else {
        // 使用者自訂的其他虎斑外觀維持原有條紋規則。
        ctx.strokeStyle = s.stripeColor;
        ctx.lineCap = 'round';
        ctx.lineWidth = 4.6;
        ctx.globalAlpha = 0.65;
        for (const sgn of [-1, 1]) {
          for (let i = 0; i < 4; i++) {
            const ty = midTorso.y - 26 + i * 20;
            ctx.beginPath();
            ctx.moveTo(midTorso.x + purrShift + sgn * 74, ty);
            ctx.quadraticCurveTo(midTorso.x + purrShift + sgn * 56, ty + 3, midTorso.x + purrShift + sgn * 42, ty + 7);
            ctx.stroke();
          }
        }
        ctx.globalAlpha = 1;
      }
    }

    if (s.pattern === 'calico') {
      const orangePatch = s.maskColor || '#ea9446';
      const darkPatch = s.calicoPatchColor || '#3c3634';
      ctx.save();
      ctx.shadowBlur = 4;
      ctx.shadowColor = orangePatch;
      ctx.fillStyle = orangePatch;
      ctx.beginPath();
      traceCoatPatch(ctx,midTorso.x+purrShift-54,midTorso.y+10,38,52*(1-.42*this.sleepPose),-.2,.4);
      ctx.fill();

      ctx.shadowColor = darkPatch;
      ctx.fillStyle = darkPatch;
      ctx.beginPath();
      traceCoatPatch(ctx,midTorso.x+purrShift+56,midTorso.y-4,36,56*(1-.42*this.sleepPose),.18,2.1);
      ctx.fill();
      ctx.restore();
    }

    // 身體上的自訂斑點
    for (const spot of s.spots) {
      if (spot.part !== 'body') continue;
      ctx.save();
      ctx.globalAlpha = spot.opacity ?? 0.85;
      ctx.fillStyle = spot.color;
      ctx.beginPath();
      ctx.ellipse(
        midTorso.x + purrShift + spot.x * 65,
        midTorso.y + spot.y * 65 * (1 - 0.48 * this.sleepPose),
        Math.max(2, spot.rx),
        Math.max(2, spot.ry * (1 - 0.40 * this.sleepPose)),
        spot.rotation || 0,
        0,
        Math.PI * 2,
      );
      ctx.fill();
      ctx.restore();
    }

    // 頭部座標系統中的花紋（隨 headTilt 平順旋轉）
    ctx.save();
    ctx.translate(hcx, hcy);
    ctx.rotate(this.headTilt);
    this.clipSleepHeadMarkings(ctx,hcx,hcy,breath,purrShift);
    const maskShift=this.headMarkingShift();

    if (s.pattern === 'bicolor' && s.maskColor) {
      ctx.save();
      ctx.fillStyle = s.maskColor;
      ctx.shadowColor = s.maskColor;
      ctx.shadowBlur = 4.5;
      ctx.beginPath();
      const coatExtent=this.appearancePose.stand*24;
      ctx.moveTo(-74-coatExtent,-44-coatExtent);
      ctx.lineTo(74+coatExtent,-44-coatExtent);
      ctx.lineTo(70+coatExtent,20);
      ctx.quadraticCurveTo(maskShift + 42, 18, maskShift + 26, 9);
      ctx.quadraticCurveTo(maskShift + 17, 0, maskShift + 13.5, -13);
      ctx.quadraticCurveTo(maskShift + 7, -21.5, maskShift, -22.5);
      ctx.quadraticCurveTo(maskShift - 7, -21.5, maskShift - 13.5, -13);
      ctx.quadraticCurveTo(maskShift - 17, 0, maskShift - 26, 9);
      ctx.quadraticCurveTo(maskShift - 42,18,-70-coatExtent,20);
      ctx.closePath();
      ctx.fill();
      if (s.foreheadBridgeColor) {
        ctx.fillStyle = s.foreheadBridgeColor;
        ctx.shadowBlur = 5.5;
        ctx.beginPath();
        ctx.ellipse(maskShift, -32, 18, 9, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else if (s.pattern === 'tuxedo' && s.bellyBibColor) {
      ctx.fillStyle = s.bellyBibColor;
      ctx.beginPath();
      ctx.ellipse(maskShift, 22, 26, 15, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (s.pattern === 'siamese' && s.maskColor) {
      ctx.save();
      ctx.fillStyle = s.maskColor;
      ctx.shadowColor = s.maskColor;
      ctx.shadowBlur = 9;
      ctx.beginPath();
      ctx.ellipse(maskShift,3,42+this.appearancePose.stand*4,27+this.appearancePose.stand*4,0,0,Math.PI*2);
      ctx.fill();
      ctx.restore();
    } else if (s.pattern === 'calico') {
      const orangePatch = s.maskColor || '#ea9446';
      const darkPatch = s.calicoPatchColor || '#3c3634';
      ctx.save();
      ctx.shadowBlur = 4;
      ctx.fillStyle = orangePatch;
      ctx.shadowColor = orangePatch;
      ctx.beginPath();
      traceCoatPatch(ctx,-34+maskShift*.4,-18,34,28,-.25,.4);
      ctx.fill();
      ctx.fillStyle = darkPatch;
      ctx.shadowColor = darkPatch;
      ctx.beginPath();
      traceCoatPatch(ctx,36+maskShift*.4,-16,32,26,.25,2.1);
      ctx.fill();
      ctx.restore();
    } else if (s.pattern === 'tabby' && s.stripeColor) {
      if (s.id === 'orange-tabby' || s.id === 'american-shorthair') {
        // 額頭僅三條短小毛流；臉頰只保留既有淡色鬍鬚，不加深色刷痕。
        const forehead=TABBY_FOREHEAD;
        for (const mark of forehead) {
          this.drawSoftTabbyCurve(
            ctx,
            { x: maskShift + mark.from[0], y: mark.from[1] },
            { x: maskShift + mark.c1[0], y: mark.c1[1] },
            { x: maskShift + mark.c2[0], y: mark.c2[1] },
            { x: maskShift + mark.to[0], y: mark.to[1] },
            s.stripeColor, mark.width, mark.opacity,
          );
        }
      } else {
        // 其他自訂虎斑外觀原樣保留，避免擴大此次修改範圍。
        ctx.strokeStyle = s.stripeColor;
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.globalAlpha = 0.78;
        ctx.beginPath();
        ctx.moveTo(maskShift - 11, -30);
        ctx.lineTo(maskShift - 8, -19);
        ctx.moveTo(maskShift, -32);
        ctx.lineTo(maskShift, -18);
        ctx.moveTo(maskShift + 11, -30);
        ctx.lineTo(maskShift + 8, -19);
        ctx.stroke();
        ctx.lineWidth = 2.8;
        for (const sgn of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(sgn * 58, 6);
          ctx.lineTo(sgn * 42, 9);
          ctx.moveTo(sgn * 56, 14);
          ctx.lineTo(sgn * 41, 16);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
    }

    // 頭部自訂斑點
    for (const spot of s.spots) {
      if (spot.part !== 'head') continue;
      ctx.save();
      ctx.globalAlpha = spot.opacity ?? 0.85;
      ctx.fillStyle = spot.color;
      ctx.beginPath();
      ctx.ellipse(
        maskShift + spot.x * 52,
        spot.y * 36,
        Math.max(2, spot.rx),
        Math.max(2, spot.ry),
        spot.rotation || 0,
        0,
        Math.PI * 2,
      );
      ctx.fill();
      ctx.restore();
    }

    ctx.restore(); // 結束頭部座標系統花紋繪製
    ctx.restore(); // 結束身體裁切區域

    if (s.outlineColor&&this.appearancePose.stand<=.0001) {
      ctx.save();
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      traceBodyPath(false);
      ctx.strokeStyle = s.outlineColor;
      ctx.lineWidth = 1.8;
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.restore();
    }

    if(this.appearancePose.stand>.0001)this.drawWalkingLegs(ctx,breath,true,purrShift);
    this.drawCollar(ctx,breath,purrShift,traceBodyPath);

    // 4）頭部座標系統中的耳朵、臉部細節與眼睛
    ctx.save();
    ctx.translate(hcx, hcy);
    ctx.rotate(this.headTilt);

    const lTwitch = Math.sin(this.earTwitchLeft * Math.PI) * 0.12 + this.idlePose.earLeft;
    const rTwitch = Math.sin(this.earTwitchRight * Math.PI) * 0.12 + this.idlePose.earRight;

    const drawCustomEar = (sideSign: -1 | 1, twitch: number, farWeight=0) => {
      ctx.save();
      const earPoint = this.getHeadEarAnchor(sideSign);
      ctx.translate(earPoint.x, earPoint.y);
      ctx.rotate(sideSign * (0.08 + twitch + this.sleepPose * 0.11 + this.lifePose.anger*.55 + this.socialPose.alert*.47+this.appearancePose.ears*1.40));
      // 只在入睡時稍微放低耳尖；原本耳形、內耳、耳根筆觸保持不變。
      ctx.scale((1-.12*this.appearancePose.ears)*(1-.18*farWeight),(1-this.sleepPose*.10-.20*this.appearancePose.ears)*(1-.12*farWeight));

      const earPath = () => {
        ctx.beginPath();
        ctx.moveTo(sideSign * 19, 20);
        ctx.bezierCurveTo(sideSign * 19, -8, sideSign * 12, -23, sideSign * 3, -21);
        ctx.bezierCurveTo(sideSign * -8, -18, sideSign * -16, -6, sideSign * -21, 8);
        ctx.closePath();
      };

      // 自訂貓咪也必須在畫耳朵前清掉身體的陰影，
      // 不能等耳朵填完後才清除，否則耳根會留下直線影。
      ctx.shadowColor = 'rgba(0, 0, 0, 0)';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;
      const baseEarCol =
        s.pattern === 'calico' && sideSign === -1
          ? s.maskColor || s.earOuterColor
          : s.earOuterColor;
      const earGrad = ctx.createLinearGradient(0, -23, 0, 18);
      earGrad.addColorStop(0.0, s.earTipColor || baseEarCol);
      earGrad.addColorStop(0.82, baseEarCol);
      // 耳根透明化必須沿用同一種毛色的 RGB，不能混入透明黑色。
      // 六款內建色均為 #RRGGBB；也兼容自訂 #RGB 與 CSS 色彩。
      const earBaseHex = baseEarCol.trim();
      const earFadeColor = /^#[0-9a-f]{6}$/i.test(earBaseHex)
        ? `${earBaseHex}00`
        : /^#[0-9a-f]{3}$/i.test(earBaseHex)
          ? `#${[...earBaseHex.slice(1)].map(c => c + c).join('')}00`
          : `rgb(from ${earBaseHex} r g b / 0)`;
      earGrad.addColorStop(1.0, earFadeColor);
      ctx.fillStyle = earGrad;
      earPath();
      ctx.fill();

      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;

      if (s.outlineColor) {
        ctx.strokeStyle = s.outlineColor;
        ctx.lineWidth = 1.85;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sideSign * 19, 17);
        ctx.bezierCurveTo(sideSign * 19, -8, sideSign * 12, -23, sideSign * 3, -21);
        ctx.bezierCurveTo(sideSign * -8, -18, sideSign * -16, -6, sideSign * -19, 5);
        ctx.stroke();
      }

      if (s.earInnerColor&&farWeight<.999) {
        ctx.save();ctx.globalAlpha*=1-farWeight;ctx.fillStyle = s.earInnerColor;
        ctx.beginPath();
        ctx.moveTo(sideSign * 11, 10);
        ctx.bezierCurveTo(sideSign * 11, -3, sideSign * 7, -13, sideSign * 2, -11);
        ctx.bezierCurveTo(sideSign * -4, -9, sideSign * -9, -1, sideSign * -10, 8);
        ctx.closePath();
        ctx.fill();ctx.restore();
      }

      if (s.earTuftColor&&farWeight<.999) {
        ctx.strokeStyle = s.earTuftColor;
        ctx.lineWidth = 1.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sideSign * -6, 6);
        ctx.quadraticCurveTo(sideSign * -1, 3, sideSign * 5, 6);
        ctx.moveTo(sideSign * -3, 10);
        ctx.quadraticCurveTo(sideSign * 2, 7.5, sideSign * 7, 10);
        ctx.stroke();
      }
      ctx.restore();
    };

    this.paintProjectedEars(ctx,traceBodyPath,hcx,hcy,drawCustomEar,lTwitch,rTwitch);
    ctx.save();this.clipStandingFace(ctx,hcx,hcy,breath,purrShift);

    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    const wShift = this.faceTurnX * 0.72;

    // 被撫摸時出現的臉頰紅暈
    if (s.blushColor && Math.max(this.squintAmount,this.idlePose.blush) > 0.12) {
      ctx.save();
      ctx.globalAlpha = 0.42 * Math.max(this.squintAmount,this.idlePose.blush);
      ctx.fillStyle = s.blushColor;
      ctx.beginPath();
      const leftBlush = this.projectHeadSurface(wShift - 30, 13, 14);
      const rightBlush = this.projectHeadSurface(wShift + 30, 13, 14);
      const cheekWidth = 8.5 * Math.cos(this.headYaw * 0.50);
      ctx.ellipse(leftBlush.x, leftBlush.y, cheekWidth, 4.6, -0.08, 0, Math.PI * 2);
      ctx.ellipse(rightBlush.x, rightBlush.y, cheekWidth, 4.6, 0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 鼻子、嘴巴與眼球 / 鬍鬚共用 2.5D 頭部投影。
    this.drawProjectedMuzzle(ctx, wShift, s.noseColor, s.mouthColor);

    // 各品種使用同一臉頰投影及輪廓限制，只保留自己的鬍鬚顏色、線寬。
    ctx.lineWidth = 1.1;
    this.drawCheekWhiskers(ctx, s.whiskerColor, traceBodyPath, hcx, hcy);

    this.drawCustomEyes(ctx,s,wShift,-1);ctx.restore();

    ctx.restore();
    ctx.restore();
  }

  /**
   * 參照 chanke17/KuroCat 的捕獵大圓眼高光：
   * 正常眨眼 / 待機無亮點；捕獵強度 > 0.25 才每眼顯示一顆小白色反光。
   * 跟隨原有瞳孔中心與尺寸，不修改虹膜、視線或眼睛輪廓。
   */
  private drawAuthorHuntingGlint(
    ctx: CanvasRenderingContext2D,
    px: number,
    py: number,
    pupilRx: number,
    pupilRy: number,
  ): void {
    const hunt = Math.max(0, Math.min(1, this.huntIntensity));
    if (hunt <= 0.25) return;

    const glintAlpha = Math.min(1, (hunt - 0.25) / 0.55) * 0.92;
    const glintRadius = 2.1 + hunt * 0.9;
    // 原作者的高光位置：大圓瞳左上方，而非兩顆固定在瞳孔中央的白點。
    const glintX = px - (pupilRx * 2) * 0.22 + glintRadius * 0.5;
    const glintY = py - (pupilRy * 2) * 0.22 + glintRadius * 0.5;
    ctx.fillStyle = `rgba(255, 255, 255, ${glintAlpha})`;
    ctx.beginPath();
    ctx.arc(glintX, glintY, glintRadius, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawCustomEyes(ctx: CanvasRenderingContext2D, s: ResolvedSkin, cx: number, eyeY: number): void {
    const closedEyeColor = this.getClosedEyeColor(s);
    const blinkVal = this.lifePose.blink;
    const expressionLid=expressionLidAmount(this.idlePose.id,this.idlePose.blink,this.lifePose.annoyance,this.lifePose.anger)*(1-this.socialPose.alert);
    const closedness = eyeClosureTarget(Math.max(
      blinkVal, this.appearancePose.blink, this.squintAmount * 0.85, this.petBodyEnergy * 0.6,
      this.petHeadEnergy * 0.9, this.sleepPose * 1.12, this.privacyClose, expressionLid>0&&this.idlePose.blink<.82?0:this.idlePose.blink, this.socialPose.blink, this.keyReactionPose.blink, this.lifePose.drowsy*.70, this.lifePose.anger*.38*(1-this.socialPose.alert)*(1-expressionLid), this.socialPose.joy*.94, this.socialPose.chin*.96, this.socialPose.nose*.85,
    ));
    const eyeXs = [cx - 23.0, cx + 23.0];
    const rx = 14.8 + this.typingHunch * 1.0 + Math.max(this.huntIntensity,this.socialPose.alert) * 0.85;
    const ry = 13.4 - this.typingHunch * 0.5 + Math.max(this.huntIntensity,this.socialPose.alert) * 1.4;

    for (let idx = 0; idx < 2; idx++) {
      ctx.save();
      const side = idx === 0 ? -1 : 1;
      const visibility=handoverEyeVisibility2D(this.appearancePose,side);
      if(visibility<.015){ctx.restore();continue;}
      ctx.globalAlpha*=visibility;
      const eyePoint = this.projectHeadSurface(eyeXs[idx] - cx, eyeY, 13);
      const eyeWidth=handoverEyeWidth2D(this.appearancePose,side);
      const fit=fitHandoverEye2D(this.appearancePose,cx*(1-this.appearancePose.stand)+eyePoint.x,eyePoint.y,rx,ry,eyeWidth);
      ctx.translate(fit.x,fit.y);
      // Surface width is applied exactly once; visibility only controls
      // occlusion. The far eye no longer shrinks by two independent factors.
      ctx.scale((1-Math.max(0,side*this.headYaw)*.18*(1-this.appearancePose.stand))*eyeWidth*fit.scale,(1-Math.abs(this.headPitch)*.07)*fit.scale);

      if (this.privacyMode || this.privacyClose > 0.45) {
        this.drawClosedEyeLid(ctx, closedEyeColor, 'privacy');
        ctx.restore();
        continue;
      }

      if (this.petHeadEnergy > 0.54 && blinkVal < 0.3 && this.socialPose.alert < .1) {
        this.drawClosedEyeLid(ctx, closedEyeColor, 'relaxed');
        ctx.restore();
        continue;
      }
      if (this.sleepPose > 0.88) {
        this.drawClosedEyeLid(ctx, closedEyeColor, 'relaxed');
        ctx.restore();
        continue;
      }
      if(eyesFullyClosed(closedness)){this.drawClosedEyeLid(ctx,closedEyeColor,'relaxed');ctx.restore();continue;}
      // Partial closure keeps both the pupil and iris inside the shrinking eye aperture.
      const openRy = ry * eyeOpeningRatio(closedness);
      if(openRy<.95){this.drawClosedEyeLid(ctx,closedEyeColor,'relaxed');ctx.restore();continue;}
      const curiousTilt = (idx === 0 ? -0.1 : 0.1) * (0.25 + this.typingHunch * 0.75) + (idx===0?1:-1)*.32*this.lifePose.anger;
      ctx.rotate(curiousTilt*(1-expressionLid*.9));
      // 眼皮遮住原本的虹膜、瞳孔、高光，保留下方半圓，不把整顆眼睛壓扁。
      if(expressionLid>.001){ctx.beginPath();ctx.rect(-rx-4,-openRy*(1-expressionLid),2*rx+8,2*openRy+8);ctx.clip();}

      const irisGrad = ctx.createLinearGradient(0, -openRy, 0, openRy);
      const irisOverride=hexColor(idx===0?this.spatialSkin.rightIrisColor:this.spatialSkin.leftIrisColor);
      irisGrad.addColorStop(0.0, irisOverride||s.eyeColorTop);
      irisGrad.addColorStop(1.0, irisOverride||s.eyeColorBottom);
      ctx.fillStyle = irisGrad;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, openRy, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.clip();
      {
        const px = this.eyeLookX;
        const py = Math.max(-openRy*.45,Math.min(openRy*.45,this.eyeLookY));
        ctx.fillStyle = s.pupilColor;
        ctx.beginPath();
        ctx.ellipse(px, py, 6.2 + Math.max(this.huntIntensity,this.socialPose.alert) * 5.0, 8.8 + Math.max(this.huntIntensity,this.socialPose.alert) * 2.6, 0, 0, Math.PI * 2);
        ctx.fill();

        if (s.eyeCatchlight && openRy>3.2) {
          // 既有關閉高光的自訂設定保持有效；啟用者僅捕獵時顯示單點反光。
          this.drawAuthorHuntingGlint(
            ctx, px, py,
            6.2 + Math.max(this.huntIntensity,this.socialPose.alert) * 5.0,
            8.8 + Math.max(this.huntIntensity,this.socialPose.alert) * 2.6,
          );
        }
      }
      ctx.restore();

      if (s.eyeRimColor && openRy > 2.2) {
        ctx.strokeStyle = s.eyeRimColor;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.ellipse(0, 0, rx, openRy, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  private drawCustomPlumpArm(
    ctx: CanvasRenderingContext2D,
    s: ResolvedSkin,
    side: 'left' | 'right',
    sx: number,
    sy: number,
    px: number,
    py: number,
    squash: number,
    withCrease: boolean,
  ): void {
    const dx = px - sx;
    const dy = py - sy;
    const len = Math.max(1, Math.hypot(dx, dy));
    const ux = dx / len;
    const uy = dy / len;
    const nx = -uy;
    const ny = ux;
    const wristDist = Math.max(6, len - 8);
    const wx = sx + ux * wristDist;
    const wy = sy + uy * wristDist;
    // 打字 / 多鍵沿用原有粗細；滑鼠前臂改為整段與原中段等粗。
    const rShoulder = withCrease ? 14.2 : 11.9;
    const rWrist = withCrease ? 9.4 : 11.9;
    const midArmRadius = withCrease ? rShoulder * 0.84 : rShoulder;
    const pawRx = 14.5 * (1 + squash * 0.14);
    const pawRy = 11.8 * (1 - squash * 0.12);

    ctx.save();
    const traceArmPath = () =>
      this.traceConnectedFrontPawPath(
        ctx, sx, sy, px, py, rShoulder, midArmRadius, rWrist, pawRx, pawRy,
      );

    // 完整的一塊前臂與前掌；原毛色在手腕附近銜接原腳掌色。
    // 不額外覆蓋白色橢圓，不畫陰影，也不產生平切的截斷線。
    const coat = ctx.createLinearGradient(sx, sy, px, py);
    // 肩根沿同一輪廓漸入，讓原身體毛色透出，不增加色塊、不改前臂中段及腳掌色。
    coat.addColorStop(0, 'rgba(0,0,0,0)');
    coat.addColorStop(Math.min(.18,Math.max(.10,14/len)),s.armColor);
    coat.addColorStop(0.28, s.armColor);
    coat.addColorStop(PAW_COAT_BLEND.start, s.armColor);
    coat.addColorStop(PAW_COAT_BLEND.end, s.pawColor);
    coat.addColorStop(1, s.pawColor);
    ctx.fillStyle = coat;
    traceArmPath();
    ctx.fill();

    // 自訂手臂斑點
    const armPart = side === 'left' ? 'leftArm' : 'rightArm';
    const armSpots = s.spots.filter((sp) => sp.part === armPart);
    if (armSpots.length > 0 && len > 24) {
      const armAng = Math.atan2(dy, dx);
      ctx.save();
      traceArmPath();
      ctx.clip();
      for (const sp of armSpots) {
        const frac = Math.max(0.1, Math.min(0.9, sp.x));
        ctx.globalAlpha *= sp.opacity ?? 0.85;
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.ellipse(
          sx + ux * (len * frac) + nx * sp.y,
          sy + uy * (len * frac) + ny * sp.y,
          Math.max(2, sp.rx),
          Math.max(2, sp.ry),
          armAng + (sp.rotation || 0),
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
      ctx.restore();
    }

    const edgeColor = s.pawOutlineColor || s.outlineColor;
    if (edgeColor) {
      // 保留原本各品種的輪廓配色，但手臂側線與貓掌只描同一段外緣。
      const edgeFade = ctx.createLinearGradient(sx, sy, px, py);
      edgeFade.addColorStop(0, 'rgba(0, 0, 0, 0)');
      edgeFade.addColorStop(0.30, edgeColor);
      edgeFade.addColorStop(1, edgeColor);
      ctx.strokeStyle = edgeFade;
      ctx.globalAlpha *= 0.92;
      ctx.lineWidth = 1.65;
      ctx.lineCap = 'round';
      this.traceConnectedFrontPawPath(
        ctx, sx, sy, px, py, rShoulder, midArmRadius, rWrist, pawRx, pawRy, false,
      );
      ctx.stroke();
    } else if (s.armCreaseColor && withCrease && len > 28) {
      for (const sgn of [-1, 1]) {
        const csx = sx + ux * (len * 0.18) + nx * sgn * (rShoulder * 0.86);
        const csy = sy + uy * (len * 0.18) + ny * sgn * (rShoulder * 0.86);
        const cex = sx + ux * (len * 0.72) + nx * sgn * (rWrist * 1.02);
        const cey = sy + uy * (len * 0.72) + ny * sgn * (rWrist * 1.02);
        ctx.strokeStyle = s.armCreaseColor;
        ctx.lineWidth = 1.3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(csx, csy);
        ctx.lineTo(cex, cey);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  private drawCustomBentArm(
    ctx: CanvasRenderingContext2D,
    s: ResolvedSkin,
    paw: PawState,
    breath: number,
    alpha: number,
  ): void {
    const sh = this.getLiveShoulder(paw, breath);
    const cp = paw.pos;
    const sign = paw.side === 'left' ? -1 : 1;
    const elbowX = sh.x + sign * 8;
    const elbowY = cp.y + 8;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const armCoat=ctx.createLinearGradient(sh.x,sh.y,cp.x,cp.y);
    armCoat.addColorStop(0,s.armColor);
    armCoat.addColorStop(.28,s.armColor);armCoat.addColorStop(PAW_COAT_BLEND.start,s.armColor);armCoat.addColorStop(PAW_COAT_BLEND.end,s.pawColor);armCoat.addColorStop(1,s.pawColor);
    ctx.strokeStyle = armCoat;
    ctx.lineWidth = 20;
    ctx.beginPath();
    ctx.moveTo(sh.x, sh.y);
    ctx.quadraticCurveTo(elbowX, elbowY, cp.x, cp.y);
    ctx.stroke();

    const armPart = paw.side === 'left' ? 'leftArm' : 'rightArm';
    for (const sp of s.spots) {
      if (sp.part !== armPart) continue;
      ctx.save();
      ctx.globalAlpha = alpha * (sp.opacity ?? 0.82);
      ctx.fillStyle = sp.color;
      ctx.beginPath();
      ctx.ellipse((elbowX + cp.x) * 0.5, (elbowY + cp.y) * 0.5, Math.min(8, sp.rx), Math.min(6, sp.ry), -0.3 * sign, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.fillStyle = s.pawColor;
    ctx.beginPath();
    ctx.ellipse(cp.x, cp.y, 12.5, 11.0, sign * 0.2, 0, Math.PI * 2);
    ctx.fill();

    const edge=ctx.createLinearGradient(sh.x,sh.y,cp.x,cp.y);
    edge.addColorStop(0,'rgba(0,0,0,0)');
    edge.addColorStop(.45,s.pawOutlineColor || s.legLineColor);
    edge.addColorStop(1,s.pawOutlineColor || s.legLineColor);
    ctx.strokeStyle=edge;
    ctx.lineWidth = 1.55;
    ctx.beginPath();
    ctx.moveTo(elbowX + sign * 8, elbowY - 16);
    ctx.quadraticCurveTo(elbowX + sign * 4, elbowY + 12, cp.x + sign * 2, cp.y + 10);
    ctx.quadraticCurveTo(cp.x - sign * 11, cp.y + 8, cp.x - sign * 12, cp.y - 4);
    ctx.stroke();
    ctx.restore();
  }

  private drawCustomIdleLegDetails(
    ctx: CanvasRenderingContext2D,
    s: ResolvedSkin,
    paw: PawState,
    topSp: Vec2,
    midSp: Vec2,
    botSp: Vec2,
    sign: -1 | 1,
    outerTopX: number,
    outerBotX: number,
    innerTopX: number,
    innerBotX: number,
  ): void {
    const armPart = paw.side === 'left' ? 'leftArm' : 'rightArm';
    for (const sp of s.spots) {
      if (sp.part !== armPart) continue;
      ctx.save();
      ctx.globalAlpha *= sp.opacity ?? 0.82;
      ctx.fillStyle = sp.color;
      ctx.beginPath();
      ctx.ellipse(midSp.x + sign * 21, midSp.y + (sp.x - 0.5) * 28, Math.max(3, sp.rx * 0.8), Math.max(3, sp.ry * 1.1), 0.2 * sign, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 手套與爪墊統一由 drawRestingFrontPaw 繪製，避免身體上多一塊不連續色斑。

    const lineGrad=ctx.createLinearGradient(topSp.x,topSp.y,botSp.x,botSp.y);
    lineGrad.addColorStop(0,'rgba(0,0,0,0)');
    lineGrad.addColorStop(.18,s.legLineColor);lineGrad.addColorStop(.92,s.legLineColor);
    lineGrad.addColorStop(1,s.legLineColor);
    ctx.strokeStyle = lineGrad;
    ctx.lineWidth = 1.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(outerTopX, topSp.y);
    ctx.quadraticCurveTo(midSp.x + sign * 41, midSp.y, outerBotX, botSp.y - 1);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(innerTopX, topSp.y + 10);
    ctx.lineTo(innerBotX, botSp.y - 1);
    ctx.stroke();
  }

  /**
   * 鍵帽造型完全沿用既有的配色、圓角與機械式按壓語彙，
   * 改由獨立的底面與抬高的頂面構成立體鍵帽。
   */
  private drawRaisedKeycap(
    ctx: CanvasRenderingContext2D,
    base: KeyboardQuad,
    topColor: string,
    sideColor: string,
    press: number,
    rgbWall?: {color:string;level:number},
  ): { x: number; y: number; width: number; height: number; top:KeyboardQuad } {
    return this.drawOriginalRaisedKeycap(ctx, base, topColor, sideColor, press,rgbWall);
  }

  private drawOriginalRaisedKeycap(
    ctx: CanvasRenderingContext2D,
    footprint: KeyboardQuad,
    topColor: string,
    sideColor: string,
    press: number,
    rgbWall?: {color:string;level:number},
  ): { x: number; y: number; width: number; height: number; top:KeyboardQuad } {
    const { base, top, wallSection, center, width, height } = this.getKeycapGeometry(footprint, press);
    // 接觸陰影留在鍵盤平面；鍵帽頂面透過垂直投影獨立抬高。
    this.roundedPolygon(ctx, [base.tl, base.tr, base.br, base.bl], 0.8);
    ctx.fillStyle = 'rgba(30, 32, 37, 0.24)';
    ctx.fill();

    // 各側壁均連接同一組投影後的實體頂點，不再以一個大梯形填滿鍵帽。
    this.roundedPolygon(ctx, [top.tl, top.bl, base.bl, base.tl], 0.45);
    ctx.fillStyle = sideColor;
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.20)';
    ctx.fill();
    this.roundedPolygon(ctx, [top.tr, top.br, base.br, base.tr], 0.45);
    ctx.fillStyle = sideColor;
    ctx.fill();
    ctx.fillStyle = 'rgba(23,26,30,0.22)';
    ctx.fill();
    this.roundedPolygon(ctx, [top.bl, top.br, base.br, base.bl], 0.48);
    ctx.fillStyle = sideColor;
    ctx.fill();
    const wall = this.fixedGradient(ctx,0,top.bl.y,0,base.bl.y,[[0,'rgba(23,27,32,0.10)'],[1,'rgba(23,27,32,0.37)']]);
    ctx.fillStyle = wall;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(base.bl.x + 0.55, base.bl.y - 0.35);
    ctx.lineTo(base.br.x - 0.55, base.br.y - 0.35);
    ctx.strokeStyle = 'rgba(23,27,32,0.34)';
    ctx.lineWidth = 0.55;
    ctx.stroke();

    // 先完成側壁燈帶，最後才覆蓋不透明頂面，避免光帶因透視投影跑到鍵帽表面。
    if(rgbWall){
      // 排除頂面的投影區域。側壁的遠側投影有時會與頂面重疊，
      // 即使後續覆蓋頂面，原本半透明的高光仍可能造成像素混色。
      ctx.save();
      const points=[base.tl,base.tr,base.br,base.bl,top.tl,top.tr,top.br,top.bl];
      const left=Math.min(...points.map(p=>p.x))-2,right=Math.max(...points.map(p=>p.x))+2;
      const upper=Math.min(...points.map(p=>p.y))-2,lower=Math.max(...points.map(p=>p.y))+2;
      ctx.beginPath();
      ctx.rect(left,upper,right-left,lower-upper);
      ctx.moveTo(top.tl.x,top.tl.y);ctx.lineTo(top.tr.x,top.tr.y);
      ctx.lineTo(top.br.x,top.br.y);ctx.lineTo(top.bl.x,top.bl.y);ctx.closePath();
      ctx.clip('evenodd');
      this.drawKeycapRgbSidewall(ctx,wallSection(KEYCAP_RGB_WALL_LOW),wallSection(KEYCAP_RGB_WALL_HIGH),rgbWall.color,rgbWall.level);
      ctx.restore();
    }

    this.roundedPolygon(ctx, [top.tl, top.tr, top.br, top.bl], 0.82);
    ctx.fillStyle = topColor;
    ctx.fill();
    const light = this.fixedGradient(ctx,top.tl.x,top.tl.y,top.br.x,top.br.y,KEYCAP_TOP_LIGHT);
    ctx.fillStyle = light;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(top.tl.x + 0.6, top.tl.y + 0.28);
    ctx.lineTo(top.tr.x - 0.6, top.tr.y + 0.28);
    ctx.strokeStyle = KEYCAP_EDGE_LIGHT;
    ctx.lineWidth = 0.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(top.bl.x + 0.6, top.bl.y + 0.12);
    ctx.lineTo(top.br.x - 0.6, top.br.y + 0.12);
    ctx.strokeStyle = KEYCAP_EDGE_DARK;
    ctx.lineWidth = 0.5;
    ctx.stroke();
    return { x: center.x, y: center.y, width: Math.max(1, width - 1.4), height: Math.max(1, height - 0.65), top };
  }

  private roundedPolygon(ctx: CanvasRenderingContext2D, points: Vec2[], radius: number): void {
    ctx.beginPath();this.traceRoundedPolygon(ctx,points,radius);
  }
  private traceRoundedPolygon(ctx: CanvasRenderingContext2D|Path2D, points: Vec2[], radius: number): void {
    // 以有限長度的切入/切出點做二次曲線。arcTo 在極小夾角會把切線
    // 外推至任意遠處，造成鍵帽斜面出現飛線；此方法始終在原始頂點包絡內。
    const clean = points.filter((p,i)=>i===0 || Math.hypot(p.x-points[i-1].x,p.y-points[i-1].y)>0.0001);
    if(clean.length>1 && Math.hypot(clean[0].x-clean[clean.length-1].x,clean[0].y-clean[clean.length-1].y)<0.0001)clean.pop();
    if(clean.length<3)return;
    for(let i=0;i<clean.length;i++){
      const p=clean[i], prev=clean[(i+clean.length-1)%clean.length], next=clean[(i+1)%clean.length];
      const a=Math.hypot(prev.x-p.x,prev.y-p.y), b=Math.hypot(next.x-p.x,next.y-p.y);
      const r=Math.min(radius,a*0.33,b*0.33);
      const enter={x:p.x+(prev.x-p.x)*r/a,y:p.y+(prev.y-p.y)*r/a};
      const exit={x:p.x+(next.x-p.x)*r/b,y:p.y+(next.y-p.y)*r/b};
      if(i===0)ctx.moveTo(enter.x,enter.y); else ctx.lineTo(enter.x,enter.y);
      ctx.quadraticCurveTo(p.x,p.y,exit.x,exit.y);
    }
    ctx.closePath();
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number,
  ): void {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  private trapezoidPath(
    ctx: CanvasRenderingContext2D,
    topHalfW: number,
    botHalfW: number,
    topY: number,
    botY: number,
    r: number,
  ): void {
    ctx.beginPath();
    ctx.moveTo(-topHalfW + r, topY);
    ctx.lineTo(topHalfW - r, topY);
    ctx.quadraticCurveTo(topHalfW, topY, topHalfW + 1, topY + r);
    ctx.lineTo(botHalfW, botY - r);
    ctx.quadraticCurveTo(botHalfW, botY, botHalfW - r, botY);
    ctx.lineTo(-botHalfW + r, botY);
    ctx.quadraticCurveTo(-botHalfW, botY, -botHalfW, botY - r);
    ctx.lineTo(-topHalfW - 1, topY + r);
    ctx.quadraticCurveTo(-topHalfW, topY, -topHalfW + r, topY);
    ctx.closePath();
  }
}

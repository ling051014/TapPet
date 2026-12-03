import {withEyeColors,normalizeAppearanceColors} from '../../src/appearanceColors';
import {mountAppearanceColorControls} from '../../src/appearanceColorControls';
import {installTooltips} from '../../src/tooltip';
import {readPlaygroundSettings,writePlaygroundSettings,type PlaygroundSettings} from './playgroundSettings';
import {orbitPointerStep,type OrbitPointerState} from '../../src/orbitGesture.js';
import {initSpatialStage} from './spatialStage';
import {setupEnvironmentDemo} from './environmentDemo';
import {createWebAvatarGrid} from './webAvatars';
import {mountKeyboardColorControls} from '../../src/keyboardColorControls';
import {TapPetEngine,type KeyboardOrientation} from '../../src/catEngine';
import { RendererHost } from '../../src/rendererHost';
import {MANUAL_PET_ACTIONS} from '../../src/manualPetActions';
import {normalizeCompanionCommand} from '../../src/companionSession';
import {normalizeCollarColor} from '../../src/collarColors';
import { catAudio } from '../../src/audio';
import type { KeyboardLayoutId } from '../../src/keyboardLayout';
import { BUILTIN_WEB_CATS } from './builtinCats';
import { initStateGallery } from './stateGallery';
import { keyboardEventToVk } from './webKeyMap';
import { initSelectionMotion } from './selectionMotion';
import { initFaqMotion } from './faqMotion';
import { initMobileNav } from './mobileNav';
import {initStyledSelects,syncStyledSelect} from './styledSelect';
import {DEMO_START,DEMO_CHAPTERS,DEMO_STATE_NAMES,demoScenesFor,demoInterpolate,validateDemoCoverage,buildDemoTimeline,locateDemoTime,restoreDemoScenePosition,type DemoCommand,type DemoScene,type DemoPoint} from './demoSequence';
import {sharedRenderFrame,renderLayout} from '../../src/renderFrame';
import {APPEARANCE_NAMES,APPEARANCE_VARIANTS,type AppearanceVariant} from '../../src/appearanceMotion.js';
 
/** Hero 是獨立的實際引擎靜態畫面，不啟動第二套即時動畫。 */
function initHeroPreview():void{
  const canvas=document.getElementById('hero-cat-preview') as HTMLCanvasElement|null;if(!canvas)return;
  let visible=false,preview:TapPetEngine|null=null,lastSize='';
  const draw=()=>{
    if(!visible||document.hidden||!canvas.clientWidth||!canvas.clientHeight)return;
    const size=canvas.clientWidth+'x'+canvas.clientHeight;if(size===lastSize)return;
    try{if(!preview){preview=new TapPetEngine(canvas,{embedded:true,snapshot:true,pixelRatioLimit:1.5});preview.setCatAppearance('black',BUILTIN_WEB_CATS[0]);preview.setKeyboardConfig('laptop','cat');}preview.resize();preview.renderStatePreview('idle');lastSize=size;canvas.dataset.heroReady='true';}
    catch(error){console.warn('主視覺預覽無法繪製',error);}
  };
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;if(visible)draw();}).observe(canvas);
  new ResizeObserver(draw).observe(canvas);document.addEventListener('visibilitychange',draw);
}
function initPlayground(): void {
  const canvas = document.getElementById('tappet-canvas') as HTMLCanvasElement | null;
  const viewport = document.getElementById('canvas-viewport') as HTMLDivElement | null;
  if (!canvas || !viewport) return;

  const engine = new RendererHost(canvas, { embedded: true,pixelRatioLimit:window.innerWidth<=768?1.5:2 });
  let prefs=readPlaygroundSettings();
  const savePrefs=(patch:Partial<PlaygroundSettings>)=>{prefs={...prefs,...patch};writePlaygroundSettings(prefs);};
  let currentLayout: KeyboardLayoutId = prefs.layout;
  let currentOrient: KeyboardOrientation = prefs.orient;
  let currentSkinId = BUILTIN_WEB_CATS.find(s=>s.id===prefs.skin)?.id??'black';
  let handoverPreviewActive=false;
  let webScale=prefs.scale/100;
  // 瀏覽器無法確知其他視窗的輸入法狀態，試玩只提供手動英 / 注音。
  engine.bubbleInputMode = prefs.bubbleMode;
  engine.showKeyBubbles=prefs.bubbles;
  let autoDemoRunning = prefs.auto;
  let initialRenderReady=false;
  let autoDemoTimer: number | null = null;
  let stageRunning=false;
  let pendingAppearance:(()=>void)|null=null;
  let pendingManual:(()=>void)|null=null;
  const manualTimers=new Set<number>();
  let manualScruff=false;
  const scruffButton=document.getElementById('btn-scruff-demo') as HTMLButtonElement|null;
  const workspace=document.getElementById('trial-controls')!;
  const nav=document.querySelector<HTMLElement>('.global-nav');
  const updateNavHeight=()=>workspace.style.setProperty('--trial-nav-height',Math.ceil(nav?.getBoundingClientRect().height??0)+'px');
  updateNavHeight();if(nav)new ResizeObserver(updateNavHeight).observe(nav);
  const isStageInViewport=()=>{
    if(document.hidden)return false;
    const rect=viewport.getBoundingClientRect(),top=Math.max(0,nav?.getBoundingClientRect().bottom??0);
    return rect.width>0&&rect.height>0&&rect.bottom>top&&rect.top<window.innerHeight&&rect.right>0&&rect.left<window.innerWidth;
  };
  const isStageVisible=()=>isStageInViewport();
  // 右欄捲動不影響舞台；只有真正離屏才導回整個工作區。
  const ensurePreviewVisible=()=>{if(!isStageInViewport())workspace.scrollIntoView({block:'start',behavior:'instant'});};
  const settingsBody=document.getElementById('trial-settings-body')!;
  const trialTabs=Array.from(document.querySelectorAll<HTMLButtonElement>('[data-trial-tab]'));
  const tabScroll=new Map<string,number>();
  let activeTrialTab='appearance';
  const selectTrialTab=(id:string,focus=false)=>{
    const selected=trialTabs.find(tab=>tab.dataset.trialTab===id);if(!selected)return;
    if(activeTrialTab!==id)tabScroll.set(activeTrialTab,settingsBody.scrollTop);
    for(const tab of trialTabs){
      const on=tab===selected;tab.classList.toggle('active',on);tab.setAttribute('aria-selected',String(on));tab.tabIndex=on?0:-1;
      const panel=document.getElementById(tab.getAttribute('aria-controls')??'');if(panel)panel.hidden=!on;
    }
    if(activeTrialTab!==id){activeTrialTab=id;settingsBody.scrollTop=tabScroll.get(id)??0;}
    savePrefs({tab:id});if(focus)selected.focus({preventScroll:true});
  };
  trialTabs.forEach((tab,i)=>{
    tab.addEventListener('click',()=>selectTrialTab(tab.dataset.trialTab!));
    tab.addEventListener('keydown',e=>{
      const n=e.key==='ArrowRight'?(i+1)%trialTabs.length:e.key==='ArrowLeft'?(i+trialTabs.length-1)%trialTabs.length:e.key==='Home'?0:e.key==='End'?trialTabs.length-1:-1;
      if(n<0)return;e.preventDefault();e.stopPropagation();selectTrialTab(trialTabs[n].dataset.trialTab!,true);
    });
  });
  selectTrialTab(trialTabs.some(t=>t.dataset.trialTab===prefs.tab)?prefs.tab:activeTrialTab);
  const coarsePointer=window.matchMedia('(pointer: coarse)');
  const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)');
  const lowPower=()=>coarsePointer.matches||window.innerWidth<=768||(navigator.hardwareConcurrency>0&&navigator.hardwareConcurrency<=4);
  const syncFrameLimit=()=>{const cap=autoDemoRunning||lowPower()||reducedMotion.matches?30:60;const ratio=lowPower()?1.5:2;engine.setFrameRateLimit(cap);engine.setPixelRatioLimit(ratio);viewport.dataset.frameRateLimit=String(cap);viewport.dataset.pixelRatioLimit=String(ratio);};

  const statusPill = document.getElementById('stage-status-pill');
  const updateStatusPill = () => {
    if (!statusPill) return;
    const layoutText = currentLayout === '108' ? '全108鍵' : '筆電鍵盤';
    const orientText = currentOrient === 'viewer' ? '面向觀眾' : '面向貓咪';
    statusPill.textContent = `${layoutText} · ${orientText}`;
  };

  engine.setCatAppearance(currentSkinId,withEyeColors(BUILTIN_WEB_CATS.find(s=>s.id===currentSkinId)!,prefs));
  engine.setKeyboardConfig(currentLayout, currentOrient);
  // 可視生命週期統一在下方初始化；下載頁深層連結不啟動動畫迴圈。
  const collarSelect=document.getElementById('web-collar-color') as HTMLSelectElement|null;
  const collarPicker=document.getElementById('web-collar-custom-color') as HTMLInputElement|null;
  let appearanceControls:ReturnType<typeof mountAppearanceColorControls>|null=null;
  const syncAppearanceColors=()=>{const p=normalizeAppearanceColors(prefs);appearanceControls?.sync(p,BUILTIN_WEB_CATS.find(s=>s.id===currentSkinId),collarSelect?.value!=='none');engine.setBell(p.bellColor,p.bellVisible);};
  if(collarSelect&&Array.from(collarSelect.options).some(o=>o.value===prefs.collar))collarSelect.value=prefs.collar;
  if(collarPicker)collarPicker.value=prefs.collarCustom;
  const applyCollar=()=>{
    if(!collarSelect||!collarPicker)return;
    collarPicker.hidden=collarSelect.value!=='custom';
    engine.setCollar(normalizeCollarColor(collarSelect.value==='custom'?collarPicker.value:collarSelect.value));
    savePrefs({collar:collarSelect.value,collarCustom:collarPicker.value});syncAppearanceColors();
  };
  collarSelect?.addEventListener('change',applyCollar);collarPicker?.addEventListener('input',applyCollar);applyCollar();
  const kinkTailButton=document.getElementById('web-kink-tail');
  let kinkTail=prefs.kinkTail;
  const applyKinkTail=()=>{engine.setKinkTail(kinkTail);kinkTailButton?.setAttribute('aria-checked',String(kinkTail));};
  kinkTailButton?.addEventListener('click',()=>{kinkTail=!kinkTail;savePrefs({kinkTail});applyKinkTail();});applyKinkTail();
  const paletteRoot=document.getElementById('web-keyboard-colors');if(paletteRoot){const controls=mountKeyboardColorControls(paletteRoot,colors=>{engine.setKeyboardColors(colors);savePrefs({colors});},{website:true});controls.sync(prefs.colors,true);engine.setKeyboardColors(prefs.colors);}
  updateStatusPill();

  const avatars=createWebAvatarGrid();avatars.setEyeColors(prefs);
  appearanceControls=mountAppearanceColorControls(document.getElementById('web-appearance-color-controls')!,patch=>{savePrefs(patch);if('heterochromia' in patch||'eyeColorLeft' in patch||'eyeColorRight' in patch){const s=BUILTIN_WEB_CATS.find(s=>s.id===currentSkinId)!;engine.setCatAppearance(s.id,withEyeColors(s,prefs));avatars.setEyeColors(prefs);}syncAppearanceColors();});syncAppearanceColors();
  let renderRequest=0;
  const syncRenderMode=()=>{
    const actual=engine.renderMode;
    document.querySelectorAll<HTMLButtonElement>('[data-web-render-mode]').forEach(b=>{b.classList.toggle('active',b.dataset.webRenderMode===actual);b.setAttribute('aria-pressed',String(b.dataset.webRenderMode===actual));});
    const orbitControls=document.getElementById('web-orbit-controls');if(orbitControls)orbitControls.hidden=actual!=='3d';
    avatars.setMode(actual);
  };
  // 依實際模式同步，包含 WebGL context lost 自動回退。
  new MutationObserver(syncRenderMode).observe(canvas,{attributes:true,attributeFilter:['data-render-mode']});
  document.querySelectorAll<HTMLButtonElement>('[data-web-render-mode]').forEach(btn=>{
    btn.addEventListener('click',async()=>{
      if(handoverPreviewActive)return;
      const mode=btn.dataset.webRenderMode==='3d'?'3d':'2d',request=++renderRequest;
      await engine.setRenderMode(mode);
      if(request!==renderRequest)return;
      syncRenderMode();
      if(engine.renderMode===mode){savePrefs({mode});if(mode==='3d')engine.setOrbitView(prefs.orbit.azimuth,prefs.orbit.elevation);}
      const status=document.getElementById('web-render-status');
      if(status)status.textContent=engine.renderMode!==mode?'此瀏覽器無法啟用 3D，已回到 2.5D。':'';
    });
  });
  const ro = new ResizeObserver(() => engine.resize());
  ro.observe(viewport);

  // 建立八款貓咪外觀的切換按鈕
  const skinHost = document.getElementById('skin-pills');
  if (skinHost) {
    BUILTIN_WEB_CATS.forEach((skin) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `skin-btn${skin.id === currentSkinId ? ' active' : ''}`;
      btn.dataset.skinId = skin.id;
      btn.setAttribute('aria-pressed', String(skin.id === currentSkinId));
      const name=document.createElement('span');name.textContent=skin.name;btn.append(avatars.create(skin,engine.renderMode),name);
      btn.addEventListener('click', () => {
        if(handoverPreviewActive||currentSkinId===skin.id)return;
        currentSkinId = skin.id;savePrefs({skin:skin.id});
        syncAppearanceColors();requestAppearance(()=>engine.setCatAppearance(skin.id,withEyeColors(skin,prefs)));
        skinHost.querySelectorAll('.skin-btn').forEach((el) => {
          const selected = (el as HTMLElement).dataset.skinId === skin.id;
          el.classList.toggle('active', selected);
          el.setAttribute('aria-pressed', String(selected));
        });
      });
      skinHost.appendChild(btn);
    });
  }

  // 鍵盤配置與方向切換按鈕
  const setLayout = (layout: KeyboardLayoutId) => {
    currentLayout = layout;savePrefs({layout});
    engine.setKeyboardConfig(currentLayout, currentOrient);
    document.querySelectorAll('[data-layout]').forEach((el) => {
      const selected = (el as HTMLElement).dataset.layout === layout;
      el.classList.toggle('active', selected);
      el.setAttribute('aria-pressed', String(selected));
    });
    updateStatusPill();
  };

  const setOrient = (orient: KeyboardOrientation) => {
    currentOrient = orient;savePrefs({orient});
    engine.setKeyboardConfig(currentLayout, currentOrient);
    document.querySelectorAll('[data-orient]').forEach((el) => {
      const selected = (el as HTMLElement).dataset.orient === orient;
      el.classList.toggle('active', selected);
      el.setAttribute('aria-pressed', String(selected));
    });
    updateStatusPill();
  };

  document.querySelectorAll('[data-layout]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = (btn as HTMLElement).dataset.layout === '108' ? '108' : 'laptop';
      setLayout(val);
    });
  });

  const setBubbleMode=(mode:PlaygroundSettings['bubbleMode'])=>{
    engine.bubbleInputMode=mode;savePrefs({bubbleMode:mode});
    document.querySelectorAll<HTMLButtonElement>('[data-web-bubble-mode]').forEach(item=>{
      item.classList.toggle('active',item.dataset.webBubbleMode===mode);item.setAttribute('aria-pressed',String(item.dataset.webBubbleMode===mode));
    });
  };
  document.querySelectorAll<HTMLButtonElement>('[data-web-bubble-mode]').forEach(btn=>btn.addEventListener('click',()=>setBubbleMode(btn.dataset.webBubbleMode==='zhuyin'?'zhuyin':'english')));
  setLayout(currentLayout);setOrient(currentOrient);setBubbleMode(prefs.bubbleMode);

  document.querySelectorAll('[data-orient]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const val = (btn as HTMLElement).dataset.orient === 'viewer' ? 'viewer' : 'cat';
      setOrient(val);
    });
  });

  // 特色卡片可直接跳轉並測試 108 鍵
  const try108Btn = document.getElementById('try-108-btn');
  if (try108Btn) {
    try108Btn.addEventListener('click', () => {
      setLayout('108');
      setOrient('viewer');
      selectTrialTab('input');workspace.scrollIntoView({behavior:'instant',block:'start'});
      startAutoDemo();
    });
  }

  // 桌布預覽背景切換（深色 / 淺色）
  const setBackdrop=(mode:PlaygroundSettings['backdrop'])=>{
    savePrefs({backdrop:mode});
    viewport.classList.toggle('backdrop-light',mode==='light');viewport.classList.toggle('backdrop-dark',mode==='dark');
    document.querySelectorAll<HTMLElement>('[data-backdrop]').forEach(b=>{const selected=b.dataset.backdrop===mode;b.classList.toggle('active',selected);b.setAttribute('aria-pressed',String(selected));});
  };
  document.querySelectorAll<HTMLElement>('[data-backdrop]').forEach(btn=>btn.addEventListener('click',()=>setBackdrop(btn.dataset.backdrop==='dark'?'dark':'light')));
  setBackdrop(prefs.backdrop);

  // 按鍵氣泡與呼嚕聲切換
  const btnBubbles = document.getElementById('btn-bubbles');
  const syncBubbles=()=>{btnBubbles?.classList.toggle('active',engine.showKeyBubbles);btnBubbles?.setAttribute('aria-pressed',String(engine.showKeyBubbles));};
  btnBubbles?.addEventListener('click',()=>{engine.showKeyBubbles=!engine.showKeyBubbles;savePrefs({bubbles:engine.showKeyBubbles});syncBubbles();});syncBubbles();
  let purrEnabled=prefs.purr;
  const btnPurr=document.getElementById('btn-purr');
  const syncPurr=()=>{catAudio.setEnabled(purrEnabled);btnPurr?.classList.toggle('active',purrEnabled);btnPurr?.setAttribute('aria-pressed',String(purrEnabled));};
  btnPurr?.addEventListener('click',()=>{purrEnabled=!purrEnabled;savePrefs({purr:purrEnabled});syncPurr();});syncPurr();

  // 密碼隱私互動示範（手動切換，或聚焦真正的 <input type="password">）
  const btnPrivacy = document.getElementById('btn-privacy-demo');
  const pwdInput = document.getElementById('web-pwd-test') as HTMLInputElement | null;
  let manualPrivacyPinned = false;
  let pwdInputFocused = false;
  const syncPrivacyState = () => {
    const active = manualPrivacyPinned || pwdInputFocused;
    engine.setPrivacyMode(active);
    if (btnPrivacy) {
      btnPrivacy.classList.toggle('active', active);
      btnPrivacy.setAttribute('aria-pressed', String(active));
      btnPrivacy.textContent = active ? '🙈 密碼防窺中' : '🔒 密碼防窺';
    }
  };
  if (btnPrivacy) {
    btnPrivacy.addEventListener('click', () => {
      manualPrivacyPinned = !manualPrivacyPinned;
      if (manualPrivacyPinned && autoDemoRunning) stopAutoDemo();
      syncPrivacyState();
    });
  }
  if (pwdInput) {
    pwdInput.addEventListener('focus', () => {
      pwdInputFocused = true;
      if (autoDemoRunning) stopAutoDemo();
      syncPrivacyState();
    });
    pwdInput.addEventListener('blur', () => {
      pwdInputFocused = false;
      syncPrivacyState();
    });
    pwdInput.addEventListener('keydown', () => {
      engine.onPrivacyTyping();
    });
  }

  // 縮放滑桿（20%～150%）
  const scaleSlider = document.getElementById('web-scale-slider') as HTMLInputElement | null;
  const scaleValBtn = document.getElementById('web-scale-val');
  const applyScalePct = (pct: number) => {
    const clamped = Math.max(20, Math.min(150, Math.round(pct)));
    webScale=clamped/100;engine.setRenderScale(webScale);savePrefs({scale:clamped});
    if (scaleSlider) scaleSlider.value = String(clamped);
    if (scaleValBtn) scaleValBtn.textContent = `${clamped}%`;
  };
  if (scaleSlider) {
    scaleSlider.addEventListener('input', () => applyScalePct(Number(scaleSlider.value)));
  }
  if (scaleValBtn) {
    scaleValBtn.addEventListener('click', () => applyScalePct(100));
  }

  applyScalePct(prefs.scale);

  // 完整自動展示：圖鑑清冊 → 情境時間軸 → 共用動作控制器；不輪播靜態縮圖。
  const btnAutoDemo = document.getElementById('btn-auto-demo');
  const demoCursor=document.getElementById('demo-cursor')!;
  const demoCaption=document.getElementById('demo-caption')!;
  const demoChapter=document.getElementById('web-demo-chapter') as HTMLSelectElement;
  const demoProgress=document.getElementById('demo-progress') as HTMLInputElement;
  const demoTime=document.getElementById('demo-time')!;
  const demoStatus=document.getElementById('demo-status')!;
  const cursorToggle=document.getElementById('demo-show-cursor') as HTMLInputElement;
  const captionToggle=document.getElementById('demo-show-caption') as HTMLInputElement;
  validateDemoCoverage();
  DEMO_CHAPTERS.forEach(chapter=>demoChapter.add(new Option(chapter,chapter)));
  demoChapter.value=Array.from(demoChapter.options).some(o=>o.value===prefs.chapter)?prefs.chapter:'all';
  cursorToggle.checked=prefs.cursor;captionToggle.checked=prefs.caption;
  const restoredDemo=restoreDemoScenePosition(prefs.scene,prefs.offset);
  let demoScenes=demoScenesFor(demoChapter.value),timeline=buildDemoTimeline(demoScenes),demoIndex=Math.max(0,demoScenes.findIndex(s=>s.marks[0].id===restoredDemo.scene)),demoPoint:DemoPoint={...DEMO_START};
  // 用情境 ID 加相對毫秒保存，合併睡眠情境時也遷移舊進度。
  let pendingSeek:number|null=demoScenes[demoIndex].marks[0].id===restoredDemo.scene?Math.min(restoredDemo.offset,timeline.entries[demoIndex].duration-1):null,scrubbing=false,scrubChanged=false,demoTailVk:number|null=null;
  let activeScene:DemoScene|null=null,elapsed=0,lastTick=0,eventIndex=0,markIndex=-1,sceneDuration=0;
  let demoPrivacy=false,demoInterruptedByAppearance=false;
  let movement:{from:DemoPoint;to:DemoPoint;at:number;duration:number;pet:boolean;visualOnly:boolean}|null=null;
  const demoButtons=new Set<string>();
  let lastPositionSave=-Infinity;
  const rememberDemoPosition=(force=false)=>{const now=performance.now();if(!force&&now-lastPositionSave<1000)return;lastPositionSave=now;savePrefs({chapter:demoChapter.value,scene:demoScenes[demoIndex]?.marks[0].id??'',offset:activeScene?elapsed:pendingSeek??0});};
  const preserveDemoPosition=()=>{if(activeScene)pendingSeek=Math.min(elapsed,Math.max(0,sceneDuration-1));rememberDemoPosition(true);};
  const hideDemoCursor=()=>{demoCursor.hidden=true;demoCursor.classList.remove('is-clicking');};
  const phaseNames:Record<string,string>={approach:'入場',contact:'交接',depart:'離場',settle:'坐定'};
  let observedHandover=false;
  const syncHandoverCaption=()=>{
    if(engine.appearanceChanging){
      const d=canvas.dataset,name=APPEARANCE_NAMES[d.appearanceVariant as AppearanceVariant];
      if(!name)return;
      observedHandover=true;hideDemoCursor();
      const phase=phaseNames[d.appearancePhase??''];
      if(phase){const label='換班 · '+name+' · '+phase;demoCaption.textContent=label;demoCaption.hidden=!captionToggle.checked;demoStatus.textContent=label;}
    }else if(observedHandover){
      observedHandover=false;
      if(autoDemoRunning){demoCaption.textContent='待機';demoCaption.hidden=!captionToggle.checked;demoStatus.textContent='待機';viewport.dataset.demoState='待機';viewport.dataset.demoStateId='idle';scheduleDemo();}
      else if(!autoDemoRunning){demoCaption.textContent='手動互動';demoCaption.hidden=!captionToggle.checked;demoStatus.textContent='換班完成 · '+(BUILTIN_WEB_CATS.find(s=>s.id===canvas.dataset.appearanceSkin)?.name??'');}
    }
  };
  new MutationObserver(syncHandoverCaption).observe(canvas,{attributes:true,attributeFilter:['data-appearance-phase','data-appearance-changing','data-appearance-variant']});
  function requestAppearance(action:()=>void){
    // A simulated privacy scene must not silently bypass a requested handover.
    // Actual privacy still wins; do not expose keys or force motion.
    if(manualPrivacyPinned||pwdInputFocused){action();return;}
    // The previous scene belongs to the outgoing cat. Release it BEFORE entry.
    if(autoDemoRunning&&activeScene&&!engine.appearanceChanging){
      pendingSeek=null;finishDemoScene(demoPrivacy);demoIndex=(demoIndex+1)%demoScenes.length;rememberDemoPosition(true);
      demoInterruptedByAppearance=true;
    }
    pendingAppearance=action;
    if(!isStageVisible())ensurePreviewVisible();
    syncStage();
    if(stageRunning&&isStageVisible()&&pendingAppearance){const next=pendingAppearance;pendingAppearance=null;next();}scheduleDemo();
  }
  const handoverPlay=document.getElementById('web-handover-play') as HTMLButtonElement|null;
  const handoverChoice=document.getElementById('web-handover-preview') as HTMLSelectElement|null;
  const handoverStatus=document.getElementById('web-handover-status');
  if(handoverChoice){if(Array.from(handoverChoice.options).some(o=>o.value===prefs.handover))handoverChoice.value=prefs.handover;handoverChoice.addEventListener('change',()=>savePrefs({handover:handoverChoice.value}));}
  const syncHandoverSkinSelection=()=>{
    currentSkinId=canvas.dataset.appearanceSkin??currentSkinId;savePrefs({skin:currentSkinId});syncAppearanceColors();
    skinHost?.querySelectorAll<HTMLButtonElement>('.skin-btn').forEach(b=>{const active=b.dataset.skinId===currentSkinId;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));});
  };
  async function runHandoverPreview(){
    if(handoverPreviewActive||!handoverChoice||!handoverPlay||!handoverStatus)return;
    if(engine.appearanceChanging){handoverStatus.textContent='目前仍在換班，請等這次坐定後再試播。';return;}
    if(manualPrivacyPinned||pwdInputFocused||reducedMotion.matches){handoverStatus.textContent='防窺或減少動態期間不播放換班。';return;}
    const value=handoverChoice.value;
    const sequence:readonly AppearanceVariant[]=value==='all'?APPEARANCE_VARIANTS:APPEARANCE_VARIANTS.filter(v=>v===value);
    if(!sequence.length)return;
    handoverPreviewActive=true;handoverPlay.disabled=true;
    const controls=Array.from(document.querySelectorAll<HTMLButtonElement>('#skin-pills .skin-btn,[data-web-render-mode]'));
    for(const control of controls)control.disabled=true;
    const finished:AppearanceVariant[]=[];
    try{
      for(const variant of sequence){
        if(!isStageVisible()||!stageRunning)break;
        const active=canvas.dataset.appearanceSkin??currentSkinId;
        const i=BUILTIN_WEB_CATS.findIndex(s=>s.id===active),target=BUILTIN_WEB_CATS[(i+1)%BUILTIN_WEB_CATS.length];
        handoverStatus.textContent='試播 '+(finished.length+1)+' / '+sequence.length+' · '+APPEARANCE_NAMES[variant];
        const ok=await engine.previewAppearance(withEyeColors(target,prefs),variant);
        syncHandoverSkinSelection();
        if(!ok)break;
        finished.push(variant);
      }
    }finally{
      handoverPreviewActive=false;handoverPlay.disabled=false;
      for(const control of controls)control.disabled=false;
      handoverStatus.textContent=(finished.length===sequence.length?'試播完成 ':'試播中止 ')+finished.length+' / '+sequence.length+' · '+(finished.map(v=>APPEARANCE_NAMES[v]).join('、')||'尚無完整交接');
      handoverStatus.dataset.completed=finished.join(',');syncStage();scheduleDemo();
    }
  }
  handoverPlay?.addEventListener('click',()=>requestAppearance(()=>{void runHandoverPreview();}));
  const clockLabel=(ms:number)=>{const s=Math.floor(Math.max(0,ms)/1000);return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');};
  const renderProgress=(time:number)=>{
    const t=Math.max(0,Math.min(timeline.total,time)),max=String(timeline.total),value=String(Math.round(t)),maxChanged=demoProgress.max!==max;
    if(maxChanged)demoProgress.max=max;
    if(maxChanged||demoProgress.value!==value){demoProgress.value=value;demoProgress.style.setProperty('--demo-fill',(100*t/Math.max(1,timeline.total))+'%');}
    const label=clockLabel(t)+' / '+clockLabel(timeline.total);if(demoTime.textContent!==label)demoTime.textContent=label;
  };
  renderProgress(timeline.entries[demoIndex].start+(pendingSeek??0));demoCaption.textContent='準備展示';demoCaption.hidden=!captionToggle.checked;
  const showDemoCaption=(index:number)=>{
    if(!activeScene)return;
    const mark=activeScene.marks[index];let actualId=mark.id;
    // 時間軸與渲染幀率不同時，姿勢名稱只顯示真實控制器的狀態。
    if(/^sleep-(loaf|prone|curl|side|face|stretch|belly|turn)$/.test(mark.id)){
      const life=engine.getLifePose(),posture=life.sleepPosture;
      actualId=life.sleep<.98?'sleep-enter':posture.transitioning?'sleep-turn':('sleep-'+posture.id) as typeof mark.id;
    }
    const fallbackTail=/^(tail-key|enter-tail|four-keys)$/.test(actualId)&&!engine.tailDemoUsesTail();
    const caption=fallbackTail?(actualId==='four-keys'?'多鍵操作（尾巴超距，腳掌接手）':'外緣按鍵（腳掌接手）'):(DEMO_STATE_NAMES.get(actualId)??actualId);
    const count=demoScenes.slice(0,demoIndex).reduce((n,s)=>n+s.marks.length,0)+index+1,total=demoScenes.reduce((n,s)=>n+s.marks.length,0);
    demoCaption.textContent=caption;demoCaption.hidden=!captionToggle.checked;
    demoProgress.setAttribute('aria-valuetext',caption+'，'+clockLabel(timeline.entries[demoIndex].start+elapsed));
    demoStatus.textContent=count+' / '+total+' · '+activeScene.chapter+' · '+caption;
    viewport.dataset.demoState=caption;viewport.dataset.demoStateId=actualId;viewport.dataset.demoProgress=String(count);
  };
  const moveDemoCursor=(point:DemoPoint,pet=false,visualOnly=false)=>{
    demoPoint=point;
    const w=viewport.clientWidth,h=viewport.clientHeight,frame=sharedRenderFrame(currentLayout,w,h,true,webScale),dim=renderLayout(currentLayout);
    const x=frame.offsetX+point.x*dim.width*frame.scale,y=frame.offsetY+point.y*dim.height*frame.scale;
    demoCursor.style.transform='translate3d('+Math.max(3,Math.min(w-20,x))+'px,'+Math.max(3,Math.min(h-24,y))+'px,0)';
    demoCursor.hidden=!cursorToggle.checked;
    if(!visualOnly){
      engine.onGlobalMouseMove(Math.max(0,Math.min(1,x/Math.max(1,w))),Math.max(0,Math.min(1,y/Math.max(1,h))));
      engine.onWindowCursor(point.x,point.y,pet,pet);
    }
  };
  const finishDemoScene=(reset=true)=>{
    if(demoPrivacy){demoPrivacy=false;if(!manualPrivacyPinned&&!pwdInputFocused)engine.setPrivacyMode(false);}
    if(activeScene){if(reset)engine.resetDemoScene();else engine.releaseDemoScene();}
    activeScene=null;movement=null;demoButtons.clear();lastTick=0;demoTailVk=null;
    // 標籤與游標生命週期分離：情境接續、暫停、離屏不清除最後名稱。
    hideDemoCursor();
  };
  const clearDemoTimers=()=>{
    if(autoDemoTimer!==null)window.clearTimeout(autoDemoTimer);autoDemoTimer=null;
    finishDemoScene();
  };
  const clearManualTimers=()=>{for(const timer of manualTimers)window.clearTimeout(timer);manualTimers.clear();if(manualScruff){manualScruff=false;engine.setDragging(false);scruffButton?.setAttribute('aria-pressed','false');}};
  const manualTimeout=(action:()=>void,ms:number)=>{
    const timer=window.setTimeout(()=>{manualTimers.delete(timer);if(stageRunning&&isStageVisible())action();},ms);
    manualTimers.add(timer);
  };
  const syncDemoButton=()=>{
    if(!btnAutoDemo)return;
    btnAutoDemo.classList.toggle('active',autoDemoRunning);
    btnAutoDemo.setAttribute('aria-pressed',String(autoDemoRunning));
    btnAutoDemo.textContent=autoDemoRunning?(stageRunning?'⏸ 停止展示':'⏸ 展示暫停'):'▶ 自動展示';
    if(!autoDemoRunning&&!engine.appearanceChanging){demoStatus.textContent='手動互動 · '+demoScenes.reduce((n,s)=>n+s.marks.length,0)+' 種可視狀態';demoCaption.textContent='手動互動';demoCaption.hidden=!captionToggle.checked;}
  };
  const stopAutoDemo = (persist=true) => {
    preserveDemoPosition();if(persist)savePrefs({auto:false});
    autoDemoRunning=false;demoInterruptedByAppearance=false;scrubbing=false;scrubChanged=false;clearDemoTimers();engine.setDemoControlled(false);
    delete viewport.dataset.demoState;delete viewport.dataset.demoStateId;delete viewport.dataset.demoProgress;
    if(stageRunning&&isStageVisible())engine.start();syncDemoButton();syncFrameLimit();
  };
  const scheduleDemo=(ms=33)=>{
    if(autoDemoRunning&&!scrubbing&&stageRunning&&autoDemoTimer===null)autoDemoTimer=window.setTimeout(runDemoTick,ms);
  };
  const runCommand=(command:DemoCommand,at:number)=>{
    switch(command.kind){
      case 'key':demoCursor.hidden=true;if(command.down)engine.onKeyDown(command.vk,!!command.repeat);else engine.onKeyUp(command.vk);break;
      case 'mouse':if(command.down){demoButtons.add(command.button);engine.onMouseDown(command.button);}else{demoButtons.delete(command.button);engine.onMouseUp(command.button,false);}demoCursor.classList.toggle('is-clicking',demoButtons.size>0);demoCursor.hidden=!cursorToggle.checked;break;
      case 'move':movement={from:demoPoint,to:command.to,at,duration:command.duration,pet:!!command.pet,visualOnly:!!command.visualOnly};break;
      case 'wheel':engine.onMouseWheel();break;
      case 'action':demoCursor.hidden=true;engine.playDemoAction(command.id,command.miss);break;
      case 'life':engine.prepareDemoLife(command.id);break;
      case 'sleep-start':engine.prepareDemoSleep();break;
      case 'sleep-posture':engine.requestDemoSleepPosture(command.id);break;
      case 'social':engine.prepareDemoSocial(command.id);break;
      case 'music':engine.prepareDemoMusic(command.id);break;
      case 'privacy':
        if(command.active){demoPrivacy=true;engine.setPrivacyMode(true);engine.onPrivacyTyping();}
        else if(demoPrivacy){demoPrivacy=false;if(!manualPrivacyPinned&&!pwdInputFocused)engine.setPrivacyMode(false);}
        break;
      case 'tail':{const k=engine.getTailDemoKey();demoTailVk=command.active?k.vkCodes[0]:null;engine.setTailKeyConfig(command.active?'custom':'off',command.active?[k.id]:[]);break;}
      case 'tail-key':if(demoTailVk!==null){if(command.down)engine.onKeyDown(demoTailVk,false);else engine.onKeyUp(demoTailVk);}break;
      case 'game':engine.setGameActive(command.active);engine.setHeadphones(command.active);break;
      case 'drag':engine.setDragging(command.active);break;
      case 'comet':engine.setKeyboardComet(command.active);break;
      default:{const unhandled:never=command;throw Error('未實作展示命令：'+unhandled);}
    }
  };
  const processEventsTo=(time:number)=>{
    if(!activeScene)return;
    const updateMovement=(at:number)=>{
      if(!movement)return;
      const u=Math.max(0,Math.min(1,(at-movement.at)/movement.duration));
      moveDemoCursor(demoInterpolate(movement.from,movement.to,u),movement.pet,movement.visualOnly);
      if(u>=1)movement=null;
    };
    while(eventIndex<activeScene.events.length&&activeScene.events[eventIndex].at<=time){
      const item=activeScene.events[eventIndex++];updateMovement(item.at);runCommand(item.command,item.at);
    }
    updateMovement(time);
  };
  const enterDemoScene=(now:number)=>{
    activeScene=demoScenes[demoIndex];if(!activeScene)return false;
    const requested=Math.max(0,Math.min(timeline.entries[demoIndex].duration-1,pendingSeek??0));pendingSeek=null;
    const replayStart=now-requested;
    if(requested>0){engine.stop();engine.setDemoReplayClock(replayStart);}
    try{
      if(requested>0)engine.resetDemoScene();elapsed=0;eventIndex=0;markIndex=-1;sceneDuration=timeline.entries[demoIndex].duration;
      if(requested>0)demoPoint={...DEMO_START};
      if(requested>0){
        // 只重播目標情境，最多十多秒的狀態時計；不從整段開頭重播、不跳靜態縮圖。
        processEventsTo(0);
        for(let t=0;t<requested;){
          const next=Math.min(requested,t+1000/60),dt=(next-t)/1000;t=next;
          engine.setDemoReplayClock(replayStart+t);processEventsTo(t);
          engine.advanceDemoReplay(dt,replayStart+t,t===requested);
        }
        elapsed=requested;
      }else processEventsTo(0);
    }finally{engine.setDemoReplayClock(null);if(stageRunning&&isStageVisible())engine.start();}
    lastTick=performance.now();
    while(markIndex+1<activeScene.marks.length&&activeScene.marks[markIndex+1].at<=elapsed)markIndex++;
    showDemoCaption(Math.max(0,markIndex));renderProgress(timeline.entries[demoIndex].start+elapsed);
    return true;
  };
  const runDemoTick = () => {
    autoDemoTimer=null;
    if(!autoDemoRunning||scrubbing||!stageRunning)return;
    if(!isStageVisible()){syncStage();return;}
    if(engine.appearanceChanging){demoInterruptedByAppearance=true;lastTick=performance.now();hideDemoCursor();scheduleDemo();return;}
    if(demoInterruptedByAppearance){
      demoInterruptedByAppearance=false;
      if(activeScene){activeScene=null;movement=null;demoButtons.clear();demoTailVk=null;demoIndex=(demoIndex+1)%demoScenes.length;}
      // Keep the newly seated live cat; do not rewind/replay the interrupted scene.
      scheduleDemo(700);return;
    }
    if((engine.privacyMode&&!demoPrivacy)||manualPrivacyPinned||pwdInputFocused){stopAutoDemo();return;}
    if(!activeScene&&!enterDemoScene(performance.now())){stopAutoDemo();return;}
    if(!activeScene)return;
    // 渲染主執行緒偶發延遲時追上有限時計（與物理 200ms 上限一致），不讓展示無限慢速；離屏仍停表。
    const now=performance.now(),dt=Math.min(200,Math.max(0,now-lastTick));lastTick=now;elapsed=Math.min(sceneDuration,elapsed+dt);
    processEventsTo(elapsed);
    while(markIndex+1<activeScene.marks.length&&activeScene.marks[markIndex+1].at<=elapsed){markIndex++;showDemoCaption(markIndex);}
    if(/^sleep-(loaf|prone|curl|side|face|stretch|belly|turn)$/.test(activeScene.marks[Math.max(0,markIndex)].id))showDemoCaption(Math.max(0,markIndex));
    renderProgress(timeline.entries[demoIndex].start+elapsed);rememberDemoPosition();
    if(elapsed>=sceneDuration){finishDemoScene(false);demoIndex=(demoIndex+1)%demoScenes.length;rememberDemoPosition(true);scheduleDemo(33);return;}
    scheduleDemo();
  };
  let stopEnvironment=()=>{};
  const startAutoDemo = () => {
    stopEnvironment();
    if(manualPrivacyPinned||pwdInputFocused||engine.privacyMode&&!demoPrivacy)return;
    engine.setAiEnabled(false);
    if(engine.getCompanionMode()!=='off'){
      engine.setCompanion({mode:'off',minutes:25,startedAt:Date.now()});
      const status=document.getElementById('web-companion-status');if(status)status.textContent='自動展示已結束陪伴計時。';
    }
    demoInterruptedByAppearance=false;scrubbing=false;scrubChanged=false;clearDemoTimers();clearManualTimers();pendingManual=null;engine.clearHeldInputs();autoDemoRunning=true;engine.setDemoControlled(true);savePrefs({auto:true});rememberDemoPosition(true);
    engine.setMusicMode('off');const selector=document.getElementById('web-music-mode') as HTMLSelectElement|null;if(selector){selector.value='off';syncStyledSelect(selector);}
    if(stageRunning&&isStageVisible())engine.start();syncDemoButton();syncFrameLimit();scheduleDemo();
  };
  const runManual=(action:()=>void)=>{
    stopAutoDemo();clearManualTimers();engine.clearHeldInputs();pendingManual=null;
    if(stageRunning&&isStageVisible())action();
    else {pendingManual=action;ensurePreviewVisible();}
  };

  stopEnvironment=setupEnvironmentDemo(engine,action=>runManual(()=>{engine.setMusicMode('off');const music=document.getElementById('web-music-mode') as HTMLSelectElement|null;if(music){music.value='off';syncStyledSelect(music);}action();}),()=>stageRunning&&isStageVisible()).stop;
  if (btnAutoDemo) {
    btnAutoDemo.addEventListener('click', () => {
      if (autoDemoRunning) stopAutoDemo();
      else {startAutoDemo();ensurePreviewVisible();}
    });
  }

  const jumpDemo=(delta:number)=>{
    clearDemoTimers();pendingSeek=null;demoIndex=(demoIndex+delta+demoScenes.length)%demoScenes.length;
    startAutoDemo();ensurePreviewVisible();
  };
  document.getElementById('demo-prev')?.addEventListener('click',()=>jumpDemo(-1));
  document.getElementById('demo-next')?.addEventListener('click',()=>jumpDemo(1));
  demoChapter.addEventListener('change',()=>{clearDemoTimers();pendingSeek=null;demoScenes=demoScenesFor(demoChapter.value);timeline=buildDemoTimeline(demoScenes);demoIndex=0;renderProgress(0);startAutoDemo();ensurePreviewVisible();syncStage();scheduleDemo();});
  const commitScrub=()=>{
    if(!scrubChanged){scrubbing=false;return;}
    const target=locateDemoTime(timeline,Number(demoProgress.value));scrubbing=false;scrubChanged=false;
    if(manualPrivacyPinned||pwdInputFocused){renderProgress(timeline.entries[demoIndex].start+elapsed);return;}
    clearDemoTimers();demoIndex=target.index;pendingSeek=target.offset;startAutoDemo();ensurePreviewVisible();syncStage();scheduleDemo();
  };
  demoProgress.addEventListener('input',()=>{
    if(manualPrivacyPinned||pwdInputFocused)return;
    if(!scrubbing){scrubbing=true;if(autoDemoTimer!==null)window.clearTimeout(autoDemoTimer);autoDemoTimer=null;if(autoDemoRunning)engine.stop();}
    scrubChanged=true;const target=locateDemoTime(timeline,Number(demoProgress.value));const caption=DEMO_STATE_NAMES.get(target.entry.scene.marks[target.markIndex].id)??'';
    renderProgress(target.time);demoStatus.textContent='跳轉至 · '+target.entry.scene.chapter+' · '+caption;demoProgress.setAttribute('aria-valuetext',caption+'，'+clockLabel(target.time));
  });
  demoProgress.addEventListener('change',commitScrub);
  demoProgress.addEventListener('pointerup',commitScrub);
  demoProgress.addEventListener('pointercancel',commitScrub);
  demoProgress.addEventListener('blur',commitScrub);
  cursorToggle.addEventListener('change',()=>{savePrefs({cursor:cursorToggle.checked});if(!cursorToggle.checked)demoCursor.hidden=true;});
  captionToggle.addEventListener('change',()=>{savePrefs({caption:captionToggle.checked});demoCaption.hidden=!captionToggle.checked;});

  // 獨立滑鼠左右鍵示範按鈕（方便手機使用者）
  const musicSelect=document.getElementById('web-music-mode') as HTMLSelectElement|null;
  musicSelect?.addEventListener('change',()=>{
    stopAutoDemo();clearManualTimers();pendingManual=null;engine.clearHeldInputs();
    const mode=musicSelect.value;engine.setMusicMode(mode==='nod'||mode==='sway'||mode==='dance'?mode:'off');
    if(mode!=='off')ensurePreviewVisible();
  });
  for(const button of document.querySelectorAll<HTMLButtonElement>('[data-web-companion-mode]')){
    button.addEventListener('click',()=>{
      const minutes=document.getElementById('web-companion-minutes') as HTMLInputElement|null;
      const status=document.getElementById('web-companion-status');
      const command=normalizeCompanionCommand({mode:button.dataset.webCompanionMode,minutes:Number(minutes?.value),startedAt:Date.now()});
      if(!command)return;
      if(minutes)minutes.value=String(command.minutes);
      if(command.mode!=='off'){
        stopAutoDemo();clearManualTimers();pendingManual=null;engine.clearHeldInputs();
        engine.setMusicMode('off');if(musicSelect){musicSelect.value='off';syncStyledSelect(musicSelect);}
      }
      engine.setCompanion(command);
      if(status)status.textContent=command.mode==='off'?'已結束陪伴計時。':command.mode==='focus'?'已開始 '+command.minutes+' 分鐘專注；到期後於可用狀態慶祝。':'陪伴已啟動；每累計 '+command.minutes+' 分鐘活動提醒休息。';
    });
  }
  document.getElementById('btn-context-demo')?.addEventListener('click',()=>{
    const id=(document.getElementById('web-context-demo') as HTMLSelectElement).value;
    const allowed=["greeting","sulk","anniversary","birthday","christmas","halloween","lunar-new-year","winter-curl","late-night","self-type","snowfall","low-battery","charging"] as const;
    const action=allowed.find(x=>x===id);if(!action)return;
    runManual(()=>{engine.setAiEnabled(false);engine.setMusicMode('off');if(musicSelect){musicSelect.value='off';syncStyledSelect(musicSelect);}engine.playIdleAction(action);});
  });
  document.getElementById('btn-ai-demo')?.addEventListener('click',()=>{
    const state=(document.getElementById('web-ai-demo-state') as HTMLSelectElement).value;
    runManual(()=>{
      engine.setMusicMode('off');if(musicSelect){musicSelect.value='off';syncStyledSelect(musicSelect);}
      engine.setCompanion({mode:'off',minutes:25,startedAt:Date.now()});
      engine.setAiEnabled(false);engine.setAiEnabled(state!=='off');if(state==='off')return;
      if(state==='multi'){engine.reportAi({sessionId:'demo-1',state:'working'});engine.reportAi({sessionId:'demo-2',state:'working'});}
      else{
        if(['done','error','interrupted'].includes(state))engine.reportAi({sessionId:'demo-1',state:'working'});
        engine.reportAi({sessionId:'demo-1',state});
      }
    });
  });
  for(const {webButton:button,id} of MANUAL_PET_ACTIONS){
    document.getElementById(button)?.addEventListener('click',()=>{
      runManual(()=>{engine.setMusicMode('off');if(musicSelect){musicSelect.value='off';syncStyledSelect(musicSelect);}engine.playIdleAction(id);});
    });
  }

  scruffButton?.addEventListener('click',()=>{
    if(manualScruff){clearManualTimers();return;}
    runManual(()=>{
      if(engine.privacyMode)return;
      manualScruff=true;scruffButton?.setAttribute('aria-pressed','true');engine.setDragging(true);
      demoCaption.textContent='拎起移動';demoCaption.hidden=!captionToggle.checked;demoStatus.textContent='手動互動 · 拎起移動';
      manualTimeout(()=>{manualScruff=false;scruffButton?.setAttribute('aria-pressed','false');engine.setDragging(false);demoCaption.textContent='放下';demoStatus.textContent='手動互動 · 放下';manualTimeout(()=>{demoCaption.textContent='待機';demoStatus.textContent='手動互動 · 待機';},650);},1250);
    });
  });
  const btnMouseDemo = document.getElementById('btn-click-demo');
  if (btnMouseDemo) {
    btnMouseDemo.addEventListener('click', () => {
      runManual(()=>{
        engine.onMouseDown('left');
        manualTimeout(()=>{
          engine.onMouseUp('left',false);
          manualTimeout(()=>{engine.onMouseDown('right');manualTimeout(()=>engine.onMouseUp('right',false),320);},120);
        },320);
      });
    });
  }

  // 實體鍵盤即時互動
  window.addEventListener('keydown', (e) => {
    if(!stageRunning||!isStageVisible())return;
    if((e.target as HTMLElement|null)?.closest('[role=combobox], [role=listbox], [role=tablist], #trial-settings-body'))return;
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    // Space/Enter on a focused website control should activate the control, not simulate a key.
    if ((e.key === ' ' || e.key === 'Enter') && (e.target as HTMLElement | null)?.closest('button, a, summary')) return;
    if (engine.privacyMode&&!demoPrivacy) {
      if (autoDemoRunning) stopAutoDemo();
      engine.onPrivacyTyping();
      return;
    }
    const vk = keyboardEventToVk(e);
    if (vk !== null) {
      if (autoDemoRunning) stopAutoDemo();
      if(manualTimers.size){clearManualTimers();engine.clearHeldInputs();}pendingManual=null;
      engine.onKeyDown(vk, e.repeat);
    }
  });

  // 切換分頁時清除可能缺少 keyup 的暫存按鍵，避免貓爪卡在敲擊狀態。
  window.addEventListener('blur', () => {
    if(scrubChanged){commitScrub();return;}
    if(autoDemoRunning&&!scrubbing)return; // 真實焦點移出不會清除仍在播放的虛擬按鍵。
    scrubbing=false;scrubChanged=false;realMouseButtons.clear();clearDemoTimers();clearManualTimers();engine.clearHeldInputs();if(stageRunning&&isStageVisible()){engine.start();scheduleDemo();}
  });

  window.addEventListener('keyup', (e) => {
    if(!stageRunning||autoDemoRunning)return;
    const vk = keyboardEventToVk(e);
    if (vk !== null) {
      engine.onKeyUp(vk);
    }
  });

  // 舞台上的滑鼠移動、撫摸、視線追蹤與左 / 右 / 中鍵點擊
  let orbitPointer:number|null=null,orbitGesture:OrbitPointerState|null=null,orbitStarted=0;
  const realMouseButtons=new Set<number>();
  document.getElementById('web-reset-orbit')?.addEventListener('click',()=>{engine.resetOrbit();savePrefs({orbit:{azimuth:0,elevation:24.5}});});
  const rotateOrbit=(dx:number,dy:number)=>{engine.addOrbitDelta(dx,dy,viewport.clientHeight);};
  const rememberOrbit=()=>{if(!initialRenderReady)return;const orbit=engine.getOrbitView();if(orbit)savePrefs({orbit});};
  let pendingPointer:{clientX:number;clientY:number}|null=null,pointerFrame=0;
  const cancelPointer=()=>{if(pointerFrame)cancelAnimationFrame(pointerFrame);pointerFrame=0;pendingPointer=null;};
  const flushPointer=()=>{
    if(pointerFrame)cancelAnimationFrame(pointerFrame);pointerFrame=0;
    const e=pendingPointer;pendingPointer=null;if(!stageRunning||autoDemoRunning||!e)return;
    const rect = viewport.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
    engine.onGlobalMouseMove(nx, ny);

    // 將舞台座標映射至貓咪邏輯座標，以便準確判定撫摸頭部
    const { w: lw, h: lh } = engine.getLogicalSize();
    const frame=sharedRenderFrame(currentLayout,rect.width,rect.height,true,webScale);
    const drawW=lw*frame.scale,drawH=lh*frame.scale,ox=frame.offsetX,oy=frame.offsetY;
    const relX = (e.clientX - rect.left - ox) / Math.max(1, drawW);
    const relY = (e.clientY - rect.top - oy) / Math.max(1, drawH);

    // 貓咪頭部及身體在正規化邏輯空間中的範圍
    const overHead = relX >= 0.30 && relX <= 0.72 && relY >= 0.14 && relY <= 0.52;
    const overBody = relX >= 0.29 && relX <= 0.73 && relY > 0.52 && relY <= 0.73;
    const overCat = overHead || overBody;
    viewport.classList.toggle('petting', overCat);
    engine.onWindowCursor(relX, relY, overCat);
  };
  viewport.addEventListener('pointermove',e=>{
    if(!stageRunning)return;
    if(orbitPointer!==null){
      if(orbitPointer===e.pointerId&&orbitGesture){
        const next=orbitPointerStep(orbitGesture,e.clientX,e.clientY);orbitGesture=next;
        if(next.dragging&&(next.dx||next.dy))rotateOrbit(next.dx,next.dy);
      }
      return;
    }
    // 自動展示擁有模擬輸入；滑鼠經過不接管、不觸發撫摸，也不暫停。
    if(autoDemoRunning)return;
    pendingPointer={clientX:e.clientX,clientY:e.clientY};if(!pointerFrame)pointerFrame=requestAnimationFrame(flushPointer);
  });

  viewport.addEventListener('pointerleave', () => {
    cancelPointer();
    viewport.classList.remove('petting');
    if(!autoDemoRunning&&orbitPointer===null)engine.onWindowCursor(0.5, 0.5, false,false);
  });

  const takeManualInput=()=>{if(autoDemoRunning)stopAutoDemo();if(manualTimers.size){clearManualTimers();engine.clearHeldInputs();}pendingManual=null;};
  viewport.addEventListener('pointerdown', (e) => {
    if(!stageRunning||orbitPointer!==null||e.button<0||e.button>2)return;
    // 左鍵在 3D 先保留為可能的環視。只有放開時確認是短按才接管展示。
    if(e.button===0&&engine.renderMode==='3d'){
      cancelPointer();if(!autoDemoRunning)engine.cancelPetTap();
      orbitPointer=e.pointerId;orbitGesture={startX:e.clientX,startY:e.clientY,x:e.clientX,y:e.clientY,travel:0,dragging:false};
      orbitStarted=performance.now();viewport.setPointerCapture(e.pointerId);e.preventDefault();return;
    }
    takeManualInput();
    pendingPointer={clientX:e.clientX,clientY:e.clientY};flushPointer();realMouseButtons.add(e.button);
    const btnName = e.button === 2 ? 'right' : e.button === 1 ? 'middle' : 'left';
    engine.onMouseDown(btnName);
  });

  viewport.addEventListener('pointercancel',e=>{
    if(orbitPointer===e.pointerId){rememberOrbit();orbitPointer=null;orbitGesture=null;cancelPointer();return;}
    if(!autoDemoRunning){engine.cancelPetTap();for(const b of realMouseButtons)engine.onMouseUp(b===2?'right':b===1?'middle':'left',false);}realMouseButtons.clear();
  });
  viewport.addEventListener('lostpointercapture',e=>{if(orbitPointer===e.pointerId){rememberOrbit();orbitPointer=null;orbitGesture=null;cancelPointer();if(!autoDemoRunning)engine.cancelPetTap();}});
  window.addEventListener('pointerup', (e) => {
    // 環視的結束事件優先於自動展示的輸入閘門，否則指標會永遠卡在拖曳狀態。
    if(orbitPointer===e.pointerId){
      const next=orbitGesture?orbitPointerStep(orbitGesture,e.clientX,e.clientY):null;
      orbitPointer=null;orbitGesture=null;
      if(stageRunning&&next?.dragging){if(next.dx||next.dy)rotateOrbit(next.dx,next.dy);rememberOrbit();cancelPointer();}
      else if(stageRunning&&next&&!next.dragging&&performance.now()-orbitStarted<350){
        takeManualInput();pendingPointer={clientX:e.clientX,clientY:e.clientY};flushPointer();engine.onLocalPetTap();
      }else cancelPointer();
      return;
    }
    if(!stageRunning||autoDemoRunning||orbitPointer!==null)return;
    flushPointer();
    if(!realMouseButtons.delete(e.button))return;
    const btnName = e.button === 2 ? 'right' : e.button === 1 ? 'middle' : 'left';
    engine.onMouseUp(btnName);
  });

  viewport.addEventListener('contextmenu', (e) => {
    e.preventDefault();
  });

  viewport.addEventListener('wheel', () => {
    if(autoDemoRunning)return;
    engine.onMouseWheel();
  }, { passive: true });

  // 只在舞台實際可見時推進物理、音樂、自動展示。隱藏分頁及離屏不補算離開時間。
  const syncStage=()=>{
    const next=initialRenderReady&&isStageVisible();
    // 可見狀態沒變也須重新確認展示排程，避免快速捲動 / 換班取消最後一個 timer。
    if(next===stageRunning){if(next)scheduleDemo();return;}
    stageRunning=next;viewport.dataset.playback=next?'running':'paused';
    if(next){
      if(!scrubbing)engine.start();const appearance=pendingAppearance;pendingAppearance=null;const action=pendingManual;pendingManual=null;
      if(appearance)appearance();if(action)action();scheduleDemo();
    }else{
      // 手機拖曳時間軸時，舞台可能暫時離開畫面；不得用舊時間蓋掉尚未提交的拖曳值。
      if(autoDemoRunning&&!scrubbing)preserveDemoPosition();
      if(orbitPointer!==null){rememberOrbit();if(viewport.hasPointerCapture(orbitPointer))viewport.releasePointerCapture(orbitPointer);}
      orbitPointer=null;orbitGesture=null;realMouseButtons.clear();cancelPointer();viewport.classList.remove('petting');
      clearDemoTimers();clearManualTimers();stopEnvironment();engine.clearHeldInputs();engine.stop();
    }
    syncDemoButton();
  };
  viewport.dataset.playback='paused';
  const visibility=new IntersectionObserver(syncStage,{threshold:0});visibility.observe(viewport);
  document.addEventListener('visibilitychange',syncStage);
  window.addEventListener('pagehide',()=>{if(autoDemoRunning)preserveDemoPosition();rememberOrbit();scrubbing=false;scrubChanged=false;orbitPointer=null;orbitGesture=null;realMouseButtons.clear();cancelPointer();clearDemoTimers();clearManualTimers();stopEnvironment();engine.clearHeldInputs();engine.stop();stageRunning=false;viewport.dataset.playback='paused';});
  window.addEventListener('pageshow',syncStage);
  window.addEventListener('resize',()=>{syncFrameLimit();syncStage();},{passive:true});
  // 仍在可視範圍內的捲動不取消換班或消耗洗牌；真正離屏才停。
  window.addEventListener('scroll',syncStage,{passive:true});
  // 品牌列收合只改變 sticky 頂條位置，動畫結束後更新舞台可視範圍。
  nav?.addEventListener('transitionend',event=>{if(event.target===nav&&event.propertyName==='top')syncStage();});
  nav?.addEventListener('tappet-nav-change',syncStage);
  coarsePointer.addEventListener('change',syncFrameLimit);
  reducedMotion.addEventListener('change',()=>{if(reducedMotion.matches)stopAutoDemo(false);else syncFrameLimit();});
  // 設定先還原再開始動畫，不以預設 2.5D 畫面覆蓋保存的 3D 選擇。
  const initialMode=prefs.mode;
  void engine.setRenderMode(initialMode).then(()=>{
    syncRenderMode();if(engine.renderMode==='3d')engine.setOrbitView(prefs.orbit.azimuth,prefs.orbit.elevation);
    if(initialMode!==engine.renderMode){const status=document.getElementById('web-render-status');if(status)status.textContent='此瀏覽器無法啟用 3D，已回到 2.5D。';}
  }).finally(()=>{
    initialRenderReady=true;
    if(reducedMotion.matches||!prefs.auto)stopAutoDemo(false);else startAutoDemo();
    syncStage();
  });
}

function initMcp(): void {
  const snippet=JSON.stringify({mcpServers:{'tappet':{url:'http://127.0.0.1:27420/mcp'}}},null,2);
  const code=document.getElementById('mcp-code');
  if(code)code.textContent=snippet;
  const copy=async(value:string,el:HTMLElement,label:string)=>{
    try{await navigator.clipboard.writeText(value);el.textContent='已複製';}
    catch{el.textContent='複製失敗，請手動複製';}
    window.setTimeout(()=>{el.textContent=label;},1600);
  };
  const btn=document.getElementById('copy-mcp-btn');
  btn?.addEventListener('click',()=>void copy(snippet,btn,'複製設定'));
  document.querySelectorAll<HTMLButtonElement>('.prompt-chip').forEach(button=>{
    button.addEventListener('click',()=>{
      const label=button.querySelector('em');
      if(label)void copy(button.dataset.prompt||'',label,'複製提示詞');
    });
  });
}
function initSiteControls(): void {
  const root = document.documentElement;
  const toggle = document.getElementById('theme-toggle');
  const applyTheme = (theme: 'dark' | 'light') => {
    root.dataset.theme = theme;
    const label = theme === 'dark' ? '切換淺色主題' : '切換深色主題';
    toggle?.setAttribute('aria-label', label);
    toggle?.setAttribute('title', label);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#13141a' : '#f5f4f8');
  };
  let initial: 'dark' | 'light' = 'light';
  try { if (localStorage.getItem('tappet-site-theme') === 'dark') initial = 'dark'; } catch { /* 不影響試玩 */ }
  applyTheme(initial);
  toggle?.addEventListener('click', () => {
    const next = root.dataset.theme === 'light' ? 'dark' : 'light';
    applyTheme(next);
    try { localStorage.setItem('tappet-site-theme', next); } catch { /* 僅本次有效 */ }
  });

  const tabs = [...document.querySelectorAll<HTMLButtonElement>('.platform-tab')];
  const selectTab = (tab: HTMLButtonElement, focus = false) => {
    tabs.forEach(t => {
      const selected = t === tab;
      t.classList.toggle('active', selected);
      t.setAttribute('aria-selected', String(selected));
      t.tabIndex = selected ? 0 : -1;
      const panel = document.getElementById(t.getAttribute('aria-controls') || '');
      if (panel) panel.hidden = !selected;
    });
    if (focus) tab.focus();
  };
  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => selectTab(tab));
    tab.addEventListener('keydown', event => {
      let next = index;
      if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
      else if (event.key === 'ArrowLeft') next = (index + tabs.length - 1) % tabs.length;
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = tabs.length - 1;
      else return;
      event.preventDefault();
      event.stopPropagation();
      selectTab(tabs[next], true);
    });
  });
  if (tabs.length) selectTab(tabs[0]);
}

initSiteControls();
initMobileNav();
initFaqMotion();
initHeroPreview();
initPlayground();
initStateGallery();
initSpatialStage();
initStyledSelects();installTooltips();
initMcp();
initSelectionMotion(); 

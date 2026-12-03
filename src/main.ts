import {withEyeColors,normalizeAppearanceColors,DEFAULT_APPEARANCE_COLORS,type AppearanceColors} from './appearanceColors';
import {mountAppearanceColorControls} from './appearanceColorControls';
import {installTooltips} from './tooltip';
import {initialPrivacyPresentation,normalizePrivacyPresentation,allowsPrivacyInput,samePrivacyPresentation,type PrivacyPresentation} from './privacyPresentation';
import {initStyledSelects,syncStyledSelect} from '../website/src/styledSelect';
import {mountInputStatistics} from './inputStatistics';
import {normalizeAiEvent,type AiState} from './aiActivity';
import {startsScruffDrag} from './scruffPose.js';
import brandLogo from '../website/public/assets/tappet-logo.svg?url';
import {normalizeKeyboardColors,type KeyboardColors} from './keyboardColors';
import {mountKeyboardColorControls} from './keyboardColorControls';
import {catAvatar,updateCatAvatar} from './catAvatar';
import './style.css';
import { invoke } from '@tauri-apps/api/core';
import { listen,emit } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import type { KeyboardOrientation } from './catEngine';
import { RendererHost, type RenderMode } from './rendererHost';
import {MANUAL_PET_ACTIONS,isManualPetAction} from './manualPetActions';
import {normalizeCompanionCommand} from './companionSession';
import {normalizeMonthDay,normalizeCalendar,type CalendarHistory} from './contextMotion';
import type { RenderPerformance } from './motion';
import {isCustomCollarColor,normalizeCollarColor,resolveCollarColor,type CollarColorId} from './collarColors';
import {DEFAULT_TAIL_KEY_IDS,type TailKeyMode} from './tailKeys';
import { catAudio } from './audio';
import { DEFAULT_BUILTIN_CATS, type CatSkinConfig } from './catSkins';
import type { KeyboardLayoutId, BubbleInputMode } from './keyboardLayout';

interface AppSettings extends AppearanceColors {
  x: number | null;
  y: number | null;
  scale: number;
  alwaysOnTop: boolean;
  clickThroughLocked: boolean;
  showKeyBubbles: boolean;
  bubbleInputMode: BubbleInputMode;
  soundEnabled: boolean;
  autostart: boolean;
  catBreed: string;
  mcpEnabled: boolean;
  aiActivityEnabled: boolean;
  environmentSignals:boolean;
  keyboardComet:boolean;
  calendarEnabled:boolean;calendarBirthday:string;calendarAnniversary:string;calendarLateHour:number;calendarSulk:boolean;calendarWinter:boolean;powerReactions:boolean;
  mcpPort: number;
  keyboardLayout: KeyboardLayoutId;
  keyboardOrientation: KeyboardOrientation;
  keyboardColors: KeyboardColors;
  privacyPasswordGuard: boolean;
  renderMode: RenderMode;
  performanceMode: RenderPerformance;
  sleepDelaySeconds: number;
  collarColor: CollarColorId;
  kinkTail:boolean;
  headphones: boolean;
  musicMode: 'off'|'nod'|'sway'|'dance';
  tailKeyMode: TailKeyMode;
  tailKeyIds: string[];
  obsEnabled: boolean;
  headphoneAuto: boolean;
  displayPin: string|null;
}

type InputEvent =
  | { kind: 'keyDown'; vk: number; scan: number; repeat: boolean; imeZhuyin?: boolean | null }
  | { kind: 'keyUp'; vk: number; scan: number }
  | { kind: 'mouseDown'; button: string }
  | { kind: 'mouseUp'; button: string }
  | { kind: 'mouseWheel'; delta: number }
  | { kind: 'mouseMove'; x: number; y: number; nx: number; ny: number }
  | { kind: 'privacyTyping' }
  | { kind: 'resetInputs' };

interface WindowCursorInfo {
  relX: number;
  relY: number;
  insideWindow: boolean;
  overCat: boolean;
  altOverride?: boolean;
}

interface UpdateInfo {
  currentVersion: string;
  latestVersion: string;
  hasUpdate: boolean;
  releaseUrl: string;
  assetName: string | null;
  downloadUrl: string | null;
  assetSha256: string | null;
  assetSize: number | null;
  installKind: string;
  notesSummary: string;
}

interface UpdateProgressEvent {
  stage: string;
  message: string;
  info: UpdateInfo | null;
}

let appVersion = '0.2.0';
const buildCommit = String(import.meta.env.VITE_TAPPET_BUILD_SHA || '').slice(0, 7);
let latestUpdateInfo: UpdateInfo | null = null;
let updateBusy = false;
let dismissedVersion: string | null = null;
let toastAutoHideTimer: number | null = null;
let sliderDragging = false;
let mainPreviewScale:number|null=null;
let scaleDirty=false;
let scalePointerDown=false;
let scaleInFlight=false;
let queuedScale:{scale:number;commit:boolean}|null=null;
let altOverride = false;
let lastKnownLockState: boolean | null = null;

let gameActive=false;
let nativePrivacy:PrivacyPresentation={...initialPrivacyPresentation};
let gameName:string|null=null;
let gameNeedsAdmin=false;
let lastInputAt=0;
type InputTraceReport={id:number;running:boolean;secondsRemaining:number;raw:number;hook:number;received:number;dispatched:number;privacyPulses:number;gateDrops:number;rendererReceived:number;rendererDelivered:number;samples:number;unknownPrivacySamples:number;guardedSamples:number;gameSamples:number;foregroundGameSamples:number;genshinSamples:number;pausedSamples:number;workerSamples:number;elevated:boolean};
const privacyReasonLabel:Record<string,string>={disabled:'防窺已停用',password:'密碼欄',unavailable:'焦點暫時未知（暫停輸入）',clear:'焦點檢查正常',locked:'鎖屏',pending:'等待檢查',protected:'防窺保護中'};
function syncGameStatus(){const el=document.getElementById('game-detection-status');if(el)el.textContent=gameActive?'已辨識：'+(gameName??'遊戲'):'目前未辨識遊戲';const hint=document.getElementById('game-admin-hint');if(hint)hint.hidden=!gameNeedsAdmin;}

let settings: AppSettings = {
  x: null,
  y: null,
  scale: 1,
  alwaysOnTop: true,
  clickThroughLocked: false,
  showKeyBubbles: true,
  bubbleInputMode: 'auto',
  soundEnabled: true,
  autostart: false,
  catBreed: 'black',
  mcpEnabled: true, aiActivityEnabled:false,environmentSignals:false,keyboardComet:false,calendarEnabled:false,calendarBirthday:'',calendarAnniversary:'',calendarLateHour:23,calendarSulk:false,calendarWinter:false,powerReactions:false,
  mcpPort: 27420,
  keyboardLayout: 'laptop',
  keyboardOrientation: 'cat',
  keyboardColors: normalizeKeyboardColors(),
  privacyPasswordGuard: true,
  renderMode: '2d', performanceMode: 'auto', sleepDelaySeconds: 28,
  ...DEFAULT_APPEARANCE_COLORS,collarColor: 'none', kinkTail:false, headphones: false, musicMode:'off', tailKeyMode: 'off', tailKeyIds: [...DEFAULT_TAIL_KEY_IDS], obsEnabled:false, headphoneAuto:false, displayPin:null,
};

let catList: CatSkinConfig[] = [...DEFAULT_BUILTIN_CATS];

const isSettingsWindow = getCurrentWindow().label === 'settings';
document.body.classList.toggle('settings-window',isSettingsWindow);
const quickMenu = document.getElementById('quick-menu') as HTMLDivElement;
const canvas = document.getElementById('pet-canvas') as HTMLCanvasElement;
const menuEl = document.getElementById('context-menu') as HTMLDivElement;
const breedPillsEl = document.getElementById('breed-pills') as HTMLDivElement;
const scaleSliderEl = document.getElementById('scale-slider') as HTMLInputElement;
const scaleValueEl = document.getElementById('scale-value') as HTMLButtonElement;
const updateToastEl = document.getElementById('update-toast') as HTMLDivElement;
const updateToastTextEl = document.getElementById('update-toast-text') as HTMLSpanElement;
const btnToastInstallEl = document.getElementById('btn-toast-install') as HTMLButtonElement;
const btnToastOpenEl = document.getElementById('btn-toast-open') as HTMLButtonElement;
const btnToastCloseEl = document.getElementById('btn-toast-close') as HTMLButtonElement;
// 設定視窗不需要另建立桌寵渲染器；先顯示介面再初始化預覽。
if(isSettingsWindow){menuEl.classList.remove('hidden');(document.getElementById('settings-brand') as HTMLImageElement).src=brandLogo;}
const engine = isSettingsWindow ? null : new RendererHost(canvas);
let renderVisible=true;
const aiStateOverlay=document.getElementById('ai-state-overlay') as HTMLDivElement|null;
let aiOverlayTimer:number|null=null;
const aiStateLabels:Record<AiState,string>={working:'工作中',command:'執行工具',waiting:'等待確認',done:'任務完成',error:'執行失敗',interrupted:'任務中斷'};
function hideAiOverlay(){
 if(aiOverlayTimer!==null){window.clearTimeout(aiOverlayTimer);aiOverlayTimer=null;}
 if(aiStateOverlay)aiStateOverlay.hidden=true;
}
function showAiOverlay(raw:unknown){
 if(!aiStateOverlay)return;
 const event=normalizeAiEvent(raw);if(!event)return;
 if(aiOverlayTimer!==null)window.clearTimeout(aiOverlayTimer);
 aiStateOverlay.textContent=(event.sessionId==='cx_test'?'聯動測試':'Codex')+' · '+aiStateLabels[event.state];
 aiStateOverlay.dataset.state=event.state;
 aiStateOverlay.hidden=false;
 const ttl=(event.state==='working'||event.state==='command'||event.state==='waiting')?120000:8000;
 aiOverlayTimer=window.setTimeout(hideAiOverlay,ttl);
}
const calendarStorage='tappet-calendar-v1';
let powerTimer:number|null=null,powerGeneration=0;
function syncPowerPolling(){
  if(!engine)return;
  const active=Boolean(settings.powerReactions);engine.setPowerEnabled(active);
  if(powerTimer!==null){window.clearTimeout(powerTimer);powerTimer=null;}
  const generation=++powerGeneration;
  if(!active||!renderVisible||nativePrivacy.blocked||engine.privacyMode)return;
  const poll=async()=>{
    const result=await invoke<unknown>('get_pet_power').catch(()=>null);
    if(generation!==powerGeneration||!settings.powerReactions||!renderVisible||nativePrivacy.blocked||engine.privacyMode)return;
    engine.reportPower(result);powerTimer=window.setTimeout(poll,30000);
  };void poll();
}
function syncCalendar(){
 const cfg=normalizeCalendar({enabled:settings.calendarEnabled,birthday:settings.calendarBirthday,anniversary:settings.calendarAnniversary,lateHour:settings.calendarLateHour,sulk:settings.calendarSulk,winter:settings.calendarWinter});
 for(const [id,value] of Object.entries({'calendar-birthday':cfg.birthday,'calendar-anniversary':cfg.anniversary,'calendar-late-hour':String(cfg.lateHour)})){const el=document.getElementById(id) as HTMLInputElement|null;if(el&&document.activeElement!==el)el.value=value;}
 for(const [id,value] of Object.entries({'calendar-enabled':cfg.enabled,'calendar-sulk':cfg.sulk,'calendar-winter':cfg.winter,'power-reactions':Boolean(settings.powerReactions)})){const el=document.getElementById(id) as HTMLInputElement|null;if(el)el.checked=value;}
 if(!engine)return;
 let history:unknown;try{if(cfg.enabled)history=JSON.parse(localStorage.getItem(calendarStorage)||'null');else localStorage.removeItem(calendarStorage);}catch{}
 engine.configureCalendar(cfg,history,(h:CalendarHistory)=>{if(settings.calendarEnabled)try{localStorage.setItem(calendarStorage,JSON.stringify(h));}catch{}},id=>{void emit('tappet-calendar-action',id).catch(()=>{});});
}
function applyRenderVisibility(visible:boolean):void{
  if(!engine||renderVisible===visible)return;
  renderVisible=visible;engine.resetTransient();
  if(visible&&settingsLoaded){engine.resize();engine.start();}else{engine.stop();hideAiOverlay();}
  syncPowerPolling();
}
let keyboardColorControls:ReturnType<typeof mountKeyboardColorControls>|null=null;
let settingsLoaded=false;
function showSettingsStartupError(error:unknown):void{
  console.error('TapPet settings:',error);
  if(isSettingsWindow){
    const status=document.getElementById('settings-startup-status');
    document.body.classList.remove('settings-loading');
    if(status){status.hidden=false;status.dataset.state='error';status.textContent='設定載入失敗：'+String(error).slice(0,240);}
  }
  void invoke('report_ui_error',{message:String(error)}).catch(()=>{});
}
function hideSettingsStartupStatus():void{
  document.body.classList.remove('settings-loading');
  const status=document.getElementById('settings-startup-status');if(status)status.hidden=true;
}
function selectSettingsTab(tab:string):void{
  for(const b of document.querySelectorAll<HTMLButtonElement>('[data-settings-tab]')){
    const active=b.dataset.settingsTab===tab;b.classList.toggle('active',active);b.setAttribute('aria-pressed',String(active));
  }
  for(const p of document.querySelectorAll<HTMLElement>('.settings-pane'))p.hidden=p.id!=='settings-'+tab;
}

let breedCatalogKey='';
let appearanceColorControls:ReturnType<typeof mountAppearanceColorControls>|null=null;
function renderBreedPills(): void {
  if (!isSettingsWindow || !breedPillsEl) return;
  const mode=settings.renderMode==='3d'?'3d':'2d',catalogKey=JSON.stringify(catList);
  // 只有清冊改變才重建卡片；模式與選取改變只更新原本的縮圖及狀態。
  if(breedCatalogKey!==catalogKey){
    breedCatalogKey=catalogKey;breedPillsEl.replaceChildren();
    for(const cat of catList){
      const btn=document.createElement('button');btn.className='breed-pill';btn.dataset.breed=cat.id;btn.type='button';
      const name=document.createElement('span');name.textContent=cat.name;btn.append(catAvatar(withEyeColors(cat,settings),mode),name);
      // 卡片已有可見品種名稱，不再顯示重複提示。
      breedPillsEl.appendChild(btn);
    }
  }
  for(const btn of breedPillsEl.querySelectorAll<HTMLButtonElement>('.breed-pill')){
    const cat=catList.find(item=>item.id===btn.dataset.breed);if(!cat)continue;
    const img=btn.querySelector<HTMLImageElement>('.cat-choice-avatar');if(img)updateCatAvatar(img,withEyeColors(cat,settings),mode);
    btn.classList.toggle('active',cat.id===settings.catBreed);btn.setAttribute('aria-pressed',String(cat.id===settings.catBreed));
  }
}

function updateScaleSliderVisual(scaleVal: number): void {
  const pctNum = Math.round(Math.max(20, Math.min(150, scaleVal * 100)));
  if (scaleSliderEl) {
    scaleSliderEl.value = String(pctNum);
    const fillPct = ((pctNum - 20) / (150 - 20)) * 100;
    scaleSliderEl.style.setProperty('--pct', `${fillPct.toFixed(1)}%`);
  }
  if (scaleValueEl) {
    scaleValueEl.textContent = `${pctNum}%`;
  }
}

function syncMenuUI(): void {
  const setCheck = (id: string, on: boolean) => {
    const el = document.getElementById(id);
    if (el) el.textContent = on ? '✓' : '';
  };
  setCheck('chk-privacy', settings.privacyPasswordGuard !== false);
  setCheck('chk-bubbles', settings.showKeyBubbles);
  setCheck('chk-lock', settings.clickThroughLocked);
  setCheck('chk-sound', settings.soundEnabled);
  setCheck('chk-top', settings.alwaysOnTop);
  setCheck('chk-autostart', settings.autostart);
  setCheck('chk-mcp', settings.mcpEnabled);
  setCheck('chk-ai-activity',Boolean(settings.aiActivityEnabled));
  setCheck('chk-environment-signals',Boolean(settings.environmentSignals));
  setCheck('chk-obs',settings.obsEnabled);
  void invoke<{id:string;label:string}[]>('list_displays').then(displays=>{
    const el=document.getElementById('display-pin') as HTMLSelectElement|null;if(!el)return;
    const options=[new Option('自由擺放',''),...displays.map(d=>new Option(d.label,d.id))];
    if(settings.displayPin&&!displays.some(d=>d.id===settings.displayPin))options.push(new Option('原螢幕未連接（暫用主螢幕）',settings.displayPin));
    el.replaceChildren(...options);el.value=settings.displayPin||'';syncStyledSelect(el);
  }).catch(()=>{});

  if (!sliderDragging) {
    updateScaleSliderVisual(settings.scale);
  }

  const bubbleMode: BubbleInputMode = settings.bubbleInputMode === 'zhuyin' ? 'zhuyin'
    : settings.bubbleInputMode === 'english' ? 'english' : 'auto';
  document.querySelectorAll<HTMLButtonElement>('[data-bubble-mode]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.bubbleMode === bubbleMode);
    btn.setAttribute('aria-pressed', String(btn.dataset.bubbleMode === bubbleMode));
  });
  if(engine)engine.bubbleInputMode = bubbleMode;
  const imeStatus = document.getElementById('ime-auto-status');
  if (imeStatus) imeStatus.hidden = bubbleMode !== 'auto';
  const kbLayout: KeyboardLayoutId = settings.keyboardLayout === '108' ? '108' : 'laptop';
  const kbOrient: KeyboardOrientation = settings.keyboardOrientation === 'viewer' ? 'viewer' : 'cat';
  document.querySelectorAll<HTMLButtonElement>('[data-kblayout]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.kblayout === kbLayout);
  });
  document.querySelectorAll<HTMLButtonElement>('[data-kborient]').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.kborient === kbOrient);
  });

  const activeCat = catList.find((c) => c.id === settings.catBreed) ?? catList[0];
  renderBreedPills();

  const buildLabel=document.getElementById('menu-build-version');
  if(buildLabel)buildLabel.textContent=buildCommit?`v${appVersion} · ${buildCommit}`:`v${appVersion} · 本機建置`;
  const headerEl = document.getElementById('menu-header');
  if (headerEl && activeCat) {
    headerEl.textContent = 'TapPet';
  }

  if(engine)engine.showKeyBubbles = settings.showKeyBubbles;
  if(activeCat)engine?.setCatAppearance(activeCat.id,withEyeColors(activeCat,settings));else engine?.setCatAppearance('black');
  const appearanceColors=normalizeAppearanceColors(settings);appearanceColorControls?.sync(appearanceColors,activeCat,!!resolveCollarColor(settings.collarColor));
  engine?.setBell(appearanceColors.bellColor,appearanceColors.bellVisible);
  engine?.setKeyboardConfig(kbLayout, kbOrient);
  const keyboardColors=normalizeKeyboardColors(settings.keyboardColors);engine?.setKeyboardColors(keyboardColors);keyboardColorControls?.sync(keyboardColors);
  if (!sliderDragging || !isSettingsWindow) {
    engine?.setRenderScale(mainPreviewScale??settings.scale);
  }
  catAudio.setEnabled(settings.soundEnabled);
  engine?.setPerformanceMode(settings.performanceMode || 'auto');
  engine?.setGameActive(gameActive);
  engine?.setAiEnabled(Boolean(settings.aiActivityEnabled&&settings.mcpEnabled));
  engine?.setEnvironmentEnabled(Boolean(settings.environmentSignals&&settings.mcpEnabled));
  engine?.setKeyboardComet(Boolean(settings.keyboardComet));
  const cometToggle=document.getElementById('keyboard-comet') as HTMLInputElement|null;if(cometToggle)cometToggle.checked=Boolean(settings.keyboardComet);
  syncCalendar();syncPowerPolling();
  engine?.setSleepDelay(settings.sleepDelaySeconds ?? 28);
  engine?.setCollar(settings.collarColor || 'none');engine?.setKinkTail(Boolean(settings.kinkTail));
  const kinkToggle=document.getElementById('kink-tail') as HTMLInputElement|null;if(kinkToggle)kinkToggle.checked=Boolean(settings.kinkTail);
  engine?.setHeadphones(settings.headphoneAuto ? gameActive : Boolean(settings.headphones));
  engine?.setMusicMode(settings.musicMode??'off');
  engine?.setTailKeyConfig(settings.tailKeyMode || 'off',settings.tailKeyIds || [...DEFAULT_TAIL_KEY_IDS]);
  const desired = settings.renderMode === '3d' ? '3d' : '2d';
  const status = document.getElementById('render-mode-status');
  const syncRender = (actual: RenderMode) => {
    for (const el of document.querySelectorAll<HTMLButtonElement>('[data-render-mode]')) {
      el.classList.toggle('active',el.dataset.renderMode===actual);
      el.setAttribute('aria-pressed',String(el.dataset.renderMode===actual));
    }
    const hint=document.getElementById('orbit-settings-hint');if(hint)hint.hidden=actual!=='3d';
    const reset=document.getElementById('reset-orbit');if(reset)reset.hidden=actual!=='3d';
    if(status) status.textContent=actual===desired ? '' : '3D 未啟用，維持 2.5D';
  };
  if(isSettingsWindow)syncRender(desired);else void engine?.setRenderMode(desired).then(syncRender);
  for(const id of ['performance-mode','sleep-delay','collar-color','tail-key-mode','tail-key-ids','headphones','music-mode']) {
    const el=document.getElementById(id) as HTMLInputElement|HTMLSelectElement|null;
    if(!el)continue;
    const v={ 'performance-mode':settings.performanceMode||'auto','sleep-delay':String(settings.sleepDelaySeconds??28),'collar-color':isCustomCollarColor(settings.collarColor)?'custom':normalizeCollarColor(settings.collarColor),'tail-key-mode':settings.tailKeyMode||'off','tail-key-ids':(settings.tailKeyIds||[...DEFAULT_TAIL_KEY_IDS]).join(', '),'headphones':settings.headphoneAuto?'auto':String(Boolean(settings.headphones)), 'music-mode':settings.musicMode??'off' }[id];
    if(v!==undefined&&document.activeElement!==el) el.value=v;
    if(el instanceof HTMLSelectElement)syncStyledSelect(el);
  }
  const customCollar=document.getElementById('collar-custom-color') as HTMLInputElement|null;
  if(customCollar){
    const custom=isCustomCollarColor(settings.collarColor);
    customCollar.hidden=!custom;
    if(document.activeElement!==customCollar)customCollar.value=resolveCollarColor(settings.collarColor)??'#d9483b';
  }
}

function closeContextMenu():void{
  if(isSettingsWindow)return;
  if(!quickMenu.classList.contains('hidden')){
    quickMenu.classList.add('hidden');void invoke('set_menu_open',{open:false});
  }
}
function openContextMenu(clientX:number,clientY:number):void{
  if(isSettingsWindow)return;
  const reset=document.getElementById('reset-orbit');if(reset)reset.hidden=engine?.renderMode!=='3d';
  quickMenu.classList.remove('hidden');void invoke('set_menu_open',{open:true});
  const rect=quickMenu.getBoundingClientRect();
  quickMenu.style.left=Math.max(4,Math.min(clientX,window.innerWidth-rect.width-4))+'px';
  quickMenu.style.top=Math.max(4,Math.min(clientY,window.innerHeight-rect.height-4))+'px';
}

// 拖動期間只保留最新待處理的比例，IPC 串行執行，避免較舊預覽覆蓋最終值。
function queuePetScale(scale:number,commit:boolean):void{
  if(!isSettingsWindow||!settingsLoaded)return;
  const clamped=Math.max(.2,Math.min(1.5,scale));
  updateScaleSliderVisual(clamped);
  sliderDragging=true;
  queuedScale={scale:clamped,commit};
  if(scaleInFlight)return;
  scaleInFlight=true;
  void (async()=>{
    try{
      while(queuedScale){
        const request=queuedScale;queuedScale=null;
        const applied=await invoke<number>('preview_pet_scale',request);
        if(request.commit)settings.scale=applied;
      }
    }catch(error){
      queuedScale=null;scaleDirty=false;scalePointerDown=false;
      showSettingsStartupError(error);
    }finally{
      scaleInFlight=false;
      sliderDragging=scaleDirty||scalePointerDown;
      if(!sliderDragging)updateScaleSliderVisual(settings.scale);
    }
  })();
}

async function applySettingsPatch(patch: Partial<AppSettings>): Promise<void> {
  if(isSettingsWindow&&!settingsLoaded){showSettingsStartupError('尚未讀取既有設定，未寫入任何資料。');return;}
  settings = { ...settings, ...patch };
  syncMenuUI();
  settings = await invoke<AppSettings>('update_settings', { patch: settings });
  syncMenuUI();
}

async function copyMcpConfig(): Promise<void> {
  const hint = document.getElementById('mcp-copy-hint');
  try {
    const jsonText = await invoke<string>('get_mcp_config');
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(jsonText);
    } else {
      const ta = document.createElement('textarea');
      ta.value = jsonText;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    if (hint) {
      hint.textContent = '✓ 已複製';
      hint.classList.add('copied');
      setTimeout(() => {
        hint.textContent = 'AI 捏貓';
        hint.classList.remove('copied');
      }, 1800);
    }
  } catch (err) {
    console.error('Failed to copy MCP config:', err);
  }
}

type CodexHookStatus={installed:boolean;needsRepair:boolean;path:string;message:string};
type HookStamp={at:number;event:string;result:string};
type HookDiagnostic={mcpReady:boolean;enabled:boolean;lastAttempt:HookStamp|null;runtime:{received:number;rendererReceived:number;lastReceived:HookStamp|null;lastRenderer:HookStamp|null;lastTestRenderer:HookStamp|null}};
function initCodexHookControls():void{
  if(!isSettingsWindow)return;
  const install=document.getElementById('codex-hooks-install') as HTMLButtonElement|null;
  const remove=document.getElementById('codex-hooks-remove') as HTMLButtonElement|null;
  const repair=document.getElementById('codex-hooks-repair') as HTMLButtonElement|null;
  const test=document.getElementById('codex-hooks-test') as HTMLButtonElement|null;
  const status=document.getElementById('codex-hooks-status'),diagnostics=document.getElementById('codex-hook-diagnostics');
  const panel=document.getElementById('settings-integrations');
  if(!install||!remove||!repair||!test||!status||!diagnostics||!panel)return;
  let busy=false,refreshing=false;
  const show=(s:CodexHookStatus)=>{install.hidden=s.installed;remove.hidden=!s.installed;repair.hidden=!s.installed;repair.textContent=s.needsRepair?'更新舊版聯動':'重新安裝聯動';status.textContent=s.message+' · '+s.path;};
  const results:Record<string,string>={dispatched:'已送達本機服務',accepted:'桌寵已接收',connect_failed:'無法連線',write_failed:'傳送失敗',read_failed:'未收到回覆',http_rejected:'HTTP 拒絕',event_rejected:'事件遭拒（檢查暫停 / 防窺 / 功能開關）',invalid_response:'回覆格式錯誤',invalid_json:'回覆 JSON 錯誤',no_dispatch_ack:'未確認派送',disabled:'功能未啟用',invalid_input:'Hook 輸入格式錯誤'};
  const describe=(s:HookStamp|null)=>s?s.event+' · '+new Date(s.at).toLocaleString('zh-TW')+' · '+(results[s.result]||s.result):'尚無紀錄';
  const refresh=async()=>{
    if(refreshing||panel.hidden||document.hidden)return;
    refreshing=true;
    try{
      const d=await invoke<HookDiagnostic>('get_codex_hook_diagnostics');
      const values:Record<string,string>={'codex-mcp-ready':d.mcpReady?'運作中':'未連線','codex-event-enabled':d.enabled?'已啟用':'未啟用','codex-last-attempt':describe(d.lastAttempt),'codex-last-dispatch':d.runtime.received+' 次 · '+describe(d.runtime.lastReceived),'codex-last-renderer':d.runtime.rendererReceived+' 次 · '+describe(d.runtime.lastRenderer),'codex-last-test':describe(d.runtime.lastTestRenderer)};
      for(const [id,value] of Object.entries(values)){const el=document.getElementById(id);if(el)el.textContent=value;}
    }catch(error){const el=document.getElementById('codex-mcp-ready');if(el)el.textContent='診斷無法讀取：'+String(error);}
    finally{refreshing=false;}
  };
  const lock=(v:boolean)=>{busy=v;for(const el of [install,remove,repair,test])el.disabled=v;};
  const change=async(command:'install_codex_hooks'|'uninstall_codex_hooks')=>{
    if(busy)return;lock(true);status.textContent='正在更新 Codex Hooks…';
    try{const value=await invoke<CodexHookStatus>(command);
      if(command==='install_codex_hooks')await applySettingsPatch({mcpEnabled:true,aiActivityEnabled:true});
      show(value);
    }catch(error){status.textContent='Codex Hooks 操作失敗：'+String(error);}
    finally{lock(false);void refresh();}
  };
  install.addEventListener('click',()=>void change('install_codex_hooks'));
  repair.addEventListener('click',()=>void change('install_codex_hooks'));
  remove.addEventListener('click',()=>void change('uninstall_codex_hooks'));
  test.addEventListener('click',async()=>{if(busy)return;lock(true);try{await invoke('test_codex_hook');status.textContent='測試已送達服務，請確認桌寵接收欄位及實際提示。';}catch(error){status.textContent='聯動測試失敗：'+(results[String(error)]||String(error));}finally{lock(false);void refresh();}});
  void invoke<CodexHookStatus>('get_codex_hook_status').then(show).catch(e=>{status.textContent='無法查詢 Codex Hooks：'+String(e);});
  let timer:number|undefined;
  const schedule=()=>{if(timer!==undefined)window.clearInterval(timer);timer=undefined;if(!panel.hidden&&!document.hidden){void refresh();timer=window.setInterval(()=>void refresh(),2000);}};
  new MutationObserver(schedule).observe(panel,{attributes:true,attributeFilter:['hidden']});
  document.addEventListener('visibilitychange',schedule);schedule();
}

async function createDesktopShortcut(): Promise<void> {
  const hint = document.getElementById('shortcut-hint');
  try {
    await invoke<string>('create_desktop_shortcut');
    if (hint) {
      hint.textContent = '✓ 已建立';
      hint.classList.add('copied');
      setTimeout(() => {
        hint.textContent = 'TapPet';
        hint.classList.remove('copied');
      }, 1800);
    }
  } catch (err) {
    console.error('Failed to create desktop shortcut:', err);
  }
}

function setUpdateHint(text: string, mode: 'default' | 'ready' | 'error' = 'default'): void {
  const hint = document.getElementById('update-hint');
  if (!hint) return;
  hint.textContent = text;
  hint.classList.remove('update-ready', 'update-error');
  if (mode === 'ready') hint.classList.add('update-ready');
  else if (mode === 'error') hint.classList.add('update-error');
}

function hideUpdateToast(): void {
  if (toastAutoHideTimer !== null) {
    window.clearTimeout(toastAutoHideTimer);
    toastAutoHideTimer = null;
  }
  if (!updateToastEl.classList.contains('hidden')) {
    updateToastEl.classList.add('hidden');
    if(!isSettingsWindow)void invoke('set_update_banner_open', { open: false });
  }
}

function showUpdateToast(
  text: string,
  options: { showInstall?: boolean; showOpen?: boolean; autoHideMs?: number; busy?: boolean } = {},
): void {
  if (toastAutoHideTimer !== null) {
    window.clearTimeout(toastAutoHideTimer);
    toastAutoHideTimer = null;
  }
  updateToastTextEl.textContent = text;
  btnToastInstallEl.classList.toggle('hidden', !options.showInstall);
  btnToastInstallEl.disabled = Boolean(options.busy);
  btnToastOpenEl.classList.toggle('hidden', !options.showOpen);
  updateToastEl.classList.remove('hidden');
  if(!isSettingsWindow)void invoke('set_update_banner_open', { open: true });

  if (options.autoHideMs && options.autoHideMs > 0) {
    toastAutoHideTimer = window.setTimeout(() => {
      hideUpdateToast();
    }, options.autoHideMs);
  }
}

function handleUpdateProgressEvent(ev: UpdateProgressEvent, fromManual = false): void {
  if (ev.info) {
    latestUpdateInfo = ev.info;
    appVersion = ev.info.currentVersion || appVersion;
  }

  switch (ev.stage) {
    case 'checking':
      updateBusy = true;
      setUpdateHint('檢測中...');
      showUpdateToast('🔍 正在檢查新版本...', { busy: true });
      break;
    case 'available':
      updateBusy = false;
      if (latestUpdateInfo?.hasUpdate) {
        const ver = latestUpdateInfo.latestVersion;
        setUpdateHint(`⬆ v${ver}`, 'ready');
        if (fromManual || dismissedVersion !== ver) {
          showUpdateToast(`✨ 發現新版本 v${ver}`, {
            showInstall: Boolean(latestUpdateInfo.downloadUrl),
            showOpen: !latestUpdateInfo.downloadUrl,
          });
        }
      }
      break;
    case 'up_to_date':
      updateBusy = false;
      setUpdateHint(`✓ v${appVersion}`);
      showUpdateToast(`✓ 已是最新版本 v${appVersion}`, { autoHideMs: 2600 });
      break;
    case 'downloading':
    case 'verifying':
    case 'installing':
      updateBusy = true;
      setUpdateHint('更新中...', 'ready');
      showUpdateToast(`⏳ ${ev.message}`, { busy: true });
      break;
    case 'error':
      updateBusy = false;
      setUpdateHint('檢查失敗', 'error');
      showUpdateToast(`⚠ ${ev.message}`, {
        showOpen: true,
        autoHideMs: 5200,
      });
      break;
  }
}

async function triggerInstallUpdate(): Promise<void> {
  if (updateBusy || !latestUpdateInfo || !latestUpdateInfo.hasUpdate) return;
  updateBusy = true;
  closeContextMenu();
  showUpdateToast(`⏳ 正在下載 v${latestUpdateInfo.latestVersion}...`, { busy: true });
  setUpdateHint('下載中...', 'ready');
  try {
    await invoke('install_update', { info: latestUpdateInfo });
  } catch (err) {
    updateBusy = false;
    const msg = typeof err === 'string' ? err : String(err);
    setUpdateHint('更新失敗', 'error');
    showUpdateToast(`⚠ ${msg}`, { showOpen: true, autoHideMs: 6500 });
  }
}

async function triggerManualUpdateCheck(): Promise<void> {
  if (updateBusy) return;
  // 若已偵測到可用更新，點選選單項目就立即開始安裝
  if (latestUpdateInfo?.hasUpdate && latestUpdateInfo.downloadUrl) {
    await triggerInstallUpdate();
    return;
  }
  updateBusy = true;
  setUpdateHint('檢測中...');
  closeContextMenu();
  showUpdateToast('🔍 正在檢查新版本...', { busy: true });
  try {
    const info = await invoke<UpdateInfo>('check_for_update');
    handleUpdateProgressEvent(
      {
        stage: info.hasUpdate ? 'available' : 'up_to_date',
        message: info.hasUpdate
          ? `發現新版本 v${info.latestVersion}`
          : `已是最新版本 v${info.currentVersion}`,
        info,
      },
      true,
    );
  } catch (err) {
    const msg = typeof err === 'string' ? err : String(err);
    handleUpdateProgressEvent({ stage: 'error', message: msg, info: null }, true);
  }
}

async function bootstrap(): Promise<void> {
  if(isSettingsWindow){
  for(const btn of document.querySelectorAll<HTMLButtonElement>('[data-settings-tab]'))btn.addEventListener('click',()=>selectSettingsTab(btn.dataset.settingsTab||'appearance'));
    for(const el of menuEl.querySelectorAll<HTMLSelectElement>('select'))el.classList.add('control-select');
    initStyledSelects(menuEl);appearanceColorControls=mountAppearanceColorControls(document.getElementById('appearance-color-controls')!,patch=>{void applySettingsPatch(patch).catch(showSettingsStartupError);});installTooltips();mountInputStatistics();initCodexHookControls();
    const w=getCurrentWindow();
    const buttons:[string,()=>Promise<void>][]=[
      ['settings-minimize',()=>w.minimize()],
      ['settings-maximize',()=>w.toggleMaximize()],
      ['settings-close',()=>w.hide()],
    ];
    for(const [id,action] of buttons)document.getElementById(id)?.addEventListener('click',()=>{void action().catch(showSettingsStartupError);});
    // 先讓原生視窗呈現 HTML，避免預覽建立阻擋首屏。
    await new Promise<void>(resolve=>requestAnimationFrame(()=>setTimeout(resolve,0)));
    try{
      keyboardColorControls=mountKeyboardColorControls(document.getElementById('keyboard-colors')!,colors=>{void applySettingsPatch({keyboardColors:colors}).catch(showSettingsStartupError);});
    }catch(error){showSettingsStartupError(error);}
  }else{
    // 等待已保存的渲染模式，避免 3D 啟動前先配置 2.5D 引擎。
    let visibilityEventSeen=false;
    await listen<boolean>('tappet-render-visible',ev=>{visibilityEventSeen=true;applyRenderVisibility(ev.payload);});
    const visible=await invoke<boolean>('get_render_visibility').catch(()=>true);
    if(!visibilityEventSeen)applyRenderVisibility(visible);
    await listen('tappet-system-resume',()=>{
      if(!engine)return;
      engine.stop();engine.resetTransient();syncPowerPolling();
      if(renderVisible&&settingsLoaded){engine.resize();engine.start();}
    });
  }
  type GameStatus={active:boolean;gameName?:string|null;needsAdmin?:boolean};
  const applyGame=(p:GameStatus)=>{gameActive=Boolean(p.active);gameName=p.gameName??null;gameNeedsAdmin=Boolean(p.needsAdmin);engine?.setGameActive(gameActive);engine?.setHeadphones(settings.headphoneAuto?gameActive:Boolean(settings.headphones));syncGameStatus();};
  let gameEventSeen=false;
  await listen<GameStatus>('tappet-game-active',ev=>{gameEventSeen=true;applyGame(ev.payload);});
  const gameSnapshot=await invoke<GameStatus>('get_game_status').catch(()=>({active:false}));
  if(!gameEventSeen)applyGame(gameSnapshot);
  if(isSettingsWindow){
    document.getElementById('game-compat-restart')?.addEventListener('click',()=>{void invoke('restart_as_admin').catch(showSettingsStartupError);});
    const inputMode=document.getElementById('windows-input-mode') as HTMLSelectElement|null;
    const traceButton=document.getElementById('begin-input-trace') as HTMLButtonElement|null;
    traceButton?.addEventListener('click',()=>{traceButton.disabled=true;void invoke('begin_input_trace').catch(err=>{traceButton.disabled=false;showSettingsStartupError(err);});});
    inputMode?.addEventListener('change',()=>{void invoke('set_windows_input_mode',{mode:inputMode.value}).catch(showSettingsStartupError);});
    await listen<string>('tappet-admin-restart-failed',ev=>{const status=document.getElementById('game-admin-error');if(status)status.textContent=ev.payload;});
    const update=async()=>{if(document.hidden)return;const s=await invoke<{keyboardRaw:boolean;mouseRaw:boolean;elevated:boolean;paused:boolean;platform:string;backend:string;keyboardAvailable:boolean;mouseAvailable:boolean;keyboardGuarded:boolean;recentNativeKey:boolean;recentPublicKey:boolean;nativeKeyEvents:number;publicKeyEvents:number;workerActive:boolean;hookOnly:boolean;keyboardHook:boolean;privacyReason:string;trace?:InputTraceReport|null}>('get_input_diagnostics').catch(()=>null);
      const el=document.getElementById('input-detection-status');
      if(el&&s){
        el.textContent=s.paused?'已暫停':s.keyboardGuarded?(nativePrivacy.blocked&&!nativePrivacy.closeEyes?'焦點確認中（暫停輸入）':'防窺保護中'):s.keyboardAvailable&&s.mouseAvailable?'鍵鼠已接入':s.keyboardAvailable?'鍵盤已接入':s.mouseAvailable?'滑鼠已接入':'未接入';
        el.dataset.tooltip=s.backend+' · '+(s.recentPublicKey?'最近收到並派送鍵盤事件':s.recentNativeKey?'近期收到輸入，尚未派送':'尚無近期鍵盤輸入');
      }
      const windows=s?.platform==='windows';
      for(const id of ['windows-input-compat','windows-input-mode-row','windows-input-privilege']){const node=document.getElementById(id);if(node&&s)node.hidden=!windows;}
      const privilege=document.getElementById('input-privilege-status');if(privilege&&s)privilege.textContent=s.elevated?'系統管理員':'一般權限';
      const elevate=document.getElementById('game-compat-restart') as HTMLButtonElement|null;if(elevate&&s)elevate.disabled=s.elevated;
      if(inputMode&&s&&document.activeElement!==inputMode){const mode=s.hookOnly?'hook':'auto';if(inputMode.value!==mode){inputMode.value=mode;syncStyledSelect(inputMode);}}
      const detail=document.getElementById('input-activity-detail');if(detail&&s)detail.textContent=s.backend+' · 鍵盤 '+(s.keyboardRaw?'Raw Input':s.keyboardHook?'Hook':'未接入')+' / 滑鼠 '+(s.mouseRaw?'Raw Input':s.mouseAvailable?'已接入':'未接入')+' · 本次接收 '+s.nativeKeyEvents+' / 派送 '+s.publicKeyEvents;
      const trace=document.getElementById('input-trace-report'),traceGrid=document.getElementById('input-trace-grid');
      if(s&&trace&&traceGrid){
        const t=s.trace,reason=privacyReasonLabel[s.privacyReason]??'尚未確認';
        if(traceButton)traceButton.disabled=Boolean(t?.running);
        trace.textContent=t?(t.running?'診斷中，剩餘 '+t.secondsRemaining+' 秒':'診斷完成'):'防窺判斷：'+reason;
        traceGrid.hidden=!t;
        if(t){
          const rows=[['原神實際辨識取樣',t.genshinSamples+'/'+t.samples],['前景遊戲辨識取樣',t.foregroundGameSamples+'/'+t.samples],['Raw Input / Hook',t.raw+' / '+t.hook],['主程序接收 / 派送',t.received+' / '+t.dispatched],['前端接收 / 引擎接收',t.rendererReceived+' / '+t.rendererDelivered],['防窺 / 焦點未知',t.guardedSamples+' / '+t.unknownPrivacySamples],['匿名活動 / 世代攔截',t.privacyPulses+' / '+t.gateDrops],['暫停取樣',t.pausedSamples+'/'+t.samples],['獨立程序取樣',t.workerSamples+'/'+t.samples],['權限',t.elevated?'系統管理員':'一般權限']];
          const signature=JSON.stringify(rows);
          if(traceGrid.dataset.rows!==signature){traceGrid.dataset.rows=signature;traceGrid.replaceChildren(...rows.flatMap(([label,value])=>{const dt=document.createElement('dt'),dd=document.createElement('dd');dt.textContent=label;dd.textContent=value;return [dt,dd];}));}
        }else{traceGrid.replaceChildren();delete traceGrid.dataset.rows;}
      }
      if(s?.platform==='linux'){
        const guard=document.querySelector<HTMLElement>('[data-action="toggle-privacy"]');
        const title=guard?.querySelector('span');if(title)title.textContent='停用全域鍵盤（防窺保護）';
        if(guard)guard.title='Linux 尚無可靠密碼欄位辨識；開啟時不派送全域鍵盤事件。關閉後須自行暫停敏感輸入。';
      }
    };void update();window.setInterval(()=>void update(),1500);
  }

  // 在 macOS 隱藏僅供 Windows 使用的桌面捷徑按鈕
  if (!/Win/i.test(navigator.platform)) {
    const shortcutBtn = document.getElementById('btn-desktop-shortcut');
    if (shortcutBtn) shortcutBtn.style.display = 'none';
  }

  try {
    const [loadedSettings, loadedCats, loadedVer] = await Promise.all([
      invoke<AppSettings>('get_settings'),
      invoke<CatSkinConfig[]>('get_cats'),
      invoke<string>('get_app_version'),
    ]);
    settings = loadedSettings;
    settingsLoaded=true;
    lastKnownLockState = settings.clickThroughLocked;
    if (Array.isArray(loadedCats) && loadedCats.length > 0) {
      catList = loadedCats;
    }
    if (loadedVer) {
      appVersion = loadedVer;
      setUpdateHint('開發中');
    }
    syncMenuUI();
  } catch (err) {
    if(isSettingsWindow)showSettingsStartupError(err);else console.error('Failed to load settings or cats:', err);
  }

  if(!isSettingsWindow&&renderVisible)engine?.start();

  await listen<UpdateProgressEvent>('tappet-update-status', (ev) => {
    handleUpdateProgressEvent(ev.payload, false);
  });

  btnToastInstallEl.addEventListener('click', (e) => {
    e.stopPropagation();
    void triggerInstallUpdate();
  });

  btnToastOpenEl.addEventListener('click', (e) => {
    e.stopPropagation();
    const url = latestUpdateInfo?.releaseUrl || 'https://github.com/ling051014/KuroCat-TW/releases/latest';
    void invoke('open_release_page', { url });
  });

  btnToastCloseEl.addEventListener('click', (e) => {
    e.stopPropagation();
    if (latestUpdateInfo?.hasUpdate) {
      dismissedVersion = latestUpdateInfo.latestVersion;
    }
    hideUpdateToast();
  });

  if(isSettingsWindow&&scaleSliderEl){
    const readScale=()=>Math.max(.2,Math.min(1.5,Number(scaleSliderEl.value)/100));
    const commitSliderScale=()=>{
      if(!scaleDirty)return;
      scaleDirty=false;
      queuePetScale(readScale(),true);
    };
    scaleSliderEl.addEventListener('pointerdown',()=>{
      scalePointerDown=true;sliderDragging=true;
    });
    scaleSliderEl.addEventListener('input',()=>{
      scaleDirty=true;queuePetScale(readScale(),false);
    });
    scaleSliderEl.addEventListener('change',commitSliderScale);
    const endGesture=()=>{
      scalePointerDown=false;
      commitSliderScale();
      if(!scaleInFlight)sliderDragging=false;
    };
    scaleSliderEl.addEventListener('pointerup',endGesture);
    scaleSliderEl.addEventListener('pointercancel',endGesture);
    scaleSliderEl.addEventListener('blur',endGesture);
    window.addEventListener('blur',endGesture);
  }

  if(isSettingsWindow&&scaleValueEl){
    scaleValueEl.addEventListener('click',e=>{
      e.stopPropagation();
      scaleDirty=false;scalePointerDown=false;
      queuePetScale(1,true);
    });
  }

  // 實際桌寵視窗即時套用，不在設定視窗建立另一隻貓，也不等待 change。
  if(!isSettingsWindow)await listen<{scale:number;committed:boolean}>('tappet-scale-preview',ev=>{
    const {scale,committed}=ev.payload;
    mainPreviewScale=committed?null:scale;
    if(committed)settings.scale=scale;
    engine?.setRenderScale(scale);
  });

  if(!isSettingsWindow)await listen<string>('tappet-pet-action',ev=>{
    const id=ev.payload;if(renderVisible&&isManualPetAction(id))engine?.playIdleAction(id);
  });
  if(!isSettingsWindow)await listen<unknown>('tappet-environment',ev=>{if(!nativePrivacy.blocked&&settings.environmentSignals&&settings.mcpEnabled&&renderVisible)engine?.reportEnvironment(ev.payload);});
  if(!isSettingsWindow)await listen<unknown>('tappet-ai-activity',ev=>{
    if(!nativePrivacy.blocked&&settings.aiActivityEnabled&&settings.mcpEnabled&&renderVisible&&engine?.reportAi(ev.payload)){
      showAiOverlay(ev.payload);
      const event=normalizeAiEvent(ev.payload);
      if(event&&event.sessionId.startsWith('cx_'))void invoke('report_codex_renderer',{event}).catch(()=>{});
    }
  });
  if(!isSettingsWindow)await listen<unknown>('tappet-companion-session',ev=>{
    const command=normalizeCompanionCommand(ev.payload);if(command)engine?.setCompanion(command);
  });
  if(isSettingsWindow){
    for(const button of document.querySelectorAll<HTMLButtonElement>('[data-companion-mode]')){
      button.addEventListener('click',()=>{
        const status=document.getElementById('companion-status');
        if(!settingsLoaded){if(status)status.textContent='尚未讀取設定。';return;}
        const minutes=document.getElementById('companion-minutes') as HTMLInputElement|null;
        const command=normalizeCompanionCommand({mode:button.dataset.companionMode,minutes:Number(minutes?.value),startedAt:Date.now()});
        if(!command)return;
        if(command.mode!=='off'&&settings.musicMode&&settings.musicMode!=='off'){if(status)status.textContent='請先關閉模擬音樂再開始陪伴計時。';return;}
        if(minutes)minutes.value=String(command.minutes);
        void emit('tappet-companion-session',command).then(()=>{if(status)status.textContent=command.mode==='off'?'已送出結束計時指令。':command.mode==='focus'?'已送出 '+command.minutes+' 分鐘專注指令。':'已送出陪伴指令：每累計 '+command.minutes+' 分鐘活動提醒休息。';}).catch(()=>{if(status)status.textContent='無法送出陪伴計時指令。';});
      });
    }
    for(const {desktopButton:button,id} of MANUAL_PET_ACTIONS){
      document.getElementById(button)?.addEventListener('click',()=>{
        const status=document.getElementById('pet-action-status');
        if(!settingsLoaded){if(status)status.textContent='尚未讀取設定。';return;}
        if(settings.musicMode&&settings.musicMode!=='off'){if(status)status.textContent='請先關閉模擬音樂再玩耍。';return;}
        void emit('tappet-pet-action',id).then(()=>{if(status)status.textContent='已送出互動請求；空閒時執行，逾時取消。';}).catch(()=>{if(status)status.textContent='無法送出互動請求。';});
      });
    }
  }
  await listen<AppSettings>('tappet-settings', (ev) => {
    const prevLock = lastKnownLockState;
    settings = ev.payload;
    lastKnownLockState = settings.clickThroughLocked;
    syncMenuUI();
    if (prevLock !== null && prevLock !== settings.clickThroughLocked) {
      if (settings.clickThroughLocked) {
        showUpdateToast('🔒 已鎖定穿透（按住 Alt 點選或 ^ 系統匣解鎖）', { autoHideMs: 4200 });
      } else {
        showUpdateToast('🔓 已解除穿透，可直接拖動或右鍵', { autoHideMs: 2200 });
      }
    }
  });

  await listen<CatSkinConfig[]>('tappet-cats', (ev) => {
    if (Array.isArray(ev.payload) && ev.payload.length > 0) {
      catList = ev.payload;
      syncMenuUI();
    }
  });

  // 先訂閱再取得快照；未知焦點仍擋住鍵碼，但不必強制閉眼。
  let privacyEventSeen=false,privacyInitialized=false;
  const applyPrivacy=(value:unknown)=>{
    const next=normalizePrivacyPresentation(value);
    if(privacyInitialized&&samePrivacyPresentation(nativePrivacy,next))return;
    privacyInitialized=true;nativePrivacy=next;
    engine?.setPrivacyPresentation(next.blocked,next.closeEyes);
    if(next.blocked)hideAiOverlay();syncPowerPolling();
  };
  await listen<PrivacyPresentation>('tappet-privacy-presentation',ev=>{privacyEventSeen=true;applyPrivacy(ev.payload);});
  const privacySnapshot=await invoke<PrivacyPresentation>('get_privacy_presentation').catch(()=>initialPrivacyPresentation);
  if(!privacyEventSeen)applyPrivacy(privacySnapshot);
  let orbitPointer:number|null=null,orbitX=0,orbitY=0;
  let dragPress:{id:number;x:number;y:number}|null=null,nativeDrag=false,dragEpoch=0;
  const finishDrag=()=>{
    const active=nativeDrag;const pointer=dragPress?.id;dragPress=null;nativeDrag=false;++dragEpoch;
    if(pointer!==undefined&&canvas.hasPointerCapture(pointer))canvas.releasePointerCapture(pointer);
    if(!active)return;
    canvas.classList.remove('pet-dragging');engine?.setDragging(false);engine?.onMouseUp('left',false);
    void invoke('set_dragging',{dragging:false}).then(()=>invoke('save_window_pos')).catch(err=>console.warn('儲存桌寵位置失敗',err));
  };
  let inputTraceRun:{id:number;received:number;delivered:number;timer:number}|null=null;
  if(!isSettingsWindow)await listen<number>('tappet-input-trace',ev=>{
    if(inputTraceRun)window.clearInterval(inputTraceRun.timer);
    const run={id:ev.payload,received:0,delivered:0,timer:0};inputTraceRun=run;
    const started=performance.now();run.timer=window.setInterval(()=>{
      if(inputTraceRun!==run){window.clearInterval(run.timer);return;}
      void invoke('report_input_trace',{id:run.id,received:run.received,delivered:run.delivered}).catch(()=>{});
      if(performance.now()-started>=20500){window.clearInterval(run.timer);inputTraceRun=null;}
    },400);
  });
  await listen<InputEvent>('tappet-input', (ev) => {
    const p = ev.payload;
    if(p.kind==='keyDown'&&inputTraceRun)inputTraceRun.received++;
    if(!allowsPrivacyInput(nativePrivacy,p.kind))return;
    if(p.kind==='keyDown'||p.kind==='mouseDown')lastInputAt=performance.now();
    if(isSettingsWindow){
      const status=document.getElementById('ime-auto-status');
      if(status&&p.kind==='keyDown'&&!p.repeat&&settings.bubbleInputMode==='auto')status.textContent=p.imeZhuyin===true?'目前：注音':p.imeZhuyin===false?'目前：英文 / 非注音':'尚未辨識目前輸入法';
      if(status&&p.kind==='resetInputs')status.textContent='尚未偵測';
      return;
    }
    if(p.kind==='resetInputs')finishDrag();
    if(p.kind==='mouseUp'&&p.button==='left'&&nativeDrag){finishDrag();return;}
    if(nativeDrag&&p.kind!=='resetInputs')return;
    if(!renderVisible&&p.kind!=='resetInputs')return;
    // 環視的原生滑鼠移動 / 左鍵不再重複觸發桌寵操作。
    if(orbitPointer!==null&&(p.kind==='mouseMove'||((p.kind==='mouseDown'||p.kind==='mouseUp')&&p.button==='left')))return;
    switch (p.kind) {
      case 'keyDown':
        if (!p.repeat && settings.bubbleInputMode === 'auto' && !engine?.privacyMode) {
          const status = document.getElementById('ime-auto-status');
          const label = p.imeZhuyin === true ? '最近偵測：注音'
            : p.imeZhuyin === false ? '最近偵測：英文 / 非注音'
              : '最近偵測：未辨識（暫顯示英文）';
          if (status && status.textContent !== label) status.textContent = label;
        }
        if(inputTraceRun&&engine&&!engine.privacyMode)inputTraceRun.delivered++;
        engine?.onKeyDown(p.vk, p.repeat, p.imeZhuyin ?? null);
        break;
      case 'keyUp':
        engine?.onKeyUp(p.vk);
        break;
      case 'mouseMove':
        engine?.onGlobalMouseMove(p.nx, p.ny);
        break;
      case 'mouseDown':
        engine?.onMouseDown(p.button);
        break;
      case 'mouseUp':
        engine?.onMouseUp(p.button);
        break;
      case 'mouseWheel':
        engine?.onMouseWheel();
        break;
      case 'privacyTyping':
        engine?.onPrivacyTyping();
        break;
      case 'resetInputs':
        { const status = document.getElementById('ime-auto-status'); if (status) status.textContent = '尚未偵測'; }
        engine?.resetTransient();
        break;
    }
  });

  await listen<WindowCursorInfo>('tappet-cursor', (ev) => {
    if(isSettingsWindow||!renderVisible)return;
    const c = ev.payload;
    altOverride = Boolean(c.altOverride);
    const interactive = !settings.clickThroughLocked || altOverride;
    if(orbitPointer!==null||nativeDrag)return;
    if(nativePrivacy.blocked&&!nativePrivacy.closeEyes){canvas.classList.remove('pet-hover');return;}
    engine?.onWindowCursor(c.relX, c.relY, c.overCat,interactive);
    canvas.classList.toggle('pet-hover', c.overCat && interactive);
  });

  // Shift＋左鍵為 3D 環視，一般左鍵仍拖曳桌寵視窗。
  canvas.addEventListener('pointerdown',e=>{if(e.button!==0||!e.shiftKey||engine?.renderMode!=='3d'||(settings.clickThroughLocked&&!altOverride&&!e.altKey))return;if(orbitPointer!==null)return;orbitPointer=e.pointerId;orbitX=e.clientX;orbitY=e.clientY;canvas.setPointerCapture(e.pointerId);engine?.onMouseUp('left',false);engine?.cancelPetTap();e.preventDefault();});
  canvas.addEventListener('pointermove',e=>{if(orbitPointer!==e.pointerId)return;engine?.addOrbitDelta(e.clientX-orbitX,e.clientY-orbitY,canvas.clientHeight);orbitX=e.clientX;orbitY=e.clientY;});
  const stopOrbit=(e:PointerEvent)=>{if(orbitPointer===e.pointerId){orbitPointer=null;engine?.onMouseUp('left',false);}};
  canvas.addEventListener('pointerup',stopOrbit);canvas.addEventListener('pointercancel',stopOrbit);canvas.addEventListener('lostpointercapture',stopOrbit);
  document.getElementById('reset-orbit')?.addEventListener('click',()=>{if(engine?.renderMode==='3d')engine.resetOrbit();closeContextMenu();});
  // 不在按下瞬間拎起；超過移動門檻才接管原生拖曳。
  canvas.addEventListener('pointerdown',e=>{
    if(!engine||e.button!==0||nativeDrag||dragPress||orbitPointer!==null||(e.shiftKey&&engine.renderMode==='3d'))return;
    closeContextMenu();if(settings.clickThroughLocked&&!altOverride&&!e.altKey)return;
    dragPress={id:e.pointerId,x:e.screenX,y:e.screenY};
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove',e=>{
    if(!dragPress||dragPress.id!==e.pointerId)return;
    if((e.buttons&1)===0){finishDrag();return;}
    if(nativeDrag||!startsScruffDrag(e.screenX-dragPress.x,e.screenY-dragPress.y))return;
    nativeDrag=true;const epoch=++dragEpoch;
    engine?.cancelPetTap();engine?.onMouseUp('left',false);engine?.setDragging(true);
    canvas.classList.add('pet-dragging');
    if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);
    // startDragging 可能在 OS 接手時即返回，不能用 finally 提早放下貓咪。
    // 真實 mouseUp / pointerup 或原生 resetInputs 才結束並保存位置。
    void invoke('set_dragging',{dragging:true}).then(()=>{
      if(nativeDrag&&epoch===dragEpoch)return getCurrentWindow().startDragging();
    }).catch(error=>{if(epoch===dragEpoch){console.warn('原生拖曳失敗',error);finishDrag();}});
  });
  window.addEventListener('pointerup',e=>{if(dragPress?.id===e.pointerId)finishDrag();});
  canvas.addEventListener('pointercancel',e=>{if(!nativeDrag&&dragPress?.id===e.pointerId)finishDrag();});
  canvas.addEventListener('lostpointercapture',e=>{if(!nativeDrag&&dragPress?.id===e.pointerId)finishDrag();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)finishDrag();});

  // 按下滑鼠右鍵，開啟深色玻璃質感設定選單
  canvas.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    if (settings.clickThroughLocked && !altOverride && !e.altKey) return;
    openContextMenu(e.clientX, e.clientY);
  });

  document.getElementById('open-settings')?.addEventListener('click',()=>{
    closeContextMenu();void invoke('open_settings_window').catch(err=>showUpdateToast(String(err),{autoHideMs:4000}));
  });
  document.getElementById('quick-quit')?.addEventListener('click',()=>{closeContextMenu();void invoke('quit_app');});

  window.addEventListener('blur',()=>{if(!isSettingsWindow)closeContextMenu();});
  window.addEventListener('keydown',e=>{
    if(e.key==='Escape'){if(isSettingsWindow)void getCurrentWindow().hide();else closeContextMenu();}
  });

  menuEl.addEventListener('change', e=>{
    const el=e.target as HTMLInputElement|HTMLSelectElement;
    switch(el.id){
      case 'keyboard-comet':void applySettingsPatch({keyboardComet:(el as HTMLInputElement).checked});break;
      case 'calendar-enabled':void applySettingsPatch({calendarEnabled:(el as HTMLInputElement).checked});break;
      case 'calendar-birthday':void applySettingsPatch({calendarBirthday:normalizeMonthDay(el.value.trim())});break;
      case 'calendar-anniversary':void applySettingsPatch({calendarAnniversary:normalizeMonthDay(el.value.trim())});break;
      case 'calendar-late-hour':void applySettingsPatch({calendarLateHour:Math.min(23,Math.max(0,Math.round(Number(el.value)||0)))});break;
      case 'calendar-sulk':void applySettingsPatch({calendarSulk:(el as HTMLInputElement).checked});break;
      case 'calendar-winter':void applySettingsPatch({calendarWinter:(el as HTMLInputElement).checked});break;
      case 'power-reactions':void applySettingsPatch({powerReactions:(el as HTMLInputElement).checked});break;
      case 'performance-mode': void applySettingsPatch({performanceMode:el.value==='smooth'?'smooth':'auto'});break;
      case 'sleep-delay': void applySettingsPatch({sleepDelaySeconds:Number(el.value)});break;
      case 'kink-tail':void applySettingsPatch({kinkTail:(el as HTMLInputElement).checked});break;
      case 'collar-color': {
        const picker=document.getElementById('collar-custom-color') as HTMLInputElement|null;
        const value=el.value==='custom'?(picker?.value??'#d9483b'):el.value;
        if(picker)picker.hidden=el.value!=='custom';
        void applySettingsPatch({collarColor:normalizeCollarColor(value)});break;
      }
      case 'collar-custom-color': void applySettingsPatch({collarColor:normalizeCollarColor(el.value)});break;
      case 'headphones': void applySettingsPatch({headphones:el.value==='true',headphoneAuto:el.value==='auto'});break;
      case 'music-mode': void applySettingsPatch({musicMode:el.value==='nod'||el.value==='sway'||el.value==='dance'?el.value:'off'});break;
      case 'display-pin': void applySettingsPatch({displayPin:el.value||null});break;
      case 'tail-key-mode': void applySettingsPatch({tailKeyMode:el.value as TailKeyMode});break;
      case 'tail-key-ids': void applySettingsPatch({tailKeyIds:el.value.split(',').map(s=>s.trim().toLowerCase()).filter(Boolean)});break;
    }
  });
  menuEl.addEventListener('click', (e) => {
    const target = (e.target as HTMLElement).closest<HTMLElement>(
      '[data-action], [data-scale], [data-breed], [data-kblayout], [data-kborient], [data-bubble-mode], [data-render-mode]',
    );
    if (!target) return;

    const rm=target.dataset.renderMode;
    if(rm==='2d'||rm==='3d'){void applySettingsPatch({renderMode:rm});return;}
    const bubbleModeAttr = target.dataset.bubbleMode;
    if (bubbleModeAttr === 'auto' || bubbleModeAttr === 'english' || bubbleModeAttr === 'zhuyin') {
      void applySettingsPatch({ bubbleInputMode: bubbleModeAttr });
      return;
    }

    const kbLayoutAttr = target.dataset.kblayout;
    if (kbLayoutAttr === 'laptop' || kbLayoutAttr === '108') {
      void applySettingsPatch({ keyboardLayout: kbLayoutAttr });
      closeContextMenu();
      return;
    }

    const kbOrientAttr = target.dataset.kborient;
    if (kbOrientAttr === 'cat' || kbOrientAttr === 'viewer') {
      void applySettingsPatch({ keyboardOrientation: kbOrientAttr });
      closeContextMenu();
      return;
    }

    const breedAttr = target.dataset.breed;
    if (breedAttr) {
      void applySettingsPatch({ catBreed: breedAttr });
      closeContextMenu();
      return;
    }

    const scaleAttr = target.dataset.scale;
    if (scaleAttr) {
      void applySettingsPatch({ scale: Number(scaleAttr) });
      closeContextMenu();
      return;
    }

    switch (target.dataset.action) {
      case 'toggle-privacy':
        void applySettingsPatch({ privacyPasswordGuard: !(settings.privacyPasswordGuard !== false) });
        break;
      case 'toggle-bubbles':
        void applySettingsPatch({ showKeyBubbles: !settings.showKeyBubbles });
        break;
      case 'toggle-lock':
        void applySettingsPatch({ clickThroughLocked: !settings.clickThroughLocked });
        closeContextMenu();
        break;
      case 'toggle-sound':
        void applySettingsPatch({ soundEnabled: !settings.soundEnabled });
        break;
      case 'toggle-top':
        void applySettingsPatch({ alwaysOnTop: !settings.alwaysOnTop });
        break;
      case 'toggle-autostart':
        void applySettingsPatch({ autostart: !settings.autostart });
        break;
      case 'toggle-obs':
        void applySettingsPatch({obsEnabled:!settings.obsEnabled});break;
      case 'copy-obs': {
        void (async()=>{const hint=document.getElementById('obs-hint');try{const url=await invoke<string>('get_obs_source_url');if(navigator.clipboard)await navigator.clipboard.writeText(url);else {const el=document.createElement('textarea');el.value=url;document.body.appendChild(el);el.select();document.execCommand('copy');el.remove();}if(hint)hint.textContent='✓ 已複製';}catch(e){if(hint)hint.textContent=String(e);}})();break;
      }
      case 'toggle-environment-signals':
        void applySettingsPatch({environmentSignals:!settings.environmentSignals});break;
      case 'toggle-ai-activity':
        void applySettingsPatch({aiActivityEnabled:!settings.aiActivityEnabled});break;
      case 'toggle-mcp':
        void applySettingsPatch({ mcpEnabled: !settings.mcpEnabled });
        break;
      case 'copy-mcp':
        void copyMcpConfig();
        break;
      case 'desktop-shortcut':
        void createDesktopShortcut();
        break;
      case 'check-update':
        void triggerManualUpdateCheck();
        break;
      case 'reset-pos':
        void invoke('reset_position');
        closeContextMenu();
        break;
      case 'quit':
        void invoke('quit_app');
        break;
    }
  });
}

// Verify an actual rendered frame before reporting the packaged desktop ready.
// The settings window must also populate its real appearance controls.
async function reportStartupReady():Promise<void>{
  for(let attempt=0;attempt<100;attempt++){
    if(isSettingsWindow){
      const breeds=breedPillsEl.querySelectorAll('.breed-pill').length;
      const palettes=document.querySelectorAll('#keyboard-colors .keyboard-choice').length;
      const rect=menuEl.getBoundingClientRect();
      const images=[...menuEl.querySelectorAll<HTMLImageElement>('.cat-choice-avatar,.keyboard-choice-preview')];
      if(settingsLoaded&&!menuEl.classList.contains('hidden')&&rect.width>100&&rect.height>100&&breeds>=8&&palettes>=8&&images.length>=15&&images.every(img=>img.complete&&img.naturalWidth>0)){
        hideSettingsStartupStatus();await invoke('report_ui_ready');return;
      }
    }else if(canvas.width>0&&canvas.height>0){
      const context=canvas.getContext('2d');
      const pixels=context?.getImageData(0,0,canvas.width,canvas.height).data;
      if(pixels){
        let opaque=0;
        for(let i=3;i<pixels.length;i+=4){if(pixels[i]>32&&++opaque>50)break;}
        if(opaque>50){await invoke('report_ui_ready');return;}
      }
      // Existing users can start in 3D. A clean CI profile uses 2.5D, where actual
      // nontransparent pixels above are required before a ZIP is released.
      if(engine?.renderMode==='3d'&&document.querySelector('canvas[data-renderer="3d"]')){
        await invoke('report_ui_ready');return;
      }
    }
    await new Promise(resolve=>window.setTimeout(resolve,150));
  }
  throw Error('啟動後未成功呈現桌寵或設定內容');
}
void bootstrap().then(reportStartupReady).catch(showSettingsStartupError);

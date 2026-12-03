import {withEyeColors,normalizeAppearanceColors,type AppearanceColors} from './appearanceColors';
import type {KeyboardColors} from './keyboardColors';
import { RendererHost } from './rendererHost';
import {initialPrivacyPresentation,normalizePrivacyPresentation,allowsPrivacyInput,samePrivacyPresentation,type PrivacyPresentation} from './privacyPresentation';
import {isManualPetAction} from './manualPetActions';
import {normalizeCompanionCommand} from './companionSession';
import {CALENDAR_ACTIONS,type CalendarAction} from './contextMotion';
import { catAudio } from './audio';
import type { CatSkinConfig } from './catSkins';
import type { KeyboardLayoutId, BubbleInputMode } from './keyboardLayout';
import type { KeyboardOrientation } from './catEngine';
import type { CollarColorId } from './catEngine3d';
import type { TailKeyMode } from './tailKeys';
import type { RenderPerformance } from './motion';
import type {MusicMode} from './signalMotion';

type Settings=Partial<AppearanceColors>&{environmentSignals?:boolean;calendarEnabled?:boolean;powerReactions?:boolean;aiActivityEnabled?:boolean;mcpEnabled?:boolean;keyboardColors?:KeyboardColors;catBreed?:string;keyboardLayout?:KeyboardLayoutId;keyboardOrientation?:KeyboardOrientation;renderMode?:'2d'|'3d';showKeyBubbles?:boolean;bubbleInputMode?:BubbleInputMode;performanceMode?:RenderPerformance;sleepDelaySeconds?:number;collarColor?:CollarColorId;kinkTail?:boolean;headphones?:boolean;musicMode?:MusicMode;headphoneAuto?:boolean;tailKeyMode?:TailKeyMode;tailKeyIds?:string[]};
const canvas=document.getElementById('obs-canvas') as HTMLCanvasElement;
const status=document.getElementById('obs-status')!;
const host=new RendererHost(canvas,{embedded:true});
let settings:Settings={},cats:CatSkinConfig[]=[],privacy:PrivacyPresentation={...initialPrivacyPresentation},gameActive=false,captureSuspended=false;
function applyPrivacy(value:unknown,force=false){const next=normalizePrivacyPresentation(value);if(!force&&samePrivacyPresentation(privacy,next))return;privacy=next;host.setPrivacyPresentation(next.blocked,next.closeEyes);}
function suspendCapture(active:boolean){if(captureSuspended===active)return;captureSuspended=active;host.resetTransient();if(active)host.stop();else{host.setPrivacyPresentation(privacy.blocked,privacy.closeEyes);host.start();}}
catAudio.setEnabled(false);host.setPrivacyPresentation(true,true);
function apply(){
  const skin=cats.find(c=>c.id===settings.catBreed)||cats[0];
  if(skin)host.setCatAppearance(skin.id,withEyeColors(skin,settings));
  host.setKeyboardConfig(settings.keyboardLayout==='108'?'108':'laptop',settings.keyboardOrientation||'cat');
  host.setKeyboardColors(settings.keyboardColors||{});
  host.showKeyBubbles=settings.showKeyBubbles!==false;
  host.bubbleInputMode=settings.bubbleInputMode||'auto';
  host.setPerformanceMode(settings.performanceMode||'auto');
  host.setGameActive(gameActive);host.setAiEnabled(Boolean(settings.aiActivityEnabled&&settings.mcpEnabled));host.setPowerEnabled(Boolean(settings.powerReactions));host.setEnvironmentEnabled(Boolean(settings.environmentSignals&&settings.mcpEnabled));
  host.setSleepDelay(settings.sleepDelaySeconds??28);
  host.setCollar(settings.collarColor||'none');const colors=normalizeAppearanceColors(settings);host.setBell(colors.bellColor,colors.bellVisible);host.setKinkTail(Boolean(settings.kinkTail));host.setHeadphones(settings.headphoneAuto?gameActive:Boolean(settings.headphones));host.setMusicMode(settings.musicMode??'off');
  host.setTailKeyConfig(settings.tailKeyMode||'off',settings.tailKeyIds||[]);
  void host.setRenderMode(settings.renderMode==='3d'?'3d':'2d');
}
const token=new URLSearchParams(location.search).get('token');
if(!token){status.textContent='請從 TapPet 複製 OBS 來源網址';}
else{
  const es=new EventSource('/obs/events?token='+encodeURIComponent(token));
  es.addEventListener('state',e=>{const s=JSON.parse((e as MessageEvent).data);host.clearHeldInputs();settings=s.settings||{};cats=s.cats||[];gameActive=Boolean(s.gameActive);applyPrivacy(s.privacyPresentation,true);apply();suspendCapture(Boolean(s.captureSuspended));if(!captureSuspended)host.start();status.textContent='';});
  es.addEventListener('settings',e=>{settings=JSON.parse((e as MessageEvent).data);apply();});
  es.addEventListener('cats',e=>{cats=JSON.parse((e as MessageEvent).data);apply();});
  es.addEventListener('privacy-presentation',e=>{applyPrivacy(JSON.parse((e as MessageEvent).data));});
  es.addEventListener('capture-suspended',e=>suspendCapture(Boolean(JSON.parse((e as MessageEvent).data))));
  es.addEventListener('system-resume',()=>host.resetTransient());
  es.addEventListener('game',e=>{gameActive=JSON.parse((e as MessageEvent).data);host.setGameActive(gameActive);host.setHeadphones(settings.headphoneAuto?gameActive:Boolean(settings.headphones));});
  es.addEventListener('pet-action',e=>{const id=JSON.parse((e as MessageEvent).data);if(isManualPetAction(id))host.playIdleAction(id);});
  es.addEventListener('calendar-action',e=>{try{const id=JSON.parse((e as MessageEvent).data);if(settings.calendarEnabled&&CALENDAR_ACTIONS.includes(id as CalendarAction))host.playIdleAction(id);}catch{}});
  es.addEventListener('power-state',e=>{try{if(!privacy.blocked&&settings.powerReactions)host.reportPower(JSON.parse((e as MessageEvent).data));}catch{}});
  es.addEventListener('environment',e=>{try{if(!privacy.blocked&&settings.environmentSignals&&settings.mcpEnabled)host.reportEnvironment(JSON.parse((e as MessageEvent).data));}catch{}});
  es.addEventListener('ai-activity',e=>{try{if(!privacy.blocked&&settings.aiActivityEnabled&&settings.mcpEnabled)host.reportAi(JSON.parse((e as MessageEvent).data));}catch{}});
  es.addEventListener('companion-session',e=>{try{const command=normalizeCompanionCommand(JSON.parse((e as MessageEvent).data));if(command)host.setCompanion(command);}catch{/* 忽略無效事件 */}});
  es.addEventListener('cursor',e=>{if(privacy.blocked&&!privacy.closeEyes)return;const p=JSON.parse((e as MessageEvent).data);host.onWindowCursor(p.relX,p.relY,p.overCat);});
  es.addEventListener('input',e=>{
    const p=JSON.parse((e as MessageEvent).data);
    if((captureSuspended&&p.kind!=='resetInputs')||!allowsPrivacyInput(privacy,p.kind))return;
    switch(p.kind){
      case 'keyDown':host.onKeyDown(p.vk,p.repeat,p.imeZhuyin??null);break;
      case 'keyUp':host.onKeyUp(p.vk);break;
      case 'mouseDown':host.onMouseDown(p.button);break;
      case 'mouseUp':host.onMouseUp(p.button);break;
      case 'mouseWheel':host.onMouseWheel();break;
      case 'mouseMove':host.onGlobalMouseMove(p.nx,p.ny);break;
      case 'privacyTyping':host.onPrivacyTyping();break;
      case 'resetInputs':host.resetTransient();break;
    }
  });
  es.onerror=()=>{applyPrivacy(initialPrivacyPresentation,true);status.textContent='OBS 來源已中斷，重新連線中';};
  window.addEventListener('beforeunload',()=>{es.close();host.stop();});
}

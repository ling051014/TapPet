/** 鍵盤快捷鍵回饋及手動模擬音樂：共用時計，不讀剪貼簿、不擷取畫面或音訊。 */
export const KEY_REACTION_PREVIEWS=[
  {id:'backspace-sweat',name:'連按退格冒汗',detail:'短時間多次退格後冒汗、短暫瞇眼'},
  {id:'shortcut-save',name:'儲存反應',detail:'Ctrl / Cmd+S 後點頭及打勾'},
  {id:'shortcut-copy',name:'複製反應',detail:'Ctrl / Cmd+C 後虛擬雙張紙片升起'},
  {id:'shortcut-paste',name:'貼上反應',detail:'Ctrl / Cmd+V 後虛擬紙片落下'},
  {id:'shortcut-screenshot',name:'截圖反應',detail:'截圖快捷鍵後相機圖示與短暫閉眼'},
] as const;
export type KeyReactionId=typeof KEY_REACTION_PREVIEWS[number]['id'];
export type KeyGlyph='sweat'|'save'|'copy'|'paste'|'camera';
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
const smooth=(v:number)=>{const u=clamp(v);return u*u*(3-2*u);};
const dtSafe=(dt:number)=>Math.max(0,Math.min(.2,Number.isFinite(dt)?dt:0));
export type KeyReactionPose={id:KeyReactionId|null;glyph:KeyGlyph|null;alpha:number;offset:number;pitch:number;blink:number};
const KEY_REST:KeyReactionPose={id:null,glyph:null,alpha:0,offset:0,pitch:0,blink:0};
const GLYPHS:Record<KeyReactionId,KeyGlyph>={'backspace-sweat':'sweat','shortcut-save':'save','shortcut-copy':'copy','shortcut-paste':'paste','shortcut-screenshot':'camera'};
export class KeyReactionController {
  private held=new Set<number>();
  private time=0;
  private backspaces:number[]=[];
  private clip:{id:KeyReactionId;t:number}|null=null;
  reset():void{this.clearHeld();this.clip=null;}
  clearHeld():void{this.held.clear();this.backspaces=[];}
  /** 同步重建 renderer 時保留真正仍按住的修飾鍵及既有反應，不重播快捷鍵。 */
  preserveHeldDuring<T>(operation:()=>T):T{const held=new Set(this.held),stamps=[...this.backspaces];try{return operation();}finally{this.held=held;this.backspaces=stamps;}}
  get active(){return this.clip!==null;}
  keyDown(vk:number,repeat:boolean):void{
    if(repeat||this.held.has(vk))return;
    this.held.add(vk);
    const ctrl=[0x11,0xa2,0xa3].some(k=>this.held.has(k)),meta=[0x5b,0x5c].some(k=>this.held.has(k)),shift=[0x10,0xa0,0xa1].some(k=>this.held.has(k));
    if(vk===0x2c||(meta&&shift&&[0x33,0x34,0x35,0x53].includes(vk))){this.play('shortcut-screenshot');return;}
    if(vk===0x08){this.backspaces=this.backspaces.filter(t=>this.time-t<.9);this.backspaces.push(this.time);if(this.backspaces.length>=4){this.play('backspace-sweat');this.backspaces=[];}return;}
    if(ctrl||meta){
      if(vk===0x53)this.play('shortcut-save');
      else if(vk===0x43)this.play('shortcut-copy');
      else if(vk===0x56)this.play('shortcut-paste');
    }
  }
  keyUp(vk:number):void{this.held.delete(vk);}
  private play(id:KeyReactionId):void{this.clip={id,t:0};}
  step(dt:number,privacy:boolean):KeyReactionPose{
    const d=dtSafe(dt);this.time+=d;
    if(privacy){this.reset();return this.sample();}
    this.backspaces=this.backspaces.filter(t=>this.time-t<.9);
    if(this.clip){this.clip.t+=d;if(this.clip.t>=1.25)this.clip=null;}
    return this.sample();
  }
  sample():KeyReactionPose{
    const c=this.clip;if(!c)return KEY_REST;const u=clamp(c.t/1.25),env=smooth(u/.13)*(1-smooth((u-.63)/.37));
    const p:KeyReactionPose={id:c.id,glyph:GLYPHS[c.id],alpha:env,offset:0,pitch:0,blink:0};
    if(c.id==='shortcut-save')p.pitch=.13*Math.sin(u*Math.PI*4)*env;
    if(c.id==='shortcut-copy')p.offset=-18*smooth(u/.5);
    if(c.id==='shortcut-paste')p.offset=-18*(1-smooth(u/.55));
    if(c.id==='shortcut-screenshot'){p.blink=Math.sin(Math.PI*clamp(u/.3));p.pitch=-.06*env;}
    if(c.id==='backspace-sweat'){p.pitch=.08*Math.sin(u*15)*env;p.blink=.36*env;p.offset=12*u;}
    return p;
  }
}
export function prepareKeyReactionPreview(c:KeyReactionController,id:KeyReactionId):number{
  c.reset();
  const tap=(vk:number)=>{c.keyDown(vk,false);c.keyUp(vk);};
  if(id==='backspace-sweat'){for(let i=0;i<4;i++){tap(0x08);c.step(.12,false);}}
  else if(id==='shortcut-screenshot')tap(0x2c);
  else{c.keyDown(0x11,false);tap(id==='shortcut-save'?0x53:id==='shortcut-copy'?0x43:0x56);c.keyUp(0x11);}
  return 22;
}
import {EnvironmentSignals,type EnvironmentPose} from './environmentSignals.js';
export type MusicMode='off'|'nod'|'sway'|'dance';
export type MusicPose={mode:MusicMode;weight:number;phase:number;nod:number;roll:number;lean:number;bounce:number;paw:number;headphones:number;environment:EnvironmentPose};
export const MUSIC_PREVIEWS=[
  {id:'headphones',name:'戴耳機',detail:'兩模式共用耳機配件'},
  {id:'music-nod',name:'音樂點頭（模擬）',detail:'120 BPM 模擬節拍點頭'},
  {id:'music-sway',name:'音樂搖擺（模擬）',detail:'120 BPM 模擬節拍左右擺動'},
  {id:'music-dance',name:'音樂舞蹈（模擬）',detail:'節拍帶動頭、身體及雙爪'},
  {id:'music-fallback',name:'模擬節奏（無音訊）',detail:'無真實節拍來源時明確手動啟用固定 120 BPM'},
  {id:'music-bounce',name:'節拍彈跳（模擬）',detail:'舞步中的重拍彈動及抬爪'},
  {id:'music-detect',name:'音樂播放情境（訊號示範）',detail:'由外部 playing / energy / beat 量值帶動'},
  {id:'music-spectrum',name:'頻譜燈牆（訊號示範）',detail:'8 個真實來源頻帶或明示示範訊號'},
  {id:'meeting',name:'會議耳麥（訊號示範）',detail:'會議狀態優先，安靜陪伴'},
  {id:'meeting-shush',name:'會議噓聲（訊號示範）',detail:'連續高打字率時短暫提示，不攔截鍵鼠'},
] as const;
export type MusicPreviewId=typeof MUSIC_PREVIEWS[number]['id'];
export class MusicMotionController{
  private mode:MusicMode='off';
  private readonly environment=new EnvironmentSignals();
  private env:EnvironmentPose=this.environment.sample();
  setEnvironmentEnabled(on:boolean){this.environment.setEnabled(on);this.env=this.environment.sample();}
  reportEnvironment(v:unknown){const ok=this.environment.report(v);this.env=this.environment.sample();return ok;}
  clearEnvironment(){this.environment.clear();this.env=this.environment.sample();}
  takeCameraGroom(ready:boolean){return this.environment.takeGroom(ready);}
  private effectiveMode():MusicMode{return this.env.meeting?'off':this.mode!=='off'?this.mode:this.env.playing?'sway':'off';}
  private manualHeadphones=false;
  private weight=0;
  private headphones=0;
  private phase=0;
  private free=1;
  private swayWeight=0;
  private danceWeight=0;
  setMode(mode:MusicMode):void{this.mode=mode;}
  setHeadphones(active:boolean):void{this.manualHeadphones=active;}
  resetPreview():void{this.environment.setEnabled(false);this.env=this.environment.sample();this.mode='off';this.manualHeadphones=false;this.weight=this.headphones=this.phase=this.swayWeight=this.danceWeight=0;this.free=1;}
  step(dt:number,held:boolean,sleep:number,privacy:boolean,cps=0):MusicPose{
    const d=dtSafe(dt);this.env=this.environment.step(d,cps,privacy);const mode=this.effectiveMode(),target=mode==='off'||privacy?0:this.mode==='off'?this.env.energy:1;
    this.weight+=(target-this.weight)*(1-Math.exp(-6*d));if(Math.abs(target-this.weight)<.001)this.weight=target;
    const s=mode==='sway'||mode==='dance'?1:0,b=mode==='dance'?1:0;
    this.swayWeight+=(s-this.swayWeight)*(1-Math.exp(-7*d));this.danceWeight+=(b-this.danceWeight)*(1-Math.exp(-7*d));
    if(privacy){this.weight=0;this.free=0;}
    const h=!privacy&&(this.manualHeadphones||mode!=='off'||this.env.meeting)?1:0;
    this.headphones+=(h-this.headphones)*(1-Math.exp(-8*d));if(Math.abs(h-this.headphones)<.001)this.headphones=h;
    this.free+=(Number(!held&&!privacy)*(1-clamp(sleep))-this.free)*(1-Math.exp(-10*d));
    if(this.mode==='off'&&this.env.playing&&this.env.beat!==null)this.phase=this.env.beat;
    else if(this.mode!=='off'||!this.env.playing&&this.weight>.001)this.phase=(this.phase+2*d)%8;
    else if(this.env.playing)this.phase+=d*this.env.energy;
    return this.sample();
  }
  sample():MusicPose{
    const w=this.weight,beat=this.phase*Math.PI*2,half=this.phase*Math.PI;
    const sway=this.swayWeight*w*this.free,dance=this.danceWeight*w*this.free;
    return {mode:this.effectiveMode(),environment:this.env,weight:w,phase:this.phase,nod:(.5-.5*Math.cos(beat))*.10*w*this.free,
      roll:Math.sin(half)*.14*sway,lean:Math.sin(half)*.32*sway,
      bounce:Math.max(0,Math.sin(beat))*.42*dance,paw:Math.sin(half)*dance,headphones:this.headphones};
  }
}
export function prepareMusicPreview(c:MusicMotionController,id:MusicPreviewId):number{
  c.resetPreview();if(id==='headphones'){c.setHeadphones(true);return 60;}
  if(id==='music-detect'||id==='music-spectrum'||id==='meeting'||id==='meeting-shush'){
    c.setEnvironmentEnabled(true);
    if(id==='meeting'||id==='meeting-shush'){c.reportEnvironment({kind:'meeting',active:true});if(id==='meeting-shush')for(let i=0;i<100;i++)c.step(1/60,true,0,false,8);return id==='meeting'?60:26;}
    c.reportEnvironment({kind:'music',playing:true,energy:.82,beat:.33,...(id==='music-spectrum'?{bands:[.2,.6,.8,.46,.7,.4,.24,.15]}:{})});return 60;
  }
  c.setMode(id==='music-nod'?'nod':id==='music-sway'||id==='music-fallback'?'sway':'dance');
  return id==='music-bounce'?68:id==='music-fallback'?48:75;
}

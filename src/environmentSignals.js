/** 僅匿名環境量值；沒有音訊錄音、程序名、會議內容或攝影機畫面。 */
const clamp=v=>Math.max(0,Math.min(1,v));
export function normalizeEnvironmentSignal(v){
 if(!v||typeof v!=='object'||Array.isArray(v))return null;
 const keys=Object.keys(v);
 if(v.kind==='music'){
  if(keys.some(k=>!['kind','playing','energy','beat','bands'].includes(k))||typeof v.playing!=='boolean'||typeof v.energy!=='number'||!Number.isFinite(v.energy)||v.energy<0||v.energy>1)return null;
  if(v.beat!==undefined&&(!Number.isFinite(v.beat)||v.beat<0||v.beat>1))return null;
  if(v.bands!==undefined&&(!Array.isArray(v.bands)||v.bands.length!==8||v.bands.some(x=>!Number.isFinite(x)||x<0||x>1)))return null;
  return {kind:'music',playing:v.playing,energy:v.energy,beat:v.beat??null,bands:v.bands?.slice()??null};
 }
 if((v.kind==='meeting'||v.kind==='camera')&&keys.length===2&&typeof v.active==='boolean')return {kind:v.kind,active:v.active};
 return null;
}
export class EnvironmentSignals{
 constructor(){this.enabled=false;this.time=0;this.music=null;this.musicUntil=0;this.meetingUntil=0;this.cameraUntil=0;this.groom=false;this.busy=0;this.cooldown=0;this.shush=0;}
 setEnabled(on){if(this.enabled===!!on)return;this.enabled=!!on;this.clear();}
 clear(){this.music=null;this.musicUntil=this.meetingUntil=this.cameraUntil=0;this.groom=false;this.busy=this.cooldown=this.shush=0;}
 report(value){if(!this.enabled)return false;const v=normalizeEnvironmentSignal(value);if(!v)return false;
  if(v.kind==='music'){this.music=v.playing?v:null;this.musicUntil=this.time+3;}
  if(v.kind==='meeting'){this.meetingUntil=v.active?this.time+20:0;if(!v.active)this.busy=this.shush=0;}
  if(v.kind==='camera'){const was=this.cameraUntil>this.time;this.cameraUntil=v.active?this.time+20:0;if(v.active&&!was)this.groom=true;if(!v.active)this.groom=false;}
  return true;
 }
 step(dt,cps,privacy){const d=Math.max(0,Math.min(.2,Number.isFinite(dt)?dt:0));this.time+=d;if(privacy){this.clear();return this.sample();}
  if(this.musicUntil<=this.time)this.music=null;if(this.cameraUntil<=this.time)this.groom=false;
  const meeting=this.meetingUntil>this.time;this.cooldown=Math.max(0,this.cooldown-d);this.shush=Math.max(0,this.shush-d);
  this.busy=meeting&&cps>=7?this.busy+d:0;
  if(this.busy>=1.4&&this.cooldown<=0){this.shush=1.4;this.cooldown=18;this.busy=0;}
  if(!meeting)this.shush=0;return this.sample();
 }
 takeGroom(ready){if(!ready||!this.groom||this.cameraUntil<=this.time)return false;this.groom=false;return true;}
 sample(){const meeting=this.meetingUntil>this.time,m=this.musicUntil>this.time?this.music:null;return {meeting,camera:this.cameraUntil>this.time,playing:!!m&&!meeting,energy:m&&!meeting?m.energy:0,beat:m&&!meeting?m.beat:null,bands:m&&!meeting?m.bands:null,shush:this.shush>0?Math.sin(Math.PI*clamp(this.shush/1.4)):0};}
}

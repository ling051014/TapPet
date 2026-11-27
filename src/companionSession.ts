/** 本次執行的選配陪伴模式：只讀匿名狀態，不保存鍵碼、文字、日期或活動歷史。 */
export type CompanionMode='off'|'companion'|'focus';
export type CompanionCommand={mode:CompanionMode;minutes:number;startedAt:number};
export type CompanionAction='typing-record'|'bond-celebrate'|'gift'|'pet-note'|'water-reminder'|'work-break'|'focus-complete';
export type CompanionGate={privacy:boolean;available:boolean;game:boolean;idleSeconds:number;cps:number;social:string|null;angry:boolean};
export function normalizeCompanionCommand(value:unknown,now=Date.now()):CompanionCommand|null{
 if(!value||typeof value!=='object')return null;
 const v=value as Partial<CompanionCommand>;
 if(v.mode!=='off'&&v.mode!=='companion'&&v.mode!=='focus')return null;
 const minutes=Number.isFinite(v.minutes)?Math.min(120,Math.max(1,Math.round(v.minutes!))):25;
 const startedAt=Number.isFinite(v.startedAt)?Math.min(now,Math.max(now-7200000,v.startedAt!)):now;
 return {mode:v.mode,minutes,startedAt};
}
export class CompanionSession{
 private current:CompanionMode='off';
 private work=0;private interval=1500;private deadline=0;
 private peak=0;private pendingRecord=false;private recordCooldown=0;
 private positive=0;private nextBond=4;private previousSocial:string|null=null;
 private breaks=0;private waterDue=false;private noteCooldown=300;
 private previousIdle:number|null=null;private workActive=false;
 get mode():CompanionMode{return this.current;}
 get focusing():boolean{return this.current==='focus';}
 set(command:CompanionCommand):void{
   this.current=command.mode;this.interval=command.minutes*60;this.deadline=command.startedAt+this.interval*1000;
   this.work=this.peak=this.positive=this.breaks=this.recordCooldown=0;this.nextBond=4;
   this.pendingRecord=this.waterDue=false;this.previousSocial=null;this.noteCooldown=300;this.previousIdle=null;this.workActive=false;
 }
 reset():void{this.set({mode:'off',minutes:25,startedAt:0});}
 step(dt:number,g:CompanionGate,now=Date.now()):CompanionAction|null{
   if(this.current==='off')return null;
   const d=Math.min(.2,Math.max(0,Number.isFinite(dt)?dt:0));
   if(g.privacy){
     // 密碼期間不計數、不中途出現提醒；專注仍按明確選擇的截止時間計算。
     this.pendingRecord=false;this.peak=0;this.previousSocial=null;this.previousIdle=null;this.workActive=false;return null;
   }
   if(this.current==='focus'){
     if(now>=this.deadline&&g.available&&!g.game){this.reset();return 'focus-complete';}
     return null;
   }
   this.recordCooldown=Math.max(0,this.recordCooldown-d);this.noteCooldown=Math.max(0,this.noteCooldown-d);
   if(g.game){this.previousSocial=null;this.previousIdle=null;this.workActive=false;return null;}
   if(g.cps>0||(this.previousIdle!==null&&g.idleSeconds+.02<this.previousIdle))this.workActive=true;
   this.previousIdle=g.idleSeconds;
   if(g.idleSeconds>=45)this.workActive=false;
   if(this.workActive&&g.idleSeconds<45)this.work+=d;
   if(!g.angry&&g.cps>=6&&g.cps>this.peak){this.peak=g.cps;if(this.recordCooldown===0)this.pendingRecord=true;}
   if(g.social!==this.previousSocial&&g.social&&['happy','chin-scratch','knead','blink-reply'].includes(g.social))this.positive++;
   this.previousSocial=g.social;
   if(!g.available||g.angry)return null;
   if(this.work>=this.interval){this.work=0;this.breaks++;this.waterDue=this.breaks%2===0;return 'work-break';}
   if(this.waterDue){this.waterDue=false;return 'water-reminder';}
   if(this.positive>=this.nextBond){const gift=this.nextBond%8===0;this.nextBond+=4;return gift?'gift':'bond-celebrate';}
   if(this.pendingRecord&&g.cps===0){this.pendingRecord=false;this.recordCooldown=120;return 'typing-record';}
   if(this.noteCooldown===0&&g.idleSeconds>=15&&g.idleSeconds<24){this.noteCooldown=300;return 'pet-note';}
   return null;
 }
}

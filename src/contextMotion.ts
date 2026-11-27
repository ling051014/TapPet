/** 選配日曆與電源控制：只保存本機日序與已播日期，沒有鍵碼、文字或精確活動時間。 */
export const CALENDAR_ACTIONS=['greeting','sulk','anniversary','birthday','christmas','halloween','lunar-new-year','winter-curl','late-night','snowfall','coffee'] as const;
export type CalendarAction=typeof CALENDAR_ACTIONS[number];
export type ContextAction=CalendarAction|'self-type'|'low-battery'|'charging';
export type CalendarConfig={enabled:boolean;birthday:string;anniversary:string;lateHour:number;sulk:boolean;winter:boolean};
export const DEFAULT_CALENDAR:CalendarConfig={enabled:false,birthday:'',anniversary:'',lateHour:23,sulk:false,winter:false};
export type CalendarHistory={lastDay:number|null;served:Partial<Record<CalendarAction,number>>};
export type PowerState={level:number;charging:boolean};
export function normalizeMonthDay(value:unknown):string{
 if(typeof value!=='string'||!/^\d{2}-\d{2}$/.test(value))return '';
 const [m,d]=value.split('-').map(Number);
 const dt=new Date(Date.UTC(2000,m-1,d));return dt.getUTCMonth()===m-1&&dt.getUTCDate()===d?value:'';
}
export function normalizeCalendar(value:unknown):CalendarConfig{
 const v=(value&&typeof value==='object'?value:{}) as Partial<CalendarConfig>;
 return {enabled:v.enabled===true,birthday:normalizeMonthDay(v.birthday),anniversary:normalizeMonthDay(v.anniversary),lateHour:typeof v.lateHour==='number'&&Number.isFinite(v.lateHour)?Math.max(0,Math.min(23,Math.round(v.lateHour))):23,sulk:v.sulk===true,winter:v.winter===true};
}
export function localDay(d:Date):number{return Math.floor(Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())/86400000);}
export function isLunarNewYear(d:Date):boolean{
 try{
  const formatter=new Intl.DateTimeFormat('en-u-ca-chinese',{month:'numeric',day:'numeric'});
  if(formatter.resolvedOptions().calendar!=='chinese')return false;
  const parts=formatter.formatToParts(d);
  return parts.find(p=>p.type==='month')?.value==='1'&&parts.find(p=>p.type==='day')?.value==='1';
 }catch{return false;}
}
export function normalizePower(raw:unknown):PowerState|null{
 if(!raw||typeof raw!=='object')return null;const v=raw as Partial<PowerState>;
 return typeof v.level==='number'&&Number.isFinite(v.level)&&v.level>=0&&v.level<=1&&typeof v.charging==='boolean'?{level:v.level,charging:v.charging}:null;
}
export class ContextMotion{
 private cfg=DEFAULT_CALENDAR;
 private history:CalendarHistory={lastDay:null,served:{}};
 private persist:((h:CalendarHistory)=>void)|null=null;
 private activityDay:number|null=null;
 private greetingDue=false;
 private sulkDue=false;
 private coffeeDue=false;
 private lastCheck=-Infinity;
 private lastSelf=-Infinity;
 private powerEnabled=false;
 private power:PowerState|null=null;
 private powerPending:'low-battery'|'charging'|null=null;
 constructor(private readonly now:()=>number=Date.now){}
 configure(raw:unknown,history?:unknown,persist?:((h:CalendarHistory)=>void)){
  const cfg=normalizeCalendar(raw),was=this.cfg.enabled;
  this.cfg=cfg;this.persist=persist??this.persist;
  if(!cfg.enabled){this.history={lastDay:null,served:{}};this.activityDay=null;this.greetingDue=this.sulkDue=this.coffeeDue=false;return;}
  if(!was&&history&&typeof history==='object'){
   const h=history as Partial<CalendarHistory>,today=localDay(new Date(this.now()));
   const served:CalendarHistory['served']={};
   for(const id of CALENDAR_ACTIONS){const v=h.served?.[id];if(typeof v==='number'&&Number.isInteger(v)&&v<=today&&v>=today-366)served[id]=v;}
   this.history={lastDay:typeof h.lastDay==='number'&&Number.isInteger(h.lastDay)&&h.lastDay<=today&&h.lastDay>=today-36500?h.lastDay:null,served};
  }
 }
 private save(){try{this.persist?.({lastDay:this.history.lastDay,served:{...this.history.served}});}catch{}}
 noteActivity(){
  if(!this.cfg.enabled)return;
  const date=new Date(this.now()),day=localDay(date);
  if(this.activityDay===day)return;
  const previous=this.history.lastDay;
  this.activityDay=day;this.history.lastDay=day;
  this.greetingDue=previous!==null&&day-previous>=3;
  this.sulkDue=this.greetingDue&&this.cfg.sulk;
  this.coffeeDue=date.getHours()>=5&&date.getHours()<12;
  this.save();
 }
 setPowerEnabled(on:boolean){if(on===this.powerEnabled)return;this.powerEnabled=on;this.power=null;this.powerPending=null;}
 reportPower(raw:unknown){
  if(!this.powerEnabled)return;
  const next=normalizePower(raw),prev=this.power;this.power=next;
  if(!next){this.powerPending=null;return;}
  if(next.charging&&prev&&!prev.charging)this.powerPending='charging';
  else if(next.level<=.15&&!next.charging&&(!prev||prev.charging||prev.level>.15))this.powerPending='low-battery';
  else if(next.charging||next.level>.20){if(this.powerPending==='low-battery')this.powerPending=null;}
 }
 get lowPower(){return this.powerEnabled&&!!this.power&&!this.power.charging&&this.power.level<=.15;}
 step(available:boolean,privacy:boolean,idle:number,companion:boolean):ContextAction|null{
  const now=this.now();
  if(privacy){this.powerPending=null;return null;}
  if(!available||now-this.lastCheck<800)return null;this.lastCheck=now;
  if(this.powerPending){const id=this.powerPending;this.powerPending=null;return id;}
  if(this.cfg.enabled){
   const d=new Date(now),day=localDay(d),md=String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
   const take=(id:CalendarAction):CalendarAction|null=>{if(this.history.served[id]===day)return null;this.history.served[id]=day;this.save();return id;};
   if(this.activityDay===day){
    if(this.greetingDue){this.greetingDue=false;const id=take('greeting');if(id)return id;}
    if(this.sulkDue){this.sulkDue=false;const id=take('sulk');if(id)return id;}
    const choices:CalendarAction[]=[];
    if(this.cfg.birthday===md)choices.push('birthday');
    if(this.cfg.anniversary===md)choices.push('anniversary');
    if(md==='12-25')choices.push('christmas');
    if(md==='10-31')choices.push('halloween');
    if(isLunarNewYear(d))choices.push('lunar-new-year');
    if(this.coffeeDue&&d.getHours()<12)choices.push('coffee');
    if(d.getHours()>=this.cfg.lateHour&&idle<20)choices.push('late-night');
    if(this.cfg.winter&&[11,0,1].includes(d.getMonth())&&idle>=8){choices.push('winter-curl','snowfall');}
    for(const id of choices){const result=take(id);if(result)return result;}
   }
  }
  if(companion&&idle>=12&&idle<24&&now-this.lastSelf>=300000&&!this.lowPower){this.lastSelf=now;return 'self-type';}
  return null;
 }
}
/** 共用雪粒位置；固定 12 個、每粒上下邊界淡入淡出。 */
export function snowParticle(index:number,progress:number){
 const x=((index*37)%97)/97,y=(progress*1.8+((index*53)%101)/101)%1;
 return {x:x+.025*Math.sin(progress*12+index),y,alpha:Math.min(1,y*8,(1-y)*8),size:.7+(index%4)*.2};
}

import {blinkEnvelope} from './eyeClosure';
/** 共用自主動作時鐘與姿態通道。渲染器只能消費姿態，不自行抽選動作。 */
import {CompanionSession,type CompanionCommand,type CompanionGate} from './companionSession';
import {AiActivity} from './aiActivity';
import {ContextMotion,type CalendarHistory} from './contextMotion';
export const IDLE_MOTIONS = [
  {id:'head-tilt',name:'歪頭',detail:'頭部緩慢側傾再回正',duration:1.9,frames:57},
  {id:'ear-twitch',name:'抖耳',detail:'單耳短促擺動',duration:.46,frames:7},
  {id:'slow-blink',name:'慢眨眼',detail:'柔和閉眼與睜眼',duration:1.45,frames:43},
  {id:'look-around',name:'環顧四周',detail:'頭部與視線轉向再回中位',duration:2.1,frames:63},
  {id:'tail-wrap',name:'尾巴環抱',detail:'放鬆坐姿時尾巴沿臀側收至前腳旁，再自然鬆開',duration:8,frames:240},
  {id:'tail-watch',name:'看尾巴',detail:'轉頭望向尾尖、尾巴輕擺',duration:1.1,frames:33},
  {id:'stretch',name:'伸懶腰',detail:'前胸伏低、前腳伸直、後腿承重與臀背拱起，再連續回到坐姿',duration:2.8,frames:78},
  {id:'lick',name:'舔爪',detail:'低頭抬爪、舌頭與爪同步',duration:3.2,frames:75},
  {id:'yawn',name:'打哈欠',detail:'抬頭、閉眼、張嘴再放鬆',duration:1.9,frames:52},
  {id:'groom-face',name:'洗臉',detail:'舔爪後以同一前爪拂過臉頰',duration:3.2,frames:92},
  {id:'camera-groom',name:'開鏡頭前洗臉',detail:'可信攝影機狀態由關閉轉開啟時僅一次；不讀取畫面',duration:3.2,frames:92},
  {id:'groom-body',name:'理毛',detail:'低頭側轉，舌頭靠近胸側毛皮',duration:2.7,frames:78},
  {id:'fur-shake',name:'抖身 / 甩毛',detail:'頭、軀幹和尾巴依序抖動',duration:1.05,frames:30},
  {id:'tail-play',name:'玩尾巴',detail:'尾巴靠近、前爪輕拍再收回',duration:2.8,frames:90},
  {id:'side-eye',name:'偷瞄 / 斜眼',detail:'眼睛先轉向側方，頭部稍後跟上',duration:1.6,frames:48},
  {id:'bored',name:'無聊',detail:'頭部放低、眼神散移，恢復待機',duration:2.5,frames:75},
  {id:'slack-off',name:'偷懶 / 摸魚',detail:'鬆肩收爪、短暫趴低',duration:2.7,frames:80},
  {id:'seek-petting',name:'主動討摸',detail:'抬頭、伸爪，沒有回應就放下',duration:2.5,frames:75},
  {id:'loaf',name:'香箱坐姿',detail:'雙前爪收在胸腹下方',duration:3.1,frames:92},
  {id:'sneeze',name:'小噴嚏',detail:'短暫閉眼、頭部前後彈動',duration:0.92,frames:27},
  {id:'shy',name:'害羞',detail:'避開視線、臉頰微紅',duration:1.7,frames:51},
  {id:'blush',name:'臉紅',detail:'雙頰暖色逐漸浮現及淡出',duration:1.8,frames:54},
  {id:'laugh',name:'大笑',detail:'張嘴、彎眼、肩膀有節奏起伏',duration:1.6,frames:48},
  {id:'smug',name:'得意 / 壞笑',detail:'嘴角微揚、瞇眼側頭',duration:1.6,frames:48},
  {id:'confused',name:'疑惑',detail:'歪頭、張望與問號',duration:1.7,frames:51},
  {id:'rub-cursor',name:'蹭游標',detail:'朝最近觸碰側傾、閉眼、回正',duration:2,frames:60},
  {id:'purr',name:'呼嚕',detail:'愉悅閉眼、身體微震及呼嚕音效',duration:2.6,frames:78},
  {id:'firefly-chase',name:'追螢火蟲',detail:'追視螢火蟲、蓄力、出爪',duration:5,frames:180},
  {id:'light-chase',name:'追光點',detail:'追視游移光點並嘗試捕捉',duration:5,frames:180},
  {id:'prey-play',name:'追逐小魚',detail:'觀察虛擬魚、蓄力及出爪',duration:5,frames:180},
  {id:'prey-mouse',name:'追逐小老鼠',detail:'注視在桌面跑動的虛擬老鼠、伏身出爪',duration:5,frames:180},
  {id:'prey-spider',name:'追逐小蜘蛛',detail:'注視爬動的虛擬蜘蛛、蓄力與出爪',duration:5,frames:180},
  {id:'feed-eat',name:'啃食魚乾',detail:'捧住食物、分次啃食、收起雙爪',duration:5.2,frames:166},
  {id:'feed-full',name:'吃飽搖頭',detail:'剛吃完時輕搖頭拒絕再餵',duration:1.7,frames:51},
  {id:'object-push',name:'推倒杯子',detail:'偷瞄、試探、推落虛擬杯子',duration:4.6,frames:164},
  {id:'caught',name:'搗蛋被發現',detail:'停住動作、收回前爪',duration:1.4,frames:39},
  {id:'innocent',name:'裝無辜',detail:'側眼、微笑後恢復自然待機',duration:1.6,frames:48},
  {id:'gift',name:'贈送禮物（手動）',detail:'雙爪捧起蝴蝶結禮物、開心展示再放下',duration:3.8,frames:126},
  {id:'pet-note',name:'留言（手動）',detail:'舉起寫著「辛苦了」的虛擬便條，溫柔側頭',duration:3.6,frames:118},
  {id:'water-reminder',name:'喝水提醒（手動）',detail:'捧起水杯，抬頭提醒後收回',duration:3.7,frames:120},
  {id:'coffee',name:'端咖啡（手動）',detail:'雙爪捧起冒著蒸氣的咖啡，展示後放下',duration:4,frames:138},
  {id:'typing-record',name:'手速新紀錄',detail:'選配陪伴模式下本次執行的匿名紀錄，停手後短暫皇冠',duration:2.4,frames:76},
  {id:'bond-celebrate',name:'親密度成長',detail:'選配模式累計正向互動，愛心、微笑與雀躍',duration:2.8,frames:84},
  {id:'work-break',name:'休息提醒',detail:'選配工作時間到期後舉起休息提示',duration:3.4,frames:112},
  {id:'keyboard-occupy',name:'霸占鍵盤',detail:'休息提示後伏低身體並將雙爪放在虛擬鍵盤，真實鍵鼠可中斷',duration:3.4,frames:105},
  {id:'focus',name:'專注模式',detail:'手動啟動計時後低幅動作，減少自主擾動',duration:2.8,frames:84},
  {id:'focus-complete',name:'專注完成',detail:'計時到期後星光與輕快慶祝，再回到待機',duration:3,frames:92},
  {id:'ai-working',name:'AI 工作中',detail:'虛擬鍵盤上交替敲擊及工作圖示',duration:3.2,frames:94},
  {id:'ai-command',name:'AI 執行指令',detail:'短促虛擬按鍵與終端圖示，不執行命令',duration:1.7,frames:51},
  {id:'ai-wait',name:'AI 等待確認',detail:'歪頭抬爪與等待提示',duration:2.8,frames:84},
  {id:'ai-done',name:'AI 完成',detail:'星光、打勾與雀躍',duration:2.5,frames:75},
  {id:'ai-error',name:'AI 失敗',detail:'疑惑及錯誤圖示，不引發生氣',duration:2.2,frames:66},
  {id:'ai-interrupt',name:'AI 中斷',detail:'收爪與停止圖示',duration:1.8,frames:54},
  {id:'ai-multi',name:'多 AI 會話',detail:'多個本機會話共用一個動作排程',duration:2.8,frames:84},
  {id:'greeting',name:'久別重逢',detail:'久未見面後主動抬頭揮爪、愛心問候',duration:2.8,frames:84},
  {id:'sulk',name:'短暫生悶氣',detail:'選配久別情境，避視收爪，摸頭或時間到即恢復',duration:2.5,frames:75},
  {id:'anniversary',name:'相識紀念日',detail:'自訂月日相符，捧禮物與微笑',duration:3.6,frames:120},
  {id:'birthday',name:'生日慶祝',detail:'自訂月日相符，蛋糕、彩帶及雀躍',duration:3.4,frames:110},
  {id:'christmas',name:'聖誕節',detail:'節日禮物與歡快表情',duration:3.6,frames:120},
  {id:'halloween',name:'萬聖節',detail:'南瓜與俏皮側頭',duration:3.2,frames:100},
  {id:'lunar-new-year',name:'春節',detail:'農曆正月初一，紅色燈籠與問候',duration:3.4,frames:108},
  {id:'winter-curl',name:'冬季縮成一團',detail:'收爪、降低頭部及收攏尾巴',duration:4.5,frames:150},
  {id:'late-night',name:'深夜提醒',detail:'設定的時間後出現月亮及犯睏表情',duration:3.1,frames:95},
  {id:'self-type',name:'自主打字',detail:'交替敲虛擬鍵帽，無真實輸入事件',duration:3.6,frames:112},
  {id:'snowfall',name:'飄雪',detail:'有界雪粒在舞台內下落、淡出',duration:6,frames:180},
  {id:'low-battery',name:'低電量',detail:'可信低電量事件後收爪，降低自主活動頻率',duration:3.5,frames:110},
  {id:'charging',name:'充電',detail:'可信插電事件後捧奶瓶補充能量',duration:3.5,frames:116},
] as const;
export type IdleMotionId = typeof IDLE_MOTIONS[number]['id'];
type Clip = {id:IdleMotionId;side:-1|1;elapsed:number;release:number|null;miss:boolean};
export type PlayPhase='watch'|'aim'|'wiggle'|'pounce'|'hit'|'miss'|'return'|null;
export type PlayTarget='firefly'|'light'|'fish'|'mouse'|'spider'|'treat'|'cup'|'gift'|'note'|'water'|'coffee'|'milk'|null;
export function isHeldProp(kind:PlayTarget):boolean{return kind==='treat'||kind==='gift'||kind==='note'||kind==='water'||kind==='coffee'||kind==='milk';}
export type PropPhase='feed-offer'|'feed-hold'|'feed-eat'|'feed-burp'|'feed-full'|'cup-watch'|'cup-test'|'object-push'|'caught'|'innocent'|'gift'|'pet-note'|'water-reminder'|'coffee'|'return'|null;
export type IdleGlyph='question'|'heart'|'sneeze'|'star'|'crumb'|'burp'|'crown'|'clock'|'note'|'break-note'|'ai-work'|'ai-command'|'ai-wait'|'ai-done'|'ai-error'|'ai-stop'|'ai-multi'|'cake'|'pumpkin'|'lantern'|'moon'|'battery'|'milk'|null;
export type IdleMotionPose = {
  id:IdleMotionId|null; progress:number; exiting:boolean; weight:number;
  stretch:number; lickReach:number; lickCycle:number; yawn:number; blink:number;
  headRoll:number; headPitch:number; headYaw:number; gazeX:number; gazeWeight:number;
  earLeft:number; earRight:number; tailSway:number;
  lean:number; lift:number; tuck:number; pawReach:number; pawTarget:'face'|'tail'|'beg'|'play'|'hold'|'keyboard'|null;
  pawX:number; pawY:number; gazeY:number; groomTongue:number; mouthOpen:number; smile:number; blush:number; purr:number;
  tailNear:number; tailWrap:number; glyph:IdleGlyph; glyphAlpha:number;
  playPhase:PlayPhase; playTarget:PlayTarget; playX:number; playY:number; playAlpha:number;
  propPhase:PropPhase; leftPawReach:number; propGrip:number; propRotation:number; propScale:number;
  virtualTap:'left'|'right'|null; snow:number;
};
export const IDLE_REST: Readonly<IdleMotionPose> = Object.freeze({
  id:null,progress:0,exiting:false,weight:0,stretch:0,lickReach:0,lickCycle:0,yawn:0,blink:0,
  headRoll:0,headPitch:0,headYaw:0,gazeX:0,gazeWeight:0,earLeft:0,earRight:0,tailSway:0,
  lean:0,lift:0,tuck:0,pawReach:0,pawTarget:null,pawX:0,pawY:0,gazeY:0,groomTongue:0,mouthOpen:0,smile:0,blush:0,purr:0,
  tailNear:0,tailWrap:0,glyph:null,glyphAlpha:0,playPhase:null,playTarget:null,playX:0,playY:0,playAlpha:0,
  propPhase:null,leftPawReach:0,propGrip:0,propRotation:0,propScale:1,virtualTap:null,snow:0,
});
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
const smooth=(a:number,b:number,v:number)=>{const u=clamp((v-a)/(b-a));return u*u*(3-2*u);};
const definition=(id:IdleMotionId)=>IDLE_MOTIONS.find(x=>x.id===id)!;
const isPlay=(id:IdleMotionId)=>id==='firefly-chase'||id==='light-chase'||id==='prey-play'||id==='prey-mouse'||id==='prey-spider';
const CONTEXT_ONLY=new Set<IdleMotionId>(['sneeze','shy','blush','laugh','smug','confused','rub-cursor','purr','fur-shake','feed-eat','feed-full','caught','innocent','gift','pet-note','water-reminder','coffee','typing-record','bond-celebrate','work-break','keyboard-occupy','focus','focus-complete','ai-working','ai-command','ai-wait','ai-done','ai-error','ai-interrupt','ai-multi','greeting','sulk','anniversary','birthday','christmas','halloween','lunar-new-year','winter-curl','late-night','self-type','snowfall','low-battery','charging','camera-groom']);
const LONG_IDLE=new Set<IdleMotionId>(['tail-wrap','bored','slack-off','seek-petting','loaf','firefly-chase','light-chase','prey-play','prey-mouse','prey-spider','object-push']);
export function idlePreviewFrames(id:IdleMotionId):number{return definition(id).frames;}
export class IdleMotionController {
  private clip:Clip|null=null;
  private cooldown=4.5;
  private autonomous=true;
  private demoControlled=false;
  /** 官網展示使用同一時計，但不插入隨機動作或非展示事件。 */
  setDemoControlled(active:boolean){this.demoControlled=active;this.interrupt(true);}
  requestDemoAction(id:IdleMotionId,miss=false){if(!this.demoControlled)return;this.interrupt();this.pending={id,side:1,ttl:10,manual:true,miss};}
  private quiet=0;
  private pending:{id:IdleMotionId;ttl:number;side:-1|1;manual:boolean;miss?:boolean}|null=null;
  private feedCooldown=0;
  private previousSocial:string|null=null;
  private previousLife='awake';
  private readonly companion=new CompanionSession();
  private readonly ai=new AiActivity();
  private readonly context=new ContextMotion();
  private calendarAction:((id:import('./contextMotion').CalendarAction)=>void)|null=null;
  configureCalendar(config:unknown,history?:unknown,save?:(h:CalendarHistory)=>void,onAction?:(id:import('./contextMotion').CalendarAction)=>void){this.context.configure(config,history,save);this.calendarAction=onAction??null;}
  noteActivity(){this.context.noteActivity();}
  setPowerEnabled(on:boolean){this.context.setPowerEnabled(on);}
  reportPower(value:unknown){this.context.reportPower(value);}
  observeEnvironment(blocked:boolean,privacy:boolean,idle:number){
    if(!this.autonomous||this.demoControlled)return;
    const next=this.context.step(!blocked&&!this.clip&&!this.pending&&!this.companion.focusing,privacy,idle,this.companionMode==='companion');if(next){this.queue(next,1,true);if(next!=='self-type'&&next!=='charging'&&next!=='low-battery')this.calendarAction?.(next);}
  }
  setAiEnabled(enabled:boolean){this.ai.setEnabled(enabled);if(!enabled)this.cancelAiMotion();}
  reportAi(raw:unknown):boolean{const result=this.ai.report(raw);if(result==='changed')this.cancelAiMotion();return result!==null;}
  clearAi(){this.ai.clear();this.cancelAiMotion();}
  private cancelAiMotion(){if(this.pending?.id.startsWith('ai-'))this.pending=null;if(this.clip?.id.startsWith('ai-'))this.interrupt(true);}
  observeAi(blocked:boolean,privacy:boolean){
    if(!this.autonomous||this.demoControlled)return;
    if(privacy){this.clearAi();return;}
    const action=this.ai.step(!blocked&&!this.clip&&!this.pending&&!this.companion.focusing,privacy);
    if(action)this.queue(action,1,true);
  }
  setCompanion(command:CompanionCommand):void{
    this.interrupt(true);this.companion.set(command);
    if(command.mode==='focus')this.queue('focus',1,true);
  }
  get companionMode(){return this.companion.mode;}
  observeCompanion(dt:number,gate:Omit<CompanionGate,'available'>,blocked:boolean):void{
    if(!this.autonomous||this.demoControlled||this.companion.mode==='off')return;
    const action=this.companion.step(dt,{...gate,available:!blocked&&!this.clip&&!this.pending});
    if(action)this.queue(action,1,true);
  }
  constructor(private readonly random:()=>number=Math.random){}
  get active():boolean{return this.clip!==null;}
  reset(autonomous=true):void{this.clip=null;this.cooldown=4.5;this.autonomous=autonomous;this.quiet=0;this.pending=null;this.previousSocial=null;this.previousLife='awake';this.feedCooldown=0;this.companion.reset();this.ai.clear();}
  play(id:IdleMotionId,side:-1|1=1,miss=false):void{this.clip={id,side,elapsed:0,release:null,miss};}
  queue(id:IdleMotionId,side:-1|1=1,manual=false):void{if(this.autonomous&&(!this.pending?.manual||manual))this.pending={id,side,ttl:10,manual};}
  /** 手動指令等待安全的四肢空檔；不攔截真實鍵鼠。冷卻僅存在本次執行。 */
  requestAction(id:IdleMotionId):void{
    if(!this.autonomous)return;
    if(id==='feed-eat'){
      if(this.clip?.id==='feed-eat'||this.pending?.id==='feed-eat')return;
      if(this.feedCooldown>0)id='feed-full';
    }
    this.interrupt();this.queue(id,1,true);
  }
  observeContext(social:string|null,life:string,side:-1|1=1):void{
    if(!this.autonomous||this.demoControlled)return;
    if(this.companion.focusing){this.previousSocial=social;this.previousLife=life;return;}
    if(social!==this.previousSocial){
      if(social==='nose-boop')this.queue('sneeze',side);
      else if(social==='tail-poke')this.queue('side-eye',side);
      else if(social==='happy'||social==='chin-scratch'||social==='knead'){
        const choices=['blush','shy','rub-cursor','purr','laugh'] as const;
        this.queue(choices[Math.min(choices.length-1,Math.floor(this.random()*choices.length))],side);
      }
    }
    if(this.previousLife==='wake'&&life==='awake'&&!this.pending)this.queue('fur-shake',side);
    this.previousSocial=social;this.previousLife=life;
  }
  interrupt(immediate=false):void{
    this.cooldown=Math.max(this.cooldown,4.5);
    if(immediate){this.clip=null;this.pending=null;}
    else if(this.clip&&this.clip.release===null){
      if(this.autonomous&&!this.demoControlled&&this.clip.id==='object-push'&&this.clip.elapsed>=1.1&&this.clip.elapsed<3.1&&!this.pending)this.queue('caught');
      this.clip.release=0;
    }
  }
  // 同步的渲染器重建可能呼叫 wake/clear；只保護這段設定操作，不能跨 async 或隱私閘門。
  preserveDuring<T>(operation:()=>T):T{
    const saved=this.clip?{...this.clip}:null,delay=this.cooldown,auto=this.autonomous,quiet=this.quiet,pending=this.pending?{...this.pending}:null,previousSocial=this.previousSocial,previousLife=this.previousLife,feedCooldown=this.feedCooldown;
    try{return operation();}finally{this.clip=saved;this.cooldown=delay;this.autonomous=auto;this.quiet=quiet;this.pending=pending;this.previousSocial=previousSocial;this.previousLife=previousLife;this.feedCooldown=feedCooldown;}
  }
  step(dt:number,blocked:boolean):Readonly<IdleMotionPose>{
    const d=Math.max(0,Math.min(.2,Number.isFinite(dt)?dt:0));
    this.feedCooldown=Math.max(0,this.feedCooldown-d);
    if(blocked){this.quiet=0;this.interrupt();}else this.quiet+=d;
    if(this.pending){this.pending.ttl-=d;if(this.pending.ttl<=0)this.pending=null;}
    if(this.clip){
      if(this.clip.release!==null){
        this.clip.release+=d;
        if(this.clip.release>=.24)this.clip=null;
      }else{
        this.clip.elapsed+=d;
        if(this.clip.elapsed>=definition(this.clip.id).duration){
          const finished=this.clip;this.clip=null;this.cooldown=(3.8+this.random()*4.5)*(this.context.lowPower?2.5:1);
          if(this.autonomous&&!this.demoControlled&&!this.pending&&finished.id==='lick'){this.queue('groom-face');this.cooldown=.15;}
          if(this.autonomous&&!this.demoControlled&&!this.pending&&isPlay(finished.id)){this.queue(finished.miss?'confused':'smug');this.cooldown=.15;}
          if(finished.id==='feed-eat')this.feedCooldown=30;
          if(this.autonomous&&!this.demoControlled&&!this.pending&&finished.id==='caught'){this.queue('innocent');this.cooldown=.15;}
          if(this.autonomous&&!this.demoControlled&&!this.pending&&finished.id==='work-break'&&this.companion.mode==='companion'){this.queue('keyboard-occupy',1,true);this.cooldown=.15;}
        }
      }
    }else if(!blocked&&this.autonomous){
      this.cooldown-=d;
      if(this.pending&&this.quiet>=.3){const next=this.pending;this.pending=null;this.play(next.id,next.side,next.miss??false);}
      else if(this.cooldown<=0&&!this.companion.focusing&&!this.demoControlled){
        const pool=IDLE_MOTIONS.filter(x=>!CONTEXT_ONLY.has(x.id)&&(!LONG_IDLE.has(x.id)||this.quiet>=10));
        const index=Math.min(pool.length-1,Math.max(0,Math.floor(this.random()*pool.length)));
        const id=pool[index].id;this.play(id,isPlay(id)?1:this.random()<.5?-1:1,isPlay(id)&&this.random()<.3);
      }
    }
    return this.sample();
  }
  sample():Readonly<IdleMotionPose>{
    const c=this.clip;if(!c)return IDLE_REST;
    const u=clamp(c.elapsed/definition(c.id).duration);
    const release=c.release===null?1:1-smooth(0,.24,c.release);
    const env=smooth(0,.25,u)*(1-smooth(.7,1,u))*release;
    const arc=Math.pow(Math.max(0,Math.sin(u*Math.PI)),.7)*release;
    const p:IdleMotionPose={...IDLE_REST,id:c.id,progress:u,exiting:c.release!==null,weight:env};
    switch(c.id){
      case 'head-tilt':p.headRoll=c.side*.19*env;break;
      case 'ear-twitch':{const flick=Math.sin(u*Math.PI*2)*.22*release;if(c.side<0)p.earLeft=flick;else p.earRight=flick;break;}
      case 'slow-blink':p.blink=blinkEnvelope(u)*release;break;
      case 'look-around':p.headYaw=c.side*.22*env;p.gazeX=c.side*.85;p.gazeWeight=env;break;
      case 'tail-wrap':p.tailWrap=env;p.headPitch=.035*env;break;
      case 'tail-watch':p.headYaw=.16*env;p.headPitch=.09*env;p.gazeX=.82;p.gazeWeight=env;p.tailSway=1.35*env;break;
      case 'stretch':p.stretch=env;p.headPitch=.14*env;p.blink=.82*env;break;
      case 'lick':p.lickReach=env;p.lickCycle=(1+Math.sin(c.elapsed*1000/140))*.5;p.headPitch=(.34+(p.lickCycle*2-1)*.09)*env;p.headRoll=-.12*env;p.blink=env;break;
      case 'yawn':p.yawn=arc;p.headPitch=-.30*arc;p.blink=arc;break;
    }
    const t=c.elapsed,wave=Math.sin(t*Math.PI*2);
    switch(c.id){
      case 'camera-groom':case 'groom-face':p.pawTarget='face';p.pawReach=env;p.pawX=.32+.07*Math.sin(t*7);p.pawY=.18+.29*Math.sin(t*7);p.headRoll=-.11*env;p.blink=.9*env;p.lickReach=env*(1-smooth(.22,.36,u));p.lickCycle=(1+Math.sin(t*9))*.5;break;
      case 'groom-body':p.headYaw=.36*c.side*env;p.headPitch=.45*env;p.headRoll=.22*c.side*env;p.mouthOpen=(.20+.18*Math.sin(t*9))*env;p.groomTongue=env;p.lickCycle=(1+Math.sin(t*9))*.5;p.blink=.62*env;p.lean=c.side*.25*env;break;
      case 'fur-shake':p.headRoll=Math.sin(t*34)*.17*env;p.headYaw=Math.sin(t*34-.7)*.16*env;p.lean=Math.sin(t*34-1.1)*.17*env;p.tailSway=2.2*env;p.earLeft=.12*Math.sin(t*34)*env;p.earRight=-p.earLeft;break;
      case 'tail-play':p.tailNear=env;p.pawTarget='tail';p.pawReach=env*(.45+.55*Math.max(0,Math.sin(t*7)));p.headYaw=.3*env;p.gazeX=.95;p.gazeY=.65;p.gazeWeight=env;p.tailSway=1.1*env;break;
      case 'side-eye':p.gazeX=c.side*.95;p.gazeWeight=arc;p.headYaw=c.side*.16*smooth(.25,.52,u)*(1-smooth(.72,1,u))*release;p.blink=.24*env;break;
      case 'bored':p.headPitch=.19*env;p.blink=.52*env;p.gazeX=-.65*c.side;p.gazeWeight=env;p.lift=-.38*env;break;
      case 'slack-off':p.headPitch=.22*env;p.lift=-.7*env;p.tuck=.55*env;p.blink=.38*env;break;
      case 'seek-petting':p.headPitch=-.2*env;p.lift=.2*env;p.pawTarget='beg';p.pawReach=env*(.65+.2*wave);p.glyph='heart';p.glyphAlpha=env*.7;break;
      case 'loaf':p.tuck=env;p.lift=-.20*env;p.blink=.28*env;break;
      case 'sneeze':{const a=Math.sin(Math.PI*u);p.headPitch=.38*a*Math.sin(t*12)*release;p.headRoll=.11*a*release;p.blink=arc;p.mouthOpen=arc*.55;p.glyph='sneeze';p.glyphAlpha=arc;break;}
      case 'shy':p.headYaw=c.side*.28*env;p.gazeX=c.side*.8;p.gazeWeight=env;p.blink=.58*env;p.blush=.8*env;p.tuck=.35*env;break;
      case 'blush':p.blush=env;p.smile=.55*env;p.blink=.35*env;break;
      case 'laugh':p.mouthOpen=env*(.55+.28*Math.sin(t*19));p.blink=.9*env;p.lift=.32*Math.sin(t*19)*env;p.blush=.7*env;p.smile=env;break;
      case 'smug':p.smile=env;p.blink=.46*env;p.headRoll=c.side*.16*env;p.gazeX=c.side*.45;p.gazeWeight=env;break;
      case 'confused':p.headRoll=c.side*.24*env;p.gazeX=Math.sin(t*4)*.65;p.gazeWeight=env;p.glyph='question';p.glyphAlpha=env;break;
      case 'rub-cursor':p.lean=c.side*.6*env;p.headRoll=c.side*.17*env;p.blink=.88*env;p.purr=.8*env;break;
      case 'purr':p.purr=env;p.blink=env;p.lift=.035*Math.sin(t*22)*env;p.blush=.55*env;break;
      case 'feed-eat':{
        const grip=smooth(.8,1.28,t)*(1-smooth(3.8,4.2,t))*release;
        const bite=(.5+.5*Math.cos((t-1.8)*Math.PI*2*1.55))*smooth(1.8,1.98,t)*(1-smooth(3.65,3.95,t))*release;
        const burp=smooth(3.95,4.14,t)*(1-smooth(4.35,4.8,t))*release;
        p.propPhase=t<.9?'feed-offer':t<1.8?'feed-hold':t<3.95?'feed-eat':t<4.8?'feed-burp':'return';
        p.playTarget='treat';p.playY=.95*(1-smooth(.12,.9,t));p.playAlpha=smooth(0,.2,t)*(1-smooth(3.6,3.95,t))*release;
        p.propScale=1-.72*smooth(1.8,3.8,t);p.propGrip=grip;
        p.pawTarget='hold';p.pawReach=grip;p.leftPawReach=grip;p.headPitch=.16*grip-.12*burp;
        p.gazeY=.7;p.gazeWeight=env;p.blink=.25*grip+.4*burp;p.mouthOpen=.38*bite+.28*burp;
        p.glyph=burp>.015?'burp':'crumb';p.glyphAlpha=Math.max(.85*burp,bite*.8);p.lift=.28*burp;p.smile=.55*burp;p.purr=.45*burp;
        break;}
      case 'feed-full':p.propPhase='feed-full';p.headYaw=Math.sin(t*16)*.30*env;p.headRoll=.09*env;p.blink=.62*env;p.tuck=.35*env;break;
      case 'object-push':{
        const push=smooth(2.05,2.85,t),fall=smooth(2.7,3.65,t);
        p.propPhase=t<1.1?'cup-watch':t<2.2?'cup-test':t<3.8?'object-push':'return';
        p.playTarget='cup';p.playX=.64+.64*push;p.playY=.12-.70*fall;
        p.playAlpha=smooth(0,.3,t)*(1-smooth(3.65,4.3,t))*release;p.propRotation=1.55*fall;
        p.pawTarget='play';p.pawReach=smooth(1.1,1.55,t)*(1-smooth(2.8,3.15,t))*release;p.pawX=.58+.50*push;p.pawY=.10;
        p.headYaw=.22*env;p.gazeX=.85;p.gazeY=.55+.25*fall;p.gazeWeight=env;p.headPitch=.13*fall*release;p.smile=.6*smooth(3.35,3.8,t)*(1-smooth(4.1,4.6,t))*release;
        break;}
      case 'caught':p.propPhase='caught';p.headRoll=-.13*env;p.headPitch=-.14*env;p.gazeX=-.7;p.gazeWeight=env;p.glyph='question';p.glyphAlpha=env*.72;p.tuck=.55*env;break;
      case 'innocent':p.propPhase='innocent';p.headYaw=-.20*env;p.gazeX=-.85;p.gazeWeight=env;p.smile=.65*env;p.blink=.38*env;break;
      case 'typing-record':p.glyph='crown';p.glyphAlpha=env;p.smile=.8*env;p.lift=.18*env;p.headPitch=-.08*env;p.tailSway=.8*env;break;
      case 'bond-celebrate':p.glyph='heart';p.glyphAlpha=env;p.smile=.9*env;p.blush=.5*env;p.blink=.55*env;p.lift=(.2+.13*wave)*env;p.purr=.5*env;p.tailSway=1.2*env;break;
      case 'work-break':p.glyph='break-note';p.glyphAlpha=env;p.pawTarget='beg';p.pawReach=(.6+.14*wave)*env;p.headRoll=.10*env;p.headPitch=-.09*env;p.smile=.45*env;break;
      case 'keyboard-occupy':p.glyph='clock';p.glyphAlpha=.85*env;p.pawTarget='keyboard';p.pawReach=p.leftPawReach=.94*env;p.lift=-.78*env;p.headPitch=.31*env;p.blink=.48*env;break;
      case 'focus':p.glyph='clock';p.glyphAlpha=.8*env;p.headPitch=.07*env;p.tuck=.2*env;p.blink=.18*env;break;
      case 'focus-complete':p.glyph='star';p.glyphAlpha=env;p.lift=(.22+.16*Math.max(0,Math.sin(t*9)))*env;p.smile=.9*env;p.blink=.45*env;p.tailSway=1.5*env;break;
      case 'self-type':p.glyph='note';p.glyphAlpha=env*.65;p.pawTarget='keyboard';p.pawReach=(.5+.5*Math.sin(t*11))*env;p.leftPawReach=(.5-.5*Math.sin(t*11))*env;p.gazeY=.75;p.gazeWeight=env;p.headPitch=.14*env;p.virtualTap=env>.5?(Math.sin(t*11)>0?'right':'left'):null;break;
      case 'greeting':p.glyph='heart';p.glyphAlpha=env;p.smile=env;p.pawTarget='beg';p.pawReach=(.6+.25*wave)*env;p.lift=.24*env;p.tailSway=1.5*env;break;
      case 'sulk':p.headYaw=.34*c.side*env;p.gazeX=.9*c.side;p.gazeWeight=env;p.tuck=.7*env;p.tailNear=.55*env;p.blink=.45*env;break;
      case 'anniversary':case 'christmas':p.playTarget='gift';p.playY=-.46;p.playAlpha=env;p.pawTarget='hold';p.pawReach=p.leftPawReach=env;p.propGrip=.7*env;p.smile=.8*env;p.glyph='heart';p.glyphAlpha=env;p.tailSway=env;break;
      case 'birthday':p.glyph='cake';p.glyphAlpha=env;p.smile=env;p.lift=(.16+.18*Math.max(0,Math.sin(t*9)))*env;p.tailSway=1.5*env;p.pawTarget='beg';p.pawReach=.55*env;break;
      case 'halloween':p.glyph='pumpkin';p.glyphAlpha=env;p.headRoll=.22*env;p.smile=.75*env;p.earLeft=.1*Math.sin(t*7)*env;p.gazeWeight=env;p.gazeX=.6;break;
      case 'lunar-new-year':p.glyph='lantern';p.glyphAlpha=env;p.smile=.9*env;p.pawTarget='beg';p.pawReach=p.leftPawReach=.65*env;p.lift=.15*env;p.headPitch=.10*Math.sin(t*8)*env;break;
      case 'winter-curl':p.tuck=.95*env;p.tailNear=.9*env;p.lift=-.72*env;p.headPitch=.28*env;p.blink=env;break;
      case 'late-night':p.glyph='moon';p.glyphAlpha=env;p.yawn=.65*arc;p.blink=.7*env;p.headPitch=.16*env;p.tuck=.35*env;break;
      case 'snowfall':p.snow=env;p.gazeWeight=env;p.gazeY=-.8;p.gazeX=.5*Math.sin(t*3);p.headPitch=-.14*env;p.pawTarget='beg';p.pawReach=.45*Math.max(0,Math.sin(t*5))*env;break;
      case 'low-battery':p.glyph='battery';p.glyphAlpha=env;p.headPitch=.23*env;p.lift=-.5*env;p.blink=.6*env;p.tuck=.6*env;break;
      case 'charging':p.playTarget='milk';p.playY=-.32;p.playAlpha=env;p.pawTarget='hold';p.pawReach=p.leftPawReach=env;p.propGrip=.75*env;p.mouthOpen=.2*Math.max(0,Math.sin(t*10))*env;p.smile=.65*env;p.glyph='heart';p.glyphAlpha=.6*env;break;
      case 'ai-working':p.virtualTap=env>.5?(Math.sin(t*10)>0?'right':'left'):null;p.glyph='ai-work';p.glyphAlpha=env;p.pawTarget='keyboard';p.pawReach=(.50+.50*Math.sin(t*10))*env;p.leftPawReach=(.50-.50*Math.sin(t*10))*env;p.gazeY=.75;p.gazeWeight=env;p.headPitch=.14*env;break;
      case 'ai-command':p.virtualTap=env>.5?'right':null;p.glyph='ai-command';p.glyphAlpha=env;p.pawTarget='keyboard';p.pawReach=arc;p.headPitch=.18*Math.sin(t*8)*env;p.smile=.25*env;break;
      case 'ai-wait':p.glyph='ai-wait';p.glyphAlpha=env;p.headRoll=.19*env;p.pawTarget='beg';p.pawReach=(.65+.20*wave)*env;p.gazeY=-.25;p.gazeWeight=env;break;
      case 'ai-done':p.glyph='ai-done';p.glyphAlpha=env;p.smile=.9*env;p.blink=.6*env;p.lift=(.17+.18*Math.max(0,Math.sin(t*12)))*env;p.tailSway=1.3*env;break;
      case 'ai-error':p.glyph='ai-error';p.glyphAlpha=env;p.headRoll=-.20*env;p.headYaw=.12*env;p.gazeX=-.6;p.gazeWeight=env;p.tuck=.4*env;break;
      case 'ai-interrupt':p.glyph='ai-stop';p.glyphAlpha=env;p.tuck=.65*env;p.headPitch=.16*env;p.blink=.3*env;break;
      case 'ai-multi':p.virtualTap=env>.5?(wave>0?'right':'left'):null;p.glyph='ai-multi';p.glyphAlpha=env;p.headYaw=.18*Math.sin(t*5)*env;p.gazeX=.65*Math.sin(t*5);p.gazeWeight=env;p.pawTarget='keyboard';p.pawReach=(.6+.4*wave)*env;p.leftPawReach=(.6-.4*wave)*env;break;
      case 'gift':case 'pet-note':case 'water-reminder':case 'coffee':{
        // 手動陪伴：伸爪接物、捧起展示、降下並收爪，共用 clip 計時。
        const hold=smooth(.12,.27,u)*(1-smooth(.73,.91,u))*release;
        const show=smooth(.25,.43,u)*(1-smooth(.68,.85,u));
        const finish=smooth(.56,.68,u)*(1-smooth(.78,.98,u))*release;
        p.propPhase=u<.84?c.id:'return';
        p.playTarget=c.id==='gift'?'gift':c.id==='pet-note'?'note':c.id==='water-reminder'?'water':'coffee';
        p.playY=-.77+(c.id==='pet-note'?.50:c.id==='gift'?.32:.39)*show;
        p.playAlpha=smooth(.08,.24,u)*(1-smooth(.83,.99,u))*release;
        p.pawTarget='hold';p.pawReach=hold;p.leftPawReach=hold;p.propGrip=.78*hold;
        p.headPitch=(.14*(1-show)-.06*show)*env;p.gazeWeight=env;p.gazeY=.52*(1-show);
        p.headRoll=(c.id==='pet-note'?.15:c.id==='water-reminder'?.07:.04)*c.side*env;
        p.smile=(c.id==='gift'?.8:.45)*show*release;p.blink=.20*show*release;
        p.blush=c.id==='gift'?.5*finish:0;p.tailSway=(c.id==='gift'?1.35:.35)*env;
        if(c.id==='gift'){p.glyph='heart';p.glyphAlpha=.8*finish;p.lift=.13*finish;}
        else if(c.id==='water-reminder'){p.headPitch-=.13*Math.sin(t*7)*finish;p.glyph='heart';p.glyphAlpha=.5*finish;}
        else if(c.id==='coffee'){p.purr=.35*finish;}
        break;}
      case 'firefly-chase':case 'light-chase':case 'prey-play':case 'prey-mouse':case 'prey-spider':{
        const q=smooth(.35,1.2,t),aim=smooth(1.1,1.8,t)*(1-smooth(2.55,3.15,t));
        const wiggle=smooth(1.8,2.05,t)*(1-smooth(2.4,2.65,t));
        const reach=smooth(2.55,2.95,t)*(1-smooth(3.15,3.75,t))*release;
        const result=smooth(3.2,3.5,t)*(1-smooth(4.25,4.8,t))*release;
        p.playTarget=c.id==='firefly-chase'?'firefly':c.id==='light-chase'?'light':c.id==='prey-mouse'?'mouse':c.id==='prey-spider'?'spider':'fish';
        p.playPhase=t<1.2?'watch':t<1.8?'aim':t<2.55?'wiggle':t<3.2?'pounce':t<4.35?(c.miss?'miss':'hit'):'return';
        p.playX=c.side*(.75+.20*Math.sin(t*4)*(1-q)+ (c.miss?1.0*smooth(2.65,3.1,t):0));
        p.playY=.15+(c.id==='prey-mouse'?.09:c.id==='prey-spider'?.045:.24)*Math.sin(t*(c.id==='prey-spider'?12:5))*(1-q);
        p.playAlpha=smooth(0,.35,t)*(1-smooth(c.miss?3.6:3.12,c.miss?4.5:3.55,t))*release;
        p.gazeX=c.side*.90;p.gazeY=.48;p.gazeWeight=Math.max(env,p.playAlpha);p.headYaw=c.side*.18*env;p.headPitch=.13*aim*release;p.lean=(c.side*.14*aim+Math.sin(t*18)*.23*wiggle)*release;p.lift=(-.33*aim+.30*reach)*release;
        p.tailSway=(.8*aim+1.2*wiggle)*release;p.pawTarget='play';p.pawReach=reach;p.pawX=.75*c.side;p.pawY=.15;
        p.glyph=c.miss?'question':'star';p.glyphAlpha=result;p.smile=c.miss?0:result;p.headRoll=c.miss?c.side*.13*result:0;
        break;}
    }
    return p;
  }
}

/** 捕獵的各階段由同一條完整玩耍時間軸取樣，不是六個獨立排程。 */
export const PLAY_PREVIEWS=[
  {id:'firefly-watch',name:'觀察螢火蟲',detail:'出現發光目標、注視移動光點',frames:50,miss:false},
  {id:'hunt-aim',name:'捕獵瞄準',detail:'壓低頭部並鎖定虛擬目標',frames:90,miss:false},
  {id:'hunt-wiggle',name:'扭屁股蓄力',detail:'軀幹與尾巴左右蓄力',frames:132,miss:false},
  {id:'hunt-pounce',name:'出爪撲抓',detail:'前爪伸向可達的虛擬目標',frames:180,miss:false},
  {id:'hunt-hit',name:'捕捉成功',detail:'目標消散、得意與星光',frames:216,miss:false},
  {id:'hunt-miss',name:'捕捉落空',detail:'目標飛離、疑惑並收爪',frames:216,miss:true},
] as const;
export type PlayPreviewId=typeof PLAY_PREVIEWS[number]['id'];
export function preparePlayPreview(c:IdleMotionController,id:PlayPreviewId):number{
  const def=PLAY_PREVIEWS.find(x=>x.id===id)!;c.play('firefly-chase',1,def.miss);return def.frames;
}

/** 餵食與推杯的階段直接取樣完整動作；不新增獨立計時器。 */
export const PROP_PREVIEWS=[
 {id:'feed-offer',name:'投餵魚乾',detail:'小魚乾從上方落到貓咪面前',motion:'feed-eat',frames:30},
 {id:'feed-hold',name:'捧食物',detail:'雙前爪接住魚乾',motion:'feed-eat',frames:85},
 {id:'feed-burp',name:'打嗝',detail:'啃食完成、輕彈及打嗝',motion:'feed-eat',frames:262},
 {id:'cup-watch',name:'觀察杯子',detail:'出現虛擬杯子、偷偷觀察',motion:'object-push',frames:45},
 {id:'cup-test',name:'試探物品',detail:'伸爪輕碰杯子',motion:'object-push',frames:97},
] as const;
export type PropPreviewId=typeof PROP_PREVIEWS[number]['id'];
export function preparePropPreview(c:IdleMotionController,id:PropPreviewId):number{const d=PROP_PREVIEWS.find(x=>x.id===id)!;c.play(d.motion);return d.frames;}

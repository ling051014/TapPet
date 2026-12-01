import {SleepPostureController,sleepBreathingShape,type SleepPostureId,type SleepPostureSample} from './sleepPosture.js';
import {blinkEnvelope} from './eyeClosure';
/** 共用睡眠、打字情緒及尾巴節拍；僅保留有界的匿名敲擊時間，不保存鍵碼。 */
export type LifePhase='awake'|'doze'|'sleep-enter'|'sleep'|'deep-sleep'|'wake';
export type LifeActivity='move'|'key'|'click'|'pet';
export interface LifePose {
  phase:LifePhase; idleSeconds:number; sleep:number; drowsy:number; cps:number; typing:number;
  sleepPosture:SleepPostureSample;
  annoyance:number; angry:boolean; anger:number; wakeGrump:boolean;
  thumpLift:number; thumpLash:number; impact:number; slamSerial:number; dreamTwitch:number;
  blink:number; blinkActive:boolean; startleWake:number; breath:number;
  drag:number;dragging:boolean;cometPhase:number;cometStrength:number;
}
export interface LifeGate {privacy:boolean;held:boolean;petting:boolean;tailBusy:boolean;keepAwake?:boolean;blinkBlocked?:boolean}
const clamp=(x:number)=>Math.max(0,Math.min(1,x));
const smooth=(x:number)=>{const u=clamp(x);return u*u*(3-2*u);};
const approach=(x:number,to:number,rate:number,dt:number)=>{
  const v=x+(to-x)*(1-Math.exp(-rate*dt));return Math.abs(v-to)<.001?to:v;
};
const OPEN:LifeGate={privacy:false,held:false,petting:false,tailBusy:false};
export class LifeMotionController {
  private time=0;
  private delay=28;
  private idle=0;
  private sleep=0;
  private drowsy=0;
  private deepTime=0;
  private nextDream=9;
  private dreamElapsed=-1;
  private dreamTwitch=0;
  private stamps:number[]=[];
  private typing=0;
  private annoyance=0;
  private angry=false;
  private anger=0;
  private lastPoke=-100;
  private angrySince=-100;
  private grumpUntil=-100;
  private phase:LifePhase='awake';
  private thumpPhase=0;
  private lift=0;
  private lash=0;
  private impact=0;
  private serial=0;
  private breathPhase=0;
  private dragging=false;private dragWeight=0;private cometPhase=0;private cometStrength=0;private cometEnabled=false;private cometEngaged=false;
  setDragging(active:boolean){this.dragging=active;if(active)this.activity('move');}
  setCometEnabled(enabled:boolean){this.cometEnabled=enabled;if(!enabled){this.cometStrength=0;this.cometEngaged=false;}}
  /** 系統休眠 / 重新取得輸入時，清除短期刺激而不重播舊事件。 */
  clearTransient(){this.stamps=[];this.typing=0;this.dragging=false;this.dragWeight=0;this.cometStrength=0;this.cometEngaged=false;this.clearEmotion();}
  private blinkWait=2.8;
  private blinkElapsed=-1;
  private wakeElapsed=-1;
  private readonly sleepPosture:SleepPostureController;
  private snapshotRandom=false;
  constructor(private readonly random:()=>number=Math.random){this.sleepPosture=new SleepPostureController(()=>this.nextRandom());}
  private nextRandom():number{return this.snapshotRandom ? .5 : this.random();}
  /** 圖鑑使用共同亂數基準；正常播放仍維持自然隨機眨眼與睡姿。 */
  setSnapshotRandom(active:boolean):void{this.snapshotRandom=active;}
  /** 預覽刺激從同一相對時鐘開始，避免不同歷史時間影響敲鍵邊界。 */
  resetForPreview():void{this.time=0;this.reset();}
  setSleepDelay(seconds:number):void{
    this.delay=seconds===0?Infinity:Math.max(10,Math.min(600,Number.isFinite(seconds)?seconds:28));
  }
  reset():void{
    this.sleepPosture.reset();
    this.idle=this.sleep=this.drowsy=this.deepTime=this.typing=this.annoyance=this.anger=0;
    this.nextDream=9;this.dreamElapsed=-1;this.dreamTwitch=0;
    this.stamps=[];this.angry=false;this.lastPoke=this.angrySince=this.grumpUntil=-100;
    this.phase='awake';this.thumpPhase=this.lift=this.lash=this.impact=0;
    this.blinkWait=2.8;this.blinkElapsed=this.wakeElapsed=-1;this.breathPhase=0;this.dragging=false;this.dragWeight=0;this.cometPhase=this.cometStrength=0;this.cometEngaged=false;
  }
  /** Transfer the incoming actor's animation clock, preserving settings and event serial. */
  adoptHandoverActor(other:LifeMotionController):void{
    this.sleepPosture.adopt(other.sleepPosture);
    this.idle=other.idle;this.sleep=other.sleep;this.drowsy=other.drowsy;this.deepTime=other.deepTime;
    this.phase=other.phase;this.breathPhase=other.breathPhase;this.blinkWait=other.blinkWait;this.blinkElapsed=other.blinkElapsed;
    this.wakeElapsed=other.wakeElapsed;this.nextDream=other.nextDream;this.dreamElapsed=other.dreamElapsed;this.dreamTwitch=other.dreamTwitch;
    this.stamps=[];this.typing=other.typing;this.clearEmotion();
    this.dragging=false;this.dragWeight=other.dragWeight;this.cometEngaged=false;this.cometStrength=0;
  }
  clearEmotion():void{this.annoyance=this.anger=0;this.angry=false;this.grumpUntil=-100;this.thumpPhase=this.lift=this.lash=this.impact=0;}
  activity(kind:LifeActivity):void{
    if(this.cometEnabled)this.cometEngaged=true;
    // 只有明確敲鍵或點擊吵醒熟睡，微小移動及撫摸不是起床氣。
    if((kind==='key'||kind==='click')&&this.phase==='deep-sleep'){
      this.annoyance=Math.max(this.annoyance,.78);this.lastPoke=this.time;this.grumpUntil=this.time+3.2;
      this.wakeElapsed=0;
    }
    this.idle=0;this.deepTime=0;
    if(this.sleep>.001||this.drowsy>.001)this.phase='wake';
  }
  keyStroke(repeat=false):void{
    this.activity('key');if(repeat)return;
    this.stamps.push(this.time);if(this.stamps.length>32)this.stamps.shift();
    if(this.stamps.length>=4&&this.time-this.stamps[this.stamps.length-4]<=.18){this.annoyance=clamp(this.annoyance+.32);this.lastPoke=this.time;}
  }
  step(dt:number,gate:LifeGate=OPEN):LifePose{
    const d=Math.max(0,Math.min(.2,Number.isFinite(dt)?dt:0));this.time+=d;
    if(gate.privacy){const phase=this.breathPhase,dragging=this.dragging,weight=this.dragWeight;this.reset();this.breathPhase=(phase+2.1*d)%(Math.PI*2);this.dragging=dragging;this.dragWeight=approach(weight,Number(dragging),dragging?10:8,d);return this.sample();}
    if(gate.held||gate.petting||gate.keepAwake||this.dragging)this.idle=0;else this.idle+=d;
    this.dragWeight=approach(this.dragWeight,Number(this.dragging),this.dragging?10:8,d);
    const cometTarget=this.cometEnabled&&this.cometEngaged&&this.idle<1.8?clamp((1-this.idle/1.8)*(.35+this.typing*.65)):0;
    this.cometStrength=approach(this.cometStrength,cometTarget,7,d);
    if(this.cometStrength>.001)this.cometPhase=(this.cometPhase+d*(.42+.85*this.typing))%1;
    const into=this.idle-this.delay;
    const wantsSleep=into>=0&&!gate.held&&!gate.petting&&!gate.keepAwake;
    const target=wantsSleep?smooth((into-.8)/2.5):0;
    if(this.wakeElapsed>=0){this.wakeElapsed+=d;if(this.wakeElapsed>=.72||wantsSleep)this.wakeElapsed=-1;}
    // 驚醒只由熟睡的明確輸入觸發，正常喚醒仍使用原本緩慢曲線。
    this.sleep=approach(this.sleep,target,target>this.sleep?5.5:this.wakeElapsed>=0?12:5.2,d);
    this.drowsy=approach(this.drowsy,wantsSleep?1:0,wantsSleep?5:12,d);
    if(this.sleep>=.98&&wantsSleep)this.deepTime+=d;else this.deepTime=0;
    this.phase=wantsSleep?(into<.8?'doze':this.sleep<.98?'sleep-enter':this.deepTime>=8?'deep-sleep':'sleep'):
      this.sleep>.001||this.drowsy>.001?'wake':'awake';
    // 保留單一睡眠生命週期；換姿不重設 idle、deepTime、呼吸或睡夢。
    this.sleepPosture.step(d,wantsSleep,this.sleep);
    if(this.phase==='deep-sleep'){
      if(this.deepTime>=this.nextDream&&this.dreamElapsed<0){this.dreamElapsed=0;this.nextDream=this.deepTime+9+clamp(this.nextRandom())*5;}
      if(this.dreamElapsed>=0){this.dreamElapsed+=d;const u=this.dreamElapsed/.75;this.dreamTwitch=u>=1?0:Math.sin(u*Math.PI)*Math.sin(this.dreamElapsed*24);if(u>=1)this.dreamElapsed=-1;}
    }else{this.dreamElapsed=-1;this.dreamTwitch=0;this.nextDream=9;}
    // 自然眨眼共用同一時計；其他需要閉眼的動作接管眼皮。
    if(this.phase!=='awake'||gate.petting||gate.blinkBlocked){
      this.blinkElapsed=-1;this.blinkWait=Math.max(.55,this.blinkWait);
    }else if(this.blinkElapsed>=0){
      this.blinkElapsed+=d;
      if(this.blinkElapsed>=.20){this.blinkElapsed=-1;this.blinkWait=2.8+clamp(this.nextRandom())*3.6;}
    }else{
      this.blinkWait-=d;
      if(this.blinkWait<=0){this.blinkElapsed=0;this.blinkWait=0;}
    }
    this.breathPhase=(this.breathPhase+(2.1-.85*this.sleep)*d)%(Math.PI*2);
    // 時戳依時間排序，移除過期前綴而不在每幀配置新陣列。
    let expired=0;while(expired<this.stamps.length&&this.time-this.stamps[expired]>=1)expired++;
    if(expired)this.stamps.splice(0,expired);
    const cps=this.stamps.length;this.typing=approach(this.typing,clamp(cps/7.5),9,d);
    if(wantsSleep){this.clearEmotion();}
    else {
      if(gate.petting){this.annoyance=clamp(this.annoyance-1.1*d);this.grumpUntil=-100;}
      else if(cps>8.5){this.annoyance=clamp(this.annoyance+(cps-8.5)*.055*d);this.lastPoke=this.time;}
      else if(this.angry&&cps>=4)this.lastPoke=this.time;
      else if(this.time-this.lastPoke>2.2)this.annoyance=clamp(this.annoyance-.15*d);
      if(!this.angry&&this.annoyance>=.62){this.angry=true;this.angrySince=this.time;this.thumpPhase=0;}
      if(this.angry&&this.annoyance<.26&&(gate.petting||this.time-this.angrySince>3.2))this.angry=false;
      this.anger=approach(this.anger,this.angry?1:this.annoyance*.35,12,d);
    }
    this.impact=approach(this.impact,0,16,d);
    let lift=0,lash=0;
    if(this.angry&&!gate.tailBusy&&!gate.petting&&!wantsSleep){
      const before=this.thumpPhase;this.thumpPhase+=d*2.55;
      const beat=Math.floor(this.thumpPhase),u=this.thumpPhase-beat;
      if(beat%4!==3){lift=u<.58?smooth(u/.58):u<.72?1-((u-.58)/.14)**2:0;}
      lash=Math.sin(this.thumpPhase*Math.PI*.5);
      for(let b=Math.floor(before);b<=beat;b++)if(b%4!==3&&before<b+.72&&this.thumpPhase>=b+.72){this.serial++;this.impact=1;}
    }else if(gate.tailBusy||gate.petting){this.thumpPhase=0;this.impact=0;}
    this.lift=approach(this.lift,lift,38,d);this.lash=approach(this.lash,lash,18,d);
    return this.sample();
  }
  sample():LifePose{const u=this.wakeElapsed<0?1:this.wakeElapsed/.72;const startleWake=this.wakeElapsed<0?0:smooth(u/.23)*(1-smooth((u-.23)/.77));const blink=this.blinkElapsed<0?0:blinkEnvelope(this.blinkElapsed/.20);const breath=Math.sin(this.breathPhase)*(1-this.sleep+this.sleep*(this.phase==='deep-sleep'?.48:.75)),posture=this.sleepPosture.sample();return {sleepPosture:this.sleep>.001?{...posture,shape:sleepBreathingShape(posture.shape,breath)}:posture,drag:this.dragWeight,dragging:this.dragging,cometPhase:this.cometPhase,cometStrength:this.cometStrength,breath,blink,blinkActive:this.phase==='awake'&&(this.blinkElapsed>=0||this.blinkWait<=.12),startleWake,phase:this.phase,idleSeconds:this.idle,sleep:this.sleep,drowsy:this.drowsy,cps:this.stamps.length,typing:this.typing,annoyance:this.annoyance,angry:this.angry,anger:this.anger,wakeGrump:this.time<this.grumpUntil,thumpLift:this.lift,thumpLash:this.lash,impact:this.impact,slamSerial:this.serial,dreamTwitch:this.dreamTwitch};}
  /** 僅供離屏圖鑑：自然眨眼起始相位。 */
  seekBlinkForPreview():void{this.blinkElapsed=0;this.blinkWait=0;}
  seekSleepPostureForPreview(id:SleepPostureId):void{this.sleepPosture.seek(id);}
  requestSleepPostureForDemo(id:SleepPostureId):void{if(this.sleep>=.98)this.sleepPosture.request(id);}
  /** 僅供離屏圖鑑 / 測試：以相同狀態機走過安靜等待，不另寫動畫。 */
  seekIdleForPreview(secondsAfterDelay=0):void{this.reset();if(!Number.isFinite(this.delay))this.delay=28;this.idle=this.delay+secondsAfterDelay;}
}
export const LIFE_PREVIEWS=[
  {id:'keyboard-comet',name:'鍵盤追光',detail:'獨立於鍵帽按下色的活動追光'},
  {id:'scruff-reaction',name:'拎起移動',detail:'獨立懸空姿態、四腳及尾巴垂下，放開坐定後恢復鍵鼠'},
  {id:'breathing',name:'自然呼吸',detail:'清醒至深睡沿用同一呼吸相位，連續調整振幅'},
  {id:'blink',name:'自然眨眼',detail:'清醒時共用的快速閉眼再睜開'},
  {id:'doze',name:'犯睏',detail:'眼皮逐漸下垂、準備睡眠'},
  {id:'sleep-enter',name:'準備入睡',detail:'頭部、四肢及尾巴逐漸收攏'},
  {id:'deep-sleep',name:'熟睡',detail:'低幅呼吸、持續睡眠與自動調整睡姿'},
  {id:'sleep-loaf',name:'香箱睡',detail:'四腳收於胸腹下，頭部放鬆'},
  {id:'sleep-prone',name:'趴睡',detail:'下巴貼近前掌，胸腹自然伏低'},
  {id:'sleep-curl',name:'蜷縮睡',detail:'脊柱彎曲、前後腳收攏、尾巴環繞'},
  {id:'sleep-side',name:'側睡',detail:'側身落定，四腳彎曲放鬆'},
  {id:'sleep-face',name:'遮臉睡',detail:'一隻前爪輕搭臉頰，保持閉眼'},
  {id:'sleep-stretch',name:'伸展睡',detail:'側躺並伸展前後腳，尾巴放鬆'},
  {id:'sleep-belly',name:'仰睡',detail:'腹部朝上，四腳自然微彎'},
  {id:'sleep-turn',name:'睡夢翻身',detail:'收爪、轉移重心、側身翻轉後落定，不醒來'},
  {id:'sleep-twitch',name:'睡夢抽動',detail:'熟睡中短暫抽動前爪，保持睡姿'},
  {id:'wake',name:'喚醒',detail:'從睡姿平滑抬頭、睜眼'},
  {id:'startle-wake',name:'突然驚醒',detail:'熟睡被明確鍵鼠輸入打斷，快速抬頭及回穩'},
  {id:'wake-grump',name:'起床氣',detail:'熟睡被明確輸入打斷後飛機耳'},
  {id:'typing-fast',name:'快速打字',detail:'敲擊及尾巴隨按鍵頻率加速'},
  {id:'typing-mash',name:'狂敲鍵盤',detail:'短時間爆發輸入累積煩躁'},
  {id:'typing-annoy',name:'持續高速煩躁',detail:'持續有效敲鍵逐步累積煩躁'},
  {id:'annoyed',name:'不耐煩',detail:'生氣門檻之前的微幅壓耳與甩尾'},
  {id:'airplane-ears',name:'飛機耳',detail:'情緒升高後雙耳壓低，沿共用強度變化'},
  {id:'tail-lash',name:'甩尾',detail:'煩躁時尾巴連續擺動，尾巴按鍵優先'},
  {id:'angry',name:'生氣 / 飛機耳',detail:'煩躁跨過門檻後壓低耳朵與瞇眼'},
  {id:'desk-thump',name:'尾巴捶桌',detail:'三拍抬尾、落下、回彈與休止'},
  {id:'thump-fx',name:'捶桌震動與煙塵',detail:'尾巴落桌時星芒及煙塵依共用衝擊強度淡出'},
  {id:'calm-down',name:'消氣',detail:'摸頭或冷卻後情緒逐漸恢復'},
] as const;
export type LifePreviewId=typeof LIFE_PREVIEWS[number]['id'];
/** 回傳圖鑑取樣前須由渲染器執行的真實幀數；兩模式採相同刺激與取樣。 */
export function prepareLifePreview(c:LifeMotionController,id:LifePreviewId|'sleep'):number{
  c.resetForPreview();const advance=(n:number,gate:LifeGate=OPEN)=>{for(let i=0;i<n;i++)c.step(1/60,gate);};
  if(id==='keyboard-comet'){c.setCometEnabled(true);c.keyStroke();return 18;}
  if(id==='scruff-reaction'){c.setDragging(true);return 35;}
  if(id==='breathing')return 45;
  if(id==='blink'){c.seekBlinkForPreview();return 5;}
  if(id==='doze'){c.seekIdleForPreview();return 30;}
  if(id==='sleep-enter'){c.seekIdleForPreview();return 115;}
  if(id==='sleep'){c.seekIdleForPreview(5);c.seekSleepPostureForPreview('prone');return 180;}
  if(id==='sleep-loaf'||id==='sleep-prone'||id==='sleep-curl'||id==='sleep-side'||id==='sleep-face'||id==='sleep-stretch'||id==='sleep-belly'||id==='sleep-turn'){
    c.seekIdleForPreview(5);advance(180);
    if(id==='sleep-turn'){c.seekSleepPostureForPreview('side');c.requestSleepPostureForDemo('belly');return 75;}
    c.seekSleepPostureForPreview(id.slice(6) as SleepPostureId);return 45;
  }
  if(id==='deep-sleep'||id==='sleep-twitch'||id==='wake'||id==='wake-grump'||id==='startle-wake'){
    c.seekIdleForPreview(5);advance(600);
    if(id==='deep-sleep')return 45;
    if(id==='sleep-twitch'){for(let i=0;i<180&&c.sample().dreamTwitch===0;i++)advance(1);if(c.sample().dreamTwitch===0)throw Error('睡夢抽動預覽未觸發');return 13;}
    c.activity(id==='wake'?'move':'click');return id==='wake'?8:id==='startle-wake'?10:18;
  }
  if(id==='typing-fast'){for(let i=0;i<7;i++){c.keyStroke();advance(8);}return 10;}
  if(id==='annoyed'){for(let i=0;i<4;i++){c.keyStroke();advance(2);}return 10;}
  if(id==='typing-annoy'){for(let i=0;i<90;i++){c.keyStroke();advance(5);}return 12;}
  for(let i=0;i<6;i++){c.keyStroke();advance(2);}
  if(id==='typing-mash')return 12;
  if(id==='thump-fx')return 16;
  advance(35);
  if(id==='angry'||id==='airplane-ears')return 12;
  if(id==='tail-lash')return 14;
  if(id==='desk-thump')return 10;
  advance(45,{...OPEN,petting:true});return 12;
}

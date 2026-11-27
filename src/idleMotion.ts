/** 共用自主動作時鐘與姿態通道。渲染器只能消費姿態，不自行抽選動作。 */
export const IDLE_MOTIONS = [
  {id:'head-tilt',name:'歪頭',detail:'頭部緩慢側傾再回正',duration:1.9,frames:57},
  {id:'ear-twitch',name:'抖耳',detail:'單耳短促擺動',duration:.46,frames:7},
  {id:'slow-blink',name:'慢眨眼',detail:'柔和閉眼與睜眼',duration:1.45,frames:43},
  {id:'look-around',name:'環顧四周',detail:'頭部與視線轉向再回中位',duration:2.1,frames:63},
  {id:'tail-watch',name:'看尾巴',detail:'轉頭望向尾尖、尾巴輕擺',duration:1.1,frames:33},
  {id:'stretch',name:'伸懶腰',detail:'軀幹與雙前爪連續伸展',duration:2.4,frames:65},
  {id:'lick',name:'舔爪',detail:'低頭抬爪、舌頭與爪同步',duration:3.2,frames:75},
  {id:'yawn',name:'打哈欠',detail:'抬頭、閉眼、張嘴再放鬆',duration:1.9,frames:52},
] as const;
export type IdleMotionId = typeof IDLE_MOTIONS[number]['id'];
type Clip = {id:IdleMotionId;side:-1|1;elapsed:number;release:number|null};
export type IdleMotionPose = {
  id:IdleMotionId|null; progress:number; exiting:boolean; weight:number;
  stretch:number; lickReach:number; lickCycle:number; yawn:number; blink:number;
  headRoll:number; headPitch:number; headYaw:number; gazeX:number; gazeWeight:number;
  earLeft:number; earRight:number; tailSway:number;
};
export const IDLE_REST: Readonly<IdleMotionPose> = Object.freeze({
  id:null,progress:0,exiting:false,weight:0,stretch:0,lickReach:0,lickCycle:0,yawn:0,blink:0,
  headRoll:0,headPitch:0,headYaw:0,gazeX:0,gazeWeight:0,earLeft:0,earRight:0,tailSway:0,
});
const clamp=(v:number)=>Math.max(0,Math.min(1,v));
const smooth=(a:number,b:number,v:number)=>{const u=clamp((v-a)/(b-a));return u*u*(3-2*u);};
const definition=(id:IdleMotionId)=>IDLE_MOTIONS.find(x=>x.id===id)!;
export function idlePreviewFrames(id:IdleMotionId):number{return definition(id).frames;}
export class IdleMotionController {
  private clip:Clip|null=null;
  private cooldown=4.5;
  private autonomous=true;
  constructor(private readonly random:()=>number=Math.random){}
  get active():boolean{return this.clip!==null;}
  reset(autonomous=true):void{this.clip=null;this.cooldown=4.5;this.autonomous=autonomous;}
  play(id:IdleMotionId,side:-1|1=1):void{this.clip={id,side,elapsed:0,release:null};}
  interrupt(immediate=false):void{
    this.cooldown=Math.max(this.cooldown,4.5);
    if(immediate)this.clip=null;
    else if(this.clip&&this.clip.release===null)this.clip.release=0;
  }
  // 同步的渲染器重建可能呼叫 wake/clear；只保護這段設定操作，不能跨 async 或隱私閘門。
  preserveDuring<T>(operation:()=>T):T{
    const saved=this.clip?{...this.clip}:null,delay=this.cooldown,auto=this.autonomous;
    try{return operation();}finally{this.clip=saved;this.cooldown=delay;this.autonomous=auto;}
  }
  step(dt:number,blocked:boolean):Readonly<IdleMotionPose>{
    const d=Math.max(0,Math.min(.2,Number.isFinite(dt)?dt:0));
    if(blocked)this.interrupt();
    if(this.clip){
      if(this.clip.release!==null){
        this.clip.release+=d;
        if(this.clip.release>=.24)this.clip=null;
      }else{
        this.clip.elapsed+=d;
        if(this.clip.elapsed>=definition(this.clip.id).duration){this.clip=null;this.cooldown=3.8+this.random()*4.5;}
      }
    }else if(!blocked&&this.autonomous){
      this.cooldown-=d;
      if(this.cooldown<=0){
        const index=Math.min(IDLE_MOTIONS.length-1,Math.max(0,Math.floor(this.random()*IDLE_MOTIONS.length)));
        this.play(IDLE_MOTIONS[index].id,this.random()<.5?-1:1);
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
      case 'slow-blink':p.blink=arc;break;
      case 'look-around':p.headYaw=c.side*.22*env;p.gazeX=c.side*.85;p.gazeWeight=env;break;
      case 'tail-watch':p.headYaw=.16*env;p.headPitch=.09*env;p.gazeX=.82;p.gazeWeight=env;p.tailSway=1.35*env;break;
      case 'stretch':p.stretch=env;p.headPitch=-.18*env;p.blink=.82*env;break;
      case 'lick':p.lickReach=env;p.lickCycle=(1+Math.sin(c.elapsed*1000/140))*.5;p.headPitch=(.34+(p.lickCycle*2-1)*.09)*env;p.headRoll=-.12*env;p.blink=env;break;
      case 'yawn':p.yawn=arc;p.headPitch=-.30*arc;p.blink=arc;break;
    }
    return p;
  }
}

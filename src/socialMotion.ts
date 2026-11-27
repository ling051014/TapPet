/** TapPet 共用受驚及親密動態。獨立實作；不使用 TYPINCAT 私有素材。 */
export type SocialTarget='head'|'body'|'chin'|'nose'|'tail'|null;
type Kind='fright'|'happy'|'chin'|'nose'|'tail'|'knead'|'blink';
type Point={x:number;y:number};
type Cursor=Point&{t:number;region:SocialTarget};
type Tap=Cursor&{raw:Point|null};
type Clip={kind:Kind;t:number;release:number|null};
export type SocialPhase='startle'|'puff-up'|'alert'|'relax'|'happy'|'chin-scratch'|'nose-boop'|'tail-poke'|'knead'|'blink-reply'|null;
export type SocialPose={phase:SocialPhase;progress:number;active:boolean;startle:number;puff:number;alert:number;joy:number;chin:number;nose:number;tailRetract:number;knead:number;kneadLeft:number;kneadRight:number;blink:number};
export type SocialGate={privacy:boolean;held:boolean;sleeping:boolean};
export const SOCIAL_PREVIEWS=[
  {
    "id": "startle",
    "name": "受驚",
    "detail": "突然靠近時縮身、睜大眼睛",
    "kind": "fright",
    "time": 0.18
  },
  {
    "id": "puff-up",
    "name": "炸毛",
    "detail": "身體輪廓與尾巴蓬起、拱身警戒",
    "kind": "fright",
    "time": 0.85
  },
  {
    "id": "alert",
    "name": "警戒",
    "detail": "維持緊張注視，再逐漸放鬆",
    "kind": "fright",
    "time": 1.8
  },
  {
    "id": "happy",
    "name": "開心",
    "detail": "撫摸後放鬆眼睛、輕微抬頭",
    "kind": "happy",
    "time": 0.65
  },
  {
    "id": "chin-scratch",
    "name": "摸下巴",
    "detail": "抬起下巴、瞇眼享受撫摸",
    "kind": "chin",
    "time": 0.75
  },
  {
    "id": "nose-boop",
    "name": "碰鼻子",
    "detail": "鼻口附近短按後縮頭、回正",
    "kind": "nose",
    "time": 0.26
  },
  {
    "id": "tail-poke",
    "name": "碰尾巴",
    "detail": "尾巴縮回、側眼回望",
    "kind": "tail",
    "time": 0.56
  },
  {
    "id": "knead",
    "name": "踩奶",
    "detail": "雙前爪交替揉按、自然收回",
    "kind": "knead",
    "time": 1.3
  },
  {id:'blink-reply',name:'回應慢眨眼',detail:'頭部兩次短按後先停頓，再慢眨眼回應',kind:'blink',time:0.92}
] as const;
export type SocialPreviewId=typeof SOCIAL_PREVIEWS[number]['id'];
export const SOCIAL_REST:Readonly<SocialPose>=Object.freeze({"phase":null,"progress":0,"active":false,"startle":0,"puff":0,"alert":0,"joy":0,"chin":0,"nose":0,"tailRetract":0,"knead":0,"kneadLeft":0,"kneadRight":0,blink:0});
const REST=SOCIAL_REST;
const dur:Record<Kind,number>={"fright":3.6,"happy":1.45,"chin":1.65,"nose":0.8,"tail":1.2,"knead":2.8,blink:1.8};
const clamp=(x:number)=>Math.max(0,Math.min(1,x));
const smooth=(x:number)=>{const u=clamp(x);return u*u*(3-2*u);};
export class SocialMotionController {
  private clip:Clip|null=null;
  cooldown=0;
  joy=0;
  private prev:Cursor|null=null;
  private direction:Point|null=null;
  strokes=0;
  travel=0;
  petCooldown=0;
  private candidate:Tap|null=null;
  private raw:Point|null=null;
  private target:SocialTarget=null;
  private pointerHeld=false;
  private headTap:Point&{t:number}|null=null;
  get active(){return this.clip!==null||this.joy>.01;}
  reset(){this.clip=null;this.cooldown=0;this.joy=0;this.petCooldown=0;this.resetPointer();}
  resetPointer(){this.prev=null;this.direction=null;this.strokes=0;this.travel=0;this.candidate=null;this.raw=null;this.target=null;this.pointerHeld=false;this.headTap=null;}
  interrupt(){if(this.clip&&this.clip.release===null)this.clip.release=0;this.cancelTap();}
  play(kind:Kind){this.clip={kind,t:0,release:null};if(kind==='fright')this.cooldown=6;if(kind==='happy'||kind==='chin'||kind==='knead')this.joy=Math.max(this.joy,.85);}
  observe(x:number,y:number,region:SocialTarget,now:number,allowed:boolean){
    if(!allowed||!Number.isFinite(x)||!Number.isFinite(y)||!Number.isFinite(now)){this.resetPointer();return;}
    this.target=region;
    const prev=this.prev;this.prev={x,y,t:now,region};
    if(this.candidate&&(Math.hypot(x-this.candidate.x,y-this.candidate.y)>.018||region!==this.candidate.region)){this.cancelTap();this.headTap=null;}
    if(!prev||this.pointerHeld)return;
    const dt=(now-prev.t)/1000,dx=x-prev.x,dy=y-prev.y,dist=Math.hypot(dx,dy);
    if(dt<=0||dt>.32){this.direction=null;this.strokes=0;this.travel=0;return;}
    if(this.cooldown<=0&&this.joy<.15&&!this.clip&&!prev.region&&region&&region!=='tail'&&dt<=.12&&dist>.20){this.play('fright');return;}
    if(!region||region!==prev.region||region==='nose'||region==='tail'){this.direction=null;this.strokes=0;this.travel=0;return;}
    if(dist<.002)return;
    if(dist>.085){this.direction=null;this.strokes=0;this.travel=0;return;}
    const dir={x:dx/dist,y:dy/dist};
    if(this.direction&&dir.x*this.direction.x+dir.y*this.direction.y<-.20)this.strokes++;
    this.direction=dir;
    if(this.strokes<2)return;
    this.travel+=dist;
    if(this.clip?.kind==='fright')return;
    this.joy=Math.max(this.joy,.9);
    if(this.petCooldown<=0&&this.travel>=.18){this.play('knead');this.travel=0;this.petCooldown=3.5;}
    else if(this.petCooldown<=0&&region==='chin'&&this.clip?.kind!=='knead'){this.play('chin');this.petCooldown=.7;}
    else if(this.petCooldown<=0&&!this.clip){this.play('happy');this.petCooldown=.7;}
  }
  rawMove(x:number,y:number){
    if(!Number.isFinite(x)||!Number.isFinite(y))return;
    this.raw={x,y};
    if(this.candidate?.raw&&Math.hypot(x-this.candidate.raw.x,y-this.candidate.raw.y)>.004){this.cancelTap();this.headTap=null;}
  }
  press(now:number){
    this.pointerHeld=true;
    if((this.target==='nose'||this.target==='tail'||this.target==='head')&&this.prev)this.candidate={region:this.target,x:this.prev.x,y:this.prev.y,t:now,raw:this.raw?{...this.raw}:null};
    else this.cancelTap();
  }
  cancelTap(){this.candidate=null;}
  finishPointer(){this.pointerHeld=false;this.cancelTap();this.headTap=null;}
  cancelHeadTap(){this.headTap=null;}
  release(now:number,allowed:boolean){
    const c=this.candidate;this.pointerHeld=false;this.cancelTap();
    if(!c||!allowed||now<c.t||now-c.t>350||this.target!==c.region)return false;
    return this.tap(allowed,now);
  }
  tap(allowed:boolean,now=performance.now()){
    if(!allowed||this.petCooldown>0||this.clip?.kind==='fright'){this.headTap=null;return false;}
    if(this.target==='head'&&this.prev){
      const first=this.headTap;this.headTap={x:this.prev.x,y:this.prev.y,t:now};
      if(first&&now-first.t>=40&&now-first.t<=420&&Math.hypot(first.x-this.prev.x,first.y-this.prev.y)<=.035){
        this.headTap=null;this.play('blink');this.petCooldown=2;return true;
      }
      return false;
    }
    this.headTap=null;
    if(this.target==='nose'){this.play('nose');this.petCooldown=.8;return true;}
    if(this.target==='tail'){this.play('tail');this.petCooldown=1.2;return true;}
    return false;
  }
  step(dt:number,gate:SocialGate){
    const d=Math.max(0,Math.min(.2,Number.isFinite(dt)?dt:0));
    if(gate.privacy){this.reset();return this.sample();}
    this.cooldown=Math.max(0,this.cooldown-d);this.petCooldown=Math.max(0,this.petCooldown-d);
    if(gate.held||gate.sleeping){if(gate.sleeping)this.headTap=null;if(this.clip&&this.clip.release===null)this.clip.release=0;this.joy*=Math.exp(-12*d);}
    else this.joy*=Math.exp(-.85*d);
    if(this.clip){
      if(this.clip.release!==null){this.clip.release+=d;if(this.clip.release>=.24)this.clip=null;}
      else{this.clip.t+=d;if(this.clip.t>=dur[this.clip.kind])this.clip=null;}
    }
    return this.sample();
  }
  sample():SocialPose{
    const p:SocialPose={...REST,joy:this.joy};const c=this.clip;if(!c)return p;
    const t=c.t,u=clamp(t/dur[c.kind]),release=c.release===null?1:1-smooth(c.release/.24);
    const env=smooth(u/.2)*(1-smooth((u-.68)/.32))*release;
    p.active=true;p.progress=u;
    switch(c.kind){
      case 'fright':
        p.phase=t<.32?'startle':t<1.3?'puff-up':t<2.6?'alert':'relax';
        p.startle=Math.sin(Math.PI*clamp(t/.32))*release;
        p.puff=smooth((t-.12)/.43)*(1-smooth((t-1.85)/1.75))*release;
        p.alert=smooth(t/.15)*(1-smooth((t-2.4)/1.2))*release;
        p.joy*=1-p.alert;break;
      case 'happy':p.phase='happy';p.joy=Math.max(p.joy,env);break;
      case 'chin':p.phase='chin-scratch';p.chin=env;p.joy=Math.max(p.joy,env);break;
      case 'nose':p.phase='nose-boop';p.nose=Math.sin(Math.PI*u)*release;break;
      case 'tail':p.phase='tail-poke';p.tailRetract=env;break;
      case 'blink':p.phase='blink-reply';p.blink=smooth((t-.22)/.45)*(1-smooth((t-1.05)/.60))*release;break;
      case 'knead':p.phase='knead';p.knead=env;p.kneadLeft=env*(.5+.5*Math.sin(t*2*Math.PI*2.2));p.kneadRight=env*(.5-.5*Math.sin(t*2*Math.PI*2.2));p.joy=Math.max(p.joy,env);break;
    }
    return p;
  }
}
export function prepareSocialPreview(c:SocialMotionController,id:SocialPreviewId):number{
  c.reset();const def=SOCIAL_PREVIEWS.find(x=>x.id===id)!;c.play(def.kind);return Math.round(def.time*60);
}

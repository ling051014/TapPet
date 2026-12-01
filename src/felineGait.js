import {sampleHandover,handoverTiming,appearanceGroundPosition,handoverTurnWindow} from './appearanceMotion.js';

// Paw index: left fore, right fore, left hind, right hind.
// Lateral sequence: RH, RF, LH, LF (J Neurophysiol 2014, 2026).
export const FELINE_FOOTFALL=Object.freeze([3,1,2,0]);
// Deliberately conservative slow walk, with no more than two swing paws.
export const FELINE_SWING=.34;
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=t=>{t=clamp(t);return t*t*(3-2*t);};
function ranges(variant,role){
 const t=handoverTiming(variant),a=t.approach,b=a+t.contact,d=t.depart,total=b+d+t.settle;
 const window=handoverTurnWindow(variant),turnStart=window.start,turnEnd=window.end;
 const forward=FELINE_FOOTFALL,backward=[0,2,1,3];
 const contact=variant==='glance'&&role==='outgoing'?
 [[a,a+t.contact*.5,forward],[a+t.contact*.5,b,forward]]:
 [[a,a+t.contact*.20,forward],[a+t.contact*.80,b,backward]];
 if(role==='outgoing')return [[a*.43,a,backward],...contact,[b+d*turnStart,b+d*turnEnd,forward],[b+d*turnEnd,b+d*.75,forward]];
 // 最後一組足印以完整落座的普通待機腳掌為終點。
 return [[0,a*.62,forward],[a*.76,a,forward],...contact,[b+d*.60,total,forward]];
}
/** Same timeline event schedule for Canvas and WebGL. Home is the renderer's
 * ground-plane footprint, expressed in its ground-unit coordinates.
 * Feet keep an absolute anchor until a real swing event changes it. */
export function felineGaitPlan(previous,p,left,right,home,geometryKey='',ground=pose=>[appearanceGroundPosition(pose,left,right),0]){
 if(!p.active||p.gaitRole==null||p.gaitTime==null)return null;
 const key=[p.variant,p.gaitRole,left,right,geometryKey].join(':');
 if(previous?.key===key)return previous;
 const at=time=>sampleHandover(p.variant,time)[p.gaitRole];
 const anchor=(time,i)=>{const pose=at(time),h=home(pose,i),g=ground(pose);return [g[0]+h[0],g[1]+h[1]];};
 const feet=Array.from({length:4},(_,i)=>({initial:anchor(0,i),events:[]}));
 let cycles=0;
 for(const [start,end,order] of ranges(p.variant,p.gaitRole)){
  // A common path-distance clock, rather than an unrelated sinusoid.
  const clock=[{t:start,s:0}];let prev=at(start),distance=0;
  for(let k=1;k<=48;k++){
   const time=mix(start,end,k/48),next=at(time);
   const A=ground(prev),B=ground(next);
   distance+=Math.hypot(B[0]-A[0],B[1]-A[1])+
    .36*Math.abs(next.facing-prev.facing)+.08*Math.abs(next.stance-prev.stance)+.035*Math.abs(next.stand-prev.stand);
   clock.push({t:time,s:distance});prev=next;
  }
  if(distance<.015)continue;
  const count=Math.max(1,Math.ceil(distance/.28)),span=count-1+.75+FELINE_SWING;
  cycles+=count;
  const turning=Math.abs(at(end).facing-at(start).facing)>.4&&Math.abs(appearanceGroundPosition(at(end),1.6,1.6)-appearanceGroundPosition(at(start),1.6,1.6))<.1;
  const timeAt=u=>{
   const value=clamp(u)*distance;let k=1;
   while(k<clock.length-1&&clock[k].s<value)k++;
   const lo=clock[k-1],hi=clock[k];return mix(lo.t,hi.t,clamp((value-lo.s)/Math.max(1e-9,hi.s-lo.s)));
  };
  for(let k=0;k<count;k++)for(let rank=0;rank<4;rank++){
   const i=order[rank],track=feet[i],s=k+rank*.25;
   const from=track.events.length?track.events.at(-1).to:track.initial;
   const liftAt=timeAt(s/span),landAt=timeAt((s+FELINE_SWING)/span);
   const targetTime=k===count-1?end:timeAt((s+FELINE_SWING+.22)/span);
   const to=anchor(targetTime,i);
   track.events.push({start:liftAt,end:Math.max(liftAt+.000001,landAt),from,to,height:clamp(Math.hypot(to[0]-from[0],to[1]-from[1])/.12)*(turning?.65:1)});
  }
 }
 return {key,feet,cycles};
}
export function sampleFelineFoot(plan,p,index,position,depth=0){
 if(!plan||p.gaitTime==null)return null;
 const track=plan.feet[index],time=p.gaitTime;
 let xy=track.initial,lift=0,swing=0,planted=true;
 for(const event of track.events){
  if(time<event.start)break;
  if(time>=event.end){xy=event.to;continue;}
  const u=clamp((time-event.start)/(event.end-event.start)),v=smooth(u);
  xy=[mix(event.from[0],event.to[0],v),mix(event.from[1],event.to[1],v)];
  lift=Math.sin(Math.PI*u)**2*event.height;swing=u;
  planted=u===0||event.height===0;break;
 }
 return {targetX:xy[0]-position,targetZ:xy[1]-depth,lift,planted,swing};
}
export function sampleFelineFeet(plan,p,position,depth=0){
 const feet=[0,1,2,3].map(i=>sampleFelineFoot(plan,p,i,position,depth));
 const i=p.facing<0?0:1;
 // Warning paw only when three other paws support the body.
 if(feet[i]&&p.pawLift>0&&feet.every((foot,j)=>j===i||foot?.planted)){
  feet[i].lift=Math.max(feet[i].lift,p.pawLift);feet[i].planted=false;
 }
 return feet;
}
export function felineLegBend(front,lift){
 const flex=clamp(lift);
 // 承重前腿的中心線為直線；只有實際抬腳才向後彎肘與腕。
 return front?{joint:1/3,jointOffset:flex===0?0:-.19*flex,distal:2/3,distalOffset:flex===0?0:-.13*flex}:
 {joint:.42,jointOffset:.15+.13*flex,distal:.75,distalOffset:-.13-.13*flex};
}

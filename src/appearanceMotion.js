/** Shared appearance-only timeline. No spatial prototype, no OS input. Two actors only during handover. */
export const APPEARANCE_VARIANTS=Object.freeze(["airplane","puff","glance","tail-flick","reluctant"]);
export const APPEARANCE_REST=Object.freeze({"active":false,"phase":"idle","variant":"airplane","travel":0,"shift":0,"lean":0,"stand":0,"facing":0,"arch":0,"headDip":0,"headReach":0,"turnStep":0,"walk":0,"cycle":0,"bob":0,"ears":0,"puff":0,"look":0,"blink":0,"tail":0,"hunch":0,"hidden":false});
const clamp=x=>Math.max(0,Math.min(1,x));
const smooth=x=>{const u=clamp(x);return u*u*(3-2*u);};
export class AppearanceShuffleBag{
 constructor(random=Math.random){this.random=random;this.bag=[];this.last=null;}
 next(){
  if(!this.bag.length){
   this.bag=[...APPEARANCE_VARIANTS];
   for(let i=this.bag.length-1;i>0;i--){const j=Math.min(i,Math.max(0,Math.floor(this.random()*(i+1))));[this.bag[i],this.bag[j]]=[this.bag[j],this.bag[i]];}
   if(this.bag[0]===this.last){const j=this.bag.findIndex(v=>v!==this.last);[this.bag[0],this.bag[j]]=[this.bag[j],this.bag[0]];}
  }
  return this.last=this.bag.shift();
 }
}
export function appearanceTiming(variant){return {reaction:variant==='puff'?320:variant==='glance'?340:variant==='reluctant'?330:240,exit:variant==='puff'?560:variant==='reluctant'?760:650,entry:680,settle:180};}
export function sampleAppearance(variant,direction,elapsed){
 const t=appearanceTiming(variant),p={...APPEARANCE_REST,active:true,variant};
 if(direction==='out'){
  if(elapsed<t.reaction){
   const u=clamp(elapsed/t.reaction),a=smooth(u/.36);
   p.phase='reaction';
   if(variant==='airplane'){p.ears=a*.95;p.blink=a*.36;p.hunch=a*.42;}
   if(variant==='puff'){p.puff=a;p.ears=a*.75;p.hunch=-a*.38;}
   if(variant==='glance'){p.look=-.85*a;p.ears=.32*a;}
   if(variant==='tail-flick'){p.tail=Math.sin(u*Math.PI*2.5)*a;p.ears=a*.55;}
   if(variant==='reluctant'){p.hunch=.75*a;p.blink=.78*a;p.ears=.55*a;}
   return p;
  }
  const u=clamp((elapsed-t.reaction)/t.exit),a=1-smooth(u/.7);
  p.phase='exit';p.travel=smooth(u);p.walk=smooth(u/.14);p.cycle=u*(variant==='puff'?3.5:3.0);p.bob=Math.abs(Math.sin(p.cycle*Math.PI*2))*p.walk;
  p.ears=(variant==='airplane'?.95:variant==='puff'?.75:variant==='glance'?.32:variant==='tail-flick'?.55:.55)*a;
  p.puff=variant==='puff'?a:0;p.look=variant==='glance'?-a*.85:smooth(u/.18)*.68;
  p.blink=variant==='reluctant'?.78*a:variant==='airplane'?.36*a:0;
  p.hunch=variant==='reluctant'?.75*a:variant==='puff'?-.38*a:variant==='airplane'?.42*a:0;
  p.tail=variant==='tail-flick'?Math.sin((elapsed/t.reaction)*Math.PI*2.5)*a:0;p.hidden=u>=1;return p;
 }
 const u=clamp(elapsed/t.entry);
 if(elapsed<t.entry){
  p.phase='entry';p.travel=-(1-smooth(u));p.walk=1-smooth((u-.75)/.25);p.cycle=u*3.3;p.bob=Math.abs(Math.sin(p.cycle*Math.PI*2))*p.walk;p.look=.52*p.walk;p.hidden=u===0;return p;
 }
 const v=clamp((elapsed-t.entry)/t.settle);p.phase=v>=1?'idle':'settle';p.active=v<1;p.bob=0;p.hunch=Math.sin(v*Math.PI)*.2;p.blink=Math.sin(v*Math.PI)*.25;return p;
}
export function appearanceFoot(p,index){
 if(!p.active||p.walk===0)return {x:0,lift:0};
 const phase=p.cycle*Math.PI*2+(index===0||index===3?0:Math.PI);
 return {x:Math.cos(phase)*p.walk,lift:Math.max(0,Math.sin(phase))*p.walk};
}

/** Grounded gait. Distance is measured in keyboard widths, not elapsed seconds.
 * On a planted foot, d(relativeX)/d(rootX) = -1. The swing is a separate lifted arc.
 * Four staggered phases with a 72% stance duty cycle maintain at least two planted feet.
 */
export function appearanceGroundFoot(p,index,position,stride=.148){
 const phase=((position/stride+[0,.5,.75,.25][index])%1+1)%1,duty=.72,w=clamp(p.walk);
 let x,lift=0,planted=phase<duty;
 if(planted)x=stride*(duty*.5-phase);
 else{const u=(phase-duty)/(1-duty);x=stride*(-duty*.5+duty*smooth(u));lift=Math.sin(Math.PI*u);}
 return {x:x*w,lift:lift*w,planted:planted||w===0};
}
export function appearanceGroundPosition(p,left,right){
 return p.shift+p.travel*(p.travel<0?left:right);
}
export const APPEARANCE_NAMES=Object.freeze({airplane:'飛機耳',puff:'炸毛',glance:'回頭', 'tail-flick':'甩尾',reluctant:'不情願'});
// Each stage has a separate physical purpose. Arrival does not pull the seated cat sideways.
export function handoverTiming(variant){
 return {approach:2520,contact:variant==='puff'?2450:variant==='reluctant'?2200:1800,depart:variant==='reluctant'?3550:3250,settle:860};
}
export function sampleHandover(variant,elapsed){
 const t=handoverTiming(variant),time=Math.max(0,elapsed),old={...APPEARANCE_REST,active:true,variant},next={...APPEARANCE_REST,active:true,variant};
 const total=t.approach+t.contact+t.depart+t.settle;
 const departureStart=t.approach+t.contact;
 // The last step, turn and lowering share one clock, not separate clips.
 const seatStart=departureStart+t.depart*.84,seatDuration=total-seatStart;
 const seatIncoming=p=>{
  const u=clamp((time-seatStart)/seatDuration);
  const turn=smooth(u/.76),lower=smooth((u-.12)/.88);
  p.facing=1-turn;p.stand=1-lower;
  p.turnStep=Math.sin(Math.PI*turn)*.65;
  p.headDip=.11*Math.sin(Math.PI*u)**2; // Natural blink clock only; no terminal gesture.
 };
 const walk=(p,u)=>{p.walk=smooth(u/.11)*(1-smooth((u-.89)/.11));p.cycle=u*4;p.bob=Math.abs(Math.sin(u*Math.PI*8))*p.walk;};
 const oldSeat=.36,nextSeat=-.43,waitSeat=-.61;
 let phase='approach';
 if(time<t.approach){
  const u=clamp(time/t.approach),arrival=clamp(u/.62),rise=smooth((u-.43)/.30),step=clamp((u-.59)/.41),closeIn=clamp((u-.76)/.24);
  old.phase='reaction';old.stand=rise;old.facing=-smooth((u-.53)/.29);old.shift=oldSeat*smooth(step);old.look=-.72*smooth(u/.45);old.ears=.18*rise;old.lean=-.10*rise;
  old.turnStep=Math.sin(Math.PI*Math.abs(old.facing))*.6;walk(old,step);
  next.phase='entry';next.stand=1;next.facing=1;next.travel=-(1-smooth(arrival));next.shift=waitSeat*smooth(arrival)+(nextSeat-waitSeat)*smooth(closeIn);next.look=.48;next.lean=.10;next.hidden=u===0;
  walk(next,u<.62?arrival:closeIn);
 }else if(time<t.approach+t.contact){
  phase='contact';
  const u=clamp((time-t.approach)/t.contact),env=smooth(u/.20)*(1-smooth((u-.80)/.20));
  old.phase=next.phase='reaction';old.stand=next.stand=1;old.facing=-1;next.facing=1;
  old.shift=oldSeat;next.shift=nextSeat;old.look=-.72;next.look=.48;old.lean=-.10;next.lean=.10;old.ears=.18;
  if(variant==='airplane'){old.ears+=.82*env;old.blink=.66*env;old.headDip=.22*env;old.headReach=-.72*env;old.arch=.06*env;next.headReach=.74*env;next.blink=.18*env;next.headDip=.20*env;}
  if(variant==='puff'){old.ears+=.82*env;old.puff=env;old.arch=env;old.headDip=.94*env;old.headReach=.80*env;old.tail=.7*env;next.ears=.62*env;next.arch=.68*env;next.headDip=.68*env;next.headReach=.68*env;}
  if(variant==='glance'){old.look=-.72+1.68*Math.sin(Math.PI*u)*env;old.ears+=.12*env;old.headDip=.04*env;old.headReach=-.35*env;old.lean=.20*env-.10;next.blink=.95*env;next.headReach=.33*env;}
  if(variant==='tail-flick'){old.tail=Math.sin(u*Math.PI*6)*env;old.ears+=.22*env;old.arch=.10*env;old.look=-.72+.22*Math.sin(u*Math.PI*4)*env;next.tail=-.55*Math.sin(u*Math.PI*5)*env;next.headReach=.40*env;}
  if(variant==='reluctant'){old.headDip=1.12*env;old.arch=-.24*env;old.ears+=.30*env;old.blink=.94*env;old.headReach=-.62*env;next.headReach=.50*env;next.blink=.55*env;}
 }else if(time<t.approach+t.contact+t.depart){
  phase='depart';
  const u=clamp((time-t.approach-t.contact)/t.depart),turn=smooth(u/.20),step=clamp((u-.20)/.55),a=smooth(step),followU=clamp((u-.60)/.32),follow=smooth(followU);
  old.phase='exit';old.stand=1;old.facing=-1+2*turn;old.travel=a;old.shift=oldSeat*(1-a);old.look=-.72+1.22*turn;old.lean=-.10*(1-turn);old.ears=.18*(1-turn);old.hidden=step>=1;
  old.turnStep=Math.sin(Math.PI*turn);walk(old,step);
  next.phase='entry';next.stand=1;next.facing=1;next.shift=nextSeat*(1-follow);next.look=.48*(1-follow);next.lean=.10*(1-follow);
  walk(next,followU);
  if(time>=seatStart)seatIncoming(next);
 }else{
  phase=time>=total?'idle':'settle';
  old.phase='exit';old.travel=1;old.look=.50;old.stand=1;old.facing=1;old.hidden=true;
  next.phase='settle';seatIncoming(next);
 }
 // The terminal frame is the exact ordinary idle pose, never a second clip.
 return {phase,outgoing:old,incoming:time>=total?APPEARANCE_REST:next,bothVisible:!old.hidden&&!next.hidden,duration:total};
}

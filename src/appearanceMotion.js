/** Shared appearance-only timeline. No spatial prototype, no OS input. Two actors only during handover. */
export const APPEARANCE_VARIANTS=Object.freeze(["airplane","puff","glance","tail-flick","reluctant"]);
export const APPEARANCE_REST=Object.freeze({"active":false,"phase":"idle","variant":"airplane","travel":0,"shift":0,"lean":0,"stand":0,"facing":0,"arch":0,"headDip":0,"headReach":0,"turnStep":0,"walk":0,"cycle":0,"bob":0,"ears":0,"puff":0,"look":0,"blink":0,"tail":0,"hunch":0,"crouch":0,"stance":0,"pawLift":0,"tailLift":0,"hidden":false});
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
 const phase=((position/stride+[.25,.75,.5,0][index])%1+1)%1,duty=.72,w=clamp(p.walk);
 let x,lift=0,planted=phase<duty;
 if(planted)x=stride*(duty*.5-phase);
 else{const u=(phase-duty)/(1-duty);x=stride*(-duty*.5+duty*smooth(u));lift=Math.sin(Math.PI*u);}
 const nearFront=p.facing<0?0:1,gesture=index===nearFront?Math.max(0,p.pawLift||0):0;
 return {x:x*w,lift:Math.max(lift*w,gesture),planted:(planted||w===0)&&gesture<.001};
}
export function appearanceGroundPosition(p,left,right){
 return p.shift+p.travel*(p.travel<0?left:right);
}
export const APPEARANCE_NAMES=Object.freeze({airplane:'飛機耳',puff:'炸毛',glance:'回頭', 'tail-flick':'甩尾',reluctant:'不情願'});
// Each stage has a separate physical purpose. Arrival does not pull the seated cat sideways.
export function handoverTiming(variant){
 return {approach:2520,contact:variant==='puff'?2800:variant==='reluctant'?2200:1800,depart:variant==='reluctant'?4150:3850,settle:860};
}
// Give a 180-degree turn enough time for several short weight transfers.
// Preserve the old travel interval length rather than speeding up departure.
export function handoverTurnWindow(variant){
 return {start:variant==='puff'?.07:0,end:variant==='reluctant'?.33:variant==='puff'?.36:variant==='glance'?.32:.30};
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
  // Five whole-body reactions; envelope returns every joint to the same
  // departure pose. Offsets are physical, not just facial preset names.
  if(variant==='airplane'){
   // Defensive retreat: pin both ears, lower shoulders and brace wide.
   old.ears+=.82*env;old.crouch=.78*env;old.stance=.52*env;old.lean=-.10+.20*env;old.headDip=.50*env;old.headReach=-.90*env;old.tailLift=-.72*env;old.blink=.42*env;
   next.crouch=.18*env;next.headReach=.62*env;next.headDip=.22*env;
  }
  if(variant==='puff'){
   // High arched back, broad stance, bottle-brush tail and startled newcomer.
   old.ears+=.62*env;old.puff=env;old.arch=1.35*env;old.stance=.86*env;old.headDip=.82*env;old.headReach=.40*env;old.tailLift=.72*env;old.tail=.12*env;
   next.ears=.48*env;next.arch=.65*env;next.stance=.54*env;next.crouch=.28*env;next.lean=.10-.18*env;next.tailLift=-.42*env;next.headDip=.46*env;
  }
  if(variant==='glance'){
   // Turn shoulders toward viewer and look over the shoulder, then turn back.
   const turn=Math.sin(Math.PI*u)**2*env;
   old.facing=-1+.80*turn;old.look=-.72+1.68*turn;old.turnStep=.75*turn;old.pawLift=.65*turn;old.headReach=-.30*turn;
   next.headReach=.44*env;next.headDip=.18*env;next.blink=.36*env;next.tailLift=.28*env;
  }
  if(variant==='tail-flick'){
   // Three broad tail lashes, torso counterweight and one cautious raised paw.
   const lash=Math.sin(u*Math.PI*6)*env,weight=Math.abs(lash);
   old.tail=lash*1.25;old.tailLift=-.30*env;old.arch=.18*weight;old.lean=-.10+.38*lash;old.stance=.24*env;old.headDip=.12*weight;
   next.pawLift=.88*env;next.crouch=.37*env;next.tail=-.45*lash;next.headReach=.25*env;
  }
  if(variant==='reluctant'){
   // Refusal: sink back toward the haunches, lift one forepaw, then stand.
   old.stand=1;old.crouch=.82*env;old.arch=-.16*env;old.ears+=.22*env;old.headDip=.40*env;old.headReach=-.30*env;old.lean=-.10+.26*env;old.pawLift=.60*env;old.tailLift=-.60*env;old.blink=.68*env;
   next.headReach=.45*env;next.crouch=.20*env;next.pawLift=.22*env;next.blink=.30*env;
  }
 }else if(time<t.approach+t.contact+t.depart){
  phase='depart';
  const u=clamp((time-t.approach-t.contact)/t.depart),window=handoverTurnWindow(variant),turnStart=window.start,turnEnd=window.end,turn=smooth((u-turnStart)/(turnEnd-turnStart)),step=clamp((u-turnEnd)/(.75-turnEnd)),a=smooth(step),followU=clamp((u-.60)/.32),follow=smooth(followU);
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
 // Both painters can reproduce the same deterministic footfall events.
 old.gaitRole='outgoing';next.gaitRole='incoming';old.gaitTime=next.gaitTime=Math.min(time,total);
 // The terminal frame is the exact ordinary idle pose, never a second clip.
 return {phase,outgoing:old,incoming:time>=total?APPEARANCE_REST:next,bothVisible:!old.hidden&&!next.hidden,duration:total};
}

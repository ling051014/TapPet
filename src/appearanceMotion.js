/** Shared appearance-only timeline. No spatial prototype, no OS input. Two actors only during handover. */
export const APPEARANCE_VARIANTS=Object.freeze(["airplane","puff","glance","tail-flick","reluctant"]);
export const APPEARANCE_REST=Object.freeze({"active":false,"phase":"idle","variant":"airplane","travel":0,"shift":0,"lean":0,"stand":0,"facing":0,"walk":0,"cycle":0,"bob":0,"ears":0,"puff":0,"look":0,"blink":0,"tail":0,"hunch":0,"hidden":false});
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
export function appearanceGroundFoot(p,index,position,stride=.205){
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
export function handoverTiming(variant){
 return {approach:1550,contact:variant==='puff'?1450:variant==='reluctant'?1350:1100,depart:variant==='reluctant'?1700:1400,settle:440};
}
export function sampleHandover(variant,elapsed){
 const t=handoverTiming(variant),time=Math.max(0,elapsed),old={...APPEARANCE_REST,active:true,variant},next={...APPEARANCE_REST,active:true,variant};
 const total=t.approach+t.contact+t.depart+t.settle;
 const walk=(p,u)=>{p.walk=smooth(u/.10)*(1-smooth((u-.90)/.10));p.cycle=u*4;p.bob=Math.abs(Math.sin(u*Math.PI*8))*p.walk;};
 let phase='approach';
 if(time<t.approach){
  const u=clamp(time/t.approach),a=smooth(u),step=clamp((u-.25)/.75),s=smooth(step);
  old.phase='reaction';old.stand=smooth(u/.30);old.facing=-old.stand;old.shift=.18*s;old.look=-.72*old.stand;old.ears=.18*old.stand;old.lean=-.10*old.stand;
  walk(old,step);
  next.phase='entry';next.stand=1;next.facing=1;next.travel=-(1-a);next.shift=-.43*a;next.look=.48;next.lean=.10;next.hidden=u===0;walk(next,u);
 }else if(time<t.approach+t.contact){
  phase='contact';
  const u=clamp((time-t.approach)/t.contact),env=smooth(u/.20)*(1-smooth((u-.77)/.23));
  old.phase=next.phase='reaction';old.stand=next.stand=1;old.facing=-1;next.facing=1;
  old.shift=.18;next.shift=-.43;old.look=-.72;next.look=.48;old.lean=-.10;next.lean=.10;old.ears=.18;
  if(variant==='airplane'){old.ears+=.82*env;old.blink=.82*env;old.hunch=.32*env;old.lean-=.45*env;next.blink=.42*env;next.lean+=.38*env;}
  if(variant==='puff'){old.ears+=.78*env;old.puff=env;old.hunch=-.85*env;old.tail=.85*env;old.lean+=.38*env;next.ears=.65*env;next.hunch=.35*env;next.lean-=.22*env;}
  if(variant==='glance'){old.look=-.72+1.45*Math.sin(Math.PI*u)*env;old.ears+=.32*env;old.hunch=.18*env;next.blink=.95*env;next.lean+=.18*env;}
  if(variant==='tail-flick'){old.tail=Math.sin(u*Math.PI*5)*env;old.ears+=.48*env;old.look=-.72+.22*Math.sin(u*Math.PI*4)*env;next.tail=-.55*Math.sin(u*Math.PI*5)*env;next.lean+=.24*env;}
  if(variant==='reluctant'){old.hunch=.95*env;old.ears+=.58*env;old.blink=.88*env;old.lean+=.20*env;next.hunch=-.35*env;next.blink=.55*env;}
 }else if(time<t.approach+t.contact+t.depart){
  phase='depart';
  const u=clamp((time-t.approach-t.contact)/t.depart),turn=smooth(u/.24),step=clamp((u-.24)/.76),a=smooth(step),followU=clamp((u-.38)/.62),follow=smooth(followU);
  old.phase='exit';old.stand=1;old.facing=-1+2*turn;old.travel=a;old.shift=.18*(1-a);old.look=-.72+1.22*turn;old.lean=-.10*(1-turn);old.ears=.18*(1-turn);old.hidden=u>=1;
  walk(old,step);
  next.phase='entry';next.stand=1;next.facing=1;next.shift=-.43*(1-follow);next.look=.48*(1-follow);next.lean=.10*(1-follow);
  walk(next,followU);
 }else{
  phase=time>=total?'idle':'settle';
  const u=clamp((time-t.approach-t.contact-t.depart)/t.settle),w=1-smooth(u);
  old.phase='exit';old.travel=1;old.look=.50;old.stand=1;old.facing=1;old.hidden=true;
  next.phase=phase==='idle'?'idle':'settle';next.stand=w;next.facing=w;next.hunch=.22*Math.sin(u*Math.PI);next.blink=.50*Math.sin(u*Math.PI);next.active=time<total;
 }
 return {phase,outgoing:old,incoming:next,bothVisible:!old.hidden&&!next.hidden,duration:total};
}

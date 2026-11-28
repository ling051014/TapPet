/** Shared appearance-only timeline. No spatial prototype, no OS input, no extra pet. */
export const APPEARANCE_VARIANTS=Object.freeze(["airplane","puff","glance","tail-flick","reluctant"]);
export const APPEARANCE_REST=Object.freeze({"active":false,"phase":"idle","variant":"airplane","travel":0,"walk":0,"cycle":0,"bob":0,"ears":0,"puff":0,"look":0,"blink":0,"tail":0,"hunch":0,"hidden":false});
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

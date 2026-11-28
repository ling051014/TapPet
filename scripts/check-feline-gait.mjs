import assert from 'node:assert/strict';
import {APPEARANCE_VARIANTS,APPEARANCE_REST,sampleHandover,handoverTiming,appearanceGroundPosition} from '../src/appearanceMotion.js';
import {felineGaitPlan,sampleFelineFeet,FELINE_FOOTFALL,felineLegBend} from '../src/felineGait.js';
import {handoverFootHome2D} from '../src/handoverShape2d.js';
import {handoverFoot3D} from '../src/handoverForm.js';
const home3D=(p,i)=>{
 const [x,,z]=handoverFoot3D(i,p),yaw=p.facing*Math.PI/2;
 return [(.9/3.18)*(x*Math.cos(yaw)+z*Math.sin(yaw)),(.9/3.18)*(-x*Math.sin(yaw)+z*Math.cos(yaw))];
};
assert.deepEqual(FELINE_FOOTFALL,[3,1,2,0]);
let frames=0,plantedPairs=0,events=0,maxOffset=0;
for(const [mode,home] of [['2.5D',handoverFootHome2D],['3D',home3D]])for(const v of APPEARANCE_VARIANTS){
 const t=handoverTiming(v),total=t.approach+t.contact+t.depart+t.settle;
 for(const role of ['outgoing','incoming']){
  const seed=sampleHandover(v,0)[role],left=1.6,right=1.6,plan=felineGaitPlan(null,seed,left,right,home,mode);
  assert(plan&&plan.cycles>0);
  for(const track of plan.feet)for(const event of track.events){events++;assert(event.end>event.start);assert(event.from.every(Number.isFinite)&&event.to.every(Number.isFinite));}
  let prev=null;
  for(let ms=0;ms<total;ms+=5){
   const p=sampleHandover(v,ms)[role],pos=appearanceGroundPosition(p,left,right),feet=sampleFelineFeet(plan,p,pos);
   if(p.hidden||p.stand<.999){prev=null;continue;}
   frames++;assert(feet.filter(f=>f.planted).length>=2,'支撐不足 '+mode+' '+v+' '+role+' '+ms);
   for(let i=0;i<4;i++){
    const f=feet[i],h=home(p,i);maxOffset=Math.max(maxOffset,Math.hypot(f.targetX-h[0],f.targetZ-h[1]));
    assert(f.lift>=0&&f.lift<=1+1e-9);
    if(prev&&prev.feet[i].planted&&f.planted){
      plantedPairs++;assert(Math.hypot(f.targetX+pos-prev.feet[i].targetX-prev.pos,f.targetZ-prev.feet[i].targetZ)<1e-8,'支撐腳滑動 '+mode+' '+v+' '+role+' '+ms);
    }
   }
   prev={pos,feet};
  }
 }
 assert.strictEqual(sampleHandover(v,total).incoming,APPEARANCE_REST);
}
assert(felineLegBend(true,1).jointOffset<felineLegBend(true,0).jointOffset);
assert(felineLegBend(false,1).jointOffset>felineLegBend(false,0).jointOffset);
assert(maxOffset<.23,'轉身或行走時的足位不可過度遠離中立站位');
console.log(JSON.stringify({frames,plantedPairs,events,maxOffset}));

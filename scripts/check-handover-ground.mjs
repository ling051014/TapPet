import assert from 'node:assert/strict';
import {APPEARANCE_VARIANTS,sampleHandover,handoverTiming} from '../src/appearanceMotion.js';
import {felineGaitPlan,sampleFelineFeet,felineLegBend} from '../src/felineGait.js';
import {handoverTravelBounds,handoverRearLane,handoverGround2D} from '../src/handoverGround.js';
import {handoverTorso3D,handoverJoint3D,handoverTail3D,handoverFoot3D} from '../src/handoverForm.js';
import {handoverFootHome2D} from '../src/handoverShape2d.js';
const mix=(a,b,t)=>a+(b-a)*t;
let frames=0,contacts=0,rootChecks=0;
for(const layout of ['laptop','108'])for(const mode of ['2.5D','3D']){
 const unit=mode==='3D'?3.18:306,seatDepth=mode==='3D'?-.02:layout==='108'?292:302;
 // 真實引擎提供桌面邊界；純數學測試以代表性的不同邊界測試走道。
 const rear=mode==='3D'?layout==='108'?.57:.61:layout==='108'?326:327;
 const extent=mode==='3D'?1.42*.9:43,margin=mode==='3D'?.055:4;
 const lane=handoverRearLane(rear,seatDepth,extent,margin);
 const bounds=handoverTravelBounds(mode==='3D'?0:217,mode==='3D'?-2:-20,mode==='3D'?2:540,mode==='3D'?-1.8:5,mode==='3D'?1.8:430,mode==='3D'?1.65:155,unit);
 assert(seatDepth+lane+extent<=rear-margin+1e-8);
 const ground=p=>handoverGround2D(p,bounds.left,bounds.right,lane,unit);
 const home=(p,i)=>{
   if(mode==='2.5D')return handoverFootHome2D(p,i,layout==='108'?23:19);
   const [x,,z]=handoverFoot3D(i,p),yaw=p.facing*Math.PI/2,side=i%2===0?-1:1;
   const a=mix(side*(i<2?.25:.37),x,p.stand),b=mix(i<2?.47:.25,z,p.stand);
   return [.9*(a*Math.cos(yaw)+b*Math.sin(yaw))/unit,.9*(-a*Math.sin(yaw)+b*Math.cos(yaw))/unit];
 };
 for(const v of APPEARANCE_VARIANTS)for(const role of ['outgoing','incoming']){
   const t=handoverTiming(v),total=t.approach+t.contact+t.depart+t.settle;
   const seed=sampleHandover(v,0)[role],plan=felineGaitPlan(null,seed,bounds.left,bounds.right,home,mode+layout,ground);assert(plan);
   let prev=null;
   for(let ms=0;ms<total;ms+=10){
     const p=sampleHandover(v,ms)[role],g=ground(p),feet=sampleFelineFeet(plan,p,...g);
     if(p.hidden){prev=null;continue;}frames++;
     for(const [i,f] of feet.entries()){
       if(prev&&f.planted&&prev.feet[i].planted){const before=prev.feet[i];assert(Math.hypot(f.targetX+g[0]-before.targetX-prev.g[0],f.targetZ+g[1]-before.targetZ-prev.g[1])<1e-8,'雙軸支撐腳滑動');contacts++;}
     }
     if(p.stand>.999&&mode==='3D'){
       for(const i of [0,1,2,3]){
         const t=i<2?.73:.26,a=handoverTorso3D(p,t,0),b=handoverTorso3D(p,t,Math.PI),r=handoverJoint3D(p,i);
         assert(Math.abs(r[0])<Math.abs(a[0])*.35&&Math.abs(r[1]-(a[1]+b[1])*.5)<.03&&Math.abs(r[2]-a[2])<1e-9);
         rootChecks++;
       }
       assert(Math.abs(handoverTail3D(p,0)[0])<1e-9);
     }
     prev={feet,g};
   }
   if(role==='incoming'){
     const terminal=sampleHandover(v,total).incoming;
     for(const [i,track] of plan.feet.entries()){const actual=track.events.at(-1).to,expected=home(terminal,i);assert(Math.hypot(actual[0]-expected[0],actual[1]-expected[1])<1e-8,'最後一步必須回到普通坐姿');}
   }
 }
}
assert.equal(felineLegBend(true,0).jointOffset,0);assert.equal(felineLegBend(true,0).distalOffset,0);
console.log(JSON.stringify({frames,contacts,rootChecks,layouts:2,variants:5}));

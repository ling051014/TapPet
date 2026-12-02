import assert from 'node:assert/strict';
import {seatedPawHalfSpan,forelimbRootX,forelimbControls3D,sampleForelimbCurve3D,fitForelimbClearance3D,blendForelimbControls3D,sampleForelimbPose3D,seatedForelimbPoint3D} from '../src/forelimbRig3d.js';
const dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
const radius=.16*.97*.72*.98,scale=.90,height=1.0584;
const x=seatedPawHalfSpan(radius,scale),root=[forelimbRootX(.48,radius,scale),height,.09],end=[x,.12,.50];
assert(Math.abs(2*x*scale-2*radius-.012)<1e-9);
for(const goal of [end,[.32,.25,1.05],[-.24,.37,.75],[.16,.82,.45]]){
 const base=forelimbControls3D(root,goal,height,[.42,.64,.82],1);
 const fitted=fitForelimbClearance3D(base,height,1,()=>.37);
 const walking=forelimbControls3D(root,goal,height,null,0);
 for(let frame=0;frame<=60;frame++){
  const controls=blendForelimbControls3D(fitted,walking,frame/60);
  assert(dist(sampleForelimbPose3D(controls,0,null,0),root)<1e-8);
  assert(dist(sampleForelimbPose3D(controls,1,null,0),goal)<1e-8);
  let sum=0,prev=sampleForelimbCurve3D(controls,0);
  for(let i=1;i<=100;i++){const q=sampleForelimbCurve3D(controls,i/100);assert(q.every(Number.isFinite));sum+=dist(q,prev);prev=q;}
  assert(sum<dist(root,goal)*1.75,'前臂曲線不可嚴重迴折');
 }
}
console.log('3D 前肢：雙爪間距、連續中心線、端點約束及姿勢混合通過');

const seatedRoot=[.15,1.0584,.10],seatedEnd=[.13,.12,.55];
assert.deepEqual(seatedForelimbPoint3D(seatedRoot,seatedEnd,0),seatedRoot);
assert(dist(seatedForelimbPoint3D(seatedRoot,seatedEnd,1),seatedEnd)<1e-10);
for(let i=28;i<=100;i++){
 const p=seatedForelimbPoint3D(seatedRoot,seatedEnd,i/100);
 assert(Math.abs(p[0]-seatedEnd[0])<1e-10&&Math.abs(p[2]-seatedEnd[2])<1e-10,'承重段不得彎曲');
}
console.log('3D 待機承重段直線約束通過');

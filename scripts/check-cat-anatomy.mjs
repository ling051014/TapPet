import assert from 'node:assert/strict';
import {CAT_ANATOMY as A,SEATED_BODY_SLICES as slices,muzzleDepthOffset,profileCheekOffset,limbRadiusFactor,projectedForelimb,showsExpressionMuzzle} from '../src/catAnatomy.js';
import {handoverOutline2D} from '../src/handoverShape2d.js';
import {APPEARANCE_REST,APPEARANCE_VARIANTS,sampleHandover,handoverTiming} from '../src/appearanceMotion.js';
const width=t=>slices.find(s=>s.t===t).hw;
// 逐點核對原版完整輪廓，不得保留放大的腰臀。
assert.deepEqual(slices.map(s=>[s.t,s.hw]),[[.12,49],[.21,56],[.30,60],[.38,52],[.47,54],[.57,62],[.68,70],[.79,73],[.90,69],[.97,58],[1,46]]);
assert.deepEqual([A.headSize,A.headW,A.headH,A.neckW,A.shoulderW],[.86,.94,1.01,1.31,1.15]);
assert(A.shoulderX2D+A.shoulderRadius<width(.47));
assert(A.shoulderRadius>A.elbowRadius&&A.elbowRadius>A.wristRadius&&A.pawRadiusX>A.wristRadius);
assert(limbRadiusFactor(0)>limbRadiusFactor(.48)&&limbRadiusFactor(.48)>limbRadiusFactor(.8)&&limbRadiusFactor(1)>limbRadiusFactor(.8));
assert(muzzleDepthOffset(0,-.25,.65)>.10);
assert(muzzleDepthOffset(0,-.25,-.65)===0);
assert(muzzleDepthOffset(0,.35,.65)<.001);
assert(profileCheekOffset(.30,1,0)===0);
assert(profileCheekOffset(.30,1,1.3)>6);
assert.equal(profileCheekOffset(.30,1,1.3),-profileCheekOffset(.30,-1,-1.3));
assert(!showsExpressionMuzzle(false,0,0,0,0));
assert(showsExpressionMuzzle(false,.5,0,0,0));
assert(showsExpressionMuzzle(false,0,0,.5,0));
assert(!showsExpressionMuzzle(true,1,1,1,1));
for(const sign of [-1,1]){
 const pose=projectedForelimb(0,0,sign*80,85);
 const elbow=pose.sample(.5);
 assert(Math.hypot(elbow.x-pose.ex,elbow.y-pose.ey)<1e-8);
 assert(Math.abs(pose.ex-sign*40)+Math.abs(pose.ey-42.5)>5,'手肘不應退化成直線');
 for(let i=0;i<=100;i++){
  const p=pose.sample(i/100,7);
  assert([p.x,p.y,p.angle].every(Number.isFinite));
 }
}
const seated=handoverOutline2D(APPEARANCE_REST);
assert.equal(seated.points.length,25);
for(let i=0;i<slices.length;i++)assert.equal(seated.points[i+2][0],slices[i].hw);
const front=handoverOutline2D({...APPEARANCE_REST,stand:1,facing:0,look:0});
assert.deepEqual(front.points.slice(2,13).map(p=>p[0]),[49,56,60,49,45,52,56,60,57,44,30],'站姿正面完整恢復原版比例');
let frames=0;
for(const v of APPEARANCE_VARIANTS){
 const timing=handoverTiming(v),total=timing.approach+timing.contact+timing.depart+timing.settle;
 for(let ms=0;ms<=total;ms+=20)for(const role of ['incoming','outgoing']){
   const pose=sampleHandover(v,ms)[role],shape=handoverOutline2D(pose);
   assert.equal(shape.points.length,25);
   assert(shape.points.every(p=>p.every(Number.isFinite)));
   frames++;
 }
}
console.log(JSON.stringify({frames,cheek:width(.30),neck:width(.38),chest:width(.47),thigh:width(.79),muzzleDepth:muzzleDepthOffset(0,-.25,.65)}));

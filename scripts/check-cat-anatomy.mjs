import assert from 'node:assert/strict';
import {CAT_ANATOMY as A,SEATED_BODY_SLICES as slices,muzzleDepthOffset,profileCheekOffset,limbRadiusFactor,projectedForelimb,showsExpressionMuzzle} from '../src/catAnatomy.js';
import {handoverOutline2D} from '../src/handoverShape2d.js';
import {APPEARANCE_REST,APPEARANCE_VARIANTS,sampleHandover,handoverTiming} from '../src/appearanceMotion.js';
const width=t=>slices.find(s=>s.t===t).hw;
assert(width(.30)>=62&&width(.38)===52&&width(.47)<=48&&width(.79)>=84);
assert(width(.30)-width(.38)>=12&&width(.79)-width(.47)>=32);
assert.equal(A.neckW,1.31,'3D 頸部須保留原本的寬度係數');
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

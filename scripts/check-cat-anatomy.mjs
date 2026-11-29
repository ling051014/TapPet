import assert from 'node:assert/strict';
import {CAT_ANATOMY as A,SEATED_BODY_SLICES as slices,muzzleDepthOffset,profileCheekOffset,limbRadiusFactor} from '../src/catAnatomy.js';
import {handoverOutline2D} from '../src/handoverShape2d.js';
import {APPEARANCE_REST,APPEARANCE_VARIANTS,sampleHandover,handoverTiming} from '../src/appearanceMotion.js';
const width=t=>slices.find(s=>s.t===t).hw;
assert(width(.30)>=62&&width(.38)<=44&&width(.47)<=48&&width(.79)>=84);
assert(width(.30)-width(.38)>=18&&width(.79)-width(.47)>=32);
assert(A.shoulderX2D+A.shoulderRadius<width(.47));
assert(A.shoulderRadius>A.elbowRadius&&A.elbowRadius>A.wristRadius&&A.pawRadiusX>A.wristRadius);
assert(limbRadiusFactor(0)>limbRadiusFactor(.48)&&limbRadiusFactor(.48)>limbRadiusFactor(.8)&&limbRadiusFactor(1)>limbRadiusFactor(.8));
assert(muzzleDepthOffset(0,-.25,.65)>.10);
assert(muzzleDepthOffset(0,-.25,-.65)===0);
assert(muzzleDepthOffset(0,.35,.65)<.001);
assert(profileCheekOffset(.30,1,0)===0);
assert(profileCheekOffset(.30,1,1.3)>6);
assert.equal(profileCheekOffset(.30,1,1.3),-profileCheekOffset(.30,-1,-1.3));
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

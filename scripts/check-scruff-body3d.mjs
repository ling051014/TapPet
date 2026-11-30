import assert from 'node:assert/strict';
import {SCRUFF_3D as S,scruffSection3D,scruffPoint3D,scruffJointLocal3D,scruffTailDelta3D} from '../src/scruffBody3d.js';
let vertices=0,joints=0,tail=0;
for(let k=0;k<=100;k++){
 const w=k/100;
 let previous=-Infinity;
 for(let row=0;row<=100;row++){
  const y=row*.01764,s=scruffSection3D(y,w);
  assert(s.xScale>=.84-1e-9&&s.zScale>=.80-1e-9);
  const mapped=scruffPoint3D(0,y,0,w);
  assert(mapped[1]>previous,'禁止翻折、壓成零截面或軀幹斷層');previous=mapped[1];
  for(let a=0;a<32;a++){
   const theta=a*Math.PI/16,p=[.5*Math.cos(theta),y,-.22+.6*Math.sin(theta)],q=scruffPoint3D(...p,w);
   assert(q.every(Number.isFinite));
   if(!w||y>=S.upper)assert.deepEqual(q,p);
   vertices++;
  }
 }
 for(const front of [true,false])for(const side of [-1,1]){
  // 附著點與截面使用完全相同的坐標變換；根始終深入橢圓內。
  const width=.55,center=-.22,depth=.58,y=front?1.0584:.43;
  const p=scruffJointLocal3D(width,center,depth,y,side,front),q=scruffPoint3D(...p,w),s=scruffSection3D(y,w);
  const c=scruffPoint3D(0,y,center,w),dist=((q[0]-c[0])/(width*s.xScale))**2+((q[2]-c[2])/(depth*s.zScale))**2;
  assert(dist<.40);assert.equal(q[1],c[1]);joints++;
 }
 for(const kink of [true,false]){
  assert(scruffTailDelta3D(0,12,kink).every(v=>v===0),'尾根不能移離身體');
  for(let u=0;u<=20;u++){const p=scruffTailDelta3D(u/20,k*.13,kink);assert(p.every(Number.isFinite));assert(Math.abs(p[1]+S.tailDrop*u/20)<1e-9);tail++;}
 }
}
console.log(JSON.stringify({vertices,joints,tail,upperSeamPreserved:true}));

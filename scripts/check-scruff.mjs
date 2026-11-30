import assert from 'node:assert/strict';
import {sampleScruffPose,sampleScruffCurve,scruffRadius,startsScruffDrag,SCRUFF_HELD_RINGS,sampleScruffRing} from '../src/scruffPose.js';
assert(!startsScruffDrag(2,3));assert(startsScruffDrag(3,4));assert(!startsScruffDrag(NaN,20));
assert.equal(sampleScruffPose(0,false).phase,'idle');assert.equal(sampleScruffPose(0,true).phase,'lifting');
assert.equal(sampleScruffPose(1,true).phase,'held');assert.equal(sampleScruffPose(.5,false).phase,'landing');
assert.equal(sampleScruffPose(.015,false).active,false);
let samples=0;
for(let i=0;i<=100;i++)for(const dragging of [false,true])for(const kink of [false,true]){
 const p=sampleScruffPose(i/100,dragging,i/6,kink);
 assert(p.rings.length===9&&p.legs.length===4);assert(Math.abs(p.swing)<=.05);
 assert(p.rings.every((r,k)=>r.every(Number.isFinite)&&r[2]>=0&&r[3]>=0&&(k===0||r[1]>p.rings[k-1][1])));
 assert(p.head.scale>=.83-1e-9&&p.head.scale<=1&&Number.isFinite(p.head.x+p.head.y));
 for(const c of [...p.legs,p.tail])for(let j=0;j<=24;j++){const v=sampleScruffCurve(c,j/24);assert(v.every(Number.isFinite));assert(scruffRadius(c,j/24)>0);samples++;}
}
const held=sampleScruffPose(1,true,0);
assert(held.legs.every(c=>c.points[3][1]>c.points[0][1]+55),'懸空四足朝地面自然垂下');
assert(held.tail.points[3][1]>held.tail.points[0][1]+80);
assert.deepEqual(sampleScruffRing(SCRUFF_HELD_RINGS,0),Array.from(SCRUFF_HELD_RINGS[0]));
assert.deepEqual(sampleScruffRing(SCRUFF_HELD_RINGS,1),Array.from(SCRUFF_HELD_RINGS.at(-1)));
console.log(JSON.stringify({samples,poses:404,limbs:4,deskHidden:held.active}));

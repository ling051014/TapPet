import assert from 'node:assert/strict';
import {orbitDrag,orbitPointerStep} from '../src/orbitGesture.js';
let count=0;
for(const h of [120,240,360,420,720,1080]){
 const right=orbitDrag(0,24.5,40,0,h),left=orbitDrag(0,24.5,-40,0,h);
 assert(right.azimuth<0&&left.azimuth>0);assert.equal(right.elevation,24.5);
 assert(Math.abs(orbitDrag(right.azimuth,right.elevation,-40,0,h).azimuth)<1e-9);
 assert(orbitDrag(0,24.5,0,15,h).elevation>24.5);assert(orbitDrag(0,24.5,0,-15,h).elevation<24.5);
 assert.equal(orbitDrag(0,24.5,0,10000,h).elevation,80);assert.equal(orbitDrag(0,24.5,0,-10000,h).elevation,6);
 count+=7;
}
assert.deepEqual(orbitDrag(0,24.5,NaN,5,420),{azimuth:0,elevation:24.5});count++;
let s={startX:10,startY:20,x:10,y:20,travel:0,dragging:false};
s=orbitPointerStep(s,11,21);assert(!s.dragging&&s.dx===0&&s.dy===0);
s=orbitPointerStep(s,15,21);assert(s.dragging&&s.dx===5&&s.dy===1);
s=orbitPointerStep(s,17,22);assert(s.dx===2&&s.dy===1);count+=3;
console.log('orbit assertions: '+count);

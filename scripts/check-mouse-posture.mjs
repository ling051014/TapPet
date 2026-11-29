import assert from 'node:assert/strict';
import {CAT_RIG,RIG_SHOULDER_Y,solveMousePosture} from '../src/catPoseRig.js';
const dist=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
let samples=0,maxDrop=0;
for(const n of [2,3]){
 const h=n===2?CAT_RIG.shoulderHeight2D:RIG_SHOULDER_Y;
 for(let x=-2;x<=-.5;x+=.05)for(let y=.4;y<=1.8;y+=.05)for(const z of n===3?[.4,.8,1.2]:[0]){
  const shoulder=n===2?[0,0]:[0,0,0],target=n===2?[x*h,y*h]:[x*h,-y*h,z*h];
  const q=solveMousePosture([{shoulder,target,weight:2}],h,n);
  assert(q.chest.every(Number.isFinite)&&q.seat.every(Number.isFinite));
  assert(q.angle>=0&&q.angle<=.68+1e-9);
  assert(Math.abs(q.chest[1])<=h*(1-Math.cos(.68))+1e-9);
  if(n===3)assert(q.seat[1]===0);
  assert(dist(shoulder.map((v,i)=>v+q.chest[i]+q.seat[i]),target)<=dist(shoulder,target)+1e-7);
  maxDrop=Math.max(maxDrop,Math.abs(q.chest[1])/h);samples++;
 }
}
for(const [shoulder,target] of [[[180,191],[42,356]],[[235,180],[46,360]]]){
 const h=113,q=solveMousePosture([{shoulder,target,weight:2}],h);
 assert(dist(shoulder.map((v,i)=>v+q.chest[i]+q.seat[i]),target)<h*(CAT_RIG.upperRatio+CAT_RIG.lowerRatio),'常見單獨握鼠應能到達');
}
console.log(JSON.stringify({samples,maxChestDropRatio:maxDrop}));

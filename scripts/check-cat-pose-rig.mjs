import assert from 'node:assert/strict';
import {CAT_RIG,RIG_SHOULDER_Y,forelimbLengths,solveChestReach,limitChestLean,solveForelimb,limitForepaw,sampleForelimb} from '../src/catPoseRig.js';
const dist=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
let samples=0,maxError=0;
for(const n of [2,3]){
 const h=n===2?CAT_RIG.shoulderHeight2D:RIG_SHOULDER_Y,[upper,lower]=forelimbLengths(h);
 for(let x=-20;x<=20;x++)for(let y=-18;y<=18;y++)for(const z of n===3?[-11,0,11]:[0]){
  const a=Array(n).fill(0),b=n===2?[x*h/10,y*h/10]:[x*h/10,y*h/10,z*h/10],q=solveForelimb(a,b,h,n===2?[0,1]:[0,0,-1]);
  const err=Math.max(Math.abs(dist(a,q.elbow)-upper),Math.abs(dist(q.elbow,q.end)-lower));maxError=Math.max(maxError,err);
  assert(err<1e-7);assert(dist(a,limitForepaw(a,b,h))<=upper+lower+1e-8);
  let prev=a,total=0;for(let i=1;i<=24;i++){const p=sampleForelimb(a,q.elbow,q.end,i/24);total+=dist(prev,p);prev=p;}assert(total<=upper+lower+1e-7);samples++;
 }
}
const h=CAT_RIG.shoulderHeight2D,g={shoulder:[185,189],target:[42,358],weight:1};
const offset=solveChestReach([g],h,[[-h*.86,h*.86],[0,h*.62]]);
assert(offset[0]<0&&offset[1]>0);assert(dist(g.shoulder.map((v,i)=>v+offset[i]),g.target)<h*1.35);
console.log(JSON.stringify({samples,maxError,offset}));

for(const h of [113,1.0584])for(const offset of [[h,-h,h],[h,h],[-h,h],[-h,-h,h]]){
 const q=limitChestLean(offset,h);const xy=q.length===2?Math.abs(q[0]):Math.hypot(q[0],q[2]);
 assert(xy<=h*Math.sin(.30)+1e-8);assert(Math.abs(q[1])<=h*(1-Math.cos(.30)+.025)+1e-8);
}

import assert from 'node:assert/strict';
import {CAT_RIG,RIG_SHOULDER_Y,chestInfluence,solveMousePosture,solveAnchoredReach,limitForepaw} from '../src/catPoseRig.js';
const dist=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
assert.equal(chestInfluence(0),0);
assert.equal(chestInfluence(CAT_RIG.pelvisLock),0);
assert.equal(chestInfluence((1-.84)/.5),0,'2.5D 臀部與尾巴根固定');
assert.equal(chestInfluence(1),1);
let samples=0,maxDrop=0;
for(const n of [2,3]){
 const h=n===2?CAT_RIG.shoulderHeight2D:RIG_SHOULDER_Y;
 assert.deepEqual(solveAnchoredReach([],h,n),Array(n).fill(0));
 for(let x=-2;x<=-.5;x+=.05)for(let y=.4;y<=1.8;y+=.05)for(const z of n===3?[.4,.8,1.2]:[0]){
  const shoulder=Array(n).fill(0),target=n===2?[x*h,y*h]:[x*h,-y*h,z*h];
  const goal={shoulder,target,weight:2},q=solveMousePosture([goal],h,n);
  assert(q.chest.every(Number.isFinite)&&Number.isFinite(q.angle));
  assert.deepEqual(q.seat,Array(n).fill(0),'無論目標多遠，座位平移都必須為零');
  assert.deepEqual(q.chest,solveAnchoredReach([goal],h,n));
  assert(Math.abs(q.chest[0])<=h*CAT_RIG.reachLateral+1e-8);
  assert(Math.abs(q.chest[1])<=h*CAT_RIG.reachLower+1e-8);
  if(n===3)assert(q.chest[2]>=0&&q.chest[2]<=h*CAT_RIG.reachForward+1e-8);
  const reached=shoulder.map((v,i)=>v+q.chest[i]);
  assert(dist(reached,target)<=dist(shoulder,target)+1e-7);
  assert(dist(reached,limitForepaw(reached,target,h))<=h*(CAT_RIG.upperRatio+CAT_RIG.lowerRatio)+1e-7);
  maxDrop=Math.max(maxDrop,Math.abs(q.chest[1])/h);samples++;
 }
}
for(const [shoulder,target] of [[[185,189],[42,340]],[[246,179],[46,340]]]){
 const h=CAT_RIG.shoulderHeight2D,q=solveMousePosture([{shoulder,target,weight:2}],h);
 assert(dist(shoulder.map((v,i)=>v+q.chest[i]),target)<h*(CAT_RIG.upperRatio+CAT_RIG.lowerRatio),'兩種配列中立滑鼠位置必須可達');
}
const dual=[{shoulder:[185,189],target:[42,340],weight:2},{shoulder:[249,189],target:[301,351],weight:1}];
const q=solveMousePosture(dual,113);
assert.deepEqual(q.seat,[0,0]);
assert(dist(q.chest,solveAnchoredReach(dual.slice().reverse(),113,2))<1e-7,'同時操作不依目標順序跳位');
console.log(JSON.stringify({samples,maxDrop,pelvisTranslation:0}));

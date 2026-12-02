import assert from 'node:assert/strict';
import {CAT_RIG,RIG_SHOULDER_Y,limitCompanionPaw} from '../src/catPoseRig.js';
const d=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
for(const h of [CAT_RIG.shoulderHeight2D,RIG_SHOULDER_Y*.9]){
 const left=[-h*.22,h*.64],right=[h*.22,h*.64];
 const nearL=[-h*.28,h*.51],nearR=[h*.28,h*.51];
 assert.deepEqual(limitCompanionPaw(left,nearL,h),nearL);
 assert.deepEqual(limitCompanionPaw(right,nearR,h),nearR);
 for(const [origin,far] of [[left,[h*2,-h]],[right,[-h*2,-h]]]){
  const result=limitCompanionPaw(origin,far,h);
  assert(d(origin,result)<=h*1.080001,'陪伴動作不得超過短距離前爪範圍');
  assert(d(origin,result)>0,'超界時仍應保留伸爪方向');
 }
 const l3=[-h*.22,h*.64,0],r3=[h*.22,h*.64,0];
 for(const [origin,target] of [[l3,[h*2,h*3,h*2]],[r3,[-h*2,h*3,-h*2]]]){
  const result=limitCompanionPaw(origin,target,h);
  assert(d(origin,result)<=h*1.080001,'3D 陪伴前爪不可跨越最大長度');
 }
}
assert.deepEqual(limitCompanionPaw([0,0],[Number.NaN,0],100),[0,0]);
console.log('2.5D / 3D 陪伴手部工作區與左右對稱限制通過');

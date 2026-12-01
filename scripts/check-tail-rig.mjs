import assert from 'node:assert/strict';
import {tailCurveLength,tailTapControls,tailCubicPoint,tailCubicFromSamples,seatedTailControls,fitTailLength,TAIL_MODEL_LENGTH,TAIL_SCREEN_LENGTH,tailSegments2D,limitTailBend} from '../src/tailMotion.js';
const dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
const root=[0,.26,-.66],base=seatedTailControls(root);
assert(Math.abs(tailCurveLength(base)-TAIL_MODEL_LENGTH)<1e-8);
const restored=tailCubicFromSamples(base[0],tailCubicPoint(base,.2),tailCubicPoint(base,.8),base[3]);
assert(restored.every((q,i)=>dist(q,base[i])<1e-8),'多段曲線重建誤差');
let reachable=0,rejected=0,maxError=0;
for(const dimension of [2,3])for(let i=0;i<=120;i++){
 const len=dimension===2?TAIL_SCREEN_LENGTH:TAIL_MODEL_LENGTH,r=Array(dimension).fill(0),tip=dimension===2?[len*i/100,len*.17]:[len*i/100,.08,.13],side=dimension===2?[1,-.4]:[1,.6,-.4];
 const c=tailTapControls(r,tip,len,side);
 if(!c){rejected++;continue;}reachable++;
 assert(dist(c[0],r)<1e-9&&dist(c[3],tip)<1e-9,'尾根或鍵帽落點移動');
 const error=Math.abs(tailCurveLength(c)-len);maxError=Math.max(maxError,error/len);assert(error/len<.001,'尾巴因按鍵伸縮');
 let last=null;
 for(let j=0;j<=60;j++){const q=tailCubicPoint(c,j/60);if(last){const advance=q.reduce((sum,v,k)=>sum+(v-last[k])*(tip[k]-r[k]),0);assert(advance>=-1e-7,'曲線沿鍵帽方向折返');}last=q;}
}
assert(reachable>0&&rejected>0);
assert.equal(tailTapControls(root,[2,.1,1.5],TAIL_MODEL_LENGTH,[1,.6,-.4]),null);
const p={startX:0,startY:0,cp1X:40,cp1Y:-20,cp2X:65,cp2Y:-80,endX:55,endY:-100};
assert.equal(tailSegments2D(p,0).length,1);assert.equal(tailSegments2D(p,1).length,4);
console.log(JSON.stringify({reachable,rejected,maxError}));

for(const c of [[[0,0],[130,-20],[-40,-55],[55,-100]],[[0,0,0],[1.3,-.2,0],[-.4,1.2,-.1],[.55,1,0]]]){
 const fitted=limitTailBend(c),axis=c[3].map((v,i)=>v-c[0][i]);let last=fitted[0];
 for(let i=1;i<=100;i++){const p=tailCubicPoint(fitted,i/100);assert(p.reduce((s,v,k)=>s+(v-last[k])*axis[k],0)>=-1e-7,'普通尾巴不得折返');last=p;}
 assert.deepEqual(fitted[0],c[0]);assert.deepEqual(fitted[3],c[3]);
}

import assert from 'node:assert/strict';
import {APPEARANCE_VARIANTS,sampleHandover,handoverTiming} from '../src/appearanceMotion.js';
import {emotionalTailControls,tailCubicPoint} from '../src/tailMotion.js';
import {handoverTailControls,handoverTailRoot3D,handoverTail3D} from '../src/handoverForm.js';
import {handoverRump2D} from '../src/handoverShape2d.js';
const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
function metrics(c){
 const pts=Array.from({length:129},(_,i)=>tailCubicPoint(c,i/128)),tip=pts.at(-1);
 let length=0;for(let i=1;i<pts.length;i++)length+=distance(pts[i],pts[i-1]);
 const h=pts.map(p=>p[1]),chord=distance(pts[0],tip);
 const bend=Math.max(...pts.map((p,i)=>distance(p,tip.map(v=>v*i/128))));
 return {pts,tip,length,chord,bend,minY:Math.min(...h),maxY:Math.max(...h)};
}
let poses=0,frames=0,minFloor=Infinity,minLowBend=Infinity,maxLowChord=0,maxDelta=0;
for(let k=0;k<=200;k++)for(const lash of [-1.5,-.75,0,.75,1.5]){
 const lift=k/100-1,c=emotionalTailControls(lift,lash,1,.3,.43),m=metrics(c);
 assert.deepEqual(c[0],[0,0,0]);assert(c[1][0]===0&&c[1][2]<0,'尾根固定、首先向後延伸');
 assert(Math.abs(m.length-1.43)<.002,'降尾不可伸縮長度');
 assert(m.minY>=-.431,'尾巴不可穿過可用垂直空間');
 assert(m.pts.every(p=>p.every(Number.isFinite)));
 if(lift<=-.60){
   assert(m.minY<-.28&&m.bend>.16&&m.chord/m.length<.88,'低垂尾巴仍是水平直桿');
   minLowBend=Math.min(minLowBend,m.bend);maxLowChord=Math.max(maxLowChord,m.chord/m.length);
 }
 if(lift>=0&&Math.abs(lash)<.01)assert(m.tip[1]>1.19,'中立進出場應直立');
 if(k>0){
   const prev=emotionalTailControls((k-1)/100-1,lash,1,.3,.43);
   const delta=Math.max(...m.pts.map((p,i)=>distance(p,tailCubicPoint(prev,i/128))));
   assert(delta<.17,'降尾過渡跳動');maxDelta=Math.max(maxDelta,delta);
 }
 poses++;
}
for(const variant of APPEARANCE_VARIANTS){
 const t=handoverTiming(variant),duration=t.approach+t.contact+t.depart+t.settle;
 for(let ms=0;ms<duration;ms+=20){
  const pair=sampleHandover(variant,ms);
  for(const p of [pair.outgoing,pair.incoming]){
   if(p.hidden||p.stand<.999)continue;
   const root=handoverTailRoot3D(p),c=handoverTailControls(p),m=metrics(c),rump=handoverRump2D(p);
   assert.deepEqual(handoverTail3D(p,0,c),root);
   assert(Math.abs(root[0])<1e-8,'尾根離開臀部中軸');
   minFloor=Math.min(minFloor,root[1]+m.minY);
   assert(root[1]+m.minY>=.179,'3D 尾部穿過桌面');
   const yaw=p.facing*Math.PI/2,co=Math.cos(yaw),si=Math.sin(yaw);
   const y2=Math.max(...m.pts.map(v=>rump.y+110*(-v[1]+.20*(v[2]*co-v[0]*si))));
   assert(Number.isFinite(y2),'2.5D 投影不合法');
   if(p.tailLift<=-.59)assert(m.minY<-.28&&m.bend>.16&&m.chord/m.length<.88,'交接反應仍停留在水平直桿');
   if(p.tailLift>=0&&Math.abs(p.tail)<.001)assert(m.tip[1]>1.19,'走路及友善反應尾巴應上揚');
   frames++;
  }
 }
 // 反應平台必須維持對應尾姿，而不是停在降尾的中間插值。
 const peak=sampleHandover(variant,t.approach+t.contact*.5);
 if(variant==='airplane'||variant==='reluctant')assert(metrics(handoverTailControls(peak.outgoing)).tip[1]<-.23);
 if(variant==='puff'){assert(metrics(handoverTailControls(peak.outgoing)).tip[1]>1.19);assert(metrics(handoverTailControls(peak.incoming)).tip[1]<-.23);}
 if(variant==='glance')assert(metrics(handoverTailControls(peak.outgoing)).tip[1]>1.19);
 if(variant==='tail-flick')assert(metrics(handoverTailControls(peak.outgoing)).tip[1]>.90);
}
console.log(JSON.stringify({poses,frames,minFloor,minLowBend,maxLowChord,maxDelta}));

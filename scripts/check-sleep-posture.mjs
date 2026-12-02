import assert from 'node:assert/strict';
import {tailCurveLength,TAIL_MODEL_LENGTH} from '../src/tailMotion.js';
import {STRETCH_SHAPE,SLEEP_POSTURES,SLEEP_NAMES,SLEEP_SHAPES,SLEEP_NEIGHBORS,SleepPostureController,sleepTransition,sleepFrame,sleepBreathingShape,sleepRingPoint,sleepTorsoPoint,sleepHeadSupport,sleepHead,sleepLegStation,sleepLeg,SLEEP_LIMB_LENGTHS,sleepLegPoint,sleepTail,sleepCubic,sleepCanvasLayout} from '../src/sleepPosture.js';
const dist=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
let poses=0,vertices=0,rootChecks=0,transitions=0,minY=Infinity,minBodyVolume=Infinity,maxBodyVolume=0,maxBoneError=0,minLegArcRatio=1,maxJointStep=0;
function check(p,adjust=0,canvas=true){
 const head=sleepHead(p),neck=sleepFrame(p,1);
 assert(dist(head.center,neck.center)<.26,'頭頸必須重疊');
 assert(head.center[1]>=sleepHeadSupport(p)+.004-1e-8,'頭部穿桌');
 // 原 Catta 坐姿軀幹截面積分約 1.548（包括埋進頭部的上頸）。
 // 整段睡姿與翻身應保留足夠的胸腹體積，不可再縮到原本的三成。
 let vol=0,previous=sleepFrame(p,0);
 for(let j=1;j<=80;j++){const f=sleepFrame(p,j/80);vol+=Math.PI*f.width*f.height*dist(f.center,previous.center);previous=f;}
 minBodyVolume=Math.min(minBodyVolume,vol);maxBodyVolume=Math.max(maxBodyVolume,vol);
 assert(vol>=1.06&&vol<=1.48,'睡姿軀幹體積失衡');
 for(let k=0;k<=22;k++)for(let j=0;j<24;j++){const a=j*Math.PI/12,q=sleepTorsoPoint(p,k/22,Math.cos(a),Math.sin(a));minY=Math.min(minY,q[1]);assert(q.every(Number.isFinite)&&q[1]>=.004-1e-8,'軀幹不可穿桌');vertices++;}
 // 真正的承重區必須跨越連續縱向環，不得只測試沒有穿透桌面。
 let consecutive=0,longest=0,minGap=Infinity;
 for(let i=0;i<=44;i++){const f=sleepFrame(p,i/44),gap=f.center[1]-Math.hypot(f.width*f.right[1],f.height*f.up[1]);minGap=Math.min(minGap,gap);if(gap<=.018){longest=Math.max(longest,++consecutive);}else consecutive=0;}
 assert(minGap<.009&&longest>=10,'睡眠軀幹懸空，無連續支撐區域');
 if(p.headGround>=.98){
  const headGap=head.center[1]-sleepHeadSupport(p);
  assert(headGap>=.004&&headGap<.027,'躺姿頭部離開桌面');
  assert(longest>=23,'躺姿只靠腹部中央支撐，未完整落定');
  for(const station of [.22,.45,.70]){
   const f=sleepFrame(p,station),gap=f.center[1]-Math.hypot(f.width*f.right[1],f.height*f.up[1]);
   assert(gap>=.004&&gap<.035,'骨盆或肩胸仍懸空');
  }
 }
 for(let i=0;i<4;i++){
  const c=sleepLeg(p,i,adjust),f=sleepFrame(p,sleepLegStation(p,i));
  const d=c[0].map((v,k)=>v-f.center[k]),dot=(a,b)=>a.reduce((s,v,k)=>s+v*b[k],0);
  const a=dot(d,f.right)/f.width,b=dot(d,f.up)/f.height;
  assert(a*a+b*b<.13&&Math.min(f.width,f.height)-dist(c[0],f.center)>.14,'腿根的整圈需埋入胸腹，而不僅是中心點相接');
  const lengths=SLEEP_LIMB_LENGTHS[i<2?'fore':'hind'];
  const err=Math.max(Math.abs(dist(c[0],c[1])-lengths[0]),Math.abs(dist(c[1],c[3])-lengths[1]),Math.abs(dist(c[1],c[2])-lengths[1]*.79));
  maxBoneError=Math.max(maxBoneError,err);
  assert(err<1e-6,'睡姿關節骨長被縮放');
  assert(dist(c[0],c[3])<lengths[0]+lengths[1],'肢體過度伸長');
  let arc=0,prev=c[0];
  for(let u=1;u<=40;u++){const q=sleepLegPoint(c,u/40);assert(q.every(Number.isFinite)&&q[1]>.08,'腳掌或關節穿桌');arc+=dist(q,prev);prev=q;}
  const ratio=arc/(lengths[0]+lengths[1]);minLegArcRatio=Math.min(minLegArcRatio,ratio);
  assert(ratio>.92&&ratio<=1.000001,'關節曲線因過度平滑而縮短');
  rootChecks++;
 }
 const t=sleepTail(p);assert(dist(t[0],sleepFrame(p,.147).center)<.22,'尾根離開臀部');
 assert(Math.abs(tailCurveLength(t)-TAIL_MODEL_LENGTH)<.001,'睡姿尾巴長度改變');
 const tailTip=sleepCubic(t,1),tailLate=sleepCubic(t,.80),tailMid=sleepCubic(t,.65);
 assert(Math.abs(tailTip[1]-.10)<1e-8&&tailLate[1]<.12&&tailMid[1]<.16,'睡姿尾巴末段懸空');
 for(let u=0;u<=20;u++){const q=sleepCubic(t,u/20);assert(q.every(Number.isFinite)&&q[1]>=.10-1e-8,'尾巴穿桌');if(u>0)assert(q[1]<=sleepCubic(t,(u-1)/20)[1]+1e-8,'熟睡尾巴不應重新翹起');}
 // 尾巴退出臀部後不得穿過胸腹；沿脊柱尋找對應橢圓截面。
 for(let u=9;u<=20;u++){const q=sleepCubic(t,u/20);let best=Infinity,station=0,radial=Infinity;for(let i=1;i<40;i++){const f=sleepFrame(p,i/40),d=q.map((v,j)=>v-f.center[j]),dot=(a,b)=>a.reduce((s,v,j)=>s+v*b[j],0),ax=Math.abs(dot(d,f.forward));if(ax<best){best=ax;station=i/40;radial=Math.hypot(dot(d,f.right)/f.width,dot(d,f.up)/f.height);}}if(station>.025&&station<.975)assert(radial>1.10,'尾巴中後段穿入軀幹');}
 if(canvas){const g=sleepCanvasLayout(p);assert.equal(g.segments.length,25);assert(g.outline.length>10);assert(g.segments.flat().every(Number.isFinite));assert(dist(g.segments.at(-1).slice(4),g.start)<1e-8);}
 poses++;
}
for(const id of SLEEP_POSTURES){
 check(SLEEP_SHAPES[id]);
 for(const next of SLEEP_NEIGHBORS[id]){
  let prev=null;for(let i=0;i<=100;i++){const q=sleepTransition(SLEEP_SHAPES[id],SLEEP_SHAPES[next],i/100);check(q.shape,q.adjust,i%10===0);
   const sample=[sleepHead(q.shape).center,...Array.from({length:4},(_,j)=>sleepLeg(q.shape,j,q.adjust)).flat(),sleepTail(q.shape)[3]];
   if(prev){const step=Math.max(...sample.map((p,j)=>dist(p,prev[j])));maxJointStep=Math.max(maxJointStep,step);assert(step<.065,'翻身關節座標跳動');}prev=sample;}
  transitions++;
 }
}
let seen=new Set(),seed=373;const r=()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;};
const c=new SleepPostureController(r);
for(let i=0;i<120000;i++){const q=c.step(1/60,true,1);seen.add(q.id);if(q.transitioning)assert.notEqual(q.id,q.target);}
assert(seen.size===7,'長時間睡姿未自動輪替');
for(const id of SLEEP_POSTURES){c.seek(id);c.request(SLEEP_NEIGHBORS[id][0]);for(let i=0;i<55;i++)c.step(1/60,true,1);const a=c.sample(),copy=new SleepPostureController(()=>0);copy.adopt(c);assert.deepEqual(copy.sample(),a,'模式切換重設睡姿');c.step(1/60,false,.92);assert(dist(sleepHead(c.sample().shape).center,sleepHead(a.shape).center)<.1,'喚醒瞬移');c.step(1/60,false,0);assert.equal(c.sample().id,'loaf');}
console.log(JSON.stringify({poses,vertices,rootChecks,transitions,minY,minBodyVolume,maxBodyVolume,autoPostures:[...seen]}));

const p=STRETCH_SHAPE,h=sleepHead(p),back=[];
for(let i=0;i<=100;i++){const t=i/100;for(let j=0;j<56;j++){const a=j*Math.PI/28;const q=sleepTorsoPoint(p,t,Math.cos(a),Math.sin(a));assert(q[1]>.035);if(t>=.12&&t<=.55)back.push(q[1]);}}
const crest=Math.max(...back),headTop=h.center[1]+.43;
assert(crest-headTop>.22,'伸懶腰背部必須高過頭頂');
for(let i=0;i<4;i++){const q=sleepLeg(p,i),f=sleepFrame(p,i<2?.60:.244),d=q[3].map((v,j)=>v-q[0][j]);assert(Math.abs(q[3][1]-.13)<.025,'伸懶腰腳掌須落地');if(i<2)assert(d.reduce((s,v,j)=>s+v*f.forward[j],0)>.48,'前腿沒有前伸');assert(dist(q[0],q[3])<1.03);}
const layout=sleepCanvasLayout(p);assert.equal(layout.segments.length,25);assert(Math.min(...layout.outline.map(q=>q[1]))<layout.head[1]-56,'2.5D 弓背投影不明顯');
console.log(JSON.stringify({stretchCrest:crest,headTop,backAboveHead:crest-headTop,forelegs:[sleepLeg(p,0)[3],sleepLeg(p,1)[3]],hindlegs:[sleepLeg(p,2)[3],sleepLeg(p,3)[3]]}));

for(const id of SLEEP_POSTURES){
 const shape=SLEEP_SHAPES[id],layout=sleepCanvasLayout(shape);
 const w=Math.max(...layout.outline.map(q=>q[0]))-Math.min(...layout.outline.map(q=>q[0]));
 assert(w>(id==='loaf'?165:215),'2.5D 軀幹投影過短，造成大頭小身');
}

// 曲面法線直接取截面參數的兩條切線，而非只測頂點是否穿桌。
// 使用 3D 原網格的 44 個縱向環，排除自然收束的頭頸與臀端極點。
const sub3=(a,b)=>a.map((v,i)=>v-b[i]),dot3=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const cross3=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
function surfaceNormal(shape,t,angle){
 const e=1e-4,point=(u,a)=>sleepTorsoPoint(shape,u,Math.cos(a),Math.sin(a));
 const n=cross3(sub3(point(t+e,angle),point(t-e,angle)),sub3(point(t,angle+e),point(t,angle-e)));
 const len=Math.hypot(...n);
 assert(len/(4*e*e)>.025,'軀幹曲面退化或折疊');
 return n.map(v=>v/len);
}
let maxNormalStep=0,loafNormalStep=0;
function checkSilhouette(shape,id){
 for(let row=4;row<39;row++)for(let col=0;col<24;col++){
  const a=col*Math.PI/12,n=surfaceNormal(shape,row/44,a),m=surfaceNormal(shape,(row+1)/44,a);
  const deg=Math.acos(Math.max(-1,Math.min(1,dot3(n,m))))*180/Math.PI;
  maxNormalStep=Math.max(maxNormalStep,deg);
  if(id==='loaf')loafNormalStep=Math.max(loafNormalStep,deg);
  assert(deg<15,id+': 相鄰軀幹截面法線突然轉折 '+deg);
 }
}
for(const id of SLEEP_POSTURES){
 checkSilhouette(SLEEP_SHAPES[id],id);
 for(const next of SLEEP_NEIGHBORS[id])for(let i=0;i<=10;i++)checkSilhouette(sleepTransition(SLEEP_SHAPES[id],SLEEP_SHAPES[next],i/10).shape,id+'-'+next);
}
checkSilhouette(STRETCH_SHAPE,'awake-stretch');
assert(loafNormalStep<9,'香箱睡背部仍呈分段鼓包');
console.log(JSON.stringify({maxNormalStep,loafNormalStep}));
// 側睡本身必須側躺、頭頰貼近桌面，並收妥上側四肢；不是只修正通用離地高度。
// 半徑與正式 Catta 頭部相同，保持原始頭部大小。
const sideShape=SLEEP_SHAPES.side,sideHead=sleepHead(sideShape);
const headR=[.86*.72*.86*.94,.66*.72*.86*1.01,.70*.72*.86];
const cheekGap=sideHead.center[1]-Math.hypot(headR[0]*Math.sin(sideHead.roll)*Math.cos(sideHead.pitch),headR[1]*Math.cos(sideHead.roll)*Math.cos(sideHead.pitch),headR[2]*Math.sin(sideHead.pitch));
assert(Math.abs(sideShape.roll-Math.PI/2)<.02&&cheekGap>=0&&cheekGap<.035,'側睡未側躺或頭頰懸空');
for(const i of [0,2]){
 const lower=sleepLeg(sideShape,i)[3],upper=sleepLeg(sideShape,i+1)[3];
 assert(lower[1]<.15&&upper[1]<.38,'側睡腳掌僵直懸空');
 assert(dist(lower,upper)>.24,'側睡上下腳掌重疊');
}
console.log(JSON.stringify({sideCheekGap:cheekGap,sideFeet:[0,1,2,3].map(i=>sleepLeg(sideShape,i)[3][1])}));

// 七種姿勢與翻身同時呼吸：胸腹幾何真正形變，頭部與承重腳掌不隨輪廓漂移。
let minRise=Infinity,minProjected=Infinity,maxPawDrift=0;
for(const id of SLEEP_POSTURES){
 const pose=SLEEP_SHAPES[id],low=sleepBreathingShape(pose,-.48),high=sleepBreathingShape(pose,.48);
 const top=f=>f.center[1]+Math.hypot(f.width*f.right[1],f.height*f.up[1]);
 const rise=top(sleepFrame(high,.50))-top(sleepFrame(low,.50));minRise=Math.min(minRise,rise);
 const lo=sleepCanvasLayout(low),hi=sleepCanvasLayout(high);
 const contour=Math.max(...lo.segments.flat().map((v,i)=>Math.abs(v-hi.segments.flat()[i])));minProjected=Math.min(minProjected,contour);
 const paws=Math.max(...[0,1,2,3].map(i=>dist(sleepLeg(low,i)[3],sleepLeg(high,i)[3])));maxPawDrift=Math.max(maxPawDrift,paws);
 assert(rise>.04&&contour>2,id+': 胸腹沒有可見的呼吸起伏');
 assert(paws<.025&&dist(sleepHead(low).center,sleepHead(high).center)<1e-8,id+': 呼吸拖動頭部或腳掌');
 for(const b of [-.75,.75]){
  const p=sleepBreathingShape(pose,b);
  check(p,0,true);checkSilhouette(p,id+'-breath');
  assert(dist(sleepRingPoint(sleepFrame(p,.5),.6,.8),sleepTorsoPoint(p,.5,.6,.8))<1e-9,'環取樣與正式曲面不一致');
  for(const next of SLEEP_NEIGHBORS[id])for(let i=0;i<=10;i++){
   const q=sleepTransition(pose,SLEEP_SHAPES[next],i/10),shape=sleepBreathingShape(q.shape,b);
   check(shape,q.adjust,false);checkSilhouette(shape,id+'-'+next+'-breath');
  }
 }
}
assert(sleepBreathingShape(STRETCH_SHAPE,.75)===STRETCH_SHAPE,'熟睡呼吸不可覆寫清醒伸懶腰');
console.log(JSON.stringify({minRise,minProjected,maxPawDrift,posesIncludingBreath:poses,maxNormalStep}));

// 沿自身脊柱比較四腳跨度，不靠旋轉相機或改變名稱假裝是不同睡姿。
function features(p){
 const f=sleepFrame(p,.5),h=sleepHead(p),feet=[0,1,2,3].map(i=>sleepLeg(p,i));
 const axial=feet.map(q=>dot3(sub3(q[3],f.center),f.forward));
 const extensions=feet.map(q=>dot3(sub3(q[3],q[0]),f.forward));
 return {span:Math.max(...axial)-Math.min(...axial),extensions,feet,head:h};
}
const postureFeatures=Object.fromEntries(SLEEP_POSTURES.map(id=>[id,features(SLEEP_SHAPES[id])]));
const L=postureFeatures.loaf,P=postureFeatures.prone,C=postureFeatures.curl,S=postureFeatures.side,F=postureFeatures.face,E=postureFeatures.stretch,B=postureFeatures.belly;
assert(L.span<.90&&L.head.center[1]>.70&&L.feet.every(q=>q[3][1]<.16),'香箱睡沒有收爪');
assert(P.extensions[0]>.48&&P.extensions[1]>.48&&P.feet[0][3][1]<.17,'趴睡前掌未伸出');
assert(C.span<.70&&C.extensions[0]<0&&C.extensions[2]>0&&SLEEP_SHAPES.curl.headTurn>.7,'蜷縮沒有向內收腿與回頭');
assert(S.span<1.50&&S.extensions[0]<.30&&S.extensions[1]<.40,'側睡沒有屈肢');
assert(E.span>S.span*2&&E.extensions[0]>.72&&E.extensions[1]>.72&&E.extensions[2]<-.65&&E.extensions[3]<-.65,'伸展睡仍與側睡相似');
assert(E.feet.every(q=>q[3][1]<.33)&&SLEEP_SHAPES.stretch.length>SLEEP_SHAPES.side.length*1.20,'伸展睡不夠舒展或腳掌懸空');
assert(SLEEP_SHAPES.belly.roll>2.95&&B.feet.every(q=>q[3][1]>.65)&&B.span<.85,'仰睡腹面沒有翻正或四肢未收');
const faceVector=sub3(F.feet[1][3],F.head.center);
const sy=Math.sin(F.head.yaw),cy=Math.cos(F.head.yaw),sx=Math.sin(F.head.pitch),cx=Math.cos(F.head.pitch),sz=Math.sin(F.head.roll),cz=Math.cos(F.head.roll);
const x1=cy*faceVector[0]-sy*faceVector[2],y1=faceVector[1],z1=sy*faceVector[0]+cy*faceVector[2],y2=cx*y1+sx*z1,z2=-sx*y1+cx*z1;
const faceContact=Math.hypot((cz*x1+sz*y2)/headR[0],(-sz*x1+cz*y2)/headR[1],z2/headR[2]);
assert(faceContact>.88&&faceContact<1.18,'遮臉睡的前掌藏進頭部或沒有靠近臉頰');
console.log(JSON.stringify({postureSpans:Object.fromEntries(SLEEP_POSTURES.map(id=>[id,postureFeatures[id].span])),faceContact,stretchToSide:E.span/S.span}));

// 六個躺姿需讓頭和身體共同支撐；香箱睡仍可抬頭，不強制所有睡姿一樣。
const groundReport={};
for(const id of SLEEP_POSTURES){
 const shape=SLEEP_SHAPES[id],head=sleepHead(shape),gap=head.center[1]-sleepHeadSupport(shape);
 let nearRings=0;for(let row=0;row<=44;row++){const f=sleepFrame(shape,row/44);if(f.center[1]-Math.hypot(f.width*f.right[1],f.height*f.up[1])<=.018)nearRings++;}
 assert(id==='loaf'?gap>.25:gap<.015&&nearRings>=23,id+': 頭身未落定');
 groundReport[id]={headGap:gap,nearRings};
}
console.log(JSON.stringify({groundReport}));

console.log(JSON.stringify({fixedLimbLengths:SLEEP_LIMB_LENGTHS,maxBoneError,minLegArcRatio,maxJointStep,boneChecks:rootChecks}));

// 七個正式睡姿的 2.5D 頭頸連接須連續；固定頭部中心及身體取樣站不變。
for(const id of SLEEP_POSTURES){
 const layout=sleepCanvasLayout(SLEEP_SHAPES[id]);
 assert(dist(layout.spine(.24),layout.head)<1e-9,id+' 頭部中心位移');
 for(const station of [.30,.38,.47,.57,.97]){
  const a=layout.spine(station-.0001),b=layout.spine(station+.0001);
  assert(dist(a,b)<.25,id+' 頭頸取樣不連續：'+station);
 }
}
console.log('七個睡姿的 2.5D 頭頸取樣連續性通過');

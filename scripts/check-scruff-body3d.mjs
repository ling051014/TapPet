import assert from 'node:assert/strict';
import {SCRUFF_3D as S,SCRUFF_TORSO_RINGS,scruffTorsoSection3D,scruffTorsoPoint3D,scruffJointLocal3D,scruffLimbOffsets3D,scruffLimbRadius3D,scruffTailDelta3D} from '../src/scruffBody3d.js';
// Actual Catta head radii and torso height (catForm3d.ts and CAT_RIG).
const headR=[.86*.72*.86*.94,.66*.72*.86*1.01,.70*.72*.86],top=2.5*.98*.72;
const norm=v=>Math.hypot(...v),dist=(a,b)=>norm(a.map((v,i)=>v-b[i]));
let vertices=0,joints=0,tail=0,headOverlap=0;
let lastY=-Infinity;
for(let k=0;k<=1000;k++){
 const t=k/1000,r=scruffTorsoSection3D(t);
 assert(r.y>lastY,'高度必須單調、不能折回或翻面');lastY=r.y;
 if(k>0)assert(r.width>0&&r.depth>0,'不可中途收成零截面');
 assert(r.width<=.461&&r.depth<=.426);
 for(let a=0;a<=56;a++){
  const th=a/56*Math.PI*2,p=scruffTorsoPoint3D(t,Math.cos(th),Math.sin(th));
  assert(p.every(Number.isFinite));
  // Head ellipsoid in its own rotated frame: torso must genuinely enter head volume.
  const x=p[0]-S.head[0],y=p[1]-S.head[1],z=p[2]-S.head[2];
  // Inverse YXZ rotation, using actual target pitch/yaw/roll.
  const cy=Math.cos(-S.headYaw),sy=Math.sin(-S.headYaw),cx=Math.cos(-S.headPitch),sx=Math.sin(-S.headPitch),cz=Math.cos(-S.headRoll),sz=Math.sin(-S.headRoll);
  const ax=cy*x+sy*z,az=-sy*x+cy*z,ay=cx*y-sx*az,bz=sx*y+cx*az,bx=cz*ax-sz*ay,by=sz*ax+cz*ay;
  if((bx/headR[0])**2+(by/headR[1])**2+(bz/headR[2])**2<.70)headOverlap++;
  vertices++;
 }
 const a=scruffTorsoPoint3D(t,1,0),b=scruffTorsoPoint3D(t,Math.cos(Math.PI*2),Math.sin(Math.PI*2));assert(dist(a,b)<1e-8);
}
assert(headOverlap>1500,'頭部與背側上身必須有充分實際重疊，不能是分離的頭塊');
const g=S.grip,base=scruffTorsoSection3D(.60),upper=scruffTorsoSection3D(.975);
assert(g[1]>S.head[1]+headR[1]+.10,'後頸抓握點高於頭頂');
assert(S.head[2]-g[2]>.50,'抓握點必須在頭部後方而非頭頂正中');
assert(upper.width<base.width*.25&&upper.depth<base.depth*.27,'被抓起的後頸形成真實漸縮');
for(const front of [true,false])for(const side of [-1,1]){
 const t=(front?1.0584:.43)/top,sec=scruffTorsoSection3D(t);
 const p=scruffJointLocal3D(sec.width,sec.center,sec.depth,sec.y,side,front);
 const d=(p[0]/sec.width)**2+((p[2]-sec.center)/sec.depth)**2;
 assert(d<.40,'前後腳根須深入真正軀幹');
 const o=scruffLimbOffsets3D(front,side);
 assert(o.end[1]<o.joint[1]&&o.joint[1]<0&&o.distal[1]<o.joint[1]&&o.distal[1]>o.end[1]);
 assert(o.end[0]*side<=0,'腳掌不能往兩側張成大字型');
 assert(norm(o.end)<(front?.66:.48),'不可為了垂爪把腿拉成細長直桿');
 assert(front?o.distal[2]>o.joint[2]:o.distal[2]<o.joint[2],'前肘和後膝須有不同的彎曲方向');
 assert(scruffLimbRadius3D(front,0)>scruffLimbRadius3D(front,.79)&&scruffLimbRadius3D(front,1)>scruffLimbRadius3D(front,.79));
 for(let j=0;j<=100;j++)assert(scruffLimbRadius3D(front,j/100)>0);
 joints++;
}
for(let k=0;k<=100;k++)for(const kink of [true,false]){
 assert(scruffTailDelta3D(0,k*.13,kink).every(v=>v===0));
 for(let u=0;u<=20;u++){const p=scruffTailDelta3D(u/20,k*.13,kink);assert(p.every(Number.isFinite));tail++;}
}
console.log(JSON.stringify({vertices,joints,tail,headOverlap,gripAboveHead:g[1]-S.head[1]-headR[1],gripBehindHead:S.head[2]-g[2]}));

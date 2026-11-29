import {CAT_RIG,solveForelimb} from './catPoseRig.js';
/** 共用角色形體基準。2.5D 以邏輯像素半寬、3D 以模型尺度校正；
 * 只調整解剖輪廓，不改五官的正面美術風格、品種配色或動畫狀態。
 */
export const SEATED_BODY_SLICES=Object.freeze([
  {t:.12,hw:49},{t:.21,hw:56},{t:.30,hw:60},{t:.38,hw:52},
  {t:.47,hw:54},{t:.57,hw:62},{t:.68,hw:76},{t:.79,hw:84},
  {t:.90,hw:78},{t:.97,hw:62},{t:1,hw:50}
].map(Object.freeze));
export const CAT_ANATOMY=Object.freeze({
  headSize:.86,headW:.94,headH:1.01,neckW:1.31,shoulderW:1.15,
  shoulderX2D:27,shoulderRadius:14.5,elbowRadius:12.4,wristRadius:10.4,
  pawRadiusX:14.5,pawRadiusY:11.8,muzzleDepth:.155,
});
const clamp=(v,a=0,b=1)=>Math.max(a,Math.min(b,v));
const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t);};
/** 原始 Catta 頭部局部座標；只在下臉前方產生連續吻部曲面。
 * 正面不疊鼻子、嘴巴、兩顆圓球或新的描線，側面靠真實深度呈現。
 */
export function muzzleDepthOffset(x,y,z){
  const pad=Math.exp(-((x/.34)**2+((y+.25)/.215)**2));
  const chin=Math.exp(-((x/.30)**2+((y+.43)/.17)**2));
  return CAT_ANATOMY.muzzleDepth*(.82*pad+.18*chin)*smooth(.03,.48,z);
}
/** 坐姿頭部切片的側向吻部量：正面精確為零，與左右轉向連續且對稱。 */
export function profileCheekOffset(t,side,yaw){
  const s=Math.sin(yaw),visible=Math.max(0,side*s);
  const jaw=Math.exp(-(((t-.305)/.066)**2));
  return side*(CAT_ANATOMY.muzzleDepth/.70*52)*jaw*visible*visible;
}
/** 四足共用連續半徑：肩／大腿根較厚、腕部稍收、腳掌回圓。 */
export function limbRadiusFactor(u){
  const a=CAT_ANATOMY;
  const r0=a.shoulderRadius/a.elbowRadius,r1=a.wristRadius/a.elbowRadius,r2=a.pawRadiusX/a.elbowRadius;
  return u<=.48?r0+(1-r0)*smooth(0,.48,u):
    u<=.80?1+(r1-1)*smooth(.48,.80,u):r1+(r2-r1)*smooth(.80,1,u);
}

/** 2.5D 肘部、切線和上臂／前臂共用座標；毛色與分隔線不得走肩到爪的直線。 */
export function projectedForelimb(sx,sy,px,py){
  const dx=px-sx,dy=py-sy,len=Math.hypot(dx,dy);
  const unit=(x,y)=>{const l=Math.hypot(x,y);return l>1e-7?{x:x/l,y:y/l}:len>1e-7?{x:dx/len,y:dy/len}:{x:0,y:1};};
  const joint=solveForelimb([sx,sy],[px,py],CAT_RIG.shoulderHeight2D,[dx<0?1:-1,1]);
  const w=.82*clamp((len-25)/55)*(len<=joint.upper+joint.lower+1e-4?1:0);
  const ex=(sx+px)*.5+(joint.elbow[0]-(sx+px)*.5)*w,ey=(sy+py)*.5+(joint.elbow[1]-(sy+py)*.5)*w;
  const upper=unit(ex-sx,ey-sy),lower=unit(px-ex,py-ey),elbowTangent=unit(upper.x+lower.x,upper.y+lower.y);
  const upperLength=Math.hypot(ex-sx,ey-sy),lowerLength=Math.hypot(px-ex,py-ey);
  // 中線使用兩條相切三次曲線；t=.5 為同一個手肘，不重新猜測毛色位置。
  const u=Math.min(upperLength*.32,24),v=Math.min(lowerLength*.32,24);
  const p0=[sx,sy],p1=[sx+upper.x*u,sy+upper.y*u],p2=[ex-elbowTangent.x*u,ey-elbowTangent.y*u],p3=[ex,ey];
  const q0=p3,q1=[ex+elbowTangent.x*v,ey+elbowTangent.y*v],q2=[px-lower.x*v,py-lower.y*v],q3=[px,py];
  const sample=(t,offset=0)=>{
    t=clamp(t);
    const [a,b,c,d]=t<=.5?[p0,p1,p2,p3]:[q0,q1,q2,q3],f=t<=.5?t*2:(t-.5)*2,g=1-f;
    const x=g*g*g*a[0]+3*g*g*f*b[0]+3*g*f*f*c[0]+f*f*f*d[0];
    const y=g*g*g*a[1]+3*g*g*f*b[1]+3*g*f*f*c[1]+f*f*f*d[1];
    const tangent=unit(g*g*(b[0]-a[0])+2*g*f*(c[0]-b[0])+f*f*(d[0]-c[0]),g*g*(b[1]-a[1])+2*g*f*(c[1]-b[1])+f*f*(d[1]-c[1]));
    return {x:x-tangent.y*offset,y:y+tangent.x*offset,angle:Math.atan2(tangent.y,tangent.x)};
  };
  return {ex,ey,upper,lower,elbowTangent,upperLength,lowerLength,sample};
}
/** 一般正面只有既有眼睛和鬍鬚；鼻口只由表演狀態啟用。 */
export function showsExpressionMuzzle(privacy,yawn,mouthOpen,lick,smile){
  return !privacy&&Math.max(yawn,mouthOpen,lick,smile)>.02;
}

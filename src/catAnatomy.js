/** 共用角色形體基準。2.5D 以邏輯像素半寬、3D 以模型尺度校正；
 * 只調整解剖輪廓，不改五官的正面美術風格、品種配色或動畫狀態。
 */
export const SEATED_BODY_SLICES=Object.freeze([
  {t:.12,hw:52},{t:.21,hw:58},{t:.30,hw:64},{t:.38,hw:44},
  {t:.47,hw:48},{t:.57,hw:60},{t:.68,hw:76},{t:.79,hw:84},
  {t:.90,hw:78},{t:.97,hw:62},{t:1,hw:50}
].map(Object.freeze));
export const CAT_ANATOMY=Object.freeze({
  headSize:.96,headW:.97,headH:1,neckW:1.08,shoulderW:1.03,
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

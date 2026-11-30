/** 3D 拎起只在既有 Catta 軀幹表面施加連續變形。
 * 不重建軀幹、頭部或關節拓撲；肩膀以上保留原始接合。
 * 以下為模型單位，並非 2.5D 邏輯像素。CPU 附著點與 GPU 曲面共用係數。
 */
export const SCRUFF_3D=Object.freeze({upper:1.12,width:.16,depth:.20,drop:.16,back:.09,lift:.34,yaw:.32,pitch:.08,frontDrop:.70,frontForward:.46,hindDrop:.53,tailDrop:.77});
const clamp=v=>Math.max(0,Math.min(1,v));
export function scruffSection3D(y,amount){
 const p=SCRUFF_3D,t=clamp((p.upper-y)/p.upper),w=t*t*(3-2*t)*clamp(amount);
 return {xScale:1-p.width*w,zScale:1-p.depth*w,yDrop:p.drop*w,zShift:-p.back*w};
}
export function scruffPoint3D(x,y,z,amount){
 const s=scruffSection3D(y,amount);
 return [x*s.xScale,y-s.yDrop,z*s.zScale+s.zShift];
}
/** 位於原曲面內部的根：橢圓截面上 x、z 的比例皆明確受限。
 * 綁在各自的胸口／臀部，與環視角度無關。
 */
export function scruffJointLocal3D(width,center,depth,y,side,front){
 return [side*width*(front?.43:.48),y,center+depth*(front?.43:-.25)];
}
/** 尾巴以同一個已附著的根為基準，局部偏移平滑垂下；不重設根座標。 */
export function scruffTailDelta3D(u,t,kink){
 const q=clamp(u),wave=Math.sin(t*3.8+q*2)*.035*q*q;
 return [.18*q+.13*Math.sin(Math.PI*q)+wave+(kink?.035*Math.sin(q*19)*q*q:0),-SCRUFF_3D.tailDrop*q,-.37*Math.sin(q*Math.PI*.7)];
}

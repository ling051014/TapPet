/** 被拎後頸的 3D 懸空姿勢。僅使用正式 Catta 網格的原有拓撲與 UV。
 * KimiCat 的參考重點：背側抓握點高於頭頂，頭在前下方，前掌微收、後腿鬆彎。
 * 模型座標 +Y 向上、+Z 向前，所有數值是 TapPet 原創造型參數，
 * 非 2.5D 像素座標，亦非真實動物處理方式。
 */
export const SCRUFF_3D=Object.freeze({
 head:Object.freeze([0,1.38,.16]),headPitch:.21,headYaw:.10,headRoll:-.035,
 lift:.43,yaw:.29,pitch:.025,grip:Object.freeze([0,1.96,-.41])
});
// t 由臀底到後頸頂。每列 [t,高度,半寬,半深,截面中心Z]。
// 胸腹圓滑、抓握點從後肩自然收束，不把頭身間變成一根脖子。
export const SCRUFF_TORSO_RINGS=Object.freeze([
 [0,-.26,0,0,-.23],
 [.08,-.16,.26,.27,-.24],
 [.18,.025,.41,.37,-.25],
 [.32,.31,.46,.425,-.23],
 [.50,.65,.405,.39,-.15],
 [.60,.88,.35,.35,-.12],
 [.70,1.12,.29,.30,-.17],
 [.82,1.43,.205,.24,-.28],
 [.92,1.71,.12,.135,-.37],
 [.975,1.88,.067,.075,-.40],
 [1,1.94,.037,.046,-.41]
].map(Object.freeze));
const clamp=v=>Math.max(0,Math.min(1,v));
const mix=(a,b,w)=>a+(b-a)*w;
// 保形三次 Hermite：端點切線限制，避免半徑穿零、輪廓折返或尖銳環狀凸起。
function slope(rows,i,k){
 const a=rows[Math.max(0,i-1)],b=rows[i],c=rows[Math.min(rows.length-1,i+1)];
 if(i===0)return (c[k]-b[k])/(c[0]-b[0]);
 if(i===rows.length-1)return (b[k]-a[k])/(b[0]-a[0]);
 const l=(b[k]-a[k])/(b[0]-a[0]),r=(c[k]-b[k])/(c[0]-b[0]);
 return l*r<=0?0:2*l*r/(l+r);
}
export function scruffTorsoSection3D(t){
 const u=clamp(t),rows=SCRUFF_TORSO_RINGS;
 let i=0;while(i<rows.length-2&&rows[i+1][0]<u)i++;
 const a=rows[i],b=rows[i+1],h=b[0]-a[0],q=(u-a[0])/h;
 const q2=q*q,q3=q2*q;
 const value=k=>(2*q3-3*q2+1)*a[k]+(q3-2*q2+q)*h*slope(rows,i,k)+(-2*q3+3*q2)*b[k]+(q3-q2)*h*slope(rows,i+1,k);
 return {y:value(1),width:Math.max(0,value(2)),depth:Math.max(0,value(3)),center:value(4)};
}
export function scruffTorsoPoint3D(t,nx,nz){
 const r=scruffTorsoSection3D(t);
 return [r.width*nx,r.y,r.center+r.depth*nz];
}
/** 根埋在原截面內側；前腳與後腿用同一個截面座標映射。 */
export function scruffJointLocal3D(width,center,depth,y,side,front){
 return [side*width*(front?.43:.48),y,center+depth*(front?.43:-.25)];
}
/** 肩 / 髖根相對座標：前腳輕彎貼胸向內，後腿有大腿、膝與跗關節的轉折。
 * end 為同一個連續管狀網格的腳掌中心，並非另一顆腳掌。
 */
export function scruffLimbOffsets3D(front,side){
 const s=side<0?-1:1;
 return front?{
  joint:[s*.055,-.19,.155],
  distal:[-s*.014,-.42,.315],
  end:[-s*.024,-.54,.315]
 }:{
  joint:[s*.065,-.135,.15],
  distal:[-s*.027,-.325,-.035],
  end:[-s*.025,-.435,.115]
 };
}
export function scruffLimbRadius3D(front,u){
 const t=clamp(u),r=front?[.15,.124,.089,.108]:[.19,.151,.088,.108],a=[0,.43,.79,1];
 let i=0;while(i<2&&t>a[i+1])i++;
 const q=(t-a[i])/(a[i+1]-a[i]),w=q*q*(3-2*q);
 return mix(r[i],r[i+1],w);
}
export function scruffTailDelta3D(u,t,kink){
 const q=clamp(u),wave=Math.sin(t*3.8+q*2)*.028*q*q;
 // 尾根不偏移；後方柔弧垂下，尾尖微向內勾，不與後腿共用落點。
 return [.20*Math.sin(q*Math.PI*.79)+wave+(kink?.04*Math.sin(q*19)*q*q:0),-.64*q,-.29*Math.sin(q*Math.PI*.72)];
}

/** 3D 專用前肢幾何：共用連續曲線與姿勢混合，不更動 2.5D 或原圓頭網格。 */
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const mix=(a,b,t)=>a+(b-a)*t;
const lerp=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t));
const add=(a,b)=>a.map((v,i)=>v+b[i]);
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const mul=(a,t)=>a.map(v=>v*t);
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const norm=a=>Math.hypot(...a);
export function seatedPawHalfSpan(radius,scale){return (radius+.006)/Math.max(.001,scale)}

export function forelimbRootX(width,radius,scale){return Math.min(width*.43,seatedPawHalfSpan(radius,scale)+.025)}

export function forelimbControls3D(root,end,height,elbow,activity){
 const d=sub(end,root),length=norm(d),axis=mul(d,1/Math.max(1e-8,length));
 const a=lerp(root,end,1/3),b=lerp(root,end,2/3);
 if(elbow&&length>1e-7){
  const e=sub(elbow,root),perp=sub(e,mul(axis,dot(e,axis)));
  const limit=Math.min(height*.15,length*.16)*clamp(activity);
  const offset=mul(perp,Math.min(1,limit/Math.max(norm(perp),1e-8)));
  return [root.slice(),add(a,mul(offset,1.15)),add(b,mul(offset,.45)),end.slice()];
 }
 return [root.slice(),a,b,end.slice()];
}

export function sampleForelimbCurve3D(c,t){
 const u=clamp(t),v=1-u;
 return c[0].map((x,i)=>v*v*v*x+3*v*v*u*c[1][i]+3*v*u*u*c[2][i]+u*u*u*c[3][i]);
}

export function fitForelimbClearance3D(c,height,weight,surface){
 let required=0;
 for(let i=0;i<=10;i++){
  const u=.30+i*.052,q=sampleForelimbCurve3D(c,u),z=surface(q,u);
  if(Number.isFinite(z))required=Math.max(required,(z-q[2])/(3*u*(1-u)));
 }
 const amount=clamp(required,0,height*.39)*clamp(weight);
 const result=c.map(v=>v.slice());result[1][2]+=amount;result[2][2]+=amount;return result;
}

export function blendForelimbControls3D(a,b,weight){return a.map((p,i)=>lerp(p,b[i],clamp(weight)))}

export function sampleForelimbPose3D(c,t,restPoint,restWeight){
 const normal=sampleForelimbCurve3D(c,t);
 return restPoint&&restWeight>0?lerp(normal,restPoint(t),clamp(restWeight)):normal;
}

// 肩根保留在原胸腔內；僅接合段變化 X / Z，從 u=.28 起可見承重段
// 嚴格沿腳掌垂直線。不可再用整條 Bézier 推離身體而造成弓形。
export function seatedForelimbPoint3D(root,end,t){
 const u=clamp(t),a=clamp(u/.28),join=a*a*(3-2*a);
 return [mix(root[0],end[0],join),mix(root[1],end[1],u),mix(root[2],end[2],join)];
}

/** Anatomical tail posture: local Z faces the nose; Y points upward.
 * The default standing tail is raised, not horizontal. Distal kinks are
 * structural and independent of emotion. */
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const mix=(a,b,t)=>a+(b-a)*t;
const lerp=(a,b,t)=>a.map((x,i)=>mix(x,b[i],t));
export function tailCubicPoint(c,t){
 const u=1-t;return c[0].map((x,i)=>u*u*u*x+3*u*u*t*c[1][i]+3*u*t*t*c[2][i]+t*t*t*c[3][i]);
}
/** 降尾不是把整條尾巴當成直桿旋轉。
 * 遠端先放鬆、中段跟隨、根部最後調整；低垂姿態以柔弧向後再收回。
 * 保持曲線長度及固定尾根；垂直空間不足時只收斂向下的彎曲量。
 */
export function emotionalTailControls(lift=0,lash=0,walk=0,cycle=0,maxDrop=.43){
 const e=clamp(lift,-1,1),s=clamp(lash,-1.5,1.5);
 const neutral=[[0,0,0],[0,.29,-.23],[.08,1.20,-.30],[.16,1.39,-.12]];
 const raised=[[0,0,0],[0,.35,-.14],[.09,1.44,-.15],[.27,1.36,.10]];
 const lowered=[[0,0,0],[0,.12,-.60],[.38,-.73,-1.18],[.40,-.37,-.54]];
 const smooth=(a,b,v)=>{const q=clamp((v-a)/(b-a),0,1);return q*q*(3-2*q);};
 const w=Math.abs(e);
 const c=e>=0?neutral.map((p,i)=>lerp(p,raised[i],w)):neutral.map((p,i)=>lerp(p,lowered[i],i===0?0:i===1?smooth(.03,.80,w):i===2?smooth(.04,.66,w):smooth(0,.51,w)));
 // 尾根的 X 永遠為零；甩動與步態從中段及尾端逐步放大，不把尾巴拉成橫桿。
 c[2][0]+=s*.19;c[3][0]+=s*.36+Math.sin(cycle*Math.PI*2)*.045*walk;
 const fit=down=>{
  const q=c.map(([x,y,z])=>[x,y<0?y*down:y,z]);
  let len=0,prev=q[0];
  for(let i=1;i<=48;i++){const p=tailCubicPoint(q,i/48);len+=Math.hypot(...p.map((v,k)=>v-prev[k]));prev=p;}
  const out=q.map(p=>p.map(v=>v*1.43/Math.max(.001,len)));
  // 控制點可低於地面，但實際曲線不得穿過桌面。
  let minimum=0;for(let i=1;i<=64;i++)minimum=Math.min(minimum,tailCubicPoint(out,i/64)[1]);
  return {out,drop:-minimum};
 };
 const limit=clamp(maxDrop,.10,.48),full=fit(1);
 if(full.drop<=limit)return full.out;
 let lo=0,hi=1,best=fit(0).out;
 for(let i=0;i<12;i++){const m=(lo+hi)*.5,q=fit(m);if(q.drop<=limit){lo=m;best=q.out;}else hi=m;}
 return best;
}
// A local lightning shape: the first 80% is IDENTICAL, followed by two
// opposite corners and a terminal segment. Root and tip remain fixed.
export const TAIL_KINK_BREAKS=Object.freeze([0,.80,.865,.93,1]);
const ZIG=[0,0,1,-.72,0];
export function tailLightningOffset(t){
 const u=clamp(t,0,1);let i=0;
 while(i<TAIL_KINK_BREAKS.length-2&&u>TAIL_KINK_BREAKS[i+1])i++;
 return mix(ZIG[i],ZIG[i+1],(u-TAIL_KINK_BREAKS[i])/(TAIL_KINK_BREAKS[i+1]-TAIL_KINK_BREAKS[i]));
}
function split(c,t){
 const a=lerp(c[0],c[1],t),b=lerp(c[1],c[2],t),d=lerp(c[2],c[3],t),ab=lerp(a,b,t),bd=lerp(b,d,t),m=lerp(ab,bd,t);
 return [[c[0],a,ab,m],[m,bd,d,c[3]]];
}
export function tailSegments2D(p,kink=0){
 const c=[[p.startX,p.startY],[p.cp1X,p.cp1Y],[p.cp2X,p.cp2Y],[p.endX,p.endY]],w=clamp(kink,0,1);
 if(w===0)return [c];
 const root=tailCubicPoint(c,.80),tip=c[3],dx=tip[0]-root[0],dy=tip[1]-root[1],length=Math.hypot(dx,dy);
 const normal=[-dy/Math.max(.001,length),dx/Math.max(.001,length)],amp=length*.32*w;
 let remaining=c,previous=0;const segments=[];
 for(let i=0;i<TAIL_KINK_BREAKS.length-1;i++){
  const end=TAIL_KINK_BREAKS[i+1],parts=split(remaining,(end-previous)/(1-previous));
  segments.push(parts[0].map((q,k)=>q.map((v,j)=>v+normal[j]*amp*mix(ZIG[i],ZIG[i+1],k/3))));
  remaining=parts[1];previous=end;
 }
 return segments;
}
export function tailPoint2D(segments,t){
 const u=clamp(t,0,1);let i=0;
 if(segments.length>1)while(i<segments.length-1&&u>TAIL_KINK_BREAKS[i+1])i++;
 const v=segments.length===1?u:(u-TAIL_KINK_BREAKS[i])/(TAIL_KINK_BREAKS[i+1]-TAIL_KINK_BREAKS[i]);
 const [x,y]=tailCubicPoint(segments[i],v);return {x,y};
}
export function traceTail2D(ctx,segments){
 ctx.beginPath();ctx.moveTo(...segments[0][0]);for(const c of segments)ctx.bezierCurveTo(...c[1],...c[2],...c[3]);
}

/** Anatomical tail posture: local Z faces the nose; Y points upward.
 * The default standing tail is raised, not horizontal. Distal kinks are
 * structural and independent of emotion. */
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const mix=(a,b,t)=>a+(b-a)*t;
const lerp=(a,b,t)=>a.map((x,i)=>mix(x,b[i],t));
export function tailCubicPoint(c,t){
 const u=1-t;return c[0].map((x,i)=>u*u*u*x+3*u*u*t*c[1][i]+3*u*t*t*c[2][i]+t*t*t*c[3][i]);
}
export function emotionalTailControls(lift=0,lash=0,walk=0,cycle=0){
 const e=clamp(lift,-1,1),s=clamp(lash,-1.5,1.5);
 const neutral=[[0,0,0],[0,.29,-.23],[.08,1.20,-.30],[.16,1.39,-.12]];
 const raised=[[0,0,0],[0,.35,-.14],[.09,1.44,-.15],[.27,1.36,.10]];
 const low=[[0,0,0],[0,-.06,-.34],[.17,-.32,-.96],[.23,-.34,-1.22]];
 const goal=e>=0?raised:low,w=Math.abs(e),c=neutral.map((p,i)=>lerp(p,goal[i],w));
 c[2][0]+=s*.32;c[3][0]+=s*.64+Math.sin(cycle*Math.PI*2)*.06*walk;
 let len=0,prev=c[0];for(let i=1;i<=32;i++){const q=tailCubicPoint(c,i/32);len+=Math.hypot(...q.map((x,k)=>x-prev[k]));prev=q;}
 return c.map(p=>p.map(x=>x*1.43/Math.max(.001,len)));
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

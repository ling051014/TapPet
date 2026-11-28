/** Shared tail posture. Local Z points toward the nose and Y points up.
 * Lift -1 = lowered/guarded, 0 = relaxed, +1 = raised/greeting or puff.
 * The root never moves. Length is normalized before projection. */
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const mix=(a,b,t)=>a+(b-a)*t;
const lerp=(a,b,t)=>a.map((x,i)=>mix(x,b[i],t));
export function tailCubicPoint(c,t){
 const u=1-t;return c[0].map((x,i)=>u*u*u*x+3*u*u*t*c[1][i]+3*u*t*t*c[2][i]+t*t*t*c[3][i]);
}
export function emotionalTailControls(lift=0,lash=0,walk=0,cycle=0){
 const e=clamp(lift,-1,1),s=clamp(lash,-1.5,1.5);
 const neutral=[[0,0,0],[0,.10,-.36],[.18,.36,-.92],[.25,.45,-1.16]];
 const raised=[[0,0,0],[0,.19,-.30],[.16,1.06,-.53],[.31,1.22,-.22]];
 const low=[[0,0,0],[0,-.03,-.38],[.24,-.32,-.94],[.28,-.32,-1.22]];
 const goal=e>=0?raised:low,w=Math.abs(e);
 const c=neutral.map((p,i)=>lerp(p,goal[i],w));
 c[2][0]+=s*.37;c[3][0]+=s*.80+Math.sin(cycle*Math.PI*2)*.09*walk;
 let len=0,prev=c[0];for(let i=1;i<=24;i++){const q=tailCubicPoint(c,i/24);len+=Math.hypot(...q.map((x,k)=>x-prev[k]));prev=q;}
 return c.map(p=>p.map(x=>x*1.43/Math.max(.001,len)));
}
export function tailSegments2D(p,kink=0){
 const c=[[p.startX,p.startY],[p.cp1X,p.cp1Y],[p.cp2X,p.cp2Y],[p.endX,p.endY]];
 const w=clamp(kink,0,1);if(w===0)return [c];
 const t=.68,a=lerp(c[0],c[1],t),b=lerp(c[1],c[2],t),d=lerp(c[2],c[3],t),ab=lerp(a,b,t),bd=lerp(b,d,t),root=lerp(ab,bd,t);
 const sign=c[3][0]-c[0][0]<0?-1:1;
 const rotate=(p,angle)=>{const x=p[0]-root[0],y=p[1]-root[1];return [root[0]+x*Math.cos(angle)-y*Math.sin(angle),root[1]+x*Math.sin(angle)+y*Math.cos(angle)];};
 // Keep the proximal tangent, bend the final third into a distinct hook.
 return [[c[0],a,ab,root],[root,bd,rotate(d,sign*w*.94),rotate(c[3],sign*w*1.20)]];
}
export function tailPoint2D(segments,t){
 const u=clamp(t,0,1),c=segments.length===1?segments[0]:segments[u<=.68?0:1],v=segments.length===1?u:u<=.68?u/.68:(u-.68)/.32;
 const [x,y]=tailCubicPoint(c,v);return {x,y};
}
export function traceTail2D(ctx,segments){
 ctx.beginPath();ctx.moveTo(...segments[0][0]);for(const c of segments)ctx.bezierCurveTo(...c[1],...c[2],...c[3]);
}

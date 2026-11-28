/** Actual handover silhouette for the existing 2.5D coat/face painter.
 * All three forms have corresponding perimeter landmarks. Arms and legs join
 * the silhouette with inward roots; no foreground limb overlays on the head. */
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const mix=(a,b,t)=>a+(b-a)*t;
const SEAT=[[-35,-203],[35,-203],[49,-196],[56,-179],[60,-158],[52,-140],[54,-120],[62,-97],[70,-72],[73,-47],[69,-23],[58,-7],[46,0],[0,5],[-46,0],[-58,-7],[-69,-23],[-73,-47],[-70,-72],[-62,-97],[-54,-120],[-52,-140],[-60,-158],[-56,-179],[-49,-199]];
const FRONT=[[-35,-203],[35,-203],[49,-196],[56,-179],[60,-158],[49,-138],[45,-117],[52,-101],[56,-83],[60,-65],[57,-48],[44,-37],[30,-32],[0,-30],[-30,-32],[-44,-37],[-57,-48],[-60,-65],[-56,-83],[-52,-101],[-45,-117],[-49,-138],[-60,-158],[-56,-179],[-49,-199]];
const SIDE=[[20,-181],[65,-183],[82,-173],[95,-155],[100,-137],[92,-118],[71,-106],[53,-87],[43,-66],[23,-55],[-4,-52],[-30,-54],[-56,-59],[-77,-65],[-91,-75],[-99,-89],[-99,-110],[-91,-127],[-74,-138],[-53,-142],[-25,-141],[-7,-141],[9,-147],[11,-159],[15,-173]];
export function handoverOutline2D(p,tilt=0){
 const w=clamp(p.stand),a=Math.abs(p.facing),d=p.facing<0?-1:1,headFront=clamp(1-Math.max(0,p.look*p.facing)*1.65)*a*.62;
 const head={x:d*53*a*w+d*p.headReach*10*a*w,y:mix(-171,mix(-171,-144,a),w)+p.headDip*24*w-p.bob*2*w};
 const points=SEAT.map((q,i)=>{
  const s=SIDE[i],f=FRONT[i],hw=i<=5||i>=22?1:i===6||i===21?.5:0,back=i>=15&&i<=21?Math.sin((i-14)*Math.PI/8):0;
  const sx=mix(s[0],53+q[0],headFront*hw),sy=mix(s[1],-144+q[1]+171,headFront*hw);
  const x=d*(mix(q[0],mix(f[0],sx,a),w)+hw*p.headReach*10*a*w),y=mix(q[1],mix(f[1],sy,a),w)+hw*p.headDip*24*w-back*(p.arch*26+p.puff*7)*a*w-p.bob*2*w;
  const angle=tilt*hw,dx=x-head.x,dy=y-head.y;
  return [head.x+dx*Math.cos(angle)-dy*Math.sin(angle),head.y+dx*Math.sin(angle)+dy*Math.cos(angle)];
 });
 return {points,head,d,profile:a*w};
}
function outlineCubics(points){
 const n=points.length,segments=[];
 for(let i=0;i<n;i++){
  const a=points[(i+n-1)%n],b=points[i],c=points[(i+1)%n],d=points[(i+2)%n],len=Math.hypot(c[0]-b[0],c[1]-b[1]);
  const tan=(x,y)=>{const dx=(y[0]-x[0])*.16,dy=(y[1]-x[1])*.16,k=Math.min(1,len*.48/Math.max(.001,Math.hypot(dx,dy)));return [dx*k,dy*k];};
  const u=tan(a,c),v=tan(b,d);segments.push([b[0]+u[0],b[1]+u[1],c[0]-v[0],c[1]-v[1],...c]);
 }
 return segments;
}
/** Convert the actual ordinary seated path losslessly to cubic commands. */
export function seatedBodyCubics(left,right,crown,base,tilt){
 const co=Math.cos(tilt),si=Math.sin(tilt),cy=crown.y-2;
 const start=[left[0].x+14*co+6*si,left[0].y+14*si-6*co];
 const tr=[right[0].x-14*co+6*si,right[0].y-14*si-6*co];
 let last=start;const segments=[];
 const cubic=(a,b,c)=>{segments.push([...a,...b,...c]);last=c;};
 const quad=(a,b)=>cubic([mix(last[0],a[0],2/3),mix(last[1],a[1],2/3)],[mix(b[0],a[0],2/3),mix(b[1],a[1],2/3)],b);
 const pair=p=>[p.x,p.y],mid=(a,b)=>[(a.x+b.x)*.5,(a.y+b.y)*.5];
 quad([crown.x,cy],tr);
 cubic([tr[0]+(tr[0]-crown.x)*.25,tr[1]+(tr[1]-cy)*.25],[right[0].x-(right[1].x-right[0].x)*.28,right[0].y-(right[1].y-right[0].y)*.28],pair(right[0]));
 for(let i=0;i<right.length-1;i++)quad(pair(right[i]),mid(right[i],right[i+1]));
 const end=pair(right.at(-1));cubic([mix(last[0],end[0],1/3),mix(last[1],end[1],1/3)],[mix(last[0],end[0],2/3),mix(last[1],end[1],2/3)],end);
 quad([base.x,base.y+6],pair(left.at(-1)));
 for(let i=left.length-1;i>0;i--)quad(pair(left[i]),mid(left[i],left[i-1]));
 cubic(pair(left[0]),[start[0]-(crown.x-start[0])*.25,start[1]-(cy-start[1])*.25],start);
 return {start,segments};
}
export function blendHandoverOutline2D(seated,p,tilt=0){
 const w=clamp(p.stand),target=handoverOutline2D({...p,stand:1},tilt);
 const points=target.d<0?[target.points[1],target.points[0],...target.points.slice(2).reverse()]:target.points;
 const goal=outlineCubics(points);
 if(goal.length!==seated.segments.length)throw Error('坐站輪廓控制點數不一致');
 const start=seated.start.map((v,i)=>mix(v,points[0][i],w));
 const segments=seated.segments.map((a,i)=>a.map((v,k)=>mix(v,goal[i][k],w)));
 return {...target,d:1,profile:Math.abs(p.facing)*w,points:[start,...segments.slice(0,-1).map(s=>s.slice(4))],segments};
}
export function traceHandoverOutline2D(ctx,g){
 const points=g.d<0?[...g.points].reverse():g.points;
 ctx.moveTo(...points[0]);for(const s of g.segments??outlineCubics(points))ctx.bezierCurveTo(...s);ctx.closePath();
}
export function handoverLegShape2D(p,i,step,drop,points){
 const w=clamp(p.stand),d=p.facing,a=Math.abs(d),s=i%2===0?-1:1,front=i<2,near=s*d>0;
 let rx=mix(s*(front?24:43),d*(front?31:-64)+s*mix(front?22:36,7,a),w),ry=mix(front?-70:-38,front?-104:-110,w)+p.headDip*w*(front?8:0)-p.arch*w*(front?4:12);
 const hit=[];for(let j=0;j<points.length;j++){const A=points[j],B=points[(j+1)%points.length];if((A[1]<=ry&&B[1]>ry)||(B[1]<=ry&&A[1]>ry))hit.push(A[0]+(B[0]-A[0])*(ry-A[1])/(B[1]-A[1]));}hit.sort((a,b)=>a-b);
 let upper=mix(front?13:15,front?15:22,w);if(hit.length>=2){const lo=hit[0],hi=hit.at(-1);upper=Math.max(4,Math.min(upper,(hi-lo)/2-4));rx=clamp(rx,lo+upper+4,hi-upper-4);}
 const fx=mix(s*(front?24:50),d*(front?51:-69)+s*mix(front?24:46,13,a),w)+step.x*306*w,fy=mix(front?drop:1,mix(front?drop:1,near?12:-4,a),w)-step.lift*19*w;
 const turnLift=Math.max(0,Math.sin(p.turnStep*Math.PI*2+i*Math.PI*.5))*p.turnStep*6;
 const footY=fy-turnLift,kx=mix(rx,fx,.47)+(front?-d*7:d*13)*w,ky=mix(ry,footY,front?.59:.44),ax=fx-d*(front?1:8)*w,ay=footY-15*w;
 return {rx,ry,fx,fy:footY,kx,ky,ax,ay,u:upper,l:mix(12,front?10.5:12.5,w),t:mix(front?13.5:14,11.5,w),depth:mix(front?1:0,near?1:0,a),index:i};
}
export function traceHandoverLegShape2D(ctx,g){
 const {rx,ry,fx,fy,kx,ky,ax,ay,u,l,t}=g;
 ctx.moveTo(rx+u,ry);ctx.bezierCurveTo(rx+u,mix(ry,ky,.28),kx+l,ky-8,kx+l,ky);ctx.quadraticCurveTo(ax+t,ay,fx+t,fy-4);
 ctx.bezierCurveTo(fx+t+2,fy+6,fx+7,fy+9,fx,fy+9);ctx.bezierCurveTo(fx-8,fy+9,fx-t-2,fy+6,fx-t,fy-3);
 ctx.quadraticCurveTo(ax-t,ay,kx-l,ky);ctx.bezierCurveTo(kx-l,ky-8,rx-u,mix(ry,ky,.28),rx-u,ry);ctx.closePath();
}

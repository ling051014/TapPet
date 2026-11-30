import {felineLegBend} from './felineGait.js';
/** Actual handover silhouette for the existing 2.5D coat/face painter.
 * All three forms have corresponding perimeter landmarks. Arms and legs join
 * the silhouette with inward roots; no foreground limb overlays on the head. */
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const mix=(a,b,t)=>a+(b-a)*t;
const SEAT=[[-35,-203],[35,-203],[49,-196],[56,-179],[60,-158],[52,-140],[54,-120],[62,-97],[70,-72],[73,-47],[69,-23],[58,-7],[46,0],[0,5],[-46,0],[-58,-7],[-69,-23],[-73,-47],[-70,-72],[-62,-97],[-54,-120],[-52,-140],[-60,-158],[-56,-179],[-49,-199]];
const FRONT=[[-35,-203],[35,-203],[49,-196],[56,-179],[60,-158],[49,-138],[45,-117],[52,-101],[56,-83],[60,-65],[57,-48],[44,-37],[30,-32],[0,-30],[-30,-32],[-44,-37],[-57,-48],[-60,-65],[-56,-83],[-52,-101],[-45,-117],[-49,-138],[-60,-158],[-56,-179],[-49,-199]];
const SIDE=[[20,-184],[58,-183],[76,-174],[85,-158],[99,-146],[97,-135],[84,-125],[65,-104],[48,-76],[24,-61],[-4,-58],[-30,-61],[-56,-63],[-76,-67],[-91,-76],[-99,-91],[-96,-113],[-88,-130],[-73,-140],[-52,-143],[-24,-143],[-7,-143],[7,-151],[11,-166],[15,-178]];
// Canonical clockwise perimeter for both turn directions. Mirror the SIDE
// correspondence, never the front or seated perimeter at facing=0.
const mirror=pts=>[pts[1],pts[0],...pts.slice(2).reverse()].map(([x,y])=>[-x,y]);
const LEFT=mirror(SIDE),sym=pts=>{const m=mirror(pts);return pts.map(([x,y],i)=>[(x+m[i][0])/2,(y+m[i][1])/2]);};
const SEATED=sym(SEAT),FRONTAL=sym(FRONT);
// Lengthen the trunk along its longitudinal axis, not the head or legs.
// Shoulder stays at the original position; the ribcage, waist and rump
// progressively extend rearward. Front view and the exact seated pose
// retain the original proportions.
const TORSO_EXTENSION=38;
const LENGTH_WEIGHT=[0,0,0,0,0,0,0,.08,.18,.34,.52,.70,.85,.95,1,1,.95,.82,.63,.40,0,0,0,0,0];
const HIND_OFFSET=TORSO_EXTENSION*.88;
/** One three-quarter yaw for the existing silhouette and facial features. */
export function handoverHeadYaw2D(p){
 const body=p.facing*.92,relative=clamp((p.look-p.facing*.72)*.72,-.9,.9);
 return clamp(body+relative,-1.02,1.02);
}
export function handoverOutline2D(p,tilt=0){
 const w=clamp(p.stand),yaw=p.facing*Math.PI/2,a=Math.abs(Math.sin(yaw)),d=p.facing<0?-1:1;
 const headYaw=handoverHeadYaw2D(p),headFront=clamp(1-.60*Math.abs(Math.sin(headYaw)))*a;
 const hx=d*53*a+d*p.headReach*12*a,hy=mix(-171,-144,a)+p.headDip*26+(p.crouch||0)*26-p.bob*2;
 const head={x:hx*w,y:mix(-171,hy,w)};
 const side=d<0?LEFT:SIDE;
 const points=SEATED.map((q,i)=>{
  const s=side[i],f=FRONTAL[i],hw=i<=5||i>=21?1:i===6||i===20?.5:0;
  // Only the dorsal torso arches. In particular neither cheek nor
  // neck attachment may acquire the puff/back displacement.
  const back=(d>0?(i>=15&&i<=19?Math.sin((i-14)*Math.PI/6):0):(i>=7&&i<=11?Math.sin((12-i)*Math.PI/6):0))*(1-hw);
  // Restore a plush, compact cat torso rather than a skinny high belly.
  // Extra chest/belly/thigh depth vanishes at the exact seated endpoint.
  const belly=Math.sin(Math.PI*clamp((i-6)/14))**1.25;
  const sx=mix(s[0],d*53+q[0],headFront*hw),sy=mix(s[1],-144+q[1]+171,headFront*hw);
  const longitudinal=LENGTH_WEIGHT[d>0?i:i<2?1-i:26-i]??0;
  const x=mix(q[0],mix(f[0],sx,a),w)+hw*d*p.headReach*12*a*w-d*TORSO_EXTENSION*longitudinal*a*w;
  let y=mix(q[1],mix(f[1],sy,a),w)+hw*p.headDip*26*w-back*(p.arch*32+p.puff*9)*a*w+(p.crouch||0)*(18+8*hw)*w-p.bob*2*w+26*belly*w*(.65+.35*a);
  // The lowered head keeps a full jaw and does not get cut by the neck
  // when the back rises. Apply to the muzzle-facing attachment only.
  if(i===(d>0?6:20))y+=Math.max(0,head.y+28*w-y)*a*w;
  const angle=tilt*hw,dx=x-head.x,dy=y-head.y;
  return [head.x+dx*Math.cos(angle)-dy*Math.sin(angle),head.y+dx*Math.sin(angle)+dy*Math.cos(angle)];
 });
 return {points,head,d:1,profile:a*w};
}
const STATIONS=[.11,.12,.21,.30,.38,.47,.53,.57,.68,.79,.90,.97,1];
export function handoverBodyStation2D(p,t){
 const points=handoverOutline2D({...p,stand:1}).points;
 const k=Math.max(1,STATIONS.findIndex(v=>v>=t)),u=clamp((t-STATIONS[k-1])/(STATIONS[k]-STATIONS[k-1]));
 const pair=i=>{const j=i+1;return [points[j===1?0:26-j],points[j]];};
 const a=pair(k-1),b=pair(k),l=a[0].map((v,i)=>mix(v,b[0][i],u)),r=a[1].map((v,i)=>mix(v,b[1][i],u));
 const x=(l[0]+r[0])/2,y=(l[1]+r[1])/2;
 return {x,y,left:{x:l[0]-x,y:l[1]-y},right:{x:r[0]-x,y:r[1]-y}};
}
export function handoverEyeVisibility2D(p,side){
 const yaw=handoverHeadYaw2D(p),normal=.86*Math.cos(yaw)-side*.51*Math.sin(yaw);
 return mix(1,clamp((normal+.025)/.38),clamp(p.stand));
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
export function blendHandoverOutline2D(seated,p,tilt=0,liveHead){
 const w=clamp(p.stand),target=handoverOutline2D({...p,stand:1},tilt);
 const points=target.points;
 const goal=outlineCubics(points);
 if(goal.length!==seated.segments.length)throw Error('坐站輪廓控制點數不一致');
 const start=seated.start.map((v,i)=>mix(v,points[0][i],w));
 const segments=seated.segments.map((a,i)=>a.map((v,k)=>mix(v,goal[i][k],w)));
 return {...target,head:liveHead??target.head,d:1,profile:Math.abs(p.facing)*w,points:[start,...segments.slice(0,-1).map(s=>s.slice(4))],segments};
}
export function traceHandoverOutline2D(ctx,g){
 const points=g.d<0?[...g.points].reverse():g.points;
 ctx.moveTo(...points[0]);for(const s of g.segments??outlineCubics(points))ctx.bezierCurveTo(...s);ctx.closePath();
}
/** The visible head is the crown and cheeks of the actual cubic silhouette.
 * Closing at the neck confines fur markings and features without clipping
 * off the forehead, muzzle or back of the head. */
export function traceHandoverHead2D(ctx,g){
 const points=g.points,segments=g.segments??outlineCubics(points),n=points.length;
 ctx.moveTo(...points[20]);
 for(let i=20;i<n+6;i++)ctx.bezierCurveTo(...segments[i%n]);
 // A straight neck shortcut cut off the lower face when crouching.
 // Follow the live head anchor below the mouth. The painter intersects
 // this mask with the actual torso, so it cannot paint outside the cat.
 const right=points[6],left=points[20];
 ctx.quadraticCurveTo(g.head.x,Math.max(right[1],left[1],g.head.y+53),...left);
 ctx.closePath();
}
export function handoverFootHome2D(p,i,drop=19){
 const yaw=p.facing*Math.PI/2,d=Math.sin(yaw),c=Math.cos(yaw),s=i%2===0?-1:1,front=i<2,stance=p.stance||0;
 const width=(front?24:39)+stance*11,long=front?51:-69;
 const x=d*(long+(front?1:-1)*stance*9-(front?0:HIND_OFFSET))+s*width*c;
 const w=clamp(p.stand);return [mix(s*(front?24:50),x,w)/306,mix(front?drop:1,5+(long*c-s*width*d)*.23,w)/306];
}
export function handoverLegShape2D(p,i,step,drop,points){
 const w=clamp(p.stand),yaw=p.facing*Math.PI/2,d=Math.sin(yaw),a=Math.abs(d),c=Math.cos(yaw),s=i%2===0?-1:1,front=i<2,stance=p.stance||0;
 const home=handoverFootHome2D(p,i,drop),planned=Number.isFinite(step.targetX)&&Number.isFinite(step.targetZ);
 const groundY=(planned?step.targetZ:home[1])*306,depth=clamp(.5+(home[1]*306-5)/(.23*70));
 let rx=mix(s*(front?24:43),d*(front?31:-64-HIND_OFFSET)+s*(front?22:36)*c,w),ry=mix(front?-70:-38,front?-90:-94,w)+p.headDip*w*(front?8:0)-p.arch*w*(front?4:12)+(p.crouch||0)*19*w;
 const hit=[];for(let j=0;j<points.length;j++){const A=points[j],B=points[(j+1)%points.length];if((A[1]<=ry&&B[1]>ry)||(B[1]<=ry&&A[1]>ry))hit.push(A[0]+(B[0]-A[0])*(ry-A[1])/(B[1]-A[1]));}hit.sort((a,b)=>a-b);
 let upper=mix(front?13:15,front?17:24,w);if(hit.length>=2){const lo=hit[0],hi=hit.at(-1);upper=Math.max(4,Math.min(upper,(hi-lo)/2-4));rx=clamp(rx,lo+upper+4,hi-upper-4);}
 const fx=(planned?step.targetX:home[0]+(step.x||0)*w)*306,fy=groundY-step.lift*19*w;
 const turnLift=planned?0:Math.max(0,Math.sin(p.turnStep*Math.PI*2+i*Math.PI*.5))*p.turnStep*6;
 const footY=fy-turnLift,bend=felineLegBend(front,step.lift),span=front?85:92;
 // 前腿承重時肩、肘、腕、掌沿同一條中心線；抬腳才有關節屈曲。
 const joint=front?1/3:mix(.47,bend.joint,w);
 const kx=mix(rx,fx,joint)+d*bend.jointOffset*span*w,ky=mix(ry,footY,joint);
 const ay=front?mix(ry,footY,2/3):footY-19*w,ax=front?mix(rx,fx,2/3)+d*bend.distalOffset*span*w:fx+d*bend.distalOffset*span*w;
 return {rx,ry,fx,fy:footY,kx,ky,ax,ay,u:upper,l:mix(12,front?12:14,w),t:mix(front?13.5:14,13,w),depth:mix(front?1:0,depth,w),index:i};
}
export function traceHandoverLegShape2D(ctx,g){
 const {rx,ry,fx,fy,kx,ky,ax,ay,u,l,t}=g;
 if(g.index<2){
  // 前腳一直使用同一條漸細連續曲線，落地時變直、抬腳時彎曲，不切換形狀。
  const dx=fx-rx,dy=fy-ry,len=Math.max(1,Math.hypot(dx,dy)),nx=dy/len,ny=-dx/len;
  ctx.moveTo(rx+nx*u,ry+ny*u);
  ctx.bezierCurveTo(kx+nx*l,ky+ny*l,ax+nx*t,ay+ny*t,fx+nx*t,fy+ny*t);
  ctx.bezierCurveTo(fx+nx*t+dx/len*t*.65,fy+ny*t+dy/len*t*.65,fx-nx*t+dx/len*t*.65,fy-ny*t+dy/len*t*.65,fx-nx*t,fy-ny*t);
  ctx.bezierCurveTo(ax-nx*t,ay-ny*t,kx-nx*l,ky-ny*l,rx-nx*u,ry-ny*u);
  ctx.quadraticCurveTo(rx-dx/len*u*.7,ry-dy/len*u*.7,rx+nx*u,ry+ny*u);ctx.closePath();return;
 }
 ctx.moveTo(rx+u,ry);ctx.bezierCurveTo(rx+u,mix(ry,ky,.28),kx+l,ky-8,kx+l,ky);ctx.quadraticCurveTo(ax+t,ay,fx+t,fy-4);
 ctx.bezierCurveTo(fx+t+2,fy+6,fx+7,fy+9,fx,fy+9);ctx.bezierCurveTo(fx-8,fy+9,fx-t-2,fy+6,fx-t,fy-3);
 ctx.quadraticCurveTo(ax-t,ay,kx-l,ky);ctx.bezierCurveTo(kx-l,ky-8,rx-u,mix(ry,ky,.28),rx-u,ry);
 ctx.bezierCurveTo(rx-u,ry-u*.65,rx+u,ry-u*.65,rx+u,ry);ctx.closePath();
}

/** Fit a projected eye to the visible head, leaving room for the eyelid
 * outline and pupil. The painter additionally clips to its actual Bezier path. */
export function fitHandoverEye2D(p,x,y,rx,ry,visibility){
 const w=clamp(p.stand);if(w===0)return {x,y,scale:1};
 const g=handoverOutline2D({...p,stand:1}),pts=g.points;
 let lo=-47,hi=47;
 for(const yy of [y-ry*.70,y,y+ry*.70]){
  const h=yy+g.head.y,hits=[];
  for(let i=0;i<pts.length;i++){const a=pts[i],b=pts[(i+1)%pts.length];if((a[1]<=h&&b[1]>h)||(b[1]<=h&&a[1]>h))hits.push(a[0]+(b[0]-a[0])*(h-a[1])/(b[1]-a[1])-g.head.x);}
  hits.sort((a,b)=>a-b);if(hits.length>=2){lo=Math.max(lo,hits[0]+2.5);hi=Math.min(hi,hits.at(-1)-2.5);}
 }
 const span=Math.max(1,hi-lo),scale=Math.min(1,span/(2*(rx+2)));
 const half=Math.min(span*.49,(rx+2)*scale*Math.max(.16,visibility)),cx=lo<=hi?clamp(x,lo+half,hi-half):(lo+hi)*.5;
 return {x:mix(x,cx,w),y,scale:mix(1,scale,w)};
}

/** Upper rump attachment inside the torso in both profile directions. */
export function handoverRump2D(p){
 const g=handoverOutline2D({...p,stand:1}),pts=g.points,a=Math.abs(Math.sin(p.facing*Math.PI/2)),d=p.facing<0?-1:1;
 const upper=pts[d>0?17:9],lower=pts[d>0?14:12],mid=handoverBodyStation2D(p,.79);
 return {x:mix(mid.x,mix(upper[0],lower[0],.35)+d*11,a),y:mix(mid.y,mix(upper[1],lower[1],.35),a)};
}
export function handoverEyeWidth2D(p,side){
 const yaw=handoverHeadYaw2D(p),normal=.86*Math.cos(yaw)-side*.51*Math.sin(yaw);
 return mix(1,Math.max(.26,Math.sqrt(clamp(normal/.86))),clamp(p.stand));
}

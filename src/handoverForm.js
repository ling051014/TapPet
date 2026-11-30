import {emotionalTailControls,tailCubicPoint} from './tailMotion.js';
// Shared 2.5D profile landmarks, expressed from the original seat floor.
const SIDE=[
// t, dorsal x/y, ventral x/y (right-facing, viewed three quarters from front)
[.11,25,-176,75,-176],[.12,15,-171,83,-170],
[.21,5,-151,102,-151],[.24,5,-137,103,-135],
[.30,7,-116,95,-113],[.38,-5,-122,76,-92],
[.47,-24,-133,52,-72],[.53,-43,-135,34,-62],
[.57,-51,-134,19,-53],[.68,-73,-128,-15,-50],
[.79,-87,-112,-47,-55],[.83,-93,-103,-61,-53],
[.90,-97,-88,-81,-55],[.97,-97,-73,-92,-64],[1,-96,-69,-96,-69]
];
const FRONT=[
[.11,-36,-190,36,-190],[.12,-49,-183,49,-183],
[.21,-56,-163,56,-163],[.24,-58,-156,58,-156],
[.30,-59,-143,59,-143],[.38,-49,-126,49,-126],
[.47,-44,-108,44,-108],[.53,-49,-96,49,-96],
[.57,-54,-89,54,-89],[.68,-61,-73,61,-73],
[.79,-64,-57,64,-57],[.83,-62,-52,62,-52],
[.90,-53,-43,53,-43],[.97,-37,-36,37,-36],[1,-23,-35,23,-35]
];
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const mix=(a,b,t)=>a+(b-a)*t;
function row(table,t){let i=1;while(i<table.length-1&&table[i][0]<t)i++;const a=table[i-1],b=table[i],u=clamp((t-a[0])/(b[0]-a[0]));return a.slice(1).map((v,k)=>mix(v,b[k+1],u));}
export function handoverContour(p,t){
 const s=row(SIDE,t),f=row(FRONT,t),a=Math.abs(p.facing),d=p.facing<0?-1:1;
 const head=1-clamp((t-.30)/.22),back=Math.sin(Math.PI*clamp((t-.39)/.61));
 const lift=p.arch*back*23,drop=p.headDip*head*27,bob=p.bob*3;
 const reach=d*p.headReach*head*11;
 const l=d>0?[s[0],s[1]]:[-s[2],s[3]],r=d>0?[s[2],s[3]]:[-s[0],s[1]];
 let lx=mix(f[0],l[0],a)+reach,rx=mix(f[2],r[0],a)+reach;
 const ly=mix(f[1],l[1],a)-lift+drop-bob,ry=mix(f[3],r[1],a)-lift+drop-bob;
 const cx=(lx+rx)/2,cy=(ly+ry)/2,swell=1+.09*p.puff*back;
 lx=cx+(lx-cx)*swell;rx=cx+(rx-cx)*swell;
 return {x:cx,y:cy,left:{x:lx-cx,y:(ly-cy)*swell},right:{x:rx-cx,y:(ry-cy)*swell}};
}
// Anatomically distinct fore/hind and near/far legs; joint targets are in the
// same body space as the outline. At the front-facing midpoint feet never coincide.
export function handoverLeg2D(p,index,step,seatDrop=19){
 const w=p.stand,d=p.facing,a=Math.abs(d),side=index%2===0?-1:1,front=index<2;
 const root=handoverContour(p,front?.47:.79);
 const near=side*d>0,depth=front?seatDrop:1;
 const sx=side*(front?24:50),sy=depth;
 const tx=d*(front?49:-65)+side*(front?24:43)*(1-a)+side*12*a;
 const ty=mix(depth,near?12:-2,a);
 const turnLift=Math.max(0,Math.sin(p.turnStep*Math.PI*2+index*Math.PI*.5))*p.turnStep*6;
 const foot={x:mix(sx,tx,w)+step.x*306*w,y:mix(sy,ty,w)-step.lift*16*w-turnLift};
 const rx=mix(side*(front?24:50),root.x+d*(front?13:0)+side*mix(front?23:40,9,a),w);
 const ry=mix(front?-27:-18,root.y+16,w);
 const knee={x:mix(rx,foot.x,.46)+(front?-d*4:d*8)*w,y:mix(ry,foot.y,front?.53:.47)};
 const ankle={x:foot.x-(front?0:d*4)*w,y:foot.y-11*w};
 return {root:{x:rx,y:ry},knee,ankle,foot,upper:mix(front?12:15,front?17:24,w),lower:mix(10,front?11:13,w),toe:mix(front?13:14,12,w)};
}
/** At the frontal midpoint both forelegs are in front and both hind legs
 * are behind. The visible side switches smoothly through the front view. */
export function handoverLegForeground(p,index){
 const a=Math.abs(p.facing),side=index%2===0?-1:1,front=index<2;
 return mix(front?1:0,side*p.facing>0?1:0,a);
}
export function traceHandoverLeg(ctx,g){
 const {root:r,knee:k,ankle:a,foot:f,upper:u,lower:l,toe:t}=g;
 ctx.moveTo(r.x-u,r.y-5);
 ctx.bezierCurveTo(r.x-u,k.y-12,k.x-l,k.y-8,k.x-l,k.y);
 ctx.quadraticCurveTo(a.x-t,a.y,f.x-t,f.y-3);
 ctx.bezierCurveTo(f.x-t-2,f.y+6,f.x+t+1,f.y+8,f.x+t,f.y-2);
 ctx.quadraticCurveTo(a.x+t,a.y,k.x+l,k.y);
 ctx.bezierCurveTo(k.x+l,k.y-8,r.x+u,k.y-12,r.x+u,r.y-5);
 ctx.closePath();
}
/** Independently designed standing cross-sections of the Catta-shaped torso.
 * Ring order follows the existing seated torso topology (rump to neck).
 * Local Z points to the nose; Y remains upright in every pose. */
const RINGS=[
 [0,-.83,.70,0,0],[.07,-.76,.70,.20,.21],
 [.20,-.55,.75,.37,.34],[.36,-.29,.79,.40,.34],
 [.52,-.02,.79,.38,.32],[.68,.26,.83,.35,.32],
 [.83,.49,.88,.29,.29],[.95,.65,.94,.24,.24],[1,.73,.97,.17,.18]
];
export function handoverTorso3D(p,t,angle){
 const [z,y,rx,ry]=row(RINGS,clamp(t));
 const back=Math.sin(Math.PI*clamp(t/.94)),neck=clamp((t-.65)/.35);
 const arch=back*p.arch*.30,drop=neck*p.headDip*.22,reach=neck*p.headReach*.12;
 const swell=1+.19*p.puff*back, crouch=(p.crouch||0)*(.17+.07*neck);
 // (width, longitudinal, height) form a proper cross-section normal to the spine.
 return [Math.cos(angle)*rx*swell,y+arch-drop-crouch+p.bob*.026-Math.sin(angle)*ry*swell,z+reach];
}
export function handoverHead3D(p){return [0,1.06-p.headDip*.23-(p.crouch||0)*.24+p.bob*.026,.82+p.headReach*.13];}
export function handoverJoint3D(p,index){
 const front=index<2,side=index%2===0?-1:1,t=front?.73:.26;
 // 從站姿實際截面求根，整圈前腿根部需埋入胸腔。
 const a=handoverTorso3D(p,t,0),b=handoverTorso3D(p,t,Math.PI);
 return [side*(a[0]-b[0])*.16,(a[1]+b[1])*.5-.025,(a[2]+b[2])*.5];
}
export function handoverFoot3D(index,p){
 const side=index%2===0?-1:1,stance=p?.stance||0;
 return [side*(.25+.115*stance),.084,index<2?.48+.10*stance:-.55-.09*stance];
}
/** Root is embedded inside the very same rump cross-section as the torso.
 * The first portion exits along the rearward tangent, then bends. Never
 * rotate or lift a detached world-space tail root. */
export function handoverTailRoot3D(p){
 const a=handoverTorso3D(p,.16,0),b=handoverTorso3D(p,.16,Math.PI);
 return a.map((v,i)=>(v+b[i])*.5);
}
/** 兩個正式渲染器共用同一條情緒尾巴。以實際臀部高度保留尾毛與桌面間隙。 */
export function handoverTailControls(p){
 const root=handoverTailRoot3D(p);
 return emotionalTailControls(p.tailLift||0,p.tail,p.walk,p.cycle,Math.min(.43,root[1]-.18));
}
export function handoverTail3D(p,t,controls=handoverTailControls(p)){
 const u=clamp(t),root=handoverTailRoot3D(p),q=tailCubicPoint(controls,u);
 return [root[0]+q[0],root[1]+q[1],root[2]+q[2]];
}


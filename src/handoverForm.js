/** TapPet original pose artwork. Coordinates are authored for its existing 226px
 * seated silhouette, not extracted from another app. Each row is a homologous
 * contour station: t, center-x, center-y, left-x/y, right-x/y. Side and front
 * standing targets are independent shapes, not rotated seated cross sections. */
const SIDE=[
 [.11,62,-157,-39,0,41,0],[.12,62,-154,-43,-2,43,-2],
 [.21,64,-135,-48,-2,48,-3],[.24,64,-128,-48,0,48,0],
 [.30,60,-113,-47,0,47,0],[.38,44,-94,-36,-17,30,15],
 [.47,22,-80,-4,-32,8,26],[.53,7,-76,-1,-33,1,32],
 [.57,-5,-75,0,-33,0,33],[.68,-31,-74,-1,-35,0,33],
 [.79,-56,-70,-4,-31,-2,29],[.83,-63,-67,-5,-29,-4,26],
 [.90,-76,-63,-7,-23,-8,23],[.97,-84,-61,-4,-11,-5,13],
 [1,-87,-60,0,-3,0,3]
];
const FRONT=[
 [.11,0,-180,-40,0,40,0],[.12,0,-177,-49,0,49,0],
 [.21,0,-157,-56,0,56,0],[.24,0,-150,-57,0,57,0],
 [.30,0,-136,-59,0,59,0],[.38,0,-120,-48,0,48,0],
 [.47,0,-106,-43,0,43,0],[.53,0,-97,-49,0,49,0],
 [.57,0,-89,-55,0,55,0],[.68,0,-72,-62,0,62,0],
 [.79,0,-60,-64,0,64,0],[.83,0,-54,-61,0,61,0],
 [.90,0,-46,-55,0,55,0],[.97,0,-39,-39,0,39,0],
 [1,0,-36,-24,0,24,0]
];
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x));
const mix=(a,b,t)=>a+(b-a)*t;
function row(table,t){
 let i=1;while(i<table.length-1&&table[i][0]<t)i++;
 const a=table[i-1],b=table[i],u=clamp((t-a[0])/(b[0]-a[0]));
 return a.slice(1).map((v,k)=>mix(v,b[k+1],u));
}
export function handoverContour(p,t){
 const s=row(SIDE,t),f=row(FRONT,t),d=p.facing<0?-1:1,a=Math.abs(p.facing);
 const rear=Math.sin(Math.PI*clamp((t-.38)/.66)),head=1-clamp((t-.30)/.30);
 const cx=mix(f[0],s[0]*d,a)+d*head*p.headReach*12;
 const cy=mix(f[1],s[1],a)-rear*p.arch*25+head*p.headDip*22-p.bob*3;
 const lx=d>0?s[2]:-s[4],ly=d>0?s[3]:s[5],rx=d>0?s[4]:-s[2],ry=d>0?s[5]:s[3];
 const swell=1+.15*p.puff*rear;
 return {x:cx,y:cy,left:{x:mix(f[2],lx,a)*swell,y:mix(f[3],ly,a)*swell},right:{x:mix(f[4],rx,a)*swell,y:mix(f[5],ry,a)*swell}};
}
/** Independently designed standing cross-sections of the Catta-shaped torso.
 * Ring order follows the existing seated torso topology (rump to neck).
 * Local Z points to the nose; Y remains upright in every pose. */
const RINGS=[
 [0,-.83,.70,0,0],[.07,-.76,.70,.20,.21],
 [.20,-.55,.73,.34,.33],[.36,-.29,.76,.37,.32],
 [.52,-.02,.76,.35,.29],[.68,.26,.79,.32,.30],
 [.83,.49,.84,.26,.28],[.95,.65,.91,.20,.21],[1,.73,.94,.13,.15]
];
export function handoverTorso3D(p,t,angle){
 const [z,y,rx,ry]=row(RINGS,clamp(t));
 const back=Math.sin(Math.PI*clamp(t/.94)),neck=clamp((t-.65)/.35);
 const arch=back*p.arch*.27,drop=neck*p.headDip*.22,reach=neck*p.headReach*.12;
 const swell=1+.13*p.puff*back;
 // (width, longitudinal, height) form a proper cross-section normal to the spine.
 return [Math.cos(angle)*rx*swell,y+arch-drop+p.bob*.026-Math.sin(angle)*ry*swell,z+reach];
}
export function handoverHead3D(p){return [0,1.02-p.headDip*.23+p.bob*.026,.82+p.headReach*.13];}
export function handoverJoint3D(p,index){
 const front=index<2,side=index%2===0?-1:1;
 return [side*(front?.21:.24),(front?.73:.69)+p.arch*(front?.09:.13)+p.bob*.026,front?.40:-.51];
}
export function handoverFoot3D(index){
 return [index%2===0?-.22:.22,.084,index<2?.48:-.55];
}
export function handoverTail3D(p,t){
 const u=clamp(t),sway=p.tail*.17+Math.sin(p.cycle*Math.PI*2)*.035*p.walk;
 return [sway*u*u,.78+.60*Math.sin(u*Math.PI*.67)+p.arch*.13*(1-u)+p.bob*.026,-.76-.47*Math.sin(u*Math.PI*.62)+.15*u*u];
}

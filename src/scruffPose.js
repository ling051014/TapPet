/** 獨立拎起姿態，與原坐姿、鍵鼠 IK、交接及品種基礎形體完全分離。
 * 邏輯座標以後頸抓握點為原點、Y 向下、Z 向前；兩個渲染器共用同一姿勢。
 * 只參考 KimiCat 的獨立懸空狀態概念，以下控制點為 TapPet 自行設計。
 */
const clamp=x=>Math.max(0,Math.min(1,Number.isFinite(x)?x:0));
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=x=>{const t=clamp(x);return t*t*(3-2*t);};
export const SCRUFF_THRESHOLD=5;
export function startsScruffDrag(dx,dy){return Number.isFinite(dx)&&Number.isFinite(dy)&&Math.hypot(dx,dy)>=SCRUFF_THRESHOLD;}
const SEATED=[
 [0,64,52,31],[0,84,54,35],[0,106,62,42],[0,132,70,47],
 [0,157,73,50],[0,180,69,47],[0,202,58,39],[0,214,46,29],[0,218,0,0]
];
export const SCRUFF_HELD_RINGS=Object.freeze([
 [0,2,5,5],[3,22,16,14],[10,45,29,23],[8,72,41,30],
 [-7,105,40,33],[-18,135,36,30],[-25,160,29,26],[-23,180,19,17],[-22,191,0,0]
].map(r=>Object.freeze(r)));
const point=(x,y,z=0)=>[x,y,z];
const curve=(p,r0,r1,r2)=>({points:p,rootRadius:r0,waistRadius:r1,tipRadius:r2});
const blendCurve=(a,b,w)=>curve(a.points.map((p,i)=>p.map((v,k)=>mix(v,b.points[i][k],w))),mix(a.rootRadius,b.rootRadius,w),mix(a.waistRadius,b.waistRadius,w),mix(a.tipRadius,b.tipRadius,w));
const LEG_SEAT=[
 curve([point(-39,145,-7),point(-52,175,-7),point(-50,190,6),point(-50,211,12)],15,10,12),
 curve([point(39,145,-7),point(52,175,-7),point(50,190,6),point(50,211,12)],15,10,12),
 curve([point(-24,117,25),point(-25,164,31),point(-24,203,37),point(-24,229,39)],13,10,13),
 curve([point(24,117,25),point(25,164,31),point(24,203,37),point(24,229,39)],13,10,13)
];
const LEG_HELD=[
 curve([point(-14,136,-9),point(-10,168,-10),point(-4,190,-4),point(2,209,0)],16,9,12),
 curve([point(-28,140,5),point(-36,171,7),point(-35,197,14),point(-30,218,17)],16,10,12),
 curve([point(22,65,9),point(34,88,16),point(39,117,21),point(40,143,24)],13,9,12),
 curve([point(9,70,29),point(10,101,39),point(19,128,42),point(22,151,43)],14,10,12)
];
const TAIL_SEAT=curve([point(44,167,-17),point(72,147,-24),point(83,126,-27),point(75,103,-26)],13,10,8);
const TAIL_HELD=curve([point(-35,146,-19),point(-55,180,-23),point(-58,220,-20),point(-35,244,-16)],13,10,8);
export function sampleScruffPose(drag,dragging,elapsed=0,kink=false){
 const weight=clamp(drag),amount=smooth(weight),active=Boolean(dragging)||weight>.015;
 const t=Number.isFinite(elapsed)?elapsed:0;
 const phase=!active?'idle':dragging?(weight>.96?'held':'lifting'):'landing';
 const swing=amount*(Math.sin(t*3.2)*.035+Math.sin(t*5.1)*.012);
 const rings=SEATED.map((r,i)=>r.map((v,k)=>mix(v,SCRUFF_HELD_RINGS[i][k],amount)));
 const legs=LEG_SEAT.map((l,i)=>blendCurve(l,LEG_HELD[i],amount));
 const tail=blendCurve(TAIL_SEAT,TAIL_HELD,amount);
 tail.points[2][0]+=Math.sin(t*3.8)*4*amount;
 if(kink){tail.points[2][0]-=10*amount;tail.points[3][0]+=5*amount;tail.points[3][1]-=15*amount;}
 return {active,phase,amount,swing,rings,legs,tail,head:{x:mix(0,24,amount),y:mix(42.24,59,amount),scale:mix(1,.83,amount),roll:amount*.10}};
}
export function sampleScruffRing(rings,t){
 const x=clamp(t)*(rings.length-1),i=Math.min(rings.length-2,Math.floor(x)),u=x-i;
 return rings[i].map((v,k)=>mix(v,rings[i+1][k],u));
}
export function sampleScruffCurve(c,t){
 const u=clamp(t),v=1-u,[a,b,d,e]=c.points;
 return a.map((x,i)=>v*v*v*x+3*v*v*u*b[i]+3*v*u*u*d[i]+u*u*u*e[i]);
}
export function scruffRadius(c,t){
 const u=clamp(t);
 return u<=.76?mix(c.rootRadius,c.waistRadius,smooth(u/.76)):mix(c.waistRadius,c.tipRadius,smooth((u-.76)/.24));
}

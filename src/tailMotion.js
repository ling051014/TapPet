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

/** 共享尾巴尺寸。3D 使用實際模型單位，2.5D 使用原有外觀的投影長度上限。 */
export const TAIL_MODEL_LENGTH=1.43;
export const TAIL_SCREEN_LENGTH=128;
export function tailCurveLength(c,steps=32){
 let len=0,prev=c[0];
 for(let i=1;i<=steps;i++){const q=tailCubicPoint(c,i/steps);len+=Math.hypot(...q.map((v,k)=>v-prev[k]));prev=q;}
 return len;
}
/** 連續三次曲線，保持尾根不動。睡眠 / 拍桌的垂直位置維持原樣，僅調整水平尺度。 */
export function fitTailLength(c,length,horizontal=false,onlyLimit=false){
 const root=c[0],len=tailCurveLength(c);
 if(!Number.isFinite(len)||len<1e-6||length<=0)return c.map(p=>p.slice());
 if((onlyLimit&&len<=length)||Math.abs(len-length)<length*.00025)return c.map(p=>p.slice());
 if(!horizontal)return c.map(p=>p.map((v,k)=>root[k]+(v-root[k])*length/len));
 // 預先計算每個線段的水平 / 垂直分量，二分過程不再重複建立點陣列。
 const chords=[];let prev=root;
 for(let i=1;i<=32;i++){const q=tailCubicPoint(c,i/32);chords.push([Math.hypot(q[0]-prev[0],q[2]-prev[2]),q[1]-prev[1]]);prev=q;}
 const arc=k=>chords.reduce((sum,[h,y])=>sum+Math.hypot(h*k,y),0);
 if(arc(0)>=length)return c.map(p=>[root[0],p[1],root[2]]);
 let lo=0,hi=Math.max(1,length/Math.max(.001,len))*3;
 while(arc(hi)<length&&hi<16)hi*=2;
 for(let i=0;i<15;i++){const m=(lo+hi)/2;if(arc(m)<length)lo=m;else hi=m;}
 const k=(lo+hi)/2;return c.map(p=>[root[0]+(p[0]-root[0])*k,p[1],root[2]+(p[2]-root[2])*k]);
}
/** 從固定的 0 / .2 / .8 / 1 取樣還原單一三次曲線；不以多個 Catmull-Rom 段反覆折返。 */
export function tailCubicFromSamples(root,a,b,tip){
 const d=.384*.384-.096*.096;
 const av=a.map((v,i)=>v-.512*root[i]-.008*tip[i]),bv=b.map((v,i)=>v-.008*root[i]-.512*tip[i]);
 return [root.slice(),av.map((v,i)=>(.384*v-.096*bv[i])/d),bv.map((v,i)=>(.384*v-.096*av[i])/d),tip.slice()];
}
export function seatedTailControls(root){
 return fitTailLength([root, [root[0],root[1]+.09,root[2]-.33],
  [root[0]+.88,root[1]+.85,root[2]-.38],[root[0]+.76,root[1]+1.12,root[2]-.10]],TAIL_MODEL_LENGTH);
}
/** 可達按鍵：一條平順的單側弧線，尾端保持目標位置。
 * 距離不足或彎曲空間不夠回傳 null，交還正常前後腳分工。 */
export function tailTapControls(root,tip,length,preferred){
 const delta=tip.map((v,i)=>v-root[i]),d=Math.hypot(...delta);
 if(!Number.isFinite(d)||length<=0||d<length*.35||d>length*.94)return null;
 const axis=delta.map(v=>v/d),dot=preferred.reduce((sum,v,i)=>sum+v*axis[i],0);
 const lateral=preferred.map((v,i)=>v-dot*axis[i]),m=Math.hypot(...lateral);
 if(m<1e-6)return null;
 const n=lateral.map(v=>v/m);
 const make=height=>[root.slice(),root.map((v,i)=>v+delta[i]/3+n[i]*height),
  root.map((v,i)=>v+delta[i]*2/3+n[i]*height),tip.slice()];
 // 這條弧線沿弦方向等速前進，法向位移為 3h*t*(1-t)。
 // 使用弧長積分閉式解，二分時不再反覆配置 32 組曲線點。
 const arc=h=>{const k=3*h;return k<1e-8?d:.5*(Math.hypot(d,k)+d*d/k*Math.asinh(k/d));};
 let lo=0,hi=length*.65;
 if(arc(hi)<length)return null;
 for(let i=0;i<14;i++){const mid=(lo+hi)/2;if(arc(mid)<length)lo=mid;else hi=mid;}
 return make((lo+hi)/2);
}
export function tailPoseControls(p){return [[p.startX,p.startY],[p.cp1X,p.cp1Y],[p.cp2X,p.cp2Y],[p.endX,p.endY]];}
export function tailControlsPose(c){return {startX:c[0][0],startY:c[0][1],cp1X:c[1][0],cp1Y:c[1][1],cp2X:c[2][0],cp2Y:c[2][1],endX:c[3][0],endY:c[3][1]};}

/** 一般清醒尾巴沿根至尖的軸向單調前進，控制點不能反覆折返。
 * 只在普通待機用；蜷縮、拍桌與麒麟尾保有專用形狀。 */
export function limitTailBend(c){
 const root=c[0],tip=c[3],d=tip.map((v,i)=>v-root[i]),length=Math.hypot(...d);if(length<1e-7)return c.map(v=>v.slice());
 const axis=d.map(v=>v/length),result=[root.slice()];
 let previous=0;
 for(let i=1;i<3;i++){
  const v=c[i].map((x,k)=>x-root[k]),dot=v.reduce((sum,x,k)=>sum+x*axis[k],0),along=clamp(dot,previous+(i===1?.05:.08)*length,(i===1?.70:.95)*length),side=v.map((x,k)=>x-axis[k]*dot),m=Math.hypot(...side),scale=Math.min(1,length*.45/Math.max(1e-7,m));
  result.push(root.map((x,k)=>x+axis[k]*along+side[k]*scale));previous=along;
 }
 return [...result,tip.slice()];
}

/** 共用環抱姿勢：固定尾根，單側沿臀部外緣朝前收攏。 */
export function wrapTailControls(root,length,weight,normal,target){
 const w=clamp(weight,0,1);if(w<=0)return normal;
 const curled=fitTailLength([root,...target],length,false,true);
 return fitTailLength(normal.map((v,i)=>lerp(v,curled[i],w)),length,false,true);
}

/** Renderer-neutral anatomy and reach. Existing Catta scale retained.
 * Ratios are stylized calibration values, not measured feline anatomy. */
export const CAT_RIG=Object.freeze({modelUnit:.72,modelScale:.90,bodyHeightFactor:.98,shoulderStation:1.5,bodyHeight2D:226,shoulderHeight2D:113,upperRatio:.65,lowerRatio:.70,comfortableReach:.91,reachLateral:.86,reachLower:.62,reachForward:.72});
export const RIG_SHOULDER_Y=CAT_RIG.modelUnit*CAT_RIG.bodyHeightFactor*CAT_RIG.shoulderStation;
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const norm=v=>Math.hypot(...v);
const sub=(a,b)=>a.map((x,i)=>x-b[i]),add=(a,b)=>a.map((x,i)=>x+b[i]),scale=(a,k)=>a.map(x=>x*k);
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t);
export function chestInfluence(h){const u=clamp(h,0,1);return u*u*(3-2*u);}
export function forelimbLengths(h){return [CAT_RIG.upperRatio*h,CAT_RIG.lowerRatio*h];}
export function solveChestReach(goals,h,bounds){
 const offset=Array(bounds.length).fill(0),max=forelimbLengths(h).reduce((a,b)=>a+b)*CAT_RIG.comfortableReach;
 for(let k=0;k<32;k++){
  const correction=Array(offset.length).fill(0);let sum=0;
  for(const g of goals){
   if(g.weight<=0)continue;
   const delta=sub(g.target,add(g.shoulder,offset)),d=norm(delta);
   if(d<=max+1e-7)continue;
   for(let i=0;i<offset.length;i++)correction[i]+=delta[i]*(d-max)/d*g.weight;
   sum+=g.weight;
  }
  if(!sum)break;
  const old=offset.slice();
  for(let i=0;i<offset.length;i++)offset[i]=clamp(offset[i]+.75*correction[i]/sum,...bounds[i]);
  if(norm(sub(old,offset))<1e-7)break;
 }
 return offset;
}
export function limitForepaw(shoulder,target,h){
 const delta=sub(target,shoulder),d=norm(delta),max=forelimbLengths(h).reduce((a,b)=>a+b)-1e-5;
 return d>max?add(shoulder,scale(delta,max/d)):target.slice();
}
/** 陪伴動作專用的短距離工作區，與鍵盤 / 滑鼠的可達距離分開。
 * 伸爪僅保留接近前胸的自然幅度，不再把掌端推到極限骨長製造蜘蛛腳。 */
export function limitCompanionPaw(shoulder,target,h){
 const d=sub(target,shoulder),length=norm(d),max=h*1.08;
 if(!Number.isFinite(length)||!Number.isFinite(max)||max<=0)return shoulder.slice();
 return length>max?add(shoulder,scale(d,max/length)):target.slice();
}
export function solveForelimb(shoulder,target,h,pole){
 const [upper,lower]=forelimbLengths(h),delta=sub(target,shoulder),raw=norm(delta),n=delta.length;
 const u=raw>1e-9?scale(delta,1/raw):Array.from({length:n},(_,i)=>i===1?1:0);
 const d=clamp(raw,Math.abs(upper-lower)+1e-5,upper+lower-1e-5),end=add(shoulder,scale(u,d));
 let v=sub(pole,scale(u,dot(pole,u)));
 if(norm(v)<1e-7){let i=0;for(let k=1;k<n;k++)if(Math.abs(u[k])<Math.abs(u[i]))i=k;const axis=Array(n).fill(0);axis[i]=1;v=sub(axis,scale(u,dot(axis,u)));}
 v=scale(v,1/Math.max(1e-9,norm(v)));
 const along=(upper*upper-lower*lower+d*d)/(2*d),bend=Math.sqrt(Math.max(0,upper*upper-along*along));
 return {end,elbow:add(shoulder,add(scale(u,along),scale(v,bend))),upper,lower,clamped:Math.abs(raw-d)>1e-6};
}
export function sampleForelimb(shoulder,elbow,end,t){
 const a=mix(shoulder,elbow,.84),b=mix(elbow,end,.16),u=clamp(t,0,1);
 if(u<=.42)return mix(shoulder,a,u/.42);
 if(u>=.58)return mix(b,end,(u-.58)/.42);
 const v=(u-.42)/.16;
 return mix(mix(a,elbow,v),mix(elbow,b,v),v);
}

/** 握鼠專用：肩胸沿傾身圓弧移動，而非任意向下壓縮。
 * 第一個目標為滑鼠；必要時有限度調整臀部的桌面位置，
 * 另一前爪仍參與可達範圍計算。2D 的 Y 朝下，3D 的 Y 朝上。 */
export function solveMousePosture(goals,h,dimensions=2){
 const n=goals[0]?.shoulder.length??dimensions,zero=Array(n).fill(0);
 if(!goals.length)return {chest:zero,seat:zero.slice(),angle:0};
 const g=goals[0],delta=sub(g.target,g.shoulder);
 const horizontal=n===2?[delta[0]]:[delta[0],delta[2]],length=norm(horizontal);
 const dir=length>1e-9?scale(horizontal,1/length):horizontal.map(()=>0);
 const max=h*(CAT_RIG.upperRatio+CAT_RIG.lowerRatio),comfortable=max*.94;
 let best=null,cost=Infinity;
 for(let i=0;i<=12;i++)for(let j=0;j<=12;j++){
  const angle=i/12*.58,slide=j/12*.60,side=Math.sin(angle)*h,down=(1-Math.cos(angle))*h;
  const chest=n===2?[dir[0]*side,down]:[dir[0]*side,-down,dir[1]*side];
  const seat=n===2?[dir[0]*slide*h,slide*h*.33]:[dir[0]*slide*h,0,dir[1]*slide*h];
  let score=.055*angle*angle+.032*slide*slide;
  for(const goal of goals){
   const d=norm(sub(goal.target,add(goal.shoulder,add(chest,seat))));
   const hard=Math.max(0,d-max)/h,soft=Math.max(0,d-comfortable)/h;
   score+=goal.weight*(75*hard*hard+1.1*soft*soft);
  }
  if(score<cost){cost=score;best={chest,seat,angle};}
 }
 return best;
}

/** 清醒鍵鼠姿勢以有限角度傾身；不以無界胸部位移拉長或壓扁軀幹。 */
export function limitChestLean(offset,h,maxAngle=.30){
 const side=offset.length===2?[offset[0]]:[offset[0],offset[2]],length=norm(side);
 const travel=Math.min(length,Math.sin(maxAngle)*h),ratio=length>1e-9?travel/length:0;
 const drop=h-Math.sqrt(Math.max(0,h*h-travel*travel));
 const extra=Math.min(Math.abs(offset[1]),h*.025);
 return offset.length===2?[offset[0]*ratio,Math.min(Math.max(0,offset[1]),drop+extra)]:[offset[0]*ratio,-Math.min(Math.max(0,-offset[1]),drop+extra),offset[2]*ratio];
}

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

/** 0 為睜眼、1 為完全閉合。明確閉眼與一般瞇眼分離。 */
const clamp=(x:number)=>Math.max(0,Math.min(1,x));
const smooth=(x:number)=>{const u=clamp(x);return u*u*(3-2*u);};
export const FULL_EYE_CLOSURE=.82;
/** 短眨眼有確定的全閉平台，30 FPS 也能取到，保留平滑進出。 */
export function blinkEnvelope(progress:number):number{
 const u=clamp(progress);return smooth(u/.30)*(1-smooth((u-.65)/.35));
}
export function eyeClosureTarget(close:number):number{
 const c=clamp(close);return c>=FULL_EYE_CLOSURE?1:c;
}
/** 3D 不可讓低通濾波吃掉全閉幀；睜開時仍平滑，避免殘留虹膜。 */
export function stepEyeClosure(previous:number,target:number,dt:number,privacy=false):number{
 const next=eyeClosureTarget(target);if(privacy||next===1)return 1;
 return clamp(previous+(next-previous)*(1-Math.exp(-Math.max(0,dt)*(next>previous?34:24))));
}
export function eyesFullyClosed(value:number):boolean{return value>=FULL_EYE_CLOSURE;}

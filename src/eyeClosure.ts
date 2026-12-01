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


/** 逐步收小開口，完全閉合時為 0；不把瞳孔先移除而留下整片虹膜。 */
export function eyeOpeningRatio(closure:number):number{
 return 1-smooth(clamp(closure/FULL_EYE_CLOSURE));
}
/** 眼瞼使用貼近臉部毛色的中性明暗差，不使用虹膜 / 高光色。 */
export function closedLidColor(fur:string):string{
 const m=fur.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
 if(!m)return '#625b59';
 const hex=m[1].length===3?m[1].split('').map(x=>x+x).join(''):m[1];
 const channels=[0,2,4].map(i=>parseInt(hex.slice(i,i+2),16));
 const l=.299*channels[0]+.587*channels[1]+.114*channels[2];
 const target=l<96?[155,147,153]:[46,39,37],blend=l<96?.32:.64;
 return '#'+channels.map((v,i)=>Math.round(v+(target[i]-v)*blend).toString(16).padStart(2,'0')).join('');
}

/** 半圓厭世眼是獨立眼皮遮蔽參數，眨眼 / 睡眠 / 防窺仍優先完整閉合。 */
export function expressionLidAmount(id:string|null,blink:number,annoyance:number,anger:number):number{
 const peaks:Record<string,number>={'bored':.52,'slack-off':.38,'side-eye':.24,'smug':.46,'sulk':.45};
 const peak=id?peaks[id]:undefined;
 return clamp(Math.max(peak?blink/peak*(id==='side-eye'?.86:1):0,annoyance*.90,anger*.90));
}

import {TapPetEngine} from './catEngine';
import type {TapPetEngine3D} from './catEngine3d';
import type {CatSkinConfig} from './catSkins';
import type {RenderMode} from './rendererHost';

const cache=new Map<string,string>();
const pending=new Map<string,Promise<string>>();
const requested=new WeakMap<HTMLImageElement,string>();
const keyFor=(skin:CatSkinConfig,mode:RenderMode)=>mode+':'+JSON.stringify(skin);
function remember(key:string,source:string):string{
  if(cache.size>=128)cache.delete(cache.keys().next().value!);
  cache.set(key,source);return source;
}
let avatarRenderer2d:TapPetEngine|null=null,release2dTimer:number|null=null;
function avatar2d(skin:CatSkinConfig):string{
  const key=keyFor(skin,'2d'),cached=cache.get(key);if(cached)return cached;
  const engine=avatarRenderer2d??=new TapPetEngine(document.createElement('canvas'),{embedded:true,snapshot:true});
  if(release2dTimer!==null)window.clearTimeout(release2dTimer);
  try{engine.setCatAppearance(skin.id,skin);return remember(key,engine.captureHeadAvatar());}
  finally{release2dTimer=window.setTimeout(()=>{release2dTimer=null;avatarRenderer2d?.setParked(true);avatarRenderer2d=null;},1500);}
}
let renderer:TapPetEngine3D|null=null;
let loading:Promise<TapPetEngine3D>|null=null;
let releaseTimer:number|null=null;
let unavailable=false;
function acquire3d():Promise<TapPetEngine3D>{
  if(renderer)return Promise.resolve(renderer);
  if(unavailable)return Promise.reject(new Error('3D 頭像渲染不可用'));
  if(!loading)loading=import('./catEngine3d').then(({TapPetEngine3D})=>{
    // 批次共用同一個離屏實例，不啟動動畫、不掛到使用者的桌寵畫布。
    const canvas=document.createElement('canvas');
    renderer=new TapPetEngine3D(canvas,{embedded:true});return renderer;
  }).catch(error=>{unavailable=true;throw error;}).finally(()=>{loading=null;});
  return loading;
}
function releaseWhenIdle():void{
  if(releaseTimer!==null)window.clearTimeout(releaseTimer);
  releaseTimer=window.setTimeout(()=>{
    releaseTimer=null;if(pending.size)return;
    renderer?.dispose();renderer=null;
  },800);
}
function avatar3d(skin:CatSkinConfig):Promise<string>{
  const key=keyFor(skin,'3d'),cached=cache.get(key);if(cached)return Promise.resolve(cached);
  const active=pending.get(key);if(active)return active;
  if(releaseTimer!==null){window.clearTimeout(releaseTimer);releaseTimer=null;}
  const task=acquire3d().then(engine=>remember(key,engine.captureHeadAvatar(skin)))
    .finally(()=>{pending.delete(key);if(!pending.size)releaseWhenIdle();});
  pending.set(key,task);return task;
}
/** 官網離屏工作佇列使用的原始圖片來源；不偽裝失敗的 3D 為 3D。 */
export async function captureCatAvatarSource(skin:CatSkinConfig,mode:RenderMode):Promise<string>{return mode==='3d'?avatar3d(skin):avatar2d(skin);}
/** 模式與完整外觀皆是 cache key；過期請求不能覆蓋較新的模式或自訂花紋。 */
export function updateCatAvatar(img:HTMLImageElement,skin:CatSkinConfig,mode:RenderMode='2d'):void{
  const key=keyFor(skin,mode);
  if(requested.get(img)===key)return;
  requested.set(img,key);img.dataset.avatarRequestedMode=mode;
  const apply=(source:string,actual:RenderMode,fallback=false)=>{
    if(requested.get(img)!==key)return;
    img.src=source;img.dataset.avatarMode=actual;img.dataset.avatarState=fallback?'fallback':'ready';
    img.title=fallback?'3D 頭像無法產生，目前顯示 2.5D 頭像':'';
  };
  if(mode==='2d'){apply(avatar2d(skin),'2d');return;}
  const cached=cache.get(key);if(cached){apply(cached,'3d');return;}
  img.dataset.avatarState='loading';img.title='正在產生 3D 頭像';
  // 載入期間不把舊 2.5D 頭像標記成 3D；只有真正的 3D 圖片完成才更新。
  avatar3d(skin).then(source=>apply(source,'3d')).catch(()=>apply(avatar2d(skin),'2d',true));
}
export function catAvatar(skin:CatSkinConfig,mode:RenderMode='2d'):HTMLImageElement{
  const img=document.createElement('img');img.className='cat-choice-avatar';img.alt='';img.width=30;img.height=30;
  updateCatAvatar(img,skin,mode);return img;
}

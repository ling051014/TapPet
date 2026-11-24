import {KuroCatEngine} from './catEngine';
import type {CatSkinConfig} from './catSkins';
const cache=new Map<string,string>();
export function catAvatar(skin:CatSkinConfig):HTMLImageElement{
  const key=JSON.stringify(skin);let source=cache.get(key);
  if(!source){const canvas=document.createElement('canvas');const engine=new KuroCatEngine(canvas,{embedded:true,snapshot:true});engine.setCatAppearance(skin.id,skin);source=engine.captureHeadAvatar();if(cache.size>=64)cache.delete(cache.keys().next().value!);cache.set(key,source);}
  const img=document.createElement('img');img.className='cat-choice-avatar';img.alt='';img.src=source;img.width=30;img.height=30;return img;
}

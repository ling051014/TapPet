import {withEyeColors,type AppearanceColors} from '../../src/appearanceColors';
import type {CatSkinConfig} from '../../src/catSkins';
import type {RenderMode} from '../../src/rendererHost';
import {captureCatAvatarSource} from '../../src/catAvatar';
import {memoryPreview,previewKey,previewTurn,readPreview,savePreview} from './webPreviewCache';

type Entry={img:HTMLImageElement;sourceSkin:CatSkinConfig;skin:CatSkinConfig;mode:RenderMode;visible:boolean;request:number;finished:boolean};
export function createWebAvatarGrid(){
  const entries=new Map<HTMLImageElement,Entry>();let working=false,eyeColors:Partial<AppearanceColors>={};
  const custom=(entry:Entry)=>!!(entry.skin.leftIrisColor||entry.skin.rightIrisColor);
  const needed=(entry:Entry)=>entry.visible&&!entry.finished&&entry.img.isConnected&&!document.hidden;
  const apply=(entry:Entry,request:number,source:string,mode:RenderMode,fallback=false)=>{
    if(entry.request!==request)return;
    entry.img.src=source;entry.img.dataset.avatarMode=mode;
    entry.img.dataset.avatarState=fallback?'fallback':'ready';entry.img.title=fallback?'3D 頭像無法產生，目前顯示 2.5D 頭像':'';
    entry.finished=true;
  };
  async function run(){
    if(working)return;working=true;
    try{
      for(;;){
        const entry=[...entries.values()].find(needed);if(!entry)return;
        const request=entry.request,mode=entry.mode,skin=entry.skin,isCustom=custom(entry),key=previewKey('avatar',mode,skin.id);
        await previewTurn();
        if(!needed(entry)||entry.request!==request)continue;
        try{
          let source=isCustom?null:await readPreview(key);
          if(!needed(entry)||entry.request!==request)continue;
          const fromCache=!!source;
          if(!source){source=await captureCatAvatarSource(skin,mode);if(!isCustom&&entry.request===request)savePreview(key,source);}
          if(entry.request===request){entry.img.dataset.previewSource=fromCache?(source.startsWith('data:')?'cache':'static'):'rendered';apply(entry,request,source,mode);}
        }catch{
          if(entry.request!==request||!needed(entry))continue;
          try{
            const fallbackKey=previewKey('avatar','2d',entry.skin.id);
            let source=isCustom?null:await readPreview(fallbackKey);
            if(!needed(entry)||entry.request!==request)continue;
            if(!source){source=await captureCatAvatarSource(skin,'2d');if(!isCustom&&entry.request===request)savePreview(fallbackKey,source);}
            apply(entry,request,source,'2d',mode==='3d');
          }catch{if(entry.request===request){entry.finished=true;entry.img.dataset.avatarState='failed';}}
        }
      }
    }finally{working=false;}
  }
  const observer=new IntersectionObserver(changes=>{
    for(const change of changes){const entry=entries.get(change.target as HTMLImageElement);if(entry)entry.visible=change.isIntersecting;}
    void run();
  },{rootMargin:'80px 0px'});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)void run();});
  function update(entry:Entry,mode:RenderMode,force=false){
    if(!force&&entry.mode===mode&&entry.request>0)return;
    entry.mode=mode;entry.request++;entry.finished=false;
    entry.img.dataset.avatarRequestedMode=mode;entry.img.dataset.avatarState='loading';
    const cached=custom(entry)?null:memoryPreview(previewKey('avatar',mode,entry.skin.id));if(cached){entry.img.dataset.previewSource=cached.startsWith('data:')?'cache':'static';apply(entry,entry.request,cached,mode);}
  }
  return {
    create(skin:CatSkinConfig,mode:RenderMode):HTMLImageElement{
      const img=document.createElement('img');img.className='cat-choice-avatar';img.alt='';img.width=30;img.height=30;img.decoding='async';
      const entry:Entry={img,sourceSkin:skin,skin:withEyeColors(skin,eyeColors),mode,visible:false,request:0,finished:false};entries.set(img,entry);update(entry,mode);observer.observe(img);return img;
    },
    setEyeColors(prefs:Partial<AppearanceColors>){eyeColors=prefs;for(const entry of entries.values()){const next=withEyeColors(entry.sourceSkin,prefs);if(JSON.stringify(next)!==JSON.stringify(entry.skin)){entry.skin=next;update(entry,entry.mode,true);}}void run();},
    setMode(mode:RenderMode){for(const entry of entries.values())update(entry,mode);void run();},
  };
}

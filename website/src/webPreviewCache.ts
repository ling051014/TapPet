/** 只保存公開的內建貓咪預覽，沒有鍵鼠歷史或使用者資料。 */
declare const __TAPPET_WEB_PREVIEW_VERSION__:string;
declare const __TAPPET_WEB_PREVIEW_FILES__:string[];
export const previewVersion=__TAPPET_WEB_PREVIEW_VERSION__;
const staticFiles=new Set(__TAPPET_WEB_PREVIEW_FILES__);
const memory=new Map<string,string>(),MAX_MEMORY=96,MAX_DISK=160;
const cachePrefix='tappet-web-preview-v1-',cacheName=cachePrefix+previewVersion;
let disk:Promise<Cache|null>|null=null;
let writes=Promise.resolve();
export function previewKey(kind:'avatar'|'state',mode:'2d'|'3d',skin:string,state?:string){
  return kind+'/'+mode+'/'+skin+(kind==='state'?'/'+state+'.webp':'.png');
}
function diskRequest(key:string){return new Request(new URL('/.tappet-preview-cache/'+previewVersion+'/'+key,location.origin));}
function openDisk():Promise<Cache|null>{
  if(!disk)disk=(async()=>{
    // Vite 開發期間不留跨重新整理的圖片；避免 HMR 掩蓋原始碼更新。
    if(!import.meta.env.PROD||!('caches' in window))return null;
    try{
      const store=await caches.open(cacheName);
      const names=await caches.keys();
      await Promise.all(names.filter(name=>name.startsWith(cachePrefix)&&name!==cacheName).map(name=>caches.delete(name)));
      return store;
    }catch{return null;}
  })();
  return disk;
}
function remember(key:string,source:string){
  memory.delete(key);memory.set(key,source);
  while(memory.size>MAX_MEMORY)memory.delete(memory.keys().next().value!);
  return source;
}
export function memoryPreview(key:string):string|null{
  const source=memory.get(key);return source?remember(key,source):null;
}
export async function readPreview(key:string):Promise<string|null>{
  const existing=memoryPreview(key);if(existing)return existing;
  if(staticFiles.has(key)){
    try{
      const url=new URL('preview-assets/'+previewVersion+'/'+key,document.baseURI).href;
      const image=new Image();image.src=url;await image.decode();
      if(image.naturalWidth>0)return remember(key,url);
    }catch{/* 不因部分靜態資產部署失敗而中止圖鑑 */}
  }
  try{
    const store=await openDisk(),response=await store?.match(diskRequest(key));
    const data=await response?.text();
    if(data?.startsWith('data:image/'))return remember(key,data);
  }catch{/* Safari 私密模式 / 儲存額度不足時仍可使用記憶體 */}
  return null;
}
export function savePreview(key:string,source:string):void{
  if(!source.startsWith('data:image/'))return;
  remember(key,source);
  writes=writes.then(async()=>{
    const store=await openDisk();if(!store)return;
    try{
      await store.put(diskRequest(key),new Response(source,{headers:{'Content-Type':'text/plain'}}));
      const keys=await store.keys();
      for(const request of keys.slice(0,Math.max(0,keys.length-MAX_DISK)))await store.delete(request);
    }catch{/* 快取是選配，不影響試玩 */}
  }).catch(()=>{});
}
let lastScroll=-Infinity;
window.addEventListener('scroll',()=>{lastScroll=performance.now();},{passive:true});
/** 每一張即時圖片獨立讓出主執行緒；捲動期間不開啟新的渲染工作。 */
export function previewTurn():Promise<void>{
  // rAF 在背景分頁可能無限停住；隱藏時只結束本次排程，不執行渲染。
  return new Promise(resolve=>{
    if(document.hidden){resolve();return;}
    let frame=0,timer=0,done=false;
    const finish=()=>{if(done)return;done=true;cancelAnimationFrame(frame);clearTimeout(timer);document.removeEventListener('visibilitychange',onVisibility);resolve();};
    const onVisibility=()=>{if(document.hidden)finish();};
    document.addEventListener('visibilitychange',onVisibility);
    const waitForQuiet=()=>{
      if(document.hidden){finish();return;}
      const remaining=160-(performance.now()-lastScroll);
      if(remaining>0){timer=window.setTimeout(waitForQuiet,Math.ceil(remaining));return;}
      frame=requestAnimationFrame(()=>{timer=window.setTimeout(()=>{if(performance.now()-lastScroll<160)waitForQuiet();else finish();},0);});
    };
    waitForQuiet();
  });
}

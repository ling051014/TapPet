const releaseUrl = 'https://api.github.com/repos/ling051014/KuroCat-TW/releases/tags/windows-dev';
const names=['KuroCat-TW-windows-x64-app.zip','KuroCat-TW-windows-x64-installer.zip'];
const beforeKeyboardUpdate='f2c7bde23a2ecce4c6c23bb5f727b6e30a82d3fc';
const keyboardUpdate='d5c426f3ac40e4f158600c143df7e812761e087a';

type Release = {body?:string;draft?:boolean;assets?:{name:string;state:string;updated_at?:string}[]};

/** 顯示已發布下載檔的真實版本，不使用 main 最新 commit 冒充發布版本。
 * 這是純資訊欄位：任何網路錯誤都不得停用、移除或更改直接下載連結。 */
export function initPublishedWindowsVersion():void {
  const label=document.getElementById('windows-published-version');
  if(!label)return;
  const update=async()=>{
    try{
      const response=await fetch(releaseUrl,{cache:'no-cache',signal:AbortSignal.timeout(8000)});
      if(!response.ok)throw Error('release status unavailable');
      const release:Release=await response.json();
      const assets=names.map(name=>release.assets?.find(asset=>asset.name===name&&asset.state==='uploaded'));
      const sha=release.body?.match(/本次建置 commit:\s*([a-f0-9]{40})/i)?.[1];
      if(release.draft||assets.some(a=>!a)||!sha)throw Error('release metadata incomplete');
      const times=assets.map(a=>Date.parse(a?.updated_at??''));
      if(times.some(t=>!Number.isFinite(t)))throw Error('asset timestamp missing');
      const time=new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(Math.max(...times)));
      // 現階段使用者要求辨別鍵盤/頭像更新。未來任何版本仍會顯示真實發布時間及建置識別。
      const feature=sha===beforeKeyboardUpdate?' · 鍵盤配色與頭像更新尚未發布':sha===keyboardUpdate?' · 鍵盤配色與頭像更新已發布':'';
      label.textContent='目前下載版本：'+time+'（'+sha.slice(0,7)+'）'+feature;
      label.dataset.status='published';
    }catch{
      label.textContent='暫時無法取得發布時間，仍可直接下載最近已發布的版本。';
      label.dataset.status='unavailable';
    }
  };
  void update();
}

import release from './windowsRelease.json';

const BASE='https://github.com/ling051014/KuroCat-TW/releases/download/windows-dev/';

/** 由成功發布的 Windows 建置寫入，網站不向 GitHub API 查詢。 */
export function initPublishedWindowsVersion():void{
  const label=document.getElementById('windows-published-version');
  if(!label)return;
  const date=new Date(release.publishedAt);
  if(!Number.isFinite(date.getTime())||!(/^[a-f0-9]{40}$/i.test(release.commit)))return;
  const time=new Intl.DateTimeFormat('zh-TW',{timeZone:'Asia/Taipei',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(date);
  label.textContent='v'+release.version+' · '+time;
  label.title='建置 '+release.commit.slice(0,7);
  label.dataset.status='published';
  for(const [id,name] of [['windows-dev-app',release.app],['windows-dev-installer',release.installer]]){
    const anchor=document.getElementById(id) as HTMLAnchorElement|null;
    if(anchor&&/^KuroCat-TW-windows-x64-(app|installer)(-[a-f0-9]{7,40})?\.zip$/.test(name)){
      anchor.href=BASE+name;anchor.download=name;
    }
  }
}

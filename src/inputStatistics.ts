import {invoke} from '@tauri-apps/api/core';
import {getKeyboardLayout,ZHUYIN_STANDARD_KEYS,type KeyboardLayoutId} from './keyboardLayout';
import {syncStyledSelect} from '../website/src/styledSelect';
type Bucket={keys:number;clicks:number[];wheel:number;pixels:number;activeMs:number;peakKps:number;peakKpm:number;keyCounts:Record<string,number>};
type Snapshot={enabled:boolean;lifetime:Bucket;hours:Record<string,Bucket>;kps:number;kpm:number;error:string|null};
const empty=():Bucket=>({keys:0,clicks:[0,0,0],wheel:0,pixels:0,activeMs:0,peakKps:0,peakKpm:0,keyCounts:{}});
const sum=(items:Bucket[]):Bucket=>{const b=empty();for(const p of items){b.keys+=p.keys;b.wheel+=p.wheel;b.pixels+=p.pixels;b.activeMs+=p.activeMs;b.peakKps=Math.max(b.peakKps,p.peakKps);b.peakKpm=Math.max(b.peakKpm,p.peakKpm);p.clicks.forEach((n,i)=>b.clicks[i]+=n);for(const [k,n] of Object.entries(p.keyCounts))b.keyCounts[k]=(b.keyCounts[k]||0)+n;}return b;};
const day=(d:Date)=>new Date(d.getFullYear(),d.getMonth(),d.getDate());
const fmt=(n:number)=>Math.round(n).toLocaleString('zh-TW');
const clickTotal=(b:Bucket)=>b.clicks.reduce((a,b)=>a+b,0);
export function mountInputStatistics(){
 const panel=document.getElementById('settings-stats');if(!panel)return;
 const enabled=document.getElementById('stats-enabled') as HTMLInputElement,period=document.getElementById('stats-period') as HTMLSelectElement,cards=document.getElementById('stats-cards')!,trend=document.getElementById('stats-trend')!,heat=document.getElementById('stats-heatmap')!,status=document.getElementById('stats-status')!;
 const labels=document.getElementById('stats-key-labels') as HTMLSelectElement|null;
 if(labels){try{const saved=localStorage.getItem('tappet-stats-key-labels');if(saved==='english'||saved==='zhuyin'||saved==='both')labels.value=saved;}catch{}syncStyledSelect(labels);}
 let snapshot:Snapshot|null=null,busy=false,loading=false;
 const render=()=>{if(!snapshot)return;const s=snapshot,now=new Date(),today=day(now),start=day(now);if(period.value==='week')start.setDate(start.getDate()-(start.getDay()+6)%7);if(period.value==='month')start.setDate(1);
 const entries=Object.entries(s.hours).map(([h,b])=>({d:new Date(Number(h)*3600000),b}));
 const b=period.value==='all'?s.lifetime:sum(entries.filter(x=>day(x.d)>=start&&day(x.d)<=today).map(x=>x.b));
 enabled.checked=s.enabled;status.textContent=s.error||(!s.enabled?'統計已停用，保留既有資料。':'每 15 秒儲存；小時彙總保留近 366 天，累計不限期。');
 const metrics=[['按鍵次數',fmt(b.keys)],['滑鼠點擊',fmt(clickTotal(b))],['左 / 右 / 中鍵',b.clicks.map(fmt).join(' / ')],['滾輪刻度',fmt(b.wheel)],['活躍時間',Math.floor(b.activeMs/3600000)+' 小時 '+Math.floor(b.activeMs/60000)%60+' 分'],['滑鼠移動',fmt(b.pixels)+' px'],['即時 KPS / KPM',s.kps+' / '+s.kpm],['最高 KPS / KPM',b.peakKps+' / '+b.peakKpm]];
 cards.replaceChildren(...metrics.map(([k,v])=>{const el=document.createElement('div');el.className='stats-card';const l=document.createElement('small'),n=document.createElement('strong');l.textContent=k;n.textContent=v;el.append(l,n);return el;}));
 const days=Array.from({length:7},(_,i)=>{const d=day(now);d.setDate(d.getDate()-6+i);const n=sum(entries.filter(x=>day(x.d).getTime()===d.getTime()).map(x=>x.b));return {d,n:n.keys+clickTotal(n)};});const max=Math.max(1,...days.map(x=>x.n));
 trend.replaceChildren(...days.map(({d,n})=>{const el=document.createElement('div');el.className='stats-bar-row';const label=document.createElement('span'),bar=document.createElement('span'),fill=document.createElement('i'),val=document.createElement('span');label.textContent=(d.getMonth()+1)+'/'+d.getDate();bar.className='stats-bar';fill.style.width=(n/max*100)+'%';bar.append(fill);val.textContent=fmt(n);el.append(label,bar,val);return el;}));
 const layoutId=(document.querySelector<HTMLButtonElement>('[data-kblayout].active')?.dataset.kblayout||'laptop') as KeyboardLayoutId,layout=getKeyboardLayout(layoutId);
 const keys=layout.keys.map(k=>({k,n:[...new Set(k.vkCodes)].reduce((a,v)=>a+(b.keyCounts[v]||0),0)}));const peak=Math.max(1,...keys.map(x=>x.n));
 const layoutChanged=heat.dataset.layout!==layout.id||heat.children.length!==keys.length;heat.dataset.layout=layout.id;heat.style.aspectRatio=String(layout.totalUnits/layout.totalRows);
 // 直接使用原鍵盤幾何：功能列留白、獨立方向鍵、三欄 / 四欄數字區、跨列 + / Enter。
 const cells=keys.map(({k,n},i)=>{const cell=layoutChanged?document.createElement('button'):heat.children[i] as HTMLButtonElement;cell.type='button';cell.className='stats-key';cell.dataset.keyId=k.id;
 const left=k.uStart/layout.totalUnits*100,top=(k.rowY??k.row)/layout.totalRows*100,width=k.uWidth/layout.totalUnits*100,height=(k.rowSpan??1)/layout.totalRows*100;
 cell.style.left='calc('+left+'% + 1px)';cell.style.top='calc('+top+'% + 1px)';cell.style.width='calc('+width+'% - 2px)';cell.style.height='calc('+height+'% - 2px)';
 cell.style.backgroundColor='rgba(144,120,188,'+(.08+.76*n/peak)+')';
 const zh=k.vkCodes.map(v=>ZHUYIN_STANDARD_KEYS[v]).find(Boolean),mode=labels?.value||'english',dual=mode==='both'&&Boolean(zh);
 cell.dataset.dualLabel=String(dual);
 if(dual){const latin=document.createElement('span'),symbol=document.createElement('span');latin.className='stats-key-latin';symbol.className='stats-key-zhuyin';latin.textContent=k.label;symbol.textContent=zh!;cell.replaceChildren(latin,symbol);}else cell.textContent=mode==='zhuyin'&&zh?zh:k.label;
 const hint=(zh?k.label+' / '+zh:k.label)+'：'+fmt(n)+' 次（'+(b.keys?100*n/b.keys:0).toFixed(1)+'%）';cell.dataset.tooltip=hint;cell.setAttribute('aria-label',hint);return cell;});if(layoutChanged)heat.replaceChildren(...cells);};
 const refresh=async()=>{if(panel.hidden||document.hidden||loading||busy)return;loading=true;try{snapshot=await invoke<Snapshot>('get_input_statistics');render();}catch(e){status.textContent=String(e);}finally{loading=false;}};
 const change=async(command:string,args?:Record<string,unknown>)=>{if(busy)return;busy=true;enabled.disabled=true;try{await invoke(command,args);}catch(e){status.textContent=String(e);}finally{busy=false;enabled.disabled=false;await refresh();}};
 enabled.addEventListener('change',()=>void change('set_input_statistics',{enabled:enabled.checked}));period.addEventListener('change',render);labels?.addEventListener('change',()=>{try{localStorage.setItem('tappet-stats-key-labels',labels.value);}catch{}render();});
 document.getElementById('stats-clear')?.addEventListener('click',()=>{if(confirm('確定永久清除所有輸入統計？'))void change('clear_input_statistics');});
 document.getElementById('stats-export')?.addEventListener('click',()=>{if(!snapshot)return;const blob=new Blob([JSON.stringify(snapshot,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='TapPet-input-statistics.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
 let timer:number|undefined;const schedule=()=>{if(timer!==undefined)window.clearInterval(timer);timer=undefined;if(!panel.hidden&&!document.hidden){void refresh();timer=window.setInterval(()=>void refresh(),2000);}};
 new MutationObserver(schedule).observe(panel,{attributes:true,attributeFilter:['hidden']});
 const layoutButtons=document.querySelectorAll('[data-kblayout]');const layoutObserver=new MutationObserver(()=>{if(!panel.hidden)render();});for(const button of layoutButtons)layoutObserver.observe(button,{attributes:true,attributeFilter:['class']});document.addEventListener('visibilitychange',schedule);schedule();
}

/** 手機頂條：保留品牌列收合；以單一底線連續標示目前的導覽章節。 */
export function initMobileNav():void{
  const nav=document.querySelector<HTMLElement>('.global-nav');
  const links=nav?.querySelector<HTMLElement>('.nav-links');
  if(!nav||!links)return;
  const mobile=window.matchMedia('(max-width:760px)');
  const items=Array.from(links.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')).flatMap(link=>{
    const section=document.getElementById(link.hash.slice(1));return section?[{link,section}]:[];
  });
  const sections=Array.from(document.querySelectorAll<HTMLElement>('main#top > section, .site-footer'));
  const indicator=document.createElement('span');indicator.className='nav-indicator';indicator.setAttribute('aria-hidden','true');links.append(indicator);
  const scrollY=()=>Math.max(0,Math.min(window.scrollY,document.documentElement.scrollHeight-window.innerHeight));
  let lastY=scrollY(),direction=0,travel=0,frame=0;
  let previous:HTMLAnchorElement|null=null;
  let pending:typeof items[number]|null=null,pendingTimer=0;
  const setCompact=(compact:boolean)=>{
    if(nav.classList.contains('is-compact')===compact)return;
    nav.classList.toggle('is-compact',compact);
    nav.dispatchEvent(new Event('tappet-nav-change'));
  };
  const show=(active:HTMLAnchorElement|null)=>{
    for(const {link} of items){
      if(link===active){if(link.getAttribute('aria-current')!=='location')link.setAttribute('aria-current','location');}
      else if(link.hasAttribute('aria-current'))link.removeAttribute('aria-current');
    }
    if(active){
      const bounds=links.getBoundingClientRect(),rect=active.getBoundingClientRect();
      // 比照族譜工具的共用指示器，定位與寬度沿同一條底線移動；初次顯示不從上一位置飛入。
      if(active!==previous)indicator.classList.toggle('is-sliding',previous!==null);
      const x=rect.left-bounds.left+links.scrollLeft+rect.width*.14,w=rect.width*.72;
      const set=(key:string,value:number)=>{const px=value+'px';if(indicator.style.getPropertyValue(key)!==px)indicator.style.setProperty(key,px);};
      set('--nav-indicator-x',x);set('--nav-indicator-width',w);
      indicator.classList.add('is-visible');
    }else{
      // 非目錄區段僅收回原地的線條，不將底線移到另一個項目。
      indicator.classList.remove('is-visible');
    }
    previous=active;
  };
  const clearPending=()=>{pending=null;if(pendingTimer)window.clearTimeout(pendingTimer);pendingTimer=0;};
  const sync=()=>{
    frame=0;
    const y=scrollY(),delta=y-lastY;lastY=y;
    if(!mobile.matches){setCompact(false);direction=travel=0;clearPending();show(null);indicator.classList.remove('is-sliding');return;}
    if(y<=8){setCompact(false);direction=travel=0;}
    else if(delta!==0){
      const nextDirection=Math.sign(delta);
      if(nextDirection!==direction){direction=nextDirection;travel=0;}
      travel+=Math.abs(delta);
      const focus=document.activeElement;
      const brandFocused=focus instanceof HTMLElement&&focus.matches(':focus-visible')&&!!focus.closest('.global-nav .brand-current,.global-nav .nav-actions');
      if(direction<0&&travel>=12)setCompact(false);
      else if(direction>0&&travel>=16&&y>nav.offsetHeight+12&&!brandFocused)setCompact(true);
    }
    const limit=nav.offsetHeight+20,maxY=Math.max(0,document.documentElement.scrollHeight-window.innerHeight);
    // 點擊目錄時直接滑向目的項目；原生平滑捲動途中不追逐掠過的其他章節。
    if(pending){
      const target=pending.section,margin=parseFloat(getComputedStyle(target).scrollMarginTop)||0;
      const goal=Math.max(0,Math.min(maxY,y+target.getBoundingClientRect().top-margin));
      if(Math.abs(goal-y)>3){show(pending.link);return;}
      clearPending();
    }
    let current:HTMLElement|null=null;
    // 未列入目錄的實驗場、MCP、頁尾也參與位置判定；避免前一條底線停留在錯誤章節。
    for(const section of sections){if(section.getBoundingClientRect().top<=limit)current=section;}
    const faq=items.find(item=>item.link.hash==='#faq');
    // 短頁尾可能無法把 FAQ 捲至頂部；只在 FAQ 尚未越過判定線且仍可見時補選。
    if(faq&&maxY>0&&y>=maxY-4){const rect=faq.section.getBoundingClientRect();if(rect.top>limit&&rect.top<window.innerHeight)current=faq.section;}
    show(items.find(item=>item.section===current)?.link??null);
  };
  const schedule=()=>{if(!frame)frame=window.requestAnimationFrame(sync);};
  const cancelPending=()=>{if(pending){clearPending();schedule();}};
  const reset=()=>{clearPending();lastY=scrollY();direction=travel=0;setCompact(false);schedule();};
  links.addEventListener('click',event=>{
    if(!mobile.matches||event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
    const item=items.find(({link})=>event.target instanceof Node&&link.contains(event.target));
    if(!item)return;
    clearPending();pending=item;show(item.link);
    pendingTimer=window.setTimeout(()=>{clearPending();schedule();},1600);schedule();
  });
  // 手動接管捲動時恢復即時章節追蹤，不被上一次點擊鎖住。
  window.addEventListener('wheel',cancelPending,{passive:true});
  window.addEventListener('touchstart',cancelPending,{passive:true});
  window.addEventListener('keydown',event=>{if(['ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' '].includes(event.key))cancelPending();});
  window.addEventListener('scroll',schedule,{passive:true});
  window.addEventListener('resize',()=>{lastY=scrollY();direction=travel=0;schedule();},{passive:true});
  window.addEventListener('hashchange',()=>{if(pending&&location.hash!==pending.link.hash)clearPending();schedule();});
  window.addEventListener('pageshow',reset);
  mobile.addEventListener('change',reset);
  nav.addEventListener('focusin',event=>{
    if(mobile.matches&&event.target instanceof HTMLElement&&event.target.closest('.brand-current,.nav-actions')){
      setCompact(false);direction=travel=0;schedule();
    }
  });
  if(typeof ResizeObserver!=='undefined'){const resize=new ResizeObserver(schedule);resize.observe(document.body);resize.observe(links);}
  document.fonts?.ready.then(schedule).catch(()=>{});
  sync();
}

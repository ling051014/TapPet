/** 手機版頂條：固定五個導覽入口，只收合品牌列，不改動文件流或畫布尺寸。 */
export function initMobileNav():void{
  const nav=document.querySelector<HTMLElement>('.global-nav');
  if(!nav)return;
  const mobile=window.matchMedia('(max-width:760px)');
  const items=Array.from(nav.querySelectorAll<HTMLAnchorElement>('.nav-links a[href^="#"]')).flatMap(link=>{
    const section=document.getElementById(link.hash.slice(1));return section?[{link,section}]:[];
  });
  const scrollY=()=>Math.max(0,Math.min(window.scrollY,document.documentElement.scrollHeight-window.innerHeight));
  let lastY=scrollY(),direction=0,travel=0,frame=0;
  const setCompact=(compact:boolean)=>{
    if(nav.classList.contains('is-compact')===compact)return;
    nav.classList.toggle('is-compact',compact);
    // 減少動態效果時沒有 transitionend；先同步一次可視範圍。
    nav.dispatchEvent(new Event('tappet-nav-change'));
  };
  const sync=()=>{
    frame=0;
    const y=scrollY(),delta=y-lastY;lastY=y;
    if(!mobile.matches){
      setCompact(false);direction=travel=0;
      for(const {link} of items)link.removeAttribute('aria-current');
      return;
    }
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
    // 依實際章節位置而非導覽排列順序判定；錨點使用展開高度，收合時仍能正確標示。
    const limit=nav.offsetHeight+20;
    let active:HTMLAnchorElement|null=null,nearest=-Infinity;
    for(const {link,section} of items){
      const top=section.getBoundingClientRect().top;
      if(top<=limit&&top>nearest){active=link;nearest=top;}
    }
    // 頁尾空間不足以讓 FAQ 貼齊頂條時，仍須標示最後一個導覽章節。
    const maxY=Math.max(0,document.documentElement.scrollHeight-window.innerHeight);
    if(maxY>0&&y>=maxY-4){
      let lastTop=-Infinity;
      for(const {link,section} of items){const top=section.getBoundingClientRect().top;if(top>lastTop){lastTop=top;active=link;}}
    }
    for(const {link} of items){
      if(link===active){if(link.getAttribute('aria-current')!=='location')link.setAttribute('aria-current','location');}
      else if(link.hasAttribute('aria-current'))link.removeAttribute('aria-current');
    }
  };
  const schedule=()=>{if(!frame)frame=window.requestAnimationFrame(sync);};
  const reset=()=>{lastY=scrollY();direction=travel=0;setCompact(false);schedule();};
  window.addEventListener('scroll',schedule,{passive:true});
  window.addEventListener('resize',()=>{lastY=scrollY();direction=travel=0;schedule();},{passive:true});
  window.addEventListener('hashchange',schedule);
  window.addEventListener('pageshow',reset);
  mobile.addEventListener('change',reset);
  // 鍵盤 Tab 進入收合中的品牌或主題按鈕時，先恢復該列，避免焦點留在畫面外。
  nav.addEventListener('focusin',event=>{
    if(mobile.matches&&event.target instanceof HTMLElement&&event.target.closest('.brand-current,.nav-actions')){
      setCompact(false);direction=travel=0;schedule();
    }
  });
  if(typeof ResizeObserver!=='undefined')new ResizeObserver(schedule).observe(document.body);
  sync();
}

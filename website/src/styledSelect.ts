/** 共用自繪單選選單。原 select 保留唯一資料來源與 change 事件；展開內容不交給 OS。 */
type Item={index:number;node:HTMLDivElement};
type Controller={sync:()=>void;close:(focus?:boolean)=>void;reposition:()=>void;trigger:HTMLButtonElement;popup:HTMLDivElement};
const controllers=new WeakMap<HTMLSelectElement,Controller>();
let opened:Controller|null=null;
let listening=false,positionFrame=0;
const PAD=8,GAP=5;
function installDismiss(){
  if(listening)return;listening=true;
  document.addEventListener('pointerdown',event=>{
    if(opened&&event.target instanceof Node&&!opened.trigger.contains(event.target)&&!opened.popup.contains(event.target))opened.close();
  },true);
  document.addEventListener('focusin',event=>{
    if(opened&&event.target instanceof Node&&!opened.trigger.contains(event.target)&&!opened.popup.contains(event.target))opened.close();
  });
  // 聚焦或行動瀏覽器網址列收合也可能觸發捲動；錨點仍可見就重新定位。
  // 只有選單開啟時才排程一次，沒有持續的動畫迴圈。
  const schedulePosition=()=>{
    if(!opened||positionFrame)return;
    positionFrame=requestAnimationFrame(()=>{positionFrame=0;opened?.reposition();});
  };
  document.addEventListener('scroll',schedulePosition,{capture:true,passive:true});
  window.addEventListener('scroll',schedulePosition,{passive:true});
  window.addEventListener('resize',schedulePosition,{passive:true});
  window.visualViewport?.addEventListener('resize',schedulePosition,{passive:true});
  window.visualViewport?.addEventListener('scroll',schedulePosition,{passive:true});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)opened?.close();});
}
function mount(select:HTMLSelectElement){
  if(controllers.has(select)||select.multiple||!select.id)return;
  const label=select.labels?.[0];
  const accessibleName=select.getAttribute('aria-label')||label?.textContent?.trim()||select.title||'選擇';
  const wrapper=document.createElement('div');wrapper.className='styled-select';
  const trigger=document.createElement('button');trigger.type='button';trigger.id=select.id+'-trigger';
  trigger.className='control-select styled-select-trigger';trigger.dataset.selectFor=select.id;
  trigger.setAttribute('role','combobox');trigger.setAttribute('aria-haspopup','listbox');
  trigger.setAttribute('aria-expanded','false');trigger.setAttribute('aria-controls',select.id+'-listbox');
  if(label){label.htmlFor=trigger.id;if(!label.id)label.id=select.id+'-label';trigger.setAttribute('aria-labelledby',label.id+' '+select.id+'-value');}
  else trigger.setAttribute('aria-label',accessibleName);
  if(select.title||select.dataset.tooltip)trigger.title=select.title||select.dataset.tooltip||'';
  const value=document.createElement('span');value.className='styled-select-value';value.id=select.id+'-value';
  const arrow=document.createElementNS('http://www.w3.org/2000/svg','svg');arrow.classList.add('styled-select-chevron');arrow.setAttribute('viewBox','0 0 16 16');arrow.setAttribute('aria-hidden','true');
  const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d','m4 6 4 4 4-4');path.setAttribute('fill','none');path.setAttribute('stroke','currentColor');path.setAttribute('stroke-width','1.5');path.setAttribute('stroke-linecap','round');path.setAttribute('stroke-linejoin','round');arrow.append(path);
  trigger.append(value,arrow);select.before(wrapper);wrapper.append(trigger);
  const popup=document.createElement('div');popup.className='styled-select-menu';popup.id=select.id+'-listbox';
  const desktop=!!select.closest('.settings-window');
  popup.setAttribute('role','listbox');popup.setAttribute('aria-label',accessibleName);popup.hidden=true;
  document.body.append(popup);
  // 漸進增強：初始化成功才隱藏原生控制項；未啟用 JS 時仍保有 HTML 選單。
  select.hidden=true;select.tabIndex=-1;select.setAttribute('aria-hidden','true');
  let items:Item[]=[],active=-1,search='',lastSearch=-Infinity;
  const sync=()=>{
    value.textContent=select.selectedOptions[0]?.textContent||'請選擇';
    trigger.disabled=select.disabled;
    for(const item of items)item.node.setAttribute('aria-selected',String(item.index===select.selectedIndex));
  };
  const enabled=()=>Array.from(select.options).map((option,index)=>({option,index})).filter(({option})=>!option.disabled&&!option.hidden&&!(option.parentElement instanceof HTMLOptGroupElement&&option.parentElement.disabled)).map(({index})=>index);
  function setActive(index:number,scroll=true){
    active=index;
    for(const item of items)item.node.classList.toggle('is-active',item.index===active);
    const node=items.find(item=>item.index===active)?.node;
    if(node){trigger.setAttribute('aria-activedescendant',node.id);if(scroll){
      // 只調整 popup 自身的 scrollTop，禁止 scrollIntoView 捲動整份頁面。
      const top=node.offsetTop,bottom=top+node.offsetHeight;
      if(top<popup.scrollTop)popup.scrollTop=top;
      else if(bottom>popup.scrollTop+popup.clientHeight)popup.scrollTop=bottom-popup.clientHeight;
    }}else trigger.removeAttribute('aria-activedescendant');
  }
  function close(focus=false){
    if(opened===controller)opened=null;
    popup.hidden=true;popup.replaceChildren();items=[];active=-1;search='';
    trigger.setAttribute('aria-expanded','false');trigger.removeAttribute('aria-activedescendant');
    if(focus&&trigger.isConnected&&!trigger.disabled)trigger.focus({preventScroll:true});
  }
  function position(){
    const r=trigger.getBoundingClientRect(),vv=window.visualViewport;
    const left=vv?.offsetLeft??0,top=vv?.offsetTop??0;
    const right=left+(vv?.width??document.documentElement.clientWidth),bottom=top+(vv?.height??window.innerHeight);
    const nav=document.querySelector<HTMLElement>('.global-nav')?.getBoundingClientRect();
    const safeTop=nav&&nav.bottom>top&&nav.top<=top+1?Math.max(top+PAD,nav.bottom+PAD):top+PAD;
    const pane=trigger.closest<HTMLElement>('.trial-settings-body,.settings-content')?.getBoundingClientRect();
    if(!trigger.isConnected||!trigger.getClientRects().length||r.bottom<=top||r.top>=bottom||r.right<=left||r.left>=right||pane&&(r.bottom<=pane.top||r.top>=pane.bottom)){close();return;}
    const maxWidth=Math.max(1,right-left-PAD*2);
    const width=Math.min(maxWidth,r.width);
    const x=Math.min(Math.max(r.left,left+PAD),right-PAD-width);
    const below=Math.max(0,bottom-PAD-r.bottom-GAP),above=Math.max(0,r.top-safeTop-GAP);
    const down=below>=Math.min(220,items.length*34+10)||below>=above;
    const available=down?below:above;
    popup.style.left=x+'px';popup.style.width=width+'px';
    if(available<100){
      // 極短可視區改以有界清單覆蓋，不壓成無法操作的一小條。
      popup.style.maxHeight=Math.max(1,Math.min(320,bottom-PAD-safeTop))+'px';
      popup.style.top=safeTop+'px';popup.style.bottom='auto';return;
    }
    popup.style.maxHeight=Math.max(1,Math.min(320,available))+'px';
    popup.style.top=down?(r.bottom+GAP)+'px':'auto';
    popup.style.bottom=down?'auto':Math.max(0,window.innerHeight-r.top+GAP)+'px';
    if(!down&&popup.getBoundingClientRect().top<safeTop){
      popup.style.bottom='auto';popup.style.top=Math.max(safeTop,r.top-GAP-popup.offsetHeight)+'px';
    }
  }
  function choose(index:number){
    if(!enabled().includes(index))return;
    const changed=select.selectedIndex!==index;
    select.selectedIndex=index;sync();close(true);
    if(changed){select.dispatchEvent(new Event('input',{bubbles:true}));select.dispatchEvent(new Event('change',{bubbles:true}));}
    sync();
  }
  function open(){
    if(select.disabled||!enabled().length)return;
    if(opened===controller)return;
    opened?.close();sync();items=[];
    for(const [index,option] of Array.from(select.options).entries()){
      if(option.hidden)continue;
      const node=document.createElement('div');node.className='styled-select-option';node.id=select.id+'-option-'+index;
      node.dataset.optionValue=option.value;node.setAttribute('role','option');node.setAttribute('aria-selected',String(index===select.selectedIndex));
      if(!enabled().includes(index))node.setAttribute('aria-disabled','true');
      const text=document.createElement('span');text.className='styled-option-text';text.textContent=option.textContent;
      const check=document.createElement('span');check.className='styled-option-check';check.setAttribute('aria-hidden','true');check.textContent='✓';
      node.append(text,check);items.push({index,node});popup.append(node);
    }
    opened=controller;popup.hidden=false;trigger.setAttribute('aria-expanded','true');popup.scrollTop=0;
    position();if(opened===controller)setActive(enabled().includes(select.selectedIndex)?select.selectedIndex:enabled()[0]);
  }
  const controller:Controller={sync,close,reposition:position,trigger,popup};controllers.set(select,controller);
  trigger.addEventListener('click',()=>{if(opened===controller)close(true);else open();});
  // Mouse clicking should not blur the combobox; touch scroll stays native.
  popup.addEventListener('mousedown',event=>event.preventDefault());
  popup.addEventListener('click',event=>{const node=(event.target as HTMLElement).closest<HTMLElement>('[role=option]');if(node){const item=items.find(item=>item.node===node);if(item)choose(item.index);}});
  popup.addEventListener('pointermove',event=>{if(event.pointerType!=='mouse')return;const node=(event.target as HTMLElement).closest<HTMLElement>('[role=option]');const item=items.find(item=>item.node===node);if(item&&item.index!==active&&enabled().includes(item.index))setActive(item.index,false);});
  if(desktop)popup.addEventListener('pointerleave',()=>{if(opened===controller)setActive(enabled().includes(select.selectedIndex)?select.selectedIndex:enabled()[0],false);});
  trigger.addEventListener('keydown',event=>{
    if(event.key==='Tab'){close();return;}
    if(event.key==='Escape'){if(opened===controller){event.preventDefault();event.stopPropagation();close(true);}return;}
    const keys=['ArrowDown','ArrowUp','Home','End','PageDown','PageUp','Enter',' '];
    if(keys.includes(event.key)){
      event.preventDefault();event.stopPropagation();
      if(opened!==controller){open();if(event.key==='Home')setActive(enabled()[0]);if(event.key==='End')setActive(enabled().at(-1)!);return;}
      const list=enabled(),at=Math.max(0,list.indexOf(active));
      switch(event.key){
        case 'ArrowDown':setActive(list[Math.min(list.length-1,at+1)]);break;
        case 'ArrowUp':setActive(list[Math.max(0,at-1)]);break;
        case 'Home':setActive(list[0]);break;case 'End':setActive(list.at(-1)!);break;
        case 'PageDown':setActive(list[Math.min(list.length-1,at+8)]);break;
        case 'PageUp':setActive(list[Math.max(0,at-8)]);break;
        default:choose(active);
      }
    }else if(event.key.length===1&&!event.ctrlKey&&!event.metaKey&&!event.altKey&&!event.isComposing){
      event.preventDefault();event.stopPropagation();if(opened!==controller)open();
      const now=performance.now();search=(now-lastSearch<650?search:'')+event.key.toLocaleLowerCase();lastSearch=now;
      const list=enabled(),start=Math.max(0,list.indexOf(active));
      const order=[...list.slice(start+1),...list.slice(0,start+1)];
      const hit=order.find(i=>(select.options[i].textContent||'').trim().toLocaleLowerCase().startsWith(search));
      if(hit!==undefined)setActive(hit);
    }
  });
  select.addEventListener('change',sync);select.addEventListener('input',sync);sync();
}
export function initStyledSelects(root:ParentNode=document){
  installDismiss();for(const select of root.querySelectorAll<HTMLSelectElement>('select.control-select'))mount(select);
}
export function syncStyledSelect(select:HTMLSelectElement){controllers.get(select)?.sync();}

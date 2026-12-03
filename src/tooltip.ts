/** 桌面 WebView 與官網共用提示；只改提示框，不改原本 :hover 樣式。 */
export function installTooltips(){
 if(document.getElementById('tappet-tooltip'))return;
 const node=document.createElement('div');node.id='tappet-tooltip';node.className='tappet-tooltip';node.setAttribute('role','tooltip');node.hidden=true;document.body.append(node);
 let anchor:HTMLElement|null=null,timer:number|undefined,focus=false,priorDescribedBy:string|null=null;
 const hide=()=>{if(timer!==undefined)window.clearTimeout(timer);timer=undefined;if(anchor){if(priorDescribedBy===null)anchor.removeAttribute('aria-describedby');else anchor.setAttribute('aria-describedby',priorDescribedBy);}node.hidden=true;anchor=null;priorDescribedBy=null;};
 const normalize=(el:HTMLElement)=>{
  if(el.hasAttribute('title')){const value=el.getAttribute('title')||'';el.removeAttribute('title');if(value)el.dataset.tooltip=value;else delete el.dataset.tooltip;}
  // 只有桌面設定的可見文字重複時才移除提示；圖示按鈕及無可見文字的色票仍保留。
  if(document.body.classList.contains('settings-window')&&el.dataset.tooltip&&el.matches('button,label,.settings-field')){
   const compact=(s:string)=>s.replace(/\s+/g,'').trim();
   const visible=compact(el.innerText||'');
   if(visible&&visible===compact(el.dataset.tooltip))delete el.dataset.tooltip;
  }
 };
 const scan=(root:Node)=>{if(!(root instanceof HTMLElement)||root===node)return;normalize(root);root.querySelectorAll<HTMLElement>('[title]').forEach(normalize);};
 scan(document.body);
 new MutationObserver(records=>{for(const record of records){if(record.type==='attributes'&&record.target instanceof HTMLElement)normalize(record.target);else for(const child of record.addedNodes)scan(child);}if(anchor&&!anchor.isConnected)hide();else if(anchor&&!node.hidden){const content=anchor.dataset.tooltip||'';if(!content)hide();else if(node.textContent!==content){node.textContent=content;place();}}}).observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:['title','data-tooltip']});
 const place=()=>{if(!anchor||!anchor.isConnected||!anchor.getClientRects().length){hide();return;}
 const a=anchor.getBoundingClientRect(),v=node.getBoundingClientRect(),pad=8,gap=7;
 const left=Math.max(pad,Math.min(a.left+(a.width-v.width)/2,window.innerWidth-v.width-pad));
 const above=a.top-v.height-gap>=pad;
 node.style.left=left+'px';node.style.top=Math.max(pad,Math.min(above?a.top-v.height-gap:a.bottom+gap,window.innerHeight-v.height-pad))+'px';
 };
 const enter=(el:HTMLElement,keyboard:boolean)=>{if(el===anchor){focus=keyboard;return;}hide();normalize(el);if(!el.dataset.tooltip)return;anchor=el;focus=keyboard;priorDescribedBy=el.getAttribute('aria-describedby');timer=window.setTimeout(()=>{timer=undefined;if(anchor!==el||!el.isConnected||!el.getClientRects().length){hide();return;}node.textContent=el.dataset.tooltip||'';if(!node.textContent){hide();return;}node.hidden=false;el.setAttribute('aria-describedby',[priorDescribedBy,node.id].filter(Boolean).join(' '));place();},keyboard?150:400);};
 const find=(target:EventTarget|null)=>target instanceof Element?target.closest<HTMLElement>('[data-tooltip],[title]'):null;
 document.addEventListener('pointerover',e=>{if(e.pointerType==='touch')return;const el=find(e.target);if(el)enter(el,false);else if(!focus)hide();});
 document.addEventListener('pointerout',e=>{if(anchor&&!focus&&!(e.relatedTarget instanceof Node&&anchor.contains(e.relatedTarget)))hide();});
 document.addEventListener('focusin',e=>{const el=find(e.target);if(el){
   if(!document.body.classList.contains('settings-window')||(e.target instanceof HTMLElement&&e.target.matches(':focus-visible')))enter(el,true);
   else hide();
  }else hide();});
 document.addEventListener('focusout',hide);
 document.addEventListener('pointerdown',hide,true);
 document.addEventListener('keydown',e=>{if(e.key==='Escape')hide();});
 document.addEventListener('scroll',hide,true);window.addEventListener('resize',hide);window.addEventListener('blur',hide);document.addEventListener('visibilitychange',()=>{if(document.hidden)hide();});
}

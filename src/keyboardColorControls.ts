import {
  DEFAULT_KEYBOARD_COLORS, KEYBOARD_COLOR_FIELDS, KEYBOARD_PRESETS,
  isKeyboardBreathing, keyboardColorsEqual, normalizeKeyboardColors, type KeyboardColors,
} from './keyboardColors';
import { TapPetEngine } from './catEngine';

const thumbnails=new Map<string,string>();
let snapshot:TapPetEngine|undefined,snapshotTimer:number|null=null;
function getSnapshot():TapPetEngine{
  snapshot??=new TapPetEngine(document.createElement('canvas'),{embedded:true,snapshot:true});
  if(snapshotTimer!==null)window.clearTimeout(snapshotTimer);
  snapshotTimer=window.setTimeout(()=>{snapshotTimer=null;snapshot?.setParked(true);snapshot=undefined;},3000);
  return snapshot;
}
function preview(colors:KeyboardColors):string{
  const key=JSON.stringify(colors),cached=thumbnails.get(key);
  if(cached)return cached;
  const src=getSnapshot().captureKeyboardPreview(colors);
  if(thumbnails.size>=32)thumbnails.delete(thumbnails.keys().next().value!);
  thumbnails.set(key,src);
  return src;
}

export function mountKeyboardColorControls(root:HTMLElement,onApply:(colors:KeyboardColors)=>void,options?:{website?:boolean}){
  let current=normalizeKeyboardColors();
  const grid=document.createElement('div');
  grid.className='keyboard-choice-grid';
  grid.setAttribute('role','group');
  grid.setAttribute('aria-label','鍵鼠配色');
  const cards=new Map<string,HTMLButtonElement>();
  const card=(id:string,label:string,colors:KeyboardColors)=>{
    const b=document.createElement('button');
    b.type='button';b.className='keyboard-choice';
    b.dataset.keyboardPreset=id;b.setAttribute('aria-pressed','false');
    if(isKeyboardBreathing(colors))b.classList.add('is-breathing');
    const img=document.createElement('img');
    img.className='keyboard-choice-preview';
    if(options?.website){img.dataset.previewPending='true';img.decoding='async';}else img.src=preview(colors);
    img.alt='';img.width=160;img.height=48;
    const name=document.createElement('span');name.textContent=label;
    b.append(img,name);grid.append(b);cards.set(id,b);
    return b;
  };

  const panel=document.createElement('section');
  panel.className='keyboard-custom-colors';
  panel.setAttribute('aria-label','自訂配色');panel.hidden=true;
  const header=document.createElement('div');header.className='keyboard-custom-header';
  const heading=document.createElement('strong');heading.textContent='自訂配色';
  const close=document.createElement('button');close.type='button';close.className='keyboard-custom-close';
  close.textContent='收合';close.setAttribute('aria-label','收合自訂配色');
  header.append(heading,close);
  const fields=document.createElement('div');fields.className='keyboard-color-fields';
  const inputs=new Map<keyof KeyboardColors,HTMLInputElement>();
  const read=()=>{
    const value={...current};
    for(const [key,input] of inputs)value[key]=input.value;
    return normalizeKeyboardColors(value);
  };
  const image=document.createElement('img');
  image.alt='自訂鍵鼠配色預覽';image.className='keyboard-custom-preview';
  image.width=320;image.height=96;
  let previewFrame:number|null=null;
  const refreshPreview=()=>{
    if(panel.hidden||previewFrame!==null)return;
    previewFrame=requestAnimationFrame(()=>{previewFrame=null;if(panel.hidden||document.hidden||!root.isConnected)return;const colors=read();image.src=preview(colors);image.classList.toggle('is-breathing',isKeyboardBreathing(colors));});
  };
  for(const [key,label] of KEYBOARD_COLOR_FIELDS){
    const row=document.createElement('label');row.className='keyboard-color-field';
    const name=document.createElement('span');name.textContent=label;
    const input=document.createElement('input');input.type='color';
    input.value=current[key];input.dataset.keyboardColor=key;
    input.setAttribute('aria-label',label);
    input.addEventListener('input',refreshPreview);
    input.addEventListener('change',refreshPreview);
    row.append(name,input);fields.append(row);inputs.set(key,input);
  }
  const actions=document.createElement('div');actions.className='keyboard-color-actions';
  const reset=document.createElement('button');reset.type='button';reset.className='kb-pill';reset.textContent='恢復預設';
  const apply=document.createElement('button');apply.type='button';apply.className='kb-pill';
  apply.textContent='套用';apply.dataset.keyboardApply='true';
  actions.append(reset,apply);
  // 鍵鼠大預覽只在自訂配色展開時呈現。
  panel.append(header,fields,image,actions);
  for(const preset of KEYBOARD_PRESETS.filter(p=>p.id!=='breathe'))
    card(preset.id,preset.name,preset.colors).addEventListener('click',()=>{showCustom(false);commit({...preset.colors});});

  const custom=document.createElement('button');
  custom.type='button';custom.className='keyboard-choice keyboard-choice-custom';
  custom.dataset.keyboardPreset='custom';custom.setAttribute('aria-pressed','false');
  custom.setAttribute('aria-expanded','false');
  const swatches=document.createElement('div');swatches.className='keyboard-custom-swatch';
  const chips=KEYBOARD_COLOR_FIELDS.map(([key])=>{
    const chip=document.createElement('i');chip.style.backgroundColor=current[key];swatches.append(chip);
    return {key,chip};
  });
  const label=document.createElement('span');label.textContent='自訂';
  custom.append(swatches,label);grid.append(custom);cards.set('custom',custom);
  const rgb=KEYBOARD_PRESETS.find(p=>p.id==='breathe')!;
  const rgbCard=card(rgb.id,rgb.name,rgb.colors);
  rgbCard.addEventListener('click',()=>{showCustom(false);commit({...rgb.colors});});
  const rgbImage=rgbCard.querySelector('img')!;
  // 自訂固定是最後一項，彩虹呼吸燈是最後一款預設。
  grid.append(custom);
  root.replaceChildren(grid,panel);
  const frames=new Map<number,string>();
  let frame=0;
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  const frameCount=options?.website?28:56;
  let rgbVisible=false,rgbHovered=false,rgbFocused=false,timer:number|null=null;
  const animate=()=>{
    frame=(frame+1)%frameCount;
    let src=frames.get(frame);
    if(!src){src=getSnapshot().captureKeyboardPreview(rgb.colors,frame*8.4/frameCount);frames.set(frame,src);}
    rgbImage.src=src;
    if(!panel.hidden&&image.classList.contains('is-breathing'))image.src=src;
  };
  const syncRgb=()=>{
    const active=root.isConnected&&!document.hidden&&!reduced.matches&&rgbVisible&&rgbCard.getClientRects().length>0&&
      (rgbHovered||rgbFocused||isKeyboardBreathing(current));
    root.dataset.rgbPreview=active?'running':'paused';
    if(active&&timer===null){
      timer=window.setInterval(()=>{
        if(!root.isConnected||document.hidden||reduced.matches||!rgbCard.getClientRects().length){syncRgb();return;}
        if(options?.website){
          const rect=rgbCard.getBoundingClientRect();
          if(rect.bottom<=0||rect.top>=innerHeight||rect.right<=0||rect.left>=innerWidth){rgbVisible=false;syncRgb();return;}
        }
        animate();
      },options?.website?300:150);
    }else if(!active&&timer!==null){window.clearInterval(timer);timer=null;}
  };
  // 官網和桌面僅在可見且選取 / 懸停 / 聚焦呼吸燈時運算縮圖。
  new IntersectionObserver(entries=>{rgbVisible=entries[0]?.isIntersecting??false;syncRgb();}).observe(rgbCard);
  rgbCard.addEventListener('pointerenter',()=>{rgbHovered=true;syncRgb();});
  rgbCard.addEventListener('pointerleave',()=>{rgbHovered=false;syncRgb();});
  rgbCard.addEventListener('focus',()=>{rgbFocused=true;syncRgb();});
  rgbCard.addEventListener('blur',()=>{rgbFocused=false;syncRgb();});
  if(options?.website){
    // 每張預設縮圖只生成一次，先顯示控制項，再逐張讓出主執行緒。
    const queue:HTMLImageElement[]=[];let pumping=false;
    const observer=new IntersectionObserver(entries=>{
      for(const entry of entries){
        const img=entry.target as HTMLImageElement;
        if(entry.isIntersecting&&img.dataset.previewPending==='true'&&!queue.includes(img))queue.push(img);
      }
      if(!pumping&&queue.length){pumping=true;requestAnimationFrame(pump);}
    },{rootMargin:'50px 0px'});
    function pump(){
      if(document.hidden||!root.isConnected){pumping=false;return;}
      const img=queue.shift();
      if(!img){pumping=false;return;}
      const rect=img.getBoundingClientRect();
      if(rect.bottom> -50&&rect.top<innerHeight+50){
        const id=img.closest<HTMLElement>('[data-keyboard-preset]')?.dataset.keyboardPreset;
        const preset=KEYBOARD_PRESETS.find(p=>p.id===id);
        if(preset){img.src=preview(preset.colors);delete img.dataset.previewPending;observer.unobserve(img);}
      }
      requestAnimationFrame(pump);
    }
    for(const img of grid.querySelectorAll<HTMLImageElement>('img[data-preview-pending]'))observer.observe(img);
    document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!pumping&&queue.length){pumping=true;requestAnimationFrame(pump);}});
  }
  document.addEventListener('visibilitychange',syncRgb);reduced.addEventListener('change',syncRgb);

  function showCustom(open:boolean){
    panel.hidden=!open;
    custom.setAttribute('aria-expanded',String(open));
    custom.classList.toggle('is-editing',open);
    if(open)refreshPreview();else if(previewFrame!==null){cancelAnimationFrame(previewFrame);previewFrame=null;}
  }
  const sync=(value?:Partial<KeyboardColors>|null,force=false)=>{
    const next=normalizeKeyboardColors(value);
    if(!force&&keyboardColorsEqual(current,next))return;
    current=next;
    const selected=KEYBOARD_PRESETS.find(p=>keyboardColorsEqual(p.colors,next))?.id??'custom';
    for(const [id,b] of cards){
      b.classList.toggle('active',id===selected);
      b.setAttribute('aria-pressed',String(id===selected));
    }
    for(const [key,input] of inputs)input.value=next[key];
    for(const {key,chip} of chips)chip.style.backgroundColor=next[key];
    refreshPreview();syncRgb();
  };
  const commit=(value:KeyboardColors)=>{sync(value,true);onApply(value);};
  custom.addEventListener('click',()=>showCustom(panel.hidden));
  close.addEventListener('click',()=>{showCustom(false);custom.focus();});
  apply.addEventListener('click',()=>{commit(read());showCustom(false);});
  reset.addEventListener('click',()=>{commit({...DEFAULT_KEYBOARD_COLORS});showCustom(false);});
  sync(current,true);syncRgb();
  return {sync};
}

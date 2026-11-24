import {
  DEFAULT_KEYBOARD_COLORS, KEYBOARD_COLOR_FIELDS, KEYBOARD_PRESETS,
  isKeyboardBreathing, keyboardColorsEqual, normalizeKeyboardColors, type KeyboardColors,
} from './keyboardColors';
import { KuroCatEngine } from './catEngine';

const thumbnails=new Map<string,string>();
let snapshot:KuroCatEngine|undefined;
function preview(colors:KeyboardColors):string{
  const key=JSON.stringify(colors),cached=thumbnails.get(key);
  if(cached)return cached;
  snapshot??=new KuroCatEngine(document.createElement('canvas'),{embedded:true,snapshot:true});
  const src=snapshot.captureKeyboardPreview(colors);
  if(thumbnails.size>=32)thumbnails.delete(thumbnails.keys().next().value!);
  thumbnails.set(key,src);
  return src;
}

export function mountKeyboardColorControls(root:HTMLElement,onApply:(colors:KeyboardColors)=>void){
  let current=normalizeKeyboardColors();
  const grid=document.createElement('div');
  grid.className='keyboard-choice-grid';
  grid.setAttribute('role','group');
  grid.setAttribute('aria-label','鍵盤配色');
  const cards=new Map<string,HTMLButtonElement>();
  const card=(id:string,label:string,colors:KeyboardColors)=>{
    const b=document.createElement('button');
    b.type='button';b.className='keyboard-choice';
    b.dataset.keyboardPreset=id;b.setAttribute('aria-pressed','false');
    if(isKeyboardBreathing(colors))b.classList.add('is-breathing');
    const img=document.createElement('img');
    img.className='keyboard-choice-preview';img.src=preview(colors);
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
  image.alt='自訂鍵盤配色預覽';image.className='keyboard-custom-preview';
  image.width=320;image.height=96;
  const refreshPreview=()=>{
    if(panel.hidden)return;
    const colors=read();
    image.src=preview(colors);
    image.classList.toggle('is-breathing',isKeyboardBreathing(colors));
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
  // 標題緊貼單行四色選色器；鍵盤大預覽只在自訂配色展開時呈現。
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
  const timer=window.setInterval(()=>{
    if(!root.isConnected){window.clearInterval(timer);return;}
    if(document.hidden||window.matchMedia('(prefers-reduced-motion: reduce)').matches||!rgbCard.getClientRects().length)return;
    frame=(frame+1)%56;
    let src=frames.get(frame);
    if(!src){snapshot??=new KuroCatEngine(document.createElement('canvas'),{embedded:true,snapshot:true});src=snapshot.captureKeyboardPreview(rgb.colors,frame*8.4/56);frames.set(frame,src);}
    rgbImage.src=src;
    if(!panel.hidden&&image.classList.contains('is-breathing'))image.src=src;
  },150);

  function showCustom(open:boolean){
    panel.hidden=!open;
    custom.setAttribute('aria-expanded',String(open));
    custom.classList.toggle('is-editing',open);
    if(open)refreshPreview();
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
    refreshPreview();
  };
  const commit=(value:KeyboardColors)=>{sync(value,true);onApply(value);};
  custom.addEventListener('click',()=>showCustom(panel.hidden));
  close.addEventListener('click',()=>{showCustom(false);custom.focus();});
  apply.addEventListener('click',()=>{commit(read());showCustom(false);});
  reset.addEventListener('click',()=>{commit({...DEFAULT_KEYBOARD_COLORS});showCustom(false);});
  sync(current,true);
  return {sync};
}

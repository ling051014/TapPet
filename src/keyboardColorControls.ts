import {DEFAULT_KEYBOARD_COLORS,KEYBOARD_COLOR_FIELDS,KEYBOARD_PRESETS,keyboardColorsEqual,normalizeKeyboardColors,type KeyboardColors} from './keyboardColors';
import {KuroCatEngine} from './catEngine';
const thumbnails=new Map<string,string>();let snapshot:KuroCatEngine|undefined;
function preview(colors:KeyboardColors):string{
  const key=JSON.stringify(colors);const old=thumbnails.get(key);if(old)return old;
  snapshot??=new KuroCatEngine(document.createElement('canvas'),{embedded:true,snapshot:true});
  const src=snapshot.captureKeyboardPreview(colors);if(thumbnails.size>=32)thumbnails.delete(thumbnails.keys().next().value!);thumbnails.set(key,src);return src;
}
export function mountKeyboardColorControls(root:HTMLElement,onApply:(colors:KeyboardColors)=>void){
  let current=normalizeKeyboardColors();
  const grid=document.createElement('div');grid.className='keyboard-choice-grid';grid.setAttribute('role','group');grid.setAttribute('aria-label','鍵盤配色');
  const cards=new Map<string,HTMLButtonElement>();
  const card=(id:string,label:string,colors:KeyboardColors)=>{
    const b=document.createElement('button');b.type='button';b.className='keyboard-choice';b.dataset.keyboardPreset=id;b.setAttribute('aria-pressed','false');
    const img=document.createElement('img');img.className='keyboard-choice-preview';img.src=preview(colors);img.alt='';img.width=160;img.height=64;
    const name=document.createElement('span');name.textContent=label;b.append(img,name);cards.set(id,b);grid.append(b);return b;
  };
  const details=document.createElement('details');details.className='keyboard-custom-colors';
  const summary=document.createElement('summary');summary.textContent='自訂配色';details.append(summary);
  const image=document.createElement('img');image.alt='自訂鍵盤預覽';image.className='keyboard-custom-preview';image.src=preview(current);
  const fields=document.createElement('div');fields.className='keyboard-color-fields';
  const inputs=new Map<keyof KeyboardColors,HTMLInputElement>();
  const read=()=>{const value={...current};for(const [key,input] of inputs)value[key]=input.value;return normalizeKeyboardColors(value);};
  for(const [key,label] of KEYBOARD_COLOR_FIELDS){
    const row=document.createElement('label');row.className='keyboard-color-field';const name=document.createElement('span');name.textContent=label;
    const input=document.createElement('input');input.type='color';input.value=current[key];input.dataset.keyboardColor=key;input.setAttribute('aria-label',label+'顏色');
    input.addEventListener('change',()=>{image.src=preview(read());});row.append(name,input);fields.append(row);inputs.set(key,input);
  }
  const actions=document.createElement('div');actions.className='keyboard-color-actions';
  const apply=document.createElement('button');apply.type='button';apply.className='kb-pill';apply.textContent='套用';apply.dataset.keyboardApply='true';
  const reset=document.createElement('button');reset.type='button';reset.className='kb-pill';reset.textContent='恢復預設';
  actions.append(reset,apply);details.append(image,fields,actions);root.replaceChildren(grid,details);
  for(const p of KEYBOARD_PRESETS)card(p.id,p.name,p.colors).addEventListener('click',()=>{details.open=false;commit({...p.colors});});
  const custom=card('custom','自訂',current);custom.addEventListener('click',()=>{details.open=true;summary.focus();});
  const sync=(value?:Partial<KeyboardColors>|null,force=false)=>{
    const next=normalizeKeyboardColors(value);if(!force&&keyboardColorsEqual(current,next))return;current=next;
    const selected=KEYBOARD_PRESETS.find(p=>keyboardColorsEqual(p.colors,next))?.id??'custom';
    for(const [id,b] of cards){b.classList.toggle('active',id===selected);b.setAttribute('aria-pressed',String(id===selected));}
    for(const [key,input] of inputs)input.value=next[key];custom.querySelector('img')!.src=preview(next);image.src=preview(next);
  };
  const commit=(value:KeyboardColors)=>{sync(value,true);onApply(value);};
  apply.addEventListener('click',()=>{commit(read());details.open=false;});reset.addEventListener('click',()=>commit({...DEFAULT_KEYBOARD_COLORS}));
  sync(current,true);return {sync};
}

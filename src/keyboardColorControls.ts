import {DEFAULT_KEYBOARD_COLORS,KEYBOARD_COLOR_FIELDS,KEYBOARD_PRESETS,keyboardColorsEqual,normalizeKeyboardColors,type KeyboardColors} from './keyboardColors';
export function mountKeyboardColorControls(root:HTMLElement,onApply:(colors:KeyboardColors)=>void){
  let current=normalizeKeyboardColors();let picking=false;
  const preset=document.createElement('select');preset.className='keyboard-preset';preset.setAttribute('aria-label','鍵盤預設配色');
  for(const item of KEYBOARD_PRESETS)preset.add(new Option(item.name,item.id));preset.add(new Option('自訂','custom'));
  const swatches=document.createElement('div');swatches.className='keyboard-color-swatches';swatches.setAttribute('aria-hidden','true');
  const details=document.createElement('details');details.className='keyboard-custom-colors';
  const summary=document.createElement('summary');summary.textContent='自訂鍵盤配色';details.append(summary);
  const fields=document.createElement('div');fields.className='keyboard-color-fields';
  const inputs=new Map<keyof KeyboardColors,HTMLInputElement>();
  for(const [key,label] of KEYBOARD_COLOR_FIELDS){
    const row=document.createElement('label');row.className='keyboard-color-field';
    const title=document.createElement('span');title.textContent=label;
    const input=document.createElement('input');input.type='color';input.value=current[key];input.dataset.keyboardColor=key;input.setAttribute('aria-label',label+'顏色');
    input.addEventListener('pointerdown',()=>{picking=true;});input.addEventListener('keydown',()=>{picking=true;});
    input.addEventListener('change',()=>{picking=false;});input.addEventListener('blur',()=>{picking=false;});
    row.append(title,input);fields.append(row);inputs.set(key,input);
  }
  const actions=document.createElement('div');actions.className='keyboard-color-actions';
  const apply=document.createElement('button');apply.type='button';apply.className='kb-pill';apply.textContent='套用配色';apply.dataset.keyboardApply='true';
  const reset=document.createElement('button');reset.type='button';reset.className='kb-pill';reset.textContent='恢復預設';
  actions.append(apply,reset);details.append(fields,actions);root.replaceChildren(preset,swatches,details);
  const sync=(value?:Partial<KeyboardColors>|null,force=false)=>{
    const next=normalizeKeyboardColors(value);if(!force&&keyboardColorsEqual(current,next)&&swatches.childElementCount)return;
    current=next;preset.value=KEYBOARD_PRESETS.find(p=>keyboardColorsEqual(p.colors,next))?.id??'custom';
    for(const [key,input] of inputs)input.value=next[key];
    swatches.replaceChildren(...KEYBOARD_COLOR_FIELDS.map(([key])=>{const cell=document.createElement('span');cell.style.backgroundColor=next[key];return cell;}));
  };
  const commit=(value:KeyboardColors)=>{picking=false;sync(value,true);onApply(value);};
  preset.addEventListener('change',()=>{if(preset.value==='custom'){details.open=true;return;}const p=KEYBOARD_PRESETS.find(x=>x.id===preset.value);if(p)commit({...p.colors});});
  apply.addEventListener('click',()=>{const value={...current};for(const [key,input] of inputs)value[key]=input.value;commit(normalizeKeyboardColors(value));});
  reset.addEventListener('click',()=>commit({...DEFAULT_KEYBOARD_COLORS}));sync(current,true);
  return {sync,isPicking:()=>picking};
}

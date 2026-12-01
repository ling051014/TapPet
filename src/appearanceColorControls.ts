import {DEFAULT_APPEARANCE_COLORS,hexColor,normalizeAppearanceColors,type AppearanceColors} from './appearanceColors';
import type {CatSkinConfig} from './catSkins';
const eyeSwatches=['#82b9e7','#dcb45b','#a4c975','#b6a0dc','#e6a1b5','#8caead'];
const bellSwatches=['#edb938','#c9cdd3','#bd846d','#d6a2b2','#af9ad7','#45434b'];
export function mountAppearanceColorControls(root:HTMLElement,onChange:(patch:Partial<AppearanceColors>)=>void){
 const make=(tag:string,cls:string)=>{const el=document.createElement(tag);el.className=cls;return el;};
 const label=(text:string)=>{const el=make('span','appearance-color-label');el.textContent=text;return el;};
 const checkbox=(text:string,id:string,change:(checked:boolean)=>void)=>{const el=make('label','settings-field appearance-color-row'),box=document.createElement('input');box.type='checkbox';box.id=id;box.setAttribute('role','switch');box.addEventListener('change',()=>change(box.checked));el.append(label(text),box);return {el,box};};
 const picker=(text:string,id:string,swatches:string[],change:(color:string)=>void)=>{const el=make('div','appearance-color-picker');const top=make('label','settings-field appearance-color-row');const input=document.createElement('input');input.id=id;input.type='color';input.className='settings-color control-color';input.setAttribute('aria-label',text);input.addEventListener('change',()=>change(input.value));const title=label(text);top.append(title,input);const choices=make('div','appearance-color-swatches');for(const color of swatches){const b=document.createElement('button');b.type='button';b.className='appearance-color-swatch';b.dataset.color=color;b.style.setProperty('--swatch',color);b.title=color.toUpperCase();b.setAttribute('aria-label',text+' '+color.toUpperCase());b.addEventListener('click',()=>change(color));choices.append(b);}el.append(top,choices);return{el,input,title,choices,sync(color:string){input.value=color;for(const b of choices.querySelectorAll<HTMLButtonElement>('button'))b.setAttribute('aria-pressed',String(b.dataset.color===color));}};};
 const prefix=root.id+'-';
 const eyes=make('div','appearance-color-group'),eyesTitle=make('strong','menu-scale-label interaction-section-title');eyesTitle.textContent='瞳色';
 const hetero=checkbox('異瞳',prefix+'heterochromia',v=>onChange({heterochromia:v}));
 const left=picker('瞳色',prefix+'left',eyeSwatches,c=>onChange({eyeColorLeft:c}));
 const right=picker('右眼（貓咪自身）',prefix+'right',eyeSwatches,c=>onChange({eyeColorRight:c}));
 const reset=document.createElement('button');reset.type='button';reset.className='kb-pill chip-btn appearance-color-reset';reset.textContent='恢復品種預設瞳色';reset.addEventListener('click',()=>onChange({heterochromia:false,eyeColorLeft:'',eyeColorRight:''}));
 eyes.append(eyesTitle,hetero.el,left.el,right.el,reset);
 const bell=make('div','appearance-color-group'),bellTitle=make('strong','menu-scale-label interaction-section-title');bellTitle.textContent='鈴鐺';
 const visible=checkbox('顯示鈴鐺',prefix+'bell-visible',v=>onChange({bellVisible:v}));const bellPick=picker('鈴鐺顏色',prefix+'bell',bellSwatches,c=>onChange({bellColor:c}));bell.append(bellTitle,visible.el,bellPick.el);
 root.append(eyes,bell);
 return {sync(raw:Partial<AppearanceColors>=DEFAULT_APPEARANCE_COLORS,skin?:CatSkinConfig,hasCollar=false){const p=normalizeAppearanceColors(raw),def=hexColor(skin?.eyeColorTop,'#d4f044');hetero.box.checked=p.heterochromia;left.title.textContent=p.heterochromia?'左眼（貓咪自身）':'雙眼瞳色';left.sync(p.eyeColorLeft||def);right.el.hidden=!p.heterochromia;right.sync(p.eyeColorRight||def);bell.hidden=!hasCollar;visible.box.checked=p.bellVisible;bellPick.el.hidden=!p.bellVisible;bellPick.sync(p.bellColor);}};
}

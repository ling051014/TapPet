import {DEFAULT_APPEARANCE_COLORS,hexColor,normalizeAppearanceColors,type AppearanceColors} from './appearanceColors';
import type {CatSkinConfig} from './catSkins';
import './appearanceColorControls.css';
const eyeSwatches=[['#82b9e7','天空藍'],['#dcb45b','琥珀金'],['#a4c975','嫩葉綠'],['#b6a0dc','薰衣草'],['#e6a1b5','玫瑰粉'],['#8caead','灰青色']] as const;
const bellSwatches=[['#edb938','金色'],['#c9cdd3','銀色'],['#bd846d','玫瑰金'],['#d6a2b2','粉色'],['#af9ad7','紫色'],['#45434b','石墨黑']] as const;

/** 桌面與官網共用；不改變既有設定格式、即時套用行為及左右眼定義。 */
export function mountAppearanceColorControls(root:HTMLElement,onChange:(patch:Partial<AppearanceColors>)=>void){
 const make=<K extends keyof HTMLElementTagNameMap>(tag:K,cls:string)=>{const el=document.createElement(tag);el.className=cls;return el;};
 const label=(text:string)=>{const el=make('span','appearance-color-label');el.textContent=text;return el;};
 const prefix=root.id+'-';
 let opened:{el:HTMLElement;close:(focus?:boolean)=>void}|null=null;
 const group=(text:string)=>{const el=make('section','appearance-color-group'),head=make('div','appearance-color-group-header'),title=make('strong','appearance-color-heading');title.textContent=text;el.setAttribute('aria-label',text);head.append(title);el.append(head);return{el,head};};
 const checkbox=(text:string,id:string,change:(checked:boolean)=>void)=>{
   const el=make('label','appearance-color-toggle'),box=document.createElement('input');
   box.type='checkbox';box.id=id;box.className='appearance-color-switch';box.setAttribute('role','switch');
   box.addEventListener('change',()=>change(box.checked));el.append(label(text),box);return{el,box};
 };
 const picker=(text:string,field:string,swatches:readonly (readonly [string,string])[],change:(color:string)=>void,resetText:string,resetValue:()=>void)=>{
   const id=prefix+field,el=make('div','appearance-color-picker'),top=make('div','appearance-color-row'),title=label(text);title.id=id+'-label';
   const trigger=make('button','appearance-color-trigger');trigger.type='button';trigger.dataset.colorTrigger=field;
   trigger.setAttribute('aria-expanded','false');trigger.setAttribute('aria-controls',id+'-panel');
   const chip=make('span','appearance-color-chip'),valueLabel=make('span','appearance-color-value');
   // 桌面色盤與一般下拉共用 SVG 與展開旋轉；官網保留原本外觀。
   const chevron=root.closest('.settings-window')?document.createElementNS('http://www.w3.org/2000/svg','svg'):make('span','appearance-color-chevron');
   if(chevron instanceof SVGElement){
     chevron.classList.add('styled-select-chevron');chevron.setAttribute('viewBox','0 0 16 16');
     const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d','m4 6 4 4 4-4');path.setAttribute('fill','none');path.setAttribute('stroke','currentColor');path.setAttribute('stroke-width','1.5');path.setAttribute('stroke-linecap','round');path.setAttribute('stroke-linejoin','round');chevron.append(path);
   }
   chip.setAttribute('aria-hidden','true');chevron.setAttribute('aria-hidden','true');
   trigger.append(chip,valueLabel,chevron);top.append(title,trigger);
   const panel=make('div','appearance-color-panel');panel.id=id+'-panel';panel.dataset.colorPanel=field;panel.hidden=true;panel.setAttribute('role','group');panel.setAttribute('aria-labelledby',title.id);
   const paletteTitle=make('span','appearance-color-subtitle');paletteTitle.textContent='預設色票';
   const choices=make('div','appearance-color-swatches');choices.setAttribute('role','group');choices.setAttribute('aria-label','預設色票');
   let rawColor='',effective='#000000';
   const input=document.createElement('input');input.id=id;input.type='color';input.className='settings-color control-color';
   const hex=document.createElement('input');hex.type='text';hex.id=id+'-hex';hex.className='appearance-color-hex';hex.maxLength=7;hex.spellcheck=false;hex.autocomplete='off';
   const reset=make('button','appearance-color-reset');reset.type='button';reset.textContent=resetText;reset.dataset.colorReset=field;
   const sync=(raw:string,fallback:string,defaultLabel:string)=>{
     rawColor=raw;effective=hexColor(raw,fallback);const isDefault=!raw||field==='bell'&&raw===fallback;
     chip.style.setProperty('--swatch',effective);valueLabel.textContent=isDefault?defaultLabel:effective.toUpperCase();
     trigger.setAttribute('aria-label',title.textContent+'：'+valueLabel.textContent);
     input.setAttribute('aria-label','自訂'+title.textContent);hex.setAttribute('aria-label','自訂'+title.textContent+' HEX 色碼');
     if(input.value!==effective)input.value=effective;
     if(document.activeElement!==hex)hex.value=effective.toUpperCase();
     for(const b of choices.querySelectorAll<HTMLButtonElement>('button'))b.setAttribute('aria-pressed',String((!!raw||field==='bell')&&b.dataset.color===effective));
   };
   const commit=(color:string)=>{const next=hexColor(color);if(!next)return;hex.value=next.toUpperCase();input.value=next;if(rawColor!==next){rawColor=next;change(next);}};
   for(const [color,name] of swatches){
     const b=make('button','appearance-color-swatch'),dot=make('span','appearance-color-dot');b.type='button';b.dataset.color=color;b.style.setProperty('--swatch',color);
     b.setAttribute('aria-label',name+' '+color.toUpperCase());b.dataset.tooltip=name+' · '+color.toUpperCase();b.setAttribute('aria-pressed','false');dot.setAttribute('aria-hidden','true');b.append(dot);b.addEventListener('click',()=>commit(color));choices.append(b);
   }
   input.addEventListener('input',()=>{hex.value=input.value.toUpperCase();});input.addEventListener('change',()=>commit(input.value));
   const commitHex=()=>{const typed=hex.value.trim(),next=hexColor(typed.startsWith('#')?typed:'#'+typed);if(next&&next!==effective)commit(next);else hex.value=effective.toUpperCase();};
   hex.addEventListener('change',commitHex);hex.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();e.stopPropagation();commitHex();}});
   const custom=make('div','appearance-color-custom'),customLabel=make('label','appearance-color-subtitle');customLabel.htmlFor=hex.id;customLabel.textContent='自訂顏色';
   const customValue=make('div','appearance-color-custom-value');customValue.append(hex,input);custom.append(customLabel,customValue);
   const footer=make('div','appearance-color-footer');footer.append(reset);
   panel.append(paletteTitle,choices,custom,footer);el.append(top,panel);
   const close=(focus=false)=>{panel.hidden=true;trigger.setAttribute('aria-expanded','false');if(opened?.el===el)opened=null;if(focus)trigger.focus();};
   const open=()=>{opened?.close();opened={el,close};panel.hidden=false;trigger.setAttribute('aria-expanded','true');};
   trigger.addEventListener('click',()=>panel.hidden?open():close());
   reset.addEventListener('click',resetValue);
   return{el,title,trigger,panel,reset,close,sync};
 };
 const eyes=group('瞳色'),hetero=checkbox('異瞳',prefix+'heterochromia',v=>onChange({heterochromia:v}));
 const resetEyes=()=>onChange({heterochromia:false,eyeColorLeft:'',eyeColorRight:''});
 const left=picker('雙眼瞳色','left',eyeSwatches,c=>onChange({eyeColorLeft:c}),'恢復品種預設瞳色',resetEyes);
 const right=picker('右眼（貓咪自身）','right',eyeSwatches,c=>onChange({eyeColorRight:c}),'恢復品種預設瞳色',resetEyes);
 eyes.head.append(hetero.el);eyes.el.append(left.el,right.el);
 const bell=group('鈴鐺'),visible=checkbox('顯示',prefix+'bell-visible',v=>onChange({bellVisible:v}));visible.box.setAttribute('aria-label','顯示鈴鐺');
 const bellPick=picker('鈴鐺顏色','bell',bellSwatches,c=>onChange({bellColor:c}),'恢復預設色',()=>onChange({bellColor:DEFAULT_APPEARANCE_COLORS.bellColor}));
 bell.head.append(visible.el);bell.el.append(bellPick.el);
 root.replaceChildren(eyes.el,bell.el);
 // pointerdown 先收起色盤會令下方按鈕在 pointerup 前位移，造成切換色盤時點擊落空。
 // 改由 click 泡泡階段處理外部關閉，切換另一個色盤由其 trigger 的 click 原子處理。
 document.addEventListener('click',e=>{if(opened&&e.target instanceof Node&&!opened.el.contains(e.target))opened.close();});
 root.addEventListener('keydown',e=>{if(e.key==='Escape'&&opened){e.preventDefault();e.stopPropagation();opened.close(true);}});
 return {sync(raw:Partial<AppearanceColors>=DEFAULT_APPEARANCE_COLORS,skin?:CatSkinConfig,hasCollar=false){
   const p=normalizeAppearanceColors(raw),def=hexColor(skin?.eyeColorTop,'#d4f044'),leftDefault=hexColor(skin?.leftIrisColor,def),rightDefault=hexColor(skin?.rightIrisColor,def);
   hetero.box.checked=p.heterochromia;left.title.textContent=p.heterochromia?'左眼（貓咪自身）':'雙眼瞳色';
   left.sync(p.eyeColorLeft,leftDefault,'品種預設');right.sync(p.eyeColorRight,rightDefault,'品種預設');
   if(!p.heterochromia){const focused=right.el.contains(document.activeElement);right.close();if(focused)left.trigger.focus();}
   right.el.hidden=!p.heterochromia;
   const defaultEyes=!p.heterochromia&&!p.eyeColorLeft&&!p.eyeColorRight;left.reset.disabled=right.reset.disabled=defaultEyes;
   if(!hasCollar||!p.bellVisible)bellPick.close();
   bell.el.hidden=!hasCollar;visible.box.checked=p.bellVisible;bellPick.el.hidden=!p.bellVisible;bellPick.sync(p.bellColor,DEFAULT_APPEARANCE_COLORS.bellColor,'預設金色');bellPick.reset.disabled=p.bellColor===DEFAULT_APPEARANCE_COLORS.bellColor;
 }};
}

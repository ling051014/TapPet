export interface KeyboardColors { shell:string; key:string; modifier:string; accent:string; pressed:string; }
export const KEYBOARD_COLOR_FIELDS = [['shell','底座'],['key','一般鍵帽'],['modifier','功能鍵帽'],['accent','強調鍵帽'],['pressed','按下色']] as const;
export const DEFAULT_KEYBOARD_COLORS:Readonly<KeyboardColors>=Object.freeze({shell:'#24262c',key:'#f8f8f5',modifier:'#efefeb',accent:'#f4a524',pressed:'#d2f244'});
export const KEYBOARD_PRESETS:readonly {id:string;name:string;colors:KeyboardColors}[]=[
{id:'graphite',name:'石墨白',colors:{...DEFAULT_KEYBOARD_COLORS}},
{id:'cream',name:'奶油',colors:{shell:'#30302c',key:'#fffcf5',modifier:'#e8dfd0',accent:'#df884d',pressed:'#f6b478'}},
{id:'mint',name:'薄荷',colors:{shell:'#293934',key:'#f0faf4',modifier:'#cee6d9',accent:'#66b99a',pressed:'#a0e1c9'}},
{id:'lavender',name:'薰衣草',colors:{shell:'#353041',key:'#f5efff',modifier:'#ded3ef',accent:'#aa8fd5',pressed:'#c9b9f1'}},
{id:'peach',name:'蜜桃',colors:{shell:'#3d302e',key:'#fff3ec',modifier:'#f2d7ca',accent:'#e79a7c',pressed:'#ffc2a2'}},
{id:'sky',name:'晴空',colors:{shell:'#2b3846',key:'#f0f8ff',modifier:'#cfdff0',accent:'#76abd7',pressed:'#a8d5fa'}},
{id:'dark',name:'炭黑',colors:{shell:'#17181d',key:'#41434b',modifier:'#303239',accent:'#b492ec',pressed:'#9bdfd2'}},
];
export function normalizeKeyboardColors(value?:Partial<KeyboardColors>|null):KeyboardColors{
  const next={...DEFAULT_KEYBOARD_COLORS};
  for(const [field] of KEYBOARD_COLOR_FIELDS){const raw=value?.[field];if(typeof raw==='string'&&/^#[0-9a-f]{6}$/i.test(raw.trim()))next[field]=raw.trim().toLowerCase();}
  return next;
}
export function keyboardColorsEqual(a:KeyboardColors,b:KeyboardColors):boolean{return KEYBOARD_COLOR_FIELDS.every(([key])=>a[key]===b[key]);}
export function shadeKeyboardColor(hex:string,factor:number):string{
  const v=Number.parseInt(hex.slice(1),16);
  return '#'+[v>>16&255,v>>8&255,v&255].map(n=>Math.round(Math.max(0,Math.min(255,n*factor))).toString(16).padStart(2,'0')).join('');
}
export function keyboardCapColor(colors:KeyboardColors,accent?:string):string{return accent==='orange'?colors.accent:accent==='mod'?colors.modifier:colors.key;}
export function keyboardLegendColor(hex:string):string{
  const v=Number.parseInt(hex.slice(1),16);
  return ((v>>16&255)*.299+(v>>8&255)*.587+(v&255)*.114)>145?'#23262d':'#ffffff';
}

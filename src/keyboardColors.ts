export interface KeyboardColors { shell:string; key:string; modifier:string; accent:string; pressed:string; }
export const KEYBOARD_COLOR_FIELDS = [['shell','底座'],['key','一般鍵帽'],['modifier','功能鍵帽'],['accent','強調鍵帽'],['pressed','按下色']] as const;
export const DEFAULT_KEYBOARD_COLORS:Readonly<KeyboardColors>=Object.freeze({shell:'#24262c',key:'#f8f8f5',modifier:'#efefeb',accent:'#f4a524',pressed:'#d2f244'});
export const KEYBOARD_PRESETS:readonly {id:string;name:string;colors:KeyboardColors}[]=[
{id:'graphite',name:'石墨白',colors:{...DEFAULT_KEYBOARD_COLORS}},
{id:'cream',name:'奶油',colors:{shell:'#a18e75',key:'#fffaf0',modifier:'#e4d5c1',accent:'#c48255',pressed:'#edbc83'}},
{id:'mint',name:'薄荷',colors:{shell:'#557f75',key:'#f3fbf6',modifier:'#cde8dc',accent:'#81c3ad',pressed:'#46aa94'}},
{id:'lavender',name:'薰衣草',colors:{shell:'#6f638a',key:'#f8f4fd',modifier:'#dfd5ef',accent:'#bba6df',pressed:'#a589df'}},
{id:'peach',name:'蜜桃',colors:{shell:'#ae776f',key:'#fff5ed',modifier:'#f6d8cf',accent:'#eaa49a',pressed:'#e58983'}},
{id:'sky',name:'晴空',colors:{shell:'#526e91',key:'#f1f8ff',modifier:'#cfe2f2',accent:'#8bb7e4',pressed:'#65b7f0'}},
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

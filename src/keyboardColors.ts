export interface KeyboardColors { shell:string; key:string; accent:string; pressed:string; }
export const KEYBOARD_COLOR_FIELDS = [['shell','底座顏色'],['key','鍵帽顏色'],['accent','強調色'],['pressed','按下色']] as const;
export const KEYBOARD_PRESETS:readonly {id:string;name:string;colors:KeyboardColors}[]=[
  {id:'lavender',name:'薰衣草',colors:{shell:'#353041',key:'#f5efff',accent:'#aa8fd5',pressed:'#edc45e'}},
  {id:'graphite',name:'石墨白',colors:{shell:'#24262c',key:'#f8f8f5',accent:'#f4a524',pressed:'#5694e8'}},
  {id:'mint',name:'薄荷',colors:{shell:'#293934',key:'#f0faf4',accent:'#66b99a',pressed:'#e88b91'}},
  {id:'peach',name:'蜜桃',colors:{shell:'#52333c',key:'#ffe2d6',accent:'#d36691',pressed:'#54c5bd'}},
  {id:'sky',name:'晴空',colors:{shell:'#2b3846',key:'#f0f8ff',accent:'#76abd7',pressed:'#eea15c'}},
  {id:'dark',name:'炭黑',colors:{shell:'#17181d',key:'#41434b',accent:'#b492ec',pressed:'#c5df69'}},
  {id:'breathe',name:'彩虹呼吸燈',colors:{shell:'#17212b',key:'#2b3948',accent:'#347c91',pressed:'#7045a0'}}
];
export const DEFAULT_KEYBOARD_COLORS:Readonly<KeyboardColors>=Object.freeze({...KEYBOARD_PRESETS.find(p=>p.id==='lavender')!.colors});
// 相同實體鍵位於兩種配列使用同一配色規則。
const ACCENT_IDS=new Set(['w','a','s','d']);
export function isKeyboardAccentKey(id:string):boolean{return ACCENT_IDS.has(id);}
const legacyPressed=[{"shell":"#24262c","key":"#f8f8f5","accent":"#f4a524","pressed":"#d2f244","next":"#5694e8"},{"shell":"#30302c","key":"#fffcf5","accent":"#df884d","pressed":"#f6b478","next":"#70a9c2"},{"shell":"#293934","key":"#f0faf4","accent":"#66b99a","pressed":"#a0e1c9","next":"#e88b91"},{"shell":"#353041","key":"#f5efff","accent":"#aa8fd5","pressed":"#c9b9f1","next":"#edc45e"},{"shell":"#3d302e","key":"#fff3ec","accent":"#e79a7c","pressed":"#ffc2a2","next":"#62b5bf"},{"shell":"#2b3846","key":"#f0f8ff","accent":"#76abd7","pressed":"#a8d5fa","next":"#eea15c"},{"shell":"#17181d","key":"#41434b","accent":"#b492ec","pressed":"#9bdfd2","next":"#c5df69"}];
export function normalizeKeyboardColors(value?:Partial<KeyboardColors>|null):KeyboardColors{
  const next={...DEFAULT_KEYBOARD_COLORS};
  for(const [field] of KEYBOARD_COLOR_FIELDS){const raw=value?.[field];if(typeof raw==='string'&&/^#[0-9a-f]{6}$/i.test(raw.trim()))next[field]=raw.trim().toLowerCase();}
  const legacy=legacyPressed.find(p=>p.shell===next.shell&&p.key===next.key&&p.accent===next.accent&&p.pressed===next.pressed);
  if(legacy)next.pressed=legacy.next;
  // 只遷移舊蜜桃完整預設，其他自訂色不受影響。
  if(next.shell==='#3d302e'&&next.key==='#fff3ec'&&next.accent==='#e79a7c'&&next.pressed==='#62b5bf')
    return {...KEYBOARD_PRESETS.find(p=>p.id==='peach')!.colors};
  // 只更新兩個完整舊版 RGB 預設；僅讓 WASD 恢復獨立鍵帽色。
  if(next.shell==='#17212b'&&next.key==='#2b3948'&&(
    (next.accent==='#56e0dc'&&next.pressed==='#ffba7e')||
    (next.accent==='#2b3948'&&next.pressed==='#7045a0')
  ))return {...KEYBOARD_PRESETS.find(p=>p.id==='breathe')!.colors};
  return next;
}
export function keyboardColorsEqual(a:KeyboardColors,b:KeyboardColors):boolean{return KEYBOARD_COLOR_FIELDS.every(([key])=>a[key]===b[key]);}
/** 呼吸燈使用獨立的四色預設，既有設定格式不變。 */
export function isKeyboardBreathing(colors:KeyboardColors):boolean{
  return keyboardColorsEqual(colors,KEYBOARD_PRESETS.find(p=>p.id==='breathe')!.colors);
}
/** 每 2.8 秒緩慢呼吸一次，保留最低亮度，避免閃爍。 */
export function keyboardBreathingLevel(seconds:number):number{
  return .3+.7*(1-Math.cos(seconds*2*Math.PI/2.8))*.5;
}
// RGB 燈帶高度：從鍵帽底部往上量，只佔實際斜側壁中下段，不在頂面或底板。
export const KEYCAP_RGB_WALL_LOW=.18;
export const KEYCAP_RGB_WALL_HIGH=.46;
// 將 2.5D 原有光影作為兩引擎的共同美術規格，而非模擬霧面 PBT 材質。
export const KEYCAP_TOP_LIGHT=[[0,'rgba(255,255,255,0.48)'],[1,'rgba(29,34,38,0.10)']] as const;
export const KEYCAP_EDGE_LIGHT='rgba(255,255,255,0.83)';
export const KEYCAP_EDGE_DARK='rgba(24,27,31,0.36)';
export function keyboardCometLevel(column:number,phase:number,strength:number):number{
 const distance=((phase-column)%1+1)%1;
 return Math.max(0,Math.min(1,strength))*Math.exp(-distance*9);
}
export function keyboardRainbowColor(column:number,seconds:number):string{
  return 'hsl('+(((column*360+seconds*360/8.4)%360+360)%360).toFixed(2)+', 96%, 61%)';
}
export function shadeKeyboardColor(hex:string,factor:number):string{
  const v=Number.parseInt(hex.slice(1),16);
  return '#'+[v>>16&255,v>>8&255,v&255].map(n=>Math.round(Math.max(0,Math.min(255,n*factor))).toString(16).padStart(2,'0')).join('');
}
export function keyboardCapColor(colors:KeyboardColors,id:string):string{return isKeyboardAccentKey(id)?colors.accent:colors.key;}
export function keyboardLegendColor(hex:string):string{
  const v=Number.parseInt(hex.slice(1),16);
  return ((v>>16&255)*.299+(v>>8&255)*.587+(v&255)*.114)>145?'#23262d':'#ffffff';
}

/** 滑鼠與鍵盤使用同一份四色設定；石墨白保留原經典白鼠外觀。 */
export function mixKeyboardColor(a:string,b:string,t:number):string{
  const av=parseInt(a.slice(1),16),bv=parseInt(b.slice(1),16);
  return '#'+[16,8,0].map(s=>Math.round(((av>>s)&255)*(1-t)+((bv>>s)&255)*t).toString(16).padStart(2,'0')).join('');
}
export function mouseTheme(colors:KeyboardColors){
  const classic=keyboardColorsEqual(colors,KEYBOARD_PRESETS.find(p=>p.id==='graphite')!.colors);
  const rgb=isKeyboardBreathing(colors);
  const body=rgb?'#202126':mixKeyboardColor(colors.key,colors.accent,.18);
  const shade=rgb?'#101116':shadeKeyboardColor(body,.76);
  const base=rgb?'#0d0e11':colors.shell;
  return {
    classic,rgb,
    base:classic?'#a2aaa4':base,
    skirt3d:classic?'#b7b5ac':base,
    side:classic?['#d9ded9','#bec6c0','#8f9993']:[shadeKeyboardColor(base,1.45),shadeKeyboardColor(base,1.14),shadeKeyboardColor(base,.75)],
    dome:classic?['#fffefa','#f5f7f2','#dce3dd','#b3bdb6']:[mixKeyboardColor(body,'#ffffff',rgb?.10:.22),body,shadeKeyboardColor(body,.87),shade],
    top3d:classic?'#f7f7f2':body,
    side3d:classic?'#cbc8be':shade,
    seam:classic?'#8e9099':shadeKeyboardColor(body,.50),
    wheel:classic?'#727780':rgb?'#202126':colors.accent,
    wheel3d:classic?'#555966':rgb?'#202126':colors.accent,
    left:classic?'#d4f044':colors.pressed,
    right:classic?'#ff7b3b':colors.accent,
    middle:classic?'#92ba12':colors.pressed,
  };
}

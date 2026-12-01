import {normalizeAppearanceColors,type AppearanceColors} from '../../src/appearanceColors';
import {normalizeKeyboardColors,type KeyboardColors} from '../../src/keyboardColors';
import {ORBIT_DEFAULT_ELEVATION,ORBIT_MIN_ELEVATION,ORBIT_MAX_ELEVATION} from '../../src/orbitGesture.js';
export const PLAYGROUND_KEY='tappet-playground-settings-v1';
export interface PlaygroundSettings extends AppearanceColors {
 mode:'2d'|'3d'; layout:'laptop'|'108'; orient:'cat'|'viewer'; skin:string; scale:number;
 collar:string; collarCustom:string; kinkTail:boolean; colors:KeyboardColors; backdrop:'light'|'dark';
 bubbleMode:'english'|'zhuyin'; bubbles:boolean; purr:boolean; cursor:boolean; caption:boolean;
 tab:string; chapter:string; scene:string; offset:number; auto:boolean; handover:string; orbit:{azimuth:number;elevation:number};
}
const object=(v:unknown):Record<string,unknown>=>v&&typeof v==='object'&&!Array.isArray(v)?v as Record<string,unknown>:{};
const str=(v:unknown,def:string)=>typeof v==='string'&&v.length<=100?v:def;
const bool=(v:unknown,def:boolean)=>typeof v==='boolean'?v:def;
const number=(v:unknown,def:number,min:number,max:number)=>typeof v==='number'&&Number.isFinite(v)?Math.max(min,Math.min(max,v)):def;
const color=(v:unknown,def:string)=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)?v.toLowerCase():def;
export function normalizePlaygroundSettings(value:unknown):PlaygroundSettings{
 const p=object(value),orbit=object(p.orbit);
 return {...normalizeAppearanceColors(p as Partial<AppearanceColors>),mode:p.mode==='3d'?'3d':'2d',layout:p.layout==='108'?'108':'laptop',orient:p.orient==='viewer'?'viewer':'cat',skin:str(p.skin,'black'),
 scale:Math.round(number(p.scale,100,20,150)),collar:str(p.collar,'none'),collarCustom:color(p.collarCustom,'#d9483b'),kinkTail:bool(p.kinkTail,false),
 colors:normalizeKeyboardColors(object(p.colors) as Partial<KeyboardColors>),backdrop:p.backdrop==='dark'?'dark':'light',
 bubbleMode:p.bubbleMode==='zhuyin'?'zhuyin':'english',bubbles:bool(p.bubbles,true),purr:bool(p.purr,true),
 cursor:bool(p.cursor,true),caption:bool(p.caption,true),tab:str(p.tab,'appearance'),chapter:str(p.chapter,'all'),
 scene:str(p.scene,''),offset:number(p.offset,0,0,120000),auto:bool(p.auto,true),handover:str(p.handover,'all'),
 orbit:{azimuth:((number(orbit.azimuth,0,-1e9,1e9)%360)+360)%360,elevation:number(orbit.elevation,ORBIT_DEFAULT_ELEVATION,ORBIT_MIN_ELEVATION,ORBIT_MAX_ELEVATION)}};
}
export function readPlaygroundSettings():PlaygroundSettings{
 try{const raw=localStorage.getItem(PLAYGROUND_KEY);if(raw!==null)return normalizePlaygroundSettings(JSON.parse(raw));
  return normalizePlaygroundSettings({kinkTail:localStorage.getItem('tappet-kink-tail')==='true'});}
 catch{return normalizePlaygroundSettings(null);}
}
export function writePlaygroundSettings(p:PlaygroundSettings):void{try{localStorage.setItem(PLAYGROUND_KEY,JSON.stringify(p));}catch{/* 私密瀏覽或停用儲存時，設定僅本次有效。 */}}

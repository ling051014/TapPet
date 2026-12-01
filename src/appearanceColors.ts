import type {CatSkinConfig} from './catSkins';
export interface AppearanceColors{heterochromia:boolean;eyeColorLeft:string;eyeColorRight:string;bellColor:string;bellVisible:boolean}
export const DEFAULT_APPEARANCE_COLORS:AppearanceColors={heterochromia:false,eyeColorLeft:'',eyeColorRight:'',bellColor:'#edb938',bellVisible:true};
export const hexColor=(v:unknown,fallback='')=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)?v.toLowerCase():fallback;
export function normalizeAppearanceColors(raw:Partial<AppearanceColors>={}):AppearanceColors{return {heterochromia:raw.heterochromia===true,eyeColorLeft:hexColor(raw.eyeColorLeft),eyeColorRight:hexColor(raw.eyeColorRight),bellColor:hexColor(raw.bellColor,'#edb938'),bellVisible:raw.bellVisible!==false};}
/** 左右以貓自身為準；面向觀眾時自身左眼在畫面右側。保留原始 skin / builtin。 */
export function withEyeColors(skin:CatSkinConfig,raw:Partial<AppearanceColors>):CatSkinConfig{
 const p=normalizeAppearanceColors(raw),left=p.eyeColorLeft,right=p.heterochromia?p.eyeColorRight:p.eyeColorLeft;
 return {...skin,leftIrisColor:left||skin.leftIrisColor,rightIrisColor:right||skin.rightIrisColor};
}
export function mixHex(color:string,target:string,weight:number):string{const a=hexColor(color,'#edb938'),b=hexColor(target,'#ffffff');return '#'+[1,3,5].map(i=>Math.round(parseInt(a.slice(i,i+2),16)*(1-weight)+parseInt(b.slice(i,i+2),16)*weight).toString(16).padStart(2,'0')).join('');}
export function bellPalette(value:unknown){const base=hexColor(value,'#edb938');return base==='#edb938'?{base,highlight:'#fff0bd',glint:'#fff6d8',shadow:'#78551e',loop:'#a87b25'}:{base,highlight:mixHex(base,'#ffffff',.73),glint:mixHex(base,'#ffffff',.86),shadow:mixHex(base,'#17141a',.66),loop:mixHex(base,'#17141a',.30)};}

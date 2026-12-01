import {getKeyboardLayout,type KeySpec,type KeyboardLayoutId} from './keyboardLayout';
import type {KeyboardOrientation} from './catEngine';
export type TailKeyMode='off'|'smart'|'edge'|'custom';
export const DEFAULT_TAIL_KEY_IDS=['caps','np_6','np_add','np_ent'];
/** 只允許尾巴根部所在側（畫面右方）的實體外緣鍵帽。方向翻轉時同時翻轉鍵位。 */
export function isTailEdgeKey(spec:KeySpec,layoutId:KeyboardLayoutId,orientation:KeyboardOrientation):boolean{
 const layout=getKeyboardLayout(layoutId);
 if(!layout.keys.some(k=>k.id===spec.id)||!spec.vkCodes.length)return false;
 const gap=orientation==='cat'?spec.uStart:layout.totalUnits-(spec.uStart+spec.uWidth);
 return gap>=-.01&&gap<=.12;
}
export function isTailKey(spec:KeySpec,mode:TailKeyMode,ids:ReadonlySet<string>,layoutId:KeyboardLayoutId,orientation:KeyboardOrientation):boolean{
 return mode!=='off'&&isTailEdgeKey(spec,layoutId,orientation)&&(mode!=='custom'||ids.has(spec.id));
}
/** 取目前配列與朝向真正可達的側邊鍵，不再使用固定 Enter / Space。 */
export function tailDemoKey(layoutId:KeyboardLayoutId,orientation:KeyboardOrientation,reachable?:(key:KeySpec)=>boolean):KeySpec{
 const keys=getKeyboardLayout(layoutId).keys.filter(k=>isTailEdgeKey(k,layoutId,orientation));
 const possible=reachable?keys.filter(reachable):keys;
 const choices=possible.length?possible:keys;
 const preferred=orientation==='cat'?['caps','tab','lshift']:['np_6','np_add','np_ent','np_9','np_sub'];
 return preferred.map(id=>choices.find(k=>k.id===id)).find((k):k is KeySpec=>!!k)??choices[0]!;
}

import { getKeyboardLayout, type KeySpec, type KeyboardLayoutId } from './keyboardLayout';
import type { KeyboardOrientation } from './catEngine';
export type TailKeyMode = 'off' | 'smart' | 'edge' | 'custom';
export const DEFAULT_TAIL_KEY_IDS = ['space','enter'];

// Shared rules use the displayed orientation; the tail starts at the right side of the cat.
export function isTailKey(spec:KeySpec,mode:TailKeyMode,ids:ReadonlySet<string>,layoutId:KeyboardLayoutId,orientation:KeyboardOrientation):boolean {
  if(mode==='off')return false;
  if(mode==='custom')return ids.has(spec.id);
  const layout=getKeyboardLayout(layoutId),u=spec.uStart+spec.uWidth*0.5;
  const x=orientation==='cat'?layout.totalUnits-u:u;
  return x/layout.totalUnits>0.78||(mode==='smart'&&(spec.id==='space'||spec.id==='enter'));
}

/** 2.5D 與 3D 共用項圈選擇；保留既有色票 ID 與設定檔相容性。 */
export const COLLAR_COLORS={red:'#d9483b',blue:'#3d7cc9',pink:'#e57b98',green:'#4fa368'} as const;
export type CollarColorId='none'|keyof typeof COLLAR_COLORS|`#${string}`;
export function isCustomCollarColor(value:unknown):value is `#${string}`{
  return typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value);
}
export function normalizeCollarColor(value:unknown):CollarColorId{
  if(isCustomCollarColor(value))return value.toLowerCase() as `#${string}`;
  if(typeof value==='string'&&Object.prototype.hasOwnProperty.call(COLLAR_COLORS,value))return value as keyof typeof COLLAR_COLORS;
  return 'none';
}
export function resolveCollarColor(value:unknown):string|null{
  const id=normalizeCollarColor(value);
  return id==='none'?null:isCustomCollarColor(id)?id:COLLAR_COLORS[id];
}

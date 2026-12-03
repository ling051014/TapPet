/** 原生安全閘門與視覺防窺的共用狀態。缺少或無效的資料一律維持保護。 */
export type PrivacyPresentation={blocked:boolean;closeEyes:boolean};
export const initialPrivacyPresentation:Readonly<PrivacyPresentation>=Object.freeze({blocked:true,closeEyes:true});
export function normalizePrivacyPresentation(value:unknown):PrivacyPresentation{
  if(!value||typeof value!=='object')return {...initialPrivacyPresentation};
  const v=value as Partial<PrivacyPresentation>;
  if(typeof v.blocked!=='boolean'||typeof v.closeEyes!=='boolean'||(!v.blocked&&v.closeEyes))return {...initialPrivacyPresentation};
  return {blocked:v.blocked,closeEyes:v.closeEyes};
}
export function allowsPrivacyInput(state:PrivacyPresentation,kind:string):boolean{
  if(kind==='resetInputs')return true;
  if(kind==='privacyTyping')return state.blocked&&state.closeEyes;
  if(!state.blocked)return true;
  if(kind==='keyDown'||kind==='keyUp')return false;
  return state.closeEyes;
}
export function samePrivacyPresentation(a:PrivacyPresentation,b:PrivacyPresentation):boolean{
  return a.blocked===b.blocked&&a.closeEyes===b.closeEyes;
}

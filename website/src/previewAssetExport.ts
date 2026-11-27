/** 只供維護者預產網站圖片；正式網站不匯入此模組。 */
import {TapPetEngine} from '../../src/catEngine';
import type {TapPetEngine3D} from '../../src/catEngine3d';
import {STANDARD_PREVIEW_STATES as PREVIEW_STATES,type PreviewStateId} from '../../src/previewStates';
import {BUILTIN_WEB_CATS} from './builtinCats';
import {previewKey,previewVersion} from './webPreviewCache';
export {previewVersion};
export function previewAssetList(all=false){
  return (['2d','3d'] as const).flatMap(mode=>BUILTIN_WEB_CATS.flatMap(skin=>[
    {key:previewKey('avatar',mode,skin.id),kind:'avatar' as const,mode,skin:skin.id,state:'idle' as PreviewStateId},
    ...PREVIEW_STATES.filter(s=>all||s.id==='idle').map(s=>({key:previewKey('state',mode,skin.id,s.id),kind:'state' as const,mode,skin:skin.id,state:s.id})),
  ]));
}
type Job=ReturnType<typeof previewAssetList>[number];
let engine3d:TapPetEngine3D|null=null,canvas2d:HTMLCanvasElement|null=null,canvas3d:HTMLCanvasElement|null=null;
function makeCanvas(){
  const canvas=document.createElement('canvas');
  canvas.style.cssText='position:fixed;left:-9999px;top:0;width:380px;height:390px;pointer-events:none';
  document.body.append(canvas);return canvas;
}
export async function exportPreviewAsset(job:Job):Promise<string>{
  const skin=BUILTIN_WEB_CATS.find(s=>s.id===job.skin);if(!skin)throw Error('未知外觀 '+job.skin);
  let data:string;
  if(job.mode==='3d'){
    if(!engine3d){const {TapPetEngine3D}=await import('../../src/catEngine3d');canvas3d=makeCanvas();engine3d=new TapPetEngine3D(canvas3d,{embedded:true});}
    data=job.kind==='avatar'?engine3d.captureHeadAvatar(skin):engine3d.captureStatePreview(skin,job.state,'image/webp');
  }else{
    canvas2d??=makeCanvas();
    const engine=new TapPetEngine(canvas2d,{embedded:true,snapshot:true});engine.setCatAppearance(skin.id,skin);engine.setKeyboardConfig('laptop','cat');
    if(job.kind==='avatar')data=engine.captureHeadAvatar();
    else{engine.renderStatePreview(job.state);data=canvas2d.toDataURL('image/webp',.86);}
  }
  const expected=job.kind==='avatar'?'data:image/png;base64,':'data:image/webp;base64,';
  if(!data.startsWith(expected))throw Error('預產圖格式不符 '+job.key);
  const image=new Image();image.src=data;await image.decode();
  if(job.kind==='avatar'&&(image.naturalWidth!==192||image.naturalHeight!==192))throw Error('頭像尺寸錯誤 '+job.key);
  const check=document.createElement('canvas');check.width=image.width;check.height=image.height;
  const ctx=check.getContext('2d')!;ctx.drawImage(image,0,0);
  const pixels=ctx.getImageData(0,0,check.width,check.height).data;
  let visible=0;for(let i=3;i<pixels.length;i+=4)if(pixels[i]>20)visible++;
  if(visible<500)throw Error('預產圖片空白 '+job.key);
  return data;
}
export function disposePreviewAssets(){
  engine3d?.dispose();engine3d=null;canvas3d?.remove();canvas3d=null;canvas2d?.remove();canvas2d=null;
}

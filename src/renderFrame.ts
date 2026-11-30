import type {KeyboardLayoutId} from './keyboardLayout';

/** 2.5D 的既有邏輯畫布與鍵盤尺寸，是兩種引擎共同的顯示基準。 */
const LAYOUTS={
  laptop:{width:420,height:440,kbX:241,kbY:370,kbW:306,kbH:90},
  '108':{width:540,height:456,kbX:290,kbY:374,kbW:398,kbH:96},
} as const;
export function renderLayout(layout:KeyboardLayoutId){return LAYOUTS[layout==='108'?'108':'laptop'];}

export function clampRenderScale(scale:number):number{
  return Math.max(.2,Math.min(1.5,Number.isFinite(scale)?scale:1));
}

/** 兩種引擎共用畫布 CSS 尺寸；桌面版維持原生視窗右下角基準。 */
export function renderViewport(canvas:HTMLCanvasElement,embedded:boolean){
  const w=Math.max(1,embedded?(canvas.clientWidth||420):window.innerWidth);
  const h=Math.max(1,embedded?(canvas.clientHeight||440):window.innerHeight);
  return {w,h};
}

/** 原 Canvas 透視數學，抽成共用資料來源；不更改 2.5D 造型或鍵位。 */
export function deskProjection(layout:KeyboardLayoutId,kbW:number=renderLayout(layout).kbW,kbH:number=renderLayout(layout).kbH){
  const pitch=27*Math.PI/180,sin=Math.sin(pitch),cos=Math.cos(pitch),focal=820;
  const halfDepth=layout==='108'?69:63,wallHeight=layout==='108'?8:6;
  const nearScale=focal/(focal-halfDepth*cos-wallHeight*sin);
  const halfWidth=(kbW*1.035/2+4)/nearScale;
  const farScale=focal/(focal+halfDepth*cos-wallHeight*sin);
  const rearY=-kbH/2-3;
  const originY=rearY-(-halfDepth*sin-wallHeight*cos)*farScale;
  return {sin,cos,focal,halfDepth,halfWidth,wallHeight,originY};
}
type DeskProjection=ReturnType<typeof deskProjection>;
export function projectDesk(x:number,depth:number,height:number,camera:DeskProjection){
  const k=camera.focal/(camera.focal-depth*camera.cos-height*camera.sin);
  return {x:x*k,y:camera.originY+(depth*camera.sin-height*camera.cos)*k};
}
function logicalKeyboardReference(layout:KeyboardLayoutId){
  const m=renderLayout(layout),c=deskProjection(layout);
  const left=projectDesk(-c.halfWidth,c.halfDepth,c.wallHeight,c);
  const right=projectDesk(c.halfWidth,c.halfDepth,c.wallHeight,c);
  const bottom=projectDesk(0,c.halfDepth,0,c);
  return {width:right.x-left.x,centerX:m.kbX+(left.x+right.x)/2,bottomY:m.kbY+bottom.y};
}
const REFERENCES={laptop:logicalKeyboardReference('laptop'),'108':logicalKeyboardReference('108')};

/**
 * width/height 與 pixelsPerCssPixel 必須使用相同單位。
 * Canvas 使用實際畫布像素；WebGL 相機使用 CSS 像素（比例為 1），不受 DPR 上限影響。
 * 完整保留原 2.5D 縮放曲線與桌面 / 嵌入定位。
 */
export function sharedRenderFrame(layout:KeyboardLayoutId,width:number,height:number,embedded:boolean,requestedScale:number,pixelsPerCssPixel=1){
  const m=renderLayout(layout),scale=clampRenderScale(requestedScale);
  const fit=Math.min(width/m.width,height/m.height);
  const effective=scale<=1?scale:1+(scale-1)*.30;
  const factor=embedded?fit*.86*effective:Math.min(fit,scale*pixelsPerCssPixel);
  const offsetX=(width-m.width*factor)*(embedded?.5:1);
  const offsetY=(height-m.height*factor)*(embedded?.52:1);
  const ref=REFERENCES[layout==='108'?'108':'laptop'];
  return {scale:factor,offsetX,offsetY,keyboardWidth:ref.width*factor,
    keyboardCenterX:offsetX+ref.centerX*factor,keyboardBottomY:offsetY+ref.bottomY*factor};
}

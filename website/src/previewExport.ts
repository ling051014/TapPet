import { TapPetEngine } from '../../src/catEngine';
import { STANDARD_PREVIEW_STATES as PREVIEW_STATES } from '../../src/previewStates';
export {PREVIEW_STATES,STANDARD_PREVIEW_STATES} from '../../src/previewStates';
export {IDLE_MOTIONS,PLAY_PREVIEWS,PROP_PREVIEWS} from '../../src/idleMotion';
export {KEY_REACTION_PREVIEWS,MUSIC_PREVIEWS} from '../../src/signalMotion';
import type {TapPetEngine3D} from '../../src/catEngine3d';
import { BUILTIN_WEB_CATS } from './builtinCats';

// 供 Chromium 回歸驗證重用實際桌寵與鍵位投影邏輯。
export { TapPetEngine } from '../../src/catEngine';
export { getKeyboardLayout, normalizeKeyboardLayoutId, resolveKeyByVk, formatBubbleForVk, ZHUYIN_STANDARD_KEYS } from '../../src/keyboardLayout';

/**
 * README 專用的「獨立圖片素材」，完全不截取網站或 HTML 元素。
 * 與正式桌寵共用 TapPetEngine Canvas 畫法；每款貓產生一張 JPG。
 * 格數與高度直接讀取 PREVIEW_STATES，新增/刪除狀態不須修改排版常數。
 */
const COLS = 3;
const CELL_W = 480;
const CELL_H = 420;
const BACKGROUND = '#e9ecea'; // 統一淺灰，不使用深色背景
const SEPARATOR = '#cbd1ce';

export function exportPreviewSheet(skinId: string): {
  dataUrl: string;
  width: number;
  height: number;
  count: number;
} {
  const skin = BUILTIN_WEB_CATS.find(cat => cat.id === skinId);
  if (!skin) throw new Error(`找不到桌寵外觀：${skinId}`);

  const rows = Math.ceil(PREVIEW_STATES.length / COLS);
  const width = CELL_W * COLS;
  const height = CELL_H * rows;
  const sheet = document.createElement('canvas');
  sheet.width = width;
  sheet.height = height;
  const ctx = sheet.getContext('2d', { alpha: false });
  if (!ctx) throw new Error('無法建立桌寵預覽畫布');

  ctx.fillStyle = BACKGROUND;
  ctx.fillRect(0, 0, width, height);

  PREVIEW_STATES.forEach((state, index) => {
    const x = (index % COLS) * CELL_W;
    const y = Math.floor(index / COLS) * CELL_H;

    // 渲染單隻貓的獨立透明 Canvas，與網站容器完全無關。
    const pose = document.createElement('canvas');
    pose.width = 420;
    pose.height = 440;
    const engine = new TapPetEngine(pose, { embedded: true, snapshot: true });
    engine.setCatAppearance(skin.id, skin);
    engine.setKeyboardConfig('laptop', 'cat');
    engine.renderStatePreview(state.id);

    const destH = 378;
    const destW = destH * 420 / 440;
    const destX = x + (CELL_W - destW) / 2;
    const destY = y + 38;
    ctx.drawImage(pose, destX, destY, destW, destH);

    // 淺色標籤、清晰繁體中文；無網頁卡片、按鈕或導覽介面。
    const label = `${index + 1}. ${state.name}`;
    ctx.font = '700 18px "Noto Sans CJK TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif';
    const textW = Math.ceil(ctx.measureText(label).width);
    const tagW = Math.min(CELL_W - 20, textW + 26);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x + 10, y + 10, tagW, 31);
    ctx.fillStyle = '#24292b';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, x + 22, y + 26);
  });

  ctx.fillStyle = SEPARATOR;
  for (let x = CELL_W; x < width; x += CELL_W) {
    ctx.fillRect(x - 1, 0, 2, height);
  }
  for (let y = CELL_H; y < height; y += CELL_H) {
    ctx.fillRect(0, y - 1, width, 2);
  }

  const dataUrl = sheet.toDataURL('image/jpeg', 0.93);
  if (!dataUrl.startsWith('data:image/jpeg;base64,')) throw new Error('JPEG 產生失敗');
  return { dataUrl, width, height, count: PREVIEW_STATES.length };
}

export { RendererHost } from '../../src/rendererHost';

export { KEYBOARD_PRESETS, KEYBOARD_COLOR_FIELDS, keyboardCapColor, normalizeKeyboardColors, mouseTheme } from '../../src/keyboardColors';

/** README 專用 3D 真實引擎 JPG；所有品種共用一個離屏 WebGL context。 */
let sheet3d:TapPetEngine3D|null=null;
export async function exportPreviewSheet3D(skinId:string){
  const skin=BUILTIN_WEB_CATS.find(cat=>cat.id===skinId);
  if(!skin)throw new Error('找不到桌寵外觀：'+skinId);
  const states=PREVIEW_STATES,rows=Math.ceil(states.length/COLS);
  const sheet=document.createElement('canvas');sheet.width=CELL_W*COLS;sheet.height=CELL_H*rows;
  const ctx=sheet.getContext('2d',{alpha:false});if(!ctx)throw new Error('無法建立 3D 圖鑑畫布');
  ctx.fillStyle=BACKGROUND;ctx.fillRect(0,0,sheet.width,sheet.height);
  if(!sheet3d){
    const {TapPetEngine3D}=await import('../../src/catEngine3d');
    const pose=document.createElement('canvas');
    pose.style.cssText='position:fixed;left:-9999px;top:0;width:420px;height:440px;pointer-events:none';
    document.body.append(pose);sheet3d=new TapPetEngine3D(pose,{embedded:true});
  }
  for(const [index,state] of states.entries()){
    const x=(index%COLS)*CELL_W,y=Math.floor(index/COLS)*CELL_H;
    const data=sheet3d.captureStatePreview(skin,state.id,'image/png');
    const img=new Image();img.src=data;await img.decode();
    const destH=378,destW=destH*420/440;
    ctx.drawImage(img,x+(CELL_W-destW)/2,y+38,destW,destH);
    const label=(index+1)+'. '+state.name;
    ctx.font='700 18px "Noto Sans CJK TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif';
    ctx.fillStyle='#ffffff';ctx.fillRect(x+10,y+10,Math.min(CELL_W-20,Math.ceil(ctx.measureText(label).width)+26),31);
    ctx.fillStyle='#24292b';ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillText(label,x+22,y+26);
  }
  ctx.fillStyle=SEPARATOR;
  for(let x=CELL_W;x<sheet.width;x+=CELL_W)ctx.fillRect(x-1,0,2,sheet.height);
  for(let y=CELL_H;y<sheet.height;y+=CELL_H)ctx.fillRect(0,y-1,sheet.width,2);
  const dataUrl=sheet.toDataURL('image/jpeg',.93);
  if(!dataUrl.startsWith('data:image/jpeg;base64,'))throw new Error('3D JPEG 產生失敗');
  return {dataUrl,width:sheet.width,height:sheet.height,count:states.length};
}

export {LIFE_PREVIEWS} from '../../src/lifeMotion';
export {INPUT_PREVIEWS} from '../../src/inputScenarios';

export {SOCIAL_PREVIEWS} from '../../src/socialMotion';

export {sampleAppearance,sampleHandover,handoverTiming,APPEARANCE_REST} from '../../src/appearanceMotion.js';
export {sleepTail,SLEEP_POSTURES,sleepFrame,sleepProject} from '../../src/sleepPosture.js';
export {traceHandoverHead2D,traceHandoverOutline2D} from '../../src/handoverShape2d.js';

export {handoverTorso3D} from '../../src/handoverForm.js';

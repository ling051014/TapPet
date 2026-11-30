/**
 * 單一權威狀態清單：README 獨立 JPG、網站展示及引擎預覽共用。
 * 新增已實作互動時，請在此登錄並於 TapPetEngine.renderStatePreview 補上對應模擬。
 * 圖片產生器會依清單長度計算排版，絕不寫死「六態」或「九態」。
 */
import {IDLE_MOTIONS,PLAY_PREVIEWS,PROP_PREVIEWS} from './idleMotion';
import {KEY_REACTION_PREVIEWS,MUSIC_PREVIEWS} from './signalMotion';
import {LIFE_PREVIEWS} from './lifeMotion';
import {SOCIAL_PREVIEWS} from './socialMotion';
import {INPUT_PREVIEWS} from './inputScenarios';
import {SYSTEM_VISUAL_PREVIEWS} from './systemPreview';
import {SPATIAL_STATES,isSpatialId} from './spatialMotion.js';
export const PREVIEW_STATES = [
  ...SYSTEM_VISUAL_PREVIEWS,
  ...SPATIAL_STATES,
  { id: 'idle', name: '待機', detail: '自然呼吸與坐姿' },
  { id: 'look-up', name: '左上追視', detail: '頭部、耳朵、眼睛與鬍鬚視差' },
  { id: 'look-down', name: '右下追視', detail: '頭部、耳朵、眼睛與鬍鬚視差' },
  { id: 'typing', name: '打字', detail: '前爪敲擊、身體節奏及鍵帽' },
  { id: 'two-keys', name: '雙鍵齊按', detail: '雙前爪各自維持按鍵' },
  { id: 'four-keys', name: '四鍵齊按', detail: '雙前爪、後腳及自訂尾巴鍵分工' },
  { id: 'key-hold', name: '長按', detail: '維持鍵帽按壓及爪落點' },
  { id: 'key-repeat', name: '按住重複', detail: '重複通知不額外累積手速或煩躁' },
  { id: 'three-keys', name: '三鍵齊按', detail: '雙前爪與第三隻後腳分工' },
  { id: 'tail-key', name: '尾巴按鍵', detail: '僅尾巴所在側最外緣鍵帽；保留雙前爪及後腳分工' },
  { id: 'combo', name: '鍵鼠並用', detail: '滑鼠與鍵盤同時操作' },
  { id: 'hunt', name: '捕獵', detail: '大圓瞳、伏身與甩尾' },
  { id: 'mouse-left', name: '滑鼠左鍵', detail: '左鍵獨立高亮及按壓' },
  { id: 'mouse-right', name: '滑鼠右鍵', detail: '右鍵獨立高亮及按壓' },
  { id: 'mouse-both', name: '滑鼠左右鍵齊按', detail: '左右鍵同時按住及各自釋放' },
  { id: 'mouse-middle', name: '滑鼠中鍵', detail: '中鍵獨立高亮及按壓' },
  { id: 'mouse-wheel', name: '滑鼠滾輪', detail: '滾輪觸發回饋' },
  { id: 'pet-head', name: '摸頭', detail: '閉眼、呼嚕及微光' },
  { id: 'pet-back', name: '摸背', detail: '半瞇眼及微光' },
  { id: 'sleep', name: '閒置睡眠', detail: '臉埋向收起的雙爪、背部高於頭頂、閉眼及浮動 Z' },
  { id: 'privacy', name: '密碼防窺', detail: '閉眼與遮蔽鍵帽' },
  ...IDLE_MOTIONS.map(({id,name,detail})=>({id,name,detail})),
  ...LIFE_PREVIEWS,
  ...INPUT_PREVIEWS,
  ...PLAY_PREVIEWS.map(({id,name,detail})=>({id,name,detail})),
  ...PROP_PREVIEWS.map(({id,name,detail})=>({id,name,detail})),
  ...KEY_REACTION_PREVIEWS,
  ...MUSIC_PREVIEWS,
  ...SOCIAL_PREVIEWS.map(({id,name,detail})=>({id,name,detail})),
] as const;

export type PreviewStateId = (typeof PREVIEW_STATES)[number]['id'];

/** 舊型別 / 匯入名稱只保留同一份清單的別名，禁止分流。 */
export const PREVIEW_STATES_3D=PREVIEW_STATES;
export type PreviewState3DId=PreviewStateId;

/** Public gallery and published artwork exclude research-only spatial prototypes. */
export const STANDARD_PREVIEW_STATES=PREVIEW_STATES.filter(s=>!isSpatialId(s.id));

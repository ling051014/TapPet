export type KeyboardLayoutId = 'laptop' | '108';

// 舊版 65% 儲存值遷移至筆電鍵盤；全108鍵保留使用者原選擇。
export function normalizeKeyboardLayoutId(raw: unknown): KeyboardLayoutId {
  return raw === '108' ? '108' : 'laptop';
}
export type BubbleInputMode = 'auto' | 'english' | 'zhuyin';

// 台灣標準大千式注音鍵位；僅影響氣泡文字，不影響實體鍵帽或動畫。
// 數字鍵盤的 VK_NUMPAD0～9 不在此表中，因此不會誤轉成聲母／韻母。
export const ZHUYIN_STANDARD_KEYS: Readonly<Record<number, string>> = Object.freeze({
  0x31: 'ㄅ', 0x32: 'ㄉ', 0x33: 'ˇ', 0x34: 'ˋ', 0x35: 'ㄓ',
  0x36: 'ˊ', 0x37: '˙', 0x38: 'ㄚ', 0x39: 'ㄞ', 0x30: 'ㄢ', 0xbd: 'ㄦ',
  0x51: 'ㄆ', 0x57: 'ㄊ', 0x45: 'ㄍ', 0x52: 'ㄐ', 0x54: 'ㄔ',
  0x59: 'ㄗ', 0x55: 'ㄧ', 0x49: 'ㄛ', 0x4f: 'ㄟ', 0x50: 'ㄣ',
  0x41: 'ㄇ', 0x53: 'ㄋ', 0x44: 'ㄎ', 0x46: 'ㄑ', 0x47: 'ㄕ',
  0x48: 'ㄘ', 0x4a: 'ㄨ', 0x4b: 'ㄜ', 0x4c: 'ㄠ', 0xba: 'ㄤ',
  0x5a: 'ㄈ', 0x58: 'ㄌ', 0x43: 'ㄏ', 0x56: 'ㄒ', 0x42: 'ㄖ',
  0x4e: 'ㄙ', 0x4d: 'ㄩ', 0xbc: 'ㄝ', 0xbe: 'ㄡ', 0xbf: 'ㄥ',
});

export interface KeySpec {
  id: string;
  label: string;
  bubble: string;
  row: number;
  rowY?: number; // 以鍵位單位表示的精確垂直列位置（預設使用 row）
  rowSpan?: number; // 以鍵位單位表示的垂直跨列數（預設 1；數字鍵盤的 + 和 Enter 為 2）
  uStart: number; // 水平鍵位單位的起始欄位置
  uWidth: number; // 以標準 1U 鍵位為單位的寬度
  vkCodes: number[];
}

export interface KeyboardLayoutDef {
  id: KeyboardLayoutId;
  totalUnits: number;
  totalRows: number;
  keys: KeySpec[];
}

export const VK_NUMPAD_ENTER = 0x10d;

// 標準 ANSI 全尺寸 108 鍵機械鍵盤（22.7U × 6.25 列；20 + 21 + 21 + 16 + 17 + 13 = 108 鍵）
const NAV_X = 15.35;
const NUM_X = 18.7;

export const KEYBOARD_KEYS_108: KeySpec[] = [
  // 第 0 列（rowY=0）：Esc、F1～F12、列印畫面／捲動鎖定／暫停，以及數字鍵盤上方 4 顆多媒體／功能鍵（20 鍵）
  { id: 'esc', label: 'Esc', bubble: 'Esc', row: 0, rowY: 0, uStart: 0, uWidth: 1, vkCodes: [0x1b] },
  { id: 'f1', label: 'F1', bubble: 'F1', row: 0, rowY: 0, uStart: 2, uWidth: 1, vkCodes: [0x70] },
  { id: 'f2', label: 'F2', bubble: 'F2', row: 0, rowY: 0, uStart: 3, uWidth: 1, vkCodes: [0x71] },
  { id: 'f3', label: 'F3', bubble: 'F3', row: 0, rowY: 0, uStart: 4, uWidth: 1, vkCodes: [0x72] },
  { id: 'f4', label: 'F4', bubble: 'F4', row: 0, rowY: 0, uStart: 5, uWidth: 1, vkCodes: [0x73] },
  { id: 'f5', label: 'F5', bubble: 'F5', row: 0, rowY: 0, uStart: 6.5, uWidth: 1, vkCodes: [0x74] },
  { id: 'f6', label: 'F6', bubble: 'F6', row: 0, rowY: 0, uStart: 7.5, uWidth: 1, vkCodes: [0x75] },
  { id: 'f7', label: 'F7', bubble: 'F7', row: 0, rowY: 0, uStart: 8.5, uWidth: 1, vkCodes: [0x76] },
  { id: 'f8', label: 'F8', bubble: 'F8', row: 0, rowY: 0, uStart: 9.5, uWidth: 1, vkCodes: [0x77] },
  { id: 'f9', label: 'F9', bubble: 'F9', row: 0, rowY: 0, uStart: 11, uWidth: 1, vkCodes: [0x78] },
  { id: 'f10', label: 'F10', bubble: 'F10', row: 0, rowY: 0, uStart: 12, uWidth: 1, vkCodes: [0x79] },
  { id: 'f11', label: 'F11', bubble: 'F11', row: 0, rowY: 0, uStart: 13, uWidth: 1, vkCodes: [0x7a] },
  { id: 'f12', label: 'F12', bubble: 'F12', row: 0, rowY: 0, uStart: 14, uWidth: 1, vkCodes: [0x7b] },
  { id: 'prt', label: 'PrtSc', bubble: 'PrtSc', row: 0, rowY: 0, uStart: NAV_X, uWidth: 1, vkCodes: [0x2c] },
  { id: 'scr', label: 'ScrLk', bubble: 'ScrLk', row: 0, rowY: 0, uStart: NAV_X + 1, uWidth: 1, vkCodes: [0x91] },
  { id: 'pau', label: 'Pause', bubble: 'Pause', row: 0, rowY: 0, uStart: NAV_X + 2, uWidth: 1, vkCodes: [0x13] },
  { id: 'm_mute', label: 'M1', bubble: 'Mute', row: 0, rowY: 0, uStart: NUM_X, uWidth: 1, vkCodes: [0xad] },
  { id: 'm_vdown', label: 'M2', bubble: 'Vol-', row: 0, rowY: 0, uStart: NUM_X + 1, uWidth: 1, vkCodes: [0xae] },
  { id: 'm_vup', label: 'M3', bubble: 'Vol+', row: 0, rowY: 0, uStart: NUM_X + 2, uWidth: 1, vkCodes: [0xaf] },
  { id: 'm_calc', label: 'M4', bubble: 'Calc', row: 0, rowY: 0, uStart: NUM_X + 3, uWidth: 1, vkCodes: [0xb7, 0xb3] },

  // 第 1 列（rowY=1.25）：`、1～0、-、=、退格鍵｜Insert、Home、PageUp｜Num、/、*、-（21 鍵）
  { id: 'grave', label: '`', bubble: '`', row: 1, rowY: 1.25, uStart: 0, uWidth: 1, vkCodes: [0xc0] },
  { id: '1', label: '1', bubble: '1', row: 1, rowY: 1.25, uStart: 1, uWidth: 1, vkCodes: [0x31] },
  { id: '2', label: '2', bubble: '2', row: 1, rowY: 1.25, uStart: 2, uWidth: 1, vkCodes: [0x32] },
  { id: '3', label: '3', bubble: '3', row: 1, rowY: 1.25, uStart: 3, uWidth: 1, vkCodes: [0x33] },
  { id: '4', label: '4', bubble: '4', row: 1, rowY: 1.25, uStart: 4, uWidth: 1, vkCodes: [0x34] },
  { id: '5', label: '5', bubble: '5', row: 1, rowY: 1.25, uStart: 5, uWidth: 1, vkCodes: [0x35] },
  { id: '6', label: '6', bubble: '6', row: 1, rowY: 1.25, uStart: 6, uWidth: 1, vkCodes: [0x36] },
  { id: '7', label: '7', bubble: '7', row: 1, rowY: 1.25, uStart: 7, uWidth: 1, vkCodes: [0x37] },
  { id: '8', label: '8', bubble: '8', row: 1, rowY: 1.25, uStart: 8, uWidth: 1, vkCodes: [0x38] },
  { id: '9', label: '9', bubble: '9', row: 1, rowY: 1.25, uStart: 9, uWidth: 1, vkCodes: [0x39] },
  { id: '0', label: '0', bubble: '0', row: 1, rowY: 1.25, uStart: 10, uWidth: 1, vkCodes: [0x30] },
  { id: 'minus', label: '-', bubble: '-', row: 1, rowY: 1.25, uStart: 11, uWidth: 1, vkCodes: [0xbd] },
  { id: 'equal', label: '=', bubble: '=', row: 1, rowY: 1.25, uStart: 12, uWidth: 1, vkCodes: [0xbb] },
  { id: 'bs', label: 'Backspace', bubble: 'Backspace', row: 1, rowY: 1.25, uStart: 13, uWidth: 2, vkCodes: [0x08] },
  { id: 'ins', label: 'Ins', bubble: 'Ins', row: 1, rowY: 1.25, uStart: NAV_X, uWidth: 1, vkCodes: [0x2d] },
  { id: 'home', label: 'Home', bubble: 'Home', row: 1, rowY: 1.25, uStart: NAV_X + 1, uWidth: 1, vkCodes: [0x24] },
  { id: 'pgup', label: 'PgUp', bubble: 'PgUp', row: 1, rowY: 1.25, uStart: NAV_X + 2, uWidth: 1, vkCodes: [0x21] },
  { id: 'numlk', label: 'Num Lock', bubble: 'Num Lock', row: 1, rowY: 1.25, uStart: NUM_X, uWidth: 1, vkCodes: [0x90] },
  { id: 'np_div', label: '/', bubble: 'Num/', row: 1, rowY: 1.25, uStart: NUM_X + 1, uWidth: 1, vkCodes: [0x6f] },
  { id: 'np_mul', label: '*', bubble: 'Num*', row: 1, rowY: 1.25, uStart: NUM_X + 2, uWidth: 1, vkCodes: [0x6a] },
  { id: 'np_sub', label: '-', bubble: 'Num-', row: 1, rowY: 1.25, uStart: NUM_X + 3, uWidth: 1, vkCodes: [0x6d] },

  // 第 2 列（rowY=2.25）：Tab、Q～P、[、]、\｜Delete、End、PageDown｜7、8、9、跨 2U 的 +（21 鍵）
  { id: 'tab', label: 'Tab', bubble: 'Tab', row: 2, rowY: 2.25, uStart: 0, uWidth: 1.5, vkCodes: [0x09] },
  { id: 'q', label: 'Q', bubble: 'Q', row: 2, rowY: 2.25, uStart: 1.5, uWidth: 1, vkCodes: [0x51] },
  { id: 'w', label: 'W', bubble: 'W', row: 2, rowY: 2.25, uStart: 2.5, uWidth: 1, vkCodes: [0x57] },
  { id: 'e', label: 'E', bubble: 'E', row: 2, rowY: 2.25, uStart: 3.5, uWidth: 1, vkCodes: [0x45] },
  { id: 'r', label: 'R', bubble: 'R', row: 2, rowY: 2.25, uStart: 4.5, uWidth: 1, vkCodes: [0x52] },
  { id: 't', label: 'T', bubble: 'T', row: 2, rowY: 2.25, uStart: 5.5, uWidth: 1, vkCodes: [0x54] },
  { id: 'y', label: 'Y', bubble: 'Y', row: 2, rowY: 2.25, uStart: 6.5, uWidth: 1, vkCodes: [0x59] },
  { id: 'u', label: 'U', bubble: 'U', row: 2, rowY: 2.25, uStart: 7.5, uWidth: 1, vkCodes: [0x55] },
  { id: 'i', label: 'I', bubble: 'I', row: 2, rowY: 2.25, uStart: 8.5, uWidth: 1, vkCodes: [0x49] },
  { id: 'o', label: 'O', bubble: 'O', row: 2, rowY: 2.25, uStart: 9.5, uWidth: 1, vkCodes: [0x4f] },
  { id: 'p', label: 'P', bubble: 'P', row: 2, rowY: 2.25, uStart: 10.5, uWidth: 1, vkCodes: [0x50] },
  { id: 'lb', label: '[', bubble: '[', row: 2, rowY: 2.25, uStart: 11.5, uWidth: 1, vkCodes: [0xdb] },
  { id: 'rb', label: ']', bubble: ']', row: 2, rowY: 2.25, uStart: 12.5, uWidth: 1, vkCodes: [0xdd] },
  { id: 'bslash', label: '\\', bubble: '\\', row: 2, rowY: 2.25, uStart: 13.5, uWidth: 1.5, vkCodes: [0xdc] },
  { id: 'del', label: 'Del', bubble: 'Del', row: 2, rowY: 2.25, uStart: NAV_X, uWidth: 1, vkCodes: [0x2e] },
  { id: 'end', label: 'End', bubble: 'End', row: 2, rowY: 2.25, uStart: NAV_X + 1, uWidth: 1, vkCodes: [0x23] },
  { id: 'pgdn', label: 'PgDn', bubble: 'PgDn', row: 2, rowY: 2.25, uStart: NAV_X + 2, uWidth: 1, vkCodes: [0x22] },
  { id: 'np_7', label: '7', bubble: 'Num7', row: 2, rowY: 2.25, uStart: NUM_X, uWidth: 1, vkCodes: [0x67] },
  { id: 'np_8', label: '8', bubble: 'Num8', row: 2, rowY: 2.25, uStart: NUM_X + 1, uWidth: 1, vkCodes: [0x68] },
  { id: 'np_9', label: '9', bubble: 'Num9', row: 2, rowY: 2.25, uStart: NUM_X + 2, uWidth: 1, vkCodes: [0x69] },
  { id: 'np_add', label: '+', bubble: 'Num+', row: 2, rowY: 2.25, rowSpan: 2, uStart: NUM_X + 3, uWidth: 1, vkCodes: [0x6b] },

  // 第 3 列（rowY=3.25）：Caps、A～L、;、'、Enter｜導覽區間隔｜4、5、6（16 鍵）
  { id: 'caps', label: 'Caps Lock', bubble: 'Caps Lock', row: 3, rowY: 3.25, uStart: 0, uWidth: 1.75, vkCodes: [0x14] },
  { id: 'a', label: 'A', bubble: 'A', row: 3, rowY: 3.25, uStart: 1.75, uWidth: 1, vkCodes: [0x41] },
  { id: 's', label: 'S', bubble: 'S', row: 3, rowY: 3.25, uStart: 2.75, uWidth: 1, vkCodes: [0x53] },
  { id: 'd', label: 'D', bubble: 'D', row: 3, rowY: 3.25, uStart: 3.75, uWidth: 1, vkCodes: [0x44] },
  { id: 'f', label: 'F', bubble: 'F', row: 3, rowY: 3.25, uStart: 4.75, uWidth: 1, vkCodes: [0x46] },
  { id: 'g', label: 'G', bubble: 'G', row: 3, rowY: 3.25, uStart: 5.75, uWidth: 1, vkCodes: [0x47] },
  { id: 'h', label: 'H', bubble: 'H', row: 3, rowY: 3.25, uStart: 6.75, uWidth: 1, vkCodes: [0x48] },
  { id: 'j', label: 'J', bubble: 'J', row: 3, rowY: 3.25, uStart: 7.75, uWidth: 1, vkCodes: [0x4a] },
  { id: 'k', label: 'K', bubble: 'K', row: 3, rowY: 3.25, uStart: 8.75, uWidth: 1, vkCodes: [0x4b] },
  { id: 'l', label: 'L', bubble: 'L', row: 3, rowY: 3.25, uStart: 9.75, uWidth: 1, vkCodes: [0x4c] },
  { id: 'semi', label: ';', bubble: ';', row: 3, rowY: 3.25, uStart: 10.75, uWidth: 1, vkCodes: [0xba] },
  { id: 'quote', label: "'", bubble: "'", row: 3, rowY: 3.25, uStart: 11.75, uWidth: 1, vkCodes: [0xde] },
  { id: 'enter', label: 'Enter', bubble: 'Enter', row: 3, rowY: 3.25, uStart: 12.75, uWidth: 2.25, vkCodes: [0x0d] },
  { id: 'np_4', label: '4', bubble: 'Num4', row: 3, rowY: 3.25, uStart: NUM_X, uWidth: 1, vkCodes: [0x64] },
  { id: 'np_5', label: '5', bubble: 'Num5', row: 3, rowY: 3.25, uStart: NUM_X + 1, uWidth: 1, vkCodes: [0x65] },
  { id: 'np_6', label: '6', bubble: 'Num6', row: 3, rowY: 3.25, uStart: NUM_X + 2, uWidth: 1, vkCodes: [0x66] },

  // 第 4 列（rowY=4.25）：左 Shift、Z～M、逗號、句點、斜線、橘色右 Shift｜上方向鍵｜1、2、3、跨 2U 的橘色數字 Enter（17 鍵）
  { id: 'lshift', label: 'Shift', bubble: 'Shift', row: 4, rowY: 4.25, uStart: 0, uWidth: 2.25, vkCodes: [0xa0, 0x10] },
  { id: 'z', label: 'Z', bubble: 'Z', row: 4, rowY: 4.25, uStart: 2.25, uWidth: 1, vkCodes: [0x5a] },
  { id: 'x', label: 'X', bubble: 'X', row: 4, rowY: 4.25, uStart: 3.25, uWidth: 1, vkCodes: [0x58] },
  { id: 'c', label: 'C', bubble: 'C', row: 4, rowY: 4.25, uStart: 4.25, uWidth: 1, vkCodes: [0x43] },
  { id: 'v', label: 'V', bubble: 'V', row: 4, rowY: 4.25, uStart: 5.25, uWidth: 1, vkCodes: [0x56] },
  { id: 'b', label: 'B', bubble: 'B', row: 4, rowY: 4.25, uStart: 6.25, uWidth: 1, vkCodes: [0x42] },
  { id: 'n', label: 'N', bubble: 'N', row: 4, rowY: 4.25, uStart: 7.25, uWidth: 1, vkCodes: [0x4e] },
  { id: 'm', label: 'M', bubble: 'M', row: 4, rowY: 4.25, uStart: 8.25, uWidth: 1, vkCodes: [0x4d] },
  { id: 'comma', label: ',', bubble: ',', row: 4, rowY: 4.25, uStart: 9.25, uWidth: 1, vkCodes: [0xbc] },
  { id: 'dot', label: '.', bubble: '.', row: 4, rowY: 4.25, uStart: 10.25, uWidth: 1, vkCodes: [0xbe] },
  { id: 'slash', label: '/', bubble: '/', row: 4, rowY: 4.25, uStart: 11.25, uWidth: 1, vkCodes: [0xbf] },
  { id: 'rshift', label: 'Shift', bubble: 'Shift', row: 4, rowY: 4.25, uStart: 12.25, uWidth: 2.75, vkCodes: [0xa1] },
  { id: 'up', label: '↑', bubble: '↑', row: 4, rowY: 4.25, uStart: NAV_X + 1, uWidth: 1, vkCodes: [0x26] },
  { id: 'np_1', label: '1', bubble: 'Num1', row: 4, rowY: 4.25, uStart: NUM_X, uWidth: 1, vkCodes: [0x61] },
  { id: 'np_2', label: '2', bubble: 'Num2', row: 4, rowY: 4.25, uStart: NUM_X + 1, uWidth: 1, vkCodes: [0x62] },
  { id: 'np_3', label: '3', bubble: 'Num3', row: 4, rowY: 4.25, uStart: NUM_X + 2, uWidth: 1, vkCodes: [0x63] },
  { id: 'np_ent', label: 'Enter', bubble: 'Num↵', row: 4, rowY: 4.25, rowSpan: 2, uStart: NUM_X + 3, uWidth: 1, vkCodes: [VK_NUMPAD_ENTER] },

  // 第 5 列（rowY=5.25）：Ctrl、Win、Alt、空白鍵、Alt、Win、Menu、Ctrl｜左、下、右方向鍵｜跨 2U 的 0、句點（13 鍵）
  { id: 'lctrl', label: 'Ctrl', bubble: 'Ctrl', row: 5, rowY: 5.25, uStart: 0, uWidth: 1.25, vkCodes: [0xa2, 0x11] },
  { id: 'lwin', label: 'Win', bubble: 'Win', row: 5, rowY: 5.25, uStart: 1.25, uWidth: 1.25, vkCodes: [0x5b] },
  { id: 'lalt', label: 'Alt', bubble: 'Alt', row: 5, rowY: 5.25, uStart: 2.5, uWidth: 1.25, vkCodes: [0xa4, 0x12] },
  { id: 'space', label: '␣', bubble: '␣', row: 5, rowY: 5.25, uStart: 3.75, uWidth: 6.25, vkCodes: [0x20] },
  { id: 'ralt', label: 'Alt', bubble: 'Alt', row: 5, rowY: 5.25, uStart: 10, uWidth: 1.25, vkCodes: [0xa5] },
  { id: 'rwin', label: 'Win', bubble: 'Win', row: 5, rowY: 5.25, uStart: 11.25, uWidth: 1.25, vkCodes: [0x5c] },
  { id: 'menu', label: '▤', bubble: 'Menu', row: 5, rowY: 5.25, uStart: 12.5, uWidth: 1.25, vkCodes: [0x5d] },
  { id: 'rctrl', label: 'Ctrl', bubble: 'Ctrl', row: 5, rowY: 5.25, uStart: 13.75, uWidth: 1.25, vkCodes: [0xa3] },
  { id: 'left', label: '←', bubble: '←', row: 5, rowY: 5.25, uStart: NAV_X, uWidth: 1, vkCodes: [0x25] },
  { id: 'down', label: '↓', bubble: '↓', row: 5, rowY: 5.25, uStart: NAV_X + 1, uWidth: 1, vkCodes: [0x28] },
  { id: 'right', label: '→', bubble: '→', row: 5, rowY: 5.25, uStart: NAV_X + 2, uWidth: 1, vkCodes: [0x27] },
  { id: 'np_0', label: '0', bubble: 'Num0', row: 5, rowY: 5.25, uStart: NUM_X, uWidth: 2, vkCodes: [0x60] },
  { id: 'np_dot', label: '.', bubble: 'Num.', row: 5, rowY: 5.25, uStart: NUM_X + 2, uWidth: 1, vkCodes: [0x6e] },
];

/**
 * MSI Katana 15 B13V 99 鍵筆電配置（美式 ANSI 參考，台灣版本標示可能不同）。
 * 官方照片：https://storage-asset.msi.com/global/picture/image/feature/nb/GF/Katana-15-A13V/photo15-5.png
 * 實機右側：https://cdn.mos.cms.futurecdn.net/biVrmaR8xjGmsbQw3NAzzn.jpg
 * 三欄數字區與主區幾乎相接，獨立七排較短數字鍵帽；倒 T 字方向鍵等大。
 * 不繪製筆電螢幕或觸控板。電源鍵及 Fn 保留實體外觀，不捏造作業系統事件。
 */
const LAPTOP_NUM_X=15.08;
const LAPTOP_NUM_U=.86;
const LAPTOP_ARROW_U=.92;
export const TOTAL_UNITS=LAPTOP_NUM_X+3*LAPTOP_NUM_U;
export const TOTAL_ROWS=5.85;
const FULL_BY_ID=new Map(KEYBOARD_KEYS_108.map(key=>[key.id,key]));
function laptopKey(id:string,row:number,rowY:number,uStart:number,uWidth:number,rowSpan=1):KeySpec {
  const key=FULL_BY_ID.get(id);
  if(!key)throw Error('無法建立筆電鍵位：'+id);
  return {...key,row,rowY,uStart,uWidth,rowSpan,vkCodes:[...key.vkCodes]};
}
const functionIds=['esc','f1','f2','f3','f4','f5','f6','f7','f8','f9','f10','f11','f12','prt','ins','del'];
const numKey=(id:string,row:number,y:number,col:number,width=1,height=.83)=>laptopKey(id,row,y,LAPTOP_NUM_X+col*LAPTOP_NUM_U,width*LAPTOP_NUM_U,height);

export const KEYBOARD_KEYS_LAPTOP:KeySpec[]=[
  ...functionIds.map((id,i)=>laptopKey(id,0,0,i*15/functionIds.length,15/functionIds.length,.70)),
  numKey('np_mul',0,0,0,1,.70),numKey('np_div',0,0,1,1,.70),
  {id:'power',label:'⏻',bubble:'Power',row:0,rowY:0,uStart:LAPTOP_NUM_X+2*LAPTOP_NUM_U,uWidth:LAPTOP_NUM_U,rowSpan:.70,vkCodes:[]},

  // 主要字母區依照片保留 ANSI 的列高與錯位，只有右 Shift 縮短以容納方向鍵。
  ...KEYBOARD_KEYS_108.filter(key=>key.row>=1&&key.row<=4&&key.uStart<15)
    .map(key=>laptopKey(key.id,key.row,key.row-.15,key.uStart,key.id==='rshift'?1.83:key.uWidth)),
  numKey('np_add',1,.85,0),numKey('np_sub',1,.85,1),numKey('numlk',1,.85,2),
  numKey('np_7',2,1.68,0),numKey('np_8',2,1.68,1),numKey('np_9',2,1.68,2),
  numKey('np_4',3,2.51,0),numKey('np_5',3,2.51,1),numKey('np_6',3,2.51,2),
  numKey('np_1',4,3.34,0),numKey('np_2',4,3.34,1),numKey('np_3',4,3.34,2),
  numKey('np_0',4,4.17,0,2,.68),numKey('np_dot',4,4.17,2,1,.68),
  numKey('np_ent',5,4.85,1,2,1),

  laptopKey('lctrl',5,4.85,0,1.5),laptopKey('lwin',5,4.85,1.5,1),
  laptopKey('lalt',5,4.85,2.5,1),laptopKey('space',5,4.85,3.5,5.2),
  laptopKey('ralt',5,4.85,8.7,1.2),
  {id:'intl_backslash',label:'\\',bubble:'\\',row:5,rowY:4.85,uStart:9.9,uWidth:1,vkCodes:[0xe2]},
  laptopKey('rctrl',5,4.85,10.9,1.1),
  {id:'fn',label:'Fn',bubble:'Fn',row:5,rowY:4.85,uStart:12,uWidth:1.16,vkCodes:[]},
  laptopKey('up',4,3.85,14.08,LAPTOP_ARROW_U),
  laptopKey('left',5,4.85,13.16,LAPTOP_ARROW_U),
  laptopKey('down',5,4.85,14.08,LAPTOP_ARROW_U),
  laptopKey('right',5,4.85,15,LAPTOP_ARROW_U),
];

export const KEYBOARD_KEYS = KEYBOARD_KEYS_LAPTOP;

export const KEYBOARD_LAYOUTS:Record<KeyboardLayoutId,KeyboardLayoutDef> = {
  laptop:{id:'laptop',totalUnits:TOTAL_UNITS,totalRows:TOTAL_ROWS,keys:KEYBOARD_KEYS_LAPTOP},
  '108':{id:'108',totalUnits:22.7,totalRows:6.25,keys:KEYBOARD_KEYS_108},
};

const vkLookups:Record<KeyboardLayoutId,Map<number,KeySpec>> = {
  laptop:new Map<number,KeySpec>(),
  '108':new Map<number,KeySpec>(),
};

for(const layoutId of ['laptop','108'] as const){
  for(const key of KEYBOARD_LAYOUTS[layoutId].keys){
    for(const vk of key.vkCodes)vkLookups[layoutId].set(vk,key);
  }
}

export function getKeyboardLayout(layoutId:KeyboardLayoutId|'65'):KeyboardLayoutDef {
  return KEYBOARD_LAYOUTS[normalizeKeyboardLayoutId(layoutId)];
}

export function resolveKeyByVk(vk:number,layoutId:KeyboardLayoutId|'65'='laptop'):KeySpec|null {
  const layout=normalizeKeyboardLayoutId(layoutId);
  const direct=vkLookups[layout].get(vk);
  if(direct)return direct;
  // 此筆電的導覽功能印於數字鍵上；沒有獨立 Home/End/PgUp/PgDn 鍵帽。
  if(layout==='laptop'){
    const secondary:Record<number,number>={0x24:0x67,0x23:0x61,0x21:0x69,0x22:0x63};
    if(secondary[vk])return vkLookups.laptop.get(secondary[vk])??null;
  }
  return null;
}

export function formatBubbleForVk(vk: number, fallbackSpec: KeySpec | null, useZhuyin = false): string {
  if (useZhuyin && ZHUYIN_STANDARD_KEYS[vk]) return ZHUYIN_STANDARD_KEYS[vk];
  if (vk === 0x24) return 'Home';
  if (vk === 0x23) return 'End';
  if (vk === 0x21) return 'PgUp';
  if (vk === 0x22) return 'PgDn';
  if (fallbackSpec?.bubble) return fallbackSpec.bubble;
  if (vk >= 0x70 && vk <= 0x7b) {
    return `F${vk - 0x6f}`;
  }
  if (vk === VK_NUMPAD_ENTER) return 'Num↵';
  if (vk === 0xc0) return '`';
  if (vk === 0x2e) return 'Del';
  if (vk === 0x24) return 'Home';
  if (vk === 0x23) return 'End';
  if (vk === 0x21) return 'PgUp';
  if (vk === 0x22) return 'PgDn';
  return '';
}

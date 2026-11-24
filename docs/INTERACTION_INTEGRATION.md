# KuroCat-TW 互動與動畫驗收紀錄

## 開發原則

主線：`ling051014/KuroCat-TW` 的 `main`，沒有新建開發分支。

互動以共用行為狀態機協調鍵鼠、前後腳、尾巴及表情。2D 與 3D 分開驗證，保持台灣鍵位、注音與各品種外觀一致。

## 已接入原始碼的行為

| 行為 | 主要程式 | 自動化驗證 |
|---|---|---|
| 持續按鍵狀態追蹤、放開即解除 | `src/interactionBehavior.ts` | 狀態機單元驗證通過 |
| 兩前爪依不同鍵位協調 | `chooseKeys()`、`coordinateHeldPaws()` | 三鍵情境與網頁畫面成功執行 |
| 同時按三鍵，後腳按第三鍵 | `chooseKeys()`、`drawHindFoot()` | 單元驗證與實際截圖 |
| 一手握滑鼠、一手打字，剩餘鍵由後腳協助 | `chooseKeys()`、`coordinateHeldPaws()` | 單元驗證與實際截圖 |
| 快速移動滑鼠時捕獵，瞳孔逐漸放大 | `mouseMove()`、`update()`、眼睛繪製 | 單元驗證與實際截圖 |
| 頭部偏航、俯仰及耳朵／眼睛／鬍鬚的球面視差 | `projectHeadSurface()` 與相關繪製 | 建置及實際網頁渲染；細節仍需人工視覺驗收 |
| 捕獵時壓低身體並加快尾巴擺動 | `spinePoint()`、`drawTail()` | 建置及網頁渲染 |
| 摸頭閉眼、摸背半瞇眼、呼嚕及微光 | `onWindowCursor()`、眼睛及光點繪製 | 建置通過；互動細節仍需人工驗收 |
| 閒置後閉眼睡覺及浮動 Z，操作時醒來 | `update()`、`drawSleepMarks()` | 睡眠／喚醒單元驗證通過；需補長時間實際畫面驗收 |
| 密碼模式清除暫存按鍵狀態 | `setPrivacyMode()` | 編譯通過；需桌面端密碼欄位實測 |
| 網頁預覽切換分頁後清空按鍵 | `website/src/main.ts` | 網頁端建置通過 |

## 不應提前宣稱完成的部分

- **Windows 遊戲內按鍵擷取與真實跨程式互動：尚未實機驗收。** 目前使用 Rust 原生輸入監聽；不能單靠網頁模擬證明各類 DirectX／Vulkan 遊戲的相容性。
- **macOS 實機：尚未驗收。** 使用 Tauri／Rust 鍵鼠監聽。
- **Linux 原生版：尚未列為正式支援。**
- **不同貓咪外觀、兩種鍵盤排列及視角：必須持續回歸。** 原始碼可建置不代表所有動作都符合視覺要求。

## 回歸驗證

GitHub Actions：[Verify KuroCat Interaction Integration](../.github/workflows/interaction-regression.yml)。

測試包含：TypeScript 與網頁版建置、立體鍵帽與透視繪製回歸、持續按鍵／三鍵後腳／鍵鼠同時操作／捕獵／頭部追蹤／睡眠及喚醒的狀態機檢查，以及 Chromium 真實渲染截圖。

**驗收原則：只將有實際測試證據的項目標記完成；其餘維持待驗證狀態。**

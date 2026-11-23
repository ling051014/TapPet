# KuroCat-TW 互動整合與驗收紀錄

## 整合原則

主線：`ling051014/KuroCat-TW` 的 `main`，沒有新建開發分支。

參考來源：[chanke17/KuroCat](https://github.com/chanke17/KuroCat) 的原生 C++／Swift 互動狀態、輸入協調與繪製演算法。來源採 MIT 授權，見 [第三方授權聲明](THIRD_PARTY_NOTICES.md)。

這次針對 KuroCat-TW 現有的 TypeScript／Canvas 重新實作**互動行為**，不是覆蓋來源專案的原生 C++／Swift 程式或搬移整個使用者介面。鍵盤透視、立體鍵帽、奶白色滑鼠、既有貓咪外觀、MCP 與原本的 Tauri／Rust 輸入監聽均保留。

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

- **Windows 遊戲內按鍵擷取與真實跨程式互動：尚未實機驗收。** 此次保留原本 Rust 輸入監聽，沒有將來源的 C++ Raw Input 引擎直接替換過來；不能單靠網頁模擬證明各類 DirectX／Vulkan 遊戲的相容性。
- **macOS 實機：尚未驗收。** 保留原本的 Tauri／Rust 鍵鼠來源。
- **大肥魚獨立圖片繪製器：保留原本的專用互動，不強行套用貓咪的第三隻腳與捕獵表情。**
- **Linux 原生版：沒有移植。** KuroCat-TW 目前仍以既有平台架構為主。
- **不同貓咪外觀、兩種鍵盤排列及視角：必須持續回歸。** 原始碼可建置不代表所有動作都符合視覺要求。

## 回歸驗證

GitHub Actions：[Verify KuroCat Interaction Integration](../.github/workflows/interaction-regression.yml)。

測試包含：TypeScript 與網頁版建置、原有立體鍵帽與透視繪製函式不被移除、持續按鍵／三鍵後腳／鍵鼠同時操作／捕獵／頭部追蹤／睡眠及喚醒的狀態機檢查，以及 Chromium 真實渲染截圖。

**驗收原則：只將有實際測試證據的項目標記完成；其餘維持待驗證狀態。**

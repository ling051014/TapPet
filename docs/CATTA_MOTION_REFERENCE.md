# Catta 角色整合與來源

來源：[Catta](https://github.com/heavenambulance123/Catta)、使用者提供的 Catta-v1.1-portable.zip（src/renderer/js/cat3d.js）。作者公開貼文說明專案免費開源，可自行利用專案檔案修改；公開儲存庫標示 MIT。ZIP 內較舊 README 仍要求再發布前聯繫作者，保留此差異及原始署名，不宣稱已取得額外商業或美術資產授權。

本輪以 Catta 原始角色建模、貼圖及動畫程式為基礎移植，而非先前的近似獨立造型：

- `src/catForm3d.ts`：Catta 原始半寬、胸背深度樣條、buildBody 及 applyShape 預設參數、56×44 軀幹、40×28 橢球頭部、原始耳部及耳內曲面。整體換算至 TW 場景。
- `src/cattaFace3d.ts`：原始 makePatch/onHead/fillPatch、眼瞼、瞳孔、額紋、舌頭及哈欠公式。
- `src/cattaLimb3d.ts`：原始 makeSausage/shapeSausage 的 48 段、14 邊、5 段圓頭網格，接入現有 Shader 與連續按鍵落點。
- `src/cattaCoat.ts`、`src/catCoatPatterns.ts`：原始 paintCoat 的 UV 色塊、葉狀虎斑與背紋。保留 TW 品種色值、自訂斑點；2D 內建虎斑採同一葉狀筆觸，保留既有三條短額紋、左右各四條曲線與淡出。
- `src/catEngine3d.ts`：原始 drawLimb 的手肘曲線、舔爪與哈欠公式、尾巴輪廓，接入 TW 既有前後腳、多鍵、睡眠、尾巴及配件系統。睡眠尾巴保留 TW 原先的收攏方式。

未引入 Catta.exe、CattaKeys.exe、WebView2 DLL、圖示、頭像、設定頁、全域事件、watchdog 或 1.4 秒長按解除機制。未增設第三種渲染模式；原有 2D 造型、八種品種 ID、3D 鍵鼠、注音、RGB、原生監聽保持既有架構。2D 配件仍非本輪範圍。

角色專屬回歸測試獨立於既有 RGB 側壁測試執行。實際模型對照、完整動畫與遊戲環境驗收以 CI 渲染及使用者測試為準，不表示 Catta 原程式已逐行完整搬入。

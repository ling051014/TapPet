# KuroCat-TW 上游整合紀錄

基準：2026-11-24，[chanke17 v1.3.5](https://github.com/chanke17/KuroCat/tree/e30e0c15209939d1aee4f2692c8e9e422050fb1b)、[qianyiai v5.0.1](https://github.com/qianyiai/kurocat/tree/825fb7a5065c533c65feb495af2bdf8a2f6ba471)。

維持 TW 的 Tauri／Rust、繁體中文、注音、既有 2D 美術與互動；不重新引入大肥魚，不發布未驗收的版本，UI 美化另行處理。

| 項目 | 狀態 |
|---|---|
| 自適應重繪、微震過濾、28 秒開始入睡 | 已接入原始碼，首次網頁互動與視覺回歸已通過（1859cc4） |
| 240Hz 數值子步進 | 已接入頭部追視、打字擺動與回彈；保留前後爪解析式阻尼 |
| 撫摸往返／環形判定 | 已接入，保留頭部與背部獨立反應 |
| Windows 放開事件補償、暫停／隱私清理、拖曳釋放 | 已接入 Rust／前端，桌面實機待驗 |
| TW 獨立更新來源、WinHTTP、Rust SHA-256、原生可攜式替換 | 已接入原始碼；不再從 qianyiai 更新覆蓋 TW，Windows／macOS 實機待驗 |
| Three.js WebGL 3D、雙引擎切換、2D／3D 尾巴按鍵、3D 項圈／耳機、睡眠與效能設定 | 已接入桌面及網頁原始碼；預設 2D；b416dd1 既有互動及原生 CI 已通過，獨立 WebGL 驗收待結果 |
| OBS localhost 透明來源 | 已接入，預設停用，具隨機權杖、同源限制及隱私過濾；Windows／macOS 原生 CI 於 4b65cc0 通過；OBS 實機待驗 |
| 遊戲自動耳機、多螢幕固定 | 已接入原生原始碼與右鍵設定；Windows／macOS 原生 CI 於 b416dd1 通過；實機待驗 |
| 新皮膚 | 美短（銀虎斑加白）、橘白貓已加入 2D／3D 共用配置及原生選單、網站；原六款不變，產圖與視覺待驗 |
| Raw Input、舊版 Windows、Linux、Android、簽章 | 待平台相容性評估 |

網頁自動化不代表 Windows／macOS 桌面實機、更新安裝、遊戲與 OBS 已通過驗收。

## 驗收分流

2D 原互動與獨立 JPG 產圖沿用既有 Chromium 路徑；WebGL 使用獨立低解析度測試程序，避免軟體 WebGL 影響 2D 截圖。新增測試與八款圖仍須等當次 CI 的實際結果，不將尚未驗收的外觀列為通過。

尚未整合：獨立瞳色選單、原生 Raw Input 全面替換、原生側邊設定視窗、Win7／Linux／Android、發行簽章。UI 設計調整保留後續處理；未建立新發行版本。

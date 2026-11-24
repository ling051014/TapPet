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
| Three.js WebGL 3D、雙引擎切換、2D／3D 尾巴按鍵、3D 項圈／耳機、睡眠與效能設定 | 已接入桌面及網頁原始碼；預設 2D；待 CI 與實機驗證 |
| OBS localhost 透明來源 | 已接入，預設停用，具隨機權杖、同源限制及隱私過濾；原生 CI／OBS 實機待驗 |
| 遊戲自動耳機、多螢幕固定 | 已接入原生原始碼與右鍵設定；待原生 CI 及實機驗收 |
| 新皮膚 | 待接入及個別驗收 |
| Raw Input、舊版 Windows、Linux、Android、簽章 | 待平台相容性評估 |

網頁自動化不代表 Windows／macOS 桌面實機、更新安裝、遊戲與 OBS 已通過驗收。

# TapPet

TapPet 是獨立的互動式桌寵專案。
**陪你一起使用電腦的互動式貓咪桌寵。**

由 [L1nG](https://github.com/ling051014) 維護的繁體中文桌面應用程式，為台灣鍵盤與輸入習慣設計。貓咪會跟著鍵盤、滑鼠和游標活動，也會回應撫摸，在沒有操作時休息。

[開發進度](docs/DEVELOPMENT_STATUS.md) · [回報問題](https://github.com/ling051014/KuroCat-TW/issues) · [版本與下載](https://github.com/ling051014/KuroCat-TW/releases) · [授權](LICENSE)

## 開發狀態

目前開發主線為 **v0.1.2（開發測試版）**，尚未發布正式穩定版。[版本編號原則](docs/VERSION_HISTORY.md)。可在本機執行原始碼或建置網頁試玩；Windows／macOS／Linux 桌面實機、遊戲相容性、OBS 與安裝更新流程仍待完整驗收。

## 平台支援

| 平台 | 目前支援範圍 | 發布狀態 |
| --- | --- | --- |
| Windows 10／11 x64 | Raw Input、低階 Hook 備援、注音自動辨識、密碼防窺 | 開發測試版 |
| macOS（Intel／Apple Silicon） | CoreGraphics、IOHID、AppKit 被動備援、輔助使用與輸入監控、共用雙模式（新增備援待驗證） | 建置與原生測試流程，未發布 |
| Linux（Ubuntu 22.04 x86_64／X11） | XRecord 鍵鼠接入、共用渲染、系統匣；預設防窺保護阻止全域鍵盤 | 開發中，未發布 |

Linux 尚未完成可靠密碼欄位辨識；預設不派送全域鍵盤事件。僅在使用者關閉「停用全域鍵盤（防窺保護）」後才啟用，敏感輸入前請暫停監聽。Wayland 全域鍵鼠與透明置頂、Linux 開機啟動和自動注音尚未驗收；不要求 root，不加入 input 群組。正式支援以各平台實機驗收為準。

**Windows 7／8.1：不支援。** 不使用停止安全維護的 WebView2 109，也不為舊系統降低主線 Rust／Tauri 版本；未提供 Legacy 安裝包。參考 [Microsoft WebView2 支援公告](https://blogs.windows.com/msedgedev/2022/12/09/microsoft-edge-and-webview2-ending-support-for-windows-7-and-windows-8-8-1/) 及 [Tauri 2.12](https://tauri.app/blog/tauri-2.12/)。

## 功能

| 功能 | 說明 |
| --- | --- |
| 2.5D／3D | 預設為 2.5D 手繪風格（Canvas 2D 的透視投影與圖層遮擋），兩種模式共用 20%–150% 尺寸設定及鍵盤投影寬度、中心與底部定位基準，可切換以 Catta v1.1 原始建模、曲面五官、連續肢體與部分動畫適配的 Three.js 3D 模式；WebGL 無法使用時回到 2.5D。保留 TW 八款外觀、葉狀虎斑與自訂花紋。 |
| 八款貓咪 | 以目前 2.5D／3D 實際引擎產生的同尺寸頭像及品種名稱選擇，切換模式會同步刷新；也能透過 MCP 新增及調整自訂貓咪。 |
| 鍵鼠同步 | 參考 MSI Katana 15 的三欄數字區筆電鍵盤、全108鍵、兩種使用方向、滑鼠三鍵與滾輪以按壓動態及色彩回饋呈現，僅鍵盤顯示按鍵氣泡。 |
| 鍵鼠配色 | 七款鍵鼠縮圖預設及四色自訂（底座、鍵帽／鼠殼、強調色、按下色）。鍵盤強調色僅套用 WASD，石墨白保留經典白鼠；彩虹呼吸燈使用黑色鼠殼、下裙及滾輪 RGB。與貓咪外觀獨立儲存，同步 2.5D、3D、OBS 與官網試玩。 |
| 注音氣泡 | 台灣標準大千式注音鍵位，Windows 桌面預設自動偵測（前景輸入法與工作列中／英狀態，待實機驗收），也可手動指定；網頁提供手動切換。 |
| 多肢體互動 | 前腳依按鍵分工、後腳協助多鍵操作，支援鍵鼠並用。尾巴按鍵為選配，預設停用；所有策略皆限制在尾巴所在側最外緣鍵帽。 |
| 日常動作 | 頭部與臉頰鬍鬚追視、捕獵、摸頭、摸背、呼嚕、將臉伏向雙爪的蜷睡及平滑喚醒。 |
| 密碼防窺 | 偵測受支援的系統密碼欄位後隱藏按鍵內容；實際相容性仍需驗證。 |
| 桌面設定 | 縮放 20%–150%、置頂、滑鼠穿透、開機啟動、多螢幕固定及睡眠等待時間。 |
| 配件 | 2.5D／3D 共用項圈與自訂配色；雙模式耳機及遊戲自動配戴耳機。 |
| OBS | 選配透明瀏覽器來源，同步外觀與互動，預設關閉。 |
| 效能 | 3D 薄型鍵盤底座、對齊鍵帽頂面 UV 的 InstancedMesh／字元圖集、GPU 軀幹變形、2.5D 靜態鍵盤快取、240 Hz 物理子步進。自適應模式活動 60 FPS、遊戲 30 FPS、閒置 20 FPS、睡眠 10 FPS；流暢模式 60 FPS。Windows Raw Input 合併高回報率滑鼠位移。 |

## 貓咪與互動預覽

官網採用 TapPet 自己的設計系統，提供深／淺色主題、獨立主視覺與左右即時試玩工作區、平台版本入口、貓咪圖鑑與常見問題。網站版面與桌寵美術引擎獨立；試玩區離屏或分頁隱藏時暫停，自動展示及低資源裝置限 30 FPS；圖鑑按篩選建立並快取實際引擎圖片。靜態預產流程見 [官網效能](docs/PERFORMANCE.md)，本機網頁試玩方式見下方「取得與執行」。

<!-- previews-handover:start -->

### 貓咪換班動畫

2.5D 與 3D 各一張循環 GIF，依序呈現五種交接反應。實際引擎預覽尚未產出；待 [換班動畫驗證](https://github.com/ling051014/KuroCat-TW/actions/workflows/readme-handover.yml) 成功後才嵌入圖片，不放空白或示意佔位圖。

<!-- previews-handover:end -->

八款貓咪的 2.5D 全狀態預覽由實際渲染引擎產生。狀態清單與網頁共用，圖片會隨開發進度重新生成。

| 經典小黑貓 | 暖奶茶布偶貓 |
| :---: | :---: |
| ![經典小黑貓](assets/preview_black.jpg) | ![暖奶茶布偶貓](assets/preview_ragdoll.jpg) |

| 大橘貓 | 三花貓 |
| :---: | :---: |
| ![大橘貓](assets/preview_orange.jpg) | ![三花貓](assets/preview_calico.jpg) |

| 乳牛貓 | 暹羅貓 |
| :---: | :---: |
| ![乳牛貓](assets/preview_tuxedo.jpg) | ![暹羅貓](assets/preview_siamese.jpg) |

| 美短（銀虎斑加白） | 橘白貓 |
| :---: | :---: |
| ![美短](assets/preview_shorthair.jpg) | ![橘白貓](assets/preview_orange_white.jpg) |

官網自動展示依情境循環 153 個一般圖鑑入口，可選章節、上一／下一情境、拖曳時間軸、模擬游標與常駐狀態名稱；滑鼠經過不會停止播放，明確點擊畫布或輸入鍵盤才接管；不輪播靜態縮圖。空間互動仍為虛擬平台原型，日期、AI 及環境事件為示範。官網圖鑑共用模式、外觀與狀態篩選器。內部清冊共有 178 種預覽定義（176 個語意 ID 與兩個捕獵目標變體），其中 25 個獨立實驗情境不再混入一般圖鑑或自動展示（既有鍵鼠、自主、睡眠與情緒、親密互動、清潔、玩耍、快捷鍵、模擬音樂、餵食與搗蛋）；兩種模式共用自主動作時間軸、睡意、打字速率、情緒、玩耍與音樂節拍參數。音樂為手動固定 120 BPM 模擬，尚未偵測真實音訊。新動作仍待雙模式實際畫面與桌面驗收，以下 JPG 為最近一次成功生成的版本，不宣稱已更新。詳見 [行為整合規格](docs/BEHAVIOR_CATALOG.md)。

<!-- previews-3d:start -->

### 3D 立體全狀態預覽

| 經典小黑貓 | 暖奶茶布偶貓 |
| :---: | :---: |
| ![小黑貓 3D](assets/preview_black_3d.jpg) | ![布偶貓 3D](assets/preview_ragdoll_3d.jpg) |

| 大橘貓 | 三花貓 |
| :---: | :---: |
| ![大橘貓 3D](assets/preview_orange_3d.jpg) | ![三花貓 3D](assets/preview_calico_3d.jpg) |

| 乳牛貓 | 暹羅貓 |
| :---: | :---: |
| ![乳牛貓 3D](assets/preview_tuxedo_3d.jpg) | ![暹羅貓 3D](assets/preview_siamese_3d.jpg) |

| 美短（銀虎斑加白） | 橘白貓 |
| :---: | :---: |
| ![美短 3D](assets/preview_shorthair_3d.jpg) | ![橘白貓 3D](assets/preview_orange_white_3d.jpg) |

<!-- previews-3d:end -->

## 取得與執行

正式版本發布後會集中在本專案的 [Releases](https://github.com/ling051014/KuroCat-TW/releases)。

**Windows x64 開發版（供實機測試，非正式發布）**

成功打包後由 GitHub Release 提供固定下載網址，具備儲存庫存取權限即可下載，無須進入 Actions：

- 免安裝版：建置驗證成功後於 [Windows 開發版](https://github.com/ling051014/KuroCat-TW/releases/tag/windows-dev) 提供 `TapPet-windows-x64-app.zip`，解壓縮後執行 `TapPet.exe`。
- 安裝版：同頁提供 `TapPet-windows-x64-installer.zip`，解壓縮後執行安裝程式。

需 Windows 10／11 x64 及 Microsoft Edge WebView2 Runtime。目前儲存庫為私人，下載須具備存取權限。未成功發布 TapPet 建置前，不提供新版直連。開發測試版會隨桌面程式更新重新建置，並非正式穩定版。

桌寵右鍵只保留「開啟設定視窗」與「結束桌面寵物」。外觀、互動、系統設定移至獨立小視窗，可即時調整貓咪、配色、3D 渲染及按鍵氣泡文字（自動／英文／注音）。

### Windows 遊戲內鍵鼠相容性

Windows 使用原生 Raw Input（背景鍵鼠裝置事件），不依賴桌寵視窗取得焦點；原有低階 Hook 保留作為註冊失敗時的備援。注音模式與密碼欄位隱私判斷仍由既有原生流程處理。不記錄原始按鍵歷史、不注入遊戲、不攔截遊戲的輸入。

若遊戲以系統管理員身分執行，可從系統匣選單手動選擇「以系統管理員身分重啟（遊戲相容性）」。不強制提升權限；獨占全螢幕、受保護輸入及反作弊限制仍需依遊戲支援情況而定。需要時可使用無邊框視窗模式，或暫停監聽。實際遊戲相容性仍待 Windows 實機驗收。

本機開發環境：Node.js 22、Rust 工具鏈、Windows 的 WebView2 與必要的 C++ 建置工具，或 macOS 的 Xcode Command Line Tools；Linux 建置使用 WebKitGTK 4.1、libayatana-appindicator3、librsvg2、OpenSSL 與 X11／Xtst 開發套件（參見原生建置流程）。

```bash
git clone https://github.com/ling051014/KuroCat-TW.git
cd KuroCat-TW  # 儲存庫更名後改為 cd TapPet
npm ci
npm run tauri:dev
```

網頁試玩：

```bash
npm run dev -- --config vite.web.config.ts
```

使用終端機顯示的本機網址開啟首頁。Cloudflare Pages 預覽站使用 `npm run build:web`，建置目錄為 `dist-web`。正式建置使用相對資源路徑，並同時輸出 `/` 與既有 `/kurocat/` 靜態入口，保留 `https://kurocat-tw-preview.pages.dev/kurocat/#download` 的使用方式。網頁只會回應瀏覽器內的鍵鼠操作。

建置：

```bash
npm run build
npm run build:web
npm run tauri:build
```

## 自訂貓咪

桌面版內建 MCP 服務，可使用支援 MCP 的 AI 用戶端調整貓咪的毛色、花紋、眼睛、耳朵、尾巴及其他外觀。

在獨立設定視窗啟用 MCP，並使用「複製 MCP 設定」取得目前實際執行檔的路徑及連線資訊。Stdio 使用本機執行檔搭配 `--mcp`；本機 HTTP 預設為 `http://127.0.0.1:27420/mcp`。

| 工具 | 用途 |
| --- | --- |
| `list_cats` | 列出內建及自訂外觀 |
| `get_cat_schema` | 取得外觀參數及花紋規格 |
| `upsert_cat` | 新增或修改自訂貓咪 |
| `switch_cat` | 切換目前的貓咪 |
| `delete_cat` | 刪除指定自訂外觀 |
| `get_settings` | 讀取目前設定 |
| `update_settings` | 修改支援的桌寵設定 |

## OBS 透明來源

在桌寵選單開啟「OBS 透明來源」，複製來源網址，加入 OBS 的瀏覽器來源。可先使用 540 × 456 的來源尺寸。

來源僅在本機監聽（預設 127.0.0.1:27421），網址含隨機存取權杖，請勿公開分享。重新啟用後請重新複製網址。OBS 與不同桌面環境的相容性仍在驗證中。

## 開發與回報

[開發與驗收進度](docs/DEVELOPMENT_STATUS.md) · [互動與動畫驗證](docs/INTERACTION_INTEGRATION.md) · [GitHub Actions](https://github.com/ling051014/KuroCat-TW/actions)

回報動作、鍵位或其他問題時，請附上作業系統、渲染模式、貓咪外觀、鍵盤配置及可重現步驟。

## 授權

本專案以 [MIT License](LICENSE) 提供。相關第三方程式碼與授權聲明集中於 [第三方授權](docs/THIRD_PARTY_NOTICES.md)。


### 3D 視角操作

桌面端：Shift＋滑鼠左鍵拖曳旋轉視角，右鍵選單可重設；一般左鍵拖曳仍移動桌寵。官網 3D 試玩可直接拖曳旋轉。2.5D／3D 共用尺寸設定。

獨立設定視窗與官網試玩可手動投餵魚乾、玩杯子、洗臉，以及追螢火蟲、小魚、小老鼠與小蜘蛛。也可手動送禮物、舉便條、端水或咖啡；選配陪伴與專注計時可設定 1–120 分鐘（僅本次執行、預設關閉），支援休息與飲水提醒、匿名手速紀錄、互動里程碑及專注完成慶祝。每日排程及長期親密度尚未啟用。頭部兩次短按可觸發慢眨眼，渲染模式切換時直接恢復目前按住的鍵鼠；實機驗收尚待完成。所有食物及道具均為虛擬繪製；真實輸入優先，音樂模擬播放時先關閉再觸發玩耍。

### AI 工作狀態（選配）

開啟桌面「AI 工作狀態」與 MCP 後，本機 HTTP MCP 客戶端可呼叫 `report_ai_state`，參數只接受 `sessionId`（匿名 1–64 字元英數、`_`、`-`）及 `state`（`working`、`command`、`waiting`、`done`、`error`、`interrupted`）。工作／等待時每 60 秒送心跳，結束時送終止事件；120 秒無更新自動清除。不接受瀏覽器來源及 stdio 狀態回報，沒有讀取提示詞、命令或檔案。官網提供模擬，未自動安裝 Codex／Claude hook。

### 日曆與環境（選配）

預設關閉，可填生日／相識日（MM-DD，不需要年份）、選擇深夜提醒小時及冬季動作；開啟後只保留本機活動日序與已播放日期，關閉即清除。電源反應獨立開關，使用 Windows 電源狀態、Linux sysfs 或 macOS pmset；無電池或不可讀時不觸發。官網的情境選單僅示範，不讀真實電量或活動日期。

另有 25 個雙模式空間實驗情境（漫遊、雪景及多貓），使用虛擬平台與獨立四足骨架，尚非原生視窗漫遊。

### 環境訊號（選配）
啟用桌面設定「環境訊號」及 MCP 後，可由本機程式呼叫 `report_environment`。音樂只接受 `{"kind":"music","playing":true,"energy":0.65,"beat":0.25,"bands":[0.1,0.2,0.4,0.8,0.7,0.5,0.3,0.2]}`（節拍及頻帶選填，數值 0–1），會議／攝影機使用 `{"kind":"meeting","active":true}` 或 `{"kind":"camera","active":true}`。音樂最多每秒 8 次；會議／攝影機每 10 秒更新，逾時清除。外部來源自行提供實際量測，TapPet 不擷取音訊、畫面、檔名或會議內容。尚未內建自動偵測來源。

官網支援使用者自行選取本機音訊檔進行實際頻譜分析；不需要錄音、麥克風或螢幕擷取權限。音訊不離開裝置。

目前完整行為清冊 182 個語意 ID 均已具備至少程式入口或控制器原型：176 個語意預覽、兩個捕獵變體與六個非圖鑑系統生命週期。25 個空間情境仍是原型，系統接入及原生來源尚待實機驗證，並非 182 項功能已驗收。

Claude Code／Codex 自動聯動尚未正式接入；已具備匿名本機 MCP 事件接收器。詳見 [AI 聯動方案](docs/AI_AGENT_INTEGRATION.md)。

切換貓咪品種或 2.5D／3D 模式時，新貓先由左側走到舊貓旁，兩隻貓同框對視、靠近並播放洗牌選取的交接反應，接著舊貓向右離開，新貓同時移往座位。五種反應每輪不重複，兩隻角色各自保有外觀及姿態，鍵鼠與視角保持原場景；不使用空間實驗模型。渲染模式變更在同模式交班完成後套用，避免混合不同投影。系統減少動態、密碼防窺及離屏時直接套用最新選擇。官網自動展示暫停時間軸並於換場後重播原情境時間點。

換班步態改以地面距離驅動四足支撐／抬腳相位，既有貓咪由坐姿過渡至站姿及面向對方的交接，再轉向離場、入座；五種反應加強耳朵、毛髮、視線、尾巴及低頭的差異。官網於原狀態標籤顯示換班名稱與階段，不增加設定面板。實際角色美術、碰撞及雙模式動畫仍須驗收。

換班已改用獨立正面／側面／弓背輪廓、四足站姿及轉身姿態。新貓先入場，舊貓再起身交接，轉身後離場，新貓在安全距離後移向鍵盤並坐定。五種隨機反應保留，2.5D 既有臉部與毛色、3D Catta 頭部和毛色材質沿用；非原作素材或程式移植。README 動畫待實際生成及畫面驗收。

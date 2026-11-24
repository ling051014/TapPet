# 🐈‍⬛ KuroCat

> 🌐 **原作者網站與原版網頁試玩 / 中國境內高速下載**：[**https://qianyi.one/kurocat**](https://qianyi.one/kurocat)

輕量級 **Windows & macOS（Apple Silicon + Intel 通用版）** 透明置頂桌面打字貓咪伴侶（開箱自帶 **6 款手繪貓咪皮膚**：經典小黑貓、暖奶茶布偶貓、大橘貓、三花貓、乳牛貓、暹羅貓，支援**輸密碼自動閉眼/遮眼防偷窺**，並原生內建 **MCP 協議伺服器端**，支援用 AI 一句話自訂或新增更多你自己的貓咪！），基於 **Tauri v2（Rust 全域原生鉤子 + 內建 MCP 引擎 + HTML5 Canvas 2D）** 打造。單檔案輕量低耗，零外部執行時依賴。

> **KuroCat-TW 開發版提醒：** 本儲存庫已整合新的貓咪互動行為，完成 TypeScript／網頁版建置與自動化測試，但 **Windows、macOS 桌面實機與遊戲內輸入尚未驗收**。以下官網及 Releases 下載連結均為**原作者的正式版本**，不包含 KuroCat-TW 尚未發行的修改。

## 📥 原作者正式版下載（Windows & macOS）

前往 [Releases](https://github.com/qianyiai/kurocat/releases) 頁面或直接點選下方原版基準 **`v4.7.0`** 安裝檔下載（所有版本均內建 **20%–150% 絲滑縮放滑桿**、右鍵一鍵切換 **65% 緊湊 / 108 全尺寸小鍵盤** 與 **面向貓咪 / 面向觀眾** 方向、**輸密碼自動閉眼/遮眼防偷窺**、**按住 `Alt` 隨時解鎖滑鼠穿透**、**無邊框 / 全螢幕最佳化遊戲持續 Z 序置頂守護**、系統匣一鍵 **以管理員身份重啟（捕獲遊戲鍵鼠）** & **遊戲反作弊護航暫停** 與 App 內自動新版本提醒及一鍵自升級）：

- **🪟 Windows 10 / 11（65% 經典安裝版 · `v4.7.0`）**：[**`KuroCat-4.7.0-x64-setup.exe`**](https://github.com/qianyiai/kurocat/releases/download/v4.7.0/KuroCat-4.7.0-x64-setup.exe)（約 1.62 MB）
  - 預設 65% 緊湊機械鍵盤，自動建立桌面 **`KuroCat`** 圖示、開始選單與系統解除安裝入口；右鍵或系統匣隨時一鍵切換 **108 鍵全尺寸小鍵盤**與 App 內一鍵更新。
  - **常見問題說明**：
    - 極少數老版 Win10 / LTSC 精簡版若提示缺少 `WebView2 Runtime`，安裝微軟官方 1.8 MB 載入程式（右鍵「以管理員身份執行」）即可：[`MicrosoftEdgeWebview2Setup.exe`](https://go.microsoft.com/fwlink/p/?LinkId=2124703)（暫不支援 Windows 7）。
    - **遊戲全螢幕 / 管理員權限 / 直播提示**：單機與常規遊戲在 Win10/11 全螢幕最佳化（FSO）或「無邊框視窗化」下內建持續 Z 序置頂守衛且絕不搶焦點（建議開啟「鎖定滑鼠穿透」，按 `Alt` 隨時解鎖）；若遊戲本身以管理員權限執行導致無法捕獲鍵鼠，右鍵系統匣點選 **「以管理員身份重啟（捕獲遊戲鍵鼠）」** 即可無縫提權；直播螢幕錄影推薦 OBS 新增「視窗捕獲」疊加；玩特戰英豪 / 三角洲行動等強核心反作弊線上遊戲建議右鍵系統匣開啟 **「暫停監聽並隱藏（遊戲反作弊護航）」**。
- **🍎 macOS 11+（Apple Silicon M1/M2/M3/M4 & Intel 通用版）**：
  - 通用穩定版（`v4.5.0`）：[**`KuroCat-v4.5.0-macos-universal.dmg`**](https://github.com/qianyiai/kurocat/releases/download/v4.5.0/KuroCat-v4.5.0-macos-universal.dmg)（約 4.72 MB）｜最新功能版（`v4.7.0`）：[**`KuroCat-v4.7.0-macos-universal.dmg`**](https://github.com/qianyiai/kurocat/releases/download/v4.7.0/KuroCat-v4.7.0-macos-universal.dmg)（約 4.89 MB）
  - 開啟 `.dmg` 將 `KuroCat.app` 拖入「應用程式」資料夾執行，同樣內建 65% / 108 鍵切換與 6 款皮膚。
  - **首次開啟說明（開源未公證應用）**：若提示「無法驗證開發者」或「已損壞」，在終端機執行一次 `xattr -cr /Applications/KuroCat.app` 後即可正常開啟（後續 App 內一鍵升級會自動處理，無需再敲命令）。
  - **鍵盤與滑鼠監聽權限**：首次啟動會自動彈出系統授權引導，請在「系統設定 → 隱私與安全性」中同時勾選 **「輔助功能」與「輸入監控」** 裡的 `KuroCat`（即開即生效，相容 Karabiner-Elements；若覆蓋升級後權限未生效，在列表中選中 `KuroCat` 點左下角 `-` 刪除再重新 `+` 新增即可）。
  - **macOS Stdio MCP 路徑**：`/Applications/KuroCat.app/Contents/MacOS/KuroCat`（參數 `--mcp`），或在桌寵執行時直接連線 `http://127.0.0.1:27420/mcp`。

## ✨ 核心特性

- **6 款內建貓咪皮膚 + MCP 無限自訂**：
  - **🐈‍⬛ 經典小黑貓** / **🐱 暖奶茶布偶貓** / **🍊 大橘貓**（虎斑 `M` 額紋 + 環紋尾） / **🌸 三花貓** / **🐄 乳牛貓**（燕尾服 + 白手套） / **🤎 暹羅貓**（挖煤重點色），右鍵或系統匣 0.1 秒一鍵無縫切換。
  - **🙈 系統級輸密碼自動閉眼 / 遮眼防偷窺**：Windows（UI Automation `CurrentIsPassword` + Win32 `ES_PASSWORD`）與 macOS（`IsSecureEventInputEnabled` + `AXSecureTextField`）自動感知密碼輸入框，Rust 底層鉤子直接攔截真實按鍵不外傳——貓咪溫柔閉眼並覆蓋鍵盤防窺遮罩，可右鍵/系統匣隨時開關。
  - **🤖 原生內建 MCP 服務（AI 一句話捏自己的貓）**：無需裝 Node.js 或 Python，直接把自家貓照片發給 **Claude Desktop / Cursor / Antigravity / Windsurf / Cline**，AI 通過內建 MCP 工具自動生成橘貓（虎斑 `M` 額紋 + 環紋尾）、三花貓、乳牛貓、暹羅貓、英短藍貓或帶專屬胎記斑塊的獨一無二桌寵，**0.4 秒熱更新到桌面、無需重啟**！
- **65% / 108 鍵全尺寸可選 + 鍵盤正反視角可選 + 滑鼠左右鍵獨立識別**：
  - 支援 **65% 緊湊機械鍵盤** 與 **108 鍵全尺寸機械鍵盤（完整 F1~F12、PrtSc/ScrLk/Pause、頂部 4 顆多媒體鍵、獨立方向/編輯區與完整數字小鍵盤，含 2U 豎長 `+` 與獨立小回車 `Num↵`）**，右鍵或系統匣一鍵切換並自動平滑調整視窗寬度。
  - 支援 **「面向貓咪（180° 真實視角）」** 與 **「面向觀眾（正向字母易讀視角）」** 自由切換，同步重投影 3D 梯形透視與滑鼠左右鍵朝向！
  - 滑鼠採用圓潤的奶白色立體外殼，**本體不再顯示 `L／R` 字母**；左鍵、右鍵及中鍵／滾輪仍可獨立辨識與高亮，點擊時保留 `LMB`／`RMB` 等浮動提示氣泡，也支援左右鍵同時按住。
  - 純打字時頭部與上身隨敲擊節奏靈動左右晃動歪頭，未敲鍵一側自動蜷爪收在胸前。
- **獨立更新來源**：KuroCat-TW 僅檢查自己的 GitHub Releases，不允許原作者安裝檔覆蓋 TW。Windows 更新下載使用 WinHTTP 與 Rust SHA-256，安裝前重新核對發行資訊；尚無公開 TW 發行檔時不會自動更新。桌面更新實機待驗。
- **摸頭／摸背與呼嚕互動**：滑鼠撫摸貓咪時，摸頭可觸發閉眼表情，摸背則有半瞇眼反應；保留原本 Web Audio 呼嚕聲，並新增短暫的微光粒子。
- **錯落彈跳 3D 按鍵氣泡**：鍵盤上方即時彈出白底立體鍵帽，支援一鍵隱藏（輸密碼更安心）。
- **台灣標準大千式注音氣泡**：桌面右鍵選單可切換 **自動偵測／英文／注音**，按鍵氣泡顯示 ㄅ、ㄆ、ㄇ、ㄈ 等與聲調符號，其他功能鍵、數字鍵盤與滑鼠顯示維持原樣。Windows 自動模式會嘗試辨識目前作用中程式的微軟注音與中文輸入狀態；若 IME 無法提供可靠狀態，回退原英文氣泡，仍可手動選注音。非微軟注音的不同鍵位配置也可手動切換，但僅支援大千式鍵位。網頁試玩只有英文／注音手動切換，瀏覽器無法得知其他程式的輸入法狀態。
- **智慧滑鼠穿透 & 系統匣**：透明區域自動點選穿透不遮擋辦公或遊戲，右鍵貓咪或系統匣可一鍵切換外觀、使用 **20%–150% 絲滑滑桿**無級調節尺寸、開關 MCP 服務並**一鍵複製 MCP 設定**。

## 🐾 KuroCat-TW 新增互動（開發版）

### 效能與動態整合

- 閒置 3 秒後自適應降低 Canvas 重繪頻率，待機目標約 20 FPS、熟睡約 10 FPS；操作與動態效果恢復即時更新。
- 頭部追視、打字擺動與回彈使用 240Hz 數值子步進；保留原有前後腳解析式臨界阻尼。
- 過濾滑鼠微震，預設 28 秒無有效操作後開始入睡。
- 來回或環形撫摸才累積撫摸能量，維持摸頭、摸背獨立表情。
- Windows 定期校正遺失的按鍵／滑鼠放開事件，暫停監聽或切換密碼防窺時清除輸入動畫，拖曳結束釋放滑鼠；原生層保留注音辨識。桌面實機待驗。

開發及驗收進度見 [上游整合紀錄](docs/UPSTREAM_INTEGRATION.md)。

以下互動已接入 **KuroCat-TW 的 TypeScript／Canvas**，並通過網頁端建置與相關自動化驗證；**不代表 Windows／macOS 桌面實機已經驗收完成**。

- **更自然的 2.5D 視差追蹤**：頭部、耳朵、雙眼與鬍鬚依游標方向產生協調轉向；打字時仍會看向鍵盤。
- **捕獵模式**：快速移動滑鼠時，瞳孔放大、身體壓低、尾巴加快擺動，結束後逐漸恢復。
- **持續按鍵與多肢體分工**：雙前爪可配合目前按住的不同按鍵；同時按住三顆鍵時，後腳能伸向第三顆鍵。
- **鍵盤與滑鼠同時操作**：一隻前爪握滑鼠、另一隻前爪敲鍵盤，多鍵時後腳可參與。
- **閒置睡眠與喚醒**：閒置一段時間後逐漸伏低身體、收起雙爪與尾巴，閉眼並出現浮動 `Z`；操作時平滑恢復清醒。
- **既有功能保留**：65%／108 鍵盤、立體鍵帽、鍵盤透視、滑鼠外殼與原本的輸入監聽架構未被替換。

**驗收限制：** Windows 遊戲內持續按鍵與多鍵組合、macOS 實機監聽，以及各種外觀的完整動作細節仍待實機或人工檢查。詳見 [互動整合與驗收紀錄](docs/INTERACTION_INTEGRATION.md)。

## 🐾 六款貓咪 · 全部已實作狀態預覽

以下每張 `assets/preview_*.jpg` 都是**獨立的 JPG 素材圖**，不是網站截圖。
以 KuroCat-TW 自己的 Canvas 繪圖引擎、淺灰色背景、統一尺寸與每格狀態標籤產生，
方便逐項比較 [chanke17/KuroCat](https://github.com/chanke17/KuroCat) 的原生狀態對照圖。
狀態由 [`src/previewStates.ts`](src/previewStates.ts) 集中登錄，**依實際已實作狀態數自動排版**，沒有固定六態或九態的限制。

| 經典小黑貓 | 暖奶茶布偶貓 |
| :---: | :---: |
| ![經典小黑貓所有互動狀態](assets/preview_black.jpg) | ![暖奶茶布偶貓所有互動狀態](assets/preview_ragdoll.jpg) |

| 大橘貓 | 三花貓 |
| :---: | :---: |
| ![大橘貓所有互動狀態](assets/preview_orange.jpg) | ![三花貓所有互動狀態](assets/preview_calico.jpg) |

| 乳牛貓 | 暹羅貓 |
| :---: | :---: |
| ![乳牛貓所有互動狀態](assets/preview_tuxedo.jpg) | ![暹羅貓所有互動狀態](assets/preview_siamese.jpg) |

此版現有的預覽清單包含：待機、左上／右下追視、打字、三鍵後腳、鍵鼠並用、捕獵、滑鼠左／右／中鍵、滾輪、摸頭、摸背、閒置睡眠與密碼防窺。
圖片由 GitHub Actions 在 Chromium 內呼叫正式 Canvas 引擎的獨立預覽入口產生，輸出至 `assets/`。新增功能時，必須同時接入狀態清單與真實引擎事件，再由驗證流程重新生成圖片。

**驗收界線：**這些圖證明網頁 Canvas 可以產生相應的姿勢，不代表 Windows、macOS 全域輸入監聽與遊戲內互動已完成桌面實機驗收。

## 🤖 MCP 接入指南（用 AI 改貓 / 加自己的貓）

KuroCat `v4.0.0+` 單檔案程序原生內建 **Stdio** 與 **本機 Streamable HTTP（`127.0.0.1:27420`）** 雙模式 MCP Server，無需任何額外依賴！

### 最快接入方式
1. 執行 `KuroCat`，右鍵貓咪 → 確認勾選 **「開啟 MCP 擴充功能」** → 點選 **「複製 MCP 設定」**。
2. 貼上到你常用的 AI 用戶端 MCP 設定檔案（Claude Desktop / Cursor / Antigravity / Windsurf / Cline）：

**方式 A：Stdio 模式（通用推薦，所有 MCP 用戶端均支援）**
```json
{
  "mcpServers": {
    "kurocat": {
      "command": "C:\\Users\\<你的使用者名稱>\\AppData\\Local\\KuroCat\\KuroCat.exe",
      "args": ["--mcp"]
    }
  }
}
```

**方式 B：本機 HTTP 模式（桌寵執行時直接連線）**
```json
{
  "mcpServers": {
    "kurocat": {
      "url": "http://127.0.0.1:27420/mcp"
    }
  }
}
```

### 試試這樣跟 AI 說
- *「幫我用 KuroCat MCP 新增一隻大橘貓（虎斑紋 + 白手套 + 橘色高亮鍵盤），並馬上切過去」*
- *「看這張我家三花貓的照片，用 KuroCat MCP 按它的花色和斑點給我捏一隻專屬桌寵！」*
- *「把桌寵放大到 125%，關閉懸浮按鍵氣泡，切回小黑貓」*

### 內建 MCP 工具清單
| 工具名 | 功能說明 |
| --- | --- |
| `list_cats` | 檢視所有內建與自訂貓咪外觀及當前啟用的貓 |
| `get_cat_schema` | 取得完整花色參數規範、6 種花紋（`solid`/`bicolor`/`tuxedo`/`tabby`/`calico`/`siamese`）、自訂斑點座標與常見品種模板 |
| `upsert_cat` | 新增或修改任意自訂貓咪（毛色、花紋、耳朵、瞳色、尾巴、白手套、高亮色、自訂胎記斑塊），即時熱更新顯示在畫面上 |
| `switch_cat` | 按 ID 秒切桌面當前顯示的貓咪 |
| `delete_cat` | 刪除指定自訂貓咪（或重置內建外觀） |
| `get_settings` / `update_settings` | 讀取或即時修改縮放比例、按鍵氣泡、呼嚕聲、置頂、穿透鎖定與開機自啟 |

自訂貓咪設定儲存在：
- **Windows**：`%APPDATA%\kuro-cat-pet\cats.json`
- **macOS**：`~/Library/Application Support/kuro-cat-pet/cats.json`

也可手動編輯，桌寵自動即時即時重新載入。

## 🛠️ 本機原始碼建置

前置環境：Windows 10/11 或 macOS 11+、Node.js 18+、Rust 工具鏈（`cargo`）。

```bash
git clone https://github.com/ling051014/KuroCat-TW.git
cd KuroCat-TW
npm install
npm run tauri:dev      # 本機熱更新除錯
npm run tauri:build    # 編譯 Release 執行檔與安裝檔
```

## 📄 開源協議與致謝

本專案基於 [MIT License](LICENSE) 開源。

- 鍵鼠互動、頭部視差及多鍵後腳行為，參考 [chanke17/KuroCat](https://github.com/chanke17/KuroCat) 的 MIT 開源實作重新整合。完整來源與授權聲明見 [第三方授權與致謝](docs/THIRD_PARTY_NOTICES.md)。


### 2D／3D 雙引擎（開發版）

- 預設保留原 TW 手繪 Canvas 2D；右鍵設定或網頁試玩可切換 Three.js WebGL 3D，無法啟用 WebGL 時回到 2D。
- 3D 沿用六款皮膚設定、鍵盤配置與方向、注音／英文氣泡、密碼防窺、共用多鍵分工、捕獵及入睡判定。3D 是另一套模型，不取代原 2D 美術。
- 右鍵可設定自適應／流暢更新、入睡秒數（0 停用）、3D 項圈、手動耳機及 2D／3D 共用四種尾巴按鍵模式（預設停用，自訂可輸入鍵位 ID，如 enter、space）。遊戲自動偵測仍待整合。
- 本頁原六款動作圖保持 2D；3D 功能另作測試與驗收，不代表所有桌面環境已實測。

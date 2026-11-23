# 🐈‍⬛ KuroCat

> 🌐 **官方網站與網頁端線上試玩 / 中國境內高速下載**：[**https://qianyi.one/kurocat**](https://qianyi.one/kurocat)

輕量級 **Windows & macOS（Apple Silicon + Intel 通用版）** 透明置頂桌面打字貓咪伴侶（開箱自帶 **6 款手繪貓咪皮膚 + 🐳 大肥魚（鯨魚娘）**：經典小黑貓、暖奶茶布偶貓、大橘貓、三花貓、乳牛貓、暹羅貓、大肥魚，支援**輸密碼自動閉眼/遮眼防偷窺**，並原生內建 **MCP 協議伺服器端**，支援用 AI 一句話自訂或新增更多你自己的貓咪！），基於 **Tauri v2（Rust 全域原生鉤子 + 內建 MCP 引擎 + HTML5 Canvas 2D）** 打造。單檔案輕量低耗，零外部執行時依賴。

## 📥 直接下載使用（Windows & macOS）

前往 [Releases](https://github.com/qianyiai/kurocat/releases) 頁面或直接點選下方最新 **`v4.7.0`** 安裝檔下載（所有版本均內建 **20%–150% 絲滑縮放滑桿**、右鍵一鍵切換 **65% 緊湊 / 108 全尺寸小鍵盤** 與 **面向貓咪 / 面向觀眾** 方向、**輸密碼自動閉眼/遮眼防偷窺**、**按住 `Alt` 隨時解鎖滑鼠穿透**、**無邊框 / 全螢幕最佳化遊戲持續 Z 序置頂守護**、系統匣一鍵 **以管理員身份重啟（捕獲遊戲鍵鼠）** & **遊戲反作弊護航暫停** 與 App 內自動新版本提醒及一鍵自升級）：

- **🪟 Windows 10 / 11（65% 經典安裝版 · `v4.7.0`）**：[**`KuroCat-4.7.0-x64-setup.exe`**](https://github.com/qianyiai/kurocat/releases/download/v4.7.0/KuroCat-4.7.0-x64-setup.exe)（約 1.62 MB）
  - 預設 65% 緊湊機械鍵盤，自動建立桌面 **`KuroCat`** 圖示、開始選單與系統解除安裝入口；右鍵或系統匣隨時一鍵切換 **108 鍵全尺寸小鍵盤**、**🐳 大肥魚（鯨魚娘）** 與 App 內一鍵更新。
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

- **7 款內建皮膚（6 款貓咪 + 🐳 大肥魚鯨魚娘）+ MCP 無限自訂**：
  - **🐈‍⬛ 經典小黑貓** / **🐱 暖奶茶布偶貓** / **🍊 大橘貓**（虎斑 `M` 額紋 + 環紋尾） / **🌸 三花貓** / **🐄 乳牛貓**（燕尾服 + 白手套） / **🤎 暹羅貓**（挖煤重點色） / **🐳 大肥魚（鯨魚娘）**（三肢同步鍵鼠 + 鯨魚尾拍打右側功能鍵帶水花特效 + 穩定 4 表情與手速腮紅），右鍵或系統匣 0.1 秒一鍵無縫切換。
  - **🙈 系統級輸密碼自動閉眼 / 遮眼防偷窺**：Windows（UI Automation `CurrentIsPassword` + Win32 `ES_PASSWORD`）與 macOS（`IsSecureEventInputEnabled` + `AXSecureTextField`）自動感知密碼輸入框，Rust 底層鉤子直接攔截真實按鍵不外傳——貓咪溫柔閉眼、大肥魚雙手遮眼並覆蓋鍵盤防窺遮罩，可右鍵/系統匣隨時開關。
  - **🤖 原生內建 MCP 服務（AI 一句話捏自己的貓）**：無需裝 Node.js 或 Python，直接把自家貓照片發給 **Claude Desktop / Cursor / Antigravity / Windsurf / Cline**，AI 通過內建 MCP 工具自動生成橘貓（虎斑 `M` 額紋 + 環紋尾）、三花貓、乳牛貓、暹羅貓、英短藍貓或帶專屬胎記斑塊的獨一無二桌寵，**0.4 秒熱更新到桌面、無需重啟**！
- **65% / 108 鍵全尺寸可選 + 鍵盤正反視角可選 + 滑鼠左右鍵獨立識別**：
  - 支援 **65% 緊湊機械鍵盤** 與 **108 鍵全尺寸機械鍵盤（完整 F1~F12、PrtSc/ScrLk/Pause、頂部 4 顆多媒體鍵、獨立方向/編輯區與完整數字小鍵盤，含 2U 豎長 `+` 與獨立小回車 `Num↵`）**，右鍵或系統匣一鍵切換並自動平滑調整視窗寬度。
  - 支援 **「面向貓咪（180° 真實視角）」** 與 **「面向觀眾（正向字母易讀視角）」** 自由切換，同步重投影 3D 梯形透視與滑鼠左右鍵朝向！
  - 滑鼠左鍵（`L`）、右鍵（`R`）、中鍵/滾輪完全獨立區分高亮（左鍵用貓咪主強調色、右鍵用高對比珊瑚橙/天藍色、各自帶 3D 按下陰影與迷你 `LMB`/`RMB` 氣泡），貓爪握鼠時自動露出雙鍵並向對應按鍵偏移輕拍，支援左右鍵同時按住！
  - 純打字時頭部與上身隨敲擊節奏靈動左右晃動歪頭，未敲鍵一側自動蜷爪收在胸前。
- **App 內自動新版本提醒 & 一鍵升級**：啟動後及定時靜默檢測 GitHub Releases 新版本，有更新時自動在貓頭上方彈出輕量提醒條，右鍵貓咪或系統匣點 **「檢查更新」** 即可自動下載、SHA-256 校驗並靜默安裝重啟（Windows 安裝版 / 綠色單檔案版 / macOS 通用版均支援）。
- **摸頭眯眼與呼嚕互動**：滑鼠移到貓頭上自動切換為黑白描邊小手游標，來回撫摸即觸發慵懶細眯眼表情，並伴隨 Web Audio 即時合成的溫柔貓咪呼嚕聲（預設開啟，可隨時開關，不干擾自身鍵鼠聲音）。
- **錯落彈跳 3D 按鍵氣泡**：鍵盤上方即時彈出白底立體鍵帽，支援一鍵隱藏（輸密碼更安心）。
- **智慧滑鼠穿透 & 系統匣**：透明區域自動點選穿透不遮擋辦公或遊戲，右鍵貓咪或系統匣可一鍵切換外觀、使用 **20%–150% 絲滑滑桿**無級調節尺寸、開關 MCP 服務並**一鍵複製 MCP 設定**。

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
git clone https://github.com/qianyiai/kurocat.git
cd kurocat
npm install
npm run tauri:dev      # 本機熱更新除錯
npm run tauri:build    # 編譯 Release 執行檔與安裝檔
```

## 📄 開源協議與致謝

本專案基於 [MIT License](LICENSE) 開源。

- 內建皮膚 **🐳 大肥魚（鯨魚娘）** 執行時素材基於 MIT 開源專案 [PC2005-cloud/dsh-pet](https://github.com/PC2005-cloud/dsh-pet)（參考衍生 [QCYTSN/dsh-dafeiyu](https://github.com/QCYTSN/dsh-dafeiyu)）製作，完整許可宣告見 `src/assets/dafeiyu/LICENSE-MIT.txt`。

- 鍵鼠互動、頭部視差及多鍵後腳行為，參考 [chanke17/KuroCat](https://github.com/chanke17/KuroCat) 的 MIT 開源實作重新整合。完整來源與授權聲明見 [第三方授權與致謝](docs/THIRD_PARTY_NOTICES.md)。

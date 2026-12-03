# AI 聯動：現況與正式接入規格

## 範圍

不移植 CoolCat 的 macOS 專用 DistributedNotificationCenter 或漫遊視窗到跨平台主線。CoolCat 的 ClaudeBridge.swift 僅為生命週期 hook、非阻塞中繼及多會話管理研究參考。TapPet 仍使用同一隻鍵盤前貓咪及共用雙渲染器。AI 舉牌的空間原型不列正式功能。

目前：src/aiActivity.ts、RendererHost、src-tauri/src/mcp.rs 已有匿名事件入口 report_ai_state；使用者需啟用 MCP HTTP 及 AI 狀態。官網僅模擬，不連接真實工具。真實 hook 安裝器、持久會話提示、來源區分、心跳與實機測試均尚未完成。

## 來源及事件

- Claude Code：使用者級 ~/.claude/settings.json 的 hooks（Windows 為使用者家目錄下相同結構）。
- Codex：~/.codex/hooks.json；如使用 CODEX_HOME 則以實際目錄為準。新增非管理 hook 需在 Codex 內信任後才生效。
- 官方文件：https://code.claude.com/docs/en/hooks
- Codex 官方 hooks：https://learn.chatgpt.com/docs/hooks
- CoolCat 原始研究快照：https://github.com/frankorbit/CoolCat/blob/c828f44acdf3066248f385e1bf4df3c5aeec0b9d/Sources/ClaudeBridge.swift

| 生命週期 | 正式事件對應 |
| --- | --- |
| UserPromptSubmit | working |
| PreToolUse | command |
| PermissionRequest / 支援的等待通知 | waiting（僅提醒，絕不批准） |
| PostToolUse | 根據其他尚未結束工具回到 command 或 working |
| PostToolUseFailure（Claude Code） | 單次工具失敗可恢復，不誤判整輪失敗 |
| Stop | done，代表本輪回應結束而非證明所有任務成功 |
| StopFailure（支援時） | error |
| Interrupt（Codex） | interrupted |
| SessionEnd | 移除該會話；不捏造完成 |

事件名與安裝格式需依實際客戶端版本驗證。SessionStart 不等於開始工作。Claude Code 並非所有版本都提供中斷 hook，應有逾時清理，不從全域 Esc 猜測任意會話。

## 接收流程與隱私

Hook 啟動短命本機 relay，從 stdin 讀 JSON，只取生命週期、來源及匿名會話 ID；不得保存或轉送提示詞、命令、工具參數、回傳內容、檔案路徑、電子郵件或權杖。現有 MCP 僅接受 sessionId（1–64 個 ASCII 字元）與 state 六種值，來源可先用 c-/x- 匿名前綴區隔。不可直接傳入整個 hook payload。正式接收器應處理並行工具、事件順序、個別會話等待、心跳及終止，並透過既有共用狀態機呈現。現在的 120 秒逾時要求心跳，不能宣稱長任務已接通。

Relay 必須僅本機傳輸、不阻塞工具、無 stdout、正常退出，不改變任何權限決策。未執行 TapPet 時不影響 AI。不同平台的本機 IPC 或經驗證的 loopback 入口需分開驗收。首次安裝必須由使用者明確同意；備份配置、只新增或移除 TapPet 自己的 hook、保留既有 hook，發現異常格式停止寫入。

## 驗收標準

- Windows 優先驗收兩套工具本機真實會話；macOS/Linux 分別確認。
- 實際收到事件才顯示已連線；寫入設定不等於接通。
- 多會話分離，等待批准不得被另一會話完成覆蓋。
- 2.5D / 3D 顯示一致；保留鍵盤前貓咪，不啟動實驗漫遊角色。
- 無網路外傳，無自動授權，停用 / 解除安裝後無殘留 TapPet hook。
- 無真實事件、網路端或遠端工作區不宣稱可讀取本機 hook。

## 2026-12-02 Windows 聯動修正與診斷

- Windows Hook 使用 PowerShell 顯式建立子程序並傳遞 UTF-8 stdin，等待原生轉送程式讀取服務回覆；舊版 Hook 指令須由使用者按「更新舊版聯動」重新安裝並在 Codex 信任新的指令。既有其他 Hooks 保留。
- 服務回覆必須確認 dispatched；介面分開顯示 MCP 健康、最後一次轉送、服務派送及桌寵狀態機接收。手動測試獨立，不能當成真實 Codex 連線證據。只保存最後一次事件類型、時間及固定結果代碼，不保存工作內容。
- 註冊 Interrupt 及 PreModelRequest，仍保留防窺、暫停與本機限制。尚須使用實際 Windows Codex 工作階段驗收；120 秒沒有新事件仍可能逾時，不宣稱長任務心跳已完成。

## 發布驗證門檻

Windows / macOS / Linux 的滾動開發下載包，須成功編譯、封裝、通過平台啟動或封裝檢查，並確認相同提交的本平台原生整合及 WebGL 成功，才允許更新公開下載。完整互動回歸及官網驗證保留原始結果，不阻擋開發測試包；發布當時的驗證狀態、連結與 SHA 寫入 Release 和網站資料。核心失敗或未確認時保留舊版；不得將開發測試版標為正式穩定版。正式標籤仍只建立草稿，正式發布前須確認全部驗證與實機結果。其他平台的失敗或取消不阻止本平台發布。

## 2026-12-03 待機前腿視覺基準

使用者確認目前官網的 3D 待機前腿外觀正常，保留該版角色幾何，不調整肩根、掌端、管徑、身體比例、項圈或 2.5D。原本的胸腹重疊檢查是 CPU 代理取樣，不等於實際畫面缺陷；已核准且雜湊完全一致的幾何只將該項既有數值差異列為警告，保留每圈數據。若幾何變更則恢復原重疊門檻。側面直線、外緣、肩根接合、掌端接觸及雙爪間距仍是硬性檢查。不宣稱已證明完全無幾何重疊。

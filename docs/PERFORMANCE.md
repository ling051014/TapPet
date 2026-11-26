# GPU／CPU 效能重構

參考 [qianyiai/kurocat v5.1.0](https://github.com/qianyiai/kurocat/releases/tag/v5.1.0)，針對目前 KuroCat-TW 的 Catta 角色、筆電／108 鍵、RGB 側壁及獨立設定架構重新適配；不覆蓋現有造型與輸入系統。

- 3D 鍵帽的頂面、側壁、底面改用三個 InstancedMesh，RGB 主題另使用第四個側壁批次。每顆鍵的字元與按下／放開配色由同一張圖集切換；鍵帽原有幾何及按鍵落點保留。布局或配色更新時釋放舊批次、圖集與不再使用的外殼／遮罩資源。
- 軀幹變形移至 Vertex Shader，頂點、UV 與花紋的 rest 座標保持固定；原有 CPU 變形公式只保留給需要撫摸命中測試時的不可見代理。臉、尾巴、前後腳在每次真正繪製前更新幾何，物理子步進仍完整進行。
- 2.5D 無按壓、非 RGB、無隱私遮罩時重用離屏鍵盤圖；活動狀態維持原有逐鍵透視及繪製順序，底座使用快取。換配色、排列、方向、縮放及解析度時重新建立。
- 自適應：活動 60 FPS、偵測到遊戲時活動 30 FPS、閒置 20 FPS、睡眠 10 FPS；流暢模式 60 FPS。遊戲偵測不再依賴自動戴耳機。高更新率螢幕使用幀期限，輸入喚醒不得繞過控幀上限。OBS 同步相同設定。
- Windows Raw Input 接收器合併高頻滑鼠移動，約 8ms 查詢游標一次，低頻定時器補送最後一筆位移；點擊、滾輪及鍵盤事件仍直接派送，維持注音和隱私閘門。不改動真實游標、不注入遊戲。

## 驗證與限制

`scripts/check-render-performance.mjs` 驗證實際 WebGL 繪製批次、按壓矩陣、圖集、RGB、隱私遮罩、GPU 軀幹靜態頂點與撫摸代理、2.5D 快取及配置切換，將 Draw Calls 等數值寫入 CI artifact 的 performance.json。舊版每鍵三個面各自提交，RGB 再增加一次側壁繪製；這是可從程式碼推導的結構性基準，而非上游顯卡實測。

CI 使用軟體 WebGL，不將上游公布的 GPU 百分比或加速倍率當作 TW 的實測結果。Windows 實機 CPU／GPU 使用率、功耗與遊戲相容性仍須在相同解析度、主題、鍵盤配列、渲染模式及前景程式下量測。

## 2026-11-26 相容與效能整合

- 桌面 WebView2 的兩個視窗使用相同背景排程參數；保留有界動畫補償，不保證獨占全螢幕可見。
- 2.5D 停留 8 秒後回收 3D WebGL context，context lost 不重用舊引擎；切回時重新套用既有設定。隱藏的設定視窗超過 30 秒回收，下次重新建立。
- Windows 遊戲權限提示只讀取程序中繼資料與權杖；需使用者確認才提權。工作階段鎖定／解除與裝置切換清除過期輸入，不使用 1.4 秒或 2 秒強制釋放。
- 音訊裝置切換重建呼嚕音訊圖；3D resize 同步新的螢幕 DPR。
- 參考 [qianyiai/kurocat v5.1.2](https://github.com/qianyiai/kurocat/releases/tag/v5.1.2) 與 [權限提示](https://github.com/qianyiai/kurocat/commit/ed68be6802bec1ea8994a85b93642a55a7bf7c43)，以 TW 現有程式獨立適配；CI 及實機效能仍需驗證。

- 桌面端單一實例使用作業系統互斥鎖（Windows）或檔案鎖（macOS／Linux），正常退出及意外終止均由 OS 回收；不阻擋 MCP stdio 子程序。第二次啟動會結束，不新增視窗。跨平台打包工作流程變更時執行主線測試建置，只有版本標籤才上傳 Release。

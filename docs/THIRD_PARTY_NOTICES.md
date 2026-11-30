# 第三方授權聲明

TapPet 的部分鍵鼠行為協調設計參考並重新實作自 [chanke17/KuroCat](https://github.com/chanke17/KuroCat)，包含滑鼠快速移動時的捕獵狀態、2.5D 眼睛與頭部反應、持續按住多鍵時的前後爪分配，以及閒置狀態轉換。

來源採用 MIT 授權。以下保留原作者的英文授權聲明原文（法律授權文字不翻譯）。

---

MIT License

Copyright (c) 2026 chanke17

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

## qianyiai/KuroCat 追加整合

Three.js 3D 渲染、3D 鍵鼠、材質及部分更新與互動演算法參考並移植自 [qianyiai/kurocat v5.0.1](https://github.com/qianyiai/kurocat/tree/825fb7a5065c533c65feb495af2bdf8a2f6ba471)，遵循專案根目錄 MIT 授權；保留原著作權聲明。三個 3D 原始碼檔案：`src/catEngine3d.ts`、`src/keyboard3d.ts`、`src/furShader3d.ts`。Three.js（MIT）及其型別相依套件由 npm 鎖定檔管理。

## Catta v1.1 角色程式適配

角色建模、曲面五官、紋路及部分動畫移植自 [heavenambulance123/Catta](https://github.com/heavenambulance123/Catta) 的 v1.1 免安裝包（cat3d.js）。Copyright (c) 2026 heavenambulance123。上游公開儲存庫標示 [MIT License](https://github.com/heavenambulance123/Catta/blob/main/LICENSE)，作者公開說明可自行修改；便攜包較舊 README 的再發布說明仍有差異，詳見 [整合紀錄](CATTA_MOTION_REFERENCE.md)。未使用上游 EXE、圖示及頭像圖片。

MIT License

Copyright (c) 2026 heavenambulance123

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.


## Linux X11 相容性

XRecord 輸入與 Linux 實體鍵碼映射適配自 [qianyiai/kurocat main@4bd3893](https://github.com/qianyiai/kurocat/commit/4bd389383a6e9f701148684f10e5303307230f19)，保留原 MIT 授權；未引入 evdev 裝置監聽或提升權限。

MIT License

Copyright (c) 2026 KuroCat Contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.



## macOS / Linux 相容性追加參考

AppKit 被動 NSEvent 備援及 WebKitGTK DMA-BUF / SHM 選擇參考 [qianyiai/kurocat v5.1.3](https://github.com/qianyiai/kurocat/tree/v5.1.3)，沿用前述 KuroCat Contributors MIT 授權聲明。TW 另外套用原生隱私閘門、不繞過 Secure Event Input、不強制 XWayland，不使用 evdev 或 root 權限。

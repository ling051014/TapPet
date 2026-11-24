import {copyFileSync,existsSync} from 'node:fs';
const dir=new URL('../src-tauri/icons/',import.meta.url);
for(const name of ['32x32.png','128x128.png','128x128@2x.png','icon.ico','icon.icns','icon.png']){
  if(!existsSync(new URL(name,dir)))throw Error('缺少品牌圖示 '+name);
}
copyFileSync(new URL('32x32.png',dir),new URL('tray-icon.png',dir));
console.log('EXE、安裝程式、macOS 與系統匣統一使用官網 Logo');

// 預設產生 16 張頭像 + 16 張待機圖；--all 可產生目前所有行為圖鑑。
import {createServer} from 'vite';
import {chromium} from 'playwright';
import {mkdirSync,writeFileSync,readFileSync,existsSync,mkdtempSync,cpSync,rmSync,renameSync} from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
const all=process.argv.includes('--all'),out=path.resolve('website/public/preview-assets');
const temp=mkdtempSync(path.join(os.tmpdir(),'tappet-web-previews-'));
const server=await createServer({configFile:path.resolve('vite.web.config.ts'),server:{host:'127.0.0.1',port:0,strictPort:false}});
let browser;
try{
  await server.listen();
  const address=server.httpServer.address();assert(address&&typeof address!=='string');
  const url='http://127.0.0.1:'+address.port+'/__web-previews';
  browser=await chromium.launch({headless:true,args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const page=await browser.newPage({viewport:{width:540,height:456},deviceScaleFactor:2});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'&&/THREE.WebGLProgram|shader error/i.test(m.text()))errors.push(m.text());});
  await page.route(url,route=>route.fulfill({contentType:'text/html',body:'<!doctype html><html><body style="margin:0"></body></html>'}));
  await page.goto(url);await page.evaluate(()=>document.fonts.ready);
  const {version,jobs}=await page.evaluate(async all=>{const m=await import('/src/previewAssetExport.ts');return {version:m.previewVersion,jobs:m.previewAssetList(all)};},all);
  assert(/^[a-f0-9]{20}$/.test(version));assert.equal(new Set(jobs.map(j=>j.key)).size,jobs.length);
  assert.equal(jobs.filter(j=>j.kind==='avatar').length,16);
  if(!all)assert.equal(jobs.length,32);
  for(const [i,job] of jobs.entries()){
    const data=await page.evaluate(async job=>{const m=await import('/src/previewAssetExport.ts');return m.exportPreviewAsset(job);},job);
    const file=path.join(temp,job.key);mkdirSync(path.dirname(file),{recursive:true});writeFileSync(file,Buffer.from(data.split(',')[1],'base64'));
    if((i+1)%16===0||i===jobs.length-1)console.log((i+1)+'/'+jobs.length+' '+job.key);
  }
  await page.evaluate(async()=>{const m=await import('/src/previewAssetExport.ts');m.disposePreviewAssets();});
  assert.deepEqual(errors,[]);
  // 成功產完才寫入公開資料夾及清冊，失敗不覆蓋原本清冊。
  await browser.close();browser=null;await server.close();
  const target=path.join(out,version);mkdirSync(target,{recursive:true});cpSync(temp,target,{recursive:true});
  let previous=[];const manifest=path.join(out,'manifest.json');
  if(existsSync(manifest)){
    try{const data=JSON.parse(readFileSync(manifest,'utf8'));if(data.version===version&&Array.isArray(data.files))previous=data.files.filter(key=>typeof key==='string'&&/^(avatar|state)\/(2d|3d)\/[a-z0-9-]+(?:\/[a-z0-9-]+)?\.(png|webp)$/.test(key)&&existsSync(path.join(target,key)));}catch{}
  }
  const files=[...new Set([...previous,...jobs.map(j=>j.key)])].sort();
  writeFileSync(manifest+'.tmp',JSON.stringify({version,files},null,2)+'\n');renameSync(manifest+'.tmp',manifest);
  console.log('網站預產素材：'+files.length+' 張，版本 '+version+'。重新執行 npm run build:web 即可使用。');
}finally{
  await browser?.close();await server.close().catch(()=>{});rmSync(temp,{recursive:true,force:true});
}

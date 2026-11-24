import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

mkdirSync('webgl-preview', { recursive:true });
const browser=await chromium.launch({headless:true,args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try {
  const page=await browser.newPage({viewport:{width:540,height:456},deviceScaleFactor:1});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  // 使用相同的 Vite origin 載入真正引擎，但不渲染整頁 128 張 2D 圖。
  const url='http://127.0.0.1:5173/kurocat/__webgl-smoke';
  await page.route(url,route=>route.fulfill({contentType:'text/html',body:'<!doctype html><html><body style="margin:0"><div style="width:540px;height:456px;position:relative"><canvas id="pet" width="540" height="456" style="width:100%;height:100%"></canvas></div></body></html>'}));
  await page.goto(url);
  const result=await page.evaluate(async()=>{
    const {RendererHost}=await import('/kurocat/src/previewExport.ts');
    const {BUILTIN_WEB_CATS}=await import('/kurocat/src/builtinCats.ts');
    const canvas=document.querySelector('#pet');
    const host=new RendererHost(canvas,{embedded:true});
    if(await host.setRenderMode('3d')!=='3d')throw Error('WebGL 初始化失敗');
    const e=host.three;
    const render=(frames=8)=>{
      for(let i=0;i<frames;i++)e.update(1/60);
      e.renderer.render(e.scene,e.camera);
      const gl=e.renderer.getContext(),w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
      const pixels=new Uint8Array(w*h*4);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
      let visible=0;for(let i=3;i<pixels.length;i+=4)if(pixels[i]>20)visible++;
      if(visible<500)throw Error('WebGL 畫面空白');
      return e.renderer.domElement.toDataURL('image/png');
    };
    const shots={};
    for(const skin of BUILTIN_WEB_CATS){
      host.setCatAppearance(skin.id,skin);shots[skin.id]=render();
    }
    host.setKeyboardConfig('108','viewer');host.setTailKeyConfig('off',[]);
    host.bubbleInputMode='zhuyin';host.showKeyBubbles=true;
    host.onKeyDown(65,false,true);host.onKeyDown(83,false,true);host.onKeyDown(68,false,true);
    if(!e.hindKey||e.keyHeld.size!==3)throw Error('三鍵後腳未分配');
    shots['three-keys']=render(20);
    host.setPrivacyMode(true);host.onKeyDown(70,false,true);
    if(e.keyHeld.size||e.hindKey||e.popups.length)throw Error('隱私模式未清理輸入');
    shots['privacy']=render(20);
    host.setPrivacyMode(false);
    host.setTailKeyConfig('custom',['enter']);host.onKeyDown(13,false);
    if(!e.tailHeld.size||e.hindKey)throw Error('尾巴按鍵未分配');
    shots['tail-key']=render(20);
    host.onKeyUp(13);
    if(e.tailHeld.size)throw Error('尾巴放開事件未清理');
    host.setTailKeyConfig('off',[]);
    host.setCollar('pink');host.setHeadphones(true);
    shots['accessories']=render();
    if(await host.setRenderMode('2d')!=='2d'||canvas.style.opacity==='0')throw Error('無法回復 2D');
    host.stop();
    return {shots,count:BUILTIN_WEB_CATS.length};
  });
  assert.equal(result.count,8);
  for(const [name,data] of Object.entries(result.shots)){
    assert(data.startsWith('data:image/png;base64,'));
    writeFileSync('webgl-preview/'+name+'.png',Buffer.from(data.split(',')[1],'base64'));
  }
  assert.deepEqual(errors,[]);
  console.log('八款 WebGL 實際圖像、三鍵後腳、隱私、尾巴、配件及回復 2D 通過');
} finally { await browser.close(); }

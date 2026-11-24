import {chromium} from 'playwright';
import {mkdirSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
mkdirSync('webgl-preview',{recursive:true});
const browser=await chromium.launch({headless:true,args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 for(const [kind,embedded,dpr] of [['website',true,1],['desktop',false,2]]){
  const page=await browser.newPage({viewport:{width:540,height:456},deviceScaleFactor:dpr});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'&&/THREE.WebGLProgram|shader error/i.test(m.text()))errors.push(m.text());});
  const url='http://127.0.0.1:5173/kurocat/__shared-frame';
  await page.route(url,r=>r.fulfill({contentType:'text/html',body:'<!doctype html><html><body style="margin:0"><div id="viewport" style="position:relative;width:100vw;height:100vh"><canvas id="pet" style="width:100%;height:100%"></canvas></div></body></html>'}));
  await page.goto(url);
  const result=await page.evaluate(async({embedded})=>{
   const {RendererHost}=await import('/kurocat/src/previewExport.ts');
   const canvas=document.querySelector('#pet'),viewport=document.querySelector('#viewport');
   const host=new RendererHost(canvas,{embedded}),o=host.original,checks=[],shots={};
   const need=(ok,msg)=>{if(!ok)throw Error(msg);};
   for(const [w,h] of (embedded?[[380,390],[540,456],[720,420]]:[[540,456]])){
    if(embedded){viewport.style.width=w+'px';viewport.style.height=h+'px';host.resize();}
    for(const layout of ['laptop','108']){
     host.setKeyboardConfig(layout,'cat');
     for(const scale of [.2,.5,1,1.5]){
      await host.setRenderMode('2d');host.setRenderScale(scale);o.kbBounce=0;o.render();
      const cssW=canvas.clientWidth,cssH=canvas.clientHeight,px=canvas.width/cssW,py=canvas.height/cssH;
      const frame=o.getRenderFrame(),cam=o.getDeskCamera(),top=o.keyboardRectangle(0,0,cam.wallHeight),bottom=o.keyboardRectangle(0,0,0);
      const a=o.keyboardLocalToWorld(top.bl),b=o.keyboardLocalToWorld(top.br);
      const c=o.keyboardLocalToWorld({x:(bottom.bl.x+bottom.br.x)*.5,y:(bottom.bl.y+bottom.br.y)*.5});
      const expected={width:(b.x-a.x)*frame.scale/px,center:(frame.offsetX+(a.x+b.x)*.5*frame.scale)/px,bottom:(frame.offsetY+c.y*frame.scale)/py};
      if(scale===1)shots[layout+'-'+w+'x'+h+'-25d']=canvas.toDataURL('image/png');
      need(await host.setRenderMode('3d')==='3d','3D 初始化失敗');
      const e=host.three;e.sOrbitAz.set(0);e.sOrbitEl.set(24.5);e.resetOrbit();e.update(1/60);
      const r=e.desk.getBoardFrontReference(),left=r.left.project(e.camera),right=r.right.project(e.camera),base=r.bottom.project(e.camera);
      const actual={width:(right.x-left.x)*cssW*.5,center:((left.x+right.x)*.25+.5)*cssW,bottom:(.5-base.y*.5)*cssH};
      for(const k of ['width','center','bottom'])need(Math.abs(actual[k]-expected[k])<1.5,'顯示基準不一致：'+layout+'/'+scale+'/'+k+' '+JSON.stringify({expected,actual}));
      need(host.scale===scale&&o.renderScale===scale&&e.renderScale===scale,'模式切換更改縮放設定');
      need(canvas.clientWidth===cssW&&canvas.clientHeight===cssH,'模式切換更改畫布尺寸');
      if(scale===1){
       e.renderer.render(e.scene,e.camera);
       const gl=e.renderer.getContext(),pixels=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);
       gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
       need(pixels.some((v,i)=>i%4===3&&v>20),'3D 畫面空白');
       shots[layout+'-'+w+'x'+h+'-3d']=e.renderer.domElement.toDataURL('image/png');
      }
      checks.push({layout,w:cssW,h:cssH,scale,expected,actual});
      await host.setRenderMode('2d');need(o.renderScale===scale,'回到 2.5D 時縮放遺失');
     }
    }
   }
   return {checks,shots};
  },{embedded});
  assert.deepEqual(errors,[]);
  for(const [name,source] of Object.entries(result.shots))writeFileSync('webgl-preview/shared-'+kind+'-'+name+'.png',Buffer.from(source.split(',')[1],'base64'));
  writeFileSync('webgl-preview/shared-'+kind+'.json',JSON.stringify(result.checks,null,2));
  console.log(kind+': '+result.checks.length+' 組尺寸、定位及切換驗證通過');await page.close();
 }
}finally{await browser.close();}

import {chromium} from 'playwright';
import {mkdirSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
mkdirSync('webgl-preview',{recursive:true});
const browser=await chromium.launch({headless:true,args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:540,height:456},deviceScaleFactor:1});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error'&&/THREE.WebGLProgram|shader error/i.test(m.text()))errors.push(m.text());});
 const url='http://127.0.0.1:5173/kurocat/__performance';
 await page.route(url,r=>r.fulfill({contentType:'text/html',body:'<!doctype html><html><body style="margin:0"><div style="position:relative;width:540px;height:456px"><canvas id="pet" width="540" height="456" style="width:100%;height:100%"></canvas></div></body></html>'}));
 await page.goto(url);
 const result=await page.evaluate(async()=>{
   const {RendererHost}=await import('/kurocat/src/previewExport.ts');
   const host=new RendererHost(document.querySelector('#pet'),{embedded:true});
   if(await host.setRenderMode('3d')!=='3d')throw Error('效能驗收：WebGL 初始化失敗');
   const e=host.three,desk=e.desk,shots={},metrics=[];
    const work={idleKeySyncs:0,recursiveBoardUpdates:0,recursiveCatUpdates:0,closedEyeVertexWrites:0};
   const need=(ok,msg)=>{if(!ok)throw Error(msg);};
   const step=(n=1)=>{for(let i=0;i<n;i++)e.update(1/60);};
   const draw=(name)=>{
     const counts=new Map();
     const meshes=desk.capBatches;
     for(const m of meshes)m.onBeforeRender=()=>counts.set(m,(counts.get(m)||0)+1);
     e.renderer.render(e.scene,e.camera);
     for(const m of meshes)m.onBeforeRender=()=>{};
     if(name)shots[name]=e.renderer.domElement.toDataURL('image/png');
     return {keyDraws:[...counts.values()].reduce((a,b)=>a+b,0),calls:e.renderer.info.render.calls,textures:e.renderer.info.memory.textures,geometries:e.renderer.info.memory.geometries};
   };
   const rgb={shell:'#17212b',key:'#2b3948',accent:'#347c91',pressed:'#7045a0'};
   for(const layout of ['laptop','108']){
     host.setKeyboardConfig(layout,'cat');host.setKeyboardColors({});
     step(3);const n=desk.keys.size;let k=desk.keys.get('w');
     need(n>0&&desk.capBatches.length===4&&desk.capBatches.every(m=>m.isInstancedMesh&&m.count===n),'每鍵未批次化');
     need([...desk.keys.values()].every(x=>!x.holder.visible),'仍逐鍵送出 draw call');
     const idle=draw('perf-'+layout+'-idle');
     need(idle.keyDraws===3,'非 RGB 鍵帽必須只有三次實際繪製: '+JSON.stringify(idle));
     // 實際送至 GPU 的批次頂面 UV 必須與鍵帽邊線對齊，且完整覆蓋 0..1。
     const verifyTopUV=()=>{
       const geo=desk.capBatches[1].geometry,p=geo.attributes.position,uv=geo.attributes.uv;
       let loU=1,hiU=0,loV=1,hiV=0;
       for(let i=0;i<geo.index.count;i++){
         const n=geo.index.getX(i),u=uv.getX(n),v=uv.getY(n);
         need(Math.abs(u-(.5+p.getX(n)/.8))<1e-5&&Math.abs(v-(.5-p.getZ(n)/.8))<1e-5,'鍵帽 UV 仍與實體邊緣斜交');
         loU=Math.min(loU,u);hiU=Math.max(hiU,u);loV=Math.min(loV,v);hiV=Math.max(hiV,v);
       }
       need(Math.abs(loU)<1e-5&&Math.abs(loV)<1e-5&&Math.abs(hiU-1)<1e-5&&Math.abs(hiV-1)<1e-5,'頂面紋理未完整映射');
     };
     const verifyGlyphs=()=>{
       // 預設淺色鍵帽上的深色字元：從實際貼圖量測像素，再乘實體鍵帽尺寸。
       const glyphRatio=id=>{
         const key=desk.keys.get(id);if(!key)return null;
         const c=key.idleMap.image,p=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
         let x0=c.width,y0=c.height,x1=-1,y1=-1;
         for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++){
           const i=(y*c.width+x)*4;
           if(p[i]<100&&p[i+1]<100&&p[i+2]<100){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);}
         }
         need(x1>x0&&y1>y0,'鍵帽字元遺失：'+id);
         const scale=key.holder.children[0].scale;
         return ((x1-x0+1)/c.width*scale.x)/((y1-y0+1)/c.height*scale.z);
       };
       for(const [a,b] of [['lshift','rshift'],['enter','np_ent']]){
         const x=glyphRatio(a),y=glyphRatio(b);
         if(x!==null&&y!==null)need(Math.abs(x/y-1)<.30,'長形鍵帽字元比例不一致：'+a+'/'+b+' '+x+'/'+y);
       }
     };
     need(Math.abs(desk.boardH-.058)<1e-6&&Math.abs(desk.capH-(layout==='108'?.048:.042))<1e-6,'底座未減薄或鍵帽厚度被改動');
     verifyTopUV();verifyGlyphs();
     draw('slim-'+layout+'-cat');
     host.setKeyboardConfig(layout,'viewer');step(3);
     verifyTopUV();verifyGlyphs();draw('slim-'+layout+'-viewer');
     host.setKeyboardConfig(layout,'cat');step(3);k=desk.keys.get('w');
     const slot=()=>Array.from(desk.atlasRects.array.slice(k.batchIndex*4,k.batchIndex*4+4));
     const old=slot(),oldY=desk.capBatches[1].instanceMatrix.array[k.batchIndex*16+13];
     host.onKeyDown(0x57,false,false);step(8);
     need(k.batchActive&&slot().some((v,i)=>v!==old[i]),'按下時未切換圖集區域');
     need(desk.capBatches[1].instanceMatrix.array[k.batchIndex*16+13]<oldY,'實際鍵帽批次未下沉');
     need(k.depth<=.032001,'鍵帽按壓行程被意外修改');
     const pressed=draw('perf-'+layout+'-pressed');need(pressed.keyDraws===3,'按下增加了逐鍵 draw call');
     host.onKeyUp(0x57);step(90);need(!k.batchActive&&slot().every((v,i)=>v===old[i]),'放開後圖集未復原');
     host.setKeyboardColors(rgb);step(3);
     const lit=draw('perf-'+layout+'-rgb');
     need(lit.keyDraws===4,'RGB 側壁未使用單一批次');
     need(desk.rgbBatch.geometry.type==='CylinderGeometry'&&desk.rgbBatch.geometry.parameters.openEnded===true,'RGB 並非原側壁幾何');
     const oldColor=desk.rgbBatch.instanceColor.array.slice();step(35);
     need(desk.rgbBatch.instanceColor.array.some((v,i)=>v!==oldColor[i]),'RGB 批次色相未流動');
     host.setPrivacyMode(true);step(60);need(draw().keyDraws===3,'隱私遮罩仍顯示 RGB 側壁');
     host.setPrivacyMode(false);step(60);
     metrics.push({layout,keys:n,previousKeyDraws:{normal:n*3,rgb:n*4},actual:{idle,pressed,rgb:lit}});
   }
   const torso=e.bodyGeo.attributes.position,rest=Array.from(torso.array),version=torso.version;
   const before=e.furSystem.uniforms.uTorsoRotation.value.clone();
   e.headRot.yaw=before.y+.3;e.deformCatBody();
   need(torso.version===version&&rest.every((v,i)=>v===torso.array[i]),'軀幹仍在 CPU 更新渲染頂點');
   need(e.furSystem.uniforms.uTorsoRotation.value.y!==before.y,'GPU 軀幹姿態未更新');
   e.refreshBodyHitMesh();
   need(e.bodyHitMesh.visible===false&&e.bodyHitMesh.geometry.attributes.position.array.some((v,i)=>v!==rest[i]),'撫摸命中代理未變形');
   step();draw('perf-gpu-torso');
   host.setKeyboardColors({});host.clearHeldInputs();step(120);
   const oldSync=desk.syncKeyBatch.bind(desk);desk.syncKeyBatch=(...args)=>{work.idleKeySyncs++;return oldSync(...args);};
   desk.update(1/60,false,false,0,0);desk.syncKeyBatch=oldSync;
   need(work.idleKeySyncs===0,'靜止鍵帽仍逐顆同步：'+work.idleKeySyncs);
   const oldBoard=desk.boardGroup.updateMatrixWorld.bind(desk.boardGroup);
   desk.boardGroup.updateMatrixWorld=(...args)=>{work.recursiveBoardUpdates++;return oldBoard(...args);};
   desk.keyTopWorld('w');desk.keyTopWorld('space');desk.boardGroup.updateMatrixWorld=oldBoard;
   need(work.recursiveBoardUpdates===0,'鍵位查詢仍遞迴更新全部子物件');
   const oldRoot=e.catRoot.updateMatrixWorld.bind(e.catRoot);
   e.catRoot.updateMatrixWorld=(...args)=>{work.recursiveCatUpdates++;return oldRoot(...args);};
   e.attachLocal(e.arms[0].shoulderLocal,e.tmpV1);e.catRoot.updateMatrixWorld=oldRoot;
   need(work.recursiveCatUpdates===0,'肢體附著仍遞迴更新整隻貓');
   const face=e.cattaFace;face.update(1,0,0,1,false,false,false,0,0,true);
   const pupil=face.eyes[0].pupil.geometry.attributes.position,versionBefore=pupil.version;
   face.update(1/60,.1,.2,1,false,false,false,0,1,true);
   work.closedEyeVertexWrites=pupil.version-versionBefore;
   need(work.closedEyeVertexWrites===0,'閉眼仍重建不可見瞳孔');
   const c=document.createElement('canvas');c.width=540;c.height=456;const ctx=c.getContext('2d');
   const o=host.original;host.setKeyboardColors({});host.setKeyboardConfig('laptop','cat');
   o.clearHeldInputs();for(const k of o.keyAnims.values()){k.pressed=false;k.pressAmount=0;}
   o.kbBounce=0;o.privacyClose=0;
   const fn=o.drawKeyboard.bind(o);let calls=0;
   o.drawKeyboard=(...a)=>{calls++;return fn(...a);};
   o.drawCachedKeyboard(ctx);ctx.clearRect(0,0,540,456);o.drawCachedKeyboard(ctx);
   need(calls===1,'2D 閒置鍵盤未重用');
   const pixels=ctx.getImageData(0,0,540,456).data;
   need(pixels.some((v,i)=>i%4===3&&v>20),'2D 快取畫面空白');
   host.setKeyboardColors({shell:'#abcdef'});o.drawCachedKeyboard(ctx);need(calls===2,'配色沒有使快取失效');
   host.setKeyboardConfig('108','viewer');o.drawCachedKeyboard(ctx);need(calls===3,'配置沒有使快取失效');
   host.setKeyboardColors(rgb);o.drawCachedKeyboard(ctx);o.drawCachedKeyboard(ctx);need(calls===5,'RGB 被錯誤凍結在快取');
   // Exact path geometry is reused without changing hue or brightness.
   const spec=o.keyOrderCache[0],quad=o.getKeyFootprint(spec),cap=o.getKeycapGeometry(quad,0);
   const upper=cap.wallSection(.46),lower=cap.wallSection(.18);
   o.drawKeycapRgbSidewall(ctx,lower,upper,'#ff4080',.4);
   const rgbPaths=o.rgbSidePaths.get(upper);
   o.drawKeycapRgbSidewall(ctx,lower,upper,'#40ff80',.9);
   need(rgbPaths?.paths.length===3&&o.rgbSidePaths.get(upper)===rgbPaths,'RGB 側壁路徑未重用');
   work.rgbPathReuse=true;
   // 模式切換後可回收舊 WebGL context 並重建，而不是留著失效的引擎。
   host.setCollar('#17d3b5');await host.setRenderMode('2d');host.release3D();
   need(host.three===null&&host.surface===null,'WebGL 資源未釋放');
   need(await host.setRenderMode('3d')==='3d'&&host.three!==e,'釋放後無法重建 3D');
   need(host.three.collarMat.color.getHexString()==='17d3b5','重建 3D 遺失項圈設定');
   await host.setRenderMode('2d');host.release3D();
   const cycles=[];
   for(let i=0;i<4;i++){
     need(await host.setRenderMode('3d')==='3d','連續模式切換無法重建 '+i);
     const engine=host.three;
     engine.update(1/60);engine.renderer.render(engine.scene,engine.camera);
     cycles.push({...engine.renderer.info.memory});
     need(document.querySelectorAll('canvas[data-renderer="3d"]').length===1,'遺留重複 3D 畫布');
     await host.setRenderMode('2d');host.release3D();
     need(host.three===null&&!document.querySelector('canvas[data-renderer="3d"]'),'3D 畫布未釋放');
   }
   need(cycles.every(c=>c.textures===cycles[0].textures&&c.geometries===cycles[0].geometries),'同配置重建資源數量不一致 '+JSON.stringify(cycles));
   work.rebuildCycles=cycles;
   return {metrics,shots,work};
 });
 assert.equal(errors.length,0,errors.join('\n'));
 for(const [name,data] of Object.entries(result.shots))writeFileSync('webgl-preview/'+name+'.png',Buffer.from(data.split(',')[1],'base64'));
 writeFileSync('webgl-preview/performance.json',JSON.stringify({environment:'Chromium SwiftShader (not hardware GPU benchmark)',layouts:result.metrics,work:result.work},null,2));
 console.log(JSON.stringify(result.metrics));
}finally{await browser.close();}

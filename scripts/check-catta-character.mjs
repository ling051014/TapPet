import {chromium} from 'playwright';
import {mkdirSync,writeFileSync} from 'node:fs';
mkdirSync('webgl-preview',{recursive:true});
const browser=await chromium.launch({headless:true,args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:540,height:456},deviceScaleFactor:1});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 page.on('console',msg=>{if(msg.type()==='error'&&/THREE.WebGLProgram|shader error/i.test(msg.text()))errors.push(msg.text());});
 const url='http://127.0.0.1:5173/__catta-smoke';
 await page.route(url,r=>r.fulfill({contentType:'text/html',body:'<!doctype html><html><body style="margin:0"><div style="position:relative;width:540px;height:456px"><canvas id="pet" width="540" height="456" style="width:100%;height:100%"></canvas></div></body></html>'}));
 await page.goto(url);
 const result=await page.evaluate(async()=>{
   const {RendererHost}=await import('/src/previewExport.ts');
   const {BUILTIN_WEB_CATS}=await import('/src/builtinCats.ts');
   const host=new RendererHost(document.querySelector('#pet'),{embedded:true});
   // 不新增任何預覽狀態；驗證現有渲染器的共用項圈開關及自訂顏色。
   const canvas=document.querySelector('#pet');
   const collarPixels=()=>{
     const p=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
     let n=0;for(let i=0;i<p.length;i+=4)if(p[i]===23&&p[i+1]===211&&p[i+2]===181&&p[i+3]===255)n++;
     return n;
   };
   // 每個品種（包括有鼻口色設定的淺色品種）都不能在一般狀態繪製靜態鼻口。
   const faceCanvas=document.createElement('canvas');faceCanvas.width=128;faceCanvas.height=128;
   const faceCtx=faceCanvas.getContext('2d');faceCtx.translate(64,64);
   const hasFaceInk=()=>faceCtx.getImageData(0,0,128,128).data.some((v,i)=>i%4===3&&v>0);
   for(const skin of BUILTIN_WEB_CATS){
     host.setCatAppearance(skin.id,skin);
     faceCtx.clearRect(-64,-64,128,128);
     host.original.drawProjectedMuzzle(faceCtx,0,'#ff9eac','#55434a');
     if(hasFaceInk())throw Error('一般正面不應繪製靜態鼻口：'+skin.id);
     const oldPose=host.original.idlePose;
     host.original.idlePose={...oldPose,yawn:1};
     host.original.drawProjectedMuzzle(faceCtx,0,'#ff9eac','#55434a');
     host.original.idlePose=oldPose;
     if(!hasFaceInk())throw Error('哈欠應顯示鼻口：'+skin.id);
     host.setCollar('none');host.original.render();const baseline=collarPixels();
     host.setCollar('#17d3b5');host.original.render();
     if(collarPixels()<=baseline)throw Error('2.5D 項圈未繪製：'+skin.id);
     host.setCollar('none');host.original.render();if(collarPixels()!==baseline)throw Error('2.5D 項圈未關閉：'+skin.id);
   }
   host.setCollar('#17d3b5');
   if(await host.setRenderMode('3d')!=='3d')throw Error('Catta 3D 初始化失敗');
   if(!host.three.collarGroup.visible||host.three.collarMat.color.getHexString()!=='17d3b5')throw Error('切換模式遺失自訂項圈');
   host.setCollar('none');
   const e=host.three,shots={};
   const frame=(n=8)=>{for(let i=0;i<n;i++)e.update(1/60);e.renderer.render(e.scene,e.camera);return e.renderer.domElement.toDataURL('image/png');};
   if(e.bodyGeo.attributes.position.count!==45*57+1||e.headMesh.geometry.parameters.widthSegments!==40||e.headMesh.geometry.parameters.heightSegments!==28)throw Error('未使用 Catta 原始 56×44 軀幹和 40×28 頭部');
   // 頭部仍是同一封閉網格，但下臉前面必須具備實際深度，而非球面上新增鼻口貼片。
   const hp=e.headMesh.geometry.attributes.position;
   let rx=0,ry=0,back=0,frontMuzzle=0;
   for(let i=0;i<hp.count;i++){rx=Math.max(rx,Math.abs(hp.getX(i)));ry=Math.max(ry,Math.abs(hp.getY(i)));back=Math.max(back,-hp.getZ(i));}
   for(let i=0;i<hp.count;i++){const x=hp.getX(i),y=hp.getY(i),z=hp.getZ(i);if(z>0&&Math.abs(x)<rx*.35&&y<-ry*.20&&y>-ry*.66)frontMuzzle=Math.max(frontMuzzle,z-back*Math.sqrt(Math.max(0,1-(x/rx)**2-(y/ry)**2)));}
   if(frontMuzzle<.045)throw Error('側面吻部沒有真實網格深度');
   if(e.cattaFace.eyes.length!==2||e.cattaFace.eyes[0].iris.geometry.attributes.position.count!==193)throw Error('未接入 Catta 原始曲面眼睛');
   if(e.tailLimb.fill.mesh.geometry.attributes.position.count!==54*14||e.arms.some(a=>a.limb.fill.mesh.geometry.attributes.position.count!==54*14))throw Error('未接入 Catta 圓頭連續肢體網格');
   for(const skin of BUILTIN_WEB_CATS){host.setCatAppearance(skin.id,skin);shots['catta-3d-'+skin.id]=frame();
      e.cattaFace.update(1,0,0,1,false,false,false,0,0);if(e.cattaFace.eyes.some(x=>x.iris.visible||x.rim.visible||x.pupil.visible||!x.lid.visible))throw Error('閉眼仍顯示橢圓眼部：'+skin.id);
      if(e.arms.some(a=>a.paw.visible))throw Error('前掌仍疊加獨立網格');
      if('lips' in e.cattaFace||'nose' in e.cattaFace||e.cattaFace.mouth.visible||e.cattaFace.tongue.visible)throw Error('一般狀態不應顯示鼻口：'+skin.id);
      for(const [pet,typing,close] of [[true,false,1],[false,true,0],[false,false,1]]){
        e.cattaFace.update(1,0,0,close,pet,typing,false,0,0);
        if(e.cattaFace.mouth.visible||e.cattaFace.tongue.visible)throw Error('非特殊表情出現嘴部：'+skin.id);
      }
    }
   const orange=BUILTIN_WEB_CATS.find(s=>s.id==='orange-tabby');
   host.setCatAppearance(orange.id,orange);
   if(!e.furSystem.uniforms.uCattaCoat.value)throw Error('Catta 原始 UV 紋路未啟用');
   const h=e.headMesh.geometry.attributes.position,headBefore=Array.from(h.array);
   e.headRot.yaw=.3;e.deformCatBody();e.placeHeadAndCollar();
   if(headBefore.some((v,i)=>v!==h.array[i]))throw Error('頭部轉動牽扯網格');
   shots['catta-turn']=frame(1);
    host.addOrbitDelta(400,0);if(e.orbitAzimuthTarget<360)throw Error('環視仍受舊角度限制');host.resetOrbit();
   e.clearHeldInputs();e.wake();e.idleAct={kind:'lick',t0:e.elapsed,dur:3.2,side:1};shots['catta-lick']=frame(60);
   if('lips' in e.cattaFace||'nose' in e.cattaFace)throw Error('不應建立靜態鼻口網格');
    if(!e.cattaFace.tongue.visible||!e.cattaFace.mouth.visible)throw Error('舔爪未同時啟用嘴部及舌頭');
   host.onKeyDown(65,false,true);frame(1);
   if(e.cattaFace.tongue.visible||e.cattaFace.mouth.visible||e.keyHeld.size!==1||e.idleAct!==null)throw Error('真實輸入未打斷舔爪');
   frame(150);if(e.keyHeld.size!==1)throw Error('持續按鍵被自動解除');
   host.onKeyUp(65);e.clearHeldInputs();e.wake();
   e.idleAct={kind:'yawn',t0:e.elapsed,dur:1.9,side:1};shots['catta-yawn']=frame(48);
   if(!e.cattaFace.mouth.visible)throw Error('哈欠未實際啟用');
   host.setPrivacyMode(true);frame(30);
   if(e.cattaFace.mouth.visible||e.cattaFace.eyes.some(x=>x.pupil.visible))throw Error('隱私模式五官未關閉');
   host.setPrivacyMode(false);
   for(const id of ['orange-tabby','calico','ragdoll']){
     const skin=BUILTIN_WEB_CATS.find(s=>s.id===id);host.original.setCatAppearance(id,skin);host.original.render();shots['catta-2d-'+id]=host.original.canvas.toDataURL('image/png');
   }
   // 真實 2.5D、3D 引擎的連續鍵鼠操作不得改變固定座位。
   for(const layout of ['laptop','108']){
     host.setKeyboardConfig(layout,'cat');host.clearHeldInputs();
     const two=host.original,base=[two.catCenterX,two.catTopY,two.catBaseY],root=e.homePos.clone();
     let now=performance.now();
     two.setDemoReplayClock(now);
     for(let i=0;i<150;i++){
       now+=1000/60;two.setDemoReplayClock(now);
       if(i<100&&i%8===0)two.onGlobalMouseMove(.5+.42*Math.sin(i*.12),.5+.38*Math.cos(i*.16));
       if(i===10)two.onMouseDown('left');if(i===100)two.onMouseUp('left');
       if(i>=40&&i%10===0)two.onKeyDown(i%20===0?65:76,false,true);
       if(i>=40&&i%10===5)two.onKeyUp(i%20===5?65:76);
       two.update(1/60,now);
       if([two.catCenterX,two.catTopY,two.catBaseY].some((v,k)=>v!==base[k]))throw Error('2.5D 鍵鼠操作造成座位平移：'+layout);
       if(i===80){two.render();shots['fixed-seat-2d-'+layout]=two.canvas.toDataURL('image/png');}
     }
     two.setDemoReplayClock(null);two.clearHeldInputs();
     e.clearHeldInputs();
     for(let i=0;i<150;i++){
       if(i<100&&i%8===0)e.onGlobalMouseMove(.5+.42*Math.sin(i*.12),.5+.38*Math.cos(i*.16));
       if(i===10)e.onMouseDown('left');if(i===100)e.onMouseUp('left');
       if(i>=40&&i%10===0)e.onKeyDown(i%20===0?65:76,false,true);
       if(i>=40&&i%10===5)e.onKeyUp(i%20===5?65:76);
       e.update(1/60);
       if(e.catRoot.position.distanceTo(root)>1e-8)throw Error('3D 鍵鼠操作造成座位平移：'+layout);
       if(i===80){e.renderer.render(e.scene,e.camera);shots['fixed-seat-3d-'+layout]=e.renderer.domElement.toDataURL('image/png');}
     }
     e.clearHeldInputs();
   }
   host.setKeyboardConfig('laptop','cat');
   return shots;
 });
 for(const [name,data] of Object.entries(result))writeFileSync('webgl-preview/'+name+'.png',Buffer.from(data.split(',')[1],'base64'));
 if(errors.length)throw Error(errors.join('\n'));
 console.log('Catta 原始建模、曲面眼睛、UV 花紋、肢體、舔爪、哈欠、持續按鍵與隱私檢查通過。');
}finally{await browser.close();}

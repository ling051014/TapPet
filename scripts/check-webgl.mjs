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
  const url='http://127.0.0.1:5173/__webgl-smoke';
  await page.route(url,route=>route.fulfill({contentType:'text/html',body:'<!doctype html><html><body style="margin:0"><div style="width:540px;height:456px;position:relative"><canvas id="pet" width="540" height="456" style="width:100%;height:100%"></canvas></div></body></html>'}));
  await page.goto(url);
  const result=await page.evaluate(async()=>{
    const {RendererHost}=await import('/src/previewExport.ts');
    const {BUILTIN_WEB_CATS}=await import('/src/builtinCats.ts');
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
    // 驗證真實 Canvas 2D 鍵盤底板像素，不以示意圖取代渲染測試。
    const original=host.original;
    const c=document.createElement('canvas');c.width=540;c.height=456;
    const ctx=c.getContext('2d');
    const countColor=(r,g,b)=>{
      const pixels=ctx.getImageData(0,0,c.width,c.height).data;
      let n=0;for(let i=0;i<pixels.length;i+=4)if(pixels[i]===r&&pixels[i+1]===g&&pixels[i+2]===b&&pixels[i+3]===255)n++;
      return n;
    };
    original.setKeyboardConfig('laptop','cat');original.setKeyboardColors({});original.drawKeyboard(ctx);
    if(countColor(212,214,209)>0)throw Error('2D 舊淺灰底板仍存在');
    if(countColor(53,48,65)<10)throw Error('2D 薰衣草預設深色底板沒有實際渲染');
    shots['2d-keyboard-default']=c.toDataURL('image/png');
    ctx.clearRect(0,0,c.width,c.height);original.setKeyboardColors({shell:'#123456'});original.drawKeyboard(ctx);
    if(countColor(15,45,74)<10)throw Error('2D 自訂底板沒有實際渲染');
    shots['2d-keyboard-custom']=c.toDataURL('image/png');
    original.setKeyboardColors({});
    host.setKeyboardColors({shell:'#123456',key:'#abcdef',pressed:'#d9a4ec'});
    if(e.desk.chassis[0].material.color.getHexString()!=='123456')throw Error('3D 自訂底座未套用');
    if(e.desk.keyHitColor.getHexString()!=='d9a4ec')throw Error('3D 按下色未套用');
    shots['custom-keyboard']=render();
    // Verify that actual material/texture changes on the pressed accent key and restores.
    host.setKeyboardColors({shell:'#353041',key:'#f5efff',accent:'#aa8fd5',pressed:'#edc45e'});
    const accentKey=e.desk.keys.get('w'), normalKey=e.desk.keys.get('q');
    if(!accentKey||!normalKey||accentKey.topMat.map!==accentKey.idleMap||normalKey.topMat.map!==normalKey.idleMap)throw Error('鍵帽未使用靜止色貼圖');
    host.onKeyDown(0x57,false,false);
    shots['pressed-accent-key']=render(12);
    if(accentKey.topMat.map!==accentKey.pressedMap||normalKey.topMat.map!==normalKey.idleMap)throw Error('按下色未實際取代 3D 強調色');
    host.onKeyUp(0x57);
    render(45);
    if(accentKey.topMat.map!==accentKey.idleMap)throw Error('放開後未恢復強調色');
    // 驗證 RGB 只在實際斜側壁高度，不接受底板平面或鍵帽頂面光框。
    const rgb={shell:'#17212b',key:'#2b3948',accent:'#347c91',pressed:'#7045a0'};
    const {keyboardCapColor,normalizeKeyboardColors}=await import('/src/previewExport.ts');
    for(const id of ['w','a','s','d'])if(keyboardCapColor(rgb,id)!==rgb.accent||rgb.accent===rgb.key)throw Error('RGB WASD 缺少獨立鍵帽色');
    for(const id of ['q','left','down','up','right'])if(keyboardCapColor(rgb,id)!==rgb.key)throw Error('非 WASD 鍵帽不得套用強調色：'+id);
    if(normalizeKeyboardColors({...rgb,accent:rgb.key}).accent!==rgb.accent)throw Error('RGB 鍵帽色遷移錯誤');
    // 實際滑鼠材質隨七款主題及自訂色切換，石墨白保留既有白鼠。
    const {KEYBOARD_PRESETS,mouseTheme}=await import('/src/previewExport.ts');
    const appearance=new Set();
    for(const {id,colors} of KEYBOARD_PRESETS){
      host.setKeyboardColors(colors);
      const m=mouseTheme(colors);
      if(e.desk.mouseSkirtMat.color.getHexString()!==m.skirt3d.slice(1))throw Error('3D 滑鼠底殼未更新 '+id);
      if(e.desk.leftBtnMat.color.getHexString()!==m.left.slice(1)||e.desk.rightBtnMat.color.getHexString()!==m.right.slice(1))throw Error('3D 滑鼠按下色未更新 '+id);
      if(e.desk.mouseRgbMesh.visible!==(id==='breathe'))throw Error('滑鼠 RGB 啟用規則錯誤');
      const vertex=e.desk.mouseDomeGeo.attributes.color;
      appearance.add([vertex.getX(0),vertex.getY(0),vertex.getZ(0)].join(','));
      if(id==='graphite'&&(!m.classic||m.top3d!=='#f7f7f2'||m.left!=='#d4f044'||m.right!=='#ff7b3b'))throw Error('經典滑鼠配色被修改');
      ctx.clearRect(0,0,c.width,c.height);
      original.setKeyboardColors(colors);original.drawMiniMouse(ctx);
      shots['mouse-theme-2d-'+id]=c.toDataURL('image/png');
    }
    if(appearance.size!==KEYBOARD_PRESETS.length)throw Error('滑鼠上殼未套用不同主題');
    host.setKeyboardColors(rgb);
    e.desk.breathingElapsed=0;render(1);
    const initialRgb=e.desk.mouseRgbMat.color.getHexString(),initialOpacity=e.desk.mouseRgbMat.opacity,initialWheel=e.desk.wheelMat.color.getHexString();
    shots['mouse-rgb-3d']=render(84);
    if(e.desk.mouseRgbMat.color.getHexString()===initialRgb||e.desk.mouseRgbMat.opacity<=initialOpacity||e.desk.wheelMat.color.getHexString()===initialWheel)throw Error('滑鼠下裙或滾輪沒有實際呼吸動畫');
    // 滑鼠只以立體按壓、按下色與滾輪回饋呈現；鍵盤氣泡仍保留。
    e.clearHeldInputs();
    original.clearHeldInputs();
    host.onMouseDown('left');render(2);
    if(!e.leftMouseDown||e.desk.leftBtnMat.opacity<=0)throw Error('3D 左鍵按壓回饋消失');
    host.onMouseUp('left');
    host.onMouseDown('right');render(2);
    if(!e.rightMouseDown||e.desk.rightBtnMat.opacity<=0)throw Error('3D 右鍵按壓回饋消失');
    host.onMouseUp('right');
    host.onMouseDown('middle');
    if(!e.middleMouseDown||e.desk.wheelGlow<=0)throw Error('3D 中鍵回饋消失');
    host.onMouseUp('middle');host.onMouseWheel();
    if(e.desk.wheelGlow<=0||e.popups.length!==0)throw Error('3D 滾輪回饋消失或滑鼠仍產生氣泡');
    original.onMouseDown('left');
    if(!original.mouseLeftDown||original.mouseLeftPress!==1)throw Error('2D 左鍵回饋消失');
    original.onMouseUp('left');original.onMouseDown('right');
    if(!original.mouseRightDown||original.mouseRightPress!==1)throw Error('2D 右鍵回饋消失');
    original.onMouseUp('right');original.onMouseDown('middle');
    if(!original.mouseMiddleDown||original.mouseMiddlePress!==1)throw Error('2D 中鍵回饋消失');
    original.onMouseUp('middle');original.onMouseWheel();
    if(original.mouseScrollFlash!==1||original.bubbles.length!==0||'mouseBadges' in original)throw Error('2D 滾輪回饋消失或滑鼠仍產生氣泡');
    e.clearHeldInputs();original.clearHeldInputs();
    host.onKeyDown(0x41,false,false);
    if(!e.popups.length)throw Error('3D 鍵盤氣泡遭誤刪');
    host.onKeyUp(0x41);e.clearHeldInputs();
    original.onKeyDown(0x41,false,false);
    if(!original.bubbles.length)throw Error('2D 鍵盤氣泡遭誤刪');
    original.onKeyUp(0x41);original.clearHeldInputs();
    for(const layout of ['laptop','108']){
      host.setKeyboardConfig(layout,'viewer');
      e.update(1/60);
      const keys=[...e.desk.keys.values()];
      if(keys.length!==(layout==='108'?108:99))throw Error('RGB 鍵數不正確');
      for(const k of keys){
        const rim=k.breatheGlowMesh;
        const cap=k.holder.children[0];
        if(!rim?.visible||rim.parent!==k.holder||rim.geometry.type!=='CylinderGeometry'||
          !rim.geometry.parameters.openEnded||rim.geometry.parameters.radialSegments!==4||
          !rim.scale.equals(cap.scale)||rim.position.y!==0||rim.rotation.x!==0)
          throw Error('RGB 不在四面鍵帽側壁 '+k.spec.id);
        rim.geometry.computeBoundingBox();
        const box=rim.geometry.boundingBox;
        if(Math.abs(box.min.y-.18)>.001||Math.abs(box.max.y-.46)>.001||
          rim.geometry.parameters.radiusTop>=rim.geometry.parameters.radiusBottom)
          throw Error('RGB 高度或梯形側壁斜度錯誤 '+k.spec.id);
        // 四面幾何沒有水平面，且未修改含字元的頂面貼圖。
        const normals=rim.geometry.attributes.normal;
        for(let i=0;i<normals.count;i++)if(Math.abs(normals.getY(i))>.5)throw Error('RGB 包含頂面或底面');
        if(k.topMat.color.getHexString()!=='ffffff'||k.topMat.map!==k.idleMap)throw Error('RGB 污染字元貼圖');
      }
      if(new Set(keys.map(k=>k.breatheGlowMat.color.getHexString())).size<8)throw Error('RGB 彩虹色相不足');
      shots['rgb-sidewall-3d-'+layout]=render(84);
      original.setKeyboardConfig(layout,'viewer');original.setKeyboardColors(rgb);
      const oldWall=original.drawKeycapRgbSidewall.bind(original);
      const walls=[];
      original.drawKeycapRgbSidewall=(context,lower,upper,color,level)=>{walls.push({lower,upper,color,level});oldWall(context,lower,upper,color,level);};
      ctx.clearRect(0,0,c.width,c.height);original.elapsed=0;original.drawKeyboard(ctx);
      if(walls.length!==keys.length||new Set(walls.map(r=>r.color)).size<8)throw Error('2D RGB 未涵蓋所有鍵帽');
      const low=walls[0].level;walls.length=0;original.elapsed=1.4;
      ctx.clearRect(0,0,c.width,c.height);original.drawKeyboard(ctx);
      if(walls.length!==keys.length||walls[0].level<=low)throw Error('2D RGB 未呼吸');
      shots['rgb-sidewall-2d-'+layout]=c.toDataURL('image/png');
      original.drawKeycapRgbSidewall=oldWall;
      // 直接用正式鍵帽渲染器，比較有 / 無側壁燈的實際像素：頂面不變、側壁有變、外部底板不變。
      const key=keys.find(k=>k.spec.id==='space').spec;
      const footprint=original.getKeyFootprint(key);
      const cap=original.getKeycapGeometry(footprint,0);
      const lo=cap.wallSection(.18),hi=cap.wallSection(.46);
      const sampleBand={x:(lo.bl.x+lo.br.x+hi.bl.x+hi.br.x)/4,y:(lo.bl.y+lo.br.y+hi.bl.y+hi.br.y)/4};
      const draw=(wall)=>{
        // Identical fresh readback contexts, not one context that may switch raster backends
        // after repeated getImageData calls. The comparison remains exact RGBA equality.
        const canvas=document.createElement('canvas');canvas.width=800;canvas.height=480;
        const ctx=canvas.getContext('2d',{willReadFrequently:true});
        ctx.fillStyle='#17212b';ctx.fillRect(0,0,800,480);
        ctx.setTransform(3,0,0,3,400,240);
        original.drawRaisedKeycap(ctx,footprint,rgb.key,'#232e3a',0,wall);
        const read=p=>[...ctx.getImageData(Math.round(400+p.x*3),Math.round(240+p.y*3),1,1).data];
        return {top:read(cap.center),side:read(sampleBand),outside:[...ctx.getImageData(1,1,1,1).data],canvas};
      };
      const off=draw(undefined),on=draw({color:'#ff4080',level:1});
      if(off.top.join()!==on.top.join()||off.outside.join()!==on.outside.join())
        throw Error('2D RGB 污染鍵帽頂面或底板 '+layout+' '+JSON.stringify({off:{top:off.top,outside:off.outside},on:{top:on.top,outside:on.outside}}));
      if(off.side.join()===on.side.join())throw Error('2D RGB 沒有實際照亮斜側壁 '+layout+' '+JSON.stringify({off:off.side,on:on.side}));
      shots['rgb-sidewall-single-key-'+layout]=on.canvas.toDataURL('image/png');
    }
    host.setKeyboardConfig('laptop','cat');host.setKeyboardColors({});
    // 真正的獨立頭部與非旋轉對稱軀幹，不接受僅修改一體式 Lathe 的比例。
    if(e.headMesh.parent!==e.headMount||e.bodyMesh.parent!==e.catRoot||
      e.headMesh.geometry===e.bodyGeo||e.bodyGeo.type==='LatheGeometry'||
      !e.headMesh.material.defines.CAT_HEAD||!e.bodyMesh.material.defines.CAT_TORSO)
      throw Error('獨立頭身結構未整合');
    const hpos=e.headMesh.geometry.attributes.position;
    const headBefore=Array.from(hpos.array);
    e.headRot.yaw=.24;e.deformCatBody();e.placeHeadAndCollar();
    if(Math.abs(e.headMount.rotation.y-.24)>.001||headBefore.some((v,i)=>v!==hpos.array[i]))
      throw Error('頭部轉動不應變形或牽動五官網格');
    const bodyPos=e.bodyRestPos;let loZ=Infinity,hiZ=-Infinity;
    for(let i=0;i<bodyPos.length;i+=3)if(Math.abs(bodyPos[i+1]-.55)<.035){
      loZ=Math.min(loZ,bodyPos[i+2]);hiZ=Math.max(hiZ,bodyPos[i+2]);
    }
    if(!(Math.abs(loZ)-hiZ>.1))throw Error('軀幹前胸與後背未獨立成形');
    e.headRot.yaw=0;e.deformCatBody();e.placeHeadAndCollar();
    for(const skin of BUILTIN_WEB_CATS){
      host.setCatAppearance(skin.id,skin);
      if(e.currentPalette.shade>0.20)throw Error('平塗材質未套用');
      shots[skin.id]=render();
      if(skin.id==='black'||skin.id==='orange-tabby'||skin.id==='calico'){
        ctx.clearRect(0,0,c.width,c.height);original.setCatAppearance(skin.id,skin);original.render();
        shots['coat-2d-'+skin.id]=original.canvas.toDataURL('image/png');
      }
    }
    // 3D 伸展使用 Catta 角色與 TW 輸入狀態，實際逐幀測試動作及輸入打斷。
    host.clearHeldInputs();
    e.wake();
    for(let i=0;i<150;i++)e.update(1/60);
    e.idleMotion.play('stretch');
    for(let i=0;i<60;i++)e.update(1/60);
    if(e.stretchWeight<0.65)throw Error('伸展權重未正常收斂');
    shots['stretch']=render(1);
    const stretchBefore=e.stretchWeight;
    host.onKeyDown(65,false,true);
    if(!e.idleMotion.sample().exiting||e.keyHeld.size!==1)throw Error('自發伸展搶占真實鍵盤輸入');
    e.update(1/60);
    if(!(e.stretchWeight>0 && e.stretchWeight<stretchBefore))throw Error('伸展未平滑回收');
    host.onKeyUp(65);
    for(let i=0;i<60;i++)e.update(1/60);
    if(e.stretchWeight>0.01)throw Error('伸展狀態未回收');
    // 實際運算入睡、睡眠、喚醒，檢查尾巴根部仍隨模型，並保留非黑貓的渲染證據。
    for(const id of ['black','orange-tabby','siamese']){
      const skin=BUILTIN_WEB_CATS.find(s=>s.id===id);
      host.setCatAppearance(id,skin);
      host.clearHeldInputs();
      // 讓真正的行為時計越過上一款的輸入時間，不直接寫入睡眠狀態。
      e.lifeMotion.seekIdleForPreview(5);
      for(let i=0;i<180;i++)e.update(1/60);
      if(e.sleepAmt<0.90)throw Error(id+': 未進入睡眠');
      if(e.cattaFace.eyes.some(eye=>eye.rim.visible||eye.iris.visible||eye.pupil.visible||!eye.lid.visible))throw Error(id+': 熟睡仍有虹膜 / 瞳孔或眼皮未閉合');
      for(const eye of e.cattaFace.eyes){const pos=eye.lid.geometry.attributes.position;let thick=0;for(let i=0;i<pos.count;i+=2){thick=Math.max(thick,Math.hypot(pos.getX(i)-pos.getX(i+1),pos.getY(i)-pos.getY(i+1),pos.getZ(i)-pos.getZ(i+1)));}if(pos.count!==66||thick>.020||thick<.002)throw Error(id+': 閉眼必須是曲面細線，不是虹膜橢圓色塊');}
      const {sleepTail}=await import('/src/previewExport.ts');
      const root=e.tailCurve.points[0],target=root.clone().set(...sleepTail(e.lifePose.sleepPosture.shape)[0]).applyMatrix4(e.catRoot.matrixWorld);
      const expected=e.attachLocal(e.tailRestPts[0],root.clone()).lerp(target,e.sleepRigWeight);
      if(root.distanceTo(expected)>0.02)throw Error(id+': 睡眠尾巴根部離開身體');
      // 尾端的實際 3D 管狀網格須接近桌面，而不是只驗證尾根或控制點。
      if(e.sleepRigWeight>.98&&!e.kinkTail){
        const tailPos=e.tailLimb.fill.mesh.geometry.attributes.position;
        let minTailY=Infinity;
        for(let i=Math.floor(tailPos.count*.80);i<tailPos.count;i++)minTailY=Math.min(minTailY,tailPos.getY(i));
        if(minTailY<e.homePos.y-.005||minTailY>e.homePos.y+.04)throw Error(id+': 熟睡尾端未貼近桌面 '+minTailY);
      }
      // 實際 GPU morph 網格保留 UV 重複點，但法線不能形成縱向接縫或極點尖刺。
      const bodyNormals=e.bodyGeo.attributes.normal;
      const normalGap=(a,b)=>Math.hypot(bodyNormals.getX(a)-bodyNormals.getX(b),bodyNormals.getY(a)-bodyNormals.getY(b),bodyNormals.getZ(a)-bodyNormals.getZ(b));
      for(let row=0;row<=44;row++)if(normalGap(row*57,row*57+56)>1e-6)throw Error(id+': 睡姿網格 UV 接縫法線不連續');
      for(let col=1;col<=56;col++)if(normalGap(0,col)>1e-6)throw Error(id+': 睡姿臀端極點法線不一致');
      shots[id+'-sleep']=render(1);
      if(id==='orange-tabby'){
        // 逐一實際渲染七種睡姿，檢查正式軀幹網格的連續支撐區域，而非僅尾端。
        const {SLEEP_POSTURES,sleepFrame}=await import('/src/previewExport.ts');
        const renderedSpans={};
        for(const posture of SLEEP_POSTURES){
          e.lifeMotion.seekSleepPostureForPreview(posture);
          for(let i=0;i<45;i++)e.update(1/60);
          if(e.sleepRigWeight<.98)throw Error(posture+': 睡眠權重不足，無法驗收接觸');
          shots['grounded-'+posture]=render(1);
          const localAxis=sleepFrame(e.lifePose.sleepPosture.shape,.5).forward;
          const axis=e.headMount.position.clone().set(...localAxis).transformDirection(e.catRoot.matrixWorld);
          const meshes=[...e.arms.map(a=>a.limb.fill.mesh),...e.walkingHind.map(a=>a.fill.mesh)];
          let lowAx=Infinity,highAx=-Infinity;
          for(const mesh of meshes){
            const attr=mesh.geometry.attributes.position;
            for(let i=Math.floor(attr.count*.80);i<attr.count;i++){
              const v=e.headMount.position.clone().set(attr.getX(i),attr.getY(i),attr.getZ(i)).applyMatrix4(mesh.matrixWorld).dot(axis);
              lowAx=Math.min(lowAx,v);highAx=Math.max(highAx,v);
            }
          }
          renderedSpans[posture]=highAx-lowAx;
          const pos=e.bodyGeo.attributes.position;
          let minGap=Infinity,longest=0,run=0;
          for(let row=0;row<=44;row++){
            let gap=Infinity;
            for(let col=0;col<=56;col++)gap=Math.min(gap,pos.getY(row*57+col)*e.catRoot.scale.y+e.catRoot.position.y-e.homePos.y);
            minGap=Math.min(minGap,gap);
            if(gap<=.020)longest=Math.max(longest,++run);else run=0;
          }
          if(minGap<-.005||minGap>.012||longest<10)throw Error(posture+': 軀幹懸空或穿桌 '+minGap+' / '+longest);
          // 必須檢查最終渲染的頭部、耳廓、肩胸與骨盆，不以 CPU 曲線或名稱代替。
          const meshMinY=(mesh,start=0,end=mesh.geometry.attributes.position.count)=>{
            mesh.updateWorldMatrix(true,false);
            const a=mesh.geometry.attributes.position,m=mesh.matrixWorld.elements;
            let y=Infinity;for(let i=start;i<end;i++)y=Math.min(y,m[1]*a.getX(i)+m[5]*a.getY(i)+m[9]*a.getZ(i)+m[13]-e.homePos.y);
            return y;
          };
          const headGap=meshMinY(e.headMesh);
          if(posture==='loaf'){
            if(headGap<.18)throw Error('香箱睡頭部被強制壓低');
          }else{
            if(headGap<-.004||headGap>.025||longest<23)throw Error(posture+': 頭身未共同落定 '+headGap+' / '+longest);
            for(const row of [10,20,31]){
              const gap=meshMinY(e.bodyMesh,row*57,row*57+57);
              if(gap<-.004||gap>.034)throw Error(posture+': 骨盆或肩胸仍懸空 '+gap);
            }
            for(const ear of e.ears)if(meshMinY(ear.mesh)<-.006)throw Error(posture+': 耳廓穿桌');
          }
          // 正式 WebGL 軀幹必須隨生命週期呼吸，不能被固定睡姿 morph 凍結。
          const ribTop=()=>{let y=-Infinity;for(let j=0;j<=56;j++)y=Math.max(y,e.bodyGeo.attributes.position.getY(22*57+j));return y;};
          const fixedHead=e.headMount.position.clone();
          let low=Infinity,high=-Infinity;
          for(let i=0;i<360;i++){
            e.update(1/60,i%12===0);
            if(i%12===0){const y=ribTop();low=Math.min(low,y);high=Math.max(high,y);}
          }
          if(high-low<.035)throw Error(posture+': 正式睡眠網格沒有胸腹呼吸');
          if(e.headMount.position.distanceTo(fixedHead)>.025)throw Error(posture+': 呼吸造成頭部整體漂移');
        }
        if(!(renderedSpans.stretch>renderedSpans.side*1.75&&renderedSpans.curl<renderedSpans.side*.80))throw Error('正式 3D 睡姿仍過於相似 '+JSON.stringify(renderedSpans));
      }
      host.onKeyDown(65,false,true);
      for(let i=0;i<10;i++)e.update(1/60);
      if(e.sleepAmt>=0.90||e.sleepAmt<=0.02||e.keyHeld.size!==1)throw Error(id+': 喚醒不連續或吞鍵');
      shots[id+'-waking']=render(1);
      host.onKeyUp(65);
      for(let i=0;i<80;i++)e.update(1/60);
    }
    // Directly sample a half-close: pupil must remain visible until the actual aperture vanishes.
    for(let i=0;i<25;i++)e.cattaFace.update(1/60,0,0,.50,false,false,false,0,i/60);
    if(e.cattaFace.eyes.some(eye=>!eye.iris.visible||!eye.pupil.visible||eye.lid.visible))throw Error('半閉眼不應只剩純色虹膜');
    host.setKeyboardConfig('108','viewer');host.setTailKeyConfig('off',[]);
    host.bubbleInputMode='zhuyin';host.showKeyBubbles=true;
    host.onKeyDown(65,false,true);host.onKeyDown(83,false,true);host.onKeyDown(68,false,true);
    if(!e.hindKey||e.keyHeld.size!==3)throw Error('三鍵後腳未分配');
    shots['three-keys']=render(20);
    host.setPrivacyMode(true);host.onKeyDown(70,false,true);
    if(e.keyHeld.size||e.hindKey||e.popups.length)throw Error('隱私模式未清理輸入');
    shots['privacy']=render(20);
    host.setPrivacyMode(false);
    host.setTailKeyConfig('custom',['enter','space','a','np_add']);host.onKeyDown(13,false);host.onKeyDown(32,false);host.onKeyDown(65,false);
    if(e.tailHeld.size)throw Error('自訂鍵位不得突破尾巴側邊限制');
    host.onKeyUp(13);host.onKeyUp(32);host.onKeyUp(65);
    const reachable=e.canReachTailKey('np_add');
    host.onKeyDown(0x6b,false);
    if(reachable?(!e.tailHeld.size||e.hindKey):e.tailHeld.size!==0||e.keyHeld.size!==1)throw Error('外緣鍵可達判斷或腳掌備援失敗');
    shots['tail-key']=render(20);
    host.onKeyUp(0x6b);
    if(e.tailHeld.size)throw Error('尾巴放開事件未清理');
    host.setTailKeyConfig('off',[]);
    host.setCollar('pink');host.setHeadphones(true);
    shots['accessories']=render();
    if(await host.setRenderMode('2d')!=='2d'||canvas.style.opacity==='0')throw Error('無法回復 2D');
    // Real 3D renderer: character group moves independently; desk and camera stay unchanged.
    const {sampleAppearance}=await import('/src/previewExport.ts');
    await host.setRenderMode('3d');const live=host.three;
    live.setAppearancePose(sampleAppearance('airplane','out',480));live.update(1/60);
    const before=live.desk.boardGroup.position.clone(),cameraBefore=live.camera.position.clone();
    live.renderAppearanceFrame();
    if(!live.desk.boardGroup.position.equals(before)||!live.camera.position.equals(cameraBefore)||live.appearanceGroup.position.length()>1e-6)throw Error('轉場不得移動鍵盤或相機，渲染後必須還原座標');
    live.setAppearancePose(sampleAppearance('puff','in',220));live.update(1/60);live.renderAppearanceFrame();
    live.setAppearancePose(sampleAppearance('puff','in',1000));live.update(1/60);
    // Same actual Catta models, separate materials/pose controllers, one WebGL renderer.
    const {sampleHandover,handoverTiming}=await import('/src/previewExport.ts');
    const old=BUILTIN_WEB_CATS[0],next=BUILTIN_WEB_CATS[1];
    live.setCatSkin(old);live.setCollar('red');live.setBell('#edb938',true);live.beginAppearanceHandover(next);
    const partner=live.appearancePartner,timing=handoverTiming('puff');
    if(!partner||partner===live||partner.currentSkin.id===live.currentSkin.id||partner.furSystem===live.furSystem||partner.renderer!==live.renderer||partner.desk!==live.desk)throw Error('雙角色必須獨立毛色及姿態、共用單一 WebGL/鍵盤');
    live.setAppearanceHandover(sampleHandover('puff',timing.approach+timing.contact*.5));
    for(let i=0;i<20;i++){live.update(1/60);partner.update(1/60);}
    if(Math.abs(live.catRoot.rotation.x)>1e-7||Math.abs(partner.catRoot.rotation.x)>1e-7)throw Error('站姿不得傾倒坐姿軀幹');
    if(!live.handoverCpuTorso||!partner.handoverCpuTorso||live.walkingHind.length!==2||partner.walkingHind.length!==2)throw Error('缺少獨立站姿網格或完整後肢');
    if(!live.bodyGeo.attributes.position.array.some((n,i)=>Math.abs(n-live.bodyRestPos[i])>.25))throw Error('站姿網格沒有形態變化');
    // All four visible walking paws must be the continuous Catta limb cap,
    // not rear spheres. Compare actual mesh cross-section radii independent
    // of leg direction/length, at the wrist, toe and rounded cap.
    const verifyFourPaws=actor=>{
      if(actor.appearanceHind.some(p=>p.visible)||actor.arms.some(a=>a.paw.visible)||actor.hindPaw.visible)throw Error('行走時仍疊有獨立腳掌球體');
      const front=actor.arms.map(a=>a.limb.fill.mesh),rear=actor.walkingHind.map(l=>l.fill.mesh);
      // 地面接觸只壓平 Y；XZ 投影的最大奇異值保留圓截面真實半徑。
      const radius=(mesh,ring)=>{
        const p=mesh.geometry.attributes.position;let ax=0,az=0,bx=0,bz=0;
        for(let j=0;j<14;j++){const i=ring*14+j,a=j/14*Math.PI*2,c=Math.cos(a)*2/14,s=Math.sin(a)*2/14;ax+=p.getX(i)*c;az+=p.getZ(i)*c;bx+=p.getX(i)*s;bz+=p.getZ(i)*s;}
        const aa=ax*ax+az*az,bb=bx*bx+bz*bz,ab=ax*bx+az*bz;
        return Math.sqrt(Math.max(0,(aa+bb+Math.hypot(aa-bb,2*ab))/2));
      };
      for(const mesh of [...front,...rear]){
        if(!mesh.visible||mesh.geometry.attributes.position.count!==front[0].geometry.attributes.position.count)throw Error('四肢未使用同一連續圓頭網格');
        for(const ring of [0,24,36,42,48,49,51,53]){const actual=radius(mesh,ring),expected=radius(front[0],ring);if(Math.abs(actual-expected)>1e-5)throw Error('前後腳掌粗細或圓頭半徑不一致 '+JSON.stringify({ring,actual,expected}));}
        const index=[...front,...rear].indexOf(mesh);if(actor.appearanceFootLift[index]<1e-6){const pos=mesh.geometry.attributes.position;let min=Infinity;for(let j=0;j<pos.count;j++)min=Math.min(min,pos.getY(j));if(min<actor.homePos.y+.004-2e-5)throw Error('承重腳掌穿過地面');}
      }
    };
    verifyFourPaws(live);verifyFourPaws(partner);
    // Actual geometry at the root, not an unrelated world-space target.
    for(const actor of [live,partner]){
      const p=actor.bodyGeo.attributes.position,center=[0,0,0],ring=7;
      for(let i=0;i<56;i++){const v=ring*57+i;center[0]+=p.getX(v)/56;center[1]+=p.getY(v)/56;center[2]+=p.getZ(v)/56;}
      const root=actor.catRoot.worldToLocal(actor.tailCurve.points[0].clone());
      if(Math.hypot(root.x-center[0],root.y-center[1],root.z-center[2])>.025)throw Error('站姿尾根未接上實際軀幹');
    }
    // 炸毛只影響表情和毛髮，不得改變 3D 軀幹橫截面。
    const {handoverTorso3D}=await import('/src/previewExport.ts');
    for(const t of [.2,.36,.52,.68,.83]){
      const p=live.appearancePose,a=handoverTorso3D({...p,puff:0},t,0),b=handoverTorso3D({...p,puff:1},t,0);
      if(Math.abs(a[0]-b[0])>1e-8)throw Error('炸毛改變軀幹寬度');
    }
    // Capture five DISTINCT reactions with the real 3D renderer, including ear pose.
    for(const variant of ['airplane','puff','glance','tail-flick','reluctant']){
      const tm=handoverTiming(variant),at=tm.approach+tm.contact*(variant==='tail-flick'?.42:.5);
      live.setAppearanceHandover(sampleHandover(variant,at));
      for(let i=0;i<8;i++){live.update(1/60);partner.update(1/60);}
      if(variant==='airplane'&&live.ears.some(e=>Math.abs(e.group.rotation.z)<1.30))throw Error('飛機耳沒有實際壓低耳朵');
       for(const actor of [live,partner]){
         if(!actor.collarGroup.visible||!actor.bellGroup.visible)throw Error('交接角色遺失配件');
         if(actor.appearancePose.stand>.98){
           const band=actor.collarBand.fill.mesh.geometry.attributes.position;
           let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
           for(let j=0;j<band.count;j++){minX=Math.min(minX,band.getX(j));maxX=Math.max(maxX,band.getX(j));minY=Math.min(minY,band.getY(j));maxY=Math.max(maxY,band.getY(j));}
           if(maxX-minX<.5||maxY-minY<.45)throw Error('站姿項圈未環繞實際頸部：'+variant);
           // 逐頂點確認站姿項圈沒有陷入頭部，而非只確認物件啟用。
           const headGeo=actor.headMesh.geometry.attributes.position;
           let rx=0,ry=0,rz=0;for(let j=0;j<headGeo.count;j++){rx=Math.max(rx,Math.abs(headGeo.getX(j)));ry=Math.max(ry,Math.abs(headGeo.getY(j)));rz=Math.max(rz,Math.abs(headGeo.getZ(j)));}
           const inv=actor.headMount.quaternion.clone().invert(),q=actor.bellGroup.position.clone();
           let inside=0;
           for(let j=0;j<band.count;j++){
             q.set(band.getX(j),band.getY(j),band.getZ(j)).sub(actor.headMount.position).applyQuaternion(inv);
             if((q.x/rx)**2+(q.y/ry)**2+(q.z/rz)**2<.985)inside++;
           }
           if(inside)throw Error('交接項圈穿入頭部：'+variant+' / '+inside);
           const anchor=actor.bellGroup.position;
           for(const arm of actor.arms){const root=actor.catRoot.worldToLocal(arm.shoulder.clone());if(anchor.z<root.z+.08)throw Error('交接鈴鐺仍位於前腿胸口截面後方：'+variant);}
           const ball=actor.bellGroup.children[0].children[0];actor.catRoot.updateWorldMatrix(true,true);
           const center=actor.catRoot.worldToLocal(ball.getWorldPosition(anchor.clone()));
           if(center.distanceTo(anchor)>.12||center.y>=anchor.y)throw Error('鈴鐺沒有自然垂掛在頸部：'+variant);
         }
       }
      live.renderAppearanceFrame();shots['3d-handover-'+variant]=live.renderer.domElement.toDataURL('image/png');
    }
    live.setAppearanceHandover(sampleHandover('puff',timing.approach+timing.contact*.5));
    live.update(1/60);partner.update(1/60);
    live.renderAppearanceFrame();shots['3d-handover-contact']=live.renderer.domElement.toDataURL('image/png');
    if(live.appearanceGroup.position.length()>1e-6||partner.appearanceGroup.position.length()>1e-6||partner.appearanceGroup.parent!==partner.scene)throw Error('換班後暫時群組座標未復原');
    const take=sampleHandover('puff',timing.approach+timing.contact+timing.depart*.79);
 if(!take.outgoing.hidden||take.incoming.stand!==1)throw Error('必須在坐定前接管');
 live.promoteAppearanceIncoming(next,take.incoming);live.update(1/60);
 if(live.appearancePartner||live.currentSkin.id!==next.id||live.appearancePose!==take.incoming)throw Error('3D 接班角色未成為 live renderer');
 const rest=sampleHandover('puff',timing.approach+timing.contact+timing.depart+timing.settle).incoming;
 live.setAppearancePose(rest);live.update(1/60);
    if(live.handoverCpuTorso||live.bodyGeo.attributes.position.array.some((n,i)=>Math.abs(n-live.bodyRestPos[i])>1e-6))throw Error('坐定後必須復原一般 Catta 軀幹');
    if(live.appearancePartner)throw Error('換班暫存角色未清理');
    if(live.walkingHind.some(l=>l.fill.mesh.visible)||live.appearanceHind.some(p=>!p.visible))throw Error('正常待機後腳未復原');
    // Capture the actual newcomer walking, not only the stationary contact.
    live.beginAppearanceHandover(next);
    live.setAppearanceHandover(sampleHandover('puff',timing.approach*.36));
    for(let i=0;i<8;i++){live.update(1/60);live.appearancePartner.update(1/60);}
    verifyFourPaws(live.appearancePartner);
    live.renderAppearanceFrame();shots['3d-handover-unified-walking-paws']=live.renderer.domElement.toDataURL('image/png');
    live.endAppearanceHandover();live.setAppearancePose(rest);live.setCollar('none');live.update(1/60);
    // Test real Canvas characters as well, not just their state markers.
    original.setCatAppearance(old.id,old);original.beginAppearanceHandover(next);
    const other=original.appearancePartner;
    if(!other||other.spatialSkin.id===original.spatialSkin.id)throw Error('2.5D 第二角色外觀錯誤');
    original.setAppearanceHandover(sampleHandover('puff',timing.approach+timing.contact*.5));
    for(let i=0;i<20;i++){original.update(1/60,performance.now());other.update(1/60,performance.now());}
    original.render();shots['2d-handover-contact']=canvas.toDataURL('image/png');
    for(const variant of ['airplane','puff','glance','tail-flick','reluctant']){
      const tm=handoverTiming(variant);original.setAppearanceHandover(sampleHandover(variant,tm.approach+tm.contact*(variant==='tail-flick'?.42:.5)));
      for(let i=0;i<8;i++){original.update(1/60,performance.now());other.update(1/60,performance.now());}
      original.render();shots['2d-handover-'+variant]=canvas.toDataURL('image/png');
    }
    // Check real body paint on all eight coats, in both directions, through
    // the actual head's interior rather than a nominal ellipse or pose flag.
    // The opaque base must remain beneath markings and eyes.
    const {traceHandoverHead2D,traceHandoverOutline2D}=await import('/src/previewExport.ts');
    const probe=document.createElement('canvas');probe.width=canvas.width;probe.height=canvas.height;
    const pc=probe.getContext('2d',{willReadFrequently:true});
    const mask=document.createElement('canvas');mask.width=probe.width;mask.height=probe.height;
    const mc=mask.getContext('2d',{willReadFrequently:true});
    for(const skin of BUILTIN_WEB_CATS){
      original.setCatAppearance(skin.id,skin);
      for(const role of ['outgoing','incoming'])for(const facing of [-1,-.65,0,.65,1]){
        const p={...sampleHandover('puff',timing.approach+timing.contact*.5)[role],facing,look:facing*.72,stand:1,travel:0,shift:0};
        original.setAppearancePose(p);original.update(1/60,performance.now());
        const frame=original.getRenderFrame();
        pc.setTransform(1,0,0,1,0,0);pc.clearRect(0,0,probe.width,probe.height);
        pc.translate(frame.offsetX,frame.offsetY);pc.scale(frame.scale,frame.scale);
        original.drawCatBody(pc,original.lifePose.breath,0);
        mc.setTransform(1,0,0,1,0,0);mc.clearRect(0,0,mask.width,mask.height);
        mc.translate(frame.offsetX,frame.offsetY);mc.scale(frame.scale,frame.scale);
        const g=original.handoverShape(original.lifePose.breath,0);
        mc.save();mc.translate(original.catCenterX,original.catBaseY);
        mc.beginPath();traceHandoverOutline2D(mc,g.outline);mc.clip();
        mc.beginPath();traceHandoverHead2D(mc,g.outline);mc.fillStyle='#fff';mc.fill();mc.restore();
        const actual=pc.getImageData(0,0,probe.width,probe.height).data,expected=mc.getImageData(0,0,mask.width,mask.height).data;
        let checked=0,holes=0;
        for(let y=2;y<mask.height-2;y++)for(let x=2;x<mask.width-2;x++){
          const i=(y*mask.width+x)*4+3;
          if(expected[i]!==255||expected[i-8]!==255||expected[i+8]!==255||expected[i-8*mask.width]!==255||expected[i+8*mask.width]!==255)continue;
          checked++;if(actual[i]<250)holes++;
        }
        if(checked<100||holes>0)throw Error('頭部底毛漏色 '+skin.id+' '+facing+' '+holes+'/'+checked);
        if(facing===1||facing===-1)shots['2d-head-'+skin.id+'-'+role+'-'+facing]=probe.toDataURL('image/png');
      }
    }
    original.setCatAppearance(old.id,old);
    original.promoteAppearanceIncoming(next,take.incoming);
 if(original.appearancePartner||original.spatialSkin.id!==next.id||original.appearancePose!==take.incoming)throw Error('2.5D 接班角色未成為 live renderer');
 original.setAppearancePose(rest);
     // Freeze the live actor: actual image must equal ordinary idle rendering.
     const terminal2D=()=>{original.renderAppearanceTerminal();return canvas.toDataURL('image/png');};
     const terminal3D=()=>{live.renderAppearanceTerminal();return live.renderer.domElement.toDataURL('image/png');};
     const {APPEARANCE_REST}=await import('/src/previewExport.ts');
     const pixelDiff=(a,b)=>{let sum=0;for(let i=0;i<a.length;i++)sum+=Math.abs(a[i]-b[i]);return sum/(a.length*255);};
     for(const skin of BUILTIN_WEB_CATS){
       original.setCatAppearance(skin.id,skin);live.setCatSkin(skin);
       for(const variant of ['airplane','puff','glance','tail-flick','reluctant']){
         const tm=handoverTiming(variant),total=tm.approach+tm.contact+tm.depart+tm.settle;
         const end=sampleHandover(variant,total).incoming,near=sampleHandover(variant,total-.01).incoming;
         original.setAppearancePose(end);const last2=terminal2D();
         const screen=canvas.getContext('2d'),baseline=new Uint8ClampedArray(screen.getImageData(0,0,canvas.width,canvas.height).data);
         original.setAppearancePose(APPEARANCE_REST);const regular=terminal2D();
         if(regular!==last2){
           const current=screen.getImageData(0,0,canvas.width,canvas.height).data;
           let n=0,sum=0,minX=canvas.width,minY=canvas.height,maxX=0,maxY=0;
           for(let i=0;i<current.length;i+=4){let d=0;for(let c=0;c<4;c++)d+=Math.abs(current[i+c]-baseline[i+c]);if(!d)continue;
             n++;sum+=d;const x=(i/4)%canvas.width,y=Math.floor(i/4/canvas.width);
             minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y);
           }
           throw Error('2.5D 交接末幀與普通待機像素不同 '+skin.id+' '+variant+
             ' changed='+n+' delta='+sum+' rect='+[minX,minY,maxX,maxY].join(',')+
             ' samePose='+(end===APPEARANCE_REST));
         }
         const ctx=canvas.getContext('2d'),pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
         original.setAppearancePose(near);terminal2D();
         if(pixelDiff(pixels,ctx.getImageData(0,0,canvas.width,canvas.height).data)>.002)throw Error('2.5D 末端突變 '+skin.id+' '+variant);
         live.setAppearancePose(end);const last3=terminal3D();
         live.setAppearancePose(APPEARANCE_REST);live.renderAppearanceFrame();
         if(live.renderer.domElement.toDataURL('image/png')!==last3)throw Error('3D 交接末幀與普通待機像素不同 '+skin.id+' '+variant);
         if(live.furSystem.uniforms.uHandoverCpu.value!==0)throw Error('3D 末幀未使用普通待機著色');
         live.setAppearancePose(near);terminal3D();
         if(!(live.furSystem.uniforms.uHandoverCpu.value>=0&&live.furSystem.uniforms.uHandoverCpu.value<.00001))throw Error('3D 著色權重未連續歸零');
       }
     }
    host.stop();
    return {shots,count:BUILTIN_WEB_CATS.length};
  });
  assert.equal(result.count,8);
  for(const [name,data] of Object.entries(result.shots)){
    assert(data.startsWith('data:image/png;base64,'));
    writeFileSync('webgl-preview/'+name+'.png',Buffer.from(data.split(',')[1],'base64'));
  }
  // 每種渲染器使用新的獨立頁面 / Host；不得讓鍵鼠、捕獵、閒置時計或隨機狀態污染既有伸展及交接驗收。
  for(const mode of ['2d','3d']){
    const pawPage=await browser.newPage({viewport:{width:540,height:456},deviceScaleFactor:1});
    pawPage.on('pageerror',error=>errors.push(error.message));
    try{
      await pawPage.route(url,route=>route.fulfill({contentType:'text/html',body:'<!doctype html><html><body style="margin:0"><div style="width:540px;height:456px;position:relative"><canvas id="pet" width="540" height="456" style="width:100%;height:100%"></canvas></div></body></html>'}));
      await pawPage.goto(url);
      await pawPage.evaluate(async mode=>{
        const {RendererHost}=await import('/src/previewExport.ts');
        const host=new RendererHost(document.querySelector('#pet'),{embedded:true});
        const is3D=mode==='3d';
        if(await host.setRenderMode(mode)!==mode)throw Error('腳掌分工測試引擎初始化失敗 '+mode);
        host.setSleepDelay(0);host.setTailKeyConfig('off',[]);
        const engine=is3D?host.three:host.original;
        for(const layout of ['laptop','108'])for(const orientation of ['cat','viewer']){
          host.setKeyboardConfig(layout,orientation);host.clearHeldInputs();
          let now=performance.now();
          engine.resetDemoInputPose(now);engine.setDemoReplayClock(now);
          const tick=(frames=1)=>{for(let i=0;i<frames;i++){
            if(is3D)engine.update(1/60);
            else{now+=1000/60;engine.advanceDemoReplay(1/60,now,false);}
          }};
          const held=()=>is3D
            ? [engine.paws.L.down?engine.paws.L.keyId:null,engine.paws.R.down?engine.paws.R.keyId:null,engine.hindKey]
            : [engine.heldKeys.left?.id??null,engine.heldKeys.right?.id??null,engine.heldKeys.hind?.id??null];
          const expect=(expected,label)=>{
            if(JSON.stringify(held())!==JSON.stringify(expected))throw Error(mode+'/'+layout+'/'+orientation+' '+label+' '+JSON.stringify(held()));
          };
          // 走正式 Host 輸入入口，除了腳掌綁定也驗證引擎呈現。
          host.onMouseDown('left');host.onKeyDown(0x57,false);tick();expect([null,'w',null],'滑鼠+W');
          host.onKeyDown(0x41,false);tick();expect([null,'w','a'],'新增 A 不得搶 W');
          host.onKeyDown(0x10,false);tick();expect([null,'w','a'],'腳掌用完仍按下 Shift');
          if(is3D?!engine.keyHeld.has(0x10):!engine.keyAnims.get('lshift').pressed)throw Error('未分配腳掌的 Shift 鍵帽未按下');
          host.onKeyDown(0x57,true);tick();expect([null,'w','a'],'長按重複事件不得換腳');
          host.onMouseUp('left',false);tick(80);expect(['lshift','w','a'],'滑鼠停止只補空位');
          host.onGlobalMouseMove(.15,.2);host.onMouseDown('right');tick(12);
          expect(['lshift','w','a'],'重新移鼠與點擊不得搶走左爪');
          if(is3D){
            const paw=engine.paws.L.pos,key=engine.desk.keyTopWorld('lshift',paw.clone()),mouse=engine.desk.mouseTopWorld(paw.clone());
            if(paw.distanceTo(key)>=paw.distanceTo(mouse))throw Error('3D 握鼠動畫蓋過按住 Shift 的左爪');
          }else if(engine.leftPaw.mode!=='poke')throw Error('2.5D 握鼠動畫蓋過按住 Shift 的左爪');
          host.onKeyUp(0x57);host.onKeyDown(0x53,false);tick();expect(['lshift','s','a'],'只讓空出的右爪接 S');
          host.onKeyUp(0x10);host.onKeyUp(0x41);host.onKeyUp(0x53);host.onMouseUp('right',false);tick();
          expect([null,null,null],'全部放開');
          host.clearHeldInputs();engine.setDemoReplayClock(null);
        }
        host.stop();
      },mode);
      console.log(mode+' 固定腳掌分工：兩種鍵盤 / 兩種方向的實際渲染與輸入驗證通過');
    }finally{await pawPage.close();}
  }
  // 驗證正式官網圖鑑確實由新版 3D 引擎輸出圖片，而非另一套示意圖。
  await page.goto('http://127.0.0.1:5173/',{waitUntil:'domcontentloaded'});
  await page.locator('#gallery-mode-filter').evaluate(select=>{select.value='3d';select.dispatchEvent(new Event('change',{bubbles:true}));});
  await page.locator('#gallery-skin-filter').evaluate(select=>{select.value='black';select.dispatchEvent(new Event('change',{bubbles:true}));});
  const gallery=page.locator('#state-gallery-grid');
  assert.equal(await gallery.getAttribute('data-mode'),'3d');
  const verifyShot=async(shot)=>{
    await shot.scrollIntoViewIfNeeded();
    await shot.locator('img.ready').waitFor({timeout:30000});
    assert(await shot.locator('img').evaluate(img=>/^data:image\/(webp|png);base64,/.test(img.src)&&img.complete&&img.naturalWidth>0));
    assert(await shot.locator('button').isEnabled());
  };
  const black=gallery.locator('.state-skin-row[data-skin-id="black"] .state-shot:visible');
  assert.equal(await black.count(),1);
  await verifyShot(black);
  await page.locator('#gallery-state-filter').evaluate(select=>{select.value='lick';select.dispatchEvent(new Event('change',{bubbles:true}));});
  await verifyShot(gallery.locator('.state-shot:visible[data-state-id="lick"]'));
  await page.locator('#gallery-state-filter').evaluate(select=>{select.value='idle';select.dispatchEvent(new Event('change',{bubbles:true}));});
  await page.locator('#gallery-skin-filter').evaluate(select=>{select.value='all';select.dispatchEvent(new Event('change',{bubbles:true}));});
  const visible=gallery.locator('.state-shot:visible');
  assert.equal(await visible.count(),8);
  for(let i=0;i<8;i++)await verifyShot(visible.nth(i));
  await gallery.screenshot({path:'webgl-preview/website-3d-gallery.png'});
  await page.locator('#gallery-mode-filter').evaluate(select=>{select.value='2d';select.dispatchEvent(new Event('change',{bubbles:true}));});
  assert.equal(await gallery.getAttribute('data-mode'),'2d');
  assert(await gallery.isVisible());
  assert.deepEqual(errors,[]);
  console.log('八款 WebGL 實際圖像、三鍵後腳、隱私、尾巴、配件及回復 2D 通過');
} finally { await browser.close(); }

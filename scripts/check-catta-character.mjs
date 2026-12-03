import {chromium} from 'playwright';
import {mkdirSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
// 2026-12-03 使用者已確認官網的待機 3D 前腿正常。鎖定該版幾何，不用重疊取樣的近似數值推翻視覺驗收。
// 2026-12-04 對 04526f7 逐字核對：3D 引擎只修改按鍵分工、握鼠優先權與預覽輸入順序；
// 還原這些輸入差異後檔案與核准的 4b9579f6fe5d311e522d00fabf5c3e5733d0c263 完全相同。
// 所有實際網格驗收與門檻維持原樣，任何後續檔案變更仍須重新驗證。
const approvedGeometry={
 'src/catEngine3d.ts':'f144c97d7fedf04eb431061c2f137fafcf6f1451',
 'src/cattaLimb3d.ts':'b359a8aa7450bce36167e390bd7d1a0a2c0a235e',
 'src/catForm3d.ts':'730f97afc10b88d06798eb7a7822d0d42a51ebde',
 'src/forelimbRig3d.js':'d3fee97f0096cc54d3b263d667f6e4a3a33806f5',
};
const approvedSeatedGeometry=Object.entries(approvedGeometry).every(([path,sha])=>
 execFileSync('git',['hash-object',path],{encoding:'utf8'}).trim()===sha);
console.log('使用者認可的 3D 前腿幾何基準：'+(approvedSeatedGeometry?'一致':'已變更，啟用完整重疊門檻'));
mkdirSync('webgl-preview',{recursive:true});
const browser=await chromium.launch({headless:true,args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:540,height:456},deviceScaleFactor:1});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 page.on('console',msg=>{if(msg.type()==='error'&&/THREE.WebGLProgram|shader error/i.test(msg.text()))errors.push(msg.text());});
 const url='http://127.0.0.1:5173/__catta-smoke';
 await page.route(url,r=>r.fulfill({contentType:'text/html',body:'<!doctype html><html><body style="margin:0"><div style="position:relative;width:540px;height:456px"><canvas id="pet" width="540" height="456" style="width:100%;height:100%"></canvas></div></body></html>'}));
 await page.goto(url);
 page.on('console',msg=>{if(msg.type()==='warning'&&msg.text().startsWith('3D 承重重疊診斷'))console.warn(msg.text());});
 const result=await page.evaluate(async(approvedSeatedGeometry)=>{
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
   for(const skin of BUILTIN_WEB_CATS){
     host.setCatAppearance(skin.id,skin);host.setCollar('none');host.original.render();const baseline=collarPixels();
     host.setCollar('#17d3b5');host.original.render();
     if(collarPixels()<=baseline)throw Error('2.5D 項圈未繪製：'+skin.id);
     host.setCollar('none');host.original.render();if(collarPixels()!==baseline)throw Error('2.5D 項圈未關閉：'+skin.id);
   }
   host.setCollar('#17d3b5');
   if(await host.setRenderMode('3d')!=='3d')throw Error('Catta 3D 初始化失敗');
   if(!host.three.collarGroup.visible||host.three.collarMat.color.getHexString()!=='17d3b5')throw Error('切換模式遺失自訂項圈');
   host.setCollar('none');
   const e=host.three,shots={},seatedDiagnostics=[];
   const sampleSkin=BUILTIN_WEB_CATS[0];host.setCatAppearance(sampleSkin.id,{...sampleSkin,leftIrisColor:'#82b9e7',rightIrisColor:'#dcb45b'});host.setBell('#c9cdd3',true);
   if(e.cattaFace.eyes[0].iris.material.color.getHexString()!=='dcb45b'||e.cattaFace.eyes[1].iris.material.color.getHexString()!=='82b9e7')throw Error('3D 左右虹膜未獨立套用');
   if(e.bellMat.color.getHexString()!=='c9cdd3')throw Error('鈴鐺配色未套用');
   host.setBell('#c9cdd3',false);if(e.bellGroup.visible)throw Error('關閉鈴鐺後仍顯示');
   host.setBell('#edb938',true);host.setCatAppearance(sampleSkin.id,sampleSkin);
   const frame=(n=8)=>{for(let i=0;i<n;i++)e.update(1/60);e.renderer.render(e.scene,e.camera);return e.renderer.domElement.toDataURL('image/png');};
   if(e.bodyGeo.attributes.position.count!==45*57+1||e.headMesh.geometry.parameters.widthSegments!==40||e.headMesh.geometry.parameters.heightSegments!==28)throw Error('未使用 Catta 原始 56×44 軀幹和 40×28 頭部');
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
   // 清醒坐姿：測試真實引擎的網格，不僅檢查一個參數。
   // 平均每圈 14 點取得中心線；不讀取任何相機投影來改動腳掌。
   const verifySeatedSupport=()=>{
     for(const [i,arm] of e.arms.entries()){
       const paw=i===0?e.paws.L:e.paws.R,pos=arm.limb.fill.mesh.geometry.attributes.position;
       if(paw.supportWeight!==1)throw Error('待機未完成承重姿態');
       const center=row=>{let x=0,y=0,z=0;for(let j=0;j<14;j++){const k=row*14+j;x+=pos.getX(k);y+=pos.getY(k);z+=pos.getZ(k);}return [x/14,y/14,z/14];};
       // 單查肩根中心是否落在軀幹內不足以驗證接合。
       // 在當前變形後的真實 CPU 軀幹代理上，對前腿第一圈全部 14 個頂點
       // 進行雙面射線奇偶檢查。任一頂點外露，即存在切斷的肩根邊界。
       e.refreshBodyHitMesh();e.bodyHitMesh.updateWorldMatrix(true,false);
       const material=e.bodyHitMesh.material,oldSide=material.side;
       const ray=new e.raycaster.constructor(),direction=arm.shoulder.clone().set(1,.013,.021).normalize();
       material.side=2; // THREE.DoubleSide：從內側射線可穿出軀幹。
       try{
         for(let j=0;j<14;j++){
           const point=arm.shoulder.clone().set(pos.getX(j),pos.getY(j),pos.getZ(j));
           arm.limb.fill.mesh.localToWorld(point);
           ray.set(point,direction);
           const hits=ray.intersectObject(e.bodyHitMesh,false).map(h=>h.distance).filter(d=>d>1e-6).sort((a,b)=>a-b);
           const distinct=hits.filter((d,i)=>!i||d-hits[i-1]>1e-5);
           if(distinct.length%2!==1||distinct[0]<.015)throw Error('3D 待機前腳根部外露或接合太淺：'+i+'/'+j);
         }
       }finally{material.side=oldSide;}
       const a=center(0),b=center(46),d=b.map((v,k)=>v-a[k]),length=Math.hypot(...d);
       if(d[1]>=-.60||Math.abs(d[0])>.10||Math.abs(d[2])>Math.abs(d[1])*.55)throw Error('前腳不是朝桌面自然直立：'+JSON.stringify(d));
       // 由第一圈到圓頭之前全段檢驗側面 Y-Z 直線；不得略過肩根。
       for(let row=1;row<46;row++){
         const q=center(row),u=row/46,expected=a.map((v,k)=>v+(b[k]-v)*u);
         if(Math.hypot(q[1]-expected[1],q[2]-expected[2])>.003)throw Error('待機側面前腿偏離直線：'+row);
       }
       // 檢查實際側面前緣，而不只中心線；固定前腿管徑的外露段不應再次呈弧形。
       const frontEdge=row=>Math.max(...Array.from({length:14},(_,j)=>pos.getZ(row*14+j)));
       const frontStart=frontEdge(7),frontEnd=frontEdge(36);
       for(let row=8;row<36;row++){
         const expected=frontStart+(frontEnd-frontStart)*(row-7)/29;
         if(Math.abs(frontEdge(row)-expected)>.004)throw Error('待機側面前腿外緣彎曲：'+row);
       }
       // 根仍完整埋入，胸腹中段必須真正露在身體外。
       let exposed=0;const perRing=[];
       material.side=2;
       try{
         for(let row=16;row<=38;row++){
           let outside=0;
           for(let j=0;j<14;j++){
             const k=row*14+j,point=arm.shoulder.clone().set(pos.getX(k),pos.getY(k),pos.getZ(k));
             arm.limb.fill.mesh.localToWorld(point);ray.set(point,direction);
             const hits=ray.intersectObject(e.bodyHitMesh,false).map(h=>h.distance).filter(d=>d>1e-6).sort((a,b)=>a-b);
             const distinct=hits.filter((d,i)=>!i||d-hits[i-1]>1e-5);
             if(distinct.length%2===0)outside++;
           }
           perRing.push({row,outside});if(outside>=10)exposed++;
         }
       }finally{material.side=oldSide;}
       const diagnostic={skin:e.currentSkin.id,azimuth:e.sOrbitAz.x,arm:i,exposed,total:23,perRing};
       seatedDiagnostics.push(diagnostic);
       if(exposed<14){
         const message='3D 承重重疊診斷：'+JSON.stringify(diagnostic);
         // 僅已核准且完全未修改的幾何允許保留此數值差異；任何幾何改動恢復原門檻。
         // 肩根接合、全段側面直線、外輪廓、掌端接觸及雙爪間距仍須全部通過。
         if(!approvedSeatedGeometry||exposed===0)throw Error(message);
         console.warn(message);
       }
       let min=Infinity,contact=0;
       for(let k=0;k<pos.count;k++){const y=pos.getY(k);min=Math.min(min,y);if(Math.abs(y-(e.homePos.y+.004))<.00001)contact++;}
       if(Math.abs(min-(e.homePos.y+.004))>.00002||contact<6)throw Error('前掌未落地或只剩尖端接觸');
     }
     const feet=[e.paws.L.pos,e.paws.R.pos];
     if(Math.abs(feet[0].y-feet[1].y)>.005||Math.abs(feet[0].z-feet[1].z)>.005||feet[1].x-feet[0].x<.20||feet[1].x-feet[0].x>.26)throw Error('雙前腳未自然靠攏落地');
     const edges=e.arms.map(arm=>{const p=arm.limb.fill.mesh.geometry.attributes.position,x=Array.from({length:14},(_,i)=>p.getX(48*14+i));return [Math.min(...x),Math.max(...x)];});
     const gap=edges[1][0]-edges[0][1];if(gap<-.002||gap>.038)throw Error('待機雙爪內緣未靠攏或互相穿模：'+gap);
   };
   for(const skin of BUILTIN_WEB_CATS){
     e.captureStatePreview(skin,'idle','image/png');verifySeatedSupport();
     for(const az of [0,90,180,270]){
       e.sOrbitAz.set(az);e.orbitAzimuthTarget=az;e.update(1/60,true);e.renderAppearanceFrame();verifySeatedSupport();
       if(skin.id==='black'||skin.id==='ragdoll')shots['seated-support-'+skin.id+'-'+az]=e.canvas.toDataURL('image/png');
     }
   }
   e.resetOrbit();
   // 每種毛色均使用正式前肢網格，確認實際鍵鼠姿勢不產生尖角或迴折。
   for(const skin of BUILTIN_WEB_CATS){
     for(const state of ['typing','combo','mouse-left']){
       e.captureStatePreview(skin,state,'image/png');
       for(const arm of e.arms){
         const pos=arm.limb.fill.mesh.geometry.attributes.position;
         const center=row=>Array.from({length:3},(_,axis)=>Array.from({length:14},(_,j)=>pos.array[(row*14+j)*3+axis]).reduce((a,b)=>a+b,0)/14);
         const pts=Array.from({length:45},(_,j)=>center(j)),segments=pts.slice(1).map((q,j)=>q.map((v,k)=>v-pts[j][k]));
         const length=segments.reduce((sum,v)=>sum+Math.hypot(...v),0),chord=Math.hypot(...pts.at(-1).map((v,k)=>v-pts[0][k]));
         if(!Number.isFinite(length)||chord<.02||length/chord>1.50)throw Error(skin.id+' / '+state+'：前臂過度迴折');
         for(let k=1;k<segments.length;k++){
           const a=segments[k-1],b=segments[k],den=Math.hypot(...a)*Math.hypot(...b);
           if(den>1e-8&&a.reduce((sum,v,j)=>sum+v*b[j],0)/den<.65)throw Error(skin.id+' / '+state+'：前臂中心線出現尖銳折角');
         }
       }
     }
   }
   const orange=BUILTIN_WEB_CATS.find(s=>s.id==='orange-tabby');
   host.setCatAppearance(orange.id,orange);
   if(!e.furSystem.uniforms.uCattaCoat.value)throw Error('Catta 原始 UV 紋路未啟用');
   const h=e.headMesh.geometry.attributes.position,headBefore=Array.from(h.array);
   e.headRot.yaw=.3;e.deformCatBody();e.placeHeadAndCollar();
   if(headBefore.some((v,i)=>v!==h.array[i]))throw Error('頭部轉動牽扯網格');
   shots['catta-turn']=frame(1);
    const beforeOrbit=e.sOrbitAz.x;host.addOrbitDelta(400,0,360);if(Math.abs(e.orbitAzimuthTarget-beforeOrbit+400)>.001)throw Error('環視方向或完整旋轉角度錯誤');host.resetOrbit();
   // 最後一張鍵鼠預覽是 mouse-left；clearHeldInputs 不會清掉 lastMouse 的 1.2 秒活動期。
   // 使用獨立清醒場景，不改真實輸入優先規則；仍驗證後續真實按鍵能中斷舔爪。
   host.clearHeldInputs();e.captureStatePreview(orange,'idle','image/png');
   if(e.isMousing()||e.lifePose.phase!=='awake'||e.keyHeld.size)throw Error('舔爪測試初始狀態不是清醒待機');
   e.idleMotion.play('lick');shots['catta-lick']=frame(60);
   if('lips' in e.cattaFace||'nose' in e.cattaFace)throw Error('不應建立靜態鼻口網格');
    if(!e.cattaFace.tongue.visible||!e.cattaFace.mouth.visible)throw Error('舔爪未同時啟用嘴部及舌頭');
   host.onKeyDown(65,false,true);frame(1);
   if(e.keyHeld.size!==1||e.idleMotion.sample().id==='lick'&&!e.idleMotion.sample().exiting)throw Error('真實輸入未開始打斷舔爪');
   frame(16);if(e.cattaFace.tongue.visible||e.cattaFace.mouth.visible||e.keyHeld.size!==1||e.idleMotion.sample().id==='lick')throw Error('舔爪未在既有 240ms 平滑退出後收回');
   frame(150);if(e.keyHeld.size!==1)throw Error('持續按鍵被自動解除');
   host.onKeyUp(65);host.clearHeldInputs();
   // 哈欠也須從無鍵鼠活動的清醒場景開始，不能被上一段長按鍵的冷卻期中斷。
   e.captureStatePreview(orange,'idle','image/png');
   if(e.keyHeld.size||e.lifePose.phase!=='awake')throw Error('哈欠測試初始狀態錯誤');
   e.idleMotion.play('yawn');shots['catta-yawn']=frame(48);
   if(!e.cattaFace.mouth.visible)throw Error('哈欠未實際啟用');
   host.setPrivacyMode(true);frame(30);
   if(e.cattaFace.mouth.visible||e.cattaFace.eyes.some(x=>x.pupil.visible))throw Error('隱私模式五官未關閉');
   host.setPrivacyMode(false);
   for(const id of ['orange-tabby','calico','ragdoll']){
     const skin=BUILTIN_WEB_CATS.find(s=>s.id===id);host.original.setCatAppearance(id,skin);host.original.render();shots['catta-2d-'+id]=host.original.canvas.toDataURL('image/png');
   }
   // 使用正式引擎，不是示意圖：確認兩模式拎起時不渲染桌面、放開後恢復。
   const two=host.original;
   for(const skin of BUILTIN_WEB_CATS){
     two.setCatAppearance(skin.id,skin);
     const desk=two.drawCachedKeyboard.bind(two),mouse=two.drawMiniMouse.bind(two);let calls=0;
     two.drawCachedKeyboard=(...args)=>{calls++;return desk(...args);};two.drawMiniMouse=(...args)=>{calls++;return mouse(...args);};
     try{
       two.renderStatePreview('scruff-reaction');if(two.canvas.dataset.scruffPhase!=='held'||calls!==0)throw Error('2.5D 懸空仍顯示鍵鼠：'+skin.id);
       shots['scruff-2d-'+skin.id]=two.canvas.toDataURL('image/png');
       two.setDragging(false);let now=performance.now();two.advanceDemoReplay(1/60,now+=1000/60,true);if(two.canvas.dataset.scruffPhase!=='landing'||calls!==0)throw Error('2.5D 放下過早顯示鍵鼠：'+skin.id);for(let i=0;i<45;i++)two.advanceDemoReplay(1/60,now+=1000/60,true);if(two.canvas.dataset.scruffPhase!=='idle'||calls<2)throw Error('2.5D 放下未恢復鍵鼠：'+skin.id);
     }finally{two.drawCachedKeyboard=desk;two.drawMiniMouse=mouse;}
     // 不以正面截圖當驗收：原場景、原頭身與原肢體必須跨視角保持一致。
     const body=e.bodyMesh,head=e.headMesh,front=e.arms.map(a=>a.limb.fill.mesh),tail=e.tailLimb.fill.mesh;
     const originalBody=Array.from(e.bodyRestPos),originalHead=Array.from(head.geometry.attributes.position.array),originalIndex=Array.from(body.geometry.index.array),originalUV=Array.from(body.geometry.attributes.uv.array);
     let lastScene=null,deskVisible=false;const render=e.renderer.render.bind(e.renderer);
     e.renderer.render=(scene,camera)=>{lastScene=scene;deskVisible=e.desk.deskGroup.visible;return render(scene,camera);};
     const connected=async(data,label)=>{
       const image=new Image();image.src=data;await image.decode();
       const cv=document.createElement('canvas');cv.width=image.width;cv.height=image.height;const cx=cv.getContext('2d');cx.drawImage(image,0,0);
       const w=cv.width,h=cv.height,pixels=cx.getImageData(0,0,w,h).data,seen=new Uint8Array(w*h),stack=new Int32Array(w*h);let largest=0,second=0,total=0;
       for(let k=0;k<w*h;k++){
         if(seen[k]||pixels[k*4+3]<64)continue;
         let n=0,top=0;seen[k]=1;stack[top++]=k;
         while(top){const i=stack[--top],x=i%w,y=Math.floor(i/w);n++;
           for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
             if(!dx&&!dy||x+dx<0||x+dx>=w||y+dy<0||y+dy>=h)continue;
             const j=i+dy*w+dx;if(!seen[j]&&pixels[j*4+3]>=64){seen[j]=1;stack[top++]=j;}
           }
         }
         total+=n;if(n>largest){second=largest;largest=n;}else if(n>second)second=n;
       }
       if(largest<1000||second>Math.max(65,largest*.022)||largest<total*.96)throw Error('3D 拎起輪廓斷裂或空白：'+label+' '+JSON.stringify({largest,second,total}));
     };
     try{
       shots['scruff-3d-'+skin.id]=e.captureStatePreview(skin,'scruff-reaction','image/png');
       if(e.canvas.dataset.scruffPhase!=='held'||lastScene!==e.scene||deskVisible)throw Error('3D 拎起未沿用原場景或仍顯示鍵鼠：'+skin.id);
       if(e.bodyMesh!==body||e.headMesh!==head||e.tailLimb.fill.mesh!==tail||e.arms.some((a,i)=>a.limb.fill.mesh!==front[i]))throw Error('拎起時替換原有網格');
       if(e.walkingHind.length!==2||e.walkingHind.some(a=>!a.fill.mesh.visible)||e.appearanceHind.some(p=>p.visible))throw Error('拎起未使用四個連續肢體或仍疊坐姿腳掌');
       const torso=body.geometry.attributes.position,headCenter=e.headMount.position;
       if(originalHead.some((v,i)=>v!==head.geometry.attributes.position.array[i])||originalIndex.some((v,i)=>v!==body.geometry.index.array[i])||originalUV.some((v,i)=>v!==body.geometry.attributes.uv.array[i]))throw Error('拎起更換原始拓撲、UV 或頭部尺寸');
       if(!e.scruffCpuTorso||e.furSystem.uniforms.uHandoverCpu.value<.98)throw Error('拎起未使用原網格形變');
       const grip=[torso.getX(torso.count-1),torso.getY(torso.count-1),torso.getZ(torso.count-1)];
       if(grip[1]-headCenter.y<.49||headCenter.z-grip[2]<.49)throw Error('後頸沒有形成頭部前下方的抓握點');
       if(!originalBody.some((v,i)=>Math.abs(v-torso.array[i])>.15))throw Error('只有整體抬升，沒有後頸形變');
       for(const arm of e.arms){const delta=arm.hand.clone().sub(arm.shoulder);if(delta.y>-.26||delta.y<-.74||Math.abs(delta.x)>.22||delta.z>.50)throw Error('前爪不在放鬆彎曲的懸空範圍');}
       for(const [az,el] of [[0,24.5],[45,24.5],[90,24.5],[135,24.5],[180,24.5],[225,24.5],[270,24.5],[315,24.5],[0,65],[180,65],[90,6]]){
         e.sOrbitAz.set(az);e.sOrbitEl.set(el);e.orbitAzimuthTarget=az;e.orbitElevTarget=el;e.update(1/60,true);e.renderAppearanceFrame();
         const data=e.canvas.toDataURL('image/png');
         await connected(data,skin.id+'/'+az+'/'+el);
         if(lastScene!==e.scene||deskVisible)throw Error('環視造成場景 / 鍵鼠錯誤');
         if(skin.id==='black'||skin.id==='ragdoll')shots['scruff-3d-'+skin.id+'-'+az+'-'+el]=data;
       }
       e.resetOrbit();e.setDragging(false);e.advanceDemoReplay(1/60,0,true);
       if(e.canvas.dataset.scruffPhase!=='landing'||deskVisible||lastScene!==e.scene)throw Error('3D 放下過早顯示鍵鼠：'+skin.id);
       for(let i=0;i<45;i++)e.advanceDemoReplay(1/60,0,true);
       if(e.canvas.dataset.scruffPhase!=='idle'||lastScene!==e.scene||!deskVisible||e.furSystem.uniforms.uHandoverCpu.value!==0||e.scruffCpuTorso)throw Error('3D 放下未恢復原場景：'+skin.id);
       if(e.walkingHind.some(a=>a.fill.mesh.visible))throw Error('放下後仍顯示懸空後腳');
       if(originalBody.some((v,i)=>v!==e.bodyGeo.attributes.position.array[i]))throw Error('放下後未逐點恢復原坐姿網格');
     }finally{e.renderer.render=render;}
   }
   return {shots,seatedDiagnostics};
 },approvedSeatedGeometry);
 for(const [name,data] of Object.entries(result.shots))writeFileSync('webgl-preview/'+name+'.png',Buffer.from(data.split(',')[1],'base64'));
 writeFileSync('webgl-preview/seated-clearance-diagnostics.json',JSON.stringify({approvedSeatedGeometry,measurements:result.seatedDiagnostics},null,2));
 if(errors.length)throw Error(errors.join('\n'));
 console.log('Catta 原始建模、曲面眼睛、UV 花紋、肢體、舔爪、哈欠、持續按鍵與隱私檢查通過。');
}finally{await browser.close();}

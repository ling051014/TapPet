import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync} from 'node:fs';
mkdirSync('webgl-preview',{recursive:true});
const browser=await chromium.launch({headless:true,args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:540,height:456},deviceScaleFactor:1});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 const url='http://127.0.0.1:5173/__idle-parity';
 await page.route(url,r=>r.fulfill({contentType:'text/html',body:'<!doctype html><html><body><div style="position:relative;width:540px;height:456px"><canvas id="pet" style="width:100%;height:100%"></canvas></div></body></html>'}));
 await page.goto(url);
 const result=await page.evaluate(async()=>{
   const {PREVIEW_STATES,RendererHost,TapPetEngine,IDLE_MOTIONS,LIFE_PREVIEWS,INPUT_PREVIEWS,SOCIAL_PREVIEWS,PLAY_PREVIEWS,PROP_PREVIEWS,KEY_REACTION_PREVIEWS,MUSIC_PREVIEWS}=await import('/src/previewExport.ts');
   const {BUILTIN_WEB_CATS}=await import('/src/builtinCats.ts');
   const lazyCanvas=document.createElement('canvas');lazyCanvas.style.cssText='width:420px;height:440px';document.body.append(lazyCanvas);
   const lazy=new RendererHost(lazyCanvas,{embedded:true});lazy.setKeyboardConfig('108','viewer');lazy.setRenderScale(.75);lazy.setBell('#123456',false);lazy.setHeadphones(true);
   if(lazy.originalEngine||lazyCanvas.dataset.renderer2dReady!=='false')throw Error('設定預載不應建立 2.5D 引擎');
   if(await lazy.setRenderMode('3d')!=='3d'||lazy.originalEngine)throw Error('直接啟動 3D 不得配置 2.5D 引擎');
   if(await lazy.setRenderMode('2d')!=='2d'||!lazy.originalEngine||lazy.original.renderScale!==.75||lazy.original.keyboardLayout!=='108')throw Error('按需建立 2.5D 未恢復共用設定');
   lazy.stop();lazy.release3D();lazyCanvas.remove();
   const host=new RendererHost(document.querySelector('#pet'),{embedded:true});
   const skin=BUILTIN_WEB_CATS.find(s=>s.id==='black');host.setCatAppearance(skin.id,skin);
   const two=host.original;
   // 啟動前的確定性手動逐步更新；不讓兩個 renderer 同時推進。
   host.idleMotion.play('stretch');let now=performance.now();
   for(let i=0;i<60;i++)two.update(1/60,now+i*1000/60);
   const before=host.getIdleMotionPose();if(before.id!=='stretch'||before.weight<.65)throw Error('2.5D 未進入伸展');
   if(await host.setRenderMode('3d')!=='3d')throw Error('WebGL 初始化失敗');
   const same=()=>JSON.stringify(host.getIdleMotionPose());
   // 隱藏 2.5D 的像素資源可回收，resize 不應偷偷重建；回切仍使用同一生命時計。
   two.setParked(true);host.resize();if(two.canvas.width!==1||two.canvas.height!==1)throw Error('3D 使用中重建了隱藏 2.5D 畫布');
   if(same()!==JSON.stringify(before))throw Error('切換至 3D 重設了共用動作');
   const three=host.three;three.update(1/60);
   const after=host.getIdleMotionPose();
   if(after.id!=='stretch'||after.exiting||after.progress<=before.progress)throw Error('3D 未續播共用動作');
   await host.setRenderMode('2d');
   if(same()!==JSON.stringify(after))throw Error('切回 2.5D 重設了共用動作');
   if(two.canvas.width<=1||two.canvas.height<=1)throw Error('切回 2.5D 未重建畫布');
   // 真實按鍵優先；保護模式立即取消動作。
   host.onKeyDown(65,false,false);two.update(1/60,performance.now());
   if(!host.getIdleMotionPose().exiting||two.interaction.snapshot().pressedKeys!==1)throw Error('伸展未讓出真實鍵盤');
   host.onKeyUp(65);host.setPrivacyMode(true);
   if(host.getIdleMotionPose().id!==null)throw Error('防窺未立即取消自主動作');
   host.setPrivacyMode(false);await host.setRenderMode('3d');
   // 實際按住雙鍵與雙滑鼠鍵切換；不得重複計數或遺留卡鍵。
   host.onKeyDown(65,false,false);host.onKeyDown(76,false,false);host.onMouseDown('left');host.onMouseDown('right');
   const cpsBefore=host.getLifePose().cps;
   await host.setRenderMode('2d');
   if(two.interaction.snapshot().pressedKeys!==2||!two.mouseLeftDown||!two.mouseRightDown||host.getLifePose().cps!==cpsBefore)throw Error('切到 2.5D 遺失按壓或重複計數');
   await host.setRenderMode('3d');
   if(three.keyHeld.size!==2||!three.leftMouseDown||!three.rightMouseDown||host.getLifePose().cps!==cpsBefore)throw Error('切到 3D 遺失按壓或重複計數');
   host.onKeyUp(65);host.onMouseUp('left');await host.setRenderMode('2d');
   if(two.interaction.snapshot().pressedKeys!==1||two.mouseLeftDown||!two.mouseRightDown)throw Error('放開單鍵未反映到下一個 renderer');
   host.setPrivacyMode(true);host.setPrivacyMode(false);await host.setRenderMode('3d');
   if(three.keyHeld.size||three.leftMouseDown||three.rightMouseDown)throw Error('防窺後重播舊按壓');
   // 深睡及喚醒時切換，不能重新計算等待時間或重放起床氣。
   host.lifeMotion.seekIdleForPreview(5);
   for(let i=0;i<600;i++)three.update(1/60,i===599);
   const sleeping=host.getLifePose();if(sleeping.phase!=='deep-sleep')throw Error('3D 未進入熟睡');
   await host.setRenderMode('2d');
   if(JSON.stringify(host.getLifePose())!==JSON.stringify(sleeping)||two.sleepPose!==sleeping.sleep)throw Error('切換至 2.5D 重置睡姿');
   host.onKeyDown(65,false,false);two.update(1/60,performance.now());
   const waking=host.getLifePose();if(waking.phase!=='wake'||!waking.wakeGrump||!waking.angry)throw Error('未共享起床氣');
   host.onKeyUp(65);await host.setRenderMode('3d');
   if(JSON.stringify(host.getLifePose())!==JSON.stringify(waking)||three.sleepAmt!==waking.sleep)throw Error('切換至 3D 重置情緒');
   host.setPrivacyMode(true);host.setPrivacyMode(false);
   // 共用節拍切換時必須保留權重與相位。
   host.setMusicMode('dance');for(let i=0;i<75;i++)three.update(1/60,i===74);
   const music=host.getMusicPose();if(music.weight<.9)throw Error('3D 未進入音樂動態');
   await host.setRenderMode('2d');if(JSON.stringify(host.getMusicPose())!==JSON.stringify(music))throw Error('切換重置音樂節拍');
   two.update(1/60,performance.now());const next=host.getMusicPose();if(next.phase===music.phase)throw Error('2.5D 未續播節拍');
   await host.setRenderMode('3d');if(JSON.stringify(host.getMusicPose())!==JSON.stringify(next))throw Error('切回 3D 重置節拍');
   host.setMusicMode('off');host.setPrivacyMode(true);host.setPrivacyMode(false);
   // 直接執行官網睡眠情境與真正共用生命週期，驗收每個標籤落定且中途不醒。
   const {MAIN_DEMO_SCENES,validateDemoCoverage,restoreDemoScenePosition}=await import('/src/demoSequence.ts');
   validateDemoCoverage();
   const migrated=restoreDemoScenePosition('sleep-loaf',4000);
   if(migrated.scene!=='doze'||migrated.offset!==20600)throw Error('舊睡姿展示進度未遷移');
   const sequence=MAIN_DEMO_SCENES.find(s=>s.marks[0].id==='doze');
   const lifecycle=new host.lifeMotion.constructor(()=>.5);
   const wakeAt=sequence.marks.find(m=>m.id==='wake').at;
   let eventIndex=0,markIndex=0;const observed=new Set();
   for(let frame=0;frame<=Math.ceil(wakeAt*60/1000)+120;frame++){
     const at=frame*1000/60;
     while(eventIndex<sequence.events.length&&sequence.events[eventIndex].at<=at){
       const command=sequence.events[eventIndex++].command;
       if(command.kind==='sleep-start')lifecycle.seekIdleForPreview();
       else if(command.kind==='sleep-posture')lifecycle.requestSleepPostureForDemo(command.id);
       else if(command.kind==='move'||command.kind==='action')lifecycle.activity('move');
     }
     const pose=lifecycle.step(1/60);
     if(at>=4900&&at<wakeAt&&(pose.sleep<.98||pose.phase==='wake'||pose.phase==='awake'))throw Error('官網睡姿切換中途喚醒');
     if(at<wakeAt&&pose.sleep>=.98&&!pose.sleepPosture.transitioning)observed.add(pose.sleepPosture.id);
     while(markIndex<sequence.marks.length&&sequence.marks[markIndex].at<=at){
       const mark=sequence.marks[markIndex++];
       if(/^sleep-(loaf|prone|curl|side|face|stretch|belly)$/.test(mark.id)&&(pose.sleepPosture.id!==mark.id.slice(6)||pose.sleepPosture.transitioning))throw Error(mark.id+': 展示標籤早於姿勢落定');
       if(mark.id==='sleep-turn'&&!pose.sleepPosture.transitioning)throw Error('翻身未接續同一睡眠');
     }
   }
   if(observed.size!==7||lifecycle.sample().sleep>.01)throw Error('睡眠情境未完整展示七姿及最終喚醒');
   const frames=[];
   const shots={};
   for(const def of IDLE_MOTIONS){
     const canvas=document.createElement('canvas');canvas.width=420;canvas.height=440;
     canvas.style.cssText='width:420px;height:440px';document.body.append(canvas);
     const engine=new TapPetEngine(canvas,{embedded:true,snapshot:true});engine.setCatAppearance(skin.id,skin);engine.setKeyboardConfig('laptop','cat');engine.renderStatePreview(def.id);
     const p2=engine.idleMotion.sample();
     const px=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
     let visible=0;for(let i=3;i<px.length;i+=4)if(px[i]>20)visible++;
     if(visible<500||p2.id!==def.id)throw Error(def.id+' 2.5D 無有效畫面 / 姿態');
     shots[def.id+'-2d']=canvas.toDataURL('image/png');canvas.remove();
     const source=three.captureStatePreview(skin,def.id,'image/png');const p3=three.idleMotion.sample();
     const image=new Image();image.src=source;await image.decode();
     const read=document.createElement('canvas');read.width=image.width;read.height=image.height;const ctx=read.getContext('2d');ctx.drawImage(image,0,0);
     const rgba=ctx.getImageData(0,0,read.width,read.height).data;
     let rendered=0;for(let i=3;i<rgba.length;i+=4)if(rgba[i]>20)rendered++;
     if(rendered<500||p3.id!==def.id)throw Error(def.id+' 3D 無有效畫面 / 姿態');
     if(JSON.stringify(p2)!==JSON.stringify(p3))throw Error(def.id+' 共用相位 / 控制參數不一致');
     shots[def.id+'-3d']=source;frames.push({id:def.id,progress:p2.progress,visible2d:visible,visible3d:rendered});
   }
   for(const def of LIFE_PREVIEWS){
     const canvas=document.createElement('canvas');canvas.width=420;canvas.height=440;canvas.style.cssText='width:420px;height:440px';document.body.append(canvas);
     const engine=new TapPetEngine(canvas,{embedded:true,snapshot:true});engine.setCatAppearance(skin.id,skin);engine.setKeyboardConfig('laptop','cat');engine.renderStatePreview(def.id);
     const a=engine.lifeMotion.sample();const pixels=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
     let visible=0;for(let i=3;i<pixels.length;i+=4)if(pixels[i]>20)visible++;
     if(visible<500)throw Error(def.id+' 2.5D 空白');
     shots[def.id+'-2d']=canvas.toDataURL('image/png');canvas.remove();
     const source=three.captureStatePreview(skin,def.id,'image/png'),b=three.lifeMotion.sample();
     const image=new Image();image.src=source;await image.decode();const read=document.createElement('canvas');read.width=image.width;read.height=image.height;const ctx=read.getContext('2d');ctx.drawImage(image,0,0);
     const rgba=ctx.getImageData(0,0,read.width,read.height).data;let rendered=0;for(let i=3;i<rgba.length;i+=4)if(rgba[i]>20)rendered++;
     if(rendered<500||a.phase!==b.phase||a.angry!==b.angry||a.wakeGrump!==b.wakeGrump||Math.abs(a.sleep-b.sleep)>.002||Math.abs(a.anger-b.anger)>.002||Math.abs(a.blink-b.blink)>.002||Math.abs(a.startleWake-b.startleWake)>.002||Math.abs(a.impact-b.impact)>.002)throw Error(def.id+' 生命狀態不一致 '+JSON.stringify({a:{phase:a.phase,angry:a.angry,wakeGrump:a.wakeGrump,sleep:a.sleep,anger:a.anger,blink:a.blink,startleWake:a.startleWake,impact:a.impact},b:{phase:b.phase,angry:b.angry,wakeGrump:b.wakeGrump,sleep:b.sleep,anger:b.anger,blink:b.blink,startleWake:b.startleWake,impact:b.impact},rendered}));
     shots[def.id+'-3d']=source;frames.push({id:def.id,phase:a.phase,visible2d:visible,visible3d:rendered});
   }
   host.socialMotion.play('fright');
   for(let i=0;i<51;i++)three.update(1/60,i===50);
   const frightened=host.getSocialPose();if(frightened.phase!=='puff-up')throw Error('3D 未進入炸毛');
   await host.setRenderMode('2d');
   if(JSON.stringify(host.getSocialPose())!==JSON.stringify(frightened))throw Error('切換重設炸毛狀態');
   two.update(1/60,performance.now());
   if(host.getSocialPose().progress<=frightened.progress)throw Error('2.5D 未續播炸毛');
   await host.setRenderMode('3d');
   for(const def of SOCIAL_PREVIEWS){
     const canvas=document.createElement('canvas');canvas.width=420;canvas.height=440;canvas.style.cssText='width:420px;height:440px';document.body.append(canvas);
     const engine=new TapPetEngine(canvas,{embedded:true,snapshot:true});engine.setCatAppearance(skin.id,skin);engine.setKeyboardConfig('laptop','cat');engine.renderStatePreview(def.id);
     const a=engine.socialMotion.sample();const pixels=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
     let visible=0;for(let i=3;i<pixels.length;i+=4)if(pixels[i]>20)visible++;
     if(visible<500||a.phase!==def.id)throw Error(def.id+' 2.5D 無效');
     shots[def.id+'-2d']=canvas.toDataURL('image/png');canvas.remove();
     const source=three.captureStatePreview(skin,def.id,'image/png'),b=three.socialMotion.sample();
     const image=new Image();image.src=source;await image.decode();const read=document.createElement('canvas');read.width=image.width;read.height=image.height;const ctx=read.getContext('2d');ctx.drawImage(image,0,0);
     const rgba=ctx.getImageData(0,0,read.width,read.height).data;let rendered=0;for(let i=3;i<rgba.length;i+=4)if(rgba[i]>20)rendered++;
     if(rendered<500||JSON.stringify(a)!==JSON.stringify(b))throw Error(def.id+' 共用反應不一致');
     shots[def.id+'-3d']=source;frames.push({id:def.id,phase:a.phase,visible2d:visible,visible3d:rendered});
   }
   for(const [defs,controller] of [[PLAY_PREVIEWS,'idleMotion'],[PROP_PREVIEWS,'idleMotion'],[KEY_REACTION_PREVIEWS,'keyReaction'],[MUSIC_PREVIEWS,'musicMotion']]){
     for(const def of defs){
       const canvas=document.createElement('canvas');canvas.width=420;canvas.height=440;canvas.style.cssText='width:420px;height:440px';document.body.append(canvas);
       const engine=new TapPetEngine(canvas,{embedded:true,snapshot:true});engine.setCatAppearance(skin.id,skin);engine.setKeyboardConfig('laptop','cat');engine.renderStatePreview(def.id);
       const a=engine[controller].sample();const pixels=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
       let visible=0;for(let i=3;i<pixels.length;i+=4)if(pixels[i]>20)visible++;
       if(visible<500)throw Error(def.id+' 2.5D 空白');
       shots[def.id+'-2d']=canvas.toDataURL('image/png');canvas.remove();
       const source=three.captureStatePreview(skin,def.id,'image/png'),b=three[controller].sample();
       const image=new Image();image.src=source;await image.decode();const read=document.createElement('canvas');read.width=image.width;read.height=image.height;const ctx=read.getContext('2d');ctx.drawImage(image,0,0);
       const rgba=ctx.getImageData(0,0,read.width,read.height).data;let rendered=0;for(let i=3;i<rgba.length;i+=4)if(rgba[i]>20)rendered++;
       if(rendered<500||JSON.stringify(a)!==JSON.stringify(b))throw Error(def.id+' 共用玩耍 / 訊號姿態不一致');
       shots[def.id+'-3d']=source;frames.push({id:def.id,phase:a.playPhase??a.mode??a.id,visible2d:visible,visible3d:rendered});
     }
   }
   for(const def of INPUT_PREVIEWS){
     const canvas=document.createElement('canvas');canvas.style.cssText='width:420px;height:440px';document.body.append(canvas);
     const engine=new TapPetEngine(canvas,{embedded:true,snapshot:true});engine.setCatAppearance(skin.id,skin);engine.setKeyboardConfig('laptop','cat');engine.renderStatePreview(def.id);
     const a=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;
     let visible=0;for(let i=3;i<a.length;i+=4)if(a[i]>20)visible++;
     if(visible<500)throw Error(def.id+' 2.5D 空白');shots[def.id+'-2d']=canvas.toDataURL('image/png');canvas.remove();
     const source=three.captureStatePreview(skin,def.id,'image/png');const image=new Image();image.src=source;await image.decode();const read=document.createElement('canvas');read.width=image.width;read.height=image.height;const ctx=read.getContext('2d');ctx.drawImage(image,0,0);
     const rgba=ctx.getImageData(0,0,read.width,read.height).data;let rendered=0;for(let i=3;i<rgba.length;i+=4)if(rgba[i]>20)rendered++;
     if(rendered<500)throw Error(def.id+' 3D 空白');shots[def.id+'-3d']=source;frames.push({id:def.id,visible2d:visible,visible3d:rendered});
   }
   // 任何未列入控制器分組的基本 / 空間情境亦必須通過兩模式非空檢查。
   const covered=new Set(frames.map(f=>f.id));
   for(const def of PREVIEW_STATES.filter(d=>!covered.has(d.id))){
     const canvas=document.createElement('canvas');canvas.width=420;canvas.height=440;canvas.style.cssText='width:420px;height:440px';document.body.append(canvas);
     const engine=new TapPetEngine(canvas,{embedded:true,snapshot:true});engine.setCatAppearance(skin.id,skin);engine.setKeyboardConfig('laptop','cat');engine.renderStatePreview(def.id);
     const pixels=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data;let visible=0;for(let i=3;i<pixels.length;i+=4)if(pixels[i]>20)visible++;
     if(visible<500)throw Error(def.id+' 2.5D 空白');shots[def.id+'-2d']=canvas.toDataURL('image/png');canvas.remove();
     const source=three.captureStatePreview(skin,def.id,'image/png');const image=new Image();image.src=source;await image.decode();const read=document.createElement('canvas');read.width=image.width;read.height=image.height;const ctx=read.getContext('2d');ctx.drawImage(image,0,0);
     const rgba=ctx.getImageData(0,0,read.width,read.height).data;let rendered=0;for(let i=3;i<rgba.length;i+=4)if(rgba[i]>20)rendered++;
     if(rendered<500)throw Error(def.id+' 3D 空白');shots[def.id+'-3d']=source;frames.push({id:def.id,visible2d:visible,visible3d:rendered});
   }
   host.stop();return {frames,shots};
 });
 assert.equal(result.frames.length,187);assert.equal(new Set(result.frames.map(f=>f.id)).size,187);assert.deepEqual(errors,[]);
 for(const [name,data] of Object.entries(result.shots))writeFileSync('webgl-preview/idle-'+name+'.png',Buffer.from(data.split(',')[1],'base64'));
 writeFileSync('webgl-preview/idle-parity.json',JSON.stringify(result.frames,null,2));
 console.log('187 個預覽入口均完成雙模式非空畫面檢查；既有控制器另比對共用相位及模式切換。仍需美術與原生平台驗收');
}finally{await browser.close();}

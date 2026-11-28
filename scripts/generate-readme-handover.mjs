// Record actual 2.5D and 3D handovers for README, not an independently drawn animation.
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync,readFileSync,statSync,mkdtempSync,rmSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import path from 'node:path';
const out=path.resolve(process.argv[2]??'readme-handover');
mkdirSync(out,{recursive:true});
const fps=18,width=640,height=440;
const browser=await chromium.launch({headless:true,args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const manifest=[];
try{
 for(const mode of ['2d','3d']){
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1,reducedMotion:'no-preference'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if(m.type()==='error'&&/THREE.WebGLProgram|shader error/i.test(m.text()))errors.push(m.text());});
  const url='http://127.0.0.1:5173/__readme-handover';
  await page.route(url,r=>r.fulfill({contentType:'text/html',body:'<!doctype html><html><body style="margin:0"><div style="position:relative;width:'+width+'px;height:'+height+'px"><canvas id="pet" style="width:100%;height:100%"></canvas></div></body></html>'}));
  await page.goto(url);
  await page.evaluate(()=>document.fonts.ready);
  await page.evaluate(async({mode,width,height,fps})=>{
   const {RendererHost,sampleHandover,handoverTiming}=await import('/src/previewExport.ts');
   const {BUILTIN_WEB_CATS}=await import('/src/builtinCats.ts');
   const canvas=document.getElementById('pet');
   const host=new RendererHost(canvas,{embedded:true,pixelRatioLimit:1});
   const skins=['black','ragdoll','orange-tabby','calico','siamese','black'].map(id=>BUILTIN_WEB_CATS.find(s=>s.id===id));
   if(skins.some(s=>!s))throw Error('README 換班外觀清單無效');
   host.setCatAppearance(skins[0].id,skins[0]);host.setKeyboardConfig('laptop','cat');
   if(await host.setRenderMode(mode)!==mode)throw Error('無法建立 '+mode+' 渲染器');
   const engine=mode==='3d'?host.three:host.original;
   if(!engine)throw Error('引擎不存在');
   engine.idleMotion.reset(false);engine.lifeMotion.setSleepDelay(0);
   engine.setCollar('none');engine.setHeadphones(false);engine.setMusicMode('off');engine.showKeyBubbles=false;
   const shot=document.createElement('canvas');shot.width=width;shot.height=height;
   const ctx=shot.getContext('2d',{alpha:false,willReadFrequently:true});
   if(!ctx)throw Error('無法建立 GIF 擷取畫布');
   const names={'airplane':'飛機耳','puff':'炸毛','glance':'回頭','tail-flick':'甩尾','reluctant':'不情願'};
   const variants=Object.keys(names);
   const source=mode==='3d'?engine.renderer.domElement:canvas;
   let clock=performance.now(),index=0;
   const advance=()=>{
    const dt=1/fps;clock+=dt*1000;
    if(mode==='3d'){engine.update(dt,true);engine.appearancePartner?.update(dt,true);}
    else {engine.setDemoReplayClock(clock);engine.update(dt,clock);if(engine.appearancePartner){engine.appearancePartner.setDemoReplayClock(clock);engine.appearancePartner.update(dt,clock);}}
   };
   const paint=()=>{
    if(mode==='3d')engine.renderAppearanceFrame();else engine.render();
    ctx.fillStyle='#e9ecea';ctx.fillRect(0,0,width,height);ctx.drawImage(source,0,0,width,height);
   };
   const capture=(label)=>{
    paint();
    ctx.fillStyle='#303336';ctx.font='600 16px "Noto Sans CJK TC","Microsoft JhengHei",sans-serif';
    ctx.textBaseline='top';ctx.textAlign='left';ctx.fillText(label,18,14);
    return shot.toDataURL('image/png');
   };
   const pixels=()=>{paint();return ctx.getImageData(0,0,width,height).data;};
   const difference=(a,b)=>{let n=0;for(let i=0;i<a.length;i+=4)if(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2])>36)n++;return n;};
   const applySkin=skin=>{if(mode==='3d')engine.setCatSkin(skin);else engine.setCatAppearance(skin.id,skin);};
   window.captureNextHandover=()=>{
    if(index>=variants.length)throw Error('所有換班已擷取');
    const variant=variants[index],old=skins[index],next=skins[index+1],label=names[variant]+' · '+old.name+' → '+next.name;
    const timing=handoverTiming(variant),duration=Object.values(timing).reduce((a,b)=>a+b,0),frames=[];
    engine.endAppearanceHandover();applySkin(old);
    engine.lifeMotion.reset();engine.idleMotion.reset(false);engine.socialMotion.reset();engine.keyReaction.reset();
    engine.clearHeldInputs();engine.resetAppearanceInput();engine.syncLifePose();engine.syncSocialPose();engine.syncMotionPose();
    engine.beginAppearanceHandover(next);
    const partner=engine.appearancePartner;
    if(!partner||partner===engine)throw Error('未建立獨立第二角色');
    if(mode==='3d'&&(partner.renderer!==engine.renderer||partner.desk!==engine.desk||partner.furSystem===engine.furSystem))throw Error('3D 換班必須共用鍵鼠與 WebGL 且保有獨立毛色');
    partner.lifeMotion.setSleepDelay(0);partner.showKeyBubbles=false;
    let contactProof=null;
    const count=Math.ceil(duration/1000*fps);
    for(let i=0;i<=count;i++){
     const time=Math.min(duration,i*1000/fps);
     const frame=sampleHandover(variant,time);
     engine.setAppearanceHandover(frame);advance();
     if(!contactProof&&time>=timing.approach+timing.contact*.45&&frame.bothVisible){
      const both=pixels();
      engine.setAppearanceHandover({...frame,incoming:{...frame.incoming,hidden:true}});
      const oldOnly=pixels();
      engine.setAppearanceHandover({...frame,outgoing:{...frame.outgoing,hidden:true}});
      const nextOnly=pixels();
      engine.setAppearanceHandover(frame);
      contactProof={incomingPixels:difference(both,oldOnly),outgoingPixels:difference(both,nextOnly)};
      if(contactProof.incomingPixels<300||contactProof.outgoingPixels<300)throw Error('雙貓同框的實際像素驗證失敗 '+mode+'/'+variant+': '+JSON.stringify(contactProof));
     }
     frames.push(capture(label));
    }
    if(!contactProof)throw Error('未擷取同框階段');
    const finalFrame=sampleHandover(variant,duration);
    engine.setAppearanceHandover(finalFrame);
    for(let i=0;i<8;i++){advance();frames.push(capture(label));}
    engine.endAppearanceHandover();applySkin(next);engine.setAppearancePose({...finalFrame.incoming,active:false});
    index++;
    return {variant,from:old.id,to:next.id,contactProof,frames,duration};
   };
  },{mode,width,height,fps});
  const temp=mkdtempSync(path.join(tmpdir(),'tappet-handover-'));
  try{
   const clips=[];let n=0;
   for(let i=0;i<5;i++){
    const result=await page.evaluate(()=>window.captureNextHandover());
    for(const data of result.frames){
     assert(data.startsWith('data:image/png;base64,'));
     const name='frame_'+String(n++).padStart(5,'0')+'.png';
     writeFileSync(path.join(temp,name),Buffer.from(data.split(',')[1],'base64'));
    }
    clips.push({variant:result.variant,from:result.from,to:result.to,frames:result.frames.length,contactProof:result.contactProof,duration:result.duration});
    console.log(mode+' '+result.variant+' '+JSON.stringify(result.contactProof));
   }
   assert.deepEqual(errors,[]);
   const gif=path.join(out,'preview_handover_'+mode+'.gif');
   const palette=path.join(temp,'palette.png'),input=path.join(temp,'frame_%05d.png');
   execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-framerate',String(fps),'-i',input,'-vf','palettegen=stats_mode=diff:max_colors=192','-frames:v','1',palette],{stdio:'inherit'});
   execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-framerate',String(fps),'-i',input,'-i',palette,'-lavfi','paletteuse=dither=sierra2_4a:diff_mode=rectangle','-loop','0',gif],{stdio:'inherit'});
   const probe=JSON.parse(execFileSync('ffprobe',['-v','error','-count_frames','-select_streams','v:0','-show_entries','stream=width,height,nb_read_frames','-of','json',gif],{encoding:'utf8'})).streams[0];
   assert.equal(probe.width,width);assert.equal(probe.height,height);assert.equal(Number(probe.nb_read_frames),n);
   const bytes=statSync(gif).size;
   assert(bytes>20000&&bytes<20*1024*1024,'GIF 大小異常：'+bytes);
   assert.equal(readFileSync(gif).subarray(0,6).toString(),'GIF89a');
   manifest.push({file:path.basename(gif),mode,width,height,fps,frames:n,bytes,clips});
  }finally{rmSync(temp,{recursive:true,force:true});await page.close();}
 }
 assert.equal(manifest.length,2);
 writeFileSync(path.join(out,'manifest.json'),JSON.stringify(manifest,null,2));
 console.log('兩種真實引擎、十次交接及雙貓同框像素驗證完成');
}finally{await browser.close();}

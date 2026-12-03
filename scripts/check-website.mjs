import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdirSync, existsSync, readFileSync, readdirSync } from 'node:fs';

const published=JSON.parse(readFileSync('website/src/windowsRelease.json','utf8'));
assert(published.version&&published.commit&&published.app&&published.installer,'不得清空最後成功的發布資料');
// 只允許根目錄首頁，不再複製第二份網站或保留子目錄入口。
assert(existsSync('dist-web/index.html'),'預覽建置缺少根目錄首頁');
assert.deepEqual(readdirSync('dist-web',{recursive:true}).map(String).filter(file=>/(?:^|[\\/])index\.html$/.test(file)),['index.html'],'預覽建置不得另外產生子目錄首頁');
assert(existsSync('dist-web/404.html'),'缺少根目錄 404 頁面');
assert(existsSync('dist-web/licenses.html'),'缺少站內授權頁');

mkdirSync('website-preview',{recursive:true});
const browser=await chromium.launch({headless:true,args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try {
  for(const [name,width,height] of [['desktop',1440,960],['mobile',390,844]]){
    const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1,colorScheme:'dark',reducedMotion:'no-preference'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    let releaseRequests=0;
    await page.route(/^https:\/\/api\.github\.com\/repos\/ling051014\/(?:TapPet|KuroCat-TW)\/releases\/tags\/windows-dev$/,route=>{releaseRequests++;return route.abort();});
    const verifyBundles=async (entry,prefix)=>{
      const response=await page.goto(entry,{waitUntil:'domcontentloaded'});
      assert(response?.ok(),'無法開啟預覽網址：'+entry);
      assert.equal(new URL(page.url()).pathname,prefix);
      const bundles=await page.evaluate(()=>({
        css:[...document.querySelectorAll('link[rel="stylesheet"]')].map(e=>e.href),
        js:[...document.querySelectorAll('script[type="module"][src]')].map(e=>e.src),
        logo:document.querySelector('.brand-current img')?.src,
      }));
      assert(bundles.css.length>0&&bundles.js.length>0&&bundles.logo,'缺少正式建置資源');
      for(const [kind,urls] of Object.entries({css:bundles.css,js:bundles.js,logo:[bundles.logo]})){
        for(const url of urls){
          assert(new URL(url).pathname.startsWith(prefix+'assets/'),'資源路徑錯誤：'+url);
          const asset=await page.request.get(url);
          assert(asset.ok(),'無法讀取建置資源：'+url);
          const type=asset.headers()['content-type']||'';
          assert(kind==='css'?type.includes('text/css'):kind==='js'?/javascript|ecmascript/.test(type):type.includes('image/svg+xml'),'建置資源 MIME 錯誤：'+url+' '+type);
        }
      }
      await page.waitForFunction(()=>[...document.styleSheets].some(s=>{try{return s.cssRules.length>0}catch{return false}}));
      await page.waitForFunction(()=>{const img=document.querySelector('.brand-current img');return img?.complete&&img.naturalWidth>0});
    };
    await verifyBundles('http://127.0.0.1:5173/','/');
    await verifyBundles('http://127.0.0.1:5173/#download','/');
    assert.equal(new URL(page.url()).hash,'#download');
    const nav=page.locator('.global-nav');
    const navOrder=await nav.locator('.nav-links a').evaluateAll(links=>links.map(a=>a.hash.slice(1)));
    assert.deepEqual(navOrder,['playground','download','features','state-gallery','faq'],'目錄順序必須依實際頁面內容排列');
    assert.deepEqual(await page.locator('main#top > section').evaluateAll((sections,ids)=>sections.map(s=>s.id).filter(id=>ids.includes(id)),navOrder),navOrder);
    assert.equal(await page.locator('#guide').count(),0,'重複的使用指南已移除');
    if(name==='mobile'){
      // 固定文件流收合，不讓試玩畫布在捲動時重新配置尺寸。
      await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
      await page.waitForFunction(()=>window.scrollY===0&&!document.querySelector('.global-nav').classList.contains('is-compact')&&Math.abs(document.querySelector('.global-nav').getBoundingClientRect().top)<1);
      const geometry=await nav.evaluate(el=>({height:el.offsetHeight,links:[...el.querySelectorAll('.nav-links a')].map(a=>({w:a.getBoundingClientRect().width,h:a.getBoundingClientRect().height,y:a.getBoundingClientRect().top,fits:a.scrollWidth<=a.clientWidth+1})),width:el.scrollWidth,client:el.clientWidth}));
      assert.equal(geometry.links.length,5,'手機版須保留五個導覽入口');
      assert(geometry.links.every(a=>Math.abs(a.w-geometry.links[0].w)<1&&Math.abs(a.y-geometry.links[0].y)<1&&a.h>=44&&a.fits),'手機導覽須單列等寬、足夠點擊高度且不截斷');
      assert(geometry.width<=geometry.client+1,'手機頂條水平溢出');
      await page.screenshot({path:'website-preview/mobile-nav-expanded.png'});
      await page.evaluate(()=>window.scrollTo({top:320,behavior:'instant'}));
      await page.waitForFunction(()=>{const n=document.querySelector('.global-nav');return n.classList.contains('is-compact')&&Math.abs(n.getBoundingClientRect().bottom-45)<1;});
      assert.equal(await nav.evaluate(el=>el.offsetHeight),geometry.height,'收合不能改變文件流高度');
      await page.screenshot({path:'website-preview/mobile-nav-compact.png'});
      await page.evaluate(()=>window.scrollBy({top:-40,behavior:'instant'}));
      await page.waitForFunction(()=>{const n=document.querySelector('.global-nav');return !n.classList.contains('is-compact')&&Math.abs(n.getBoundingClientRect().top)<1;});
      // 單一共用線條在相鄰目錄間滑動，初次進入與非目錄區段維持淡入淡出。
      const indicator=nav.locator('.nav-indicator');
      assert.equal(await indicator.count(),1,'只能有一條共用底線');
      const expectChapter=async id=>{
        await page.locator('#'+id).evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}));
        await page.waitForFunction(id=>{const links=[...document.querySelectorAll('.global-nav .nav-links a[aria-current="location"]')];return links.length===1&&links[0].hash==='#'+id;},id);
        assert(await page.evaluate(id=>document.getElementById(id).getBoundingClientRect().top>=document.querySelector('.global-nav').getBoundingClientRect().bottom-1,id),'錨點章節被手機頂條遮住：'+id);
      };
      const expectLine=async id=>page.waitForFunction(id=>{
        const line=document.querySelector('.nav-indicator'),a=document.querySelector('.nav-links a[href="#'+id+'"]'),r=a.getBoundingClientRect(),l=line.getBoundingClientRect();
        return Math.abs(l.left-r.left-r.width*.14)<1&&Math.abs(l.width-r.width*.72)<1&&Number(getComputedStyle(line,'::after').opacity)>.99;
      },id);
      await expectChapter('playground');await expectLine('playground');
      assert(!(await indicator.evaluate(el=>el.classList.contains('is-sliding'))),'首次出現必須在目標項目原地展開');
      for(const id of ['download','features','state-gallery']){
        await expectChapter(id);
        assert(await indicator.evaluate(el=>el.classList.contains('is-sliding')),'已選取章節間必須滑動同一條底線');
        assert.equal(await indicator.evaluate(el=>getComputedStyle(el).transitionDuration.split(',')[0].trim()),'0.26s','底線沿用族譜工具 260ms 移動');
        await expectLine(id);
      }
      for(const id of ['spatial-stage','mcp']){
        await page.locator('#'+id).evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}));
        await page.waitForFunction(()=>!document.querySelector('.nav-links [aria-current="location"]')&&Number(getComputedStyle(document.querySelector('.nav-indicator'),'::after').opacity)===0);
      }
      await expectChapter('faq');await expectLine('faq');
      assert(!(await indicator.evaluate(el=>el.classList.contains('is-sliding'))),'重新進入目錄必須在目標原地出現');
      await page.evaluate(()=>{
        window.__navHistory=[];
        window.__navObserver=new MutationObserver(()=>{
          const h=document.querySelector('.nav-links [aria-current="location"]')?.hash??'';
          if(window.__navHistory.at(-1)!==h)window.__navHistory.push(h);
        });
        window.__navObserver.observe(document.querySelector('.nav-links'),{subtree:true,attributes:true,attributeFilter:['aria-current']});
      });
      await nav.locator('a[href="#download"]').click();
      await expectLine('download');
      await page.waitForFunction(()=>{const e=document.getElementById('download');return location.hash==='#download'&&Math.abs(e.getBoundingClientRect().top-parseFloat(getComputedStyle(e).scrollMarginTop))<4;});
      const visited=await page.evaluate(()=>{window.__navObserver.disconnect();return window.__navHistory;});
      assert.deepEqual(visited,['#download'],'點擊遠處目錄不得反覆經過其他指示位置');
      console.log('手機頂條：目錄順序、單一底線滑動、非目錄收回與章節直達通過');
    }else{
      assert.equal(await nav.locator('.nav-links a').count(),5);
      assert.equal(await nav.locator('[aria-current="location"]').count(),0);
      assert(!(await nav.locator('.nav-indicator').isVisible()),'電腦版維持原有頂條樣式');
      assert.equal(await nav.evaluate(el=>el.classList.contains('is-compact')),false,'電腦版不得收合品牌列');
    }
    // 所有可見文字、提示、品牌入口均不得出現外部原始碼平台；僅保留實際安裝檔下載連結。
    const presentation=await page.evaluate(()=>({
      text:document.body.textContent,
      attrs:[...document.querySelectorAll('[title],[aria-label],[alt],[data-tooltip]')].map(el=>['title','aria-label','alt','data-tooltip'].map(k=>el.getAttribute(k)||'').join(' ')).join(' '),
      external:[...document.querySelectorAll('a[href]')].filter(a=>/github(?:usercontent)?\.com/i.test(a.href)).map(a=>({href:a.href,download:a.getAttribute('download'),id:a.id})),
      licenses:[...document.querySelectorAll('.site-footer a')].map(a=>a.getAttribute('href'))
    }));
    assert(!/github/i.test(presentation.text+' '+presentation.attrs),'官網仍顯示原始碼平台文字或提示');
    assert(presentation.external.every(a=>a.download&&a.href.includes('/releases/download/')&&a.id.includes('-dev-')),'官網仍有非下載用途的外部儲存庫連結');
    assert.deepEqual(presentation.licenses,['/licenses.html#project-license','/licenses.html#third-party']);
    const legal=await browser.newPage({viewport:{width,height}});
    try{
      const response=await legal.goto('http://127.0.0.1:5173/licenses.html#third-party');
      assert(response?.ok(),'站內授權頁無法開啟');
      assert.equal(await legal.locator('#project-license pre').textContent(),readFileSync('LICENSE','utf8').trim(),'MIT 授權原文有變動');
      const third=await legal.locator('#third-party pre').textContent();
      for(const line of readFileSync('docs/THIRD_PARTY_NOTICES.md','utf8').split('\n').filter(s=>/^Copyright \(c\)/.test(s)))assert(third.includes(line),'缺少第三方著作權聲明：'+line);
      assert(!/github/i.test(await legal.locator('body').textContent()),'授權頁不得顯示外部平台文字');
      assert.equal(await legal.locator('a[href*="github"]').count(),0,'授權頁不應連往外部儲存庫');
      assert(await legal.locator('a[href="/"]').count()>0,'授權頁缺少返回首頁入口');
      assert(await legal.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'授權頁超出視窗寬度');
    }finally{await legal.close();}
    console.log(name+'：官網品牌入口及站內授權檢查通過');
    const openTrialTab=async(id)=>{const tab=page.locator('#trial-tab-'+id);if(await tab.getAttribute('aria-selected')!=='true')await tab.click();};
    const revealTrialControl=async(locator)=>{const tab=await locator.evaluate(e=>e.closest('.trial-panel')?.id.replace('trial-panel-','')??null);if(tab)await openTrialTab(tab);};
    await page.locator('#skin-pills .skin-btn').last().waitFor();
    assert.equal(await page.locator('#skin-pills .skin-btn').count(),8);
    await page.locator('#skin-pills').scrollIntoViewIfNeeded();
    await page.waitForFunction(()=>[...document.querySelectorAll('#skin-pills .cat-choice-avatar')].length===8&&[...document.querySelectorAll('#skin-pills .cat-choice-avatar')].every(i=>i.complete&&i.naturalWidth===192));
    const avatarSources=()=>page.locator('#skin-pills .cat-choice-avatar').evaluateAll(images=>images.map(img=>img.src));
    const waitAvatarMode=mode=>page.waitForFunction(mode=>[...document.querySelectorAll('#skin-pills .cat-choice-avatar')].length===8&&[...document.querySelectorAll('#skin-pills .cat-choice-avatar')].every(img=>img.dataset.avatarMode===mode&&img.dataset.avatarState==='ready'&&img.complete&&img.naturalWidth===192&&img.naturalHeight===192),mode,{timeout:60000});
    await waitAvatarMode('2d');const portraits2d=await avatarSources();
    const pet=page.locator('#tappet-canvas');
    await page.locator('#trial-controls').evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}));
    await page.waitForFunction(()=>document.getElementById('canvas-viewport').dataset.playback==='running');
    await page.evaluate(()=>{const c=document.getElementById('tappet-canvas');window.__appearanceTrace=[];window.__appearanceObserver=new MutationObserver(()=>{const d=c.dataset;window.__appearanceTrace.push({phase:d.appearancePhase,skin:d.appearanceSkin,incomingSkin:d.appearanceIncomingSkin,terminal:d.appearanceTerminalRendered==='true',promoted:d.appearancePromoted==='true',both:d.appearanceBoth==='true',actors:Number(d.appearanceActors),travel:Number(d.appearanceTravel),incomingTravel:Number(d.appearanceIncomingTravel),incomingShift:Number(d.appearanceIncomingShift),outgoingStand:Number(d.appearanceOutgoingStand),incomingStand:Number(d.appearanceIncomingStand),variant:d.appearanceVariant});});window.__appearanceObserver.observe(c,{attributes:true,attributeFilter:['data-appearance-phase','data-appearance-skin','data-appearance-travel','data-appearance-both','data-appearance-incoming-shift']});});
    const variants=[];
    for(let i=0;i<6;i++){
      const chosen=page.locator('#skin-pills .skin-btn').nth(i%2?0:1),target=await chosen.getAttribute('data-skin-id');
      await chosen.click();
      await page.waitForFunction(()=>document.getElementById('tappet-canvas').dataset.appearanceChanging==='true');
      await page.locator('#canvas-viewport').scrollIntoViewIfNeeded();
      await page.waitForFunction(id=>{const d=document.getElementById('tappet-canvas').dataset;if(d.appearanceError==='true')throw Error('交接引擎發生錯誤');return d.appearanceChanging==='false'&&d.appearanceSkin===id&&d.appearancePhase==='idle';},target,{timeout:60000});
      variants.push(await pet.getAttribute('data-appearance-variant'));
    }
    assert.equal(new Set(variants.slice(0,5)).size,5,'洗牌池不可在完整一輪前重複');assert.notEqual(variants[4],variants[5]);
    const trace=await page.evaluate(()=>{window.__appearanceObserver.disconnect();return window.__appearanceTrace;});
    assert(trace.some(x=>x.phase==='approach'&&x.incomingTravel<-.1&&x.travel===0&&x.outgoingStand===0));
    assert(trace.some(x=>x.phase==='contact'&&x.both&&x.actors===2&&x.skin!==x.incomingSkin&&x.outgoingStand===1&&x.incomingStand===1),'雙貓必須站立同框交接');
    assert.equal(new Set(trace.filter(x=>x.phase==='contact').map(x=>x.variant)).size,5,'五種交接必須真正進入互動階段');
    assert(trace.some(x=>x.phase==='depart'&&x.both&&x.travel>.1&&x.incomingShift>-.43),'舊貓仍在離場時新貓必須開始入座');
    assert(trace.some(x=>x.phase==='depart'&&x.promoted&&x.actors===1&&x.incomingStand>0),'站姿時接管 live renderer');
     assert(trace.some(x=>x.phase==='settle'&&x.actors===1&&x.promoted),'入座時已是正常引擎的接班角色');
     assert(trace.filter(x=>x.phase==='idle'&&x.promoted).every(x=>x.actors===1&&x.incomingStand===0),'接班完不可再有第二角色或站姿');
     assert(trace.some(x=>x.phase==='idle'&&x.terminal),'末幀必須已經實際繪製');
    assert.equal(await page.locator('#btn-auto-demo').getAttribute('aria-pressed'),'true','換貓不得關閉自動展示');
    const previewStatus=page.locator('#web-handover-status');
    await page.locator('#web-handover-play').click();
    await page.locator('#canvas-viewport').scrollIntoViewIfNeeded();
    await page.waitForFunction(()=>document.getElementById('web-handover-status').dataset.completed?.split(',').length===5,null,{timeout:150000});
    assert.equal(await previewStatus.getAttribute('data-completed'),'airplane,puff,glance,tail-flick,reluctant','指定試播必須完成五種真實交接');
    assert.equal(await page.locator('#web-handover-play').isEnabled(),true);
    await page.locator('#skin-pills .skin-btn').last().click();
    await page.locator('[data-web-render-mode="3d"]').click();await page.locator('#skin-pills').scrollIntoViewIfNeeded();await waitAvatarMode('3d');
    const portraits3d=await avatarSources();assert(portraits3d.every((src,i)=>src!==portraits2d[i]),'3D 頭像不得重用 2.5D 圖片');
    assert.equal(new Set(portraits3d).size,8,'各款 3D 頭像必須各自產生');
    assert.equal(await page.locator('#skin-pills .skin-btn').last().getAttribute('aria-pressed'),'true');
    await page.locator('[data-web-render-mode="2d"]').click();await page.locator('#skin-pills').scrollIntoViewIfNeeded();await waitAvatarMode('2d');
    assert.deepEqual(await avatarSources(),portraits2d,'切回 2.5D 須使用該模式快取');
    await page.locator('[data-web-render-mode="3d"]').click();
    await page.locator('[data-web-render-mode="2d"]').click();await page.locator('#skin-pills').scrollIntoViewIfNeeded();await waitAvatarMode('2d');
    assert.deepEqual(await avatarSources(),portraits2d,'快速切換不得被較舊 3D 請求覆蓋');
    await page.locator('#skin-pills .skin-btn').first().click();
    assert.equal(await page.locator('#web-keyboard-colors .keyboard-choice:visible').count(),8);
    assert.equal(await page.locator('#web-keyboard-colors .keyboard-choice').first().getAttribute('data-keyboard-preset'),'lavender');
    assert.equal(await page.locator('#web-keyboard-colors .keyboard-choice').nth(6).getAttribute('data-keyboard-preset'),'breathe');
    assert.equal(await page.locator('#web-keyboard-colors .keyboard-choice').last().getAttribute('data-keyboard-preset'),'custom');
    await page.locator('#web-keyboard-colors').scrollIntoViewIfNeeded();
    await page.waitForFunction(()=>[...document.querySelectorAll('#web-keyboard-colors .keyboard-choice-preview')].every(i=>i.complete&&i.naturalWidth===320));
    assert.equal(await page.locator('#web-keyboard-colors').getAttribute('data-rgb-preview'),'paused','未選取的 RGB 不應背景產生動畫');
    await page.locator('#web-keyboard-colors [data-keyboard-preset="mint"]').click();
    await page.locator('#web-keyboard-colors [data-keyboard-preset="custom"]').click();
    assert.equal(await page.locator('#web-keyboard-colors [data-keyboard-color="shell"]').inputValue(),'#293934');
    assert.equal(await page.locator('#web-keyboard-colors [data-keyboard-color]').count(),4);
    assert.equal(await page.locator('#web-keyboard-colors [data-keyboard-color="modifier"]').count(),0);
    assert.equal(await page.locator('#web-keyboard-colors [data-keyboard-color="pressed"]').inputValue(),'#e88b91');
    await page.locator('#web-keyboard-colors [data-keyboard-color="shell"]').fill('#123456');
    await page.locator('#web-keyboard-colors [data-keyboard-apply]').click();
    assert.equal(await page.locator('#web-keyboard-colors [data-keyboard-preset="custom"]').getAttribute('aria-pressed'),'true');
    await page.locator('#web-keyboard-colors [data-keyboard-preset="graphite"]').click();
    assert.equal(await page.locator('.state-skin-row').count(),8);
    const stateCount=(await page.locator('#gallery-state-filter option').count())-1;
    assert.equal(stateCount,162,'一般圖鑑不可包含25個獨立空間原型');
    assert.equal(await page.locator('#gallery-state-filter option[value="roam-walk"]').count(),0);
    assert.equal(await page.locator('#spatial-state option').count(),25,'研究情境仍保留在獨立實驗場');
    assert.equal(await page.locator('.state-shot').count(),8,'預設不建立未選取狀態');
    assert.equal(await page.locator('#gallery-state-filter').inputValue(),'idle');
    assert.equal(await page.locator('#gallery-skin-filter').inputValue(),'all');
    assert.equal(await page.locator('.state-shot:visible').count(),8);
    assert.equal(await page.locator('html').getAttribute('data-theme'),'light');
    assert.equal(await page.locator('meta[name="theme-color"]').getAttribute('content'),'#f5f4f8');
    assert(await page.locator('.brand-current img').evaluate(img=>img.complete&&img.naturalWidth>0&&img.src.endsWith('tappet-logo.svg')));
    const logoResponse=await page.request.get('http://127.0.0.1:5173/assets/tappet-logo.svg');
    assert(logoResponse.ok());
    await page.locator('#canvas-viewport').scrollIntoViewIfNeeded();
    await page.waitForFunction(()=>document.getElementById('canvas-viewport').dataset.playback==='running');
    await page.waitForFunction(()=>{
      const c=document.getElementById('tappet-canvas');
      if(!c||!c.width||!c.height)return false;
      const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
      for(let i=3;i<pixels.length;i+=4)if(pixels[i]>100)return true;
      return false;
    });
    const viewport=page.locator('#canvas-viewport');
    await page.locator('#trial-controls').evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}));
    await page.waitForFunction(()=>document.getElementById('canvas-viewport').dataset.playback==='running');
    await openTrialTab('appearance');
    const geometry=await page.evaluate(()=>{const a=document.querySelector('.trial-preview').getBoundingClientRect(),b=document.getElementById('trial-settings').getBoundingClientRect(),v=document.getElementById('canvas-viewport').getBoundingClientRect();return {a:{x:a.x,y:a.y,right:a.right,bottom:a.bottom,height:a.height},b:{x:b.x,y:b.y,bottom:b.bottom,height:b.height},v:{x:v.x,y:v.y,bottom:v.bottom,height:v.height},scrollY:window.scrollY};});
    if(width>=900){assert(geometry.a.right<geometry.b.x&&Math.abs(geometry.a.y-geometry.b.y)<2&&Math.abs(geometry.a.height-geometry.b.height)<2,'桌面必須左預覽右設定、等高');}
    else assert(geometry.a.bottom<=geometry.b.y+1,'手機應上下排列');
    assert(geometry.v.y>=0&&geometry.v.bottom<=height+1,'試玩畫布必須可見');
    await page.locator('#trial-settings-body').evaluate(e=>e.scrollTop=e.scrollHeight);
    await page.waitForTimeout(220);
    const after=await viewport.boundingBox();assert(after&&Math.abs(after.y-geometry.v.y)<2,'右欄捲動不能移動試玩舞台');
    assert.equal(await page.evaluate(()=>window.scrollY),geometry.scrollY,'右欄捲動不得捲動頁面');
    assert.equal(await viewport.getAttribute('data-playback'),'running','右欄捲動不得暫停試玩');
    await openTrialTab('companion');assert(await page.locator('#trial-panel-companion').isVisible());assert(!(await page.locator('#trial-panel-appearance').isVisible()));
    await openTrialTab('input');await page.locator('#trial-tab-input').press('ArrowRight');assert.equal(await page.locator('#trial-tab-companion').getAttribute('aria-selected'),'true');
    await openTrialTab('appearance');await page.locator('#trial-settings-body').evaluate(e=>e.scrollTop=0);
    assert.equal(await page.evaluate(()=>window.scrollY),geometry.scrollY,'切換設定分頁不得捲動頁面');
    assert.equal(await page.locator('#demo-progress').getAttribute('type'),'range');
    assert(Number(await page.locator('#demo-progress').getAttribute('max'))>178000,'時間軸必須是實際播放毫秒而非圖鑑索引');
    assert.equal(await page.locator('#web-demo-chapter option').count(),12,'11個一般章節及全部一般狀態');
    assert.equal(await page.locator('#web-demo-chapter option[value="空間漫遊原型"]').count(),0);
    for(const id of ['demo-prev','demo-next','demo-show-cursor','demo-show-caption'])assert.equal(await page.locator('#'+id).count(),1);
    assert.equal(await viewport.getAttribute('data-frame-rate-limit'),'30','自動展示最多 30 FPS');
    await page.locator('#web-demo-chapter').evaluate(el=>{el.selectedIndex=0;el.dispatchEvent(new Event('change',{bubbles:true}));});
    await page.waitForFunction(()=>document.getElementById('tappet-canvas').dataset.appearanceChanging==='false',null,{timeout:60000});
    assert.equal(await page.locator('#btn-auto-demo').getAttribute('aria-pressed'),'true','換班後不得停止自動展示');
    await page.waitForFunction(()=>!document.getElementById('demo-cursor').hidden,null,{timeout:12000}).catch(async error=>{const info=await page.evaluate(()=>({playback:document.getElementById('canvas-viewport').dataset.playback,state:document.getElementById('canvas-viewport').dataset.demoState,progress:document.getElementById('demo-progress').value,auto:document.getElementById('btn-auto-demo').getAttribute('aria-pressed'),cursor:document.getElementById('demo-show-cursor').checked,chapter:document.getElementById('web-demo-chapter').value,hidden:document.hidden,appearanceChanging:document.getElementById('tappet-canvas').dataset.appearanceChanging,appearancePhase:document.getElementById('tappet-canvas').dataset.appearancePhase}));throw Error('模擬鼠標未出現：'+JSON.stringify({info,errors}),{cause:error});});
    const cursorBefore=await page.locator('#demo-cursor').getAttribute('style');
    await page.waitForFunction(before=>document.getElementById('demo-cursor').getAttribute('style')!==before,cursorBefore,{timeout:8000});
    await page.waitForFunction(()=>document.getElementById('canvas-viewport').dataset.demoState==='捕獵',null,{timeout:18000});
    // 持續觀察跨情境邊界，任何隱藏標籤都算回歸。
    await page.evaluate(()=>{const c=document.getElementById('demo-caption');window.__captionHidden=false;window.__captionObserver=new MutationObserver(()=>{if(c.hidden)window.__captionHidden=true;});window.__captionObserver.observe(c,{attributes:true,attributeFilter:['hidden']});});
    const beforeHover=Number(await page.locator('#demo-progress').inputValue());
    const stage=await viewport.boundingBox();assert(stage);
    await page.mouse.move(stage.x+stage.width*.25,stage.y+stage.height*.3);
    await page.mouse.move(stage.x+stage.width*.75,stage.y+stage.height*.6,{steps:8});
    await page.waitForTimeout(2700);
    assert.equal(await page.locator('#btn-auto-demo').getAttribute('aria-pressed'),'true','滑鼠經過不能停止自動展示');
    assert(Number(await page.locator('#demo-progress').inputValue())>beforeHover,'滑鼠經過後展示必須繼續');
    assert(await page.locator('#demo-caption').isVisible());
    assert.equal(await page.evaluate(()=>{window.__captionObserver.disconnect();return window.__captionHidden;}),false,'跨情境標籤不得閃爍');
    // 直接拖曳到後段，再回到前段；狀態、時間軸與實際渲染器仍需繼續。
    const seek=page.locator('#demo-progress');
    await seek.scrollIntoViewIfNeeded();
    const range=await seek.boundingBox();assert(range);
    await page.mouse.move(range.x+range.width*.25,range.y+range.height/2);
    await page.mouse.down();await page.mouse.move(range.x+range.width*.72,range.y+range.height/2,{steps:8});await page.mouse.up();
    await page.waitForFunction(()=>{const p=document.getElementById('demo-progress'),v=document.getElementById('canvas-viewport');return Number(p.value)>Number(p.max)*.60&&v.dataset.demoStateId&&document.getElementById('btn-auto-demo').getAttribute('aria-pressed')==='true';},null,{timeout:15000}).catch(async error=>{
      const detail=await page.evaluate(()=>{const p=document.getElementById('demo-progress'),v=document.getElementById('canvas-viewport');return {progress:p.value,max:p.max,playback:v.dataset.playback,state:v.dataset.demoStateId,auto:document.getElementById('btn-auto-demo').getAttribute('aria-pressed'),range:p.getBoundingClientRect().toJSON(),scrollY};});
      throw Error(name+' 時間軸拖曳未成功：'+JSON.stringify(detail),{cause:error});
    });
    await page.locator('#web-demo-chapter').evaluate(el=>{el.selectedIndex=0;el.dispatchEvent(new Event('change',{bubbles:true}));});
    await page.waitForFunction(()=>document.getElementById('canvas-viewport').dataset.demoStateId==='typing');
    assert(Number(await viewport.getAttribute('data-pixel-ratio-limit'))<=2);
    assert(await page.locator('#tappet-canvas').evaluate(c=>c.width<=Math.ceil(c.clientWidth*2)),'官網不得使用無上限的 DPR');
    await page.locator('#faq').scrollIntoViewIfNeeded();
    await page.waitForFunction(()=>document.getElementById('canvas-viewport').dataset.playback==='paused');
    assert.equal(await page.locator('#web-keyboard-colors').getAttribute('data-rgb-preview'),'paused');
    assert(!(await page.locator('#demo-cursor').isVisible()),'離屏必須隱藏模擬游標');
    const still=await page.locator('#tappet-canvas').evaluate(c=>c.toDataURL());
    await page.waitForTimeout(350);assert.equal(await page.locator('#tappet-canvas').evaluate(c=>c.toDataURL()),still,'離屏畫布不得持續重繪');
    await viewport.scrollIntoViewIfNeeded();await page.waitForFunction(()=>document.getElementById('canvas-viewport').dataset.playback==='running');
    // 模擬瀏覽器 visibilitychange，另保留前面的實際捲動驗證。
    await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'));});
    await page.waitForFunction(()=>document.getElementById('canvas-viewport').dataset.playback==='paused');
    const backgroundFrame=await page.locator('#tappet-canvas').evaluate(c=>c.toDataURL());
    await page.waitForTimeout(350);assert.equal(await page.locator('#tappet-canvas').evaluate(c=>c.toDataURL()),backgroundFrame,'背景分頁不得持續重繪');
    await page.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'));});
    await page.waitForFunction(()=>document.getElementById('canvas-viewport').dataset.playback==='running');
    assert.equal(await page.locator('#btn-mouse-demo').count(),1);assert.equal(await page.locator('#btn-click-demo').count(),1);
    const checkThumb=async selector=>{
      await revealTrialControl(page.locator(selector));
      await page.waitForFunction(selector=>{
        const group=document.querySelector(selector);
        const active=group?.querySelector('button.active');
        const thumb=group?.querySelector('.selection-thumb');
        if(!group||!active||!thumb||group.dataset.selectionReady!=='true')return false;
        const a=active.getBoundingClientRect(),b=thumb.getBoundingClientRect();
        return Math.abs(a.left-b.left)<1.5&&Math.abs(a.top-b.top)<1.5&&
          Math.abs(a.width-b.width)<1.5&&Math.abs(a.height-b.height)<1.5;
      },selector);
    };
    assert.equal(await page.locator('.selection-thumb').count(),6);
    await page.waitForFunction(()=>Array.from(document.querySelectorAll('.selection-thumb')).every(t=>t.parentElement.dataset.selectionMotion==='true'));
    for(const selector of ['.backdrop-pills','.seg-control:has([data-layout])','.seg-control:has([data-orient])','.seg-control:has([data-web-render-mode])','.seg-control:has([data-web-bubble-mode])','.platform-tabs'])await checkThumb(selector);
    const colors=()=>page.locator('.seg-control:has([data-layout])').evaluate(group=>{
      const thumb=group.querySelector('.selection-thumb');
      return {track:getComputedStyle(group).backgroundColor,thumb:getComputedStyle(thumb).backgroundColor,
        active:getComputedStyle(group.querySelector('button.active')).color,idle:getComputedStyle(group.querySelector('button:not(.active)')).color,
        duration:parseFloat(getComputedStyle(thumb).transitionDuration)};
    });
    // 新增表單控制項必須沿用圖鑑既有的共同樣式，不落回瀏覽器預設。
    const dropdown=id=>page.locator('[data-select-for="'+id+'"]');
    const pick=async(id,value)=>{const trigger=dropdown(id);await revealTrialControl(trigger);await trigger.scrollIntoViewIfNeeded();await trigger.click();const list=page.locator('#'+id+'-listbox');await list.waitFor({state:'visible'});await list.locator('[data-option-value="'+value+'"]').click();assert.equal(await page.locator('#'+id).inputValue(),value);assert.equal(await trigger.getAttribute('aria-expanded'),'false');};
    const controlStyles=()=>page.evaluate(()=>{
      const ids=['web-collar-color','web-music-mode','gallery-mode-filter','gallery-skin-filter','gallery-state-filter'];
      const items=ids.map(id=>{const el=document.querySelector('[data-select-for="'+id+'"]'),cs=getComputedStyle(el);return {id,shared:el.classList.contains('control-select'),bg:cs.backgroundColor,ink:cs.color,border:cs.borderTopColor,radius:cs.borderTopLeftRadius,font:cs.fontSize,height:cs.minHeight,appearance:cs.appearance};});
      const hint=document.querySelector('#trial-controls .control-note:not(.control-status)');
      const status=document.getElementById('web-render-status');
      const reset=document.getElementById('web-reset-orbit');
      const palette=document.querySelector('#web-keyboard-colors .keyboard-choice.active');
      const probe=document.createElement('span');probe.style.cssText='position:absolute;visibility:hidden;background:var(--control-skin);color:var(--control-skin-ink)';document.body.append(probe);
      const expected={background:getComputedStyle(probe).backgroundColor,color:getComputedStyle(probe).color};probe.remove();
      return {items,hintFont:getComputedStyle(hint).fontSize,statusDisplay:getComputedStyle(status).display,resetBorder:getComputedStyle(reset).borderTopColor,palette:palette?{background:getComputedStyle(palette).backgroundColor,color:getComputedStyle(palette).color}:null,expected};
    });
    const verifyControls=async()=>{
      const s=await controlStyles();assert(s.items.every(i=>i.shared&&i.radius==='9px'&&i.font==='13px'&&i.height==='36px'&&i.appearance==='none'),'選單未套用共用 CSS');
      assert(s.items.every(i=>i.bg===s.items[0].bg&&i.ink===s.items[0].ink&&i.border===s.items[0].border),'選單色票不一致');
      assert.equal(s.hintFont,'12px');assert.equal(s.statusDisplay,'none','空白提示不得佔位');
      assert.notEqual(s.resetBorder,'rgba(0, 0, 0, 0)','重設視角為獨立按鈕，必須有邊框');
      assert.deepEqual(s.palette,s.expected,'鍵鼠選取背景或文字色引用錯誤');
      return s;
    };
    const lightControls=await verifyControls();
    const verifyGrid=async()=>{
      await openTrialTab('input');
      const layout=await page.locator('#trial-panel-input .interaction-field-grid').evaluate(el=>[...el.children].map(field=>({w:field.getBoundingClientRect().width,inside:field.scrollWidth<=field.clientWidth+1})));
      assert.equal(layout.length,3);assert(layout.every(x=>Math.abs(x.w-layout[0].w)<2&&x.inside),'鍵鼠設定必須等寬且不溢出');
      assert.equal(await page.locator('.interaction-toggle-grid button').count(),2);
      assert.equal(await page.locator('.interaction-action-grid button').count(),12);
      assert.equal(await page.locator('.companion-session-buttons button').count(),3);
      assert.equal(await page.locator('#web-companion-minutes').inputValue(),'25');
      for(const id of ['btn-gift-demo','btn-note-demo','btn-water-demo','btn-coffee-demo'])assert.equal(await page.locator('#'+id).count(),1);
    };
    await verifyGrid();
    const popupStyle=async(id)=>{
      await revealTrialControl(dropdown(id));await dropdown(id).scrollIntoViewIfNeeded();await dropdown(id).click();
      const popup=page.locator('#'+id+'-listbox');await popup.waitFor({state:'visible'});
      const style=await popup.evaluate(el=>{const cs=getComputedStyle(el),rect=el.getBoundingClientRect(),selected=el.querySelector('[aria-selected="true"]');return {bg:cs.backgroundColor,radius:cs.borderTopLeftRadius,position:cs.position,height:rect.height,inBounds:rect.left>=0&&rect.right<=innerWidth+1&&rect.top>=0&&rect.bottom<=innerHeight+1,selected:!!selected,selectedBg:selected?getComputedStyle(selected).backgroundColor:null};});
      assert.equal(style.position,'fixed');assert.equal(style.radius,'9px');assert(style.inBounds&&style.height<=321&&style.selected&&style.selectedBg!==style.bg,'展開選單樣式或位置錯誤');
      await page.evaluate(()=>new Promise(resolve=>{window.dispatchEvent(new Event('scroll'));requestAnimationFrame(()=>requestAnimationFrame(resolve));}));
      assert(await popup.isVisible(),'錨點可見時捲動事件不得立即關閉選單');
      await dropdown(id).press('Escape');assert.equal(await dropdown(id).getAttribute('aria-expanded'),'false');
      return style;
    };
    const lightPopup=await popupStyle('web-music-mode');
    // 全部狀態仍使用有界、可捲動的清單；鍵盤選取與 Escape 不傳入試玩鍵鼠。
    await dropdown('gallery-state-filter').scrollIntoViewIfNeeded();
    await dropdown('gallery-state-filter').press('ArrowDown');await page.locator('#gallery-state-filter-listbox').waitFor({state:'visible'});
    assert(await page.locator('#gallery-state-filter-listbox').evaluate(e=>e.scrollHeight>e.clientHeight));
    await dropdown('gallery-state-filter').press('End');await dropdown('gallery-state-filter').press('Escape');
    assert.equal(await page.locator('#gallery-state-filter').inputValue(),'idle');
    await revealTrialControl(dropdown('web-music-mode'));await dropdown('web-music-mode').scrollIntoViewIfNeeded();
    await dropdown('web-music-mode').press('Enter');await dropdown('web-music-mode').press('ArrowDown');await dropdown('web-music-mode').press('Enter');
    assert.equal(await page.locator('#web-music-mode').inputValue(),'nod');
    await pick('web-music-mode','off');

    await pick('web-collar-color','custom');
    assert(await page.locator('#web-collar-custom-color').isVisible());
    assert.equal(await page.locator('#web-collar-custom-color').evaluate(e=>getComputedStyle(e).borderTopLeftRadius),'9px');
    await pick('web-collar-color','none');
    assert(!(await page.locator('#web-collar-custom-color').isVisible()));
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'新增控制項不可造成水平溢出');
    const light=await colors();
    assert.notEqual(light.track,light.thumb);
    assert.notEqual(light.active,light.idle);
    assert(light.duration>0,'一般模式需有滑動過渡');
    // 配色與控制測試會自動捲動頁面；首屏驗收必須從頁首測量。
    await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
    await page.waitForFunction(()=>window.scrollY===0&&!document.querySelector('.global-nav').classList.contains('is-compact')&&Math.abs(document.querySelector('.global-nav').getBoundingClientRect().top)<1);
    await page.screenshot({path:'website-preview/'+name+'-light.png'});
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' 橫向溢出');
    if(name==='desktop'){
      const box=await page.locator('#hero-cat-preview').boundingBox();
      assert(box&&box.y>=0&&box.y+box.height<=height,'首屏應有獨立主視覺');
      assert.equal(await page.locator('#hero #trial-controls').count(),0,'禁止把試玩工作區塞入主視覺');
      await page.waitForFunction(()=>document.getElementById('hero-cat-preview').dataset.heroReady==='true');
    }
    const toggle=page.locator('#theme-toggle');
    await toggle.click();
    assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
    await page.waitForFunction(()=>getComputedStyle(document.querySelector('.seg-control .selection-thumb')).backgroundColor==='rgb(201, 187, 239)');
    const darkControls=await verifyControls();assert.notEqual(lightControls.items[0].bg,darkControls.items[0].bg,'新選單必須跟隨深淺主題');
    const darkPopup=await popupStyle('web-music-mode');assert.notEqual(lightPopup.bg,darkPopup.bg,'展開選單也必須跟隨深淺主題');await verifyGrid();
    const dark=await colors();
    assert.notEqual(dark.track,dark.thumb);
    assert.notEqual(dark.active,dark.idle);
    assert.notEqual(light.thumb,dark.thumb);
    await page.screenshot({path:'website-preview/'+name+'-dark.png'});
    await page.reload({waitUntil:'domcontentloaded'});
    assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
    if(name==='mobile'){
      await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
      await page.waitForFunction(()=>window.scrollY===0&&!document.querySelector('.global-nav').classList.contains('is-compact')&&Math.abs(document.querySelector('.global-nav').getBoundingClientRect().top)<1);
    }
    await page.locator('#theme-toggle').click();
    assert.equal(await page.locator('html').getAttribute('data-theme'),'light');
    const devDownload=page.locator('#windows-dev-app');
    const versionLabel=page.locator('#windows-published-version');
    const releaseStatus=await versionLabel.getAttribute('data-status');
    assert.equal(releaseStatus,'published','已有成功發布的版本，不能顯示尚未建置');
    assert.match(await versionLabel.innerText(),/^(?:舊版開發建置|v\d+\.\d+\.\d+) · \d{4}/);
    assert.match(await versionLabel.getAttribute('data-tooltip'),/建置 [a-f0-9]{7}/,'共用 Tooltip 啟動後已把 title 正規化為 data-tooltip');
    if(published.binaryName==='KuroCat-TW.exe')assert.match(await versionLabel.innerText(),/改名前建置/);
    assert.equal(releaseRequests,0,'下載資訊不可依賴 GitHub API');
    const source=await (await page.request.get('http://127.0.0.1:5173/')).text();
    assert(source.includes('data-status="published"'),'靜態 HTML 缺少已發布版本資訊');
    for(const kind of ['app','installer']){
      const link=page.locator('#windows-dev-'+kind),asset=published[kind];
      const url='https://github.com/ling051014/TapPet/releases/download/windows-dev/'+asset;
      assert.equal(await link.getAttribute('href'),url);
      assert.equal(await link.getAttribute('download'),asset);
      assert.equal(await link.getAttribute('aria-disabled'),null);
      assert.equal(await link.getAttribute('target'),null);
      assert(source.includes(url),'下載連結未寫入靜態 HTML');
    }
    assert(await devDownload.isVisible());
    assert.equal(await page.locator('#panel-windows .dev-package').count(),2);
    // Desktop and mobile: three platform tabs must stay on one equal-width row, each with an icon.
    const platformLayout=await page.locator('.platform-tabs').evaluate(group=>{
      const tabs=[...group.querySelectorAll('button.platform-tab')];
      return tabs.map(tab=>{const b=tab.getBoundingClientRect(),icon=tab.querySelector('svg.icon');
        return {top:b.top,left:b.left,width:b.width,hasIcon:Boolean(icon&&icon.getBoundingClientRect().width>0),fits:tab.scrollWidth<=tab.clientWidth+1};});
    });
    assert.equal(platformLayout.length,3);
    assert(platformLayout.every(t=>Math.abs(t.top-platformLayout[0].top)<1&&Math.abs(t.width-platformLayout[0].width)<1.1&&t.hasIcon&&t.fits),name+' 三個作業系統需同列等寬、圖示完整且不溢出');
    assert(platformLayout[0].left<platformLayout[1].left&&platformLayout[1].left<platformLayout[2].left);
    for(const [os,kinds] of [['macos',['dmg','app']],['linux',['appimage','deb']]]){
      const meta=JSON.parse(readFileSync('website/src/'+os+'Release.json','utf8'));
      assert.equal(await page.locator('#'+os+'-published-version').getAttribute('data-status'),meta?'published':'pending');
      for(const kind of kinds){const link=page.locator('#'+os+'-dev-'+kind);assert.equal(await link.getAttribute('href'),meta?'https://github.com/ling051014/TapPet/releases/download/'+os+'-dev/'+meta.files[kind]:null);assert.equal(await link.getAttribute('aria-disabled'),meta?null:'true');}
    }
    await page.locator('#tab-linux').click();
    assert(await page.locator('#panel-linux .platform-icon svg').isVisible());
    assert(!(await devDownload.isVisible()));
    await checkThumb('.platform-tabs');
    await page.locator('#tab-linux').press('ArrowLeft');
    assert(await page.locator('#panel-macos').isVisible());
    await page.locator('#tab-macos').click();
    assert(!(await devDownload.isVisible()));
    await checkThumb('.platform-tabs');
    assert.equal(await page.locator('#tab-macos').getAttribute('aria-selected'),'true');
    assert(await page.locator('#panel-macos').isVisible());
    assert(!(await page.locator('#panel-windows').isVisible()));
    await page.locator('#tab-macos').press('ArrowLeft');
    assert(await page.locator('#panel-windows').isVisible());
    await checkThumb('.platform-tabs');
    await openTrialTab('input');
    const layoutGroup=page.locator('.seg-control:has([data-layout])');
    await checkThumb('.seg-control:has([data-layout])');
    // 記錄真實 CSS transitionrun，而不是僅檢查樣式字串。
    await layoutGroup.locator('.selection-thumb').evaluate(thumb=>{
      thumb.addEventListener('transitionrun',event=>{
        if(event.propertyName==='transform')thumb.dataset.slid='true';
      });
    });
    await page.locator('[data-layout="108"]').click();
    await page.waitForFunction(()=>document.querySelector('.seg-control:has([data-layout]) .selection-thumb').dataset.slid==='true');
    await checkThumb('.seg-control:has([data-layout])');
    assert.match(await page.locator('#stage-status-pill').innerText(),/108/);
    await page.locator('[data-web-bubble-mode="zhuyin"]').click();
    await checkThumb('.seg-control:has([data-web-bubble-mode])');
    assert.equal(await page.locator('[data-web-bubble-mode="zhuyin"]').getAttribute('aria-pressed'),'true');
    await openTrialTab('appearance');await page.locator('#skin-pills .skin-btn').last().click();
    assert.equal(await page.locator('#skin-pills .skin-btn').last().getAttribute('aria-pressed'),'true');
    await page.locator('[data-backdrop="dark"]').click();
    assert.match(await page.locator('#canvas-viewport').getAttribute('class'),/backdrop-dark/);
    await checkThumb('.backdrop-pills');
    await openTrialTab('input');const bubbles=page.locator('#btn-bubbles');
    await bubbles.click();
    assert.equal(await bubbles.getAttribute('aria-pressed'),'false');
    // 點擊後游標還在按鈕上時使用 hover 色，移開後才應回到關閉底色。
    await page.mouse.move(1,1);
    await page.waitForFunction(()=>getComputedStyle(document.querySelector('#btn-bubbles')).backgroundColor==='rgb(255, 255, 255)');
    await bubbles.click();
    assert.equal(await bubbles.getAttribute('aria-pressed'),'true');
    await page.waitForFunction(()=>getComputedStyle(document.querySelector('#btn-bubbles')).backgroundColor==='rgb(228, 243, 235)');
    await page.locator('#trial-controls').screenshot({path:'website-preview/'+name+'-controls.png'});
    await page.emulateMedia({reducedMotion:'reduce'});
    assert.equal((await colors()).duration,0);
    await page.locator('[data-layout="laptop"]').click();
    assert.equal(await page.locator('[data-layout="laptop"]').innerText(),'筆電鍵盤');
    assert.equal(await page.locator('[data-layout="108"]').innerText(),'全108鍵');
    assert.match(await page.locator('#stage-status-pill').innerText(),/筆電鍵盤/);
    await checkThumb('.seg-control:has([data-layout])');
    await page.emulateMedia({reducedMotion:'no-preference'});
    await dropdown('gallery-state-filter').scrollIntoViewIfNeeded();
    await page.locator('.state-shot:visible .state-shot-trigger:not([disabled])').first().waitFor();
    assert.equal(await page.locator('.state-shot.ready[hidden]').count(),0,'未選取的狀態不應先產生');
    await page.screenshot({path:'website-preview/'+name+'-gallery.png'});
    await pick('gallery-state-filter','sleep');
    assert.equal(await page.locator('.state-shot:visible').count(),8);
    assert.equal(await page.locator('.state-shot:visible[data-state-id="sleep"]').count(),8);
    await page.locator('.state-shot:visible .state-shot-trigger:not([disabled])').first().click();
    assert(await page.locator('.state-preview-dialog').isVisible());
    await page.keyboard.press('Escape');
    assert(!(await page.locator('.state-preview-dialog').isVisible()));
    await pick('gallery-skin-filter','black');
    assert.equal(await page.locator('.state-shot:visible').count(),1);
    await pick('gallery-state-filter','all');
    assert.equal(await page.locator('.state-shot:visible').count(),stateCount);
    await pick('gallery-state-filter','idle');
    await pick('gallery-skin-filter','all');
    assert.equal(await page.locator('.state-shot:visible').count(),8);
    await pick('gallery-skin-filter','black');
    await pick('gallery-mode-filter','3d');
    assert.equal(await page.locator('#state-gallery-grid').getAttribute('data-mode'),'3d');
    assert(await dropdown('gallery-state-filter').isVisible());
    assert.equal((await page.locator('#gallery-state-filter option').count())-1,stateCount);
    assert.equal(await page.locator('.state-shot').count(),1,'單一外觀與狀態只建立一張卡片');
    await pick('gallery-state-filter','yawn');
    const yawn=page.locator('.state-shot:visible[data-state-id="yawn"]');
    assert.equal(await yawn.count(),1);
    await yawn.scrollIntoViewIfNeeded();
    await yawn.locator('.state-shot-trigger:not([disabled])').waitFor({timeout:60000});
    await yawn.locator('button').click();assert(await page.locator('.state-preview-dialog').isVisible());
    assert.match(await page.locator('.state-dialog-title').innerText(),/打哈欠.*3D/);
    await page.keyboard.press('Escape');
    const original3d=await yawn.locator('img').getAttribute('src');
    const validPreview=src=>Boolean(src&&(src.startsWith('data:image/')||src.includes('/preview-assets/')));
    assert(validPreview(original3d));
    await pick('gallery-mode-filter','2d');
    assert.equal(await page.locator('#gallery-state-filter').inputValue(),'yawn');
    assert.equal(await page.locator('.state-shot').count(),1,'單一外觀與狀態只建立一張卡片');
    const yawn2d=page.locator('.state-shot:visible[data-state-id="yawn"]');
    await yawn2d.scrollIntoViewIfNeeded();
    await yawn2d.locator('.state-shot-trigger:not([disabled])').waitFor({timeout:60000});
    assert(validPreview(await yawn2d.locator('img').getAttribute('src')));
    await pick('gallery-mode-filter','3d');
    await pick('gallery-state-filter','yawn');
    assert.equal(await yawn.locator('img').getAttribute('src'),original3d);
    await pick('gallery-mode-filter','2d');
    await pick('gallery-skin-filter','all');
    // FAQ 沿用 RealDate：實際高度、淡入淡出、箭頭、反向切換及原生鍵盤操作。
    const faq=page.locator('#faq .faq-list > details').first();
    const faqSummary=faq.locator('summary');
    await faqSummary.scrollIntoViewIfNeeded();
    const opening=await faq.evaluate(d=>{
      const s=d.querySelector('summary'),a=d.querySelector('.faq-answer');
      const initial=d.getBoundingClientRect().height;
      s.click();
      const h=d.getAnimations().find(x=>x.effect.getTiming().duration===260);
      const f=a.getAnimations().find(x=>x.effect.getTiming().duration===210);
      h.pause();f.pause();h.currentTime=130;f.currentTime=130;
      const mid=d.getBoundingClientRect().height,opacity=Number(getComputedStyle(a).opacity);
      const end=parseFloat(h.effect.getKeyframes()[1].height);
      const arrowDuration=getComputedStyle(s.querySelector('.faq-chevron')).transitionDuration;
      h.finish();f.finish();
      return {initial,mid,end,opacity,arrowDuration};
    });
    assert(opening.initial<opening.mid&&opening.mid<opening.end&&opening.opacity>0&&opening.opacity<1,'FAQ 展開時必須真實伸展並淡入');
    assert.equal(opening.arrowDuration.split(',')[0].trim(),'0.2s');
    const faqSettled=open=>page.waitForFunction(open=>{const d=document.querySelector('#faq .faq-list > details');return d.open===open&&d.getAnimations().length===0&&!d.classList.contains('is-closing')&&d.style.overflow==='';},open);
    await faqSettled(true);
    const reversing=await faq.evaluate(d=>{
      const s=d.querySelector('summary'),a=d.querySelector('.faq-answer');
      const initial=d.getBoundingClientRect().height;
      s.click();
      let h=d.getAnimations().find(x=>x.effect.getTiming().duration===260);
      let f=a.getAnimations().find(x=>x.effect.getTiming().duration===210);
      h.pause();f.pause();h.currentTime=130;f.currentTime=130;
      const mid=d.getBoundingClientRect().height,opacity=Number(getComputedStyle(a).opacity);
      const end=parseFloat(h.effect.getKeyframes()[1].height);
      const closing=d.open&&d.classList.contains('is-closing');
      s.click();
      h=d.getAnimations().find(x=>x.effect.getTiming().duration===260);
      f=a.getAnimations().find(x=>x.effect.getTiming().duration===210);
      const reverseHeight=parseFloat(h.effect.getKeyframes()[0].height);
      const reverseOpacity=Number(f.effect.getKeyframes()[0].opacity);
      h.finish();f.finish();
      return {initial,mid,end,opacity,closing,reverseHeight,reverseOpacity};
    });
    assert(reversing.end<reversing.mid&&reversing.mid<reversing.initial&&reversing.opacity>0&&reversing.opacity<1&&reversing.closing,'FAQ 收合時答案不可瞬間消失');
    assert(Math.abs(reversing.mid-reversing.reverseHeight)<1&&Math.abs(reversing.opacity-reversing.reverseOpacity)<.01,'快速連點應從當前高度及透明度反向播放');
    await faqSettled(true);
    await faqSummary.press('Enter');await faqSettled(false);
    await faqSummary.press('Space');await faqSettled(true);
    await page.emulateMedia({reducedMotion:'reduce'});
    await faqSummary.click();await faqSettled(false);
    assert.equal(await faq.evaluate(d=>d.getAnimations({subtree:true}).length),0,'減少動態效果應使用原生無動畫收合');
    await page.emulateMedia({reducedMotion:'no-preference'});
    assert.equal(await page.locator('a[href*="workbuddy.host"],a[href*="qianyiai"],a[href*="chanke17"]').count(),0);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' 互動後橫向溢出');
    assert.deepEqual(errors,[]);
    // 新文件應從 Cache Storage 或靜態素材復用圖片，而非再跑真實引擎。
    const hasCache=await page.evaluate(async()=>{try{return (await caches.keys()).some(k=>k.startsWith('tappet-web-preview-v1-'));}catch{return false;}});
    if(hasCache){
      await page.waitForFunction(async()=>{const names=(await caches.keys()).filter(k=>k.startsWith('tappet-web-preview-v1-'));for(const name of names){if((await (await caches.open(name)).keys()).some(r=>r.url.includes('/avatar/2d/')))return true;}return false;},null,{timeout:10000});
      await page.evaluate(()=>{const k='tappet-playground-settings-v1',p=JSON.parse(localStorage.getItem(k)||'{}');localStorage.setItem(k,JSON.stringify({...p,mode:'2d',tab:'appearance'}));});await page.reload({waitUntil:'domcontentloaded'});await page.locator('#skin-pills').scrollIntoViewIfNeeded();await waitAvatarMode('2d');
      assert(await page.locator('#skin-pills .cat-choice-avatar').evaluateAll(images=>images.every(img=>['cache','static'].includes(img.dataset.previewSource))),'重整應復用同版本頭像');
    }
    // Release the first page's multiple WebGL preview contexts before testing a fresh 3D session.
    // Headless SwiftShader has a strict context budget; leaving the gallery alive may force a false fallback.
    await page.close();
    // Dedicated fresh page: persistent settings, playback and camera gestures.
    const persisted=await browser.newPage({viewport:{width:1440,height:960},reducedMotion:'no-preference'});
    await persisted.goto('http://127.0.0.1:5173/#playground');
    await persisted.locator('#skin-pills .skin-btn').last().waitFor();
    const selected=await persisted.locator('#skin-pills .skin-btn').last().getAttribute('data-skin-id');
    // 測試資料在新文件的應用程式初始化前寫入一次，避免舊頁面 pagehide 的正常保存覆蓋測試資料。
    // 後續重新整理不得重新灌入測試資料，必須驗證真正的保存結果。
    await persisted.addInitScript(({selected})=>{
      if(location.origin!=='http://127.0.0.1:5173'||sessionStorage.getItem('tappet-persistence-fixture'))return;
      sessionStorage.setItem('tappet-persistence-fixture','1');
      localStorage.setItem('tappet-playground-settings-v1',JSON.stringify({mode:'3d',layout:'108',orient:'viewer',skin:selected,scale:83,collar:'custom',collarCustom:'#123456',kinkTail:true,backdrop:'dark',bubbleMode:'zhuyin',bubbles:false,purr:false,cursor:false,caption:true,tab:'input',chapter:'睡眠與喚醒',scene:'sleep-loaf',offset:4000,auto:true,orbit:{azimuth:45,elevation:35},colors:{shell:'#123456',key:'#f0faf4',accent:'#66b99a',pressed:'#e88b91'}}));
      localStorage.setItem('tappet-gallery-state-filter','sleep-side');
    },{selected});
    await persisted.reload();await persisted.locator('#canvas-viewport').scrollIntoViewIfNeeded();
    await persisted.waitForFunction(()=>document.getElementById('tappet-canvas').dataset.renderMode==='3d'&&document.getElementById('canvas-viewport').dataset.playback==='running',null,{timeout:45000}).catch(async error=>{
      const detail=await persisted.evaluate(()=>{const c=document.getElementById('tappet-canvas'),v=document.getElementById('canvas-viewport');return {renderer:c.dataset.renderMode,ready:c.dataset.renderer2dReady,playback:v.dataset.playback,status:document.getElementById('web-render-status')?.textContent,scrollY,viewport:v.getBoundingClientRect().toJSON(),innerHeight,visible:document.visibilityState};});
      throw new Error('保存的 3D / 自動展示未恢復：'+JSON.stringify(detail)+'；'+error.message);
    });
    assert.equal(await persisted.locator('[data-layout="108"]').getAttribute('aria-pressed'),'true');
    assert.equal(await persisted.locator('[data-orient="viewer"]').getAttribute('aria-pressed'),'true');
    assert.equal(await persisted.locator('#web-scale-slider').inputValue(),'83');
    assert.equal(await persisted.locator('#web-demo-chapter').inputValue(),'睡眠與喚醒');
    assert.equal(await persisted.locator('#gallery-state-filter').inputValue(),'sleep-side');
    assert.equal(await persisted.locator('#btn-bubbles').getAttribute('aria-pressed'),'false');
    assert.equal(await persisted.locator('#btn-purr').getAttribute('aria-pressed'),'false');
    assert.equal(await persisted.locator('#trial-tab-input').getAttribute('aria-selected'),'true');
    await persisted.waitForFunction(()=>Number(document.getElementById('demo-progress').value)>4000);
    const stageBox=await persisted.locator('#canvas-viewport').boundingBox();
    assert(stageBox);
    const progress=Number(await persisted.locator('#demo-progress').inputValue());
    await persisted.mouse.move(stageBox.x+stageBox.width*.4,stageBox.y+stageBox.height*.4);
    await persisted.mouse.down();await persisted.mouse.move(stageBox.x+stageBox.width*.7,stageBox.y+stageBox.height*.55,{steps:12});await persisted.mouse.up();
    await persisted.waitForFunction(p=>Number(document.getElementById('demo-progress').value)>p,progress);
    assert.equal(await persisted.locator('#btn-auto-demo').getAttribute('aria-pressed'),'true','環視不可停止自動展示');
    const orbit=await persisted.evaluate(()=>JSON.parse(localStorage.getItem('tappet-playground-settings-v1')).orbit);
    assert.notEqual(orbit.azimuth,45);
    await persisted.reload();await persisted.locator('#canvas-viewport').scrollIntoViewIfNeeded();
    await persisted.waitForFunction(()=>document.getElementById('tappet-canvas').dataset.renderMode==='3d'&&document.getElementById('canvas-viewport').dataset.playback==='running',null,{timeout:45000}).catch(async error=>{
      const detail=await persisted.evaluate(()=>{const c=document.getElementById('tappet-canvas'),v=document.getElementById('canvas-viewport');return {renderer:c.dataset.renderMode,ready:c.dataset.renderer2dReady,playback:v.dataset.playback,status:document.getElementById('web-render-status')?.textContent,scrollY,viewport:v.getBoundingClientRect().toJSON(),innerHeight,visible:document.visibilityState};});
      throw new Error('保存的 3D / 自動展示未恢復：'+JSON.stringify(detail)+'；'+error.message);
    });
    const restoredOrbit=await persisted.evaluate(()=>JSON.parse(localStorage.getItem('tappet-playground-settings-v1')).orbit);
    // JSON 與角度正規化可能造成最後一位浮點誤差；保留實際角度驗收，不要求位元完全相同。
    const azimuthError=Math.abs(((restoredOrbit.azimuth-orbit.azimuth+540)%360)-180);
    assert(azimuthError<1e-8&&Math.abs(restoredOrbit.elevation-orbit.elevation)<1e-8,'重新整理後環視角度必須保留');
    const box2=await persisted.locator('#canvas-viewport').boundingBox();assert(box2);
    await persisted.mouse.click(box2.x+box2.width*.5,box2.y+box2.height*.5);
    assert.equal(await persisted.locator('#btn-auto-demo').getAttribute('aria-pressed'),'false','短按仍應接管');
    await persisted.reload();assert.equal(await persisted.locator('#btn-auto-demo').getAttribute('aria-pressed'),'false','停止展示應保留');
    await persisted.close();
    console.log(name+': 版面、實際畫布、主題、平台分頁、圖鑑及試玩控制通過');
  }
} finally { await browser.close(); }

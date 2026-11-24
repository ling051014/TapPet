import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';

mkdirSync('website-preview',{recursive:true});
const browser=await chromium.launch({headless:true});
try {
  for(const [name,width,height] of [['desktop',1440,960],['mobile',390,844]]){
    const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1,colorScheme:'dark'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto('http://127.0.0.1:5173/kurocat/',{waitUntil:'domcontentloaded'});
    await page.locator('#skin-pills .skin-btn').last().waitFor();
    assert.equal(await page.locator('#skin-pills .skin-btn').count(),8);
    assert.equal(await page.locator('.state-skin-row').count(),8);
    const stateCount=(await page.locator('#gallery-state-filter option').count())-1;
    assert(stateCount>1);
    assert.equal(await page.locator('.state-shot').count(),8*stateCount);
    assert.equal(await page.locator('#gallery-state-filter').inputValue(),'idle');
    assert.equal(await page.locator('#gallery-skin-filter').inputValue(),'all');
    assert.equal(await page.locator('.state-shot:visible').count(),8);
    assert.equal(await page.locator('html').getAttribute('data-theme'),'light');
    assert.equal(await page.locator('meta[name="theme-color"]').getAttribute('content'),'#f5f4f8');
    assert(await page.locator('.brand-current img').evaluate(img=>img.complete&&img.naturalWidth>0&&img.src.endsWith('kurocat-logo.svg')));
    const logoResponse=await page.request.get('http://127.0.0.1:5173/kurocat/assets/kurocat-logo.svg');
    assert(logoResponse.ok());
    await page.waitForFunction(()=>{
      const c=document.getElementById('kurocat-canvas');
      if(!c||!c.width||!c.height)return false;
      const pixels=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
      for(let i=3;i<pixels.length;i+=4)if(pixels[i]>100)return true;
      return false;
    });
    await page.screenshot({path:'website-preview/'+name+'-light.png'});
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' 橫向溢出');
    if(name==='desktop'){
      const box=await page.locator('#canvas-viewport').boundingBox();
      assert(box&&box.y>=0&&box.y+box.height<=height,'首頁試玩應位於第一個畫面');
    }
    const toggle=page.locator('#theme-toggle');
    await toggle.click();
    assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
    await page.screenshot({path:'website-preview/'+name+'-dark.png'});
    await page.reload({waitUntil:'domcontentloaded'});
    assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
    await page.locator('#theme-toggle').click();
    assert.equal(await page.locator('html').getAttribute('data-theme'),'light');
    await page.locator('#tab-macos').click();
    assert.equal(await page.locator('#tab-macos').getAttribute('aria-selected'),'true');
    assert(await page.locator('#panel-macos').isVisible());
    assert(!(await page.locator('#panel-windows').isVisible()));
    await page.locator('#tab-macos').press('ArrowLeft');
    assert(await page.locator('#panel-windows').isVisible());
    await page.locator('[data-layout="108"]').click();
    assert.match(await page.locator('#stage-status-pill').innerText(),/108/);
    await page.locator('[data-web-bubble-mode="zhuyin"]').click();
    assert.equal(await page.locator('[data-web-bubble-mode="zhuyin"]').getAttribute('aria-pressed'),'true');
    await page.locator('#skin-pills .skin-btn').last().click();
    assert.equal(await page.locator('#skin-pills .skin-btn').last().getAttribute('aria-pressed'),'true');
    await page.locator('[data-backdrop="dark"]').click();
    assert.match(await page.locator('#canvas-viewport').getAttribute('class'),/backdrop-dark/);
    await page.locator('#gallery-state-filter').scrollIntoViewIfNeeded();
    await page.locator('.state-shot:visible .state-shot-trigger:not([disabled])').first().waitFor();
    assert.equal(await page.locator('.state-shot.ready[hidden]').count(),0,'未選取的狀態不應先產生');
    await page.screenshot({path:'website-preview/'+name+'-gallery.png'});
    await page.locator('#gallery-state-filter').selectOption('sleep');
    assert.equal(await page.locator('.state-shot:visible').count(),8);
    assert.equal(await page.locator('.state-shot:visible[data-state-id="sleep"]').count(),8);
    await page.locator('.state-shot:visible .state-shot-trigger:not([disabled])').first().click();
    assert(await page.locator('.state-preview-dialog').isVisible());
    await page.keyboard.press('Escape');
    assert(!(await page.locator('.state-preview-dialog').isVisible()));
    await page.locator('#gallery-skin-filter').selectOption('black');
    assert.equal(await page.locator('.state-shot:visible').count(),1);
    await page.locator('#gallery-state-filter').selectOption('all');
    assert.equal(await page.locator('.state-shot:visible').count(),stateCount);
    await page.locator('#gallery-state-filter').selectOption('idle');
    await page.locator('#gallery-skin-filter').selectOption('all');
    assert.equal(await page.locator('.state-shot:visible').count(),8);
    await page.locator('#faq details summary').first().click();
    assert(await page.locator('#faq details').first().getAttribute('open')!==null);
    assert.equal(await page.locator('a[href*="workbuddy.host"],a[href*="qianyiai"],a[href*="chanke17"]').count(),0);
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' 互動後橫向溢出');
    assert.deepEqual(errors,[]);
    await page.close();
    console.log(name+': 版面、實際畫布、主題、平台分頁、圖鑑及試玩控制通過');
  }
} finally { await browser.close(); }

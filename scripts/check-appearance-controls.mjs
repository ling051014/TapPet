import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdirSync} from 'node:fs';
mkdirSync('website-preview',{recursive:true});
const browser=await chromium.launch({headless:true,args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 for(const [name,width,height] of [['desktop',1440,960],['mobile',390,844]]){
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{if(!localStorage.getItem('tappet-playground-settings-v1'))localStorage.setItem('tappet-playground-settings-v1',JSON.stringify({auto:false,collar:'red',tab:'appearance'}));});
  await page.goto('http://127.0.0.1:5173/kurocat/',{waitUntil:'domcontentloaded'});
  const root=page.locator('#web-appearance-color-controls'),trigger=field=>root.locator('[data-color-trigger="'+field+'"]'),panel=field=>root.locator('[data-color-panel="'+field+'"]');
  const settings=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('tappet-playground-settings-v1')));
  await trigger('left').waitFor({state:'visible'});
  assert.equal(await root.locator('.appearance-color-panel:visible').count(),0);
  assert(!(await trigger('right').isVisible()));
  await trigger('left').click();
  assert.equal(await panel('left').locator('.appearance-color-swatch:visible').count(),6);
  await panel('left').locator('[data-color="#82b9e7"]').click();
  assert.equal((await settings()).eyeColorLeft,'#82b9e7');
  const hex=panel('left').locator('.appearance-color-hex');await hex.fill('#123456');await hex.press('Enter');
  assert.equal((await settings()).eyeColorLeft,'#123456');
  await page.keyboard.press('Escape');assert(!(await panel('left').isVisible()));
  await root.locator('input[id$="-heterochromia"]').check();
  await trigger('left').click();await trigger('right').click();
  assert(!(await panel('left').isVisible()),'切換右眼時左眼色盤仍開啟');
  assert(await panel('right').isVisible(),'右眼色盤未展開：'+JSON.stringify(await root.evaluate(el=>({right:el.querySelector('[data-color-panel="right"]')?.hidden,expanded:el.querySelector('[data-color-trigger="right"]')?.getAttribute('aria-expanded')}))));
  // 開啟後點外部應關閉；來回切換仍須可再次開啟。
  await page.locator('#tab-macos').click();assert(!(await panel('right').isVisible()));
  await page.locator('#tab-windows').click();
  // 點外部會收合右眼色盤；必須重新展開，才可選取下一個色票。
  await trigger('right').click();
  assert(await panel('right').isVisible(),'右眼色盤未恢復可開啟狀態');
  await panel('right').locator('[data-color="#e6a1b5"]').click();assert.equal((await settings()).eyeColorRight,'#e6a1b5');
  await trigger('bell').click();assert(!(await panel('right').isVisible()));
  await panel('bell').locator('[data-color="#af9ad7"]').click();assert.equal((await settings()).bellColor,'#af9ad7');
  const fit=await root.evaluate(e=>({scroll:e.scrollWidth,width:e.clientWidth}));assert(fit.scroll<=fit.width+1,'色票超出欄位寬度');
  await root.screenshot({path:'website-preview/appearance-'+name+'.png'});
  await root.locator('input[id$="-bell-visible"]').uncheck();assert(!(await trigger('bell').isVisible()));
  await root.locator('input[id$="-bell-visible"]').check();assert.equal(await trigger('bell').locator('.appearance-color-value').textContent(),'#AF9AD7');
  await page.reload({waitUntil:'domcontentloaded'});await trigger('right').waitFor({state:'visible'});
  assert.equal(await trigger('left').locator('.appearance-color-value').textContent(),'#123456');
  await trigger('right').click();await panel('right').locator('[data-color-reset]').click();
  assert(!(await trigger('right').isVisible()));assert.equal((await settings()).eyeColorLeft,'');assert.equal((await settings()).eyeColorRight,'');
  await page.locator('#web-collar-color').evaluate(e=>{e.value='none';e.dispatchEvent(new Event('change',{bubbles:true}));});
  assert(!(await trigger('bell').isVisible()));assert.deepEqual(errors,[]);await page.close();
  console.log(name+'：色盤收合、HEX、異瞳、鈴鐺、重設及保存通過');
 }
}finally{await browser.close();}

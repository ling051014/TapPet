import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {createServer} from 'vite';

// 使用真正的 EXE HTML、CSS 及下拉 / 配色元件；不以假原生服務或模型渲染替代樣式測試。
// 此處只驗證桌面 WebView 的瀏覽器介面，不宣稱已完成 Windows 實機操作。
const source=readFileSync('index.html','utf8');
const entry='<script type="module" src="/src/main.ts"></script>';
assert(source.includes(entry),'找不到桌面介面入口');
const fixture=source.replace(entry,`<script type="module">
import '/src/style.css';
import {initStyledSelects} from '/website/src/styledSelect.ts';
import {mountAppearanceColorControls} from '/src/appearanceColorControls.ts';
import {mountKeyboardColorControls} from '/src/keyboardColorControls.ts';
import {installTooltips} from '/src/tooltip.ts';
import {DEFAULT_BUILTIN_CATS} from '/src/catSkins.ts';
document.body.classList.add('settings-window');
const menu=document.getElementById('context-menu');
menu.classList.remove('hidden');
for(const tab of document.querySelectorAll('[data-settings-tab]'))tab.onclick=()=>{
 for(const b of document.querySelectorAll('[data-settings-tab]')){
  b.classList.toggle('active',b===tab);b.setAttribute('aria-pressed',String(b===tab));
 }
 for(const pane of document.querySelectorAll('.settings-pane'))pane.hidden=pane.id!=='settings-'+tab.dataset.settingsTab;
};
for(const select of menu.querySelectorAll('select'))select.classList.add('control-select');
document.getElementById('windows-input-mode-row').hidden=false;
document.getElementById('windows-input-privilege').hidden=false;
initStyledSelects(menu);
let prefs={heterochromia:true,bellVisible:true};
const appearance=mountAppearanceColorControls(document.getElementById('appearance-color-controls'),patch=>{
 prefs={...prefs,...patch};appearance.sync(prefs,undefined,true);
});
appearance.sync(prefs,undefined,true);
mountKeyboardColorControls(document.getElementById('keyboard-colors'),()=>{});
for(const [index,cat] of DEFAULT_BUILTIN_CATS.entries()){
 const b=document.createElement('button');b.className='breed-pill';b.type='button';
 b.textContent=cat.name;b.dataset.breed=cat.id;
 b.setAttribute('aria-pressed',String(index===0));b.classList.toggle('active',index===0);
 // 模擬日後新增重複提示時，仍應自動去除。
 b.title=cat.name;document.getElementById('breed-pills').append(b);
}
installTooltips();
document.documentElement.dataset.settingsTestReady='true';
</script>`);
mkdirSync('interaction-preview',{recursive:true});
const server=await createServer({configFile:'vite.config.ts',server:{host:'127.0.0.1',port:1421,strictPort:true}});
let browser;
const results=[];
const hoverColor='rgb(236, 232, 226)',selectedColor='rgb(242, 237, 249)',accent='rgb(144, 120, 188)';
try{
 await server.listen();
 browser=await chromium.launch({headless:true});
 for(const width of [480,860]){
  const page=await browser.newPage({viewport:{width,height:900},deviceScaleFactor:1,reducedMotion:'reduce'});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  const url='http://127.0.0.1:1421/__settings-ui';
  await page.route(url,route=>route.fulfill({contentType:'text/html; charset=utf-8',body:fixture}));
  await page.goto(url);await page.waitForFunction(()=>document.documentElement.dataset.settingsTestReady==='true');
  const readStyle=locator=>locator.evaluate(el=>{const s=getComputedStyle(el);return {background:s.backgroundColor,border:s.borderTopColor,align:s.alignItems,width:s.width,height:s.height,textAlign:s.textAlign};});
  const out=()=>page.mouse.move(1,1);
  const hover=async locator=>{await locator.hover();return readStyle(locator);};
  const tabIds=await page.locator('[data-settings-tab]').evaluateAll(nodes=>nodes.map(n=>n.dataset.settingsTab));
  assert.deepEqual(tabIds,['appearance','input','behavior','audio','stats','companion','integrations','system']);
  let dropdowns=0,rows=0,buttons=0;
  for(const id of tabIds){
   await page.locator('[data-settings-tab="'+id+'"]').click();
   const pane=page.locator('#settings-'+id);
   assert.equal(await page.locator('.settings-pane:visible').count(),1);
   for(const trigger of await pane.locator('.styled-select-trigger:visible,.appearance-color-trigger:visible').all()){
    const row=trigger.locator('xpath=ancestor::*[contains(concat(" ",normalize-space(@class)," ")," settings-field ") or contains(concat(" ",normalize-space(@class)," ")," appearance-color-row ") or self::label][1]');
    await out();const base=await readStyle(trigger),rowBase=await readStyle(row);
    await trigger.hover();assert.equal((await readStyle(row)).background,hoverColor,id+' 下拉列未反灰');
    const on=await readStyle(trigger);assert.equal(on.border,base.border,id+' 下拉外框額外變色');assert.equal(on.background,base.background,id+' 下拉背景疊加反灰');
    await out();assert.equal((await readStyle(row)).background,rowBase.background,id+' 滑鼠離開後下拉列未恢復');
    await trigger.click();assert.equal(await trigger.getAttribute('aria-expanded'),'true');
    assert.equal((await readStyle(trigger)).border,accent,id+' 展開未標示紫色外框');
    if(await trigger.getAttribute('role')==='combobox'){
     const popup=page.locator('#'+await trigger.getAttribute('aria-controls'));
     const option=popup.locator('[role=option][aria-selected=false]:not([aria-disabled=true])').first();
     if(await option.count()){
      assert.equal((await hover(option)).background,hoverColor,id+' 下拉選項懸停不一致');
      await out();assert.notEqual((await readStyle(option)).background,hoverColor,id+' 滑鼠離開下拉選項仍反灰');
     }
     await trigger.press('Escape');
    }else await trigger.click();
    assert.equal(await trigger.getAttribute('aria-expanded'),'false');await out();
    assert.equal((await readStyle(row)).background,rowBase.background,id+' 點擊關閉後設定列仍反灰');
    dropdowns++;
   }
   for(const row of await pane.locator('.settings-field:visible,.menu-scale-row>label:visible,.appearance-color-toggle:visible').all()){
    if(await row.locator('button:visible,input:visible,select:visible').count()===0)continue;
    const enabled=await row.locator('button:visible:enabled,input:visible:enabled,select:visible:enabled').count();
    if(!enabled)continue;
    await out();const base=await readStyle(row);
    assert.equal((await hover(row)).background,hoverColor,id+' 設定列懸停不一致');
    await out();assert.equal((await readStyle(row)).background,base.background,id+' 設定列未恢復');rows++;
   }
   const actions=pane.locator(':is(.kb-pill,.breed-pill,.keyboard-choice,.scale-value-btn,.menu-item):visible:not(.active):not([aria-pressed=true]):enabled');
   for(const action of await actions.all()){
    await out();const base=await readStyle(action),on=await hover(action);
    assert.equal(on.background,hoverColor,id+' 獨立按鈕懸停不一致');
    assert.equal(on.border,base.border,id+' 獨立按鈕懸停時外框變色');
    await out();assert.equal((await readStyle(action)).background,base.background,id+' 獨立按鈕未恢復');buttons++;
   }
   if(id==='appearance'){
    const selected=pane.locator('.breed-pill.active').first();
    assert.equal((await hover(selected)).background,selectedColor,'選取狀態不應被懸停取代');
    assert.equal(await selected.getAttribute('data-tooltip'),null,'可見品種名稱不應重複顯示提示');
    const scale=pane.locator('#scale-value');
    assert(await scale.getAttribute('data-tooltip'),'保留尺寸復位操作說明');
   }
   if(id==='integrations'){
    const diagnostic=pane.locator('#codex-hook-diagnostics .settings-field');
    for(const row of await diagnostic.all()){
     await out();const base=await readStyle(row);
     assert.equal((await hover(row)).background,base.background,'唯讀 Codex 診斷列不應反灰');
     assert.equal(base.align,'center','Codex 診斷文字未垂直置中');
     const delta=await row.evaluate(el=>{const a=el.children[0].getBoundingClientRect(),b=el.children[1].getBoundingClientRect();return Math.abs(a.y+a.height/2-b.y-b.height/2);});
     assert(delta<1,'Codex 診斷左右文字中心不同');
    }
    const btn=pane.locator('#codex-hooks-install');await btn.evaluate(el=>el.disabled=true);await out();
    const base=await readStyle(btn);await btn.hover({force:true});assert.equal((await readStyle(btn)).background,base.background,'停用按鈕仍反灰');
    await btn.evaluate(el=>el.disabled=false);
    await pane.locator('#codex-integration-panel').screenshot({path:'interaction-preview/settings-codex-'+width+'.png'});
   }
  }
  assert.equal(dropdowns,12,'九個一般下拉與三個色盤均須實際驗證');
  assert(rows>0&&buttons>0);
  const switches=await page.locator('.settings-pane input[type=checkbox],.settings-pane .menu-check').evaluateAll(nodes=>nodes.filter(n=>!n.closest('[hidden]')).map(n=>({w:getComputedStyle(n).width,h:getComputedStyle(n).height})));
  assert(switches.length>0&&switches.every(s=>s.w==='36px'&&s.h==='20px'),'開關尺寸仍不一致');
  assert.deepEqual(errors,[],'桌面設定介面執行錯誤');
  results.push({width,tabs:tabIds,dropdowns,rows,buttons});await page.close();
 }
 writeFileSync('interaction-preview/settings-ui.json',JSON.stringify(results,null,2));
 console.log('八個桌面設定分類懸停、選取、下拉、停用及 Codex 對齊通過：'+JSON.stringify(results));
}finally{await browser?.close();await server.close();}

// 修正不透明前爪與 3D 雙弧嘴角後重新擷取全狀態。
// 角色毛色與連續前掌更新：重新生成兩種渲染模式全狀態預覽。
import {chromium} from 'playwright';
import {mkdirSync,writeFileSync} from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const out=process.argv[2]??'readme-previews';
mkdirSync(out,{recursive:true});
const cats=[['black','black'],['ragdoll','ragdoll'],['orange-tabby','orange'],['calico','calico'],['tuxedo','tuxedo'],['siamese','siamese'],['american-shorthair','shorthair'],['orange-white','orange_white']];
const browser=await chromium.launch({headless:true,args:['--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const page=await browser.newPage({viewport:{width:540,height:456},deviceScaleFactor:1});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 page.on('console',m=>{if(m.type()==='error'&&/THREE.WebGLProgram|shader error/i.test(m.text()))errors.push(m.text());});
 const url='http://127.0.0.1:5173/__readme-previews';
 await page.route(url,r=>r.fulfill({contentType:'text/html',body:'<!doctype html><html><body style="margin:0"></body></html>'}));
 await page.goto(url);await page.evaluate(()=>document.fonts.ready);
 const stateCount=await page.evaluate(async()=>{const {STANDARD_PREVIEW_STATES}=await import('/src/previewExport.ts');return STANDARD_PREVIEW_STATES.length;});
 assert(stateCount>=79,'共用狀態清單不得遺失已接入動作');
 const manifest=[];
 for(const [skin,stem] of cats){
  for(const mode of ['2d','3d']){
   const result=await page.evaluate(async({skin,mode})=>{
    const {exportPreviewSheet,exportPreviewSheet3D}=await import('/src/previewExport.ts');
    const result=mode==='3d'?await exportPreviewSheet3D(skin):exportPreviewSheet(skin);
    if(!result.dataUrl.startsWith('data:image/jpeg;base64,'))throw Error('無法產生 JPG');
    const img=new Image();img.src=result.dataUrl;await img.decode();
    const c=document.createElement('canvas');c.width=img.width;c.height=img.height;
    const ctx=c.getContext('2d');ctx.drawImage(img,0,0);
    for(let i=0;i<result.count;i++){
     const x=(i%3)*480+48,y=Math.floor(i/3)*420+45;
     const p=ctx.getImageData(x,y,384,360).data;let changed=0;
     for(let j=0;j<p.length;j+=16)if(Math.abs(p[j]-233)+Math.abs(p[j+1]-236)+Math.abs(p[j+2]-234)>55)changed++;
     if(changed<100)throw Error('空白的實際狀態：'+skin+'/'+mode+'/'+i);
    }
    return result;
   },{skin,mode});
   assert.equal(result.count,stateCount);
   assert.equal(result.width,1440);assert.equal(result.height,420*Math.ceil(result.count/3));
   const name='preview_'+stem+(mode==='3d'?'_3d':'')+'.jpg';
   const bytes=Buffer.from(result.dataUrl.split(',')[1],'base64');assert(bytes.length>20000);
   writeFileSync(path.join(out,name),bytes);
   manifest.push({file:name,mode,skin,count:result.count,width:result.width,height:result.height,bytes:bytes.length});
   console.log(name+': '+result.count+' 狀態 · '+bytes.length+' bytes');
  }
 }
 assert.deepEqual(errors,[]);
 assert.equal(manifest.length,cats.length*2);assert.equal(manifest.reduce((n,x)=>n+x.count,0),cats.length*2*stateCount);
 writeFileSync(path.join(out,'manifest.json'),JSON.stringify(manifest,null,2));
 console.log(manifest.length+' 張實際引擎 JPG、'+cats.length*2*stateCount+' 個狀態已驗證非空白');
}finally{await browser.close();}

/** 補齊歷史 ZIP 的新名稱，保留所有原始檔及連結，不重新打包或冒充新版本。
 * 只能在 main 的 GitHub Actions 中執行；以 GITHUB_TOKEN 存取私人 Release。
 */
import {execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync,readFileSync,writeFileSync,copyFileSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';

const repo=process.env.GITHUB_REPOSITORY,tag='windows-dev',metadataPath='website/src/windowsRelease.json';
if(!repo||!process.env.GH_TOKEN||process.env.GITHUB_REF!=='refs/heads/main')throw Error('需在 main 的 Actions 執行');
const run=(cmd,args)=>execFileSync(cmd,args,{encoding:'utf8',stdio:['ignore','pipe','inherit']}).trim();
const gh=(...args)=>run('gh',args);
const git=(...args)=>run('git',args);
const list=id=>JSON.parse(gh('api','--paginate','--slurp','repos/'+repo+'/releases/'+id+'/assets?per_page=100')).flat();
const hash=file=>'sha256:'+createHash('sha256').update(readFileSync(file)).digest('hex');
const oldName=/^KuroCat-TW-windows-x64-(?:app|installer)(?:-v\d+\.\d+\.\d+-[a-f0-9]{7,40})?\.zip$/;
const alias=name=>name.replace(/^KuroCat-TW-/,'TapPet-');
const same=(a,b)=>a.state==='uploaded'&&b.state==='uploaded'&&a.size===b.size&&a.digest&&a.digest===b.digest;
const release=JSON.parse(gh('api','repos/'+repo+'/releases/tags/'+tag));
if(release.draft)throw Error('不遷移草稿');
let assets=list(release.id),byName=new Map(assets.map(a=>[a.name,a])),legacy=assets.filter(a=>oldName.test(a.name)&&a.state==='uploaded');
const dir=mkdtempSync(join(tmpdir(),'tappet-release-'));
let count=0;
try{
 for(const asset of legacy){
  const name=alias(asset.name),existing=byName.get(name);
  if(existing){
   // 無版號 rolling aliases 可能已指向更新的正式建置；絕不覆蓋。
   if(!same(asset,existing)&&/-v\d/.test(name))throw Error('既有版本專屬別名內容不同：'+name);
   continue;
  }
  const from=join(dir,asset.name),to=join(dir,name);
  // GitHub CDN 暫時性錯誤按單檔重試，不覆蓋已驗證資產。
  for(let attempt=0;attempt<4;attempt++){
   try{rmSync(from,{force:true});gh('release','download',tag,'--repo',repo,'--pattern',asset.name,'--dir',dir);break;}
   catch(error){if(attempt===3)throw error;await delay(1000*2**attempt);}
  }
  if(statSync(from).size!==asset.size||!asset.digest||hash(from)!==asset.digest)throw Error('舊 ZIP 雜湊不符或缺少校驗值：'+asset.name);
  copyFileSync(from,to);
  gh('release','upload',tag,to,'--repo',repo);
  count++;
 }
 assets=list(release.id);byName=new Map(assets.map(a=>[a.name,a]));
 for(const asset of legacy){
  const a=byName.get(alias(asset.name));
  if(!a||(/-v\d/.test(a.name)&&!same(asset,a)))throw Error('新名稱尚未通過校驗：'+asset.name);
 }
 console.log(JSON.stringify({legacy:legacy.length,added:count,retained:legacy.length}));
 // 只更新最後成功版本的兩個檔名，保留原版號、commit、發布時間及內部執行檔名稱。
 git('config','user.name','github-actions[bot]');git('config','user.email','41898282+github-actions[bot]@users.noreply.github.com');
 for(let attempt=0;attempt<3;attempt++){
  git('fetch','origin','main');git('checkout','--detach','--force','FETCH_HEAD');
  const m=JSON.parse(readFileSync(metadataPath,'utf8'));
  if(!oldName.test(m.app||'')||!oldName.test(m.installer||'')){console.log('現行下載已使用新名稱，保留現行版本');break;}
  for(const key of ['app','installer']){
   const original=byName.get(m[key]),renamed=byName.get(alias(m[key]));
   if(!original||!renamed||!same(original,renamed))throw Error('官網下載檔尚未通過校驗：'+key);
   m[key]=renamed.name;
  }
  writeFileSync(metadataPath,JSON.stringify(m,null,2)+'\n');
  git('add',metadataPath);git('commit','-m','docs: link verified historical TapPet ZIP aliases');
  try{git('push','origin','HEAD:main');console.log('官網舊版下載已使用新名稱');break;}
  catch(error){if(attempt===2)throw error;console.warn('main 已更新，重新核對現行發布資料');}
 }
}finally{rmSync(dir,{recursive:true,force:true});}

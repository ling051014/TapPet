/** 只發布成功建置且已通過封裝檢查的開發版；保留先前所有下載。 */
import {execFileSync} from 'node:child_process';
import {readFileSync,writeFileSync,copyFileSync,statSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const os=process.argv[2],repo=process.env.GITHUB_REPOSITORY,commit=process.env.GITHUB_SHA;
assert(['macos','linux'].includes(os));assert(/^[a-f0-9]{40}$/.test(commit));assert(process.env.GITHUB_REF==='refs/heads/main');
const version=JSON.parse(readFileSync('src-tauri/tauri.conf.json','utf8')).version;
assert(/^\d+\.\d+\.\d+$/.test(version));
const suffix=process.env.GITHUB_RUN_ID+'-'+process.env.GITHUB_RUN_ATTEMPT;assert(/^\d+-\d+$/.test(suffix));
const tag=os+'-dev',arch=os==='macos'?'universal':'x64';
const formats=os==='macos'?{dmg:'.dmg',app:'.app.tar.gz'}:{deb:'.deb',appimage:'.AppImage'};
const files={},local=[],hashes=new Map();
for(const [kind,ext] of Object.entries(formats)){
 const name='TapPet-'+os+'-'+arch+'-v'+version+'-'+commit.slice(0,7)+'-'+suffix+ext;
 const src=resolve('platform-dist/package'+ext),dst=resolve('platform-dist',name);assert(statSync(src).size>0);
 copyFileSync(src,dst);files[kind]=name;local.push(dst);hashes.set(name,createHash('sha256').update(readFileSync(dst)).digest('hex'));
}
const checksum=resolve('platform-dist','SHA256SUMS-'+os+'-'+commit.slice(0,7)+'-'+suffix+'.txt');
writeFileSync(checksum,[...hashes].map(([n,h])=>h+'  '+n).join('\n')+'\n');
const gh=(...args)=>execFileSync('gh',args,{encoding:'utf8',maxBuffer:8*1024*1024}).trim();
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',stdio:['ignore','pipe','pipe']}).trim();
const view=()=>JSON.parse(gh('release','view',tag,'--repo',repo,'--json','isDraft,isPrerelease,assets'));
const verification=JSON.parse(readFileSync('development-verification.json','utf8'));
assert(verification.commit===commit&&verification.platform===os,'發布驗證紀錄與建置不符');
const notes='TapPet v'+version+' '+os+' '+arch+' 開發測試版（非正式穩定版）。\n建置 '+commit+'。'+(os==='macos'?'採 ad-hoc 簽章，未經 Apple 公證。':'Ubuntu 22.04 / X11，Wayland 全域輸入尚未支援。')+'\n尚未完成實機驗收。\n\n'+readFileSync('development-verification.md','utf8');
let old;
try{old=view();}catch{old=null;}
if(!old)gh('release','create',tag,'--repo',repo,'--target',commit,'--title','TapPet '+os+' 開發測試版','--notes',notes,'--prerelease','--latest=false');
else assert(old.isPrerelease&&!old.isDraft,'拒絕覆寫非開發版 Release');
const all=[...local,checksum];
for(const p of all){
 const name=p.split(/[\\/]/).at(-1),existing=view().assets.find(a=>a.name===name);
 if(!existing)gh('release','upload',tag,p,'--repo',repo);
 else assert.equal(existing.size,statSync(p).size,'拒絕覆蓋現有資產');
}
const release=view();assert(!release.isDraft&&release.isPrerelease);
const api=JSON.parse(gh('api','repos/'+repo+'/releases/tags/'+tag));
const pages=JSON.parse(gh('api','--paginate','--slurp','repos/'+repo+'/releases/'+api.id+'/assets?per_page=100')).flat();
for(const p of all){
 const name=p.split(/[\\/]/).at(-1),asset=pages.find(a=>a.name===name&&a.state==='uploaded');
 assert(asset&&asset.size===statSync(p).size,'未完整發布：'+name);
 const digest=createHash('sha256').update(readFileSync(p)).digest('hex');
 if(asset.digest)assert.equal(asset.digest,'sha256:'+digest);
 else {const bytes=execFileSync('gh',['release','download',tag,'--repo',repo,'--pattern',name,'--output','-'],{maxBuffer:Math.max(8*1024*1024,statSync(p).size+1024)});assert.equal(createHash('sha256').update(bytes).digest('hex'),digest);}
}
const times=pages.filter(a=>Object.values(files).includes(a.name)).map(a=>a.updated_at).sort();
const meta={version,commit,publishedAt:times.at(-1),files,verification};
assert(Number.isFinite(Date.parse(meta.publishedAt)));
const path='website/src/'+os+'Release.json';
git('config','user.name','github-actions[bot]');git('config','user.email','41898282+github-actions[bot]@users.noreply.github.com');
for(let i=0;i<5;i++){
 git('fetch','origin','main');git('checkout','--detach','--force','FETCH_HEAD');
 const prev=JSON.parse(readFileSync(path,'utf8'));
 if(prev?.commit&&prev.commit!==commit){
  try{git('merge-base','--is-ancestor',commit,prev.commit);console.log('已有更新的發布資料，保留其連結');process.exit(0);}catch{}
  if(Date.parse(prev.publishedAt)>Date.parse(meta.publishedAt))process.exit(0);
 }
 gh('release','edit',tag,'--repo',repo,'--title','TapPet '+os+' 開發測試版','--notes',notes,'--prerelease','--latest=false');
 writeFileSync(path,JSON.stringify(meta,null,2)+'\n');
 git('add',path);
 if(!git('diff','--cached','--name-only'))process.exit(0);
 git('commit','-m','docs: record published '+os+' v'+version+' ('+commit.slice(0,7)+')');
 try{git('push','origin','HEAD:main');console.log('已確認公開資產與網站資料同步');process.exit(0);}catch(e){if(i===4)throw e;}
}

// 開發版核心驗證為必要條件；完整回歸仍獨立執行並保留結果。
import { setTimeout as sleep } from 'node:timers/promises';
import {writeFileSync} from 'node:fs';
const required=['native-check.yml','webgl-check.yml'],advisory=['interaction-regression.yml','website-check.yml'],workflows=[...required,...advisory];
const platform=process.argv[2];
const nativeJob={'windows':'native (windows-latest)','linux':'native (ubuntu-22.04)','macos':'native (macos-latest)'}[platform];
if(!nativeJob)throw Error('必須指定 Windows、Linux 或 macOS 發布平台');
const repo=process.env.GITHUB_REPOSITORY,sha=process.env.GITHUB_SHA,token=process.env.GH_TOKEN;
const api=process.env.GITHUB_API_URL||'https://api.github.com';
if(!repo||!sha||!token||!/^[0-9a-f]{40}$/i.test(sha))throw Error('缺少發布驗證所需 GitHub 環境資料');
const deadline=Date.now()+30*60*1000;
const headers={Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'};
async function readJson(url){
 const res=await fetch(url,{headers,signal:AbortSignal.timeout(15000),cache:'no-store'});
 if(!res.ok)throw Error('GitHub Actions API HTTP '+res.status);
 return res.json();
}
async function exactCommitRuns(){
 // 單次查詢整個 repository 的相同 SHA，再依正式 workflow 路徑篩選。
 // 避免 workflow 個別查詢遺漏已有的執行紀錄。
 const url=new URL(api+'/repos/'+repo+'/actions/runs');
 url.searchParams.set('head_sha',sha);url.searchParams.set('per_page','100');
 const data=await readJson(url);
 if(!Array.isArray(data.workflow_runs))throw Error('Actions 回覆缺少執行清冊');
 const runs=[...data.workflow_runs];
 for(let page=2;page<=Math.ceil((data.total_count||runs.length)/100);page++){
  url.searchParams.set('page',String(page));const next=await readJson(url);
  if(!Array.isArray(next.workflow_runs))throw Error('Actions 分頁缺少執行清冊');
  runs.push(...next.workflow_runs);
 }
 return runs.filter(run=>run.head_sha===sha&&run.head_branch==='main'&&['push','workflow_dispatch'].includes(run.event));
}
async function status(workflow,runs){
 const latest=runs.filter(run=>run.path==='.github/workflows/'+workflow||run.path?.startsWith('.github/workflows/'+workflow+'@')).sort((a,b)=>b.run_number-a.run_number||b.run_attempt-a.run_attempt)[0];
 if(!latest)return {name:workflow,state:'not_started'};
 if(workflow==='native-check.yml'){
  // 原生驗證只看目前發布的平台，不受其他 OS 取消或失敗牽連。
  const jobUrl=new URL(api+'/repos/'+repo+'/actions/runs/'+latest.id+'/jobs');
  jobUrl.searchParams.set('filter','latest');jobUrl.searchParams.set('per_page','100');
  const jobs=await readJson(jobUrl),job=jobs.jobs.find(j=>j.name===nativeJob);
  if(!job)return {name:workflow+'/'+platform,state:'not_started',url:latest.html_url};
  return {name:workflow+'/'+platform,state:job.status==='completed'?(job.conclusion||'unknown'):job.status,completed:job.status==='completed',url:job.html_url};
 }
 if(latest.status!=='completed')return {name:workflow,state:latest.status,url:latest.html_url};
 return {name:workflow,state:latest.conclusion||'unknown',url:latest.html_url,completed:true};
}
for(;;){
 let rows;
 try{const runs=await exactCommitRuns();rows=await Promise.all(workflows.map(workflow=>status(workflow,runs)));}
 catch(error){console.warn('暫時無法確認驗證結果：'+String(error));}
 if(rows){
  console.log(rows.map(r=>r.name+': '+r.state+(r.url?' '+r.url:'')).join('\n'));
  const core=rows.filter(r=>required.some(name=>r.name===name||r.name.startsWith(name+'/')));
  if(core.some(r=>r.completed&&r.state!=='success'))throw Error('核心驗證失敗；保留目前公開下載包');
  if(core.length===required.length&&core.every(r=>r.completed&&r.state==='success')){
   const extras=rows.filter(r=>advisory.includes(r.name));
   const report={commit:sha,platform,required:core,advisory:extras,complete:extras.every(r=>r.completed&&r.state==='success')};
   writeFileSync('development-verification.json',JSON.stringify(report,null,2)+'\n');
   writeFileSync('development-verification.md','### 發布時驗證狀態\n\n本平台原生及 WebGL 已通過；此為開發測試版，完整回歸結果另列。\n\n'+extras.map(r=>'- '+r.name+'：'+r.state+(r.url?'（'+r.url+'）':'')).join('\n')+'\n');
   console.log('核心驗證通過，可發布開發測試包');break;
  }
 }
 if(Date.now()>=deadline)throw Error('未能確認全部必要驗證成功，已停止公開發布');
 await sleep(15000);
}

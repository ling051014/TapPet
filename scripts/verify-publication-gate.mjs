// 公開下載包只允許同一個 commit 的所有必要回歸流程通過後更新。
import { setTimeout as sleep } from 'node:timers/promises';
const workflows=['native-check.yml','interaction-regression.yml','webgl-check.yml'];
const platform=process.argv[2];
const nativeJob={'windows':'native (windows-latest)','linux':'native (ubuntu-22.04)','macos':'native (macos-latest)'}[platform];
if(!nativeJob)throw Error('必須指定 Windows、Linux 或 macOS 發布平台');
const repo=process.env.GITHUB_REPOSITORY,sha=process.env.GITHUB_SHA,token=process.env.GH_TOKEN;
const api=process.env.GITHUB_API_URL||'https://api.github.com';
if(!repo||!sha||!token||!/^[0-9a-f]{40}$/i.test(sha))throw Error('缺少發布驗證所需 GitHub 環境資料');
const deadline=Date.now()+30*60*1000;
async function status(workflow){
 const url=new URL(api+'/repos/'+repo+'/actions/workflows/'+workflow+'/runs');
 url.searchParams.set('head_sha',sha);url.searchParams.set('per_page','20');
 const res=await fetch(url,{headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},signal:AbortSignal.timeout(15000)});
 if(!res.ok)throw Error(workflow+' HTTP '+res.status);
 const data=await res.json();
 const latest=data.workflow_runs.filter(run=>run.head_sha===sha).sort((a,b)=>b.run_number-a.run_number||b.run_attempt-a.run_attempt)[0];
 if(!latest)return {name:workflow,state:'not_started'};
 if(workflow==='native-check.yml'){
  // 原生驗證只看目前發布的平台，不受其他 OS 取消或失敗牽連。
  const jobUrl=new URL(api+'/repos/'+repo+'/actions/runs/'+latest.id+'/jobs');
  jobUrl.searchParams.set('filter','latest');jobUrl.searchParams.set('per_page','100');
  const jobRes=await fetch(jobUrl,{headers:{Authorization:'Bearer '+token,Accept:'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28'},signal:AbortSignal.timeout(15000)});
  if(!jobRes.ok)throw Error('原生工作查詢 HTTP '+jobRes.status);
  const jobs=await jobRes.json(),job=jobs.jobs.find(j=>j.name===nativeJob);
  if(!job)return {name:workflow+'/'+platform,state:'not_started',url:latest.html_url};
  return {name:workflow+'/'+platform,state:job.status==='completed'?(job.conclusion||'unknown'):job.status,completed:job.status==='completed',url:job.html_url};
 }
 if(latest.status!=='completed')return {name:workflow,state:latest.status,url:latest.html_url};
 return {name:workflow,state:latest.conclusion||'unknown',url:latest.html_url,completed:true};
}
for(;;){
 let rows;
 try{rows=await Promise.all(workflows.map(status));}
 catch(error){console.warn('暫時無法確認驗證結果：'+String(error));}
 if(rows){
  console.log(rows.map(r=>r.name+': '+r.state+(r.url?' '+r.url:'')).join('\n'));
  if(rows.every(r=>r.completed&&r.state==='success')){console.log('同一提交的全部必要驗證已通過，可公開發布');break;}
  if(rows.some(r=>r.completed&&r.state!=='success'))throw Error('必要驗證失敗；保留目前公開下載包，測試產物仍可從 Actions 取得');
 }
 if(Date.now()>=deadline)throw Error('未能確認全部必要驗證成功，已停止公開發布');
 await sleep(15000);
}

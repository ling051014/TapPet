import type {RendererHost} from '../../src/rendererHost';
/** 使用者選取本機音訊，直接交給 MediaElement/WebAudio；無上傳、錄音或麥克風權限。 */
export function setupEnvironmentDemo(engine:RendererHost,runManual:(f:()=>void)=>void,visible:()=>boolean){
 const picker=document.getElementById('web-audio-file') as HTMLInputElement|null,audio=document.getElementById('web-local-audio') as HTMLAudioElement|null,status=document.getElementById('web-environment-status'),select=document.getElementById('web-environment-demo') as HTMLSelectElement|null;
 let ctx:AudioContext|null=null,analyser:AnalyserNode|null=null,timer:number|null=null,url:string|null=null,lastEnergy=0,lastBeat=0,period=.5;
 const stop=()=>{if(timer!==null)clearTimeout(timer);timer=null;audio?.pause();engine.clearEnvironment();engine.setEnvironmentEnabled(false);lastEnergy=lastBeat=0;};
 const report=()=>{timer=null;if(!audio||audio.paused||!analyser||!ctx||!visible()||document.hidden||engine.privacyMode){stop();return;}
  const bins=new Uint8Array(analyser.frequencyBinCount);analyser.getByteFrequencyData(bins);
  const time=new Uint8Array(analyser.fftSize);analyser.getByteTimeDomainData(time);
  const energy=Math.min(1,Math.sqrt(time.reduce((sum,v)=>sum+((v-128)/128)**2,0)/time.length)*3.8);
  const edges=[40,90,180,360,720,1440,2880,5760,12000],bands=Array.from({length:8},(_,i)=>{
    const from=Math.min(bins.length-1,Math.max(0,Math.floor(edges[i]*analyser!.fftSize/ctx!.sampleRate))),to=Math.min(bins.length,Math.max(from+1,Math.ceil(edges[i+1]*analyser!.fftSize/ctx!.sampleRate)));
    let sum=0;for(let j=from;j<to;j++)sum+=bins[j]/255;return Math.min(1,sum/Math.max(1,to-from));
  });
  const now=ctx.currentTime;if(energy>lastEnergy+.10&&now-lastBeat>.22){if(lastBeat>0){const elapsed=now-lastBeat;if(elapsed<1.3)period=.75*period+.25*elapsed;}lastBeat=now;}
  lastEnergy=.65*lastEnergy+.35*energy;
  engine.reportEnvironment({kind:'music',playing:true,energy,bands,...(lastBeat>0?{beat:((now-lastBeat)/period)%1}:{})});
  timer=window.setTimeout(report,125);
 };
 picker?.addEventListener('change',()=>{stop();if(url)URL.revokeObjectURL(url);url=null;if(!audio)return;const file=picker.files?.[0];if(!file){audio.removeAttribute('src');audio.hidden=true;return;}url=URL.createObjectURL(file);audio.src=url;audio.hidden=false;if(status)status.textContent='本機音訊已選取，按「播放音訊」開始。';});
 document.getElementById('web-audio-play')?.addEventListener('click',()=>{
  if(!audio||!url){if(status)status.textContent='請先選取音訊檔。';return;}
  runManual(()=>{void(async()=>{try{
    if(!ctx){ctx=new AudioContext();analyser=ctx.createAnalyser();analyser.fftSize=2048;analyser.smoothingTimeConstant=.66;ctx.createMediaElementSource(audio).connect(analyser);analyser.connect(ctx.destination);}
    await ctx.resume();engine.setEnvironmentEnabled(true);await audio.play();if(status)status.textContent='本機音訊即時分析中（8 頻帶，節拍為能量估算）。';report();
   }catch{stop();if(status)status.textContent='音訊無法播放，請確認格式並重新按播放。';}})();});
 });
 audio?.addEventListener('pause',stop);audio?.addEventListener('ended',stop);
 document.getElementById('btn-environment-demo')?.addEventListener('click',()=>{const value=select?.value;stop();runManual(()=>{engine.setEnvironmentEnabled(value!=='off');if(value==='meeting')engine.reportEnvironment({kind:'meeting',active:true});else if(value==='camera')engine.reportEnvironment({kind:'camera',active:true});else if(value==='spectrum')engine.reportEnvironment({kind:'music',playing:true,energy:.75,bands:[.3,.5,.8,.65,.5,.42,.25,.16],beat:.35});if(status)status.textContent=value==='off'?'已停止環境訊號。':'已送出示範訊號（非作業系統偵測）。';});});
 window.addEventListener('pagehide',()=>{stop();if(url)URL.revokeObjectURL(url);url=null;void ctx?.close();});
 return {stop};
}

class CatAudio {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private graphReady = false;
  private masterGain: GainNode | null = null;
  private currentIntensity = 0;
  private recoveryTimer:number|null=null;
  private idleReleaseTimer:number|null=null;
  private recoveryBound=false;
  private resumePending=false;
  private recoveryDelay=350;
  private nextResumeAt=0;

  private bindRecovery():void{
    if(this.recoveryBound)return;this.recoveryBound=true;
    navigator.mediaDevices?.addEventListener?.('devicechange',()=>this.scheduleRecovery());
  }
  private cancelIdleRelease():void{
    if(this.idleReleaseTimer!==null){window.clearTimeout(this.idleReleaseTimer);this.idleReleaseTimer=null;}
  }
  private releaseGraph():void{
    this.cancelIdleRelease();const old=this.ctx;
    this.ctx=null;this.graphReady=false;this.masterGain=null;this.resumePending=false;this.nextResumeAt=0;
    if(old){old.onstatechange=null;if(old.state!=='closed')void old.close().catch(()=>{});}
  }
  private scheduleIdleRelease():void{
    if(!this.ctx||this.idleReleaseTimer!==null)return;
    this.idleReleaseTimer=window.setTimeout(()=>{
      this.idleReleaseTimer=null;if(this.currentIntensity<=.01)this.releaseGraph();
    },1500);
  }
  private scheduleRecovery():void{
    if(this.recoveryTimer!==null||(!this.ctx&&this.currentIntensity<=.01))return;
    const delay=this.recoveryDelay;this.recoveryDelay=Math.min(8000,delay*2);
    this.recoveryTimer=window.setTimeout(()=>{
      this.recoveryTimer=null;
      const intensity=this.currentIntensity;this.releaseGraph();this.currentIntensity=0;
      if(this.enabled&&intensity>.01)this.setPurrIntensity(intensity);
    },delay);
  }
  private resumeContext():void{
    const ctx=this.ctx;if(!ctx||this.resumePending||ctx.state==='running'||ctx.state==='closed'||performance.now()<this.nextResumeAt)return;
    this.resumePending=true;
    void ctx.resume().then(()=>{if(this.ctx===ctx&&ctx.state==='running'){this.recoveryDelay=350;this.nextResumeAt=0;}}).catch(()=>{if(this.ctx===ctx)this.nextResumeAt=performance.now()+1000;}).finally(()=>{if(this.ctx===ctx)this.resumePending=false;});
  }

  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
    if (!enabled) {
      if(this.recoveryTimer!==null){window.clearTimeout(this.recoveryTimer);this.recoveryTimer=null;}this.recoveryDelay=350;
      this.setPurrIntensity(0);
    }
  }

  private ensurePurrGraph(): boolean {
    if (!this.enabled) return false;
    if (!this.ctx) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.bindRecovery();
      this.ctx.onstatechange=()=>{const state=String(this.ctx?.state);if(state==='running')this.recoveryDelay=350;else if(state==='closed'||state==='interrupted')this.scheduleRecovery();};
    }
    this.resumeContext();
    if (this.graphReady) return true;

    const ctx = this.ctx;
    const sampleRate = ctx.sampleRate;
    const bufLen = Math.floor(sampleRate * 3.0);
    const noiseBuf = ctx.createBuffer(1, bufLen, sampleRate);
    const data = noiseBuf.getChannelData(0);
    // 使用平滑的暖色調雜訊緩衝區，模擬自然的貓咪喉音與呼吸質感
    for (let i = 0; i < bufLen; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = noiseBuf;
    noiseSrc.loop = true;

    // 第 1 層：溫暖的胸腔低鳴（約 190 Hz）
    const warmFilter = ctx.createBiquadFilter();
    warmFilter.type = 'bandpass';
    warmFilter.frequency.value = 190;
    warmFilter.Q.value = 1.15;
    const warmGain = ctx.createGain();
    warmGain.gain.value = 1.45;

    // 第 2 層：輕柔帶氣音的喉部共鳴（約 520 Hz）
    const breathFilter = ctx.createBiquadFilter();
    breathFilter.type = 'bandpass';
    breathFilter.frequency.value = 520;
    breathFilter.Q.value = 1.4;
    const breathGain = ctx.createGain();
    breathGain.gain.value = 0.34;

    // 以 24.5 Hz 振幅調變貓咪呼嚕聲的脈動（0.30～1.00）
    const flutterGain = ctx.createGain();
    flutterGain.gain.value = 0.65;
    const flutterLfo = ctx.createOscillator();
    flutterLfo.type = 'sine';
    flutterLfo.frequency.value = 24.5;
    const flutterDepth = ctx.createGain();
    flutterDepth.gain.value = 0.35;
    flutterLfo.connect(flutterDepth);
    flutterDepth.connect(flutterGain.gain);

    // 緩慢、舒適的呼吸節奏（約 0.68 Hz，模擬吸氣與吐氣的音量起伏）
    const breathCycleGain = ctx.createGain();
    breathCycleGain.gain.value = 0.76;
    const breathLfo = ctx.createOscillator();
    breathLfo.type = 'sine';
    breathLfo.frequency.value = 0.68;
    const breathDepth = ctx.createGain();
    breathDepth.gain.value = 0.24;
    breathLfo.connect(breathDepth);
    breathDepth.connect(breathCycleGain.gain);

    // 柔和的低通濾波處理，使喇叭與耳機播放都自然舒適
    const polishFilter = ctx.createBiquadFilter();
    polishFilter.type = 'lowpass';
    polishFilter.frequency.value = 1400;

    // 主輸出音量（初始靜音，撫摸時平滑提高）
    const master = ctx.createGain();
    master.gain.value = 0;

    noiseSrc.connect(warmFilter);
    warmFilter.connect(warmGain);
    warmGain.connect(flutterGain);

    noiseSrc.connect(breathFilter);
    breathFilter.connect(breathGain);
    breathGain.connect(flutterGain);

    flutterGain.connect(breathCycleGain);
    breathCycleGain.connect(polishFilter);
    polishFilter.connect(master);
    master.connect(ctx.destination);

    noiseSrc.start();
    flutterLfo.start();
    breathLfo.start();

    this.masterGain = master;
    this.graphReady = true;
    return true;
  }

  /**
   * 平滑控制即時生成的自然貓咪呼嚕聲（0 為靜音，1 為完整呼嚕音量）。
   */
  public setPurrIntensity(intensity: number): void {
    const target = this.enabled ? Math.max(0, Math.min(1, intensity)) : 0;
    if(target>.01)this.cancelIdleRelease();
    else this.scheduleIdleRelease();
    if (target <= 0.01 && !this.graphReady) {this.currentIntensity=0;return;}
    if(this.ctx?.state==='closed'){this.currentIntensity=target;if(target>.01)this.scheduleRecovery();else this.releaseGraph();return;}
    if ((target>.01)===(this.currentIntensity>.01)&&Math.abs(target - this.currentIntensity) < 0.005&&this.graphReady) {if(target>.01)this.resumeContext();return;}
    this.currentIntensity = target;

    if(target>.01){
      if(!this.graphReady&&this.recoveryTimer!==null)return;
      try{if(!this.ensurePurrGraph()){this.scheduleRecovery();return;}}
      catch{this.releaseGraph();this.scheduleRecovery();return;}
    }
    if (!this.ctx || !this.masterGain) return;

    if (target > 0.01) this.resumeContext();

    const now = this.ctx.currentTime;
    const targetGain = target * 0.26;
    const timeConst = target > 0.01 ? 0.14 : 0.22;
    this.masterGain.gain.setTargetAtTime(targetGain, now, timeConst);
  }
}

export const catAudio = new CatAudio();

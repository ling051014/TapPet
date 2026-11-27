/**
 * TW 共用數值運動工具；參考 qianyiai/kurocat v4.9 的 240 Hz 子步進，
 * 不取代既有前後腳的解析式臨界阻尼，也不修改美術輪廓。
 */
export function dampedStep(value: number, velocity: number, target: number,
  stiffness: number, damping: number, dt: number, limit = Infinity): [number, number] {
  const duration = Math.min(0.2, Math.max(0, dt));
  const n = Math.max(1, Math.ceil(duration * 240));
  const h = duration / n;
  for (let i = 0; i < n; i++) {
    velocity = (velocity + (target - value) * stiffness * h) * Math.exp(-damping * h);
    value += velocity * h;
    if (value > limit || value < -limit) {
      value = Math.max(-limit, Math.min(limit, value));
      if (value * velocity > 0) velocity = 0;
    }
  }
  return [value, velocity];
}

/** 只有實際往返或環形撫摸才產生能量，頭、背區域獨立。 */
export class PetStrokeGate {
  private prev: {x:number;y:number;t:number;region:string} | null = null;
  private dx = 0;
  private dy = 0;
  private travel = 0;
  private turn = 0;
  private accepted = false;
  reset(): void {
    this.prev = null; this.dx = this.dy = this.travel = this.turn = 0; this.accepted = false;
  }
  sample(x: number, y: number, now: number, region: string): number {
    if (!this.prev || this.prev.region !== region || now - this.prev.t > 600) {
      this.reset(); this.prev = {x,y,t:now,region}; return 0;
    }
    const dx = x - this.prev.x, dy = y - this.prev.y;
    const dist = Math.hypot(dx,dy);
    if (dist < 1.5) return 0;
    if (dist >= 80) { this.reset(); this.prev={x,y,t:now,region}; return 0; }
    const ux=dx/dist, uy=dy/dist;
    if (this.travel > 0) {
      const dot = Math.max(-1, Math.min(1, ux*this.dx+uy*this.dy));
      this.turn += Math.acos(dot);
      if (this.travel >= 9 && (dot < -0.35 || (this.travel >= 20 && this.turn > 1.8))) this.accepted = true;
    }
    this.travel += dist; this.dx=ux; this.dy=uy;
    this.prev={x,y,t:now,region};
    return this.accepted ? Math.min(30,dist) : 0;
  }
}
export type RenderPerformance = 'auto' | 'smooth';
/** 自適應模式限制遊戲時的渲染頻率；保留明確選擇的流暢模式。 */
export function frameIntervalMs(idleMs:number,sleeping:boolean,busy:boolean,mode:RenderPerformance='auto',gameActive=false,maxFps=60):number{
  const cap=1000/Math.max(10,Math.min(60,Number.isFinite(maxFps)?maxFps:60));
  const interval=mode==='smooth'?1000/60:busy||idleMs<3000?1000/(gameActive?30:60):sleeping?100:50;
  return Math.max(cap,interval);
}
/** 使用單調的下一幀期限，而不是每幀 setTimeout(16) 後再等待 rAF。
 *  高更新率螢幕仍遵守上限，長幀不追趕、不累積 backlog。
 */
// rAF 被 WebView 暫停時，桌面端用有界計時器補上一幀；兩條路徑只執行一次。
export class DesktopFrameWatchdog{
  private timer=0;
  private raf=0;
  private generation=0;
  request(callback:FrameRequestCallback,interval:number,enabled:boolean):number{
    this.clear();
    const generation=this.generation;
    const finish=(now:number)=>{
      if(generation!==this.generation)return;
      this.clear();callback(now);
    };
    this.raf=requestAnimationFrame(finish);
    if(enabled)this.timer=window.setTimeout(()=>finish(performance.now()),Math.max(80,interval*2));
    return this.raf;
  }
  clear():void{
    this.generation++;
    if(this.timer)window.clearTimeout(this.timer);
    if(this.raf)cancelAnimationFrame(this.raf);
    this.timer=this.raf=0;
  }
}
export class FramePacer{
  private period=0;
  private next=0;
  private last=-Infinity;
  reset():void{this.period=0;this.next=0;this.last=-Infinity;}
  ready(now:number,interval:number):boolean{
    if(this.period!==interval){
      this.period=interval;
      this.next=Number.isFinite(this.last)?this.last+interval:now;
    }
    if(now+.8<this.next)return false;
    this.last=now;
    this.next=Math.max(this.next+interval,now+interval*.5);
    return true;
  }
  delay(now:number):number{return Math.max(0,this.next-now-17);}
}

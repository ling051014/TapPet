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
export function frameIntervalMs(idleMs: number, sleeping: boolean, busy: boolean, mode: RenderPerformance = 'auto'): number {
  return mode === 'smooth' || busy || idleMs < 3000 ? 0 : sleeping ? 100 : 50;
}

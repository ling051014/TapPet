import { dampedStep } from './motion';
import {getKeyboardLayout,type KeySpec,type KeyboardLayoutId} from './keyboardLayout';

/** 兩種渲染模式的腳掌分工使用同一個滑鼠活動時間窗。 */
export const PAW_MOUSE_ACTIVE_MS = 1200;
const PAW_SLOTS = ['left', 'right', 'hind'] as const;

export interface InteractionKeys {
  left: KeySpec | null;
  right: KeySpec | null;
  hind: KeySpec | null;
}

export interface InteractionState {
  hunting: number;
  sleepiness: number;
  headYaw: number;
  headPitch: number;
  eyeAlert: number;
  mouseSpeed: number;
  pressedKeys: number;
  hindActive: boolean;
  mouseAndKeyboard: boolean;
}

/**
 * 將原生鍵盤、滑鼠與撫摸訊號協調成貓咪的行為狀態。
 * 參考 chanke17/KuroCat 的 CatPhysics 狀態機，保留原有 TapPet 的外型及事件介面。
 * 不記錄輸入文字，只在記憶體中暫存目前按住的虛擬鍵碼。
 */
export class InteractionBehavior {
  private held = new Map<number, { spec: KeySpec; order: number }>();
  private nextOrder = 0;
  private assigned: InteractionKeys = { left: null, right: null, hind: null };
  private lastActivity = 0;
  private lastMouseMove = -100000;
  private lastMouseX = 0.5;
  private lastMouseY = 0.5;
  private lastMouseTime = -100000;
  private hasMouseSample = false;
  private lastKeyTime = -100000;
  private lastPetTime = -100000;
  private velocity = 0;
  private huntTarget = 0;
  private huntUntil = -100000;
  private hunting = 0;
  private sleepiness = 0;
  private yaw = 0;
  private pitch = 0;
  private yawSpeed = 0;
  private pitchSpeed = 0;
  private eyeAlert = 0;
  private lastKeyPoint = { x: 0.5, y: 0.7 };
  private combo = false;
  private sleepAfterMs = 28_000;

  setSleepDelay(seconds: number): void {
    this.sleepAfterMs = seconds === 0 ? Infinity : Math.max(10, Math.min(600, Number.isFinite(seconds) ? seconds : 28)) * 1000;
  }

  begin(now: number): void {
    this.lastActivity = now;
  }

  keyDown(vk: number, spec: KeySpec, now: number, logicalX: number, logicalY: number): void {
    if (!this.held.has(vk)) this.held.set(vk, { spec, order: ++this.nextOrder });
    this.lastKeyTime = now;
    this.lastKeyPoint = { x: logicalX, y: logicalY };
    this.lastActivity = now;
    this.sleepiness = 0;
    this.eyeAlert = Math.max(this.eyeAlert, 0.3);
  }

  hasHeldKey(vk:number):boolean{return this.held.has(vk);}
  hasHeldSpec(id:string):boolean{for(const k of this.held.values())if(k.spec.id===id)return true;return false;}

  keyUp(vk: number): void {
    const spec = this.held.get(vk)?.spec;
    this.held.delete(vk);
    // 同一鍵帽可能對應多個虛擬鍵碼，最後一個放開才解除腳掌綁定。
    if (spec && !this.hasHeldSpec(spec.id)) {
      for (const slot of PAW_SLOTS) if (this.assigned[slot]?.id === spec.id) this.assigned[slot] = null;
    }
  }

  mouseMove(nx: number, ny: number, now: number, logicalW: number, logicalH: number): boolean {
    const distance = Math.hypot((nx - this.lastMouseX) * logicalW, (ny - this.lastMouseY) * logicalH);
    const threshold = this.sleepiness > 0.35 ? 2.6 : 1.0;
    // 閒置再久也不可將微震視為新活動；忽略樣本時保留座標基準，讓慢速位移能累積。
    if (!Number.isFinite(nx)||!Number.isFinite(ny)||!Number.isFinite(distance)||!Number.isFinite(now)) return false;
    if (this.hasMouseSample && distance < threshold) return false;
    if (this.hasMouseSample && now>=this.lastMouseTime && now-this.lastMouseTime<10000) {
      const dt = Math.max(0.008, (now - this.lastMouseTime) / 1000);
      if (dt < 0.45) {
        const dx = (nx - this.lastMouseX) * logicalW;
        const dy = (ny - this.lastMouseY) * logicalH;
        const speed = Math.hypot(dx, dy) / dt;
        this.velocity = Math.max(this.velocity * 0.54, Math.min(1800, speed));
        // 短促甩動滑鼠也能觸發捕獵；慢速移動不會意外進入捕獵。
        if (speed > 210) {
          this.huntTarget = Math.max(this.huntTarget, Math.min(1, 0.50 + (speed - 210) / 510));
          this.huntUntil = now + 900;
        }
      }
    }
    this.hasMouseSample = true;
    this.lastMouseX = nx;
    this.lastMouseY = ny;
    this.lastMouseTime = now;
    this.lastMouseMove = now;
    this.lastActivity = now;
    this.sleepiness = 0;
    return true;
  }

  mouseClick(now: number): void {
    this.lastActivity = now;
    this.sleepiness = 0;
    this.eyeAlert = Math.max(this.eyeAlert, 0.27);
  }

  pet(now: number): void {
    this.lastPetTime = now;
    this.lastActivity = now;
    this.sleepiness = 0;
    this.huntTarget = 0;
    this.huntUntil = -100000;
  }

  reset(): void {
    this.held.clear();
    this.assigned = { left: null, right: null, hind: null };
    this.nextOrder = 0;
    this.huntTarget = 0;
    this.hunting = 0;
    this.combo = false;
  }

  /** 展示跳轉時重新建立匿名輸入時鐘，保留使用者的睡眠設定。 */
  resetTimeline(now:number):void{
    this.reset();this.nextOrder=0;this.lastActivity=now;this.lastMouseMove=this.lastMouseTime=this.lastKeyTime=this.lastPetTime=this.huntUntil=now-100000;
    this.hasMouseSample=false;this.lastMouseX=this.lastMouseY=.5;this.velocity=this.sleepiness=this.yaw=this.pitch=this.yawSpeed=this.pitchSpeed=this.eyeAlert=0;this.lastKeyPoint={x:.5,y:.7};
  }

  chooseKeys(mouseActive: boolean, orientation: 'cat' | 'viewer', layout: KeyboardLayoutId, excludedIds?: ReadonlySet<string>): InteractionKeys {
    if (this.held.size === 0) return { ...this.assigned };
    // 依首次按下順序處理尚未分配的鍵；已佔用的腳掌不因新鍵或滑鼠活動而交換。
    const pending = new Map<string, KeySpec>();
    for (const { spec } of [...this.held.values()].sort((a, b) => a.order - b.order)) {
      if (!excludedIds?.has(spec.id) && !pending.has(spec.id)) pending.set(spec.id, spec);
    }
    for (const slot of PAW_SLOTS) {
      const previous = this.assigned[slot];
      const current = previous ? pending.get(previous.id) ?? null : null;
      this.assigned[slot] = current;
      if (current) pending.delete(current.id);
    }
    const totalUnits = getKeyboardLayout(layout).totalUnits;
    for (const spec of pending.values()) {
      const center = spec.uStart + spec.uWidth * 0.5;
      const horizontal = orientation === 'cat' ? totalUnits - center : center;
      const preferred = horizontal > totalUnits * 0.54 ? 'right' : 'left';
      // 滑鼠只保留尚未被鍵盤佔用的左前爪，不得搶走正在按鍵的左前爪。
      const candidates: (keyof InteractionKeys)[] = mouseActive
        ? ['right', 'hind']
        : [preferred, preferred === 'left' ? 'right' : 'left', 'hind'];
      const free = candidates.find(slot => !this.assigned[slot]);
      if (free) this.assigned[free] = spec;
      // 腳掌不足時仍保留鍵帽按下狀態；有空位後按原始順序補位。
    }
    return { ...this.assigned };
  }

  update(
    dt: number,
    now: number,
    cursorX: number,
    cursorY: number,
    eyeOriginX: number,
    eyeOriginY: number,
    petEnergy: number,
    privacy: boolean,
    mouseDown: boolean,
    externalSleepiness?:number,
  ): InteractionState {
    const step = Math.min(0.2, Math.max(0.001, dt));
    const smooth = (rate: number): number => 1 - Math.exp(-rate * step);
    this.velocity *= Math.exp(-5.5 * step);
    const petting = petEnergy > 0.25 || now - this.lastPetTime < 300;
    if (privacy || petting) {
      this.huntTarget = 0;
      this.huntUntil = -100000;
    } else if (now > this.huntUntil) {
      this.huntTarget = Math.max(0, this.huntTarget - step * 0.88);
    }
    this.hunting += (this.huntTarget - this.hunting) * smooth(this.huntTarget > this.hunting ? 11 : 5.3);
    this.hunting = Math.max(0, Math.min(1, this.hunting));

    const idleMs = now - Math.max(this.lastActivity, this.lastKeyTime, this.lastMouseMove, this.lastPetTime);
    const sleepTarget = this.held.size === 0 && !mouseDown && !privacy && !petting && idleMs > this.sleepAfterMs
      ? Math.min(1, (idleMs - this.sleepAfterMs) / 2500)
      : 0;
    if(externalSleepiness===undefined)this.sleepiness += (sleepTarget - this.sleepiness) * smooth(sleepTarget > 0 ? 1.5 : 6.0);
    else this.sleepiness=externalSleepiness;

    const recentTyping = now - this.lastKeyTime < 650 || this.held.size > 0;
    const recentMouse = now - this.lastMouseMove < 1200;
    let gazeX = Math.max(-1, Math.min(1, (cursorX - eyeOriginX) * 1.65));
    let gazeY = Math.max(-1, Math.min(1, (cursorY - eyeOriginY) * 1.65));
    if (recentTyping && !recentMouse) {
      gazeX = Math.max(-0.95, Math.min(0.95, (this.lastKeyPoint.x - eyeOriginX) * 1.7));
      gazeY = Math.max(-0.4, Math.min(0.95, (this.lastKeyPoint.y - eyeOriginY) * 1.6));
    } else if (recentTyping && recentMouse) {
      const keyX = Math.max(-0.9, Math.min(0.9, (this.lastKeyPoint.x - eyeOriginX) * 1.7));
      gazeX = gazeX * 0.72 + keyX * 0.28;
      gazeY = gazeY * 0.72 + 0.25;
    }
    const targetYaw = this.sleepiness > 0.45 ? 0 : gazeX;
    const targetPitch = this.sleepiness > 0.45 ? this.sleepiness * 0.45 : gazeY;
    // 與參考實作相同的阻尼彈簧轉頭，捕獵時反應會更快。
    [this.yaw, this.yawSpeed] = dampedStep(this.yaw, this.yawSpeed, targetYaw, 78 + this.hunting * 80, 12, step, 1);
    [this.pitch, this.pitchSpeed] = dampedStep(this.pitch, this.pitchSpeed, targetPitch, 78 + this.hunting * 80, 12, step, 1);
    this.eyeAlert += (0 - this.eyeAlert) * smooth(4.2);
    this.combo = this.held.size > 0 && (recentMouse || mouseDown);
    return this.snapshot();
  }

  snapshot(): InteractionState {
    return {
      hunting: this.hunting,
      sleepiness: this.sleepiness,
      headYaw: this.yaw,
      headPitch: this.pitch,
      eyeAlert: this.eyeAlert,
      mouseSpeed: this.velocity,
      pressedKeys: this.held.size,
      hindActive: this.held.size >= 3 || (this.combo && this.held.size >= 2),
      mouseAndKeyboard: this.combo,
    };
  }
}

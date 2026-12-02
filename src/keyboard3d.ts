import {keyboardCometLevel,normalizeKeyboardColors,keyboardColorsEqual,keyboardCapColor,isKeyboardAccentKey,isKeyboardBreathing,keyboardBreathingLevel,keyboardRainbowColor,KEYCAP_RGB_WALL_LOW,KEYCAP_RGB_WALL_HIGH,KEYCAP_TOP_LIGHT,KEYCAP_EDGE_LIGHT,KEYCAP_EDGE_DARK,mouseTheme,keyboardLegendColor,shadeKeyboardColor,type KeyboardColors} from './keyboardColors';
import * as THREE from 'three';
import {
  getKeyboardLayout,
  resolveKeyByVk,
  type KeyboardLayoutId,
  type KeySpec,
} from './keyboardLayout';
import type { KeyboardOrientation } from './catEngine';

export class Spring1D {
  public x: number;
  public v = 0;
  public hz: number;
  public damping: number;

  constructor(x = 0, hz = 2, damping = 0.7) {
    this.x = x;
    this.hz = hz;
    this.damping = damping;
  }

  public step(target: number, dt: number): number {
    const w = 2 * Math.PI * this.hz;
    const n = Math.max(1, Math.ceil(dt * 240));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      this.v += (w * w * (target - this.x) - 2 * this.damping * w * this.v) * h;
      this.x += this.v * h;
    }
    return this.x;
  }

  public kick(v: number): void {
    this.v += v;
  }

  public set(x: number): void {
    this.x = x;
    this.v = 0;
  }
}

export class Spring3D {
  public x: THREE.Vector3;
  public v = new THREE.Vector3();
  public hz: number;
  public damping: number;

  constructor(x: THREE.Vector3, hz = 3.2, damping = 0.78) {
    this.x = x.clone();
    this.hz = hz;
    this.damping = damping;
  }

  public step(target: THREE.Vector3, dt: number): THREE.Vector3 {
    const w = 2 * Math.PI * this.hz;
    const n = Math.max(1, Math.ceil(dt * 240));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      this.v.x += (w * w * (target.x - this.x.x) - 2 * this.damping * w * this.v.x) * h;
      this.v.y += (w * w * (target.y - this.x.y) - 2 * this.damping * w * this.v.y) * h;
      this.v.z += (w * w * (target.z - this.x.z) - 2 * this.damping * w * this.v.z) * h;
      this.x.x += this.v.x * h;
      this.x.y += this.v.y * h;
      this.x.z += this.v.z * h;
    }
    return this.x;
  }
}

export const approach = (rate: number, dt: number): number => 1 - Math.exp(-rate * dt);
export const clamp = (v: number, a: number, b: number): number => Math.max(a, Math.min(b, v));
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smoothstep = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Dynamic variable-radius 3D tube rebuilt cleanly in place each frame (zero GC churn). */
export class TaperTube3D {
  public readonly mesh: THREE.Mesh;
  private readonly n: number;
  private readonly m: number;
  private readonly pts: THREE.Vector3[];
  private readonly T = new THREE.Vector3();
  private readonly N = new THREE.Vector3();
  private readonly B = new THREE.Vector3();
  private readonly tmp = new THREE.Vector3();

  constructor(segments: number, radial: number, material: THREE.Material, renderOrder = 0) {
    this.n = segments;
    this.m = radial;
    const geo = new THREE.BufferGeometry();
    const count = (segments + 1) * radial;
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    geo.setAttribute(
      'along',
      new THREE.BufferAttribute(
        Float32Array.from({ length: count }, (_, k) => Math.floor(k / radial) / segments),
        1,
      ),
    );
    const index: number[] = [];
    for (let i = 0; i < segments; i++) {
      for (let j = 0; j < radial; j++) {
        const a = i * radial + j;
        const b = i * radial + ((j + 1) % radial);
        const c = a + radial;
        const d = b + radial;
        index.push(a, b, c, b, d, c);
      }
    }
    geo.setIndex(index);
    this.mesh = new THREE.Mesh(geo, material);
    this.mesh.renderOrder = renderOrder;
    this.mesh.frustumCulled = false;
    this.pts = Array.from({ length: segments + 1 }, () => new THREE.Vector3());
  }

  public update(
    point: (t: number, out: THREE.Vector3) => void,
    radius: (t: number) => number,
    grow: number | ((t: number) => number) = 0,
  ): void {
    const { n, m, pts, T, N, B, tmp } = this;
    for (let i = 0; i <= n; i++) point(i / n, pts[i]);
    const pos = this.mesh.geometry.attributes.position.array as Float32Array;
    const nrm = this.mesh.geometry.attributes.normal.array as Float32Array;
    for (let i = 0; i <= n; i++) {
      T.subVectors(pts[Math.min(n, i + 1)], pts[Math.max(0, i - 1)]).normalize();
      if (i === 0) {
        tmp.set(0, 1, 0);
        if (Math.abs(T.dot(tmp)) > 0.9) tmp.set(1, 0, 0);
        N.crossVectors(T, tmp).normalize();
      } else {
        B.crossVectors(N, T);
        N.crossVectors(T, B).normalize();
      }
      B.crossVectors(T, N).normalize();
      const gVal = typeof grow === 'function' ? grow(i / n) : grow;
      const r = Math.max(0.0008, radius(i / n) + gVal);
      for (let j = 0; j < m; j++) {
        const a = (j / m) * Math.PI * 2;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        const c = ca * r;
        const s = sa * r;
        const k = (i * m + j) * 3;
        pos[k] = pts[i].x + N.x * c + B.x * s;
        pos[k + 1] = pts[i].y + N.y * c + B.y * s;
        pos[k + 2] = pts[i].z + N.z * c + B.z * s;
        nrm[k] = N.x * ca + B.x * sa;
        nrm[k + 1] = N.y * ca + B.y * sa;
        nrm[k + 2] = N.z * ca + B.z * sa;
      }
    }
    this.mesh.geometry.attributes.position.needsUpdate = true;
    this.mesh.geometry.attributes.normal.needsUpdate = true;
    this.mesh.geometry.computeBoundingSphere();
  }
}

interface KeyEntry3D {
  spec: KeySpec;
  holder: THREE.Group;
  topMat: THREE.MeshBasicMaterial;
  baseColor: THREE.Color;
  x: number;
  z: number;
  down: boolean;
  depth: number;
  glow: number;
  idleMap: THREE.CanvasTexture;
  pressedMap: THREE.CanvasTexture;
  batchIndex:number;
  batchActive:boolean;
  batchDepth:number;
  breatheGlowMat?: THREE.MeshBasicMaterial;
  breatheGlowMesh?: THREE.Mesh;
}

const legendTextureCache = new Map<string, THREE.CanvasTexture>();

function makeKeyLegendTexture(label:string,color:string,rotated180:boolean,aspect=1,legendColor=keyboardLegendColor(color)):THREE.CanvasTexture{

  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = color;
  g.fillRect(0, 0, 128, 128);

  // 直接採用 2.5D 頂面斜向光影及清晰邊緣；不加全表面霧化、金屬反光或額外 draw call。
  const grad=g.createLinearGradient(0,0,128,128);
  for(const [at,paint] of KEYCAP_TOP_LIGHT)grad.addColorStop(at,paint);
  g.fillStyle=grad;g.fillRect(0,0,128,128);
  g.fillStyle=KEYCAP_EDGE_LIGHT;g.fillRect(5,1,118,4);
  g.fillStyle=KEYCAP_EDGE_DARK;g.fillRect(5,123,118,4);
  g.fillStyle='rgba(255,255,255,.26)';g.fillRect(1,5,2,118);

  if (label) {
    g.save();
    g.translate(64, 64);
    if(rotated180)g.rotate(Math.PI);
    // 正方形圖集映射至長形或直向鍵帽時反向補償字元比例，避免字型被拉寬或拉高。
    const ratio=Math.max(.01,aspect);
    g.scale(Math.min(1,1/ratio),Math.min(1,ratio));
    const fontSize = label.length >= 4 ? 32 : label.length === 3 ? 38 : label.length === 2 ? 46 : 56;
    g.font = `600 ${fontSize}px "Segoe UI", system-ui, sans-serif`;
    const measured=g.measureText(label).width;
    g.font=`600 ${fontSize*Math.min(1,92/Math.max(1,measured))}px "Segoe UI", system-ui, sans-serif`;
    g.fillStyle = legendColor;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(label, 0, 2);
    g.restore();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSoftShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(128, 128, 22, 128, 128, 122);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.44)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.20)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 與原本四面梯形鍵帽共用相同截面及斜度；四個側壁的窄環帶，沒有頂蓋、底蓋或水平面。
const KEYCAP_TOP_RATIO=.80;
const KEYBOARD_CHASSIS_HEIGHT=.058;
function makeKeycapRgbSidewall():THREE.CylinderGeometry{
  const low=KEYCAP_RGB_WALL_LOW,high=KEYCAP_RGB_WALL_HIGH;
  // 微小外移避免與原側壁重合閃爍，仍緊貼鍵帽而非擴張成底板光暈。
  const radius=(height:number)=>Math.SQRT1_2*(1-(1-KEYCAP_TOP_RATIO)*height)+.002;
  const geo=new THREE.CylinderGeometry(radius(high),radius(low),high-low,4,1,true);
  geo.rotateY(Math.PI/4);
  geo.translate(0,(low+high)/2,0);
  return geo;
}

function makeMouseLabelTexture(char: 'L' | 'R', rotated180: boolean): THREE.CanvasTexture {
  const key = `mouse:${char}:${rotated180 ? 1 : 0}`;
  const hit = legendTextureCache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d')!;
  g.save();
  g.translate(32, 32);
  if (rotated180) g.rotate(Math.PI);
  g.font = '800 36px "Segoe UI", system-ui, sans-serif';
  g.fillStyle = 'rgba(42, 46, 56, 0.56)';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(char, 0, 2);
  g.restore();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  legendTextureCache.set(key, tex);
  return tex;
}

/** 同一個 unlit 批次材質內，依四個實體側面與高度重現 2.5D 的側壁明暗。 */
function applyDeskRelief(material:THREE.MeshBasicMaterial,kind:'cap'|'chassis',height=1,base=0):THREE.MeshBasicMaterial{
  material.toneMapped=false;
  material.onBeforeCompile=shader=>{
    shader.vertexShader='varying vec3 vDeskRelief;\n'+shader.vertexShader;
    shader.vertexShader=shader.vertexShader.replace('#include <begin_vertex>',
      '#include <begin_vertex>\nvDeskRelief=vec3(normal.x,normal.z,clamp((position.y-('+base.toFixed(6)+'))/'+Math.max(.00001,height).toFixed(6)+',0.0,1.0));');
    shader.fragmentShader='varying vec3 vDeskRelief;\n'+shader.fragmentShader;
    const relief=kind==='cap'
      ? 'float left=max(0.0,-vDeskRelief.x); float right=max(0.0,vDeskRelief.x); float front=max(0.0,vDeskRelief.y); rgb=mix(rgb,vec3(1.0),left*0.20); rgb=mix(rgb,vec3(0.09,0.10,0.12),right*0.22+front*mix(0.37,0.10,vDeskRelief.z));'
      : 'float side=clamp(abs(vDeskRelief.x)+abs(vDeskRelief.y),0.0,1.0); rgb*=mix(1.0,mix(0.68,1.15,vDeskRelief.z),side);';
    shader.fragmentShader=shader.fragmentShader.replace('#include <color_fragment>',
      '#include <color_fragment>\nvec3 rgb=pow(max(diffuseColor.rgb,vec3(0.0)),vec3(1.0/2.2)); '+relief+' diffuseColor.rgb=pow(clamp(rgb,0.0,1.0),vec3(2.2));');
  };
  material.customProgramCacheKey=()=> 'tappet-desk-relief-v1:'+kind+':'+height+':'+base;
  return material;
}
function makeRoundedSlab(w: number, d: number, h: number, r: number, color: string, y: number): THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> {
  const s = new THREE.Shape();
  const x0 = -w / 2;
  const z0 = -d / 2;
  s.moveTo(x0 + r, z0);
  s.lineTo(x0 + w - r, z0);
  s.quadraticCurveTo(x0 + w, z0, x0 + w, z0 + r);
  s.lineTo(x0 + w, z0 + d - r);
  s.quadraticCurveTo(x0 + w, z0 + d, x0 + w - r, z0 + d);
  s.lineTo(x0 + r, z0 + d);
  s.quadraticCurveTo(x0, z0 + d, x0, z0 + d - r);
  s.lineTo(x0, z0 + r);
  s.quadraticCurveTo(x0, z0, x0 + r, z0);
  const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 6 });
  g.rotateX(Math.PI / 2);
  g.translate(0, y + h, 0);
  return new THREE.Mesh(g,applyDeskRelief(new THREE.MeshBasicMaterial({color}),'chassis',h,y));
}

/**
 * KuroCat's iconic clean desktop gear in real 3D:
 * - Slightly canted matte-charcoal mechanical keyboard (NO KeyCat white sticker halo!)
 * - Cordless oval split-plate L/R mini mouse with engraved L/R & dual-color highlight (NO mouse wire!)
 */
export class KeyboardAndMouse3D {
  public readonly boardGroup = new THREE.Group();
  public readonly mouseGroup = new THREE.Group();
  public readonly deskGroup = new THREE.Group();

  private readonly capGeo: THREE.CylinderGeometry;
  private keyboardColors=normalizeKeyboardColors();
  private chassis:THREE.Mesh<THREE.BufferGeometry,THREE.MeshBasicMaterial>[]=[];
  private keyHitColor=new THREE.Color(this.keyboardColors.pressed);
  private readonly sideBaseMat = new THREE.MeshBasicMaterial({ color: '#dad7cd' });
  private readonly sidePressedMat = new THREE.MeshBasicMaterial({ color: '#5694e8' });
  private readonly sideOrangeMat = new THREE.MeshBasicMaterial({ color: '#c4741a' });
  private readonly capBottomMat = new THREE.MeshBasicMaterial({ color: '#1b1c20' });
  private readonly shadowTex = makeSoftShadowTexture();
  private breathingElapsed=0;
  private capBatches:THREE.InstancedMesh[]=[];
  private atlas:THREE.CanvasTexture|null=null;
  private atlasRects:THREE.InstancedBufferAttribute|null=null;
  private rgbBatch:THREE.InstancedMesh|null=null;
  private rgbBatchMat:THREE.MeshBasicMaterial|null=null;
  private readonly batchMatrix=new THREE.Matrix4();
  private readonly batchColor=new THREE.Color();
  private readonly batchWheelColor=new THREE.Color();
  private readonly batchWheelHit=new THREE.Color();
  private readonly batchWheelRgb=new THREE.Color();
  private shadowMesh:THREE.Mesh<THREE.BufferGeometry,THREE.MeshBasicMaterial>|null=null;
  private readonly sharedRgbGeo=makeKeycapRgbSidewall();

  private keys = new Map<string, KeyEntry3D>();
  private layoutId: KeyboardLayoutId = 'laptop';
  private orientation: KeyboardOrientation = 'cat';
  private mouseColors=mouseTheme(this.keyboardColors);
  private boardH = KEYBOARD_CHASSIS_HEIGHT;
  private capH = 0.056;
  private boardWidth = 2.4;
  private boardDepth=.9;

  // Cordless 3D KuroCat Mini Mouse
  private readonly mouseShape = new THREE.Group();
  private readonly mouseBodyMat: THREE.MeshBasicMaterial;
  private readonly mouseDomeGeo: THREE.SphereGeometry;
  private readonly mouseSkirtMat: THREE.MeshBasicMaterial;
  private readonly mouseSeamMat: THREE.MeshBasicMaterial;
  private readonly mouseRgbMat: THREE.MeshBasicMaterial;
  private readonly mouseRgbMesh: THREE.Mesh;
  private readonly leftBtnMat: THREE.MeshBasicMaterial;
  private readonly rightBtnMat: THREE.MeshBasicMaterial;
  private readonly wheelMat: THREE.MeshBasicMaterial;
  private readonly mouseLabelLMat: THREE.MeshBasicMaterial;
  private readonly mouseLabelRMat: THREE.MeshBasicMaterial;
  private readonly mouseHome = new THREE.Vector3(-1.32, 0.015, 1.04);
  private readonly mouseOffset = new THREE.Vector3();
  private readonly mouseTarget = new THREE.Vector3();
  private readonly mouseFollow = new Spring3D(new THREE.Vector3(), 5.5, 0.78);
  private leftPress = 0;
  private rightPress = 0;
  private wheelGlow = 0;

  private privacyPlate: THREE.Mesh | null = null;
  private privacyMat: THREE.MeshBasicMaterial | null = null;

  constructor(scene: THREE.Scene) {
    this.capGeo = new THREE.CylinderGeometry(Math.SQRT1_2 * KEYCAP_TOP_RATIO, Math.SQRT1_2, 1, 4, 1);
    this.capGeo.rotateY(Math.PI / 4);
    this.capGeo.translate(0,0.5,0);
    // 四邊形 CylinderGeometry 的原始頂面 UV 是菱形；旋轉模型不會同步旋轉 UV。
    // 用旋轉後的 X/Z 實體角點映射整個正方形頂面，文字與鍵帽邊緣對齊。
    // 只修正頂面，保留原側壁、底面、RGB 光帶、幾何與 InstancedMesh。
    const pos=this.capGeo.attributes.position,uv=this.capGeo.attributes.uv,index=this.capGeo.index!;
    for(const group of this.capGeo.groups){
      if(group.materialIndex!==1)continue;
      for(let i=group.start;i<group.start+group.count;i++){
        const v=index.getX(i);
        uv.setXY(v,.5+pos.getX(v)/KEYCAP_TOP_RATIO,.5-pos.getZ(v)/KEYCAP_TOP_RATIO);
      }
    }
    uv.needsUpdate=true;

    // Subtle playful KuroCat keyboard tilt matching original catEngine.ts
    this.boardGroup.position.set(0.24, 0.015, 1.08);
    this.boardGroup.rotation.set(0.06, -0.042, 0);
    this.deskGroup.add(this.boardGroup);

    // Build Cordless KuroCat Oval Split-Plate Mini Mouse (ZERO cord, ZERO white KeyCat outline!)
    this.mouseGroup.position.copy(this.mouseHome);
    this.mouseShape.rotation.y = -0.10;
    this.mouseGroup.add(this.mouseShape);

    const MW = 0.165;
    const MH = 0.098;
    const ML = 0.228;
    const domeGeo = new THREE.SphereGeometry(1, 40, 24, 0, Math.PI * 2, 0, Math.PI / 2);
    this.mouseDomeGeo=domeGeo;
    const q = domeGeo.attributes.position;
    const colors: number[] = [];
    const topC = new THREE.Color('#f7f7f2');
    const sideC = new THREE.Color('#cbc8be');
    const c = new THREE.Color();
    for (let i = 0; i < q.count; i++) {
      const x = q.getX(i);
      const y = q.getY(i);
      const z = q.getZ(i);
      q.setXYZ(i, x * (1 - 0.07 * z), y * (1 - 0.12 * z), z);
      c.copy(sideC).lerp(topC, smoothstep(0.08, 0.76, y));
      colors.push(c.r, c.g, c.b);
    }
    domeGeo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));

    // Soft grounded desk shadow under mouse
    const mouseShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(MW * 3.1, ML * 2.8),
      new THREE.MeshBasicMaterial({ map: this.shadowTex, transparent: true, depthWrite: false, opacity: 0.78 }),
    );
    mouseShadow.rotation.x = -Math.PI / 2;
    mouseShadow.position.set(0, 0.002, 0.012);

    // Subtle dark recessed lower skirt (gives real floating desk height without cartoon white halo)
    this.mouseSkirtMat=new THREE.MeshBasicMaterial({color:'#b7b5ac'});
    const baseSkirt = new THREE.Mesh(
      new THREE.CylinderGeometry(MW * 0.96, MW * 0.92, 0.018, 32),
      this.mouseSkirtMat,
    );
    // 與鼠殼下裙共享橢圓截面；不覆蓋頂殼或底板。
    this.mouseRgbMat=new THREE.MeshBasicMaterial({color:'#ffffff',transparent:true,opacity:0,depthWrite:false,side:THREE.FrontSide});
    this.mouseRgbMesh=new THREE.Mesh(new THREE.CylinderGeometry(MW*.951,MW*.940,.006,48,1,true),this.mouseRgbMat);
    this.mouseRgbMesh.scale.set(1,1,ML/MW);
    this.mouseRgbMesh.position.y=.008;
    this.mouseRgbMesh.visible=false;
    baseSkirt.scale.set(1, 1, ML / MW);
    baseSkirt.position.y = 0.008;

    this.mouseBodyMat = new THREE.MeshBasicMaterial({ vertexColors: true, color: '#ffffff' });
    const dome = new THREE.Mesh(domeGeo, this.mouseBodyMat);
    dome.scale.set(MW, MH, ML);
    dome.position.y = 0.012;

    const onTop = (x: number, z: number) =>
      0.012 +
      MH *
        (1 - (0.12 * z) / ML) *
        Math.sqrt(Math.max(0, 1 - (x / (MW * (1 - (0.07 * z) / ML))) ** 2 - (z / ML) ** 2));

    // Crisp horizontal palm-to-button seam + vertical L|R split seam (KuroCat signature mouse look!)
    const seamMat = this.mouseSeamMat=new THREE.MeshBasicMaterial({ color: '#8e9099', depthTest: true });
    const vSeam = new TaperTube3D(14, 4, seamMat, 6);
    vSeam.update(
      (t, out) => {
        const z = mix(-0.01, ML * 0.95, t);
        out.set(0, onTop(0, z) + 0.003, z);
      },
      () => 0.0038,
    );
    const hSeam = new TaperTube3D(16, 4, seamMat, 6);
    hSeam.update(
      (t, out) => {
        const x = mix(-MW * 0.94, MW * 0.94, t);
        const z = -0.01 + 0.012 * Math.cos(Math.PI * (t - 0.5));
        out.set(x, onTop(x, z) + 0.003, z);
      },
      () => 0.0036,
    );

    this.wheelMat = new THREE.MeshBasicMaterial({ color: '#555966', depthTest: true });
    const wheel = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), this.wheelMat);
    wheel.scale.set(0.016, 0.013, 0.036);
    wheel.position.set(0, onTop(0, ML * 0.44) + 0.005, ML * 0.44);
    wheel.renderOrder = 7;

    // Curved surface-hugging LMB (+X in cat-facing) & RMB (-X in cat-facing) highlight plates
    const makeBtnPatch = (sideSign: -1 | 1) => {
      const geo = new THREE.PlaneGeometry(1, 1, 10, 10);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const u = pos.getX(i) + 0.5; // 0..1 from center to outer edge
        const v = pos.getY(i) + 0.5; // 0..1 from middle seam to front tip
        const ang = (1 - v) * (Math.PI * 0.46);
        const rad = 0.08 + u * 0.85;
        const x = sideSign * Math.max(0.010, Math.cos(ang) * rad * MW * 0.92);
        const z = Math.max(0.004, Math.sin(ang) * rad * ML * 0.92);
        pos.setXYZ(i, x, onTop(x, z) + 0.004, z);
      }
      geo.computeVertexNormals();
      return geo;
    };

    this.leftBtnMat = new THREE.MeshBasicMaterial({
      color: '#d4f044',
      transparent: true,
      opacity: 0,
      depthTest: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const leftBtn = new THREE.Mesh(makeBtnPatch(1), this.leftBtnMat);
    leftBtn.renderOrder = 5;

    this.rightBtnMat = new THREE.MeshBasicMaterial({
      color: '#ff7b3b',
      transparent: true,
      opacity: 0,
      depthTest: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const rightBtn = new THREE.Mesh(makeBtnPatch(-1), this.rightBtnMat);
    rightBtn.renderOrder = 5;

    // Subtle L & R micro-labels on mouse buttons
    this.mouseLabelLMat = new THREE.MeshBasicMaterial({
      map: makeMouseLabelTexture('L', true),
      transparent: true,
      depthTest: true,
      depthWrite: false,
    });
    this.mouseLabelRMat = new THREE.MeshBasicMaterial({
      map: makeMouseLabelTexture('R', true),
      transparent: true,
      depthTest: true,
      depthWrite: false,
    });
    const lblGeo = new THREE.PlaneGeometry(0.068, 0.068);
    lblGeo.rotateX(-Math.PI / 2);
    const lblL = new THREE.Mesh(lblGeo, this.mouseLabelLMat);
    lblL.position.set(MW * 0.42, onTop(MW * 0.42, ML * 0.48) + 0.009, ML * 0.48);
    lblL.renderOrder = 8;
    const lblR = new THREE.Mesh(lblGeo, this.mouseLabelRMat);
    lblR.position.set(-MW * 0.42, onTop(-MW * 0.42, ML * 0.48) + 0.009, ML * 0.48);
    lblR.renderOrder = 8;

    this.mouseShape.add(
      mouseShadow,
      baseSkirt,
      this.mouseRgbMesh,
      dome,
      leftBtn,
      rightBtn,
      vSeam.mesh,
      hSeam.mesh,
      wheel,
      lblL,
      lblR,
    );
    this.deskGroup.add(this.mouseGroup);

    scene.add(this.deskGroup);
    this.rebuildBoard('laptop', 'cat');
  }

  private applyMouseTheme():void{
    const colors=this.mouseColors=mouseTheme(this.keyboardColors);
    const pos=this.mouseDomeGeo.attributes.position;
    const rgb=this.mouseDomeGeo.attributes.color;
    const top=new THREE.Color(colors.top3d),side=new THREE.Color(colors.side3d),out=new THREE.Color();
    for(let i=0;i<pos.count;i++){
      const y=pos.getY(i)/(1-.12*pos.getZ(i));
      out.copy(side).lerp(top,smoothstep(.08,.76,y));
      rgb.setXYZ(i,out.r,out.g,out.b);
    }
    rgb.needsUpdate=true;
    this.mouseBodyMat.color.set('#ffffff');
    this.mouseSkirtMat.color.set(colors.skirt3d);
    this.mouseSeamMat.color.set(colors.seam);
    this.leftBtnMat.color.set(colors.left);
    this.rightBtnMat.color.set(colors.right);
    this.wheelMat.color.set(colors.wheel3d);
    this.mouseRgbMesh.visible=colors.rgb;
    if(!colors.rgb)this.mouseRgbMat.opacity=0;
  }

  public setKeyboardColors(value:Partial<KeyboardColors>):void{
    const next=normalizeKeyboardColors(value);if(keyboardColorsEqual(this.keyboardColors,next))return;
    this.keyboardColors=next;this.breathingElapsed=0;this.applyKeyboardColors(true);
  }
  private applyKeyboardColors(replaceTextures:boolean):void{
    const colors=this.keyboardColors;
    this.applyMouseTheme();
    this.chassis.forEach((mesh,i)=>mesh.material.color.set([colors.shell,shadeKeyboardColor(colors.shell,1.16),shadeKeyboardColor(colors.shell,.86)][i]));
    this.sideBaseMat.color.set(shadeKeyboardColor(colors.key,.8));this.sidePressedMat.color.set(shadeKeyboardColor(colors.pressed,.8));this.sideOrangeMat.color.set(shadeKeyboardColor(colors.accent,.8));this.capBottomMat.color.set(shadeKeyboardColor(colors.shell,.68));this.keyHitColor.set(colors.pressed);
    if(replaceTextures)for(const k of this.keys.values()){
      const label=k.spec.id==='space'?'':k.spec.id==='esc'?'Esc':k.spec.label;
      k.idleMap.dispose();k.pressedMap.dispose();
      const size=k.holder.children[0].scale,aspect=size.x/size.z;
      k.idleMap=makeKeyLegendTexture(label,keyboardCapColor(colors,k.spec.id),this.orientation==='cat',aspect);
      k.pressedMap=makeKeyLegendTexture(label,colors.pressed,this.orientation==='cat',aspect,keyboardLegendColor(isKeyboardBreathing(colors)?colors.key:colors.pressed));
      k.topMat.map=k.down?k.pressedMap:k.idleMap;k.topMat.needsUpdate=true;
      k.breatheGlowMat?.color.set(colors.accent);
    }
    if(replaceTextures)this.rebuildKeyBatches();
  }
  public setStyle(style: '3d' | '2d'): void {
    const is3D = style === '3d';
    this.mouseBodyMat.vertexColors = is3D;
    this.mouseBodyMat.color.set(is3D?'#ffffff':this.mouseColors.top3d);
    this.mouseBodyMat.needsUpdate = true;
  }

  public rebuildBoard(layoutId: KeyboardLayoutId, orientation: KeyboardOrientation): void {
    if(this.keys.size&&this.layoutId===layoutId&&this.orientation===orientation)return;
    this.disposeKeyBatches();
    if(this.shadowMesh){this.shadowMesh.geometry.dispose();this.shadowMesh.material.dispose();this.shadowMesh=null;}
    if(this.privacyPlate)this.privacyPlate.geometry.dispose();
    if(this.privacyMat){this.privacyMat.map?.dispose();this.privacyMat.dispose();}
    this.privacyPlate=null;this.privacyMat=null;
    this.layoutId = layoutId;
    this.orientation = orientation;
    for(const key of this.keys.values()){
      key.idleMap.dispose();key.pressedMap.dispose();key.topMat.dispose();
      key.breatheGlowMat?.dispose();
    }
    this.keys.clear();for(const mesh of this.chassis){mesh.geometry.dispose();mesh.material.dispose();}this.chassis=[];
    while (this.boardGroup.children.length > 0) {
      this.boardGroup.remove(this.boardGroup.children[0]);
    }

    const layout = getKeyboardLayout(layoutId);
    const is108 = layoutId === '108';
    const isCatFacing = orientation === 'cat';

    // Sync mouse orientation (180° cat-facing vs 0° viewer-facing)
    this.mouseShape.rotation.y = isCatFacing ? -0.10 : Math.PI - 0.10;
    this.mouseLabelLMat.map = makeMouseLabelTexture('L', isCatFacing);
    this.mouseLabelRMat.map = makeMouseLabelTexture('R', isCatFacing);
    this.mouseLabelLMat.needsUpdate = true;
    this.mouseLabelRMat.needsUpdate = true;

    const U = is108 ? 0.122 : 0.132;
    const CAP = U * 0.87;
    const W = layout.totalUnits * U + 0.14;
    const D = layout.totalRows * U + 0.14;
    this.boardWidth=W;this.boardDepth=D;
    // 底座減薄 48.2%，鍵帽高度及按壓行程保持不變。
    this.boardH=KEYBOARD_CHASSIS_HEIGHT;
    this.capH = is108 ? 0.048 : 0.042;

    this.boardGroup.position.set(is108 ? 0.24 : 0.24, 0.015, 1.08);
    this.mouseHome.set(is108 ? -1.46 : -1.30, 0.015, 0.96);

    // Soft grounded desk shadow under keyboard (replaces KeyCat white sticker halo!)
    const kbShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(W * 1.18, D * 1.38),
      new THREE.MeshBasicMaterial({ map: this.shadowTex, transparent: true, depthWrite: false, opacity: 0.72 }),
    );
    this.shadowMesh=kbShadow;
    kbShadow.rotation.x = -Math.PI / 2;
    kbShadow.position.set(0, 0.002, 0.025);

    // Sleek matte dark-graphite anodized chassis + subtle upper chamfer edge (ZERO white sticker halo!)
    const baseChassis = makeRoundedSlab(W, D, this.boardH, 0.068, '#202229', 0);
    const topBezel = makeRoundedSlab(W - 0.014, D - 0.014, 0.014, 0.060, '#2c2f38', this.boardH - 0.008);
    const plate = makeRoundedSlab(W - 0.062, D - 0.062, 0.008, 0.044, '#181a20', this.boardH + 0.004);
    this.boardGroup.add(kbShadow, baseChassis, topBezel, plate);
    this.chassis=[baseChassis,topBezel,plate];

    const baseColors = {
      base: new THREE.Color('#ffffff'),
      orange: new THREE.Color('#ffffff'),
    };

    for (const spec of layout.keys) {
      const rY = spec.rowY ?? spec.row;
      const rSpan = spec.rowSpan ?? 1;
      const uCenter = spec.uStart + spec.uWidth * 0.5;
      const rCenter = rY + rSpan * 0.5;

      const screenU = isCatFacing ? layout.totalUnits - uCenter : uCenter;
      const screenR = isCatFacing ? layout.totalRows - rCenter : rCenter;

      const x = (screenU - layout.totalUnits * 0.5) * U;
      const z = (screenR - layout.totalRows * 0.5) * U;
      const accent = isKeyboardAccentKey(spec.id) ? 'orange' : 'base';

      const capWidth=Math.max(is108 ? .06 : .025,spec.uWidth*U-(U-CAP));
      const capDepth=Math.max(is108 ? .06 : .025,rSpan*U-(U-CAP));
      const aspect=capWidth/capDepth;
      const legendText=spec.id==='space'?'':spec.id==='esc'?'Esc':spec.label;
      const tex=makeKeyLegendTexture(legendText,keyboardCapColor(this.keyboardColors,spec.id),isCatFacing,aspect);
      const pressedMap=makeKeyLegendTexture(legendText,this.keyboardColors.pressed,isCatFacing,aspect,keyboardLegendColor(isKeyboardBreathing(this.keyboardColors)?this.keyboardColors.key:this.keyboardColors.pressed));
      const topMat = new THREE.MeshBasicMaterial({ map: tex, color: baseColors[accent].clone(),toneMapped:false });
      const sideMat =
        accent === 'orange' ? this.sideOrangeMat : this.sideBaseMat;

      const cap = new THREE.Mesh(this.capGeo, [sideMat, topMat, this.capBottomMat]);
      cap.scale.set(capWidth,this.capH,capDepth);

      const holder = new THREE.Group();
      holder.position.set(x, this.boardH + 0.008, z);
      holder.add(cap);
      let breatheGlowMat:THREE.MeshBasicMaterial|undefined;
      let breatheGlowMesh:THREE.Mesh|undefined;
      {
        breatheGlowMat=new THREE.MeshBasicMaterial({
          color:this.keyboardColors.accent,transparent:true,
          opacity:0,depthWrite:false,side:THREE.FrontSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1,
        });
        breatheGlowMesh=new THREE.Mesh(this.sharedRgbGeo,breatheGlowMat);
        breatheGlowMesh.scale.copy(cap.scale);
        breatheGlowMesh.visible=false;
        // 同一個 holder、同一份鍵帽縮放，側壁光帶隨鍵帽下沉，頂面保留不變。
        holder.add(breatheGlowMesh);
      }
      // 原 holder 保留鍵位座標與互動資料；畫面由批次網格呈現。
      holder.visible=false;
      this.boardGroup.add(holder);

      this.keys.set(spec.id, {
        spec,
        holder,
        topMat,
        baseColor: baseColors[accent],
        x,
        z,
        down: false,
        depth: 0,
        glow: 0, idleMap:tex, pressedMap, breatheGlowMat,breatheGlowMesh,
        batchIndex:this.keys.size,batchActive:false,batchDepth:NaN,
      });
    }

    // Privacy dark frosted shield over the 3D keyboard
    const pCanvas = document.createElement('canvas');
    pCanvas.width = 512;
    pCanvas.height = 160;
    const pg = pCanvas.getContext('2d')!;
    pg.fillStyle = 'rgba(15, 20, 32, 0.88)';
    pg.fillRect(0, 0, 512, 160);
    pg.strokeStyle = 'rgba(244, 114, 182, 0.65)';
    pg.lineWidth = 6;
    pg.strokeRect(6, 6, 500, 148);
    pg.font = 'bold 34px "Segoe UI", "Microsoft JhengHei", "PingFang TC", "Noto Sans CJK TC", sans-serif';
    pg.fillStyle = '#fbcfe8';
    pg.textAlign = 'center';
    pg.textBaseline = 'middle';
    pg.fillText('🔒 密碼防窺 · 已隱藏按鍵', 256, 80);
    const pTex = new THREE.CanvasTexture(pCanvas);
    pTex.colorSpace = THREE.SRGBColorSpace;
    this.privacyMat = new THREE.MeshBasicMaterial({
      map: pTex,
      transparent: true,
      opacity: 0,
      depthTest: false,
    });
    this.privacyPlate = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.08, D - 0.08), this.privacyMat);
    this.privacyPlate.rotation.x = -Math.PI / 2;
    this.privacyPlate.position.set(0, this.boardH + this.capH + 0.025, 0);
    this.privacyPlate.renderOrder = 30;
    this.privacyPlate.visible = false;
    this.boardGroup.add(this.privacyPlate);
    this.applyKeyboardColors(false);
    this.rebuildKeyBatches();
  }

  /** 參考上游 v5.1.0 InstancedMesh/atlas；保留 TW 原有鍵帽各面、色票及側壁 RGB。 */
  public dispose():void{
    this.disposeKeyBatches();
    for(const k of this.keys.values()){k.idleMap.dispose();k.pressedMap.dispose();k.topMat.dispose();k.breatheGlowMat?.dispose();}
    this.shadowTex.dispose();this.privacyMat?.map?.dispose();this.capGeo.dispose();this.sharedRgbGeo.dispose();
    this.keys.clear();
  }
  private disposeKeyBatches():void{
    for(const m of this.capBatches){
      this.boardGroup.remove(m);m.dispose();m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    this.capBatches=[];this.atlas?.dispose();this.atlas=null;this.atlasRects=null;
    this.rgbBatch=null;this.rgbBatchMat=null;
  }

  private faceGeometry(materialIndex:number):THREE.BufferGeometry{
    const g=this.capGeo.clone(),index=this.capGeo.index!;
    const selected:number[]=[];
    for(const group of this.capGeo.groups)if(group.materialIndex===materialIndex)
      for(let i=group.start;i<group.start+group.count;i++)selected.push(index.getX(i));
    g.clearGroups();g.setIndex(selected);return g;
  }

  private rebuildKeyBatches():void{
    this.disposeKeyBatches();
    const n=this.keys.size;if(!n)return;
    // 每格保留邊緣像素，關閉 mipmap 避免相鄰字元串色；保留 128px 字元解析度。
    const tile=132,cols=16,rows=Math.ceil(n*2/cols);
    const canvas=document.createElement('canvas');canvas.width=cols*tile;canvas.height=rows*tile;
    const ctx=canvas.getContext('2d')!;
    const rects=new Float32Array(n*4);
    for(const k of this.keys.values())for(let state=0;state<2;state++){
      const i=k.batchIndex*2+state,x=(i%cols)*tile,y=Math.floor(i/cols)*tile;
      const image=(state?k.pressedMap:k.idleMap).image as HTMLCanvasElement;
      ctx.drawImage(image,x,y,tile,tile);ctx.drawImage(image,x+2,y+2,128,128);
    }
    this.atlas=new THREE.CanvasTexture(canvas);
    this.atlas.colorSpace=THREE.SRGBColorSpace;
    this.atlas.generateMipmaps=false;this.atlas.minFilter=THREE.LinearFilter;
    this.atlasRects=new THREE.InstancedBufferAttribute(rects,4);
    this.atlasRects.setUsage(THREE.DynamicDrawUsage);
    const topGeo=this.faceGeometry(1);topGeo.setAttribute('instanceAtlasRect',this.atlasRects);
    const topMat=new THREE.MeshBasicMaterial({map:this.atlas,color:'#ffffff',toneMapped:false});
    topMat.onBeforeCompile=shader=>{
      shader.vertexShader='attribute vec4 instanceAtlasRect;\n'+shader.vertexShader;
      shader.vertexShader=shader.vertexShader.replace('#include <uv_vertex>',
        '#include <uv_vertex>\n#ifdef USE_MAP\nvMapUv=instanceAtlasRect.xy+vMapUv*instanceAtlasRect.zw;\n#endif');
    };
    topMat.customProgramCacheKey=()=> 'tw-keycap-atlas-v2';
    const batches:THREE.InstancedMesh[]=[
      new THREE.InstancedMesh(this.faceGeometry(0),applyDeskRelief(new THREE.MeshBasicMaterial({color:'#ffffff'}),'cap'),n),
      new THREE.InstancedMesh(topGeo,topMat,n),
      new THREE.InstancedMesh(this.faceGeometry(2),new THREE.MeshBasicMaterial({color:this.capBottomMat.color}),n),
    ];
    this.rgbBatchMat=new THREE.MeshBasicMaterial({color:'#ffffff',transparent:true,opacity:0,depthWrite:false,
      side:THREE.FrontSide,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
    this.rgbBatch=new THREE.InstancedMesh(this.sharedRgbGeo.clone(),this.rgbBatchMat,n);
    this.rgbBatch.visible=false;this.rgbBatch.renderOrder=1;batches.push(this.rgbBatch);
    for(const m of batches){m.frustumCulled=false;m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);this.boardGroup.add(m);}
    this.capBatches=batches;
    for(const k of this.keys.values()){
      k.batchDepth=NaN;this.syncKeyBatch(k,k.down||k.glow>.14,true);
      this.rgbBatch.setColorAt(k.batchIndex,this.batchColor.set(this.keyboardColors.accent));
    }
    for(const m of batches){m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true;}
    this.atlasRects.needsUpdate=true;
  }

  private syncKeyBatch(k:KeyEntry3D,active:boolean,force=false):void{
    if(!this.atlas||!this.atlasRects||!this.capBatches.length)return;
    const i=k.batchIndex,cap=k.holder.children[0] as THREE.Mesh;
    if(force||k.batchDepth!==k.depth){
      this.batchMatrix.makeScale(cap.scale.x,cap.scale.y,cap.scale.z);
      this.batchMatrix.setPosition(k.x,this.boardH+.008-k.depth,k.z);
      for(const m of this.capBatches){m.setMatrixAt(i,this.batchMatrix);m.instanceMatrix.needsUpdate=true;}
      k.batchDepth=k.depth;
    }
    if(force||k.batchActive!==active){
      const tile=132,cols=16,w=this.atlas.image.width,h=this.atlas.image.height;
      const j=i*2+(active?1:0),x=(j%cols)*tile,y=Math.floor(j/cols)*tile;
      this.atlasRects.setXYZW(i,(x+2)/w,1-(y+130)/h,128/w,128/h);
      this.atlasRects.needsUpdate=true;
      this.capBatches[0].setColorAt(i,active?this.sidePressedMat.color:isKeyboardAccentKey(k.spec.id)?this.sideOrangeMat.color:this.sideBaseMat.color);
      this.capBatches[0].instanceColor!.needsUpdate=true;
      k.batchActive=active;
    }
  }

  public getLayoutId(): KeyboardLayoutId {
    return this.layoutId;
  }

  public getOrientation(): KeyboardOrientation {
    return this.orientation;
  }

  public getBoardWidth(): number { return this.boardWidth; }
  /** 真實鍵盤底座與滑鼠移動包絡（不包含裝飾陰影），世界 X/Z 座標。 */
  public getHandoverDeskBounds(){
    this.boardGroup.updateWorldMatrix(true,false);
    const halfW=this.boardWidth*.53,halfD=this.boardDepth*.53;
    const corners=[-1,1].flatMap(x=>[-1,1].flatMap(z=>[0,this.boardH+this.capH].map(y=>new THREE.Vector3(x*halfW,y,z*halfD).applyMatrix4(this.boardGroup.matrixWorld))));
    const mouse=this.mouseHome.clone();this.deskGroup.updateWorldMatrix(true,false);mouse.applyMatrix4(this.deskGroup.matrixWorld);
    return {left:Math.min(mouse.x-.31,...corners.map(v=>v.x)),right:Math.max(mouse.x+.31,...corners.map(v=>v.x)),
      rear:Math.min(mouse.z-.32,...corners.map(v=>v.z)),front:Math.max(mouse.z+.32,...corners.map(v=>v.z))};
  }

  public getBoardFrontReference(){
    this.boardGroup.updateMatrix();
    const w=this.boardWidth*.5,z=this.boardDepth*.5,y=this.boardH;
    const point=(x:number,y:number)=>new THREE.Vector3(x,y,z).applyMatrix4(this.boardGroup.matrix);
    return {left:point(-w,y),right:point(w,y),bottom:point(0,0)};
  }

  public resetPreviewPose():void{
    for(const k of this.keys.values()){k.down=false;k.depth=k.glow=0;k.batchDepth=NaN;}
    this.mouseTarget.set(0,0,0);this.mouseOffset.set(0,0,0);
    this.mouseFollow.x.set(0,0,0);this.mouseFollow.v.set(0,0,0);
    this.leftPress=this.rightPress=this.wheelGlow=0;this.breathingElapsed=0;
  }

  public resolveKey(vk: number): KeyEntry3D | null {
    const spec = resolveKeyByVk(vk, this.layoutId);
    if (!spec) return null;
    return this.keys.get(spec.id) || null;
  }

  public getKeyById(id: string): KeyEntry3D | null {
    return this.keys.get(id) || null;
  }

  public setKeyDown(id: string, down: boolean): void {
    const k = this.keys.get(id);
    if (k) k.down = down;
  }

  public releaseAllKeys(): void {
    for (const k of this.keys.values()) k.down = false;
  }

  public keyTopWorld(id: string, out = new THREE.Vector3()): THREE.Vector3 {
    const k = this.keys.get(id);
    this.boardGroup.updateWorldMatrix(true,false);
    if (!k) return out.set(0.24, this.boardH + this.capH, 1.08);
    return out
      .set(k.x, this.boardH + 0.008 + this.capH - k.depth, k.z)
      .applyMatrix4(this.boardGroup.matrixWorld);
  }

  public isRightEdgeTailKey(id: string): boolean {
    const k = this.keys.get(id);
    if (!k) return false;
    return k.x >= this.boardWidth * 0.22;
  }

  public setMouseNormalized(nx: number, ny: number): void {
    this.mouseTarget.set((nx - 0.5) * 0.22, 0, (ny - 0.5) * 0.14);
  }

  public pulseScrollWheel(): void {
    this.wheelGlow = 1;
  }

  public mouseTopWorld(out = new THREE.Vector3()): THREE.Vector3 {
    this.mouseShape.updateWorldMatrix(true,false);
    return out.set(0, 0.115, -0.05).applyMatrix4(this.mouseShape.matrixWorld);
  }

  public update(
    dt: number,
    leftDown: boolean,
    rightDown: boolean,
    deskHopY: number,
    privacyAlpha: number,
    syncVisuals=true,
    virtualKey:string|null=null,cometPhase=0,cometStrength=0,
  ): void {
    this.deskGroup.position.y = deskHopY;
    const breathing=isKeyboardBreathing(this.keyboardColors);
    if(breathing)this.breathingElapsed+=dt;
    const breath=breathing?keyboardBreathingLevel(this.breathingElapsed):0;
    const comet=cometStrength>.003;
    const rgbVisible=(breathing||comet)&&privacyAlpha<=.02;
    if(syncVisuals&&this.rgbBatch)this.rgbBatch.visible=rgbVisible;
    if(syncVisuals&&this.rgbBatchMat)this.rgbBatchMat.opacity=comet?1:.25+.75*breath;
    const totalUnits=getKeyboardLayout(this.layoutId).totalUnits;

    for (const k of this.keys.values()) {
      const down=k.down||k.spec.id===virtualKey;
      // Settled non-RGB caps already match the GPU atlas and matrix.
      if(!breathing&&!comet&&!down&&k.depth===0&&k.glow===0&&k.batchDepth===0&&!k.batchActive&&!k.breatheGlowMesh?.visible)continue;
      const targetDepth = down ? 0.032 : 0;
      k.depth += (targetDepth - k.depth) * approach(down ? 62 : 24, dt);
      k.glow += ((down ? 1 : 0) - k.glow) * approach(down ? 44 : 6.5, dt);
      if(Math.abs(targetDepth-k.depth)<.00001)k.depth=targetDepth;
      if(!down&&k.glow<.0001)k.glow=0;
      if(!syncVisuals)continue;
      k.holder.position.y = this.boardH + 0.008 - k.depth;
      // Replace the actual surface color instead of multiplying the old tinted texture.
      const active=down||k.glow>.14;
      const map=active?k.pressedMap:k.idleMap;
      if(k.topMat.map!==map){k.topMat.map=map;k.topMat.needsUpdate=true;}
      const lit=breathing||comet;
      this.syncKeyBatch(k,active);
      if(k.breatheGlowMesh&&k.breatheGlowMat){
        k.breatheGlowMesh.visible=lit&&privacyAlpha<=.02;
        k.breatheGlowMat.opacity=.25+.75*breath;
        if(lit){
          const column=(k.spec.uStart+k.spec.uWidth*.5)/totalUnits;
          const level=keyboardCometLevel(column,cometPhase,cometStrength);
          k.breatheGlowMat.color.setStyle(keyboardRainbowColor(column,comet?cometPhase*8.4:this.breathingElapsed));
          if(comet)k.breatheGlowMat.color.multiplyScalar(Math.max(breath,level));
          if(rgbVisible)this.rgbBatch?.setColorAt(k.batchIndex,k.breatheGlowMat.color);
        }
      }
      const cap=k.holder.children[0] as THREE.Mesh<THREE.BufferGeometry,THREE.Material[]>;
      cap.material[0]=active?this.sidePressedMat:isKeyboardAccentKey(k.spec.id)?this.sideOrangeMat:this.sideBaseMat;
    }

    if(syncVisuals&&rgbVisible&&this.rgbBatch?.instanceColor)this.rgbBatch.instanceColor.needsUpdate=true;
    if (this.privacyPlate && this.privacyMat) {
      this.privacyPlate.visible = privacyAlpha > 0.02;
      this.privacyMat.opacity = privacyAlpha;
    }

    this.mouseTarget.multiplyScalar(1 - approach(1.6, dt));
    this.mouseOffset.copy(this.mouseFollow.step(this.mouseTarget, dt));
    this.mouseGroup.position.copy(this.mouseHome).add(this.mouseOffset);

    this.leftPress += ((leftDown ? 1 : 0) - this.leftPress) * approach(32, dt);
    this.rightPress += ((rightDown ? 1 : 0) - this.rightPress) * approach(32, dt);
    this.wheelGlow = Math.max(0, this.wheelGlow - dt * 3.8);

    // Since mouseShape already rotates 180° when switching cat/viewer orientation, L plate is always LMB!
    this.leftBtnMat.opacity = 0.88 * this.leftPress;
    this.rightBtnMat.opacity = 0.88 * this.rightPress;
    if(!syncVisuals)return;
    const wheelColor=this.batchWheelColor.set(this.mouseColors.wheel3d);
    this.mouseRgbMesh.visible=breathing;
    if(breathing){
      this.mouseRgbMat.color.setStyle(keyboardRainbowColor(.78,this.breathingElapsed));
      this.mouseRgbMat.opacity=.25+.75*breath;
      wheelColor.lerp(this.batchWheelRgb.setStyle(keyboardRainbowColor(.94,this.breathingElapsed)),.25+.75*breath);
    }
    this.wheelMat.color.copy(wheelColor).lerp(this.batchWheelHit.set(this.mouseColors.middle),this.wheelGlow*.60);

    const anyPress = Math.max(this.leftPress, this.rightPress);
    this.mouseShape.scale.set(1 + 0.03 * anyPress, 1 - 0.10 * anyPress, 1);
  }
}

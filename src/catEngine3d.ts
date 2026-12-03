import {bellPalette,hexColor} from './appearanceColors';
import {expressionLidAmount} from './eyeClosure';
import {STRETCH_SHAPE,sleepTorsoPoint,sleepFrame,sleepRingPoint,sleepHead,sleepLeg,sleepLegPoint,sleepTail,sleepCubic,SLEEP_NAMES} from './sleepPosture.js';
import {handoverTravelBounds,handoverRearLane,handoverGround2D} from './handoverGround.js';
import {orbitDrag,ORBIT_DEFAULT_ELEVATION,ORBIT_MIN_ELEVATION,ORBIT_MAX_ELEVATION} from './orbitGesture.js';
import {sampleScruffPose} from './scruffPose.js';
import {SCRUFF_3D,scruffTorsoSection3D,scruffTorsoPoint3D,scruffJointLocal3D,scruffLimbOffsets3D,scruffLimbRadius3D,scruffTailDelta3D} from './scruffBody3d.js';
import {CAT_RIG,RIG_SHOULDER_Y,chestInfluence,solveChestReach,limitChestLean,solveForelimb,limitCompanionPaw} from './catPoseRig.js';
import {seatedPawHalfSpan,forelimbRootX,forelimbControls3D,fitForelimbClearance3D,blendForelimbControls3D,sampleForelimbPose3D,seatedForelimbPoint3D} from './forelimbRig3d.js';
import {felineGaitPlan,sampleFelineFeet,felineLegBend,type FelineGaitPlan} from './felineGait.js';
import {tailLightningOffset,tailCubicPoint,tailCubicFromSamples,seatedTailControls,fitTailLength,limitTailBend,tailTapControls,wrapTailControls,TAIL_MODEL_LENGTH} from './tailMotion.js';
import {handoverTorso3D,handoverHead3D,handoverJoint3D,handoverFoot3D,handoverTail3D,handoverTailControls} from './handoverForm.js';
import {APPEARANCE_REST,appearanceFoot,appearanceGroundFoot,appearanceGroundPosition,type AppearancePose,type HandoverFrame} from './appearanceMotion.js';
import type {KeyboardColors} from './keyboardColors';
import {clampRenderScale,renderViewport,sharedRenderFrame,renderLayout} from './renderFrame';
import {makeCatTorso,computeTorsoNormals,makeCatHead,torsoSection,catFaceDepth,makeCattaEar,makeCattaInnerEar,CATTA_UNIT,CATTA_SHAPE,CATTA_HEAD_SCALE,CAT_HEAD_CENTER_Y,CAT_HEAD_DEPTH_OFFSET,CAT_HEAD_RADII,CAT_TORSO_TOP} from './catForm3d';
import {CattaFace3D} from './cattaFace3d';
import {createCattaLimb} from './cattaLimb3d';
import * as THREE from 'three';
import type { CatSkinConfig } from './catSkins';
import type {PreviewState3DId} from './previewStates';
import {isSpatialId,spatialPreview,type SpatialSample} from './spatialMotion.js';
import {SpatialView3D} from './spatialView3d';
import {DEFAULT_BUILTIN_CATS} from './catSkins';
import { formatBubbleForVk, type KeyboardLayoutId, type KeySpec, type BubbleInputMode } from './keyboardLayout';
import type { KeyboardOrientation } from './catEngine';
import { DEFAULT_TAIL_KEY_IDS, isTailKey, isTailEdgeKey, tailDemoKey, type TailKeyMode } from './tailKeys';
import { InteractionBehavior, PAW_MOUSE_ACTIVE_MS } from './interactionBehavior';
import {IdleMotionController,idlePreviewFrames,preparePlayPreview,preparePropPreview,isHeldProp,type IdleMotionId} from './idleMotion';
import {LifeMotionController,prepareLifePreview,type LifePose} from './lifeMotion';
import {prepareInputPreview} from './inputScenarios';
import {snowParticle} from './contextMotion';
import {KeyReactionController,MusicMotionController,prepareKeyReactionPreview,prepareMusicPreview,type MusicMode,type MusicPose,type KeyReactionPose} from './signalMotion';
import {drawMotionGlyph,type MotionGlyph} from './motionGlyph';
import {SocialMotionController,SOCIAL_REST,prepareSocialPreview,type SocialPose,type SocialTarget} from './socialMotion';
import { PetStrokeGate, frameIntervalMs, FramePacer, DesktopFrameWatchdog, type RenderPerformance } from './motion';
import { catAudio } from './audio';
import {
  FurShaderSystem,
  resolveFurPalette3D,
  type FurPalette3D,
  type RenderStyle3D,
} from './furShader3d';
import {
  KeyboardAndMouse3D,
  Spring1D,
  Spring3D,
  TaperTube3D,
  approach,
  clamp,
  mix,
  smoothstep,
} from './keyboard3d';

import {normalizeCollarColor,resolveCollarColor,type CollarColorId} from './collarColors';
export type {CollarColorId} from './collarColors';

const EYE_MAX_RX = 0.175;
const EYE_MAX_RY = 0.160;
const Z_SCALE = 0.82;
const BODY_H = CAT_HEAD_CENTER_Y+CAT_HEAD_RADII.y;
const HEAD_CY = CAT_HEAD_CENTER_Y;
// The original front paw is a rounded cap of the SAME limb mesh. All four
// walking paws share this profile, including the narrow wrist and plush toe.
// 坐姿掌端與交接步態的回座落點必須一致，留出前腿外露段的厚度。
const SEATED_FOREPAW_CLEARANCE=.16;
const cattaWalkingPawRadius=(u:number)=>.16*CATTA_SHAPE.legThick*CATTA_UNIT*(mix(1.32,.76,smoothstep(0,.76,u))+.22*smoothstep(.76,1,u));
const CATTA_SEATED_PAW_SCALE=[.2*CATTA_SHAPE.footSize*CATTA_UNIT,.11*CATTA_SHAPE.footSize*CATTA_UNIT,.31*CATTA_SHAPE.footSize*CATTA_UNIT] as const;

interface PawTrack3D {
  side: -1 | 1;
  pos: THREE.Vector3;
  from: THREE.Vector3;
  last: THREE.Vector3;
  spring: Spring3D;
  keyId: string | null;
  t0: number;
  dur: number;
  down: boolean;
  lastActive: number;
  tuckWeight: number;
  supportWeight: number;
}

interface Popup3D {
  keyId: string;
  sprite: THREE.Sprite;
  baseW: number;
  baseH: number;
  t0: number;
  upAt: number | null;
  side: -1 | 1;
}

interface Fx3D {
  sprite: THREE.Sprite;
  kind: 'bang' | 'dust' | 'z';
  vel: THREE.Vector3;
  t0: number;
  dur: number;
  size: number;
  baseX: number;
}


interface SimpleLimb3D {
  fill: {mesh:THREE.Mesh};
  caps: THREE.Mesh[];
  update(point: (t: number, out: THREE.Vector3) => void, radius: (t: number) => number, contact?:{y:number;weight:number}): void;
}

const CAP_GEO = new THREE.SphereGeometry(1, 14, 10);

function createCleanLimb(
  parent: THREE.Object3D,
  opts: {
    segments: number;
    radial: number;
    fill: THREE.Material;
    order?: number;
    capStart?: boolean;
    capEnd?: boolean;
  },
): SimpleLimb3D {
  const order = opts.order ?? 0;
  const fill = new TaperTube3D(opts.segments, opts.radial, opts.fill, order);
  parent.add(fill.mesh);

  const caps: THREE.Mesh[] = [];
  const capTs: number[] = [];
  if (opts.capStart !== false) capTs.push(0);
  if (opts.capEnd !== false) capTs.push(1);
  for (let i = 0; i < capTs.length; i++) {
    const cap = new THREE.Mesh(CAP_GEO, opts.fill);
    cap.renderOrder = order;
    parent.add(cap);
    caps.push(cap);
  }
  const tmp = new THREE.Vector3();

  return {
    fill,
    caps,
    update(point, radius) {
      fill.update(point, radius);
      capTs.forEach((t, idx) => {
        point(t, tmp);
        const r = Math.max(0.002, radius(t));
        caps[idx].position.copy(tmp);
        caps[idx].scale.setScalar(r);
      });
    },
  };
}

function withTowardEye(mat: THREE.Material, lift: number): THREE.Material {
  mat.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace(
      '#include <project_vertex>',
      `vec4 mvPosition = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        mvPosition = instanceMatrix * mvPosition;
      #endif
      mvPosition = modelViewMatrix * mvPosition;
      mvPosition.xyz -= normalize(mvPosition.xyz) * ${lift.toFixed(4)};
      gl_Position = projectionMatrix * mvPosition;`,
    );
  };
  return mat;
}

const spriteTexCache = new Map<string, { tex: THREE.CanvasTexture; aspect: number }>();

function getPopupTexture(text: string): { tex: THREE.CanvasTexture; aspect: number } {
  const key = `pop:${text}`;
  const hit = spriteTexCache.get(key);
  if (hit) return hit;

  const h = 110;
  const font = '700 48px "Segoe UI", system-ui, sans-serif';
  const probe = document.createElement('canvas').getContext('2d')!;
  probe.font = font;
  const w = Math.max(114, Math.ceil(probe.measureText(text).width) + 52);

  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  const r = 24;
  g.fillStyle = '#fbfaf3';
  g.strokeStyle = '#24262e';
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(r + 4, 5);
  g.lineTo(w - r - 4, 5);
  g.quadraticCurveTo(w - 4, 5, w - 4, r + 5);
  g.lineTo(w - 4, h - r - 5);
  g.quadraticCurveTo(w - 4, h - 5, w - r - 4, h - 5);
  g.lineTo(r + 4, h - 5);
  g.quadraticCurveTo(4, h - 5, 4, h - r - 5);
  g.lineTo(4, r + 5);
  g.quadraticCurveTo(4, 5, r + 4, 5);
  g.closePath();
  g.fill();
  g.stroke();

  g.fillStyle = '#181a20';
  g.font = font;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, w / 2, h / 2 + 2);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const entry = { tex, aspect: w / h };
  spriteTexCache.set(key, entry);
  return entry;
}

function getMotionGlyphTexture(kind:MotionGlyph):THREE.CanvasTexture{
  const key='motion:'+kind,cached=spriteTexCache.get(key);if(cached)return cached.tex;
  const canvas=document.createElement('canvas');canvas.width=canvas.height=128;
  const ctx=canvas.getContext('2d')!;drawMotionGlyph(ctx,kind,64,64,116);
  const tex=new THREE.CanvasTexture(canvas);tex.colorSpace=THREE.SRGBColorSpace;spriteTexCache.set(key,{tex,aspect:1});return tex;
}

function getFxTexture(kind: 'z' | 'anger' | 'bang' | 'dust'): THREE.CanvasTexture {
  const key = `fx:${kind}`;
  const hit = spriteTexCache.get(key);
  if (hit) return hit.tex;

  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const g = c.getContext('2d')!;
  if (kind === 'z') {
    g.font = '800 84px "Segoe UI", system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineJoin = 'round';
    g.lineWidth = 14;
    g.strokeStyle = '#15161c';
    g.strokeText('Z', 64, 68);
    g.fillStyle = '#f8f8f2';
    g.fillText('Z', 64, 68);
  } else if (kind === 'anger') {
    g.lineCap = 'round';
    const drawArcs = () => {
      for (const [cx, cy, a0, a1] of [
        [24, 24, 0.1, 1.45],
        [104, 24, 1.7, 3.05],
        [104, 104, 3.25, 4.6],
        [24, 104, 4.82, 6.18],
      ]) {
        g.beginPath();
        g.arc(cx, cy, 31, a0, a1);
        g.stroke();
      }
    };
    g.strokeStyle = '#14151a';
    g.lineWidth = 28;
    drawArcs();
    g.stroke();
    g.strokeStyle = '#e5483d';
    g.lineWidth = 14;
    drawArcs();
    g.stroke();
  } else if (kind === 'bang') {
    g.beginPath();
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * Math.PI * 2;
      const r = i % 2 ? 26 : 58;
      if (i === 0) g.moveTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r);
      else g.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r);
    }
    g.closePath();
    g.fillStyle = '#fbfaf3';
    g.fill();
    g.strokeStyle = '#1d1d1b';
    g.lineWidth = 7;
    g.stroke();
  } else {
    g.beginPath();
    g.arc(64, 64, 44, 0, Math.PI * 2);
    g.fillStyle = '#f4f1e6';
    g.fill();
    g.strokeStyle = '#b9b4a4';
    g.lineWidth = 8;
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  spriteTexCache.set(key, { tex, aspect: 1 });
  return tex;
}

function makeSoftShadowTex(): THREE.CanvasTexture {
  const key = 'shadow:cat';
  const hit = spriteTexCache.get(key);
  if (hit) return hit.tex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(128, 128, 28, 128, 128, 122);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.50)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.22)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  spriteTexCache.set(key, { tex, aspect: 1 });
  return tex;
}

function makeBlushTexture(): THREE.CanvasTexture {
  const key = 'blush:soft';
  const hit = spriteTexCache.get(key);
  if (hit) return hit.tex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(244, 136, 158, 1)');
  grad.addColorStop(0.55, 'rgba(244, 136, 158, 0.52)');
  grad.addColorStop(1, 'rgba(244, 136, 158, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  spriteTexCache.set(key, { tex, aspect: 1 });
  return tex;
}

/**
 * Analytical anti-aliased GLSL eye shader reproducing original KuroCat's signature eyes:
 * - Luminous lemon-chartreuse almond-oval with subtle cheeky outward tilt (±0.10 rad)
 * - Clean calm Black Cat stare (no distracting permanent dots), popping starlight catchlights in Curious mode
 * - Zero-seam slanted grumpy upper eyelid clip revealing real 3D shaded fur/mask underneath
 * - Strict inside-iris pupil clipping & real 3D depthTest occlusion when orbiting behind the cat
 */
function createEyeShaderMaterial(side: -1 | 1): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uSide: { value: side },
      uScale: { value: new THREE.Vector2(0.156 / EYE_MAX_RX, 0.136 / EYE_MAX_RY) },
      uTilt: { value: side * -0.09 },
      uEyeTop: { value: new THREE.Color('#d7f346') },
      uEyeBottom: { value: new THREE.Color('#bde62c') },
      uPupilCol: { value: new THREE.Color('#0c0d0f') },
      uLashCol: { value: new THREE.Color('#0b0c10') },
      uPupilCenter: { value: new THREE.Vector2(0, 0) },
      uPupilRad: { value: new THREE.Vector2(0.43, 0.67) },
      uCross: { value: 0 },
      uCurious: { value: 0 },
      uShineAmt: { value: 0 },
      uIs3D: { value: 1 },
      uLimbalAmt: { value: 0.28 },
    },
    transparent: true,
    depthTest: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    side: THREE.FrontSide,
    vertexShader: `
      varying vec2 vEye;
      void main() {
        vEye = uv * 2.0 - 1.0;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uSide;
      uniform vec2 uScale;
      uniform float uTilt;
      uniform vec3 uEyeTop;
      uniform vec3 uEyeBottom;
      uniform vec3 uPupilCol;
      uniform vec3 uLashCol;
      uniform vec2 uPupilCenter;
      uniform vec2 uPupilRad;
      uniform float uCross;
      uniform float uCurious;
      uniform float uShineAmt;
      uniform float uIs3D;
      uniform float uLimbalAmt;
      varying vec2 vEye;

      void main() {
        // Apply KuroCat's subtle cheeky outward eye tilt
        float ct = cos(uTilt);
        float st = sin(uTilt);
        vec2 rotEye = vec2(vEye.x * ct - vEye.y * st, vEye.x * st + vEye.y * ct);
        vec2 p = rotEye / max(uScale, vec2(0.05));

        float r = length(p);
        float aa = max(fwidth(r), 0.016);
        float outerMask = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, r);
        if (outerMask < 0.004) discard;

        // Zero-seam grumpy slanted upper eyelid: discards above angled brow so real 3D fur shows cleanly
        float lidAlpha = 1.0;
        float lashMask = 0.0;
        float lidShadow = 0.0;
        if (uCross > 0.01) {
          float lidY = mix(1.18, 0.22, uCross) + uSide * p.x * 0.34 * uCross;
          float lashH = 0.105 * smoothstep(0.05, 0.35, uCross);
          float lidDist = p.y - lidY;
          if (lidDist > lashH + aa) discard;
          lidAlpha = 1.0 - smoothstep(lashH - aa, lashH + aa, lidDist);
          lashMask = smoothstep(-aa, aa, lidDist);
          lidShadow = smoothstep(-0.24, 0.0, lidDist) * 0.25 * uCross;
        }

        // Luminous glass-cabochon iris gradient
        float ty = clamp(0.5 - p.y * 0.5, 0.0, 1.0);
        vec3 col = mix(uEyeTop, uEyeBottom, ty);
        if (uIs3D > 0.5) {
          col *= mix(1.0, 0.88, smoothstep(0.26, 0.94, p.y));
          float crescent = smoothstep(0.08, 0.85, -p.y) * (1.0 - smoothstep(0.68, 0.94, r));
          col = mix(col, min(col * 1.18 + vec3(0.04), vec3(1.0)), crescent * 0.36);
        }
        float limbal = smoothstep(0.84, 0.98, r);
        col = mix(col, col * 0.50 + vec3(0.01), limbal * uLimbalAmt);

        // Crisp elliptical pupil strictly clipped inside iris boundary
        vec2 pd = (p - uPupilCenter) / max(uPupilRad, vec2(0.05));
        float pr = length(pd);
        float paa = max(fwidth(pr), 0.032);
        float pupilMask = (1.0 - smoothstep(1.0 - paa, 1.0 + paa, pr)) * (1.0 - smoothstep(0.90, 0.96, r));
        col = mix(col, uPupilCol, pupilMask);

        col *= (1.0 - lidShadow);

        // Specular catchlights (off on calm Black Cat for iconic KuroCat gaze; sparkles in Curious & light breeds!)
        if (uShineAmt > 0.02) {
          float sAmt = clamp(uShineAmt, 0.0, 1.35);
          vec2 d1 = p - (uPupilCenter * 0.42 + vec2(-0.28, 0.32));
          float r1 = 0.205 * sAmt;
          float h1 = 1.0 - smoothstep(r1 - 0.026, r1 + 0.020, length(d1));

          vec2 d2 = p - (uPupilCenter * 0.34 + vec2(0.29, -0.30));
          float r2 = 0.10 * sAmt;
          float h2 = 1.0 - smoothstep(r2 - 0.022, r2 + 0.018, length(d2));

          float h3 = 0.0;
          if (uCurious > 0.15) {
            vec2 d3 = p - (uPupilCenter * 0.30 + vec2(-0.36, -0.17));
            float r3 = 0.085 * uCurious;
            h3 = 1.0 - smoothstep(r3 - 0.020, r3 + 0.016, length(d3));
          }
          float hi = clamp(max(h1, max(h2, h3)), 0.0, 1.0) * (1.0 - smoothstep(0.90, 0.97, r));
          col = mix(col, vec3(1.0), hi * min(1.0, uShineAmt * 1.15));
        }

        col = mix(col, uLashCol, lashMask);

        float alpha = outerMask * lidAlpha;
        if (alpha < 0.008) discard;
        gl_FragColor = vec4(col, alpha);
        #include <colorspace_fragment>
      }
    `,
  });
}

/**
 * Lightweight studio-lit plastic / plush / brushed-metal shader for 3D gaming headphones.
 * Matches KuroCat's volumetric fur key light in `3d` mode and switches cleanly to flat cel colors in `3d-flat`.
 */
function createHeadsetMaterial(
  hexColor: string,
  specStrength = 0.22,
  rimStrength = 0.24,
  rimHex = '#8ea2c4',
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uBase: { value: new THREE.Color(hexColor) },
      uRim: { value: new THREE.Color(rimHex) },
      uSpec: { value: specStrength },
      uRimAmt: { value: rimStrength },
      uIs3D: { value: 1 },
    },
    vertexShader: `
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      void main() {
        vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
        vViewPos = -mvPos.xyz;
        vNormalV = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uBase;
      uniform vec3 uRim;
      uniform float uSpec;
      uniform float uRimAmt;
      uniform float uIs3D;
      varying vec3 vNormalV;
      varying vec3 vViewPos;
      void main() {
        vec3 col = uBase;
        if (uIs3D > 0.5) {
          vec3 N = normalize(vNormalV);
          vec3 V = normalize(vViewPos);
          vec3 L = normalize(vec3(-0.35, 0.72, 0.60));
          float ndl = dot(N, L);
          float wrap = clamp(ndl * 0.52 + 0.58, 0.22, 1.15);
          col = uBase * mix(0.62, 1.18, wrap);
          vec3 H = normalize(L + V);
          float spec = pow(max(dot(N, H), 0.0), 26.0) * uSpec;
          float fres = pow(1.0 - max(dot(N, V), 0.0), 2.4) * uRimAmt;
          col += vec3(spec) + uRim * fres;
        }
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
}

/**
 * Original KuroCat 3D Engine:
 * Sculpted directly from KuroCat's iconic continuous BODY_SLICES mochi-pear silhouette
 * (NO KeyCat white sticker rim, NO bobblehead neck seam, NO tall KeyCat ears, NO wired mouse).
 */
export class TapPetEngine3D {
  public showKeyBubbles = true;
  public privacyMode = false;

  private readonly canvas: HTMLCanvasElement;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly calibrationCamera=new THREE.PerspectiveCamera(22,1,.1,100);
  private viewW=1;
  private viewH=1;
  private cameraFitKey='';
  private cameraPoseAz=NaN;
  private cameraPoseEl=NaN;
  private readonly desk: KeyboardAndMouse3D;
  private readonly furSystem = new FurShaderSystem();

  private readonly appearanceGroup=new THREE.Group();
  private readonly appearanceActor:boolean;
  private appearancePartner:TapPetEngine3D|null=null;
  public beginAppearanceHandover(skin:CatSkinConfig):void{
    this.endAppearanceHandover();
    // Reuse the active WebGL renderer AND desk. The temporary actor owns only its
    // own meshes, materials, coat uniforms and motion controllers.
    const partner=new TapPetEngine3D(this.canvas,{embedded:this.embedded,pixelRatioLimit:this.pixelRatioLimit,appearanceRenderer:this.renderer,appearanceDesk:this.desk});
    partner.idleMotion.reset(false);
    partner.setCatSkin(skin);partner.setCollar(this.collarId);partner.setBell(this.bellColor,this.bellVisible);partner.setKinkTail(this.kinkTail);partner.setHeadphones(this.headsetOn);
    partner.appearancePose={...APPEARANCE_REST,active:true,hidden:true};
    partner.resetAppearanceInput();partner.syncLifePose();
    this.appearancePartner=partner;
  }
  public setAppearanceHandover(frame:HandoverFrame):void{
    if(!this.appearancePartner)throw Error('換場尚未建立第二角色');
    this.appearancePartner.appearancePose=frame.incoming;
    this.setAppearancePose(frame.outgoing);
  }
  public promoteAppearanceIncoming(skin:CatSkinConfig,p:Readonly<AppearancePose>):void{
    const incoming=this.appearancePartner;if(!incoming)throw Error('缺少接班角色');
    this.lifeMotion.adoptHandoverActor(incoming.lifeMotion);this.syncLifePose();
    for(const key of ['sShift','sHunch','sSquash','sYaw','sPitch','sRoll','sGazeX','sGazeY','sEars','sCross','sCurious','sHeadset'] as const){this[key].x=incoming[key].x;this[key].v=incoming[key].v;}
    this.bend={...incoming.bend};this.headRot={...incoming.headRot};
    for(const key of ['squintAmt','sleepAmt','excite','tailPhase','thumpLift','thumpLash','stretchWeight','lastCursorRelX','lastCursorRelY'] as const)this[key]=incoming[key];
    this.cursorNdc.copy(incoming.cursorNdc);
    for(const key of ['L','R'] as const){const a=this.paws[key],b=incoming.paws[key];a.pos.copy(b.pos);a.last.copy(b.last);a.from.copy(b.from);a.spring.x.copy(b.spring.x);a.spring.v.copy(b.spring.v);a.tuckWeight=b.tuckWeight;a.supportWeight=b.supportWeight;}
    this.appearanceGroundX=incoming.appearanceGroundX;this.appearanceGroundZ=incoming.appearanceGroundZ;this.appearanceRearLane=incoming.appearanceRearLane;this.appearanceGroundUnit=incoming.appearanceGroundUnit;
    this.appearanceForward.copy(incoming.appearanceForward);this.appearanceRight.copy(incoming.appearanceRight);
    this.catRoot.rotation.copy(incoming.catRoot.rotation);this.catRoot.position.copy(incoming.catRoot.position);
    this.setCatSkin(skin);this.endAppearanceHandover();this.setAppearancePose(p);
  }
  public endAppearanceHandover():void{
    const partner=this.appearancePartner;this.appearancePartner=null;partner?.dispose();
  }

  private appearancePose:Readonly<AppearancePose>=APPEARANCE_REST;
  private readonly appearanceProjection=new THREE.Vector3();
  private readonly appearanceWorld=new THREE.Vector3();
  private readonly appearanceHind:THREE.Mesh[]=[];
  private readonly appearanceHindHome:THREE.Vector3[]=[];
  private readonly walkingHind:SimpleLimb3D[]=[];
  private appearanceGroundX=0;
  private appearanceGroundZ=0;
  private appearanceRearLane=0;
  private appearanceGroundLeft=1.6;
  private appearanceGroundRight=1.6;
  private appearanceGaitPlan:FelineGaitPlan|null=null;
  private readonly appearanceFootLift=[0,0,0,0];
  private appearanceGroundUnit=1;
  private appearanceWasStanding=false;
  private handoverCpuTorso=false;
  private readonly handoverRestNormal:Float32Array;
  private readonly appearanceRight=new THREE.Vector3(1,0,0);
  private readonly appearanceForward=new THREE.Vector3(0,0,1);
  private readonly appearanceGroundProbe=new THREE.Vector3();
  public setAppearancePose(p:Readonly<AppearancePose>):void{this.appearancePose=p;this.refreshRenderPacing();}
  public resetAppearanceInput():void{
    this.behavior.resetTimeline(this.elapsed*1000);this.lastInput=this.elapsed;this.lastKey=this.lastMouse=this.cursorActiveAt=this.curiousUntil=this.petUntil=this.elapsed-100;
    this.pointerSamples=[];this.lastSampleX=this.lastSampleY=null;this.lastSampleT=this.elapsed-100;this.petting=false;this.petX=this.rub=this.squintAmt=0;
    this.hindMoving=false;for(const fx of this.fxList.splice(0)){this.scene.remove(fx.sprite);fx.sprite.material.dispose();}
  }
  private readonly catRoot = new THREE.Group();
  private readonly homePos = new THREE.Vector3(0.02, 0, -0.02);
  private readonly bodyGeo: THREE.BufferGeometry;
  private readonly bodyHitMesh:THREE.Mesh<THREE.BufferGeometry,THREE.MeshBasicMaterial>;
  private hitPoseSignature='';
  private readonly bodyMesh: THREE.Mesh;
  private readonly catShadow:THREE.Mesh;
  private readonly bodyRestPos: Float32Array;
  private readonly headMesh: THREE.Mesh;
  private readonly cattaFace: CattaFace3D;
  private readonly cattaEarOuter=new THREE.MeshBasicMaterial({color:'#141314',side:THREE.DoubleSide});
  private readonly cattaEarInner=new THREE.MeshBasicMaterial({color:'#141314',side:THREE.DoubleSide});

  // 獨立頭部與貼合曲面五官共用剛性頭部轉軸。
  private readonly headMount = new THREE.Group();
  private readonly headsetGroup = new THREE.Group();
  private readonly headsetShaderMats: THREE.ShaderMaterial[] = [];
  private readonly headsetLedMat = new THREE.MeshBasicMaterial({ color: '#d4f53d' });
  private readonly headsetMicLedMat = new THREE.MeshBasicMaterial({ color: '#52f7d4' });
  private readonly sHeadset = new Spring1D(0, 5.4, 0.70);
  private headsetOn = false;
  private readonly collarGroup = new THREE.Group();
  private readonly collarMat: THREE.MeshBasicMaterial;
  private readonly bellMat:THREE.MeshBasicMaterial;
  private readonly bellGlintMat:THREE.MeshBasicMaterial;
  private bellColor='#edb938';private bellVisible=true;
  private readonly bellGroup = new THREE.Group();
  private readonly collarY = 1.28;
  private readonly collarBand: SimpleLimb3D;

  private readonly ears: Array<{ group: THREE.Group; mesh: THREE.Mesh; s: -1 | 1; tilt: number }> = [];
  private readonly eyes: Array<{
    s: -1 | 1;
    mesh: THREE.Mesh;
    mat: THREE.ShaderMaterial;
    closedArc: THREE.Mesh;
    squintSlit: THREE.Mesh;
    blush: THREE.Mesh;
  }> = [];
  private readonly faceGroup = new THREE.Group();

  // Shared materials updated on skin switch
  private readonly pawMat: THREE.ShaderMaterial;
  private readonly toeMat = new THREE.MeshBasicMaterial({ color: '#343640', depthTest: true });
  private readonly lidArcMat = new THREE.MeshBasicMaterial({
    color: '#d4f044',
    depthTest: true,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  private readonly squintMat = new THREE.MeshBasicMaterial({
    color: '#d4f044',
    depthTest: true,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  private readonly whiskerMat = new THREE.MeshBasicMaterial({
    color: '#d4d8e0',
    transparent: true,
    opacity: 0.62,
    depthTest: true,
    depthWrite: false,
  });
  private readonly noseMat = new THREE.MeshBasicMaterial({
    color: '#ee8e9e',
    depthTest: true,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  private readonly mouthMat = new THREE.MeshBasicMaterial({
    color: '#5c524c',
    depthTest: true,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  private readonly blushMat = new THREE.MeshBasicMaterial({
    map: makeBlushTexture(),
    transparent: true,
    opacity: 0,
    depthTest: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  private readonly tuckLineMat = new THREE.MeshBasicMaterial({
    color: '#aeb4c0',
    transparent: true,
    opacity: 0.36,
    depthTest: true,
    depthWrite: false,
  });

  // Articulated sleek arms & graceful tail
  private readonly arms: Array<{
    s: -1 | 1;
    limb: SimpleLimb3D;
    paw: THREE.Mesh;
    tuckArc: THREE.Mesh;
    shoulderLocal: THREE.Vector3;
    shoulder: THREE.Vector3;
    c1: THREE.Vector3;
    c2: THREE.Vector3;
    hand: THREE.Vector3;
  }> = [];
  private readonly tailLimb: SimpleLimb3D;
  private readonly tailCurve: THREE.CatmullRomCurve3;
  private readonly tailKinkNormal=new THREE.Vector3();
  private tailKinkAmplitude=0;
  private readonly tailRenderControls=Array.from({length:4},()=>new THREE.Vector3());
  private normalTailPoint(u:number,out=new THREE.Vector3()):THREE.Vector3{
    const [a,b,c,d]=this.tailRenderControls,v=1-u;
    return out.copy(a).multiplyScalar(v*v*v).addScaledVector(b,3*v*v*u).addScaledVector(c,3*v*u*u).addScaledVector(d,u*u*u);
  }
  private visibleTailPoint(u:number,out=new THREE.Vector3()):THREE.Vector3{
    this.normalTailPoint(u,out);
    return out.addScaledVector(this.tailKinkNormal,this.kinkTail?this.tailKinkAmplitude*tailLightningOffset(u):0);
  }
  // 所有尾部姿勢共享同一個位於臀部正後方中軸的根，第一段向後離開身體。
  private readonly tailRoot=(()=>{
    const y=.36*CATTA_UNIT,s=torsoSection(y);
    return new THREE.Vector3(0,y,s.center-s.depth*.55);
  })();
  private readonly tailRestPts=(()=>{
    const controls=seatedTailControls(this.tailRoot.toArray());
    return Array.from({length:6},(_,i)=>new THREE.Vector3(...tailCubicPoint(controls,i/5)));
  })();
  private readonly tailSleepPts=[
    this.tailRoot.clone(),this.tailRoot.clone().add(new THREE.Vector3(0,-.075,-.24)),
    new THREE.Vector3(.72,.15,-.35),new THREE.Vector3(.83,.13,.03),new THREE.Vector3(.66,.10,.37),new THREE.Vector3(.45,.10,.51)
  ];
  private readonly tailThumpPts=[
    this.tailRoot.clone(),this.tailRoot.clone().add(new THREE.Vector3(0,-.10,-.24)),
    new THREE.Vector3(.94,.06,-.32),new THREE.Vector3(1.20,.05,.01),new THREE.Vector3(1.42,.05,.18),new THREE.Vector3(1.56,.06,.22)
  ];

  private readonly angerSprite: THREE.Sprite;
  private readonly motionSprites:THREE.Sprite[]=[];
  private spectrumBars:THREE.Mesh[]=[];
  private readonly popups: Popup3D[] = [];
  private readonly fxList: Fx3D[] = [];
  private readonly petMeshes: THREE.Object3D[] = [];
  private readonly raycaster = new THREE.Raycaster();

  // 240Hz Springs
  private readonly sShift = new Spring1D(0, 1.85, 0.72);
  private readonly sHunch = new Spring1D(0, 1.75, 0.78);
  private readonly sSquash = new Spring1D(0, 2.3, 0.54);
  private readonly sYaw = new Spring1D(0, 2.8, 0.72);
  private readonly sPitch = new Spring1D(-0.04, 2.6, 0.70);
  private readonly sRoll = new Spring1D(0, 2.4, 0.62);
  private readonly sGazeX = new Spring1D(0, 9.2, 0.94);
  private readonly sGazeY = new Spring1D(0, 9.2, 0.94);
  private readonly sEars = new Spring1D(0, 5.2, 0.36);
  private readonly sCross = new Spring1D(0, 1.8, 0.88);
  private readonly sCurious = new Spring1D(0, 3.6, 0.74);
  private readonly sDeskHop = new Spring1D(0, 9.2, 0.34);

  // Turntable 360° orbit camera springs (0 = iconic KuroCat elevated front angle)
  private orbitAzimuthTarget = 0;
  private orbitElevTarget = 24.5;
  private readonly sOrbitAz = new Spring1D(0, 4.2, 0.86);
  private readonly sOrbitEl = new Spring1D(24.5, 4.2, 0.86);
  private readonly camAnchor = new THREE.Vector3(0.06, 0.82, 0.36);

  // State machine
  private currentSkin: CatSkinConfig | null = null;
  private currentPalette: FurPalette3D | null = null;
  private renderStyle: RenderStyle3D = '3d';
  private collarId: CollarColorId = 'none';
  private kinkTail=false;
  public setKinkTail(active:boolean):void{const next=Boolean(active);if(next===this.kinkTail)return;this.kinkTail=next;this.appearancePartner?.setKinkTail(next);this.refreshRenderPacing();}
  private embedded = false;
  private pixelRatioLimit=2;
  private renderScale = 1.0;
  private tailKeyMode: TailKeyMode = 'off';
  public bubbleInputMode: BubbleInputMode = 'auto';
  private behavior = new InteractionBehavior();
  private snapshotCapturing=false;
  private readonly strokeGate = new PetStrokeGate();
  private readonly tailHeld = new Map<number, string>();
  private readonly keyHeld = new Map<number, string>();
  private sleepDelay = 28;
  private performanceMode: RenderPerformance = 'auto';
  private gameActive=false;
  private readonly framePacer=new FramePacer();
  private readonly frameWatchdog=new DesktopFrameWatchdog();
  private requestFrame(cb:FrameRequestCallback):number{return this.frameWatchdog.request(cb,this.renderInterval,!this.embedded);}
  private renderInterval=1000/60;
  private frameRateLimit=60;
  private middleMouseDown = false;
  private petHead = true;
  private hindKey: string | null = null;
  private hindRest!: THREE.Mesh;
  private hindLimb!: SimpleLimb3D;
  private hindPaw!: THREE.Mesh;
  private hindSpring = new Spring3D(new THREE.Vector3(), 4.5, 1);
  private hindMoving = false;
  private tickFrame: ((now: number) => void) | null = null;
  private tailKeyIdSet = new Set<string>(DEFAULT_TAIL_KEY_IDS);
  private bend = { x: 0, z: 0, squash: 0, bellySwell: 0 };
  private headRot = { pitch: -0.04, yaw: 0, roll: 0 };

  private paws: { L: PawTrack3D; R: PawTrack3D };
  private tailTap = {
    keyId: null as string | null,
    t0: -100,
    dur: 0.17,
    from: 0,
    down: false,
    landAt: -100,
    reach: 0,
    hover: 0.12,
    tip: new THREE.Vector3(),
  };

  private rafId: number | null = null;
  private idleTimer: number | null = null;
  private lastFrameMs = 0;
  private elapsed = 0;
  private lastInput = 0;
  private lastKey = -100;
  private lastMouse = -100;
  private lastMouseNX = 0.5;
  private lastMouseNY = 0.5;
  private lastCursorRelX = 0.5;
  private lastCursorRelY = 0.5;
  private leftMouseDown = false;
  private rightMouseDown = false;
  private cursorNdc = new THREE.Vector2(0, 0);
  private cursorActiveAt = -100;
  private pointerSamples: Array<{ t: number; dist: number }> = [];
  private lastSampleX: number | null = null;
  private lastSampleY: number | null = null;
  private lastSampleT = -100;

  private petting = false;
  private petUntil = -100;
  private petX = 0;
  private rub = 0;
  private squintAmt = 0;
  private asleep = false;
  private sleepAmt = 0;
  private get sleepRigWeight():number{return !this.appearancePose.active&&this.scruffAmount===0?this.sleepAmt:0;}
  private get stretchRigWeight():number{return this.appearancePose.active||this.scruffAmount>0||this.privacyMode||this.sleepAmt>.001?0:this.stretchWeight;}
  private get restRigWeight():number{return Math.max(this.sleepRigWeight,this.stretchRigWeight);}
  private get restRigShape(){return this.stretchRigWeight>0?STRETCH_SHAPE:this.lifePose.sleepPosture.shape;}
  private wakeAt = -100;
  private nextZ = 0;
  private privacyClose = 0;

  private excite = 0;
  private tailPhase = 0;
  private isCross = false;
  private crossHuffDir: -1 | 1 = -1;
  private thumpLift = 0;
  private thumpLash = 0;
  private lastSlam = -100;
  private curiousUntil = -100;
  private readonly idleMotion:IdleMotionController;
  private readonly keyReaction:KeyReactionController;
  private readonly musicMotion:MusicMotionController;
  private keyReactionPose:KeyReactionPose;
  private musicPose:MusicPose;
  public syncMotionPose():void{this.keyReactionPose=this.keyReaction.sample();this.musicPose=this.musicMotion.sample();this.stretchWeight=this.idleMotion.sample().stretch*(1-this.sleepAmt);}
  public setMusicMode(mode:MusicMode):void{this.musicMotion.setMode(mode);this.refreshRenderPacing();}
  public playIdleAction(id:IdleMotionId):boolean{if(this.privacyMode||this.musicMotion.sample().mode!=='off')return false;this.lifeMotion.activity('move');this.idleMotion.requestAction(id);this.refreshRenderPacing();return true;}
  private readonly lifeMotion:LifeMotionController;
  private readonly socialMotion:SocialMotionController;
  private socialPose:Readonly<SocialPose>=SOCIAL_REST;
  public syncSocialPose():void{this.socialPose=this.socialMotion.sample();}
  public canSocialReact():boolean{return !this.privacyMode&&this.keyHeld.size===0&&this.lifeMotion.sample().phase==='awake';}
  public getSocialTarget(relX:number,relY:number,overCat:boolean):SocialTarget{
    if(relX<0||relX>1||relY<0||relY>1)return null;
    const layout=this.desk.getLayoutId(),dim=renderLayout(layout),frame=sharedRenderFrame(layout,this.viewW,this.viewH,this.embedded,this.renderScale);
    const x=frame.offsetX+relX*dim.width*frame.scale,y=frame.offsetY+relY*dim.height*frame.scale;
    const distance=(world:THREE.Vector3)=>{const q=world.clone().project(this.camera);return q.z>1||q.z< -1?Infinity:Math.hypot(x-(q.x+1)*this.viewW/2,y-(1-q.y)*this.viewH/2)/Math.max(.01,frame.scale);};
    this.headMount.updateWorldMatrix(true,false);this.cattaFace.root.updateWorldMatrix(true,false);
    const center=this.headMount.getWorldPosition(new THREE.Vector3()),front=this.cattaFace.root.localToWorld(new THREE.Vector3(0,0,.6));
    if(front.clone().sub(center).dot(this.camera.position.clone().sub(center))>0){
      const nose=this.cattaFace.root.localToWorld(new THREE.Vector3(0,-.19,.6)),chin=this.cattaFace.root.localToWorld(new THREE.Vector3(0,-.39,.48));
      if(distance(nose)<10)return 'nose';if(distance(chin)<15)return 'chin';
    }
    if(overCat&&distance(center)<53)return 'head';
    if(!this.tailHeld.size&&!overCat){for(let i=6;i<=12;i++)if(distance(this.visibleTailPoint(i/12))<12)return 'tail';}
    return overCat?'body':null;
  }
  private lifePose:LifePose;
  private lastLifeSlam=0;
  public syncLifePose():void{
    this.lifePose=this.lifeMotion.sample();this.sleepAmt=this.lifePose.sleep;
    this.asleep=this.lifePose.phase!=='awake'&&this.lifePose.phase!=='wake';
    this.isCross=this.lifePose.angry;this.excite=this.lifePose.typing;
    this.thumpLift=this.lifePose.thumpLift;this.thumpLash=this.lifePose.thumpLash;this.lastLifeSlam=this.lifePose.slamSerial;
  }
  private stretchWeight = 0;

  private readonly tailAttached=new THREE.Vector3();
  private readonly tailScratch=new THREE.Vector3();
  private readonly armTipScratch=new THREE.Vector3();
  private readonly reachOffset=new THREE.Vector3();
  private readonly tmpV1 = new THREE.Vector3();
  private readonly tmpV2 = new THREE.Vector3();
  private readonly tmpV3 = new THREE.Vector3();
  private readonly tmpEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  private readonly tmpQuat = new THREE.Quaternion();
  private readonly tmpRotV = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement, options?: { embedded?: boolean; pixelRatioLimit?:number; idleMotion?:IdleMotionController;lifeMotion?:LifeMotionController;socialMotion?:SocialMotionController;keyReaction?:KeyReactionController;musicMotion?:MusicMotionController;appearanceRenderer?:THREE.WebGLRenderer;appearanceDesk?:KeyboardAndMouse3D }) {
    this.canvas = canvas;
    this.appearanceActor=Boolean(options?.appearanceRenderer&&options?.appearanceDesk);
    this.idleMotion=options?.idleMotion??new IdleMotionController();
    this.lifeMotion=options?.lifeMotion??new LifeMotionController();this.lifePose=this.lifeMotion.sample();
    this.keyReaction=options?.keyReaction??new KeyReactionController();this.musicMotion=options?.musicMotion??new MusicMotionController();this.keyReactionPose=this.keyReaction.sample();this.musicPose=this.musicMotion.sample();
    this.socialMotion=options?.socialMotion??new SocialMotionController();
    this.embedded = Boolean(options?.embedded);
    this.pixelRatioLimit=options?.pixelRatioLimit??2;
    this.renderer = options?.appearanceRenderer??new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      premultipliedAlpha: true,
      powerPreference: 'low-power',
    });
    if(!this.appearanceActor){this.renderer.setPixelRatio(Math.min(2,this.pixelRatioLimit,window.devicePixelRatio||1));this.renderer.setClearColor(0x000000,0);this.renderer.outputColorSpace=THREE.SRGBColorSpace;}

    this.camera = new THREE.PerspectiveCamera(22, 1.35, 0.1, 100);
    this.desk = options?.appearanceDesk??new KeyboardAndMouse3D(this.scene);
    this.pawMat = this.furSystem.createMaterial('PAW');

    // 1) Original KuroCat Continuous One-Piece Mochi-Pear Silhouette (exact BODY_SLICES proportions!)
    this.catRoot.position.copy(this.homePos);
    this.catRoot.scale.setScalar(CAT_RIG.modelScale);
    this.scene.add(this.appearanceGroup);this.appearanceGroup.add(this.catRoot);

    // Soft studio contact shadow underneath the plush sitting body
    const catShadow = this.catShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(2.15, 1.75),
      new THREE.MeshBasicMaterial({
        map: makeSoftShadowTex(),
        transparent: true,
        depthWrite: false,
        opacity: 0.78,
      }),
    );
    catShadow.rotation.x = -Math.PI / 2;
    catShadow.position.set(0, 0.003, 0.02);
    catShadow.scale.setScalar(.90);catShadow.position.multiplyScalar(.90).add(this.homePos);this.appearanceGroup.add(catShadow);

    // 參數化非旋轉對稱軀幹：胸、背、頸部可獨立調整，頭部不再被軀幹網格拉扯。
    this.bodyGeo=makeCatTorso();
    this.bodyRestPos=Float32Array.from(this.bodyGeo.attributes.position.array);this.handoverRestNormal=Float32Array.from(this.bodyGeo.attributes.normal.array);
    this.bodyMesh=new THREE.Mesh(this.bodyGeo,this.furSystem.createMaterial('CAT_BODY',0,'torso'));
    this.bodyMesh.frustumCulled=false;
    this.catRoot.add(this.bodyMesh);
    // GPU 變形的渲染網格不再由 CPU 修改；只在需要撫摸射線判斷時更新不可見代理。
    this.bodyHitMesh=new THREE.Mesh(this.bodyGeo.clone(),new THREE.MeshBasicMaterial());
    this.bodyHitMesh.visible=false;this.catRoot.add(this.bodyHitMesh);
    this.petMeshes.push(this.bodyHitMesh);

    // 2) Subtle Grounded Side Hind Paws tucked cleanly beside lower thighs (zero white KeyCat outline!)
    const pawGeo = this.makePlushPawGeo();
    for (const s of [-1, 1] as const) {
      const hp = new THREE.Mesh(pawGeo, this.pawMat);
      hp.scale.set(...CATTA_SEATED_PAW_SCALE);
      hp.position.set(s*.6*CATTA_SHAPE.bodyW*CATTA_UNIT,.1*CATTA_UNIT,.25*CATTA_UNIT);
      hp.rotation.y = s * 0.24;
      this.catRoot.add(hp);this.appearanceHind.push(hp);this.appearanceHindHome.push(hp.position.clone());
      if (s === 1) this.hindRest = hp;
    }
    this.hindLimb = createCleanLimb(this.appearanceGroup, { segments: 16, radial: 12, fill: this.furSystem.createMaterial('ARM', 1), order: 17 });
    this.hindPaw = new THREE.Mesh(pawGeo, this.pawMat);
    this.hindPaw.scale.set(0.16, 0.095, 0.15);
    this.appearanceGroup.add(this.hindPaw);
    this.hindLimb.fill.mesh.visible = this.hindPaw.visible = false;
    for (const cap of this.hindLimb.caps) cap.visible = false;

    // 3) Optional 3D Collar + Swinging Gold Bell (off by default to stay 100% pure original KuroCat!)
    this.collarMat = new THREE.MeshBasicMaterial({color:'#d9483b'});
    this.bellMat = new THREE.MeshBasicMaterial({color:'#edb938'});
    this.collarBand = createCleanLimb(this.collarGroup, {
      segments: 38, radial: 8, fill: this.collarMat, order: 2,
    });
    {
      const RB = 0.068;
      const ball = new THREE.Mesh(new THREE.SphereGeometry(RB, 20, 14), this.bellMat);
      const makeDecal = (color: string) =>
        new THREE.MeshBasicMaterial({color,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1});
      const slit = new THREE.Mesh(new THREE.PlaneGeometry(0.068, 0.012), makeDecal('#1d1d1b'));
      slit.position.set(0, -0.020, Math.sqrt(RB * RB - 0.02 * 0.02) + 0.002);
      slit.rotation.x = -0.33;
      this.bellGlintMat=makeDecal('#fff6d8');
      const glint = new THREE.Mesh(new THREE.CircleGeometry(0.014, 12), this.bellGlintMat);
      glint.position.set(-0.020, 0.022, Math.sqrt(RB * RB - 0.02 * 0.02 - 0.022 * 0.022) + 0.002);
      glint.rotation.set(-0.35, -0.35, 0);
      const loop = new THREE.Mesh(
        new THREE.TorusGeometry(0.019, 0.006, 8, 16),
        new THREE.MeshBasicMaterial({ color: '#1d1d1b' }),
      );
      loop.position.y = RB + 0.009;
      const hang = new THREE.Group();
      hang.position.y = -(RB + 0.016);
      hang.add(ball, slit, glint, loop);
      this.bellGroup.add(hang);

    }
    this.collarGroup.add(this.bellGroup);
    this.collarGroup.visible = false;
    this.catRoot.add(this.collarGroup);

    // 獨立封閉頭部：眼睛、耳朵、鬍鬚、配件與頭部共享同一 transform。
    this.headMount.position.set(0,HEAD_CY,CAT_HEAD_DEPTH_OFFSET);
    this.headMesh=new THREE.Mesh(makeCatHead(),this.furSystem.createMaterial('CAT_BODY',0,'head'));
    this.headMount.add(this.headMesh);
    this.catRoot.add(this.headMount);
    this.petMeshes.push(this.headMesh);

    // Catta v1.1 原始耳朵、曲面五官、閉眼與鬍鬚；與 TW 共用頭部座標。
    const earGeo=makeCattaEar(),innerGeo=makeCattaInnerEar();
    for(const s of [-1,1] as const){
      const g=new THREE.Group();
      g.position.set(s*.46*CATTA_SHAPE.earSpread*CATTA_HEAD_SCALE.x,.3*CATTA_HEAD_SCALE.y,-.04*CATTA_HEAD_SCALE.z);
      g.rotation.z=-s*.24;
      g.scale.copy(CATTA_HEAD_SCALE).multiplyScalar(CATTA_SHAPE.earSize);
      const mesh=new THREE.Mesh(earGeo,this.cattaEarOuter);mesh.scale.z=.5;g.add(mesh);
      const inner=new THREE.Mesh(innerGeo,this.cattaEarInner);inner.renderOrder=3;g.add(inner);
      this.headMount.add(g);this.ears.push({group:g,mesh,s,tilt:.24});this.petMeshes.push(mesh);
    }
    this.cattaFace=new CattaFace3D(this.headMount);
    for(const s of [-1,1] as const)for(let i=0;i<3;i++){
      const pivot=new THREE.Group();
      const x=s*.4,y=CATTA_SHAPE.eyeY*.35-.2+CATTA_SHAPE.whiskY-i*.085;
      const z=.7*Math.sqrt(Math.max(.03,1-(x/.86)**2-(y/.66)**2));
      pivot.position.set(x,y,z+.008);pivot.rotation.set(0,-s*.52,s*(.2-i*.2));
      const pts=new THREE.QuadraticBezierCurve3(new THREE.Vector3(0,0,0),new THREE.Vector3(s*.24,.005,0),new THREE.Vector3(s*.44,-.075,0)).getPoints(14);
      pivot.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.slice(0,7)),8,.008,5),this.whiskerMat));
      pivot.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.slice(6)),10,.008,5),this.whiskerMat));
      pivot.scale.setScalar(.78);
      this.cattaFace.root.add(pivot);
    }

    // 8b) Sculpted 3D Gaming Headset (auto-equipped on PC game detection or manual toggle!)
    this.buildGamingHeadset();

    // 9) Graceful Tapered 3D KuroCat Tail (ZERO white border!)
    this.tailCurve = new THREE.CatmullRomCurve3(
      this.tailRestPts.map((q) => q.clone()),
      false,
      'catmullrom',
      0.5,
    );
    const initial=seatedTailControls(this.tailRoot.toArray());
    initial.forEach((q,i)=>this.tailRenderControls[i].set(...q).applyMatrix4(this.catRoot.matrixWorld));
    this.tailLimb=createCattaLimb(this.appearanceGroup,this.furSystem.createMaterial('TAIL'),1,true);

    // 10) Sleek Unified KuroCat Arms + Soft Sculpted Plush Paws (tuck neatly onto front belly when idle!)
    const toeGeo = new THREE.PlaneGeometry(0.024, 0.28);
    toeGeo.rotateX(-Math.PI / 2);
    for (const s of [-1, 1] as const) {
      const limb=createCattaLimb(this.appearanceGroup,this.furSystem.createMaterial('ARM',s),18);
      const paw = new THREE.Mesh(pawGeo, this.pawMat);
      paw.renderOrder = 20;
      for (const tx of [-0.28, 0.28]) {
        const toe = new THREE.Mesh(toeGeo, this.toeMat);
        toe.position.set(tx, 0.68, 0.70);
        toe.renderOrder = 21;
        paw.add(toe);
      }

      // Delicate subtle curved front-belly paw-tuck arc (signature KuroCat resting look from showcase-108key!)
      const tuckArc = new TaperTube3D(14, 4, this.tuckLineMat, 22);
      tuckArc.update(
        (t, out) => {
          const a = mix(-0.95, 0.95, t);
          out.set(Math.sin(a) * 0.145, -0.055 * Math.cos(a) - 0.02, 0.145);
        },
        () => 0.006,
      );
      this.appearanceGroup.add(paw, tuckArc.mesh);
      paw.visible=false; // 圓頭網格就是完整前掌，不再疊獨立球體。
      this.arms.push({
        s,
        limb,
        paw,
        tuckArc: tuckArc.mesh,
        // Cozy mid-lower plush flank shoulder (matches approved 2D 0.65/±43 proportions — shorter, cuter arms!)
        shoulderLocal: new THREE.Vector3(s*.25*CATTA_SHAPE.legGap*CATTA_UNIT,RIG_SHOULDER_Y,.19*CATTA_UNIT),
        shoulder: new THREE.Vector3(),
        c1: new THREE.Vector3(),
        c2: new THREE.Vector3(),
        hand: new THREE.Vector3(),
      });
    }

    const mkTrack = (side: -1 | 1): PawTrack3D => {
      const pos = this.seatedFrontFoot(side,new THREE.Vector3());
      return {
        side,
        pos,
        from: pos.clone(),
        last: pos.clone(),
        spring: new Spring3D(pos, 3.6, 0.78),
        keyId: null,
        t0: -100,
        dur: 0.08,
        down: false,
        lastActive: -100,
        tuckWeight: 1,
        supportWeight: 1,
      };
    };
    this.paws = { L: mkTrack(-1), R: mkTrack(1) };

    // 11) Comic anger mark 💢 sprite
    this.angerSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: getFxTexture('anger'), depthTest: false, transparent: true }),
    );
    this.angerSprite.renderOrder = 45;
    this.angerSprite.visible = false;
    this.appearanceGroup.add(this.angerSprite);
    for(let i=0;i<17;i++){const sprite=new THREE.Sprite(new THREE.SpriteMaterial({transparent:true,depthTest:false,depthWrite:false}));sprite.visible=false;sprite.renderOrder=46;this.appearanceGroup.add(sprite);this.motionSprites.push(sprite);}

    this.resize();
  }

  /**
   * Builds sculpted over-ear gaming headphones on `headMount`:
   * - Arched padded headband curves cleanly behind the cat's ears (zero ear clipping!)
   * - Plush memory-foam cushions hug the chubby cheeks with brushed-titanium yokes
   * - Luminous KuroCat-lime / cyan-RGB breathing LED rings + curved boom microphone
   */
  private buildGamingHeadset(): void {
    const shellMat = createHeadsetMaterial('#242934', 0.28, 0.28, '#8da4c9');
    const padMat = createHeadsetMaterial('#384050', 0.12, 0.16, '#7f8da6');
    const metalMat = createHeadsetMaterial('#a2afc4', 0.58, 0.34, '#e6f0ff');
    const boomMat = createHeadsetMaterial('#202530', 0.20, 0.20, '#7889a6');
    this.headsetShaderMats.push(shellMat, padMat, metalMat, boomMat);

    // 1) Main outer headband arch curving smoothly behind the upright cat ears!
    const archCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-0.745,0.09,-0.015),
        new THREE.Vector3(-0.635, 0.33, -0.068),
        new THREE.Vector3(-0.36, 0.495, -0.106),
        new THREE.Vector3(0.0,.62,-.114),
        new THREE.Vector3(0.36, 0.495, -0.106),
        new THREE.Vector3(0.635, 0.33, -0.068),
        new THREE.Vector3(0.745,0.09,-0.015),
      ],
      false,
      'centripetal',
    );
    const bandGeo = new THREE.TubeGeometry(archCurve, 44, 0.046, 14, false);
    // Flatten headband slightly in Z so it reads like a wide sleek esports strap rather than a wire!
    const bPos = bandGeo.attributes.position;
    for (let i = 0; i < bPos.count; i++) {
      const z = bPos.getZ(i);
      const y = bPos.getY(i);
      const crownW = smoothstep(0.18, 0.52, y);
      bPos.setZ(i, z - crownW * 0.012);
    }
    bandGeo.computeVertexNormals();
    const bandMesh = new THREE.Mesh(bandGeo, shellMat);
    this.headsetGroup.add(bandMesh);

    // Soft plush inner headband cushion under the crown
    const padPts: THREE.Vector3[] = [];
    for (let i = 0; i <= 14; i++) {
      const u = mix(0.24, 0.76, i / 14);
      const p = archCurve.getPoint(u);
      padPts.push(new THREE.Vector3(p.x * 0.96, p.y - 0.036, p.z + 0.012));
    }
    const innerPadGeo = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(padPts, false, 'centripetal'),
      24,
      0.032,
      12,
      false,
    );
    this.headsetGroup.add(new THREE.Mesh(innerPadGeo, padMat));

    // Brushed-titanium headband slider arms + accent bridge trim
    for (const s of [-1, 1] as const) {
      const sliderPts = [
        archCurve.getPoint(s < 0 ? 0.02 : 0.98),
        archCurve.getPoint(s < 0 ? 0.09 : 0.91),
        archCurve.getPoint(s < 0 ? 0.16 : 0.84),
      ];
      const sliderGeo = new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(sliderPts),
        12,
        0.052,
        12,
        false,
      );
      this.headsetGroup.add(new THREE.Mesh(sliderGeo, metalMat));
    }

    // 2) Sculpted Over-Ear Plush Earcups (Left -1 & Right +1)
    const cushionGeo = new THREE.TorusGeometry(0.145, 0.058, 16, 28);
    cushionGeo.rotateY(Math.PI / 2);

    const shellGeo = new THREE.SphereGeometry(0.185, 24, 18);
    const rimGeo = new THREE.TorusGeometry(0.155, 0.022, 12, 28);
    rimGeo.rotateY(Math.PI / 2);

    const ledRingGeo = new THREE.TorusGeometry(0.112, 0.015, 10, 32);
    ledRingGeo.rotateY(Math.PI / 2);

    const centerCapGeo = new THREE.CylinderGeometry(0.068, 0.078, 0.032, 20);
    centerCapGeo.rotateZ(Math.PI / 2);

    const dotGeo = new THREE.SphereGeometry(0.024, 12, 10);

    for (const s of [-1, 1] as const) {
      const cup = new THREE.Group();
      cup.position.set(s * 0.652, 0.045, 0.012);
      cup.rotation.set(0, s * 0.08, -s * 0.10);

      // Squishy memory-foam cushion hugging the cheek
      const cushion = new THREE.Mesh(cushionGeo, padMat);
      cushion.scale.set(0.95, 1.18, 0.94);
      cup.add(cushion);

      // Matte-charcoal domed outer housing
      const shell = new THREE.Mesh(shellGeo, shellMat);
      shell.position.set(s * 0.048, 0, 0);
      shell.scale.set(0.56, 1.12, 0.90);
      cup.add(shell);

      // Metallic bevel trim collar
      const rim = new THREE.Mesh(rimGeo, metalMat);
      rim.position.set(s * 0.068, 0, 0);
      rim.scale.set(0.85, 1.12, 0.91);
      cup.add(rim);

      // Outer brushed-metal badge plate
      const cap = new THREE.Mesh(centerCapGeo, metalMat);
      cap.position.set(s * 0.132, 0, 0);
      cap.scale.set(1.0, 1.08, 0.92);
      cup.add(cap);

      // Luminous reactive gaming LED ring + center emblem dot!
      const ledRing = new THREE.Mesh(ledRingGeo, this.headsetLedMat);
      ledRing.position.set(s * 0.138, 0, 0);
      ledRing.scale.set(1.0, 1.10, 0.92);
      cup.add(ledRing);

      const ledDot = new THREE.Mesh(dotGeo, this.headsetLedMat);
      ledDot.position.set(s * 0.150, 0, 0);
      ledDot.scale.set(0.45, 1.0, 1.0);
      cup.add(ledDot);

      // Yoke hinge knob joining earcup to headband slider
      const yoke = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.042, 0.09, 12), metalMat);
      yoke.position.set(s * 0.032, 0.195, -0.025);
      yoke.rotation.z = s * 0.16;
      cup.add(yoke);

      this.headsetGroup.add(cup);
    }

    // 3) Sleek Curved Gaming Boom Microphone extending from the left earcup (-X)
    const micCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.64, -0.065, 0.075),
      new THREE.Vector3(-0.585, -0.148, 0.31),
      new THREE.Vector3(-0.415, -0.168, 0.495),
      new THREE.Vector3(-0.235, -0.132, 0.562),
    ]);
    const micArm = new THREE.Mesh(new THREE.TubeGeometry(micCurve, 22, 0.017, 10, false), boomMat);
    this.headsetGroup.add(micArm);

    const micJoint = new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 10), metalMat);
    micJoint.position.set(-0.645, -0.062, 0.072);
    this.headsetGroup.add(micJoint);

    // Plush foam mic windscreen capsule + tiny glowing mint-cyan mic-active LED tip
    const micTip = new THREE.Mesh(new THREE.SphereGeometry(0.044, 16, 12), padMat);
    micTip.position.set(-0.222, -0.128, 0.568);
    micTip.scale.set(1.32, 0.88, 0.88);
    micTip.rotation.set(0, -0.35, 0.22);
    this.headsetGroup.add(micTip);

    const micLed = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), this.headsetMicLedMat);
    micLed.position.set(-0.172, -0.118, 0.588);
    this.headsetGroup.add(micLed);

    this.headsetGroup.visible = false;
    this.headMount.add(this.headsetGroup);
  }

  private makePlushPawGeo():THREE.SphereGeometry{
    return new THREE.SphereGeometry(1,40,28);
  }

  /** Exact piecewise-linear radius of our continuous KuroCat Lathe profile at body-local height y ∈ [0, BODY_H]. */
  private surfaceZ(x:number,y:number):number{
    return catFaceDepth(x,y);
  }

  private makeCurvedFacePatchGeo(
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    zOffset: number,
    segs = 16,
  ): THREE.PlaneGeometry {
    const geo = new THREE.PlaneGeometry(2, 2, segs, segs);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const u = pos.getX(i);
      const v = pos.getY(i);
      const x = cx + u * rx;
      const y = cy + v * ry;
      pos.setXYZ(i, x, y, this.surfaceZ(x, y) + zOffset);
    }
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    return geo;
  }

  private spineWeight(y: number): number {
    return smoothstep(0.14, 1.75, y) ** 1.45;
  }

  private sinkWeight(y: number): number {
    return smoothstep(0.18, BODY_H, y);
  }

  private updateKeyboardReach(dt:number,mousing:boolean):void{
    const h=RIG_SHOULDER_Y,goals:{shoulder:number[];target:number[];weight:number}[]=[];
    if(!this.privacyMode&&!this.appearancePose.active&&this.sleepAmt<.01&&this.scruffAmount===0&&!this.lifePose.dragging){
      this.catRoot.updateWorldMatrix(true,false);
      for(const arm of this.arms){
        const paw=arm.s<0?this.paws.L:this.paws.R,mouse=arm.s<0&&mousing;
        if(!mouse&&!(paw.keyId&&paw.down))continue;
        const section=torsoSection(arm.shoulderLocal.y),local=new THREE.Vector3(arm.s*forelimbRootX(section.width,cattaWalkingPawRadius(1),this.catRoot.scale.x),arm.shoulderLocal.y,section.center+section.depth*.43);
        const sh=this.catRoot.worldToLocal(this.attachLocal(local,new THREE.Vector3())).addScaledVector(this.reachOffset,-chestInfluence(local.y/h));
        const target=mouse?this.desk.mouseTopWorld(new THREE.Vector3()):this.desk.keyTopWorld(paw.keyId!,new THREE.Vector3());
        this.catRoot.worldToLocal(target);
        goals.push({shoulder:[sh.x,sh.y,sh.z],target:[target.x,target.y,target.z],weight:1});
      }
    }
    const [x,y,z]=limitChestLean(solveChestReach(goals,h,[[-h*.32,h*.32],[-h*.12,0],[0,h*.32]]),h);
    this.reachOffset.lerp(this.tmpV3.set(x,y,z),1-Math.exp(-18*Math.max(0,dt)));
  }

  /** Map one original rest-space station to the exact new torso cross-section.
   * Used by the existing mesh and by all attachment roots; no camera-dependent offsets.
   */
  private scruffLocal(local:THREE.Vector3,out:THREE.Vector3):THREE.Vector3{
    const y=clamp(local.y,0,CAT_TORSO_TOP),sec=torsoSection(y),t=y/CAT_TORSO_TOP;
    return out.set(...scruffTorsoPoint3D(t,sec.width>1e-6?local.x/sec.width:0,sec.depth>1e-6?(local.z-sec.center)/sec.depth:0));
  }
  private attachLocal(local: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
    const w = this.spineWeight(local.y),reach=chestInfluence(local.y/RIG_SHOULDER_Y);
    const swell =
      1 +
      this.bend.bellySwell * smoothstep(1.30, 0.65, local.y) * smoothstep(0.0, 0.25, local.y);
    this.catRoot.updateWorldMatrix(true,false);
    out.set(
      local.x * swell + this.bend.x * w+this.reachOffset.x*reach,
      local.y * (1 - this.bend.squash * this.sinkWeight(local.y))+this.reachOffset.y*reach,
      local.z * swell + this.bend.z * w+this.reachOffset.z*reach,
    );
    // 僅拎起期間：附著點必須與 GPU 軀幹使用同一個局部變形。
    if(this.scruffAmount>0)out.lerp(this.scruffLocal(local,new THREE.Vector3()),this.scruffAmount);
    return out.applyMatrix4(this.catRoot.matrixWorld);
  }

  /**
   * 只變形軀幹。上頸部逐漸跟隨獨立頭部轉軸；頭部本身由 headMount 剛性變換。
   */
  private deformCatBody():void{
    (this.furSystem.uniforms.uTorsoBend.value as THREE.Vector4).set(this.bend.x,this.bend.z,this.bend.squash,this.bend.bellySwell);
    (this.furSystem.uniforms.uTorsoRotation.value as THREE.Vector3).set(this.headRot.pitch,this.headRot.yaw,this.headRot.roll);
    (this.furSystem.uniforms.uChestReach.value as THREE.Vector3).copy(this.reachOffset);
  }

  private refreshBodyHitMesh(): void {
    const pose=[this.bend.x,this.bend.z,this.bend.squash,this.bend.bellySwell,this.headRot.pitch,this.headRot.yaw,this.headRot.roll,this.reachOffset.x,this.reachOffset.y,this.reachOffset.z,this.scruffAmount,this.restRigWeight,this.restRigWeight>0?JSON.stringify(this.restRigShape):''].join(',');
    if(pose===this.hitPoseSignature)return;
    this.hitPoseSignature=pose;
    const pos=this.bodyHitMesh.geometry.attributes.position.array as Float32Array;
    const src = this.bodyRestPos;
    const { x: bx, z: bz, squash, bellySwell } = this.bend;
    const { pitch, yaw, roll } = this.headRot;
    const wHead = this.spineWeight(HEAD_CY);
    const sHead = this.sinkWeight(HEAD_CY);
    const headSinkY = HEAD_CY * (1 - squash * sHead);

    for (let i = 0; i < pos.length; i += 3) {
      const x0 = src[i];
      const y0 = src[i + 1];
      const z0 = src[i + 2];

      // 深入頭部內的上頸部共享頭部變換，外露胸腹仍可柔性前傾。
      const headW = smoothstep(1.14, 1.44, y0);
      const w = mix(this.spineWeight(y0), wHead, headW);
      const sw = this.sinkWeight(y0);
      const swell =
        1 + bellySwell * smoothstep(1.30, 0.65, y0) * smoothstep(0.0, 0.25, y0);

      let px = x0 * swell;
      let py = y0;
      let pz = z0 * swell;

      if (headW > 0.001) {
        this.tmpEuler.set(pitch * headW, yaw * headW, roll * headW, 'YXZ');
        this.tmpQuat.setFromEuler(this.tmpEuler);
        this.tmpRotV.set(px, py - HEAD_CY, pz).applyQuaternion(this.tmpQuat);
        px = this.tmpRotV.x;
        py = this.tmpRotV.y + HEAD_CY;
        pz = this.tmpRotV.z;
      }

      const torsoY = py * (1 - squash * sw);
      const headRigidY = py - HEAD_CY + headSinkY;

      const reach=chestInfluence(y0/RIG_SHOULDER_Y);
      pos[i] = px + bx * w+this.reachOffset.x*reach;
      pos[i + 1] = mix(torsoY, headRigidY, headW)+this.reachOffset.y*reach;
      pos[i + 2] = pz + bz * w + CAT_HEAD_DEPTH_OFFSET*headW+this.reachOffset.z*reach;
      if(this.scruffAmount>0){const q=this.scruffLocal(new THREE.Vector3(x0,y0,z0),new THREE.Vector3());pos[i]=mix(pos[i],q.x,this.scruffAmount);pos[i+1]=mix(pos[i+1],q.y,this.scruffAmount);pos[i+2]=mix(pos[i+2],q.z,this.scruffAmount);}
      else if(this.restRigWeight>0){const k=i/3,grid=45*57,t=k<grid?Math.floor(k/57)/44:1,a=k<grid?(k%57)/56*Math.PI*2:0;
        const q=sleepTorsoPoint(this.restRigShape,t,k<grid?Math.cos(a):0,k<grid?Math.sin(a):0);
        for(let j=0;j<3;j++)pos[i+j]=mix(pos[i+j],q[j],this.restRigWeight);}
    }

    this.bodyHitMesh.geometry.attributes.position.needsUpdate=true;
    this.bodyHitMesh.geometry.computeBoundingSphere();
  }

  private placeHeadAndCollar(updateGeometry=true): void {
    const wHead = this.spineWeight(HEAD_CY);
    const sHead = this.sinkWeight(HEAD_CY);
    this.headMount.position.set(
      this.bend.x * wHead,
      HEAD_CY * (1 - this.bend.squash * sHead),
      this.bend.z * wHead+CAT_HEAD_DEPTH_OFFSET,
    ).add(this.reachOffset);
    this.headMount.rotation.set(this.headRot.pitch, this.headRot.yaw, this.headRot.roll, 'YXZ');
    // 原頭部不縮小、不複製。抓握點從背側被拉高，臉自然移到前下方。
    if(this.scruffAmount>0){
      this.headMount.position.lerp(new THREE.Vector3(...SCRUFF_3D.head),this.scruffAmount);
      this.headMount.quaternion.slerp(new THREE.Quaternion().setFromEuler(new THREE.Euler(SCRUFF_3D.headPitch,SCRUFF_3D.headYaw,SCRUFF_3D.headRoll,'YXZ')),this.scruffAmount);
    }

    if(updateGeometry&&this.collarGroup.visible&&!(this.appearancePose.active&&this.appearancePose.stand>0))this.updateCollarSurface();
  }

  /** 與 furShader3d 的 twDeformTorso 相同座標系；用實際變形後的頸部取樣，而不是攝影機偏移或固定圓環。 */
  private collarSeatedPoint(t:number,a:number,out:THREE.Vector3):THREE.Vector3{
    const y=t*CAT_TORSO_TOP,s=torsoSection(y),headW=smoothstep(1.14,1.44,y),w=mix(this.spineWeight(y),this.spineWeight(HEAD_CY),headW);
    const swell=1+this.bend.bellySwell*smoothstep(1.30,.65,y)*smoothstep(0,.25,y);
    out.set(Math.cos(a)*s.width*swell,y,(s.center+Math.sin(a)*s.depth)*swell);
    if(headW>.001){this.tmpEuler.set(this.headRot.pitch*headW,this.headRot.yaw*headW,this.headRot.roll*headW,'YXZ');out.y-=HEAD_CY;out.applyQuaternion(this.tmpQuat.setFromEuler(this.tmpEuler));out.y+=HEAD_CY;}
    out.y=mix(out.y*(1-this.bend.squash*this.sinkWeight(y)),out.y-HEAD_CY+HEAD_CY*(1-this.bend.squash*this.sinkWeight(HEAD_CY)),headW);
    out.x+=this.bend.x*w;out.z+=this.bend.z*w+CAT_HEAD_DEPTH_OFFSET*headW;
    return out.addScaledVector(this.reachOffset,chestInfluence(y/RIG_SHOULDER_Y));
  }
  private collarSurfacePoint(t:number,a:number,out:THREE.Vector3):THREE.Vector3{
    this.collarSeatedPoint(t,a,out);
    const p=this.appearancePose;
    if(p.stand>0)return out.lerp(new THREE.Vector3(...handoverTorso3D(p,t,a)),p.stand);
    if(this.scruffAmount>0)return out.lerp(new THREE.Vector3(...scruffTorsoPoint3D(t,Math.cos(a),Math.sin(a))),this.scruffAmount);
    if(this.restRigWeight>0)return out.lerp(new THREE.Vector3(...sleepTorsoPoint(this.restRigShape,t,Math.cos(a),Math.sin(a))),this.restRigWeight);
    return out;
  }
  private updateCollarSurface():void{
    // 非交接姿勢完全沿用 640ba56 的弧線、位置、半徑與掛點。
    if(this.appearancePose.active&&this.appearancePose.stand>0){this.updateHandoverCollarSurface();return;}
    const y=this.collarY-.18*clamp(this.headRot.pitch+.06,0,.45),station=clamp(y/CAT_TORSO_TOP,.64,.90);
    // 兩隻交接角色各自的頸部截面、姿勢混合量與毛色；項圈不再共享坐姿位置。
    const p=new THREE.Vector3(),opposite=new THREE.Vector3(),normal=new THREE.Vector3();
    const radius=(t:number)=>.032*(.28+.72*smoothstep(0,.22,Math.min(t,1-t)));
    const surface=(a:number,out:THREE.Vector3,r=.032)=>{
      const v=clamp((a-Math.PI/2)/1.35,-1,1);
      const ring=clamp(station+.012*(1-Math.cos(v*1.35))/CAT_TORSO_TOP,.64,.92);
      this.collarSurfacePoint(ring,a,out);this.collarSurfacePoint(ring,a+Math.PI,opposite);
      normal.copy(out).sub(opposite).normalize();return out.addScaledVector(normal,r+.003);
    };
    this.collarGroup.position.set(0,0,0);this.collarGroup.rotation.set(0,0,0);this.collarGroup.scale.setScalar(1);
    // 恢復原前側 2.7 rad 弧、兩端收細及原圓頭；只更換附著點，不新增全環。
    this.collarBand.update((t,out)=>{surface(Math.PI/2+mix(-1.35,1.35,t),out,radius(t));},radius);
    // 鈴鐺固定於同一條項圈的腹側掛點，不受項圈橢圓縮放。躺姿下方空間不足時向較高一側滑動。
    let angle=Math.PI/2;
    this.catRoot.updateWorldMatrix(true,false);
    const gravity=new THREE.Vector3(0,-1,0).transformDirection(this.catRoot.matrixWorld.clone().invert());
    const world=new THREE.Vector3();
    if(this.restRigWeight>.01){
      let best=-Infinity;
      for(let i=-4;i<=4;i++){const a=Math.PI/2+i*.19;surface(a,p);world.copy(p).applyMatrix4(this.catRoot.matrixWorld);const clearance=world.y-this.homePos.y;const score=Math.min(clearance,.19)-Math.abs(i)*.006;if(score>best){best=score;angle=a;}}
    }
    surface(angle,p);this.bellGroup.position.copy(p).addScaledVector(normal,.012);
    const down=gravity.clone().addScaledVector(normal,Math.max(0,.22-gravity.dot(normal))).normalize();
    // 鈴鐺朝下但不沿頸部內側穿入；顯示與遮擋由正常深度測試處理。
    // 鈴鐺正面維持朝頸部外側，原本的槽線與高光不會跟著任意扭轉。
    const up=down.clone().negate(),front=normal.clone().addScaledVector(up,-normal.dot(up)).normalize();
    if(front.lengthSq()<1e-6)front.set(0,0,1);const right=new THREE.Vector3().crossVectors(up,front).normalize();front.crossVectors(right,up).normalize();
    this.bellGroup.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right,up,front));
  }

  /** 僅 3D 交接：沿頸部表面避開實際頭部，不移動頭部或改身體比例。 */
  private updateHandoverCollarSurface():void{
    const stand=clamp(this.appearancePose.stand,0,1);
    const y=this.collarY-.18*clamp(this.headRot.pitch+.06,0,.45);
    const seat=clamp(y/CAT_TORSO_TOP,.64,.90),station=mix(seat,.83,stand);
    const halfArc=mix(1.35,Math.PI-.035,stand);
    const radius=(t:number)=>.032*(.28+.72*smoothstep(0,.22,Math.min(t,1-t)));
    const opposite=new THREE.Vector3(),normal=new THREE.Vector3(),probe=new THREE.Vector3();
    const invHead=this.headMount.quaternion.clone().invert(),headLocal=new THREE.Vector3();
    const candidate=(ring:number,angle:number,out:THREE.Vector3,r:number)=>{
      this.collarSurfacePoint(ring,angle,out);this.collarSurfacePoint(ring,angle+Math.PI,opposite);
      normal.copy(out).sub(opposite).normalize();
      return out.addScaledVector(normal,r+.003);
    };
    const outsideHead=(q:THREE.Vector3,r:number)=>{
      headLocal.copy(q).sub(this.headMount.position).applyQuaternion(invHead);
      const margin=r+.008;
      return (headLocal.x/(CAT_HEAD_RADII.x+margin))**2+(headLocal.y/(CAT_HEAD_RADII.y+margin))**2+(headLocal.z/(CAT_HEAD_RADII.z+margin))**2>=1;
    };
    const surface=(angle:number,out:THREE.Vector3,r=.032)=>{
      const v=clamp((angle-Math.PI/2)/halfArc,-1,1);
      const nominal=clamp(station+.012*(1-Math.cos(v*1.35))/CAT_TORSO_TOP,.64,.92);
      let target=nominal;
      // 只把與頭部重疊的段落沿實際脊柱後移；安全的腹側掛點保持原位。
      if(!outsideHead(candidate(nominal,angle,probe,r),r)){
        let inside=nominal;
        for(let ring=nominal-.015;ring>=.43;ring-=.015){
          if(outsideHead(candidate(ring,angle,probe,r),r)){
            let lo=ring,hi=inside;
            for(let k=0;k<10;k++){const mid=(lo+hi)*.5;if(outsideHead(candidate(mid,angle,probe,r),r))lo=mid;else hi=mid;}
            target=lo;break;
          }
          inside=ring;
        }
      }
      return candidate(mix(nominal,target,smoothstep(0,.42,stand)),angle,out,r);
    };
    this.collarGroup.position.set(0,0,0);this.collarGroup.rotation.set(0,0,0);this.collarGroup.scale.setScalar(1);
    this.collarBand.update((t,out)=>{surface(Math.PI/2+mix(-halfArc,halfArc,t),out,radius(t));},radius);
    const p=new THREE.Vector3();surface(Math.PI/2,p);
    this.bellGroup.position.copy(p).addScaledVector(normal,.012);
    this.catRoot.updateWorldMatrix(true,false);
    const gravity=new THREE.Vector3(0,-1,0).transformDirection(this.catRoot.matrixWorld.clone().invert());
    const down=gravity.clone().addScaledVector(normal,Math.max(0,.22-gravity.dot(normal))).normalize();
    const up=down.clone().negate(),facing=normal.clone().lerp(new THREE.Vector3(0,0,1),stand);
    const front=facing.addScaledVector(up,-facing.dot(up));
    if(front.lengthSq()<1e-6){front.set(0,0,1).addScaledVector(up,-up.z);if(front.lengthSq()<1e-6)front.set(1,0,0).addScaledVector(up,-up.x);}
    front.normalize();const right=new THREE.Vector3().crossVectors(up,front).normalize();front.crossVectors(right,up).normalize();
    this.bellGroup.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right,up,front));
  }

  // ---- Public API ----

  public resize(): void {
    if(this.appearanceActor)return;
    const {w,h}=renderViewport(this.canvas,this.embedded);
    const dpr=Math.min(2,this.pixelRatioLimit,window.devicePixelRatio||1);
    const ratioChanged=this.renderer.getPixelRatio()!==dpr;
    if(ratioChanged)this.renderer.setPixelRatio(dpr);
    if(ratioChanged||this.viewW!==w||this.viewH!==h)this.renderer.setSize(w,h,false);
    this.viewW=w;this.viewH=h;this.camera.aspect=w/h;
    this.cameraFitKey='';
    this.updateCameraFrame(this.sOrbitAz.x*Math.PI/180,this.sOrbitEl.x*Math.PI/180);
  }

  /** Convert the shared path to a ground-plane distance; do not unproject a
   * floating screen-space translation, which makes the paws hover under orbit. */
  private syncAppearanceGround(actor:TapPetEngine3D):void{
    const p=actor.appearancePose,bounds=this.desk.getHandoverDeskBounds();
    // 固定桌面 X 軸，不能以目前相機的 right vector 當走路方向。
    actor.appearanceRight.set(1,0,0);
    const unit=actor.appearanceGroundUnit=3.18;
    const frame=sharedRenderFrame(this.desk.getLayoutId(),this.viewW,this.viewH,this.embedded,this.renderScale);
    const worldPerPixel=this.desk.getBoardWidth()/Math.max(1,frame.keyboardWidth),boardCenter=this.desk.boardGroup.position.x;
    const min=boardCenter-frame.keyboardCenterX*worldPerPixel,max=boardCenter+(this.viewW-frame.keyboardCenterX)*worldPerPixel;
    const limits=handoverTravelBounds(actor.homePos.x,min,max,bounds.left,bounds.right,1.65,unit);
    actor.appearanceGroundLeft=limits.left;actor.appearanceGroundRight=limits.right;
    // 四足站姿前向包絡；一般坐姿仍回到原位。
    actor.appearanceRearLane=handoverRearLane(bounds.rear,actor.homePos.z,1.42*actor.catRoot.scale.x,.055);
    const [x,z]=handoverGround2D(p,limits.left,limits.right,actor.appearanceRearLane,unit);
    actor.appearanceGroundX=x;actor.appearanceGroundZ=z;
  }
  private placeAppearanceActor(actor:TapPetEngine3D):void{
    const p=actor.appearancePose,g=actor.appearanceGroup;g.visible=!p.hidden;
    this.syncAppearanceGround(actor);
    g.position.set(actor.appearanceGroundX*actor.appearanceGroundUnit,0,actor.appearanceGroundZ*actor.appearanceGroundUnit);
  }
  /** Articulate the actual torso from sit to stand. The head remains upright,
   * and both front/hind feet use ground targets independent of the torso lift. */
  private applyWalkingTorso():void{
    const p=this.appearancePose,w=p.stand;
    if(w<=0&&!this.appearanceWasStanding)return;
    this.appearanceWasStanding=w>0;
    const yaw=p.facing*Math.PI/2;
    this.appearanceForward.set(Math.sin(yaw),0,Math.cos(yaw));
    // Yaw changes heading only. The torso changes shape, never falls forward.
    this.catRoot.rotation.set(0,yaw,0,'YXZ');
    this.catRoot.position.copy(this.homePos);
    this.catRoot.updateMatrixWorld(true);
  }
  /** Shared cap center for all walking paws; follow the cat's heading, not
   * camera/world Z. The front paw's ordinary seated offset stays unchanged. */
  /** 清醒坐姿是承重姿態，不是蜷爪。肩根留在胸口內，腳掌沿身體中線成對落地。
   * 支撐點不受呼吸、頭部追視或胸部微動影響；只有離開坐姿才重新尋找目標。
   */
  private seatedFrontFoot(side:-1|1,out:THREE.Vector3):THREE.Vector3{
    const section=torsoSection(RIG_SHOULDER_Y);
    const front=Math.max(section.front,torsoSection(.40).front);
    this.catRoot.updateWorldMatrix(true,false);
    out.set(side*seatedPawHalfSpan(cattaWalkingPawRadius(1),this.catRoot.scale.x),0,front+SEATED_FOREPAW_CLEARANCE).applyMatrix4(this.catRoot.matrixWorld);
    // pawCapCenter 的既有偏移只在繪製時加回；圓頭底部稍壓平，形成真正承重面。
    out.y=this.homePos.y+.004+cattaWalkingPawRadius(1)*.68-.12*CATTA_SHAPE.footSize*CATTA_UNIT;
    out.z+=.09*CATTA_SHAPE.footSize*CATTA_UNIT;
    return out;
  }
  private pawCapCenter(foot:THREE.Vector3,out:THREE.Vector3):THREE.Vector3{
    const w=this.appearancePose.stand,back=.09*CATTA_SHAPE.footSize*CATTA_UNIT;
    out.copy(foot);out.y+=.12*CATTA_SHAPE.footSize*CATTA_UNIT;
    out.z-=back*(1-w);out.addScaledVector(this.appearanceForward,-back*w);
    return out;
  }
  private walkingFoot(index:number,rest:THREE.Vector3,out:THREE.Vector3):THREE.Vector3{
    const p=this.appearancePose,w=p.stand,unit=this.appearanceGroundUnit,scale=this.catRoot.scale.x,lane=this.appearanceRearLane;
    const sec=torsoSection(RIG_SHOULDER_Y),frontZ=Math.max(sec.front,torsoSection(.40).front)+SEATED_FOREPAW_CLEARANCE;
    const home=(pose:Readonly<AppearancePose>,i:number):[number,number]=>{
      const [x,,z]=handoverFoot3D(i,pose),yaw=pose.facing*Math.PI/2,side=i%2===0?-1:1;
      const sx=i<2?side*seatedPawHalfSpan(cattaWalkingPawRadius(1),scale):this.appearanceHindHome[i-2].x,sz=i<2?frontZ:this.appearanceHindHome[i-2].z;
      const lx=mix(sx,x,pose.stand),lz=mix(sz,z,pose.stand);
      return [scale*(lx*Math.cos(yaw)+lz*Math.sin(yaw))/unit,
        (scale*(-lx*Math.sin(yaw)+lz*Math.cos(yaw))+(i<2?.09*CATTA_SHAPE.footSize*CATTA_UNIT*(1-pose.stand):0))/unit];
    };
    const ground=(pose:Readonly<AppearancePose>)=>handoverGround2D(pose,this.appearanceGroundLeft,this.appearanceGroundRight,lane,unit);
    const key=[this.desk.getLayoutId(),scale,unit,lane].join(',');
    this.appearanceGaitPlan=felineGaitPlan(this.appearanceGaitPlan,p,this.appearanceGroundLeft,this.appearanceGroundRight,home,key,ground);
    const planned=sampleFelineFeet(this.appearanceGaitPlan,p,this.appearanceGroundX,this.appearanceGroundZ)[index];
    const [x,y,z]=handoverFoot3D(index,p);
    const contactY=this.homePos.y+.004+cattaWalkingPawRadius(1)*.68-.12*CATTA_SHAPE.footSize*CATTA_UNIT;
    if(planned){
      // 絕對落腳點扣除雙軸根位移，不再乘 stand 混合一次造成支撐腳滑動。
      this.appearanceFootLift[index]=planned.lift;
      out.set(this.homePos.x+planned.targetX*unit,mix(rest.y,contactY,w)+planned.lift*.19*w,this.homePos.z+planned.targetZ*unit);
    }else{
      const step=appearanceGroundFoot(p,index,this.appearanceGroundX);
      out.set(x,y,z).applyMatrix4(this.catRoot.matrixWorld);
      out.addScaledVector(this.appearanceRight,step.x*unit);out.y=contactY+step.lift*.19;
      out.lerp(rest,1-w);this.appearanceFootLift[index]=step.lift;
    }
    return out;
  }
  /** Same Catta vertex topology, independent standing cross-sections. Keep rest
   * attributes/UVs for coat patterns; use CPU normals only during the handover. */
  private updateHandoverTorso(updateGeometry:boolean):void{
    const p=this.appearancePose,w=p.stand,sw=this.restRigWeight,shadow=this.catShadow;
    // 接觸陰影隨睡姿轉向與長度改變，不能繼續停在原本坐姿的中心。
    const shadowWeight=w<=0&&this.scruffAmount===0&&this.stretchRigWeight===0?sw:0;
    shadow.position.set(this.homePos.x,this.homePos.y+.0027,this.homePos.z+.018);
    shadow.rotation.set(-Math.PI/2,0,0,'YXZ');shadow.scale.setScalar(.90);
    if(shadowWeight>0){
      const shape=this.restRigShape,f=sleepFrame(shape,.43),scale=this.catRoot.scale.x;
      shadow.position.x+=f.center[0]*scale*shadowWeight;
      shadow.position.z=mix(shadow.position.z,this.homePos.z+f.center[2]*scale,shadowWeight);
      shadow.rotation.y=shape.yaw*shadowWeight;
      shadow.scale.x=mix(.90,(2*f.width*scale+.55)/2.15,shadowWeight);
      shadow.scale.y=mix(.90,(shape.length*scale+.70)/1.75,shadowWeight);
    }
    if(w<=0&&this.scruffAmount>0){
      // 原 56×44 網格只上傳一次固定的拎起 morph target，GPU 沿正常坐姿平滑混合；
      // 每個環仍為封閉橢圓且高度單調，後頸是真正有厚度的背側收束。
      if(updateGeometry&&!this.scruffCpuTorso){
        const pos=this.bodyGeo.attributes.position,grid=45*57;
        for(let i=0;i<pos.count;i++){
          const t=i<grid?Math.floor(i/57)/44:1,a=i<grid?(i%57)/56*Math.PI*2:0;
          const q=scruffTorsoPoint3D(t,i<grid?Math.cos(a):0,i<grid?Math.sin(a):0);
          if(i>=grid){q[1]=SCRUFF_3D.grip[1];q[2]=SCRUFF_3D.grip[2];}
          pos.setXYZ(i,...q);
        }
        pos.needsUpdate=true;computeTorsoNormals(this.bodyGeo);this.bodyGeo.computeBoundingSphere();
        this.scruffCpuTorso=true;this.handoverCpuTorso=true;
      }
      this.furSystem.uniforms.uHandoverCpu.value=this.scruffAmount;return;
    }
    this.scruffCpuTorso=false;
    if(w<=0&&sw>0){
      // 原身體網格、拓撲與 rest-space 花紋保持不變；使用當下睡姿截面作連續形變。
      const posture=this.restRigShape;
      if(updateGeometry){
        const pos=this.bodyGeo.attributes.position,grid=45*57;
        // 每個縱向環只計算一次呼吸與承重截面，不重複計算 57 次。
        for(let row=0;row<=44;row++){
          const f=sleepFrame(posture,row/44);
          for(let col=0;col<=56;col++){const a=col/56*Math.PI*2;pos.setXYZ(row*57+col,...sleepRingPoint(f,Math.cos(a),Math.sin(a)));}
        }
        pos.setXYZ(grid,...sleepFrame(posture,1).center);
        pos.needsUpdate=true;computeTorsoNormals(this.bodyGeo);this.bodyGeo.computeBoundingSphere();this.handoverCpuTorso=true;
      }
      this.furSystem.uniforms.uHandoverCpu.value=sw;
      const h=sleepHead(posture);
      this.headMount.position.lerp(new THREE.Vector3(...h.center),sw);
      this.headMount.quaternion.slerp(new THREE.Quaternion().setFromEuler(new THREE.Euler(h.pitch,h.yaw,h.roll,'YXZ')),sw);
      return;
    }
    if(w<=0){
      if(this.handoverCpuTorso){
        const pos=this.bodyGeo.attributes.position,nor=this.bodyGeo.attributes.normal;
        (pos.array as Float32Array).set(this.bodyRestPos);(nor.array as Float32Array).set(this.handoverRestNormal);
        pos.needsUpdate=nor.needsUpdate=true;this.bodyGeo.computeBoundingSphere();
        this.furSystem.uniforms.uHandoverCpu.value=0;this.handoverCpuTorso=false;
      }
      return;
    }
    if(updateGeometry){
      // Upload standing target; GPU blends with the exact normal idle geometry.
      const pos=this.bodyGeo.attributes.position,arr=pos.array as Float32Array;
      const grid=(44+1)*(56+1);
      for(let i=0;i<pos.count;i++){
        const t=i<grid?Math.floor(i/57)/44:1,a=i<grid?(i%57)/56*Math.PI*2:0;
        const target=handoverTorso3D(p,t,a);
        if(i>=grid){const a=handoverTorso3D(p,1,0),b=handoverTorso3D(p,1,Math.PI);target[0]=0;target[1]=(a[1]+b[1])*.5;target[2]=(a[2]+b[2])*.5;}
        const j=i*3;arr[j]=target[0];arr[j+1]=target[1];arr[j+2]=target[2];
      }
      pos.needsUpdate=true;computeTorsoNormals(this.bodyGeo);this.bodyGeo.computeBoundingSphere();
      this.handoverCpuTorso=true;
    }
    this.furSystem.uniforms.uHandoverCpu.value=w;
    const head=handoverHead3D(p);
    this.headMount.position.lerp(this.tmpV3.set(...head),w);
  }
  private handoverJoint(index:number,rest:THREE.Vector3):THREE.Vector3{
    const target=new THREE.Vector3(...handoverJoint3D(this.appearancePose,index)).applyMatrix4(this.catRoot.matrixWorld);
    return rest.lerp(target,this.appearancePose.stand);
  }
  public renderAppearanceTerminal():void{this.update(0,true);this.renderAppearanceFrame();}
  private renderAppearanceFrame():void{
    const scruff=sampleScruffPose(this.lifePose.drag,this.lifePose.dragging,this.elapsed,this.kinkTail);
    this.canvas.dataset.scruffPhase=scruff.phase;
    this.canvas.dataset.sleepPosture=this.sleepAmt>.001?this.lifePose.sleepPosture.id:'awake';
    this.canvas.dataset.sleepTransition=this.lifePose.sleepPosture.transitioning?'true':'false';
    this.canvas.dataset.stretchRig=String(this.stretchRigWeight);
    if(scruff.active&&!this.appearancePose.active&&!this.appearancePartner){
      // 只有正式場景的一隻貓。軀幹、頭、耳、四足、尾巴、配件一起繞後頸支點，
      // 不複製模型、不換相機、不限制環視。鍵鼠及效果只暫時不繪製。
      const group=this.appearanceGroup,position=group.position.clone(),rotation=group.quaternion.clone();
      const hidden=[this.desk.deskGroup,this.catShadow,this.angerSprite,...this.motionSprites,...this.spectrumBars,...this.popups.map(p=>p.sprite),...this.fxList.map(f=>f.sprite)];
      const visibility=hidden.map(o=>o.visible);
      const pivot=new THREE.Vector3(0,HEAD_CY+.08,-.13).lerp(new THREE.Vector3(...SCRUFF_3D.grip),scruff.amount).applyMatrix4(this.catRoot.matrix);
      const turn=new THREE.Quaternion().setFromEuler(new THREE.Euler(SCRUFF_3D.pitch*scruff.amount,SCRUFF_3D.yaw*scruff.amount,-scruff.swing,'YXZ'));
      try{
        hidden.forEach(o=>o.visible=false);
        group.quaternion.copy(turn);
        group.position.copy(pivot).sub(pivot.clone().applyQuaternion(turn));group.position.y+=SCRUFF_3D.lift*scruff.amount;
        group.updateMatrixWorld(true);
        this.renderer.render(this.scene,this.camera);
      }finally{
        hidden.forEach((o,i)=>o.visible=visibility[i]);
        group.position.copy(position);group.quaternion.copy(rotation);group.updateMatrixWorld(true);
      }
      return;
    }
    const partner=this.appearancePartner,actors=partner?[this,partner]:[this];
    if(!partner&&!this.appearancePose.active){this.renderer.render(this.scene,this.camera);return;}
    try{
      if(partner)this.scene.add(partner.appearanceGroup);
      for(const actor of actors)this.placeAppearanceActor(actor);
      // One depth buffer and one desk: the two actors occlude each other naturally.
      this.renderer.render(this.scene,this.camera);
    }finally{
      for(const actor of actors){const g=actor.appearanceGroup;g.position.set(0,0,0);g.visible=true;g.updateMatrixWorld(true);}
      if(partner)partner.scene.add(partner.appearanceGroup);
    }
  }
  /** 官網時間軸重播不建立第二個渲染迴圈；最後一步才更新幾何與畫布。 */
  setDemoReplayClock(_now:number|null):void{}
  advanceDemoReplay(dt:number,_now:number,draw:boolean):void{this.update(dt,draw);if(draw)this.renderAppearanceFrame();}
  resetDemoInputPose(_now:number):void{
    this.behavior.resetTimeline(this.elapsed*1000);this.lastInput=this.elapsed;this.lastKey=this.lastMouse=this.cursorActiveAt=this.curiousUntil=this.petUntil=this.elapsed-100;
    this.lastMouseNX=this.lastMouseNY=this.lastCursorRelX=this.lastCursorRelY=.5;this.cursorNdc.set(0,0);
    this.pointerSamples=[];this.lastSampleX=this.lastSampleY=null;this.lastSampleT=this.elapsed-100;
    this.petting=false;this.petX=this.rub=this.squintAmt=0;
  }
  public start(): void {
    if (this.rafId !== null || this.idleTimer !== null) return;
    this.lastFrameMs=performance.now();
    this.framePacer.reset();
    this.renderInterval=frameIntervalMs(0,false,true,this.performanceMode,this.gameActive,this.frameRateLimit);
    const tick=(nowMs:number)=>{
      this.rafId=null;
      if(!this.tickFrame)return;
      if(!this.framePacer.ready(nowMs,this.renderInterval)){
        this.rafId=this.requestFrame(tick);return;
      }
      const dt = Math.min(0.15, Math.max(0.001, (nowMs - this.lastFrameMs) / 1000));
      this.lastFrameMs = nowMs;
      const count = Math.max(1, Math.ceil(dt / 0.025));
      for (let i = 0; i < count; i++){this.update(dt/count,i===count-1);this.appearancePartner?.update(dt/count,i===count-1);}
      this.renderAppearanceFrame();

      // Smart 25fps idle throttle when calm > 3s so desktop 3D stays icy cool (~1-2% CPU/GPU)
      const busy = this.lifePose.dragging || this.lifePose.drag>.015 || this.appearancePose.active ||
        this.elapsed - this.lastInput < 3.0 ||
        this.elapsed - this.cursorActiveAt < 2.4 ||
        this.lifePose.anger>.01 || this.lifePose.phase==='wake' || this.lifePose.phase==='doze' ||
        this.petting ||
        this.elapsed < this.curiousUntil ||
        // 自發動作與眨眼正在播放時不降至閒置幀率；結束後再省電。
        this.lifePose.sleepPosture.transitioning || this.idleMotion.active || this.socialMotion.active || this.keyReaction.active || (this.musicPose.weight>.01&&this.sleepAmt<.98) || Math.abs(this.lifePose.dreamTwitch)>.01 ||
        this.stretchWeight > 0.005 ||
        this.lifePose.blinkActive || this.lifePose.startleWake>.001 ||
        this.popups.length > 0 ||
        this.fxList.some(fx => fx.kind !== 'z') ||
        this.keyHeld.size > 0 || this.leftMouseDown || this.rightMouseDown || this.middleMouseDown ||
        (this.sleepAmt > 0.02 && this.sleepAmt < 0.98) ||
        Math.abs(this.sOrbitAz.v) > 0.05 ||
        Math.abs(this.sOrbitEl.v) > 0.05;

      this.renderInterval=frameIntervalMs((this.elapsed-this.lastInput)*1000,this.sleepAmt>.98,busy,this.performanceMode,this.gameActive,this.frameRateLimit);
      const wait=Math.max(0,this.renderInterval-17-(performance.now()-nowMs));
      if(wait<=1)this.rafId=this.requestFrame(tick);
      else this.idleTimer=window.setTimeout(()=>{
        this.idleTimer=null;
        if(this.tickFrame)this.rafId=this.requestFrame(tick);
      },wait);
    };
    this.tickFrame = tick;
    this.behavior.begin(this.elapsed * 1000);
    this.lastInput = this.elapsed;
    this.rafId = this.requestFrame(tick);
  }

  public stop(): void {
    this.tickFrame = null;
    this.frameWatchdog.clear();
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.idleTimer !== null) {
      window.clearTimeout(this.idleTimer);
      this.idleTimer = null;
    }
  }

  /** Only used when the host retires this engine; all WebGL objects belong to its context. */
  private disposed=false;
  public dispose():void{
    if(this.disposed)return;this.disposed=true;
    this.stop();this.endAppearanceHandover();
    const geometries=new Set<THREE.BufferGeometry>();
    const materials=new Set<THREE.Material>();
    this.scene.traverse(obj=>{
      const mesh=obj as THREE.Mesh;
      if(mesh.geometry)geometries.add(mesh.geometry);
      if(mesh.material){for(const mat of Array.isArray(mesh.material)?mesh.material:[mesh.material])materials.add(mat);}
    });
    for(const geo of geometries)if(!this.appearanceActor||geo!==CAP_GEO)geo.dispose();
    for(const mat of materials)mat.dispose();
    // Shared texture caches may still be used by another preview renderer. Losing only
    // this context releases its GPU allocations without invalidating those other renderers.
    this.spatialView?.dispose();this.spatialView=null;
    this.furSystem.dispose();
    if(!this.appearanceActor){this.desk.dispose();this.renderer.dispose();this.renderer.forceContextLoss();}
    this.scene.clear();
  }

  public setCatSkin(skin: CatSkinConfig): void {
    this.currentSkin = skin;
    const p = resolveFurPalette3D(skin, this.renderStyle);
    // 保留八款既有花紋，減少塑膠高光與重陰影，呈現乾淨的平塗立體感。
    if (this.renderStyle === '3d') p.shade *= 0.18;
    this.currentPalette = p;
    this.furSystem.applyPalette(p, skin.spots || []);
    if(!this.appearanceActor)this.desk.setStyle(this.renderStyle);

    this.toeMat.color.set(p.toe);
    this.whiskerMat.color.set(p.whisker);
    this.whiskerMat.opacity = p.whiskerOpacity;
    this.lidArcMat.color.set(p.lid);
    this.squintMat.color.set(p.squintLine);
    this.tuckLineMat.color.set(p.isDarkFur ? '#b2b8c4' : '#7b6e64');
    this.tuckLineMat.opacity = p.isDarkFur ? 0.36 : 0.24;

    this.cattaFace.setPalette(p,skin.leftIrisColor,skin.rightIrisColor);
    this.cattaEarOuter.color.set(p.earOuter||p.fur);
    this.cattaEarInner.color.set(p.inner||p.fur);
    this.faceGroup.visible=false;
    if (p.nose) this.noseMat.color.set(p.nose);
    if (p.mouth) this.mouthMat.color.set(p.mouth);

    const lashCol = p.isDarkFur ? '#0b0c10' : p.lid;
    for (const e of this.eyes) {
      (e.mat.uniforms.uEyeTop.value as THREE.Color).set(p.eyeTop);
      (e.mat.uniforms.uEyeBottom.value as THREE.Color).set(p.eyeBottom);
      (e.mat.uniforms.uPupilCol.value as THREE.Color).set(p.pupil);
      (e.mat.uniforms.uLashCol.value as THREE.Color).set(lashCol);
      e.mat.uniforms.uIs3D.value = 0.0; // 平塗虹膜，不加玻璃反光層
      e.mat.uniforms.uLimbalAmt.value = p.isDarkFur ? 0.22 : 0.56;
    }
  }

  /** 只供不啟動動畫迴圈的獨立預覽引擎使用。 */
  public captureAppearancePreview(skin:CatSkinConfig):string{
    return this.captureStatePreview(skin,'idle','image/png');
  }

  /** 真實 3D 頭像：沿用待機姿態與材質，依頭 / 耳的投影重新構圖成 192×192。 */
  public captureHeadAvatar(skin:CatSkinConfig):string{
    // 先建立確定的中性姿態及正常相機，避免前一款貓的動作或配件殘留。
    return this.withPreparedPreview(skin,'idle',()=>{
    this.scene.updateMatrixWorld(true);
    const bounds=new THREE.Box3().setFromObject(this.headMesh);
    for(const ear of this.ears)bounds.expandByObject(ear.group);
    const lo=new THREE.Vector2(Infinity,Infinity),hi=new THREE.Vector2(-Infinity,-Infinity);
    for(const x of [bounds.min.x,bounds.max.x])for(const y of [bounds.min.y,bounds.max.y])for(const z of [bounds.min.z,bounds.max.z]){
      const p=new THREE.Vector3(x,y,z).project(this.camera);
      lo.min(new THREE.Vector2(p.x,p.y));hi.max(new THREE.Vector2(p.x,p.y));
    }
    const w=this.viewW,h=this.viewH;
    const side=Math.max((hi.x-lo.x)*w/2,(hi.y-lo.y)*h/2)*1.14;
    if(!Number.isFinite(side)||side<=0)throw new Error('3D 頭像投影範圍無效');
    const sx=w/side,sy=h/side,cx=(lo.x+hi.x)/2,cy=(lo.y+hi.y)/2-.035*side/h*2;
    const portraitCamera=this.camera.clone();
    // 只調整離屏相機的裁切區；不改正式桌寵的相機、視角或尺寸。
    const crop=new THREE.Matrix4().set(sx,0,0,-cx*sx,0,sy,0,-cy*sy,0,0,1,0,0,0,0,1);
    portraitCamera.projectionMatrix.premultiply(crop);
    portraitCamera.projectionMatrixInverse.copy(portraitCamera.projectionMatrix).invert();
    portraitCamera.updateMatrixWorld(true);
    const ratio=this.renderer.getPixelRatio();
    const portrait=document.createElement('canvas');portrait.width=portrait.height=192;
    const ctx=portrait.getContext('2d')!;
    try{
      this.renderer.setPixelRatio(1);this.renderer.setSize(192,192,false);
      this.renderer.render(this.scene,portraitCamera);
      ctx.drawImage(this.canvas,0,0,192,192);
      // 與 2.5D 一致的底部柔化；不把鍵鼠或整個桌寵縮入頭像。
      ctx.globalCompositeOperation='destination-in';
      const mask=ctx.createLinearGradient(0,0,0,192);mask.addColorStop(0,'#fff');mask.addColorStop(.72,'#fff');mask.addColorStop(1,'rgba(255,255,255,0)');
      ctx.fillStyle=mask;ctx.fillRect(0,0,192,192);
      const pixels=ctx.getImageData(0,0,192,192).data;
      let visible=0;for(let i=3;i<pixels.length;i+=4)if(pixels[i]>20)visible++;
      if(visible<500)throw new Error('3D 頭像渲染空白');
      return portrait.toDataURL('image/png');
    }finally{this.renderer.setPixelRatio(ratio);this.renderer.setSize(w,h,false);}
    });
  }

  private spatialView:SpatialView3D|null=null;
  private scruffAmount=0;
  private scruffCpuTorso=false;
  public renderSpatialDemo(sample:SpatialSample):void{
    const skin=this.currentSkin??DEFAULT_BUILTIN_CATS[0];this.spatialView??=new SpatialView3D();this.spatialView.render(this.renderer,sample,[skin,DEFAULT_BUILTIN_CATS.find(s=>s.id!==skin.id)!]);
  }
  public captureStatePreview(skin:CatSkinConfig,state:PreviewState3DId,mime='image/webp'):string{
    if(isSpatialId(state)){this.spatialView??=new SpatialView3D();this.spatialView.render(this.renderer,spatialPreview(state),[skin,DEFAULT_BUILTIN_CATS.find(s=>s.id!==skin.id)!]);return this.canvas.toDataURL(mime,.86);}
    return this.withPreparedPreview(skin,state,()=>{this.renderAppearanceFrame();return this.canvas.toDataURL(mime,.86);});
  }

  private withPreparedPreview<T>(skin:CatSkinConfig,state:Exclude<PreviewState3DId,import('./spatialMotion.js').SpatialId>,capture:()=>T):T{
    if(this.tickFrame)throw new Error('請使用獨立離屏引擎擷取縮圖');
    this.snapshotCapturing=true;this.lifeMotion.setSnapshotRandom(true);
    try{
      this.setGameActive(false);this.lifeMotion.setCometEnabled(false);this.setKeyboardConfig('laptop','cat');
      if(this.currentSkin!==skin)this.setCatSkin(skin);
      this.clearHeldInputs();
      this.behavior=new InteractionBehavior();this.behavior.begin(0);
      this.privacyMode=false;this.privacyClose=0;
      this.tailKeyMode='off';this.tailKeyIdSet.clear();
      Object.assign(this.tailTap,{keyId:null,t0:-100,dur:.17,from:0,down:false,landAt:-100,reach:0,hover:.12});
      this.tailTap.tip.set(0,0,0);
      for(const fx of this.fxList.splice(0)){this.scene.remove(fx.sprite);fx.sprite.material.dispose();}
      this.angerSprite.visible=false;
      this.elapsed=0;this.lastInput=0;this.lastKey=this.lastMouse=-100;
      this.lastMouseNX=this.lastMouseNY=this.lastCursorRelX=this.lastCursorRelY=.5;
      this.cursorNdc.set(0,0);this.cursorActiveAt=-100;
      this.pointerSamples=[];this.lastSampleX=this.lastSampleY=null;this.lastSampleT=-100;
      this.petting=false;this.petHead=true;this.petUntil=-100;this.petX=this.rub=this.squintAmt=0;
      this.asleep=false;this.sleepAmt=0;this.wakeAt=-100;this.nextZ=0;
      this.excite=this.tailPhase=0;this.crossHuffDir=-1;
      this.lastSlam=this.curiousUntil=-100;
      this.lifeMotion.reset();this.syncLifePose();this.keyReaction.reset();this.musicMotion.resetPreview();this.syncMotionPose();
      this.idleMotion.reset(false);this.socialMotion.reset();this.syncSocialPose();this.stretchWeight=0;
      this.orbitAzimuthTarget=0;this.orbitElevTarget=24.5;this.sOrbitAz.set(0);this.sOrbitEl.set(24.5);
      for(const spring of [this.sShift,this.sHunch,this.sSquash,this.sYaw,this.sRoll,this.sGazeX,this.sGazeY,this.sEars,this.sCross,this.sCurious,this.sDeskHop,this.sHeadset])spring.set(0);
      this.sPitch.set(-.04);this.headsetOn=false;this.setCollar('none');
      this.bend={x:0,z:0,squash:0,bellySwell:0};this.headRot={pitch:-.04,yaw:0,roll:0};
      this.hindMoving=false;this.hindRest.visible=true;this.hindPaw.visible=false;this.hindLimb.fill.mesh.visible=false;
      for(const paw of [this.paws.L,this.paws.R]){
        this.seatedFrontFoot(paw.side,paw.pos);paw.from.copy(paw.pos);paw.last.copy(paw.pos);
        paw.spring.x.copy(paw.pos);paw.spring.v.set(0,0,0);
        paw.keyId=null;paw.down=false;paw.t0=paw.lastActive=-100;paw.tuckWeight=1;paw.supportWeight=1;
      }
      this.desk.resetPreviewPose();
      this.showKeyBubbles=true;this.bubbleInputMode='english';this.resize();
      const advance=(n:number)=>{for(let i=0;i<n;i++)this.update(1/60,i===n-1);};
      advance(30);
      const press=(...keys:number[])=>keys.forEach(vk=>this.onKeyDown(vk,false,false));
      const move=(x:number,y:number)=>{this.onWindowCursor(x,y,false);this.onGlobalMouseMove(x,y);};
      let frames=25;
      switch(state){
        case 'idle':frames=1;break;
        case 'typing-alternate':case 'key-impact':case 'typing-flow':case 'enter-tail':case 'mouse-follow':case 'mouse-grip':case 'key-gaze':case 'curious':case 'game':
          frames=prepareInputPreview({advance,down:vk=>this.onKeyDown(vk,false,false),up:vk=>this.onKeyUp(vk),move,mouseDown:b=>this.onMouseDown(b),mouseUp:b=>this.onMouseUp(b),tailEnter:()=>{const key=this.getTailDemoKey();this.setTailKeyConfig('custom',[key.id]);return key.vkCodes[0];},game:()=>{this.setGameActive(true);this.musicMotion.setHeadphones(true);}},state);break;
        case 'look-up':this.onWindowCursor(.16,.16,false);break;
        case 'look-down':this.onWindowCursor(.85,.80,false);break;
        case 'typing':press(0x4b,0x55);break;
        case 'two-keys':press(0x41,0x4c);break;
        case 'four-keys':{const key=this.getTailDemoKey();this.setTailKeyConfig('custom',[key.id]);press(0x41,0x4c,0x44,key.vkCodes[0]);break;}
        case 'key-hold':press(0x41);frames=120;break;
        case 'key-repeat':press(0x41);for(let i=0;i<8;i++)this.onKeyDown(0x41,true);frames=55;break;
        case 'mouse-both':move(.40,.53);this.onMouseDown('left');this.onMouseDown('right');break;
        case 'three-keys':press(0x41,0x4c,0x44);break;
        case 'tail-key':{const key=this.getTailDemoKey();this.setTailKeyConfig('custom',[key.id]);press(key.vkCodes[0]);break;}
        case 'combo':this.onMouseDown('left');press(0x44,0x41);break;
        case 'hunt':move(.13,.32);advance(2);move(.88,.24);this.triggerCuriousDemo(3.6);break;
        case 'mouse-left':move(.40,.53);this.onMouseDown('left');break;
        case 'mouse-right':move(.40,.53);this.onMouseDown('right');break;
        case 'mouse-middle':move(.40,.53);this.onMouseDown('middle');frames=8;break;
        case 'mouse-wheel':move(.40,.53);this.onMouseWheel();frames=8;break;
        case 'pet-head':
        case 'pet-back':{
          const y=state==='pet-head'?.28:.61;
          // 用相同撫摸狀態機；模擬指標往返，保留每張圖的有效撫摸時間。
          for(const x of [.43,.48,.43,.48]){this.onWindowCursor(x,y,true);advance(2);}
          this.petHead=state==='pet-head';this.petting=true;this.petUntil=this.elapsed+.36;
          this.behavior.pet(this.elapsed*1000);frames=16;break;
        }
        case 'keyboard-comet':case 'scruff-reaction':case 'breathing':case 'blink':case 'sleep':case 'doze':case 'sleep-enter':case 'sleep-loaf':case 'sleep-prone':case 'sleep-curl':case 'sleep-side':case 'sleep-face':case 'sleep-stretch':case 'sleep-belly':case 'sleep-turn':case 'deep-sleep':case 'sleep-twitch':case 'wake':case 'startle-wake':case 'wake-grump':
        case 'typing-annoy':case 'annoyed':case 'airplane-ears':case 'tail-lash':case 'angry':case 'desk-thump':case 'thump-fx':case 'calm-down':case 'typing-fast':case 'typing-mash':
          frames=prepareLifePreview(this.lifeMotion,state);this.syncLifePose();
          if(state==='typing-fast'||state==='typing-mash'||state==='typing-annoy')press(0x4b,0x55);
          break;
        case 'privacy-look-away':case 'privacy':this.setPrivacyMode(true);this.onPrivacyTyping();break;
        case 'startle':case 'puff-up':case 'alert':case 'happy':case 'chin-scratch':case 'nose-boop':case 'tail-poke':case 'knead':case 'blink-reply':
          frames=prepareSocialPreview(this.socialMotion,state);break;
        case 'backspace-sweat':case 'shortcut-save':case 'shortcut-copy':case 'shortcut-paste':case 'shortcut-screenshot':frames=prepareKeyReactionPreview(this.keyReaction,state);break;
        case 'music-detect':case 'music-spectrum':case 'meeting':case 'meeting-shush':case 'headphones':case 'music-nod':case 'music-sway':case 'music-dance':case 'music-bounce':case 'music-fallback':frames=prepareMusicPreview(this.musicMotion,state);break;
        case 'feed-offer':case 'feed-hold':case 'feed-burp':case 'cup-watch':case 'cup-test':frames=preparePropPreview(this.idleMotion,state);break;
      case 'firefly-watch':case 'hunt-aim':case 'hunt-wiggle':case 'hunt-pounce':case 'hunt-hit':case 'hunt-miss':frames=preparePlayPreview(this.idleMotion,state);break;
        case 'head-tilt':case 'ear-twitch':case 'slow-blink':case 'look-around':case 'tail-watch':case 'tail-wrap':
        case 'stretch':case 'lick':case 'yawn':
        case 'camera-groom':case 'groom-face':case 'groom-body':case 'fur-shake':case 'tail-play':case 'side-eye':case 'bored':case 'slack-off':case 'seek-petting':case 'loaf':case 'sneeze':case 'shy':case 'blush':case 'laugh':case 'smug':case 'confused':case 'rub-cursor':case 'purr':case 'firefly-chase':case 'light-chase':case 'prey-play':case 'prey-mouse':case 'prey-spider':case 'feed-eat':case 'feed-full':case 'object-push':case 'caught':case 'innocent':case 'gift':case 'pet-note':case 'water-reminder':case 'coffee':case 'typing-record':case 'bond-celebrate':case 'work-break':case 'keyboard-occupy':case 'focus':case 'focus-complete':case 'ai-working':case 'ai-command':case 'ai-wait':case 'ai-done':case 'ai-error':case 'ai-interrupt':case 'ai-multi':case 'greeting':case 'sulk':case 'anniversary':case 'birthday':case 'christmas':case 'halloween':case 'lunar-new-year':case 'winter-curl':case 'late-night':case 'self-type':case 'snowfall':case 'low-battery':case 'charging':this.idleMotion.play(state);frames=idlePreviewFrames(state);break;
        default:{const unhandled:never=state;throw new Error('尚未實作 3D 預覽：'+unhandled);}
      }
      advance(frames);return capture();
    }finally{this.snapshotCapturing=false;this.lifeMotion.setSnapshotRandom(false);}
  }

  public setRenderStyle(style: RenderStyle3D): void {
    this.renderStyle = style;
    const is3d = style === '3d' ? 1 : 0;
    for (const m of this.headsetShaderMats) {
      m.uniforms.uIs3D.value = is3d;
    }
    if (this.currentSkin) {
      this.setCatSkin(this.currentSkin);
    }
  }

  public setBell(color:string,visible=true):void{this.bellColor=hexColor(color,'#edb938');this.bellVisible=visible;const p=bellPalette(this.bellColor);this.bellMat.color.set(p.base);this.bellGlintMat.color.set(p.glint);this.bellGroup.visible=visible;this.appearancePartner?.setBell(color,visible);this.refreshRenderPacing();}

  public setCollar(id: CollarColorId): void {
    this.collarId = normalizeCollarColor(id);this.appearancePartner?.setCollar(id);
    const color=resolveCollarColor(this.collarId);
    if (!color) {
      this.collarGroup.visible = false;
    } else {
      this.collarGroup.visible = true;
      this.collarMat.color.set(color);
      this.placeHeadAndCollar();
    }
  }

  public setHeadphones(active: boolean): void {
    this.headsetOn=Boolean(active);this.musicMotion.setHeadphones(active);this.refreshRenderPacing();
  }

  public setKeyboardColors(colors:Partial<KeyboardColors>):void{this.desk.setKeyboardColors(colors);}
  public setKeyboardConfig(layout: KeyboardLayoutId, orient: KeyboardOrientation): void {
    if (this.desk.getLayoutId() === layout && this.desk.getOrientation() === orient) return;
    this.clearHeldInputs();
    this.desk.rebuildBoard(layout, orient);
    this.paws.L.keyId = null;
    this.paws.R.keyId = null;
    this.tailTap.keyId = null;
  }

  public setTailKeyConfig(mode: TailKeyMode, keyIds: readonly string[]): void {
    const normalized = new Set((Array.isArray(keyIds)?keyIds:[]).map(id=>String(id).trim().toLowerCase()).filter(Boolean));
    if (mode===this.tailKeyMode&&normalized.size===this.tailKeyIdSet.size&&[...normalized].every(x=>this.tailKeyIdSet.has(x))) return;
    this.clearHeldInputs();
    this.tailKeyMode=mode; this.tailKeyIdSet=normalized;
    if (this.tailKeyMode === 'off') {
      this.clearHeldInputs();
      this.tailTap.down = false;
      this.tailTap.keyId = null;
    }
  }

  public setRenderScale(scale: number): void {
    this.renderScale=clampRenderScale(scale);
    this.cameraFitKey='';
    this.refreshRenderPacing();
  }

  public onPrivacyTyping(): void {
    if (this.privacyMode) {
      this.sSquash.kick(0.22);
    }
  }

  public getSleepStatus(): { asleep: boolean; sleepAmt: number; idleSec: number; sleepAfterSec: number } {
    return {
      asleep: this.asleep,
      sleepAmt: this.sleepAmt,
      idleSec: this.lifePose.idleSeconds,
      sleepAfterSec: this.sleepDelay,
    };
  }

  public setDragging(active:boolean):void{this.lifeMotion.setDragging(active);this.refreshRenderPacing();}
  public setKeyboardComet(active:boolean):void{this.lifeMotion.setCometEnabled(active);this.refreshRenderPacing();}
  public setFrameRateLimit(fps:number):void{if(this.frameRateLimit===fps)return;this.frameRateLimit=fps;this.refreshRenderPacing();}
  public setPixelRatioLimit(limit:number):void{if(this.pixelRatioLimit===limit)return;this.pixelRatioLimit=limit;this.resize();this.refreshRenderPacing();}
  public setPerformanceMode(mode:RenderPerformance):void{
    this.performanceMode=mode;this.refreshRenderPacing();
  }
  public setGameActive(active:boolean):void{
    if(this.gameActive===active)return;
    this.gameActive=active;this.refreshRenderPacing();
  }
  private refreshRenderPacing():void{
    this.renderInterval=frameIntervalMs(0,false,true,this.performanceMode,this.gameActive,this.frameRateLimit);
    if(this.idleTimer!==null&&this.tickFrame){
      window.clearTimeout(this.idleTimer);this.idleTimer=null;
      this.rafId=this.requestFrame(this.tickFrame);
    }
  }
  public setSleepDelay(seconds: number): void {
    this.sleepDelay = seconds;
    this.behavior.setSleepDelay(seconds);this.lifeMotion.setSleepDelay(seconds);
  }
  /** 直接重建鍵帽及肢體分工；不得觸發第二次真實鍵盤反應。 */
  public restoreHeldInputs(keys:readonly number[],buttons:readonly string[]):void{
    if(this.privacyMode)return;
    this.leftMouseDown=buttons.includes('left');this.rightMouseDown=buttons.includes('right');this.middleMouseDown=buttons.includes('middle');
    this.lastMouse=buttons.length?this.elapsed:-100;
    this.lastKey=keys.length?this.elapsed:-100;
    for(const vk of keys){
      const k=this.desk.resolveKey(vk);if(!k)continue;
      this.keyHeld.set(vk,k.spec.id);this.desk.setKeyDown(k.spec.id,true);
      if(isTailKey(k.spec,this.tailKeyMode,this.tailKeyIdSet,this.desk.getLayoutId(),this.desk.getOrientation())&&this.canReachTailKey(k.spec.id))this.tailHeld.set(vk,k.spec.id);
      else this.behavior.keyDown(vk,k.spec,this.elapsed*1000,clamp(k.x/3+.5,0,1),.8);
    }
    const tail=[...this.tailHeld.values()].pop();
    if(tail){this.tailTap.keyId=tail;this.tailTap.from=this.tailTap.reach;this.tailTap.t0=this.elapsed;this.tailTap.dur=.135;this.tailTap.down=true;this.tailTap.landAt=this.elapsed;}
    this.syncKeyAssignments();this.refreshRenderPacing();
  }

  public clearHeldInputs(): void {
    this.idleMotion.interrupt();this.keyReaction.clearHeld();
    this.behavior.reset();
    this.keyHeld.clear();
    this.tailHeld.clear();
    this.desk.releaseAllKeys();
    for (const paw of [this.paws.L, this.paws.R]) {
      paw.down = false; paw.keyId = null;
    }
    this.hindKey = null;
    this.tailTap.down = false;
    this.tailTap.keyId = null;
    this.tailTap.reach = 0;
    this.leftMouseDown = this.rightMouseDown = this.middleMouseDown = false;
    for (const p of this.popups.splice(0)) {
      this.scene.remove(p.sprite); p.sprite.material.dispose();
    }
    this.strokeGate.reset();
  }

  public setPrivacyMode(active: boolean): void {
    if (active !== this.privacyMode) this.clearHeldInputs();
    this.privacyMode = active;
    if (active) {
      this.idleMotion.interrupt(true);this.lifeMotion.reset();this.syncLifePose();this.socialMotion.reset();this.syncSocialPose();this.keyReaction.reset();this.syncMotionPose();
      this.petting = false;
      this.isCross = false;
      this.curiousUntil = -100;
    }
    this.wake();
  }

  public addOrbitDelta(dx:number,dy:number,height=this.viewH):void{
    // 拖曳直接操控相機，不追趕另一個延遲的彈簧目標。
    // 若正在重設視角，從畫面當下的角度繼續拖曳。
    const next=orbitDrag(this.sOrbitAz.x,this.sOrbitEl.x,dx,dy,height);
    this.orbitAzimuthTarget=next.azimuth;this.orbitElevTarget=next.elevation;
    this.sOrbitAz.set(next.azimuth);this.sOrbitEl.set(next.elevation);
    this.updateCameraFrame(next.azimuth*Math.PI/180,next.elevation*Math.PI/180);
    this.refreshRenderPacing();
  }

  public getOrbitView(){return {azimuth:((this.orbitAzimuthTarget%360)+360)%360,elevation:this.orbitElevTarget};}
  public setOrbitView(azimuth:number,elevation:number):void{
    if(!Number.isFinite(azimuth)||!Number.isFinite(elevation))return;
    const az=((azimuth%360)+360)%360,el=Math.max(ORBIT_MIN_ELEVATION,Math.min(ORBIT_MAX_ELEVATION,elevation));
    this.orbitAzimuthTarget=az;this.orbitElevTarget=el;this.sOrbitAz.set(az);this.sOrbitEl.set(el);
    this.updateCameraFrame(az*Math.PI/180,el*Math.PI/180);this.refreshRenderPacing();
  }
  public resetOrbit(): void {
    this.orbitAzimuthTarget = Math.round(this.sOrbitAz.x/360)*360;
    this.orbitElevTarget = ORBIT_DEFAULT_ELEVATION;
    this.refreshRenderPacing();
  }

  public triggerCuriousDemo(durSec = 3.6): void {
    this.wake();
    this.lifeMotion.clearEmotion();this.syncLifePose();
    this.curiousUntil = this.elapsed + durSec;
    this.sCurious.kick(2.4);
    this.sEars.kick(2.2);
  }

  public triggerCrossDemo(): void {
    this.wake();
    this.curiousUntil = -100;
    prepareLifePreview(this.lifeMotion,'angry');this.syncLifePose();
  }

  public triggerSleepDemo(): void {
    this.lifeMotion.seekIdleForPreview(5);this.syncLifePose();
    this.curiousUntil = -100;
    this.idleMotion.interrupt();
    this.asleep = true;
    this.lastInput = this.elapsed - 90;
    this.behavior.begin(this.elapsed * 1000 - 90000);
    this.nextZ = this.elapsed + 0.45;
  }

  public triggerTailPatDemo(): void {
    this.wake();
    this.isCross = false;
    const key=this.getTailDemoKey(),targetId=key.id;
    if(!this.canReachTailKey(targetId)){
      const vk=key.vkCodes[0];this.onKeyDown(vk,false);
      window.setTimeout(()=>this.onKeyUp(vk),180);return;
    }
    this.triggerTailKey(targetId,key.label);
    window.setTimeout(() => {
      if (this.tailTap.keyId === targetId&&!this.tailHeld.size){this.tailTap.down=false;this.desk.setKeyDown(targetId,false);}
    }, 180);
  }

  private assignPaw(paw: PawTrack3D, key: KeySpec | null): void {
    if (!key) { paw.down = false; return; }
    if (paw.keyId !== key.id || !paw.down) {
      paw.from.copy(paw.pos);
      paw.keyId = key.id;
      paw.t0 = this.elapsed;
      paw.lastActive = this.elapsed;
      const pos = this.desk.keyTopWorld(key.id, this.tmpV1);
      paw.dur = clamp(paw.pos.distanceTo(pos) * 0.085, 0.048, 0.095);
    }
    paw.down = true;
  }

  private syncKeyAssignments(): void {
    const keys = this.behavior.chooseKeys(this.isMousing(), this.desk.getOrientation(), this.desk.getLayoutId());
    this.assignPaw(this.paws.L, keys.left);
    this.assignPaw(this.paws.R, keys.right);
    this.hindKey = keys.hind?.id ?? null;
  }

  public onKeyDown(vk: number, repeat = false, imeZhuyin: boolean | null = null): void {
    if (this.privacyMode) {
      if (!repeat) this.onPrivacyTyping();
      return;
    }
    const k = this.desk.resolveKey(vk);
    if (!k) return;
    this.wake();
    if (this.keyHeld.has(vk)) return;
    const alreadyHeld = [...this.keyHeld.values()].includes(k.spec.id);
    this.keyHeld.set(vk, k.spec.id);
    this.lastKey = this.elapsed;
    this.lifeMotion.keyStroke(repeat);this.keyReaction.keyDown(vk,repeat);
    const label = formatBubbleForVk(vk, k.spec, this.bubbleInputMode === 'zhuyin' || (this.bubbleInputMode === 'auto' && imeZhuyin === true));
    const useTail = [...this.tailHeld.values()].includes(k.spec.id) || (!alreadyHeld && isTailKey(k.spec,this.tailKeyMode,this.tailKeyIdSet,this.desk.getLayoutId(),this.desk.getOrientation())&&this.canReachTailKey(k.spec.id));
    this.desk.setKeyDown(k.spec.id, true);
    if (useTail) {
      this.tailHeld.set(vk, k.spec.id);
      this.triggerTailKey(k.spec.id, label);
    } else {
      this.behavior.keyDown(vk, k.spec, this.elapsed * 1000, clamp(k.x / 3 + 0.5, 0, 1), 0.8);
      this.syncKeyAssignments();
      this.sSquash.kick(0.32);
      this.sPitch.kick(0.75);
      if (this.showKeyBubbles) this.spawnKeyPopup(k.spec.id, label, k.x < 0.05 ? -1 : 1);
    }
  }

  public onKeyUp(vk: number): void {
    const id = this.keyHeld.get(vk);
    this.keyHeld.delete(vk);
    this.behavior.keyUp(vk);this.keyReaction.keyUp(vk);
    this.tailHeld.delete(vk);
    if (!id) return;
    if (![...this.keyHeld.values()].includes(id)) {
      this.desk.setKeyDown(id, false);
      for (const p of this.popups) if (p.keyId === id && p.upAt === null) p.upAt = this.elapsed;
    }
    if (this.tailTap.keyId === id && ![...this.tailHeld.values()].includes(id)) {
      const next = [...this.tailHeld.values()].pop();
      if (next) { this.tailTap.keyId = next; this.tailTap.down = true; }
      else this.tailTap.down = false;
    }
    this.syncKeyAssignments();
  }

  public onGlobalMouseMove(nx: number, ny: number): void {
    if (!this.behavior.mouseMove(nx, ny, this.elapsed * 1000, 420, 440)) return;
    this.lifeMotion.activity('move');
    this.lastMouseNX = nx;
    this.lastMouseNY = ny;
    this.wake();
    const gap = this.elapsed - this.lastSampleT;
    if (this.lastSampleX !== null && this.lastSampleY !== null && gap > 0 && gap <= 0.14) {
      const dist = Math.hypot(nx - this.lastSampleX, ny - this.lastSampleY);
      if (dist > 0.0015 && dist < 0.45) {
        this.pointerSamples.push({ t: this.elapsed, dist });
      }
    }
    this.lastSampleX = nx;
    this.lastSampleY = ny;
    this.lastSampleT = this.elapsed;

    this.desk.setMouseNormalized(clamp(nx, 0, 1), clamp(ny, 0, 1));
    this.lastMouse = this.elapsed;
    this.paws.L.lastActive = this.elapsed;
  }

  public onWindowCursor(relX: number, relY: number, overCat: boolean): void {
    const delta = Math.hypot(relX - this.lastCursorRelX, relY - this.lastCursorRelY);
    this.lastCursorRelX = relX;
    this.lastCursorRelY = relY;
    if (delta > 0.0015) {
      this.cursorNdc.set(clamp(relX * 2 - 1, -1.6, 1.6), clamp(1 - relY * 2, -1.4, 1.4));
      this.cursorActiveAt = this.elapsed;
    }
    if (!overCat || this.privacyMode || this.leftMouseDown || this.rightMouseDown || this.middleMouseDown) this.strokeGate.reset();
    const region = relY < 0.49 ? 'head' : 'back';
    if (overCat && !this.privacyMode && !this.leftMouseDown && !this.rightMouseDown && !this.middleMouseDown && this.strokeGate.sample(relX * 420, relY * 440, this.elapsed * 1000, region)) {
      this.petHead = region === 'head';
      this.behavior.pet(this.elapsed * 1000);this.lifeMotion.activity('pet');
      this.petting = true;
      this.petUntil = this.elapsed + 0.36;
      this.petX = clamp(this.cursorNdc.x * 2.0, -1, 1);
      this.wake();
    }
  }

  public onMouseDown(btn: string): void {
    if(!this.privacyMode)this.lifeMotion.activity('click');
    this.wake();
    this.lastMouse = this.elapsed;
    this.paws.L.lastActive = this.elapsed;
    if (btn === 'left') this.leftMouseDown = true;
    if (btn === 'right') this.rightMouseDown = true;
    if (btn === 'middle') { this.middleMouseDown = true; this.desk.pulseScrollWheel(); }
    this.sSquash.kick(0.24);
  }

  public onMouseUp(btn: string): void {
    if (btn === 'left') this.leftMouseDown = false;
    if (btn === 'right') this.rightMouseDown = false;
    if (btn === 'middle') this.middleMouseDown = false;
  }

  public onMouseWheel(): void {
    if(!this.privacyMode)this.lifeMotion.activity('move');
    this.wake();
    this.lastMouse = this.elapsed;
    this.paws.L.lastActive = this.elapsed;
    this.desk.pulseScrollWheel();
  }

  public onPointerMove(
    clientX: number,
    clientY: number,
    insideCanvas: boolean,
    allowPetting: boolean,
  ): boolean {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width < 4 || rect.height < 4) return false;

    const nx = (clientX - rect.left) / rect.width;
    const ny = (clientY - rect.top) / rect.height;
    this.cursorNdc.set(nx * 2 - 1, -(ny * 2 - 1));
    this.cursorActiveAt = this.elapsed;

    const sx = clientX / 1440;
    const sy = clientY / 1440;
    const gap = this.elapsed - this.lastSampleT;
    if (this.lastSampleX !== null && this.lastSampleY !== null && gap > 0 && gap <= 0.14) {
      const dist = Math.hypot(sx - this.lastSampleX, sy - this.lastSampleY);
      if (dist > 0.0015 && dist < 0.45) {
        this.pointerSamples.push({ t: this.elapsed, dist });
      }
    }
    this.lastSampleX = sx;
    this.lastSampleY = sy;
    this.lastSampleT = this.elapsed;

    if (insideCanvas) {
      this.desk.setMouseNormalized(clamp(nx, 0, 1), clamp(ny, 0, 1));
      if (this.elapsed - this.lastKey > 0.45) {
        this.lastMouse = this.elapsed;
        this.paws.L.lastActive = this.elapsed;
      }
    }

    let overHead = false;
    if (insideCanvas && allowPetting && !this.leftMouseDown && !this.rightMouseDown) {
      this.raycaster.setFromCamera(this.cursorNdc, this.camera);
      this.refreshBodyHitMesh();this.bodyHitMesh.updateWorldMatrix(true,false);
      const hits = this.raycaster.intersectObjects(this.petMeshes, false);
      overHead = hits.length > 0 && hits[0].point.y >= 1.15;
      if (overHead) {
        this.lifeMotion.activity('pet');
        this.petting = true;
        this.petUntil = this.elapsed + 0.30;
        this.petX = clamp(this.cursorNdc.x * 2.5, -1, 1);
        this.wake();
      }
    }
    return overHead;
  }

  public getStateSummary(): {
    mood: string;
    orbitAz: number;
    orbitEl: number;
    collar: CollarColorId;
    style: RenderStyle3D;
  } {
    const mood = this.privacyMode
      ? '密碼防窺'
      : this.sleepAmt > 0.5
        ? (this.lifePose.sleepPosture.transitioning?'睡夢翻身':SLEEP_NAMES[this.lifePose.sleepPosture.id])+' Zzz'
        : this.isCross
          ? '生氣飛機耳 💢'
          : this.elapsed < this.curiousUntil
            ? '好奇大圓瞳 ✨'
            : this.petting
              ? '被摸頭呼嚕中 💛'
              : '原版黑貓 3D 狀態';
    return {
      mood,
      orbitAz: Math.round(this.orbitAzimuthTarget),
      orbitEl: Math.round(this.orbitElevTarget),
      collar: this.collarId,
      style: this.renderStyle,
    };
  }

  // ---- Internal helpers ----

  private wake(): void {
    this.lastInput = this.elapsed;
    // 真實輸入優先：停止隨機動作，伸展的權重由更新迴圈平滑回收。
    this.idleMotion.interrupt();
    this.behavior.mouseClick(this.elapsed * 1000);
    this.refreshRenderPacing();
    if (this.asleep) {
      this.asleep = false;
      this.wakeAt = this.elapsed;
      // 回到清醒姿勢由連續骨架彈簧處理，不額外施加突然的反向脈衝。
    }
  }

  private isMousing(): boolean {
    return (
      !this.privacyMode &&
      !this.asleep &&
      (this.leftMouseDown || this.rightMouseDown || this.middleMouseDown || this.elapsed - this.lastMouse < PAW_MOUSE_ACTIVE_MS / 1000)
    );
  }

  private tailTapPath(root:THREE.Vector3,tip:THREE.Vector3){
    return tailTapControls(root.toArray(),tip.toArray(),TAIL_MODEL_LENGTH*this.catRoot.scale.x,[1,.6,-.4]);
  }
  public getTailDemoKey():KeySpec{return tailDemoKey(this.desk.getLayoutId(),this.desk.getOrientation(),key=>this.canReachTailKey(key.id));}
  public tailDemoUsesTail():boolean{return this.canReachTailKey(this.getTailDemoKey().id);}
  private canReachTailKey(keyId:string):boolean{
    const root=this.attachLocal(this.tailRoot,new THREE.Vector3()),tip=this.desk.keyTopWorld(keyId,new THREE.Vector3());
    tip.y+=.085;
    return !!this.tailTapPath(root,tip);
  }
  private triggerTailKey(keyId: string, bubbleLabel: string): void {
    const key=this.desk.getKeyById(keyId);if(!key||!isTailEdgeKey(key.spec,this.desk.getLayoutId(),this.desk.getOrientation())||!this.canReachTailKey(keyId))return;
    this.tailTap.keyId = keyId;
    this.tailTap.from = this.tailTap.reach;
    this.tailTap.t0 = this.elapsed;
    this.tailTap.dur = 0.135;
    this.tailTap.down = true;
    this.tailTap.landAt = this.elapsed;
    this.desk.setKeyDown(keyId, true);
    this.sSquash.kick(0.24);
    if (this.showKeyBubbles) {
      this.spawnKeyPopup(keyId, bubbleLabel, 1);
    }
    // Held-key state owns release; no delayed timer can release a newly held key.
  }

  private spawnKeyPopup(keyId: string, label: string, side: -1 | 1): void {
    const clean = label.length > 6 ? label.slice(0, 6) : label;
    const { tex, aspect } = getPopupTexture(clean);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sprite = new THREE.Sprite(mat);
    const baseH = 0.25;
    const baseW = baseH * aspect;
    sprite.scale.set(baseW, baseH, 1);
    sprite.renderOrder = 40;
    const kp = this.desk.keyTopWorld(keyId, this.tmpV2);
    sprite.position.set(kp.x, kp.y + 0.14, kp.z);
    this.scene.add(sprite);
    this.popups.push({
      keyId,
      sprite,
      baseW,
      baseH,
      t0: this.elapsed,
      upAt: null,
      side,
    });
    if (this.popups.length > 5) {
      const old = this.popups.shift()!;
      this.scene.remove(old.sprite);
      old.sprite.material.dispose();
    }
  }

  private getPlayPoint(x:number,y:number,out:THREE.Vector3):THREE.Vector3{
    return this.attachLocal(out.set(x*.86,.58+y*.5,.73),out);
  }

  private getFoodPoint(y:number,out:THREE.Vector3):THREE.Vector3{
    this.cattaFace.root.updateWorldMatrix(true,false);return this.cattaFace.root.localToWorld(out.set(0,-.49+y*.75,.64));
  }
  private updateMotionExtras(p:ReturnType<IdleMotionController['sample']>):void{
    const h=this.headMount.getWorldPosition(new THREE.Vector3()),k=this.keyReactionPose;
    const draw=(i:number,kind:MotionGlyph|null,alpha:number,pos:THREE.Vector3,size:number,rotation=0)=>{
      const sprite=this.motionSprites[i];sprite.visible=!this.privacyMode&&kind!==null&&alpha>.001;
      if(!sprite.visible||!kind)return;const mat=sprite.material;
      const tex=getMotionGlyphTexture(kind);if(mat.map!==tex){mat.map=tex;mat.needsUpdate=true;}
      mat.opacity=alpha;mat.rotation=-rotation;sprite.position.copy(pos);sprite.scale.setScalar(size);
    };
    const prop=isHeldProp(p.playTarget)?this.getFoodPoint(p.playY,new THREE.Vector3()):this.getPlayPoint(p.playX,p.playY,new THREE.Vector3());
    if(isHeldProp(p.playTarget)&&p.propGrip>.001){const center=this.paws.L.pos.clone().add(this.paws.R.pos).multiplyScalar(.5);center.y+=.055;center.z+=.045;prop.lerp(center,p.propGrip);}
    const size=p.playTarget==='note'?.57:p.playTarget==='gift'?.42:p.playTarget==='water'||p.playTarget==='coffee'?.39:p.playTarget==='cup'?.42:p.playTarget==='fish'?.39:p.playTarget==='treat'?.27:.32;
    draw(0,p.playTarget,p.playAlpha,prop,size*p.propScale,p.propRotation);
    draw(1,p.glyph,p.glyphAlpha,h.clone().add(new THREE.Vector3(.68,.45,.12)),p.glyph==='break-note'?.56:.32);
    for(let i=0;i<12;i++){const s=snowParticle(i,p.progress);draw(4+i,p.snow>.001?'snow-flake':null,p.snow*s.alpha,h.clone().add(new THREE.Vector3((s.x-.5)*3.5,(.5-s.y)*3.2,1.0)),.11*s.size);}
    draw(2,k.glyph,k.alpha,h.clone().add(new THREE.Vector3(-.65,.40-k.offset*.009,.14)),.34);
    const impact=this.tailCurve.points[this.tailCurve.points.length-1];
    draw(3,'thump',this.tailHeld.size?0:this.lifePose.impact,impact.clone().add(new THREE.Vector3(0,.08,.06)),.45*(1.1-.25*this.lifePose.impact));
    const env=this.musicPose.environment;draw(16,env.shush>.01?'meeting-shush':null,env.shush,h.clone().add(new THREE.Vector3(.7,.43,.2)),.4);
    if(env.bands&&this.spectrumBars.length===0){const g=new THREE.BoxGeometry(.045,1,.035),m=new THREE.MeshBasicMaterial({color:'#ae93d9',transparent:true,opacity:.75,depthTest:false});for(let i=0;i<8;i++){const bar=new THREE.Mesh(g,m);this.appearanceGroup.add(bar);this.spectrumBars.push(bar);}}
    this.spectrumBars.forEach((bar,i)=>{bar.visible=!this.privacyMode&&!!env.bands;if(bar.visible){const height=.03+env.bands![i]*.28;bar.scale.y=height;bar.position.set(h.x-1.0+i*.075,h.y+.3+height/2,h.z+.3);}});
  }

  private spawnFx(kind: 'bang' | 'dust' | 'z', pos: THREE.Vector3, vel: THREE.Vector3, size: number, dur: number): void {
    const mat = new THREE.SpriteMaterial({
      map: getFxTexture(kind),
      transparent: true,
      depthTest: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.copy(pos);
    sprite.scale.set(size, size, 1);
    sprite.renderOrder = 44;
    this.scene.add(sprite);
    this.fxList.push({ sprite, kind, vel, t0: this.elapsed, dur, size, baseX: pos.x });
  }

  private spawnSlamFx(): void {
    this.lastSlam = this.elapsed;
    this.sDeskHop.kick(0.70);
    this.sSquash.kick(0.32);
    // 星芒與煙塵由共用 LifePose.impact 持續取樣；此處只保留一次局部彈簧衝擊。
  }

  /**
   * 3D 中立視角對齊 2.5D 鍵盤前緣的實際像素寬、水平中心與底部。
   * 只校準相機投影，不縮放個別角色、鍵帽或肢體，不影響碰撞及實體按鍵落點。
   * 環視沿用同一個縮放及平移，不因角度而突然變焦。只有尺寸 / 配列改變時重新校準。
   */
  private updateCameraFrame(az:number,el:number):void{
    const layout=this.desk.getLayoutId(),w=this.viewW,h=this.viewH;
    const dist=layout==='108'?9.7:8.7;
    const key=[layout,w,h,this.embedded,this.renderScale].join(':');
    if(key===this.cameraFitKey&&az===this.cameraPoseAz&&el===this.cameraPoseEl)return;
    if(key!==this.cameraFitKey){
      const target=sharedRenderFrame(layout,w,h,this.embedded,this.renderScale);
      const c=this.calibrationCamera,neutralEl=24.5*Math.PI/180;
      c.aspect=w/h;c.zoom=1;
      c.position.set(this.camAnchor.x,this.camAnchor.y+Math.sin(neutralEl)*dist,this.camAnchor.z+Math.cos(neutralEl)*dist);
      c.lookAt(this.camAnchor);c.updateMatrixWorld(true);c.updateProjectionMatrix();
      const ref=this.desk.getBoardFrontReference();
      const left=ref.left.project(c),right=ref.right.project(c),bottom=ref.bottom.project(c);
      const projectedWidth=Math.max(.00001,(right.x-left.x)*w/2);
      this.camera.zoom=target.keyboardWidth/projectedWidth;
      this.camera.aspect=w/h;
      this.camera.updateProjectionMatrix();
      const dx=2*target.keyboardCenterX/w-1-(left.x+right.x)*.5*this.camera.zoom;
      const dy=1-2*target.keyboardBottomY/h-bottom.y*this.camera.zoom;
      // Perspective projection 的第 8、9 項為主點偏移；同步反矩陣供 Raycaster 使用。
      this.camera.projectionMatrix.elements[8]-=dx;
      this.camera.projectionMatrix.elements[9]-=dy;
      this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert();
      this.cameraFitKey=key;
    }
    this.camera.position.set(this.camAnchor.x+Math.sin(az)*Math.cos(el)*dist,
      this.camAnchor.y+Math.sin(el)*dist,this.camAnchor.z+Math.cos(az)*Math.cos(el)*dist);
    this.camera.lookAt(this.camAnchor);this.camera.updateMatrixWorld(true);
    this.cameraPoseAz=az;this.cameraPoseEl=el;
  }

  private update(dt:number,updateGeometry=true):void {
    this.elapsed += dt;
    const t = this.elapsed;

    // 1) 共享尺寸與定位，維持原有 360° 環視彈簧。
    const az=this.sOrbitAz.step(this.orbitAzimuthTarget,dt)*Math.PI/180;
    const el=this.sOrbitEl.step(this.orbitElevTarget,dt)*Math.PI/180;
    if(!this.appearanceActor){this.updateCameraFrame(az,el);if(this.appearancePose.active||this.appearancePartner)this.syncAppearanceGround(this);if(this.appearancePartner)this.syncAppearanceGround(this.appearancePartner);}
    this.applyWalkingTorso();

    // 2) 共用睡眠 / 情緒控制，只有活躍 renderer 推進。
    if(this.petting&&t>this.petUntil)this.petting=false;
    const wasAsleep=this.asleep,wasCross=this.isCross;
    this.lifePose=this.lifeMotion.step(dt,{privacy:this.privacyMode,held:this.keyHeld.size>0||this.leftMouseDown||this.rightMouseDown||this.middleMouseDown,petting:this.petting,tailBusy:this.tailHeld.size>0||this.socialPose.alert>.1||this.socialPose.tailRetract>.1,keepAwake:this.appearancePose.active||this.musicMotion.sample().mode!=='off',blinkBlocked:this.idleMotion.active||this.socialMotion.active||this.elapsed<this.curiousUntil});
    const scruff=sampleScruffPose(this.lifePose.drag,this.lifePose.dragging,t,this.kinkTail);
    this.scruffAmount=scruff.active&&!this.appearancePose.active&&!this.appearancePartner?scruff.amount:0;
    const carry=this.scruffAmount;
    this.sleepAmt=this.lifePose.sleep*(1-this.appearancePose.stand);this.excite=this.lifePose.typing;
    this.socialPose=this.socialMotion.step(dt,{privacy:this.privacyMode,held:this.keyHeld.size>0||this.leftMouseDown||this.rightMouseDown||this.middleMouseDown,sleeping:this.lifePose.phase!=='awake'});
    if(this.appearancePose.active)this.socialPose={...this.socialPose,puff:Math.max(this.socialPose.puff,this.appearancePose.puff)};
    this.keyReactionPose=this.keyReaction.step(dt,this.privacyMode);
    this.musicPose=this.musicMotion.step(dt,this.appearancePose.active||this.keyHeld.size>0||this.leftMouseDown||this.rightMouseDown||this.middleMouseDown||this.socialMotion.active,this.lifePose.sleep,this.privacyMode,this.lifePose.cps);
    this.asleep=this.lifePose.phase!=='awake'&&this.lifePose.phase!=='wake';this.isCross=this.lifePose.angry;
    if(this.asleep&&!wasAsleep){this.idleMotion.interrupt();this.nextZ=t+.9;}
    if(this.isCross&&!wasCross){this.curiousUntil=-100;this.idleMotion.interrupt();}
    const state=this.behavior.update(dt,t*1000,this.lastCursorRelX,this.lastCursorRelY,.5,.35,
      this.petting?1:0,this.privacyMode,this.leftMouseDown||this.rightMouseDown||this.middleMouseDown||this.tailHeld.size>0,
      Math.max(this.lifePose.sleep,this.lifePose.drowsy*.2));
    if (state.hunting > 0.1 && !this.privacyMode && !this.asleep) this.curiousUntil = Math.max(this.curiousUntil, t + 0.18);
    this.syncKeyAssignments();

    this.privacyClose += ((this.privacyMode ? 1 : 0) - this.privacyClose) * approach(14, dt);

    if (this.petting && t > this.petUntil) {
      this.petting = false;
    }
    const petActive = this.petting && !this.privacyMode;
    this.squintAmt += ((petActive ? (this.petHead ? 1 : 0.58) : 0) - this.squintAmt) * approach(12, dt);

    // Curious trigger from swift cursor sweep
    this.pointerSamples = this.pointerSamples.filter((s) => t - s.t <= 0.22);
    const pointerSpeed = this.pointerSamples.reduce((a, s) => a + s.dist, 0) / 0.22;
    const canCurious = !this.asleep && !this.privacyMode && !this.isCross && t - this.lastKey > 0.9;
    if (canCurious && this.pointerSamples.length >= 4 && pointerSpeed > 0.92) {
      this.curiousUntil = Math.max(this.curiousUntil, t + 2.2);
    }
    const curiousNow = !this.asleep && !this.privacyMode && !this.isCross && t < this.curiousUntil;
    const curious = clamp(this.sCurious.step(curiousNow ? 1 : 0, dt), 0, 1);

    const cross=this.lifePose.anger*(1-this.socialPose.alert);

    // 自主動作的時間軸與姿態權重由兩種模式共用；真實輸入優先。
    this.idleMotion.observeContext(this.socialPose.phase,this.lifePose.phase,this.lastCursorRelX<.5?-1:1);
    const idleBlocked=this.lifePose.dragging||this.lifePose.drag>.015||this.appearancePose.active||this.musicPose.weight>.01||this.musicPose.mode!=='off'||this.socialMotion.active||this.lifePose.phase!=='awake'||this.privacyMode||petActive||this.lifePose.anger>.12||curiousNow||
      this.keyHeld.size>0||this.isMousing()||t-this.lastKey<.65||this.tailHeld.size>0;
    this.idleMotion.observeCompanion(dt,{privacy:this.privacyMode,game:this.gameActive,idleSeconds:this.lifePose.idleSeconds,cps:this.lifePose.cps,social:this.socialPose.phase,angry:this.lifePose.angry},idleBlocked);
    this.idleMotion.observeAi(idleBlocked||this.gameActive,this.privacyMode);
    this.idleMotion.observeEnvironment(idleBlocked||this.gameActive,this.privacyMode,this.lifePose.idleSeconds);
    if(this.musicMotion.takeCameraGroom(!idleBlocked&&!this.idleMotion.active&&!this.gameActive&&!this.privacyMode))this.idleMotion.requestAction('camera-groom');
    const pose=this.idleMotion.step(dt,idleBlocked);
    const stretch=this.stretchWeight=pose.stretch*(1-this.sleepAmt);
    const lickReach=pose.lickReach*(1-this.sleepAmt);
    const licking=lickReach>.015&&!this.privacyMode;
    const yawn=pose.yawn*(1-this.sleepAmt);

    // 3) Keyboard & cordless mouse update
    const deskHopY = this.sDeskHop.step(0, dt);
    const tap=pose.virtualTap,virtualId=tap?((tap==='left')===(this.desk.getOrientation()==='cat')?'l':'a'):null;
    if(!this.appearanceActor)this.desk.update(dt, this.leftMouseDown, this.rightMouseDown, deskHopY, this.privacyMode?1:this.privacyClose,updateGeometry,this.privacyMode?null:virtualId,this.lifePose.cometPhase,this.lifePose.cometStrength);

    // 4) Spine lean, hunch, squash & breathing on continuous one-piece body
    const mousing = !scruff.active&&!this.paws.L.down&&this.isMousing()&&((this.socialPose.knead<.015&&pose.pawReach<.015&&Math.abs(this.musicPose.paw)<.015)||this.leftMouseDown||this.rightMouseDown||this.middleMouseDown);
    const typingActive = t - this.lastKey < 0.65 || this.paws.L.down || this.paws.R.down;
    const striking =
      this.paws.L.down && (!this.paws.R.down || this.paws.L.t0 >= this.paws.R.t0)
        ? this.paws.L
        : this.paws.R.down
          ? this.paws.R
          : null;

    let targetShift = 0;
    if (mousing) targetShift = -0.24;
    else if (striking && striking.keyId) {
      const kt = this.desk.keyTopWorld(striking.keyId, this.tmpV1);
      targetShift = clamp((kt.x - 0.14) * 0.15, -0.22, 0.22);
    } else if (this.tailTap.reach > 0.1) {
      targetShift = 0.08 * this.tailTap.reach;
    }

    targetShift = mix(targetShift+.28*this.appearancePose.lean+.36*(pose.lean+this.musicPose.lean),-0.10,this.sleepAmt);
    const awakeHunch = typingActive ? 0.035 + 0.035*this.excite : curious*0.07+(petActive?-0.05:0);
    const targetHunch = mix(awakeHunch + stretch * 0.11+.10*this.socialPose.puff-.09*this.socialPose.nose,0.10,this.sleepAmt);
    const targetSquash =
      -.035*this.socialPose.startle-.045*this.socialPose.puff+.045*this.socialPose.nose-.085*(pose.lift+this.musicPose.bounce)-.13*this.lifePose.startleWake+
      this.sleepAmt * 0.34 + stretch * 0.065 +
      (petActive ? 0.06 : 0) -
      curious * 0.04 +
      this.lifePose.breath*.014+this.appearancePose.hunch*.065;

    this.bend.x = this.sShift.step(targetShift, dt);
    this.bend.z = this.sHunch.step(targetHunch, dt);
    this.bend.squash = this.sSquash.step(targetSquash, dt);
    // 不讓連續敲鍵的彈簧衝量疊成整個軀幹壓扁；睡眠 / 特殊動作保持原規格。
    if(typingActive&&this.sleepAmt<.01&&stretch<.01&&!this.appearancePose.active){this.bend.squash=clamp(this.bend.squash,-.035,.045);this.bend.x=clamp(this.bend.x,-.11,.11);this.bend.z=clamp(this.bend.z,-.08,.10);}
    this.bend.bellySwell = this.sleepAmt * 0.095 + (typingActive ? 0.008 : 0);
    this.updateKeyboardReach(dt,mousing);

    // 5) Head pose & silky eye tracking
    const gx = Math.tanh(this.cursorNdc.x * 1.45);
    const gy = Math.tanh(this.cursorNdc.y * 1.35);
    const lookCursor = t - this.cursorActiveAt < 2.5;

    let targetYaw = 0;
    let targetPitch = -0.03;
    let targetRoll = 0;
    let targetGazeX = 0;
    let targetGazeY = 0;

    if (this.privacyMode) {
      targetYaw=-.41;targetPitch = 0.16;
      targetRoll = 0.08;
    } else if (petActive) {
      this.rub += dt * 4.5;
      targetYaw = this.petX * 0.16;
      targetPitch = -0.10;
      targetRoll = Math.sin(this.rub) * 0.14;
    } else if (lookCursor && (curiousNow || t - this.lastKey > 0.65)) {
      targetYaw = gx * (0.20 + curious * 0.14);
      targetPitch = -0.04 - gy * 0.14;
      targetRoll = gx * (0.05 + curious * 0.13);
      targetGazeX = gx;
      targetGazeY = gy;
    } else if (striking && striking.keyId) {
      const kt = this.desk.keyTopWorld(striking.keyId, this.tmpV1);
      const bias = clamp((kt.x - 0.12) * 0.42, -1, 1);
      targetYaw = bias * 0.18;
      targetPitch = 0.04;
      targetRoll = bias * 0.07;
      targetGazeX = bias * 0.68;
      targetGazeY = -0.52;
    }

    targetRoll+=pose.headRoll+this.musicPose.roll;
    targetYaw+=pose.headYaw+this.appearancePose.look*.62*(1-this.appearancePose.stand);
    if(this.appearancePose.stand>0){const p=this.appearancePose;targetYaw+=Math.max(-1.05,Math.min(1.05,(p.look-p.facing*.72)*1.12))*p.stand;}
    targetGazeX=mix(targetGazeX,pose.gazeX,pose.gazeWeight);targetGazeY=mix(targetGazeY,-pose.gazeY,pose.gazeWeight);
    if (cross > 0.05) {
      targetYaw = mix(targetYaw, this.crossHuffDir * 0.20, cross * 0.65);
      targetGazeX = mix(targetGazeX, this.crossHuffDir * 0.72, cross * 0.65);
    }

    // 伸展時胸口前移、頭部輕抬，沒有另外替換模型或切換外觀。
    targetPitch += pose.headPitch-.18*this.socialPose.chin-.10*this.socialPose.nose+this.keyReactionPose.pitch+this.musicPose.nod+this.appearancePose.headDip*.34*this.appearancePose.stand;
    targetYaw+=.18*this.socialPose.tailRetract;targetRoll+=.16*this.socialPose.nose+.12*this.socialPose.tailRetract;
    // 頭、胸腹、視線皆使用同一連續睡眠進度；喚醒不突兀抖頭。
    targetPitch=mix(targetPitch,.43,this.sleepAmt)-.19*this.lifePose.startleWake;
    targetRoll=mix(targetRoll,0.10,this.sleepAmt);
    targetYaw=mix(targetYaw,0,this.sleepAmt);
    targetGazeX=mix(targetGazeX,0,this.sleepAmt);
    targetGazeY=mix(targetGazeY,-0.22,this.sleepAmt);
    this.headRot.pitch = this.sPitch.step(targetPitch, dt);
    this.headRot.yaw = this.sYaw.step(targetYaw, dt);
    this.headRot.roll = this.sRoll.step(targetRoll, dt);

    // 先變形軀幹，再獨立轉動頭部及更新配件。
    this.deformCatBody();
    this.placeHeadAndCollar(updateGeometry);
    this.updateHandoverTorso(updateGeometry);
    // 完成頭部和軀幹姿勢後才更新交接項圈，不能使用坐姿頭部位置。
    if(updateGeometry&&this.collarGroup.visible&&this.appearancePose.active&&this.appearancePose.stand>0)this.updateCollarSurface();
    const sleepRig=this.restRigWeight,posture=this.lifePose.sleepPosture,restShape=this.restRigShape,adjust=this.stretchRigWeight>0?0:posture.adjust;

    // 5b) Smooth drop-on gaming headset animation + reactive KuroCat-lime/cyan RGB earcup glow!
    const hsVal=this.musicPose.headphones;
    if (hsVal > 0.015) {
      this.headsetGroup.visible = true;
      const settled = Math.min(1, hsVal);
      const dropOffset = (1 - settled) * 0.42;
      const sc = mix(0.84, 1.0, settled) + Math.max(0, hsVal - 1) * 0.14;
      this.headsetGroup.position.set(0, dropOffset, 0);
      this.headsetGroup.scale.set(sc*CAT_HEAD_RADII.x/.745,sc*CAT_HEAD_RADII.y/.525,sc*CAT_HEAD_RADII.z/.605);
      const rgbMix = 0.5 + 0.5 * Math.sin(t * 2.3 + this.excite * 2.0);
      // Smoothly breathe between KuroCat neon-lime (#d4f53d) and electric gaming cyan (#3df2e8)
      const pulse = 0.88 + 0.12 * Math.sin(t * 5.2) + this.excite * 0.16;
      const r = clamp(mix(0.83, 0.24, rgbMix * 0.58) * pulse, 0, 1);
      const g = clamp(mix(0.96, 0.95, rgbMix * 0.58) * pulse, 0, 1);
      const b = clamp(mix(0.24, 0.92, rgbMix * 0.58) * pulse, 0, 1);
      this.headsetLedMat.color.setRGB(r, g, b);
      const micPulse = 0.78 + 0.22 * Math.sin(t * 3.8);
      this.headsetMicLedMat.color.setRGB(0.22 * micPulse, 0.97 * micPulse, 0.82 * micPulse);
    } else {
      this.headsetGroup.visible = false;
    }

    const ap=this.appearancePose,aw=Math.min(1,Math.max(ap.stand,Math.abs(ap.look),ap.walk)*4),gazeMix=aw*aw*(3-2*aw);
    const gazeX = this.sGazeX.step(mix(targetGazeX,ap.look,gazeMix), dt);
    const gazeY = this.sGazeY.step(targetGazeY, dt);

    // 6) Compact ears: perk when curious, fold flat sideways into airplane ears when cross
    const earTarget =
      -.10*carry+
      0.12 * this.excite * (1 - cross) +
      0.16 * curious -
      (petActive ? 0.15 : 0) -
      0.56 * cross -
      0.10 * this.sleepAmt;
    const earState = this.sEars.step(earTarget, dt);
    for (const e of this.ears) {
      const flick=e.s<0?pose.earLeft:pose.earRight;
      const fold=clamp(this.appearancePose.ears,0,1);
      const airplaneFold = cross*.56+this.socialPose.alert*.47+fold*1.22+.10*carry;
      // True lateral/backward pinned ear, with the pivot embedded in the head.
      e.group.rotation.z=-e.s*(e.tilt+airplaneFold-earState*.28+flick);
      e.group.rotation.x=-.06-cross*.14+curious*.10-this.socialPose.alert*.15-fold*.46;
      e.group.rotation.y=e.s*fold*.32;
      e.group.position.set(e.s*(.46*CATTA_SHAPE.earSpread*CATTA_HEAD_SCALE.x+cross*.035+fold*.045),.3*CATTA_HEAD_SCALE.y-cross*.035-fold*.085,-.04*CATTA_HEAD_SCALE.z-fold*.035);
      // 側躺 / 仰躺時耳根仍位於頭皮內。若下側耳廓先碰桌，只收回耳廓所需的最小距離，
      // 不抬起整個頭，也不縮小耳朵或硬性切掉網格。使用正式耳朵頂點的世界座標。
      if(this.sleepRigWeight>.5&&this.restRigShape.headGround>0){
        e.mesh.updateWorldMatrix(true,false);
        const attr=e.mesh.geometry.attributes.position,m=e.mesh.matrixWorld.elements;
        let minY=Infinity;
        for(let j=0;j<attr.count;j++)minY=Math.min(minY,m[1]*attr.getX(j)+m[5]*attr.getY(j)+m[9]*attr.getZ(j)+m[13]);
        const lift=Math.max(0,this.homePos.y+.004-minY);
        if(lift>0){
          const up=new THREE.Vector3(0,1,0).applyQuaternion(this.headMount.getWorldQuaternion(new THREE.Quaternion()).invert());
          e.group.position.addScaledVector(up,lift/this.catRoot.scale.y);
        }
      }
    }

    // 7) Iconic KuroCat Eyes: open / curious / grumpy zero-seam / petting lazy slits / sleep arcs
    const expressionLid=expressionLidAmount(pose.id,pose.blink,this.lifePose.annoyance,this.lifePose.anger)*(1-this.socialPose.alert);
    const blinkClose=Math.max(this.lifePose.blink,expressionLid>0&&pose.blink<.82?0:pose.blink,this.keyReactionPose.blink);

    const sleepClose=smoothstep(.08,.92,this.sleepAmt);
    const close=Math.max(this.appearancePose.blink,sleepClose,this.privacyClose,blinkClose,this.socialPose.blink,petActive?(this.petHead?.92:.38)*(1-this.socialPose.alert):0,lickReach,yawn,this.lifePose.drowsy*.70,cross*.38*(1-expressionLid),this.socialPose.joy*.94,this.socialPose.chin*.96,this.socialPose.nose*.85);
    this.cattaFace.update(dt,gazeX,gazeY,close,(petActive||this.socialPose.joy>.35)&&!this.privacyMode&&this.socialPose.alert<.1,typingActive,licking||pose.groomTongue>.02,yawn,t,this.privacyMode,updateGeometry,Math.max(lickReach,pose.groomTongue),pose.lickCycle,cross,this.socialPose.alert,pose.mouthOpen,pose.smile,pose.blush,expressionLid);
    if(!this.snapshotCapturing&&!this.appearanceActor)catAudio.setPurrIntensity(this.privacyMode?0:Math.max(petActive?.85:0,this.socialPose.joy*.85,pose.purr)*(1-this.socialPose.alert));

    // 8) Graceful 3D KuroCat Tail (sway, sleep curl, tail key patting, 3-beat grumpy desk-thump)
    this.thumpLift=this.lifePose.thumpLift;this.thumpLash=this.lifePose.thumpLash;
    if(this.lifePose.slamSerial!==this.lastLifeSlam){this.lastLifeSlam=this.lifePose.slamSerial;this.spawnSlamFx();}

    const swayRate = mix(1.0, 2.5, this.excite) * (1 - 0.75 * this.sleepAmt);
    this.tailPhase += dt * swayRate;
    const tailSway = (1 - 0.7 * this.sleepAmt) * (1 + 0.42 * curious) + pose.tailSway;

    const attached = this.tailAttached;
    const tmpTail = this.tailScratch;
    // 同一幀只計算一次完整情緒曲線；所有尾巴關節使用相同控制點。
    const walkingTail=this.appearancePose.stand>0?handoverTailControls(this.appearancePose):undefined;
    const sleepingTail=sleepRig>0?sleepTail(restShape):null;
    for (let i = 0; i < this.tailRestPts.length; i++) {
      const w = i / (this.tailRestPts.length - 1);
      const pt = this.tailCurve.points[i].copy(this.tailRestPts[i]);
      if(!this.tailHeld.size){const tailWeight=Math.pow(w,1.5);pt.x-=(.32*this.socialPose.tailRetract+.59*pose.tailNear)*tailWeight;pt.y+=(.38*this.socialPose.puff-.09*this.socialPose.tailRetract+.35*pose.tailNear)*tailWeight;pt.z+=.48*pose.tailNear*tailWeight;}
      if (cross > 0.01 && this.tailHeld.size===0) {
        tmpTail.copy(this.tailThumpPts[i]);
        tmpTail.y += this.thumpLift * 1.02 * w ** 1.4;
        tmpTail.x -= this.thumpLift * 0.18 * w ** 2;
        tmpTail.z += this.thumpLash * 0.34 * w ** 1.5;
        pt.lerp(tmpTail, cross);
      }
      const joy=Math.max(this.socialPose.joy,this.squintAmt*.65)*(1-this.sleepAmt)*(1-cross)*(1-this.socialPose.tailRetract);
      const guard=Math.max(curious*.70,this.socialPose.tailRetract*.80)*(1-this.sleepAmt)*(1-cross);
      pt.x-=joy*.28*w*w;pt.y+=joy*.62*w*w-guard*.27*w*w;
      pt.x += this.appearancePose.tail*w*.19;
      pt.x += Math.sin(this.tailPhase * 1.5 + i * 0.68) * 0.045 * w * tailSway;
      pt.y += Math.sin(this.tailPhase * 1.25 + i * 0.85) * 0.05 * w * w * tailSway;
      if(carry>0&&i===0){
        const y=.43,section=torsoSection(y);
        const root=new THREE.Vector3(0,y,section.center-section.depth*.64);
        pt.lerp(root,carry);
      }
      this.attachLocal(pt, attached);
      // 連同尾尖一律使用同一根貓咪骨架的座標，不混入未縮放的場景座標。
      if(this.appearancePose.stand>0){const target=this.tmpV3.set(...handoverTail3D(this.appearancePose,w,walkingTail)).applyMatrix4(this.catRoot.matrixWorld);attached.lerp(target,this.appearancePose.stand);}
      else if(sleepingTail){const target=this.tmpV3.set(...sleepCubic(sleepingTail,w)).applyMatrix4(this.catRoot.matrixWorld);attached.lerp(target,sleepRig);}
      pt.copy(attached);
    }

    // 不再強迫尾巴繞到鍵帽外側。不可達時取消尾巴分工，還給原本的腳掌。
    for(const [vk,id] of this.tailHeld){
      if(this.canReachTailKey(id))continue;
      this.tailHeld.delete(vk);const key=this.desk.getKeyById(id);
      if(key){this.behavior.keyDown(vk,key.spec,this.elapsed*1000,clamp(key.x/3+.5,0,1),.8);this.syncKeyAssignments();}
      if(this.tailTap.keyId===id){this.tailTap.down=false;this.tailTap.landAt=-100;}
    }
    if(!this.tailTap.down&&this.tailHeld.size){
      this.tailTap.keyId=[...this.tailHeld.values()].pop()!;this.tailTap.down=true;
    }

    const tailActive = this.tailTap.down || t - this.tailTap.landAt < 0.28;
    this.tailTap.reach += ((tailActive ? 1 : 0) - this.tailTap.reach) * approach(tailActive ? 24 : 9, dt);
    if(!tailActive&&this.tailTap.reach<.001){this.tailTap.reach=0;this.tailTap.keyId=null;}
    const tailHoverTarget = this.tailTap.down ? 0 : 0.095;
    this.tailTap.hover += (tailHoverTarget - this.tailTap.hover) * approach(34, dt);

    if(carry>0){
      const root=this.tailCurve.points[0].clone(),scale=this.catRoot.scale.x;
      for(let i=1;i<this.tailCurve.points.length;i++){
        const u=i/(this.tailCurve.points.length-1);
        const d=new THREE.Vector3(...scruffTailDelta3D(u,t,this.kinkTail)).multiplyScalar(scale).applyQuaternion(this.catRoot.quaternion);
        this.tailCurve.points[i].lerp(root.clone().add(d),carry);
      }
    }
    // 取回實際連續曲線；睡姿與站姿的四個控制點在同一空間內還原，不再多段樣條折返。
    const pts=this.tailCurve.points,root=pts[0],lengthLimit=TAIL_MODEL_LENGTH*this.catRoot.scale.x;
    let controls=tailCubicFromSamples(root.toArray(),pts[1].toArray(),pts[4].toArray(),pts[5].toArray());
    if(carry<=.001){if(sleepRig<.01&&cross<.01&&this.appearancePose.stand<.01)controls=limitTailBend(controls);controls=fitTailLength(controls,lengthLimit,sleepRig>0||cross>.01);}
    const wrap=pose.tailWrap*(1-sleepRig)*(1-cross)*(1-carry)*(1-this.appearancePose.stand)*(1-this.socialPose.tailRetract)*(this.tailHeld.size||this.privacyMode||this.appearancePose.active?0:1);
    if(wrap>0){const side=torsoSection(.22),to=(x:number,y:number,z:number)=>this.attachLocal(new THREE.Vector3(x,y,z),new THREE.Vector3()).toArray();controls=wrapTailControls(root.toArray(),lengthLimit,wrap,controls,[to(.38,.16,side.back-.34),to(side.width+.62,.12,side.center+.20),to(.32,.13,side.front+.22)]);}
    if(pose.tailNear>.001&&pose.pawTarget==='tail'&&carry<=.001&&sleepRig<.01&&this.appearancePose.stand<.01){
      const target=this.attachLocal(new THREE.Vector3(torsoSection(.65).width+.18,.62,torsoSection(.65).front+.10),new THREE.Vector3());
      const play=tailTapControls(root.toArray(),target.toArray(),lengthLimit,[1,.12,-.65]);
      if(play){controls.forEach((q,i)=>{for(let k=0;k<3;k++)q[k]=mix(q[k],play[i][k],pose.tailNear);});controls=fitTailLength(controls,lengthLimit,false,true);}
    }
    if(this.tailTap.reach>.001&&this.tailTap.keyId&&carry<=.001){
      const tip=this.desk.keyTopWorld(this.tailTap.keyId,this.tailTap.tip);
      tip.y+=this.tailTap.hover+.085;
      const target=this.tailTapPath(root,tip);
      if(target){
        controls.forEach((q,i)=>{for(let k=0;k<3;k++)q[k]=mix(q[k],target[i][k],this.tailTap.reach);});
        controls=fitTailLength(controls,lengthLimit,false,true);
      }
    }
    controls.forEach((q,i)=>this.tailRenderControls[i].set(...q));
    for(let i=0;i<pts.length;i++)this.normalTailPoint(i/(pts.length-1),pts[i]);
    this.tailKinkAmplitude=0;
    if(this.kinkTail){
      const root=this.normalTailPoint(.80),tip=this.normalTailPoint(1),delta=tip.clone().sub(root),length=delta.length(),dir=delta.normalize();
      this.tailKinkNormal.set(1,0,0).applyQuaternion(this.catRoot.quaternion);
      this.tailKinkNormal.addScaledVector(dir,-this.tailKinkNormal.dot(dir));
      if(this.tailKinkNormal.lengthSq()<1e-5)this.tailKinkNormal.set(0,0,1).addScaledVector(dir,-dir.z);
      this.tailKinkNormal.normalize();this.tailKinkAmplitude=length*.32*(1-carry);
    }
    if(updateGeometry)this.tailLimb.update(
      (u, out) => this.visibleTailPoint(u, out),
      u=>.16*CATTA_SHAPE.tailThick*CATTA_UNIT*(1+.7*(1-smoothstep(0,.16,u))**2)*(1+this.socialPose.puff*(1-this.tailTap.reach)*smoothstep(.05,.35,u)*(.75+.09*Math.sin(u*35))),
      sleepRig>0||wrap>0?{y:this.homePos.y+.004,weight:Math.max(sleepRig,wrap)}:undefined,
    );

    // 9) Sleek Unified KuroCat Arms + Cozy Tucked Idle Belly Paws!
    const updatePaw = (paw: PawTrack3D, isLeft: boolean) => {
      const activeForMouse = isLeft && mousing;
      const activeForKey = !scruff.active&&Boolean(paw.keyId && (paw.down || t - paw.t0 < 0.52)) && !this.asleep && !this.privacyMode;
      const activeForLick=licking&&!isLeft&&!activeForKey&&!activeForMouse;
      const knead=this.socialPose.knead,pressWeight=isLeft?this.socialPose.kneadLeft:this.socialPose.kneadRight;
      const drag=this.lifePose.drag;
      const reach=isLeft?pose.leftPawReach:pose.pawReach,dance=Math.max(0,paw.side*this.musicPose.paw);
      const wantTuck = !activeForMouse&&!activeForKey ? (1-stretch*.45)*(1-(activeForLick?lickReach:0))*(1-.85*knead)*(1-.95*Math.max(reach,dance,drag)) : 0;
      paw.tuckWeight += (wantTuck - paw.tuckWeight) * approach(wantTuck ? 6.5 : 22, dt);

      // 正常坐姿獨立於原本的蜷爪、打字、握鼠及睡眠。兩前腿落地承重；
      // 活動時保留原有骨架與目標，收爪後平滑回到支撐位置。
      const supported=!scruff.active&&!this.appearancePose.active&&!activeForMouse&&!activeForKey&&!activeForLick&&!tap;
      const flex=Math.max(this.sleepAmt,stretch,reach,dance,Math.abs(pose.tuck),knead);
      const wantSupport=supported?1-smoothstep(.01,.35,flex):0;
      if(this.appearancePose.active&&!scruff.active)paw.supportWeight=1-this.appearancePose.stand;
      else if(!supported)paw.supportWeight+=(0-paw.supportWeight)*approach(22,dt);
      else{
        paw.supportWeight+=(wantSupport-paw.supportWeight)*approach(14,dt);
        if(Math.abs(wantSupport-paw.supportWeight)<.002)paw.supportWeight=wantSupport;
      }

      const tuckHome = this.attachLocal(
        new THREE.Vector3(paw.side * (mix(seatedPawHalfSpan(cattaWalkingPawRadius(1),this.catRoot.scale.x),0.18,this.sleepAmt) + stretch * 0.035 + knead*.035-.07*pose.tuck+.04*dance),
          mix(0.16,0.12,this.sleepAmt) - stretch * 0.035 + knead*.06-pressWeight*.12+.2*dance+(isLeft?0:.035*this.lifePose.dreamTwitch), mix(0.54,0.56,this.sleepAmt) + stretch * 0.18 + pressWeight*.11-.11*pose.tuck),
        this.tmpV3,
      );

      if(this.appearancePose.active&&!scruff.active){const rest=this.seatedFrontFoot(paw.side,new THREE.Vector3());this.walkingFoot(isLeft?0:1,rest,paw.pos);paw.spring.x.copy(paw.pos);paw.spring.v.set(0,0,0);paw.last.copy(paw.pos);return;}
      if(carry>0){
        const section=torsoSection(RIG_SHOULDER_Y);
        const root=this.attachLocal(new THREE.Vector3(...scruffJointLocal3D(section.width,section.center,section.depth,RIG_SHOULDER_Y,paw.side,true)),new THREE.Vector3());
        const offsets=scruffLimbOffsets3D(true,paw.side);
        const d=new THREE.Vector3(...offsets.end).multiplyScalar(this.catRoot.scale.x).applyQuaternion(this.catRoot.quaternion);
        // 以連續腳掌網格的中心為目標，反算既有 pawCapCenter 偏移。
        const target=root.add(d);target.y-=.12*CATTA_SHAPE.footSize*CATTA_UNIT;target.z+=.09*CATTA_SHAPE.footSize*CATTA_UNIT;
        const goal=tuckHome.clone().lerp(target,carry);
        paw.pos.copy(paw.spring.step(goal,dt));paw.last.copy(paw.pos);return;
      }
      if (activeForMouse) {
        const mt = this.desk.mouseTopWorld(this.tmpV1);
        paw.pos.copy(paw.spring.step(mt, dt));
        paw.last.copy(paw.pos);
        return;
      }
      if (activeForKey && paw.keyId) {
        const kt = this.desk.keyTopWorld(paw.keyId, this.tmpV1);
        if (paw.down) {
          const u = clamp((t - paw.t0) / paw.dur, 0, 1);
          paw.pos.lerpVectors(paw.from, kt, smoothstep(0, 1, u));
          paw.pos.y += Math.sin(u * Math.PI) * 0.22;
          paw.spring.x.copy(paw.pos);
          paw.spring.v.set(0, 0, 0);
        } else {
          const hover = this.tmpV2.set(kt.x, kt.y + 0.14, kt.z - 0.05);
          paw.pos.copy(paw.spring.step(hover, dt));
        }
        paw.last.copy(paw.pos);
        return;
      }

      if(reach>.015&&pose.pawTarget){
        const goal=this.tmpV1;
        if(pose.pawTarget==='face'){this.cattaFace.root.updateWorldMatrix(true,false);goal.set(pose.pawX*.68,-pose.pawY*.48,.61);this.cattaFace.root.localToWorld(goal);}
        else if(pose.pawTarget==='tail')goal.copy(this.tailCurve.points[this.tailCurve.points.length-1]);
        else if(pose.pawTarget==='play')this.getPlayPoint(pose.pawX,pose.pawY,goal);
        else if(pose.pawTarget==='keyboard'){const id=isLeft===(this.desk.getOrientation()==='cat')?'l':'a';this.desk.keyTopWorld(id,goal);goal.y+=.035;}
        else if(pose.pawTarget==='hold'){this.getFoodPoint(pose.playY,goal);goal.x+=paw.side*(pose.playTarget==='note'?.19:pose.playTarget==='gift'?.14:.10);goal.y-=.055;}
        else if(pose.pawTarget==='beg')this.attachLocal(goal.set(paw.side*.27,.72,.60),goal);
        else this.attachLocal(goal.set(paw.side*.27,.62,.60),goal);
        goal.lerp(tuckHome,1-reach);
        const shoulder=this.attachLocal(this.arms[isLeft?0:1].shoulderLocal,this.tmpV2);
        const [gx,gy,gz]=limitCompanionPaw([shoulder.x,shoulder.y,shoulder.z],[goal.x,goal.y,goal.z],RIG_SHOULDER_Y*this.catRoot.scale.x);
        goal.set(gx,gy,gz);
        paw.pos.copy(paw.spring.step(goal,dt));paw.last.copy(paw.pos);return;
      }
      if(activeForLick){
        // Catta 原始舔爪目標，換算至目前頭部世界座標。
        this.headMount.updateWorldMatrix(true,false);
        const goal=this.tmpV1.copy(this.cattaFace.tongue.position);
        goal.y-=.13;goal.z+=.06;
        this.cattaFace.root.localToWorld(goal);
        goal.lerp(tuckHome,1-lickReach);
        const shoulder=this.attachLocal(this.arms[1].shoulderLocal,this.tmpV2);
        const [gx,gy,gz]=limitCompanionPaw([shoulder.x,shoulder.y,shoulder.z],[goal.x,goal.y,goal.z],RIG_SHOULDER_Y*this.catRoot.scale.x);
        goal.set(gx,gy,gz);
        paw.pos.copy(paw.spring.step(goal,dt));paw.last.copy(paw.pos);return;
      }
      // 清醒時從肩根向地面直立支撐；只有睡眠、舔爪等動作才回到蜷爪目標。
      if(paw.supportWeight>0)tuckHome.lerp(this.seatedFrontFoot(paw.side,new THREE.Vector3()),paw.supportWeight);
      paw.pos.copy(paw.spring.step(tuckHome, dt));
      // 完成落座後腳掌固定，避免呼吸造成腳掌滑移或彈簧殘留抖動。
      if(paw.supportWeight===1&&paw.pos.distanceTo(tuckHome)<.002&&paw.spring.v.lengthSq()<.002){
        paw.pos.copy(tuckHome);paw.spring.x.copy(tuckHome);paw.spring.v.set(0,0,0);
      }
      paw.last.copy(paw.pos);
    };
    updatePaw(this.paws.L, true);
    updatePaw(this.paws.R, false);

    for(let i=0;i<this.appearanceHind.length;i++){
      const hp=this.appearanceHind[i];hp.position.copy(this.appearanceHindHome[i]);hp.scale.set(...CATTA_SEATED_PAW_SCALE);hp.visible=true;
    }
    this.hindRest.updateWorldMatrix(true, false);
    const rest = this.hindRest.getWorldPosition(new THREE.Vector3());
    const hindActive = !scruff.active&&!this.appearancePose.active&&!!this.hindKey && !this.privacyMode && !this.asleep;
    if (hindActive && !this.hindMoving) { this.hindSpring.x.copy(rest); this.hindSpring.v.set(0,0,0); }
    if (hindActive) this.hindMoving = true;
    const target = hindActive ? this.desk.keyTopWorld(this.hindKey!, new THREE.Vector3()) : rest;
    const end = this.hindSpring.step(target, dt);
    if (!hindActive && end.distanceTo(rest) < 0.015) this.hindMoving = false;
    const visible = this.hindMoving&&this.appearancePose.stand<.08;
    this.hindRest.visible = !visible;
    this.hindPaw.visible = this.hindLimb.fill.mesh.visible = visible;
    for (const cap of this.hindLimb.caps) cap.visible = visible;
    if (visible) {
      const root = this.attachLocal(new THREE.Vector3(0.42, 0.22, 0.22), new THREE.Vector3());
      if(updateGeometry)this.hindLimb.update((u, out) => { out.lerpVectors(root, end, u); out.y += Math.sin(u * Math.PI) * 0.06; }, u => mix(0.105, 0.075, u));
      this.hindPaw.position.copy(end);
    }

    // Same one-piece rounded Catta paw as the forelegs. The hind knee/hock
    // still use their own cubic curve; no separate ellipsoid at walking poses.
    if(this.appearancePose.stand>.0001){
      if(!this.walkingHind.length)for(const side of [-1,1])this.walkingHind.push(createCattaLimb(this.appearanceGroup,this.furSystem.createMaterial('ARM',side),18));
      const w=this.appearancePose.stand,growth=smoothstep(0,.30,w),seatWeight=1-smoothstep(.08,.30,w);
      for(let i=0;i<2;i++){
        const side=i===0?-1:1,limb=this.walkingHind[i];limb.fill.mesh.visible=true;
        const rest=this.tmpV1.copy(this.appearanceHindHome[i]).applyMatrix4(this.catRoot.matrixWorld);
        const toe=this.walkingFoot(i+2,rest,this.tmpV2).clone();
        const paw=this.appearanceHind[i];
        // The original idle hind paw remains exactly as before at stand=0.
        // During rise/sit it retracts into the continuous cap, never remains
        // as a second bulb attached to a fully extended walking leg.
        paw.visible=seatWeight>0;
        if(paw.visible){
          paw.position.copy(this.catRoot.worldToLocal(toe.clone()));
          paw.scale.set(...CATTA_SEATED_PAW_SCALE).multiplyScalar(seatWeight);
        }
        const end=this.pawCapCenter(toe,new THREE.Vector3()).lerp(toe,1-growth);
        const root=this.handoverJoint(i+2,this.attachLocal(this.tmpV3.set(side*.34,.43,-.34),new THREE.Vector3()));
        const bend=felineLegBend(false,this.appearanceFootLift[i+2]),span=.62*growth;
        const knee=new THREE.Vector3().lerpVectors(root,end,bend.joint).addScaledVector(this.appearanceForward,bend.jointOffset*span);
        const ankle=new THREE.Vector3().lerpVectors(root,end,bend.distal).addScaledVector(this.appearanceForward,bend.distalOffset*span);
        if(updateGeometry)limb.update((u,out)=>{const v=1-u;out.copy(root).multiplyScalar(v*v*v).addScaledVector(knee,3*v*v*u).addScaledVector(ankle,3*v*u*u).addScaledVector(end,u*u*u);},u=>cattaWalkingPawRadius(u)*growth,{y:this.homePos.y+.004+this.appearanceFootLift[i+2]*.19*w,weight:growth*(1-smoothstep(0,.25,this.appearanceFootLift[i+2]))});
      }
    }else if(carry>0){
      // 延用原本四足走路的連續圓頭後腿；根在實際臀部截面內部，
      // 放下時由同一隻後爪逐漸回到原坐姿，不出現獨立圓球或斷面。
      if(!this.walkingHind.length)for(const side of [-1,1])this.walkingHind.push(createCattaLimb(this.appearanceGroup,this.furSystem.createMaterial('ARM',side),18));
      const growth=smoothstep(0,.30,carry),seatWeight=1-smoothstep(.04,.30,carry),scale=this.catRoot.scale.x;
      this.hindLimb.fill.mesh.visible=false;this.hindPaw.visible=false;
      for(const cap of this.hindLimb.caps)cap.visible=false;
      for(let i=0;i<2;i++){
        const side=i===0?-1:1,leg=this.walkingHind[i],hp=this.appearanceHind[i],y=.43,sec=torsoSection(y);
        const root=this.attachLocal(new THREE.Vector3(...scruffJointLocal3D(sec.width,sec.center,sec.depth,y,side,false)),new THREE.Vector3());
        const rest=this.appearanceHindHome[i].clone().applyMatrix4(this.catRoot.matrixWorld),offsets=scruffLimbOffsets3D(false,side);
        const target=(v:[number,number,number])=>root.clone().add(new THREE.Vector3(...v).multiplyScalar(scale).applyQuaternion(this.catRoot.quaternion));
        const end=rest.clone().lerp(target(offsets.end),carry);
        const knee=root.clone().lerp(rest,.43).lerp(target(offsets.joint),carry);
        const hock=root.clone().lerp(rest,.79).lerp(target(offsets.distal),carry);
        hp.position.copy(this.catRoot.worldToLocal(end.clone()));hp.scale.set(...CATTA_SEATED_PAW_SCALE).multiplyScalar(seatWeight);hp.visible=seatWeight>.001;
        leg.fill.mesh.visible=growth>.001;
        if(updateGeometry)leg.update((u,out)=>{const v=1-u;out.copy(root).multiplyScalar(v*v*v).addScaledVector(knee,3*v*v*u).addScaledVector(hock,3*v*u*u).addScaledVector(end,u*u*u);},u=>mix(cattaWalkingPawRadius(u),scruffLimbRadius3D(false,u)*scale,carry)*growth);
      }
    }else if(sleepRig>0){
      // 原後腿網格與同一臀部截面同步形變，原待機後掌收進連續腳掌末端。
      if(!this.walkingHind.length)for(const side of [-1,1])this.walkingHind.push(createCattaLimb(this.appearanceGroup,this.furSystem.createMaterial('ARM',side),18));
      const growth=smoothstep(0,.32,sleepRig),seatWeight=1-growth;
      this.hindLimb.fill.mesh.visible=this.hindPaw.visible=false;for(const cap of this.hindLimb.caps)cap.visible=false;
      for(let i=0;i<2;i++){
        const side=i===0?-1:1,limb=this.walkingHind[i],hp=this.appearanceHind[i],s=torsoSection(.43);
        const root=this.attachLocal(new THREE.Vector3(side*s.width*.30,.43,s.center+s.depth*.12),new THREE.Vector3());
        const normalEnd=(i===1&&this.hindMoving?end.clone():this.appearanceHindHome[i].clone().applyMatrix4(this.catRoot.matrixWorld));
        const q=sleepLeg(restShape,i+2,adjust),target=new THREE.Vector3();
        const endTarget=target.set(...q[3]).applyMatrix4(this.catRoot.matrixWorld);
        hp.position.copy(this.catRoot.worldToLocal(normalEnd.clone().lerp(endTarget,sleepRig)));hp.scale.set(...CATTA_SEATED_PAW_SCALE).multiplyScalar(seatWeight);hp.visible=seatWeight>.001;
        limb.fill.mesh.visible=growth>.001;
        if(updateGeometry)limb.update((u,out)=>{
          target.set(...sleepLegPoint(q,u,!!restShape.arch)).applyMatrix4(this.catRoot.matrixWorld);
          out.lerpVectors(root,normalEnd,u).lerp(target,sleepRig);
        },u=>cattaWalkingPawRadius(u)*growth,{y:this.homePos.y+.004,weight:sleepRig});
      }
    }else for(const limb of this.walkingHind)limb.fill.mesh.visible=false;
    // 全部 3D 前肢共享一次幾何生成；各狀態只提供落點及連續的姿勢權重。
    const seatedWeight=(1-this.appearancePose.stand)*(1-sleepRig)*(1-carry);
    const seatedSections: {t:number;y:number;cx:number;hw:number}[]=[];
    if(updateGeometry&&seatedWeight>.001){
      const a=new THREE.Vector3(),b=new THREE.Vector3();
      for(let i=0;i<=24;i++){
        const t=i/24;this.collarSeatedPoint(t,0,a);this.collarSeatedPoint(t,Math.PI,b);
        seatedSections.push({t,y:(a.y+b.y)*.5,cx:(a.x+b.x)*.5,hw:Math.max(.015,Math.abs(a.x-b.x)*.5)});
      }
    }
    const matrix=this.catRoot.matrixWorld,inverse=matrix.clone().invert(),scale=this.catRoot.scale.x;
    for (const arm of this.arms) {
      const index=arm.s<0?0:1,pawTrack=arm.s<0?this.paws.L:this.paws.R;
      const section=torsoSection(arm.shoulderLocal.y),support=pawTrack.supportWeight,stand=this.appearancePose.stand;
      arm.shoulderLocal.x=arm.s*forelimbRootX(section.width,cattaWalkingPawRadius(1),scale);
      arm.shoulderLocal.z=section.center+section.depth*mix(.43,.49,support);
      this.attachLocal(arm.shoulderLocal,arm.shoulder);
      if(stand>0)this.handoverJoint(index,arm.shoulder);
      arm.hand.copy(pawTrack.pos);
      const tuck=pawTrack.tuckWeight,onMouse=arm.s<0&&mousing;
      const tip=this.pawCapCenter(arm.hand,this.armTipScratch);
      const gestureReach=(arm.s<0?pose.leftPawReach:pose.pawReach)>.015||(!onMouse&&licking&&arm.s>0);
      const reaching=!scruff.active&&!this.appearancePose.active&&!this.privacyMode&&!this.asleep&&(onMouse||gestureReach||Boolean(pawTrack.keyId&&(pawTrack.down||t-pawTrack.t0<.52)));
      const root=arm.shoulder.clone().applyMatrix4(inverse).toArray() as [number,number,number];
      let end=tip.clone().applyMatrix4(inverse).toArray() as [number,number,number];
      let elbow:[number,number,number]|null=null;
      if(reaching){
        const ik=solveForelimb(root,end,RIG_SHOULDER_Y,[0,0,1]);
        end=ik.end as [number,number,number];elbow=ik.elbow as [number,number,number];
        const adjusted=new THREE.Vector3(...end).applyMatrix4(matrix);arm.hand.add(adjusted.clone().sub(tip));tip.copy(adjusted);
      }
      let controls=forelimbControls3D(root,end,RIG_SHOULDER_Y,elbow,1-support);
      if(updateGeometry&&seatedSections.length>1){
        const surface=new THREE.Vector3();
        // 校正整條三次曲線的控制點，而非逐點推離胸腹後再生成折返曲線。
        controls=fitForelimbClearance3D(controls,RIG_SHOULDER_Y,seatedWeight*(1-support),(q,u)=>{
          let i=seatedSections.findIndex(s=>s.y>=q[1]);if(i<0)i=seatedSections.length-1;i=Math.max(1,i);
          const lo=seatedSections[i-1],hi=seatedSections[i],w=clamp((q[1]-lo.y)/Math.max(.001,hi.y-lo.y),0,1);
          const station=mix(lo.t,hi.t,w),cx=mix(lo.cx,hi.cx,w),hw=mix(lo.hw,hi.hw,w),radius=cattaWalkingPawRadius(u)/scale;
          if(Math.abs(q[0]-cx)>=hw+radius*.35||q[1]<lo.y-.01||q[1]>hi.y+.01)return -Infinity;
          this.collarSeatedPoint(station,Math.acos(clamp((q[0]-cx)/hw,-1,1)),surface);
          return surface.z+radius*.36;
        });
      }
      const lift=this.appearanceFootLift[index],bend=felineLegBend(true,lift);
      if(stand>0){
        const straight=forelimbControls3D(root,end,RIG_SHOULDER_Y,null,0);
        straight[1][2]+=bend.jointOffset*.62/scale;straight[2][2]+=bend.distalOffset*.62/scale;
        controls=blendForelimbControls3D(controls,straight,stand);
      }
      if(carry>0){
        const offsets=scruffLimbOffsets3D(true,arm.s);
        const joint=root.map((v,k)=>v+offsets.joint[k]) as [number,number,number];
        const distal=root.map((v,k)=>v+offsets.distal[k]) as [number,number,number];
        controls=blendForelimbControls3D(controls,[root,joint,distal,end],carry);
      }
      arm.c1.set(...controls[1]).applyMatrix4(matrix);arm.c2.set(...controls[2]).applyMatrix4(matrix);
      if(updateGeometry){
        const rest=sleepRig>0?sleepLeg(restShape,index,adjust):null;
        const restPoint=rest?(u:number)=>sleepLegPoint(rest,u,!!restShape.arch) as [number,number,number]:null;
        const contactWeight=(this.appearancePose.active?1-smoothstep(0,.25,lift):mix(support,1,sleepRig))*(1-carry);
        // 清醒承重時調整肩根附著位置，而不是扭曲前腿中心線。
        const seatedSupport=clamp(support*(1-stand)*(1-sleepRig)*(1-carry),0,1);
        const seatedRoot:[number,number,number]=[...root];
        if(seatedSupport>0){
          const station=clamp(arm.shoulderLocal.y/CAT_TORSO_TOP,0,1);
          const left=this.collarSeatedPoint(station,Math.PI,new THREE.Vector3());
          const right=this.collarSeatedPoint(station,0,new THREE.Vector3());
          const cos=clamp((2*root[0]-left.x-right.x)/Math.max(.001,right.x-left.x),-1,1);
          const surface=this.collarSeatedPoint(station,Math.acos(cos),new THREE.Vector3());
          seatedRoot[2]=surface.z-.075;
        }
        const straightPoint=new THREE.Vector3();
        arm.limb.update((u,out)=>{
          if(seatedSupport===1)out.set(...seatedForelimbPoint3D(seatedRoot,end,u));
          else{
            out.set(...sampleForelimbPose3D(controls,u,restPoint,sleepRig));
            if(seatedSupport>0)out.lerp(straightPoint.set(...seatedForelimbPoint3D(seatedRoot,end,u)),seatedSupport);
          }
          return out.applyMatrix4(matrix);
        },
          u=>{
            const original=cattaWalkingPawRadius(u);
            // 待機上段只在肩根收束；外露直線段保持固定半徑，掌端才自然圓潤。
            // 活動姿勢維持原半徑曲線，避免把幾何直線做成側面波浪輪廓。
            const shaft=cattaWalkingPawRadius(.76);
            const joined=mix(mix(.04,shaft,smoothstep(0,.12,u)),cattaWalkingPawRadius(1),smoothstep(.82,1,u));
            return mix(mix(original,joined,seatedSupport),scruffLimbRadius3D(true,u)*scale,carry);
          },
          contactWeight>0?{y:this.homePos.y+.004+lift*.19*stand,weight:contactWeight}:undefined);
      }

      // Soft sculpted plush paw resting cleanly right behind top edge of keyboard when calm
      const pawScale = mix(1.0, 0.94, tuck);
      arm.paw.position.set(arm.hand.x, arm.hand.y - 0.010, arm.hand.z + 0.014);
      arm.paw.scale.set(.2*CATTA_SHAPE.footSize*CATTA_UNIT*pawScale,.11*CATTA_SHAPE.footSize*CATTA_UNIT*pawScale,.31*CATTA_SHAPE.footSize*CATTA_UNIT*pawScale);
      arm.paw.rotation.y = mix(Math.atan2(arm.hand.x - arm.c2.x, Math.max(0.1, arm.hand.z - arm.c2.z)) * 0.42,Math.atan2(this.appearanceForward.x,this.appearanceForward.z),this.appearancePose.stand);

      // Hide floating grey arc — the real sculpted 3D bean paws read cleanly on their own!
      arm.tuckArc.visible = false;
    }

    // 10) Floating Key Bubbles, Anger Mark 💢 & Sleep Zzz FX
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const p = this.popups[i];
      const age = t - p.t0;
      const tailAge = p.upAt !== null ? t - p.upAt : 0;
      if (age > 1.2 || tailAge > 0.55) {
        this.scene.remove(p.sprite);
        p.sprite.material.dispose();
        this.popups.splice(i, 1);
        continue;
      }
      const pop = smoothstep(0, 0.12, age);
      const fade = p.upAt !== null ? 1 - smoothstep(0.18, 0.55, tailAge) : 1;
      p.sprite.position.y += dt * 0.20;
      const s = 0.72 + 0.28 * pop;
      p.sprite.scale.set(p.baseW * s, p.baseH * s, 1);
      p.sprite.material.opacity = fade;
    }

    if(updateGeometry){if(this.appearancePose.active){for(const sprite of this.motionSprites)sprite.visible=false;for(const bar of this.spectrumBars)bar.visible=false;}else this.updateMotionExtras(pose);}
    if (cross > 0.25&&!this.appearancePose.active) {
      this.angerSprite.visible = true;
      const pulse = 1 + 0.10 * Math.sin(t * 14) + (t - this.lastSlam < 0.22 ? 0.16 : 0);
      this.headMount.updateWorldMatrix(true,false);
      const headWorld = new THREE.Vector3(-0.52, 0.44, 0.18).applyMatrix4(this.headMount.matrixWorld);
      this.angerSprite.position.copy(headWorld);
      this.angerSprite.scale.setScalar(0.30 * pulse * smoothstep(0.25, 0.65, cross));
    } else {
      this.angerSprite.visible = false;
    }

    if (this.sleepAmt > 0.65 && t >= this.nextZ) {
      this.nextZ = t + 1.35;
      this.headMount.updateWorldMatrix(true,false);
      const zPos = new THREE.Vector3(0.46, 0.42, 0.16).applyMatrix4(this.headMount.matrixWorld);
      this.spawnFx('z', zPos, new THREE.Vector3(0.08, 0.36, 0), 0.22, 2.3);
    }

    for (let i = this.fxList.length - 1; i >= 0; i--) {
      const fx = this.fxList[i];
      const u = (t - fx.t0) / fx.dur;
      if (u >= 1) {
        this.scene.remove(fx.sprite);
        fx.sprite.material.dispose();
        this.fxList.splice(i, 1);
        continue;
      }
      fx.sprite.position.addScaledVector(fx.vel, dt);
      if (fx.kind === 'z') {
        fx.sprite.position.x = fx.baseX + Math.sin(u * Math.PI * 2.2) * 0.08 + u * 0.14;
        const sc = fx.size * (0.65 + 0.65 * u);
        fx.sprite.scale.set(sc, sc, 1);
        fx.sprite.material.opacity = smoothstep(0, 0.18, u) * (1 - smoothstep(0.62, 1, u));
      } else if (fx.kind === 'bang') {
        const sc = fx.size * (0.55 + 0.65 * smoothstep(0, 0.4, u));
        fx.sprite.scale.set(sc, sc, 1);
        fx.sprite.material.opacity = 1 - smoothstep(0.35, 1, u);
      } else {
        fx.vel.multiplyScalar(1 - approach(3.2, dt));
        const sc = fx.size * (0.8 + 0.9 * u);
        fx.sprite.scale.set(sc, sc, 1);
        fx.sprite.material.opacity = (1 - u) * 0.85;
      }
    }
  }
}

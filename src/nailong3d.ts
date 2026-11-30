import * as THREE from 'three';
import type { BodyMotion } from './rosewatchMotion';
import { project } from './rosewatchRig';
import { StandingArtMeshStage } from './standingArtMesh3d';
import {
  buildNailongUnifiedBaseCanvas,
  NAILONG_UNIFIED_RECT,
  paintNailongUnifiedFace,
} from './standingFaceDecal2d';
import { FLAT, flatPitch, flatYaw, sleeveRotation } from './standingFlatSpace';
import {
  bakeGeodesicWeights,
  sampleAlphaGridFromCanvas,
  SkinnedArtMesh3D,
  type GeodesicBoneSeed,
  type SkinBonePose,
  type SkinBoneRest,
} from './standingSkinnedMesh3d';

/** `mad_hatter` = tailored blue jacket + top hat; `classic` = clothes-free internet-classic Nailong. */
export type NailongVariant = 'mad_hatter' | 'classic';

const ART_CENTER = 250;
const ART_TOP = 8;
const ART_SCALE = 0.77;
const RIM_COLOR = '#ffe694';
const SHADOW_TINT = '#7a4e18';

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const smoothstep = (e0: number, e1: number, x: number): number => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
const qInt = (v: number, s: number): number => Math.round(v * s);

/** Per-arm 3D pose state passed from `NailongRenderer` into `NailongStage3D`. */
export interface NailongArmPoseInput {
  tipX: number;
  tipY: number;
  reach: number;
  overDesk: boolean;
  device: 'keys' | 'mouse' | null;
  pressure: number;
  depthZ: number;
  isFrontGesture: boolean;
}

/** Per-frame kinematic and expression snapshot driving `NailongStage3D`. */
export interface NailongPoseInput {
  dt: number; now: number; logicalW: number; logicalH: number;
  bodyShiftX: number; bodyShiftY: number; motion: BodyMotion;
  gazeX: number; gazeY: number; idleSway: number; breath: number; squashValue: number;
  headTilt: number; headNod: number; bowed: number; privacyBow: number; privacyMode: boolean;
  dragLift: number; working: number; shy: number; huff: number; cheering: number;
  openLaugh: number; surprisedFace: number; startled: number; yawn: number; eyeClosure: number;
  petAmount: number; sparkleLagX: number; sparkleLagY: number;
  hatLift: number; hatTilt: number; featherTarget: number; watchAngle: number;
  bowtieWave: number; tailAngle: number;
  arms: { left: NailongArmPoseInput; right: NailongArmPoseInput };
}

interface RigAnchors {
  neckY: number;
  leftShoulder: { x: number; y: number };
  leftElbow: { x: number; y: number };
  leftRestPaw: { x: number; y: number };
  rightShoulder: { x: number; y: number };
  rightElbow: { x: number; y: number };
  rightRestPaw: { x: number; y: number };
  legSplitY: number;
  tailBase: { x: number; y: number };
}

const MAD_HATTER_ANCHORS: RigAnchors = {
  neckY: 224,
  leftShoulder: { x: 164, y: 268 },
  leftElbow: { x: 132, y: 297 },
  leftRestPaw: { x: 100, y: 326 },
  rightShoulder: { x: 336, y: 268 },
  rightElbow: { x: 368, y: 297 },
  rightRestPaw: { x: 400, y: 326 },
  legSplitY: 366,
  tailBase: { x: 336, y: 356 },
};

const CLASSIC_ANCHORS: RigAnchors = {
  neckY: 236,
  leftShoulder: { x: 182, y: 268 },
  leftElbow: { x: 145, y: 302 },
  leftRestPaw: { x: 108, y: 336 },
  rightShoulder: { x: 318, y: 268 },
  rightElbow: { x: 355, y: 302 },
  rightRestPaw: { x: 392, y: 336 },
  legSplitY: 378,
  tailBase: { x: 336, y: 372 },
};

function buildSeeds(classic: boolean): GeodesicBoneSeed[] {
  if (classic) {
    return [
      { boneIdx: 0, ax: 226, ay: 374, bx: 274, by: 374, radius: 14, falloff: 24 },
      { boneIdx: 1, ax: 250, ay: 266, bx: 250, by: 350, radius: 44, falloff: 22 },
      // Wide lower/mid belly seed keeps both pear flanks 100% locked to torso during arm lifts
      { boneIdx: 1, ax: 196, ay: 326, bx: 304, by: 326, radius: 34, falloff: 20 },
      { boneIdx: 2, ax: 250, ay: 146, bx: 250, by: 208, radius: 40, falloff: 20 },
      { boneIdx: 3, ax: 168, ay: 278, bx: 148, by: 298, radius: 9, falloff: 15 },
      { boneIdx: 4, ax: 138, ay: 310, bx: 108, by: 336, radius: 10, falloff: 15 },
      { boneIdx: 5, ax: 332, ay: 278, bx: 352, by: 298, radius: 9, falloff: 15 },
      { boneIdx: 6, ax: 362, ay: 310, bx: 392, by: 336, radius: 10, falloff: 15 },
      { boneIdx: 7, ax: 208, ay: 396, bx: 208, by: 432, radius: 14, falloff: 18 },
      { boneIdx: 8, ax: 292, ay: 396, bx: 292, by: 432, radius: 14, falloff: 18 },
      { boneIdx: 9, ax: 344, ay: 372, bx: 360, by: 366, radius: 7, falloff: 14 },
    ];
  }
  return [
    { boneIdx: 0, ax: 226, ay: 366, bx: 274, by: 366, radius: 14, falloff: 22 },
    { boneIdx: 1, ax: 250, ay: 256, bx: 250, by: 346, radius: 46, falloff: 22 },
    { boneIdx: 1, ax: 196, ay: 324, bx: 304, by: 324, radius: 34, falloff: 20 },
    { boneIdx: 2, ax: 250, ay: 48, bx: 250, by: 200, radius: 40, falloff: 20 },
    { boneIdx: 3, ax: 156, ay: 273, bx: 136, by: 293, radius: 9, falloff: 15 },
    { boneIdx: 4, ax: 124, ay: 304, bx: 100, by: 326, radius: 10, falloff: 15 },
    { boneIdx: 5, ax: 344, ay: 273, bx: 364, by: 293, radius: 9, falloff: 15 },
    { boneIdx: 6, ax: 376, ay: 304, bx: 400, by: 326, radius: 10, falloff: 15 },
    { boneIdx: 7, ax: 210, ay: 386, bx: 210, by: 428, radius: 14, falloff: 18 },
    { boneIdx: 8, ax: 290, ay: 386, bx: 290, by: 428, radius: 14, falloff: 18 },
    { boneIdx: 9, ax: 334, ay: 368, bx: 358, by: 354, radius: 8, falloff: 14 },
  ];
}

function createBonePose(): SkinBonePose {
  return { rot: 0, tx: 0, ty: 0, scale: 1, z: 0 };
}

/**
 * Single-image 10-bone 2D Dual-Quaternion (DQ) volume-preserving skeletal stage for Nailong
 * (`mad_hatter` & `classic`). Uses Alpha-aware geodesic weight baking so bone influences strictly
 * follow connected plush silhouettes with zero volume collapse, zero cross-gap stretch, and zero tears.
 */
export class NailongStage3D {
  private readonly stage = new StandingArtMeshStage(ART_CENTER, ART_TOP, ART_SCALE);
  private readonly classic: boolean;
  private readonly anchors: RigAnchors;
  private readonly baseCanvas: HTMLCanvasElement;
  private readonly liveCanvas: HTMLCanvasElement;
  private readonly liveCtx: CanvasRenderingContext2D | null;
  private readonly liveTex: THREE.CanvasTexture;
  private readonly skinned: SkinnedArtMesh3D;
  private readonly bones: readonly SkinBoneRest[];
  private readonly poses: SkinBonePose[];
  private lastFaceSig = '';
  private hasForegroundArms = false;

  constructor(atlas: HTMLImageElement, variant: NailongVariant = 'mad_hatter', classicFull: HTMLImageElement | null = null) {
    this.classic = variant === 'classic' && classicFull !== null;
    this.anchors = this.classic ? CLASSIC_ANCHORS : MAD_HATTER_ANCHORS;
    const a = this.anchors;

    this.baseCanvas = buildNailongUnifiedBaseCanvas(atlas, this.classic ? classicFull : null);
    this.liveCanvas = document.createElement('canvas');
    this.liveCanvas.width = this.baseCanvas.width;
    this.liveCanvas.height = this.baseCanvas.height;
    this.liveCtx = this.liveCanvas.getContext('2d');
    this.liveCtx?.drawImage(this.baseCanvas, 0, 0);

    this.liveTex = new THREE.CanvasTexture(this.liveCanvas);
    this.liveTex.colorSpace = THREE.SRGBColorSpace;
    this.liveTex.minFilter = THREE.LinearFilter;
    this.liveTex.magFilter = THREE.LinearFilter;
    this.liveTex.generateMipmaps = false;

    // 10-bone hierarchy: pelvis -> torso -> (head, 2-bone leftArm, 2-bone rightArm, tail) + pelvis -> legs
    this.bones = [
      { name: 'pelvis', parent: -1, pivotX: 250, pivotY: 432 },
      { name: 'torso', parent: 0, pivotX: 250, pivotY: 344 },
      { name: 'head', parent: 1, pivotX: 250, pivotY: a.neckY },
      { name: 'leftUpperArm', parent: 1, pivotX: a.leftShoulder.x, pivotY: a.leftShoulder.y },
      { name: 'leftForearm', parent: 3, pivotX: a.leftElbow.x, pivotY: a.leftElbow.y },
      { name: 'rightUpperArm', parent: 1, pivotX: a.rightShoulder.x, pivotY: a.rightShoulder.y },
      { name: 'rightForearm', parent: 5, pivotX: a.rightElbow.x, pivotY: a.rightElbow.y },
      { name: 'leftLeg', parent: 0, pivotX: 210, pivotY: a.legSplitY },
      { name: 'rightLeg', parent: 0, pivotX: 290, pivotY: a.legSplitY },
      { name: 'tail', parent: 1, pivotX: a.tailBase.x, pivotY: a.tailBase.y },
    ];
    this.poses = this.bones.map(() => createBonePose());

    // Bake geodesic weights strictly through opaque pixels (zero armpit, hip, or tail leakage)
    const alphaGrid = sampleAlphaGridFromCanvas(this.baseCanvas, 140, 154);
    const sampleWeights = bakeGeodesicWeights(
      alphaGrid, 140, 154, NAILONG_UNIFIED_RECT, this.bones.length, buildSeeds(this.classic), 20,
    );

    const sampleFgMask = (artX: number, artY: number): number => {
      const armBandY = smoothstep(240, 260, artY) * smoothstep(374, 350, artY);
      const dL = Math.hypot(artX - a.leftRestPaw.x, artY - a.leftRestPaw.y);
      const dR = Math.hypot(artX - a.rightRestPaw.x, artY - a.rightRestPaw.y);
      return Math.max(smoothstep(34, 18, dL), smoothstep(34, 18, dR)) * armBandY;
    };

    this.skinned = new SkinnedArtMesh3D({
      map: this.liveTex,
      artRect: NAILONG_UNIFIED_RECT,
      segX: 64,
      segY: 72,
      bones: this.bones,
      sampleWeights,
      sampleFgMask,
      alphaMask: { data: alphaGrid, width: 140, height: 154 },
      reliefDepth: 20 * FLAT.relief,
      rimColor: RIM_COLOR,
      shadowTint: SHADOW_TINT,
    });
    this.stage.bodyRoot.add(this.skinned.mesh);
    this.stage.fgRoot.add(this.skinned.fgMesh);
  }

  /** Synchronizes flat-space 10-bone volume-preserving DQ pose and dirty-throttled face overlay. */
  public syncPose(p: NailongPoseInput): void {
    this.stage.syncViewport(p.logicalW, p.logicalH, p.bodyShiftX, p.bodyShiftY);

    const bodyYaw = flatYaw(p.motion.yaw * 0.85 + p.gazeX * 0.03 + p.idleSway * 0.03, FLAT.bodyYaw);
    const bodyPitch = flatPitch(p.gazeY * 0.03 + p.headNod * 0.008 + p.bowed * 0.14 + p.privacyBow * 0.12);
    const lean = clamp(p.motion.lean * 0.56 + p.idleSway * 0.02 + p.gazeX * 0.003, -0.15, 0.15);
    const headTilt = clamp(p.headTilt, -0.15, 0.15);
    const bounceY = clamp(p.squashValue * 4.5 + p.breath * 1.4, -5, 6);

    // 0) Pelvis: gentle bounce with rigid uniform scale (zero aspect distortion)
    const pelvis = this.poses[0];
    pelvis.rot = 0;
    pelvis.tx = 0;
    pelvis.ty = bounceY;
    pelvis.scale = 1 + clamp(p.breath * 0.008 - p.squashValue * 0.015, -0.025, 0.025);
    pelvis.z = 0;

    // 1) Torso: upper-body dance lean & sway
    const torso = this.poses[1];
    torso.rot = lean;
    torso.tx = p.idleSway * 1.4;
    torso.ty = p.bowed * 3.0;
    torso.scale = 1;
    torso.z = 0;

    // 2) Head: smooth neck bend with volume-preserving DQ rotation
    const head = this.poses[2];
    head.rot = headTilt + clamp(p.hatTilt * 0.2, -0.05, 0.05);
    head.tx = clamp(p.gazeX * 0.65, -3.5, 3.5);
    head.ty = clamp(p.headNod * 0.5 + p.bowed * 4.5 + p.privacyBow * 3.5 - p.hatLift * 0.18, -4.5, 8);
    head.scale = 1;
    head.z = 2 * FLAT.z;

    // 3–6) Articulated 2-bone arms: upper arm absorbs 58% at shoulder, forearm smoothly flexes 42% at elbow
    const a = this.anchors;
    for (const side of ['left', 'right'] as const) {
      const left = side === 'left';
      const armIn = p.arms[side];
      const upper = this.poses[left ? 3 : 5];
      const fore = this.poses[left ? 4 : 6];
      const sh = left ? a.leftShoulder : a.rightShoulder;
      const restPaw = left ? a.leftRestPaw : a.rightRestPaw;
      const dx = armIn.tipX - sh.x;
      const dyUp = sh.y - armIn.tipY;
      const dist = Math.hypot(dx, dyUp);
      const rawDelta = dist > 4 ? sleeveRotation(sh, restPaw, dx / dist, dyUp / dist) : 0;
      const total = left ? clamp(rawDelta, -0.46, 1.52) : clamp(rawDelta, -1.52, 0.46);
      const upperShare = total * 0.58;
      const foreShare = total * 0.42;

      upper.rot = upperShare - lean * 0.45;
      upper.tx = 0;
      upper.ty = 0;
      upper.scale = 1;
      upper.z = clamp(armIn.depthZ * 0.35, -6, 10) * FLAT.z;

      fore.rot = foreShare;
      fore.tx = 0;
      fore.ty = 0;
      fore.scale = 1;
      fore.z = clamp(armIn.depthZ * 0.35, -6, 10) * FLAT.z;
    }

    // 7 & 8) Left & Right Legs: step lift, toe-tap & drag dangle fused to lower belly
    for (const side of ['left', 'right'] as const) {
      const left = side === 'left', sign = left ? -1 : 1;
      const bone = this.poses[left ? 7 : 8];
      const projFoot = project(p.motion[side]);
      const lift = clamp((680 - projFoot.y) * 0.3, -7, 20);
      const stepX = clamp((projFoot.x - (left ? 257 : 301)) * 0.28, -12, 12);
      const dragDangle = p.dragLift * Math.sin(p.now * 0.009 + (left ? 0 : 1.4)) * 0.12;
      const tapPhase = clamp((((p.now + (left ? 0 : 3200)) % 7600) - 6900) / 700, 0, 1);
      const toeTap = Math.sin(tapPhase * Math.PI) * (1 - Math.max(p.working, p.bowed)) * 4;

      bone.rot = dragDangle + sign * lift * 0.005;
      bone.tx = stepX * 0.6;
      bone.ty = -(lift * 0.5 + toeTap * 0.4);
      bone.scale = 1;
      bone.z = clamp(p.motion[side].z * 0.35, -5, 10) * FLAT.z;
    }

    // 9) Independent wagging tail (completely isolated from right arm by Alpha geodesic barrier)
    const tail = this.poses[9];
    tail.rot = clamp(p.tailAngle * 0.42, -0.26, 0.26);
    tail.tx = 0;
    tail.ty = 0;
    tail.scale = 1;
    tail.z = -4 * FLAT.z;

    this.hasForegroundArms = p.arms.left.overDesk || p.arms.right.overDesk;
    this.updateFaceTexture(p);
    this.skinned.syncBones(
      this.poses,
      ART_CENTER,
      this.stage.artMidY,
      this.stage.focalLength,
      bodyYaw,
      bodyPitch,
      p.arms.left.overDesk,
      p.arms.right.overDesk,
    );
  }

  private updateFaceTexture(p: NailongPoseInput): void {
    if (!this.liveCtx) return;
    const blush = Math.max(p.shy, p.petAmount * 0.75, p.cheering * 0.55, p.openLaugh * 0.45);
    const sig = `${qInt(p.gazeX, 25)}|${qInt(p.gazeY, 25)}|${qInt(p.eyeClosure, 40)}|${qInt(p.surprisedFace, 30)}|${qInt(p.cheering, 30)}|${qInt(p.openLaugh, 30)}|${qInt(p.huff, 30)}|${qInt(p.startled, 30)}|${qInt(p.yawn, 30)}|${qInt(blush, 25)}|${qInt(p.sparkleLagX, 20)}|${qInt(p.sparkleLagY, 20)}|${Math.floor(p.now * 0.018) % 24}`;
    if (sig === this.lastFaceSig) return;
    this.lastFaceSig = sig;
    paintNailongUnifiedFace(this.liveCtx, this.baseCanvas, p);
    this.liveTex.needsUpdate = true;
  }

  /** Renders the unified single-mesh character pass directly into the logical 2D canvas viewport. */
  public renderBody(renderer: THREE.WebGLRenderer, ctx: CanvasRenderingContext2D, w: number, h: number): boolean {
    return this.stage.renderPass(renderer, ctx, false, w, h);
  }

  /** Renders soft paw-tip overlay pass on top of the 3D keyboard/mouse deck when hands are over desk. */
  public renderForeground(renderer: THREE.WebGLRenderer, ctx: CanvasRenderingContext2D, w: number, h: number): boolean {
    return !this.hasForegroundArms || this.stage.renderPass(renderer, ctx, true, w, h);
  }

  /** Releases WebGL geometry, shaders, and offscreen texture. */
  public dispose(): void {
    this.skinned.dispose();
    this.liveTex.dispose();
    this.baseCanvas.width = 1;
    this.baseCanvas.height = 1;
    this.liveCanvas.width = 1;
    this.liveCanvas.height = 1;
  }
}

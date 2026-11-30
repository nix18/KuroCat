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
import { SkinnedArtMesh3D, type SkinBonePose, type SkinBoneRest } from './standingSkinnedMesh3d';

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
  rightShoulder: { x: number; y: number };
  leftRestPaw: { x: number; y: number };
  rightRestPaw: { x: number; y: number };
  armpitSlope: number;
  legSplitY: number;
}

const MAD_HATTER_ANCHORS: RigAnchors = {
  neckY: 224,
  leftShoulder: { x: 164, y: 268 },
  rightShoulder: { x: 336, y: 268 },
  leftRestPaw: { x: 100, y: 326 },
  rightRestPaw: { x: 400, y: 326 },
  armpitSlope: 0.2,
  legSplitY: 364,
};

const CLASSIC_ANCHORS: RigAnchors = {
  neckY: 236,
  leftShoulder: { x: 182, y: 268 },
  rightShoulder: { x: 318, y: 268 },
  leftRestPaw: { x: 108, y: 336 },
  rightRestPaw: { x: 392, y: 336 },
  armpitSlope: 0.25,
  legSplitY: 376,
};

function createBonePose(): SkinBonePose {
  return { rot: 0, tx: 0, ty: 0, scaleX: 1, scaleY: 1, z: 0 };
}

/**
 * Single-image 2.5D Linear Blend Skinning (LBS) stage for Nailong (`mad_hatter` & `classic`).
 * Renders the entire character (head, neck, torso, sleeves/arms, paws, legs, tail) on ONE continuous
 * subdivided mesh driven by a 7-bone hierarchy in flat space (`FLAT`), guaranteeing zero neck tearing,
 * zero shoulder gaps, and zero sleeve/forearm clipping across every animation.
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

    // 7-bone hierarchy: 0 pelvis -> 1 torso -> (2 head, 3 leftArm, 4 rightArm) & 0 -> (5 leftLeg, 6 rightLeg)
    this.bones = [
      { name: 'pelvis', parent: -1, pivotX: 250, pivotY: 432 },
      { name: 'torso', parent: 0, pivotX: 250, pivotY: 344 },
      { name: 'head', parent: 1, pivotX: 250, pivotY: a.neckY },
      { name: 'leftArm', parent: 1, pivotX: a.leftShoulder.x, pivotY: a.leftShoulder.y },
      { name: 'rightArm', parent: 1, pivotX: a.rightShoulder.x, pivotY: a.rightShoulder.y },
      { name: 'leftLeg', parent: 0, pivotX: 210, pivotY: a.legSplitY },
      { name: 'rightLeg', parent: 0, pivotX: 290, pivotY: a.legSplitY },
    ];
    this.poses = this.bones.map(() => createBonePose());

    const armCapsuleWeight = (
      artX: number, artY: number,
      sh: { x: number; y: number }, paw: { x: number; y: number },
    ): number => {
      const ax = paw.x - sh.x, ay = paw.y - sh.y;
      const len = Math.hypot(ax, ay) || 1;
      const ux = ax / len, uy = ay / len;
      const dx = artX - sh.x, dy = artY - sh.y;
      const along = dx * ux + dy * uy;
      const perp = Math.abs(dx * uy - dy * ux);
      const maxPerp = this.classic ? 27 : 24;
      return smoothstep(-5, 14, along)
        * smoothstep(len + 38, len + 22, along)
        * smoothstep(maxPerp + 6, maxPerp - 6, perp);
    };

    const sampleWeights = (artX: number, artY: number): readonly number[] => {
      // Smooth neck blend: 1.0 rigid head above neckY-16, fading cleanly into torso over 32px
      const headW = smoothstep(a.neckY + 14, a.neckY - 16, artY);

      // Exact arm-capsule weighting excludes belly hips and tail so raising arms never pulls flanks
      const leftArmW = armCapsuleWeight(artX, artY, a.leftShoulder, a.leftRestPaw) * (1 - headW);
      const rightArmW = armCapsuleWeight(artX, artY, a.rightShoulder, a.rightRestPaw) * (1 - headW);

      // Smooth hip-to-foot blend split cleanly across centerline x=250
      const legBand = smoothstep(a.legSplitY - 12, a.legSplitY + 20, artY);
      const leftSide = smoothstep(256, 244, artX);
      const leftLegW = legBand * leftSide;
      const rightLegW = legBand * (1 - leftSide);

      const used = Math.min(1, headW + leftArmW + rightArmW + leftLegW + rightLegW);
      const torsoW = (1 - used) * smoothstep(a.legSplitY + 18, a.legSplitY - 14, artY);
      const pelvisW = Math.max(0, 1 - used - torsoW);
      return [pelvisW, torsoW, headW, leftArmW, rightArmW, leftLegW, rightLegW];
    };

    const sampleFgMask = (artX: number, artY: number): number => {
      // Softly mask only the paw tips so they can appear over the 3D keyboard when typing
      const armBandY = smoothstep(240, 260, artY) * smoothstep(374, 350, artY);
      const dL = Math.hypot(artX - a.leftRestPaw.x, artY - a.leftRestPaw.y);
      const dR = Math.hypot(artX - a.rightRestPaw.x, artY - a.rightRestPaw.y);
      return Math.max(smoothstep(34, 18, dL), smoothstep(34, 18, dR)) * armBandY;
    };

    this.skinned = new SkinnedArtMesh3D({
      map: this.liveTex,
      artRect: NAILONG_UNIFIED_RECT,
      segX: 48,
      segY: 56,
      bones: this.bones,
      sampleWeights,
      sampleFgMask,
      reliefDepth: 22 * FLAT.relief,
      rimColor: RIM_COLOR,
      shadowTint: SHADOW_TINT,
    });
    this.stage.bodyRoot.add(this.skinned.mesh);
    this.stage.fgRoot.add(this.skinned.fgMesh);
  }

  /** Synchronizes flat-space 7-bone skeletal pose and dirty-throttled face expression overlay. */
  public syncPose(p: NailongPoseInput): void {
    this.stage.syncViewport(p.logicalW, p.logicalH, p.bodyShiftX, p.bodyShiftY);

    const bodyYaw = flatYaw(p.motion.yaw * 0.85 + p.gazeX * 0.03 + p.idleSway * 0.03, FLAT.bodyYaw);
    const bodyPitch = flatPitch(p.gazeY * 0.03 + p.headNod * 0.008 + p.bowed * 0.14 + p.privacyBow * 0.12);
    const lean = clamp(p.motion.lean * 0.58 + p.idleSway * 0.022 + p.gazeX * 0.003, -0.16, 0.16);
    const headTilt = clamp(p.headTilt, -0.16, 0.16);
    const squash = clamp(p.squashValue * 0.065, -0.08, 0.09);

    // 0) Pelvis: grounded squash & breathing bounce
    const pelvis = this.poses[0];
    pelvis.rot = 0;
    pelvis.tx = 0;
    pelvis.ty = 0;
    pelvis.scaleX = 1 + squash + p.breath * 0.012;
    pelvis.scaleY = 1 - squash * 0.85 - p.breath * 0.01;
    pelvis.z = 0;

    // 1) Torso: upper-body dance sway & lean
    const torso = this.poses[1];
    torso.rot = lean;
    torso.tx = p.idleSway * 1.6;
    torso.ty = p.bowed * 3.5;
    torso.scaleX = 1;
    torso.scaleY = 1;
    torso.z = 0;

    // 2) Head: tilt + nod smoothly blended across neck weights (zero tearing)
    const head = this.poses[2];
    head.rot = headTilt + clamp(p.hatTilt * 0.25, -0.06, 0.06);
    head.tx = clamp(p.gazeX * 0.75, -4, 4);
    head.ty = clamp(p.headNod * 0.55 + p.bowed * 5 + p.privacyBow * 4 - p.hatLift * 0.2, -5, 9);
    head.scaleX = 1;
    head.scaleY = 1;
    head.z = 2 * FLAT.z;

    // 3 & 4) Left & Right Arms: whole sleeve + forearm + paw rotates cleanly from shoulder pivot
    const a = this.anchors;
    for (const side of ['left', 'right'] as const) {
      const left = side === 'left';
      const armIn = p.arms[side];
      const bone = this.poses[left ? 3 : 4];
      const pivot = left ? a.leftShoulder : a.rightShoulder;
      const restPaw = left ? a.leftRestPaw : a.rightRestPaw;
      const restLen = Math.hypot(restPaw.x - pivot.x, restPaw.y - pivot.y) || 84;

      const dx = armIn.tipX - pivot.x;
      const dyUp = pivot.y - armIn.tipY;
      const dist = Math.hypot(dx, dyUp);
      const rawDelta = dist > 4
        ? sleeveRotation(pivot, restPaw, dx / dist, dyUp / dist)
        : 0;
      // Keep arm swings in-plane and anatomical so shoulder skinning stays silky smooth without armpit fold
      const delta = left ? clamp(rawDelta, -0.52, 1.58) : clamp(rawDelta, -1.58, 0.52);
      const lenScale = clamp(dist / restLen, 0.92, 1.08);

      bone.rot = delta - lean * 0.5;
      bone.tx = 0;
      bone.ty = 0;
      bone.scaleX = lenScale;
      bone.scaleY = lenScale;
      bone.z = clamp(armIn.depthZ * 0.6, -8, 16) * FLAT.z;
    }

    // 5 & 6) Left & Right Legs: step lift, toe-tap & drag dangle fused to lower belly
    for (const side of ['left', 'right'] as const) {
      const left = side === 'left', sign = left ? -1 : 1;
      const bone = this.poses[left ? 5 : 6];
      const projFoot = project(p.motion[side]);
      const lift = clamp((680 - projFoot.y) * 0.32, -8, 22);
      const stepX = clamp((projFoot.x - (left ? 257 : 301)) * 0.3, -14, 14);
      const dragDangle = p.dragLift * Math.sin(p.now * 0.009 + (left ? 0 : 1.4)) * 0.14;
      const tapPhase = clamp((((p.now + (left ? 0 : 3200)) % 7600) - 6900) / 700, 0, 1);
      const toeTap = Math.sin(tapPhase * Math.PI) * (1 - Math.max(p.working, p.bowed)) * 4.5;

      bone.rot = dragDangle + sign * lift * 0.006;
      bone.tx = stepX * 0.65;
      bone.ty = -(lift * 0.55 + toeTap * 0.45);
      bone.scaleX = 1;
      bone.scaleY = 1;
      bone.z = clamp(p.motion[side].z * 0.4, -6, 12) * FLAT.z;
    }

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

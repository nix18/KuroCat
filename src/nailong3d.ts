import * as THREE from 'three';
import { nailongParts } from './nailongParts';
import type { BodyMotion } from './rosewatchMotion';
import { project } from './rosewatchRig';
import { ArtSpritePart3D, createSpriteTexture, RELIEF_KIND, StandingArtMeshStage, type ReliefKind, type SculptPresetKey } from './standingArtMesh3d';
import { buildNailongUnifiedBaseCanvas, NAILONG_UNIFIED_RECT, paintNailongUnifiedFace } from './standingFaceDecal2d';
import { evalContourWarpU, FLAT, flatPitch, flatYaw, sleeveRotation, VIRTUAL_PERSP, virtualAxis } from './standingFlatSpace';
import { bakeGeodesicWeights, sampleAlphaGridFromCanvas, SkinnedArtMesh3D, type GeodesicBoneSeed, type SkinBonePose, type SkinBoneRest } from './standingSkinnedMesh3d';
import { bakeVolumeTextureFromSource, getNeutralVolumeTexture } from './standingVolumeField';

/** `mad_hatter` = tailored blue jacket + top hat; `classic` = clothes-free internet-classic Nailong. */
export type NailongVariant = 'mad_hatter' | 'classic';

const ART_CENTER = 250, ART_TOP = 8, ART_SCALE = 0.77;
const RIM_COLOR = '#ffe694', SHADOW_TINT = '#7a4e18', DESK_BOUNCE_COLOR = '#f5c542';
const FACE_EXCLUDE_RECT = [(172 - 40) / 420, 124 / 460, (328 - 40) / 420, 242 / 460] as const;

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const smoothstep = (e0: number, e1: number, x: number): number => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
const gauss2 = (dx: number, dy: number, sx: number, sy: number): number => Math.exp(-((dx * dx) / (sx * sx) + (dy * dy) / (sy * sy)));
const qInt = (v: number, s: number): number => Math.round(v * s);
const segDist = (px: number, py: number, a: Pt2, b: Pt2): number => {
  const dx = b.x - a.x, dy = b.y - a.y, t = clamp(((px - a.x) * dx + (py - a.y) * dy) / Math.max(1, dx * dx + dy * dy), 0, 1);
  return Math.hypot(px - a.x - dx * t, py - a.y - dy * t);
};

/** Per-arm 3D pose state passed from `NailongRenderer` into `NailongStage3D`. */
export interface NailongArmPoseInput {
  tipX: number; tipY: number; reach: number; overDesk: boolean;
  device: 'keys' | 'mouse' | null; pressure: number; depthZ: number; isFrontGesture: boolean;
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
  eyeClosureL?: number; eyeClosureR?: number; upperLidOffset?: number; pupilScale?: number;
  saccadeX?: number; saccadeY?: number; breathInflate?: number; breathTrail?: number;
  lightShiftX?: number; lightShiftY?: number; deskBounce?: number;
  driftYaw?: number; driftPitch?: number; driftRoll?: number;
}

type Pt2 = { x: number; y: number };
type PropKey = 'bowtie' | 'feather' | 'hat' | 'watch';
type FloatingProps = Record<PropKey, { group: THREE.Group; part: ArtSpritePart3D }>;
interface RigAnchors {
  neckY: number; legSplitY: number; tailBase: Pt2;
  leftShoulder: Pt2; leftElbow: Pt2; leftRestPaw: Pt2;
  rightShoulder: Pt2; rightElbow: Pt2; rightRestPaw: Pt2;
}

const MAD_HATTER_ANCHORS: RigAnchors = {
  neckY: 224, legSplitY: 366, tailBase: { x: 336, y: 356 },
  leftShoulder: { x: 164, y: 268 }, leftElbow: { x: 132, y: 297 }, leftRestPaw: { x: 100, y: 326 },
  rightShoulder: { x: 336, y: 268 }, rightElbow: { x: 368, y: 297 }, rightRestPaw: { x: 400, y: 326 },
};

const CLASSIC_ANCHORS: RigAnchors = {
  neckY: 236, legSplitY: 378, tailBase: { x: 336, y: 372 },
  leftShoulder: { x: 182, y: 268 }, leftElbow: { x: 145, y: 302 }, leftRestPaw: { x: 108, y: 336 },
  rightShoulder: { x: 318, y: 268 }, rightElbow: { x: 355, y: 302 }, rightRestPaw: { x: 392, y: 336 },
};

function buildSeeds(classic: boolean): GeodesicBoneSeed[] {
  if (classic) {
    return [
      { boneIdx: 0, ax: 226, ay: 374, bx: 274, by: 374, radius: 14, falloff: 24 },
      { boneIdx: 1, ax: 250, ay: 266, bx: 250, by: 350, radius: 44, falloff: 22 },
      // Wide lower/mid belly seed keeps both pear flanks 100% locked to torso during arm lifts
      { boneIdx: 1, ax: 196, ay: 326, bx: 304, by: 326, radius: 34, falloff: 20 },
      { boneIdx: 1, ax: 192, ay: 282, bx: 192, by: 350, radius: 19, falloff: 14 },
      { boneIdx: 1, ax: 308, ay: 282, bx: 308, by: 350, radius: 19, falloff: 14 },
      { boneIdx: 2, ax: 250, ay: 146, bx: 250, by: 208, radius: 40, falloff: 20 },
      { boneIdx: 3, ax: 160, ay: 282, bx: 142, by: 300, radius: 8, falloff: 14 },
      { boneIdx: 4, ax: 136, ay: 312, bx: 108, by: 336, radius: 8, falloff: 14 },
      { boneIdx: 5, ax: 340, ay: 282, bx: 358, by: 300, radius: 8, falloff: 14 },
      { boneIdx: 6, ax: 364, ay: 312, bx: 392, by: 336, radius: 8, falloff: 14 },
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
    { boneIdx: 3, ax: 150, ay: 276, bx: 130, by: 295, radius: 11, falloff: 22 },
    { boneIdx: 4, ax: 122, ay: 305, bx: 100, by: 326, radius: 12, falloff: 22 },
    { boneIdx: 5, ax: 350, ay: 276, bx: 370, by: 295, radius: 11, falloff: 22 },
    { boneIdx: 6, ax: 378, ay: 305, bx: 400, by: 326, radius: 12, falloff: 22 },
    { boneIdx: 7, ax: 210, ay: 386, bx: 210, by: 428, radius: 14, falloff: 18 },
    { boneIdx: 8, ax: 290, ay: 386, bx: 290, by: 428, radius: 14, falloff: 18 },
    { boneIdx: 9, ax: 334, ay: 368, bx: 358, by: 354, radius: 8, falloff: 14 },
  ];
}

function sampleAnatomicBoost(nx: number, ny: number, classic: boolean): number {
  const [rx, ry, rw, rh] = NAILONG_UNIFIED_RECT;
  const x = rx + nx * rw, y = ry + ny * rh;
  const head = 0.18 * gauss2(x - 250, y - 176, 56, 52);
  const cheeks = 0.14 * (gauss2(x - 206, y - 196, 28, 22) + gauss2(x - 294, y - 196, 28, 22));
  const snout = 0.12 * gauss2(x - 250, y - 195, 22, 16);
  const belly = (classic ? 0.28 : 0.20) * gauss2(x - 250, y - 326, 72, 60);
  return 0.94 + head + cheeks + snout + belly;
}

function sampleReliefProfile(artX: number, artY: number, classic: boolean): readonly [number, number, number, number] {
  const headBand = smoothstep(244, 212, artY);
  const headW = headBand * gauss2(artX - 250, artY - 178, 86, 82);
  const snoutW = headBand * gauss2(artX - 250, artY - 195, 34, 24);
  const bellyW = gauss2(artX - 250, artY - 326, 78, 66) * smoothstep(236, 266, artY) * smoothstep(404, 366, artY);
  const rearMask = Math.max(smoothstep(362, 400, artY), smoothstep(314, 342, artX) * smoothstep(322, 354, artY));
  const scale = clamp(0.78 - rearMask * 0.26 + headW * 0.34 + snoutW * 0.42 + bellyW * (classic ? 0.46 : 0.38), 0.45, 1.65);
  return [scale, headW, snoutW, bellyW];
}

const propAtlasRect = (key: PropKey): readonly [number, number, number, number] => {
  const [sx, sy, sw, sh] = nailongParts[key];
  return [sx, sy, sw, sh];
};

/**
 * Single-image 10-bone 2D Dual-Quaternion (DQ) volume-preserving skeletal stage for Nailong
 * (`mad_hatter` & `classic`) with baked Alpha-EDT contour cushion relief, analytic inter-layer
 * soft shadows, and 4 floating 3D spring props (`bowtie/feather/hat/watch`) on `mad_hatter`.
 */
export class NailongStage3D {
  private readonly stage = new StandingArtMeshStage(ART_CENTER, ART_TOP, ART_SCALE);
  private readonly classic: boolean;
  private readonly anchors: RigAnchors;
  private readonly baseCanvas: HTMLCanvasElement;
  private readonly liveCanvas: HTMLCanvasElement;
  private readonly liveCtx: CanvasRenderingContext2D | null;
  private readonly liveTex: THREE.CanvasTexture;
  private readonly baseVolumeTex: THREE.DataTexture;
  private readonly atlasTex: THREE.Texture | null = null;
  private readonly props: FloatingProps | null = null;
  private readonly skinned: SkinnedArtMesh3D;
  private readonly bones: readonly SkinBoneRest[];
  private readonly poses: SkinBonePose[];
  private lastFocal = 0;
  private lastFaceSig = '';
  private hasForegroundArms = false;
  private footAnchors = { leftX: 0, leftY: 0, rightX: 0, rightY: 0, groundY: 0, leftLift: 0, rightLift: 0 };

  constructor(atlas: HTMLImageElement, variant: NailongVariant = 'mad_hatter', classicFull: HTMLImageElement | null = null) {
    this.classic = variant === 'classic' && classicFull !== null;
    this.anchors = this.classic ? CLASSIC_ANCHORS : MAD_HATTER_ANCHORS;
    const a = this.anchors;

    this.baseCanvas = buildNailongUnifiedBaseCanvas(atlas, this.classic ? classicFull : null, !this.classic);
    this.liveCanvas = document.createElement('canvas');
    this.liveCanvas.width = this.baseCanvas.width;
    this.liveCanvas.height = this.baseCanvas.height;
    this.liveCtx = this.liveCanvas.getContext('2d');
    this.liveCtx?.drawImage(this.baseCanvas, 0, 0);

    this.liveTex = new THREE.CanvasTexture(this.liveCanvas);
    this.liveTex.colorSpace = THREE.SRGBColorSpace;
    this.liveTex.minFilter = this.liveTex.magFilter = THREE.LinearFilter;
    this.liveTex.generateMipmaps = false;

    this.baseVolumeTex = bakeVolumeTextureFromSource(this.baseCanvas, {
      maxDim: 280, cacheKey: this.classic ? 'nailong_classic_base' : 'nailong_hatter_base',
      cushionPower: this.classic ? 2.25 : 2.0, normalStrength: this.classic ? 2.5 : 2.25,
      detailStrength: 0.14, aoStrength: 0.42, excludeRects: [FACE_EXCLUDE_RECT],
      anatomicBoost: (nx, ny) => sampleAnatomicBoost(nx, ny, this.classic),
    });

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
    this.poses = this.bones.map(() => ({ rot: 0, tx: 0, ty: 0, scale: 1, z: 0 }));

    // Bake geodesic weights strictly through opaque pixels (zero armpit, hip, or tail leakage)
    const alphaGrid = sampleAlphaGridFromCanvas(this.baseCanvas, 140, 154);
    const sampleWeights = bakeGeodesicWeights(
      alphaGrid, 140, 154, NAILONG_UNIFIED_RECT, this.bones.length, buildSeeds(this.classic), 20,
    );
    const sampleFgMask = (artX: number, artY: number): number => {
      const armBandY = smoothstep(236, 256, artY) * smoothstep(388, 360, artY);
      const outOfTorso = smoothstep(52, 70, Math.abs(artX - 250));
      const dL = segDist(artX, artY, a.leftElbow, a.leftRestPaw);
      const dR = segDist(artX, artY, a.rightElbow, a.rightRestPaw);
      return Math.max(smoothstep(38, 18, dL), smoothstep(38, 18, dR)) * armBandY * outOfTorso;
    };

    this.skinned = new SkinnedArtMesh3D({
      map: this.liveTex, artRect: NAILONG_UNIFIED_RECT, segX: 64, segY: 72,
      bones: this.bones, sampleWeights, sampleFgMask,
      alphaMask: { data: alphaGrid, width: 140, height: 154 },
      reliefDepth: 20 * FLAT.relief, rimColor: RIM_COLOR, shadowTint: SHADOW_TINT,
      volumeMap: this.baseVolumeTex, sculptPreset: this.classic ? 'nailong_classic' : 'nailong_hatter',
      deskBounceColor: DESK_BOUNCE_COLOR, sampleReliefProfile: (x, y) => sampleReliefProfile(x, y, this.classic),
    });
    this.stage.bodyRoot.add(this.skinned.mesh);
    this.stage.fgRoot.add(this.skinned.fgMesh);

    if (!this.classic) {
      this.atlasTex = createSpriteTexture(atlas);
      const propVolTex = bakeVolumeTextureFromSource(atlas, {
        maxDim: 512, cacheKey: 'nailong_hatter_props',
        atlasRegions: [propAtlasRect('bowtie'), propAtlasRect('feather'), propAtlasRect('hat'), propAtlasRect('watch')],
        cushionPower: 1.9, normalStrength: 2.15, detailStrength: 0.14, aoStrength: 0.4,
      });
      const tw = atlas.naturalWidth || atlas.width, th = atlas.naturalHeight || atlas.height;
      this.props = {
        bowtie: this.makeProp('bowtie', RELIEF_KIND.ELLIPSOID, 12, 'rosewatch_silk', 250, 263, 14, 10, propVolTex, tw, th),
        feather: this.makeProp('feather', RELIEF_KIND.RIBBON_LIMB, 8, 'rosewatch_hair', 294, 68, 12, 16, propVolTex, tw, th),
        hat: this.makeProp('hat', RELIEF_KIND.CYLINDER_HAT, 24, 'nailong_hatter', 250, 128, 18, 16, propVolTex, tw, th),
        watch: this.makeProp('watch', RELIEF_KIND.ELLIPSOID, 10, 'rosewatch_brass', 297, 94, 12, 14, propVolTex, tw, th),
      };
    }
  }

  private makeProp(
    key: PropKey, reliefKind: ReliefKind, depth: number, sculptPreset: SculptPresetKey,
    pivotX: number, pivotY: number, segX: number, segY: number,
    volumeMap: THREE.DataTexture, texW: number, texH: number,
  ) {
    const [sx, sy, sw, sh, ax, ay] = nailongParts[key];
    const part = new ArtSpritePart3D({
      map: this.atlasTex!, segX, segY, reliefKind, reliefDepth: depth * FLAT.relief,
      halfSize: [sw * 0.25, sh * 0.25], focalLength: this.stage.focalLength,
      rimColor: RIM_COLOR, shadowTint: SHADOW_TINT, volumeMap, sculptPreset, deskBounceColor: DESK_BOUNCE_COLOR,
    });
    part.ctrl.setAtlasRegion(sx, sy, sw, sh, texW, texH);
    part.setArtRect(ax, ay, sw * 0.5, sh * 0.5, pivotX, pivotY, 0);
    const group = new THREE.Group();
    group.rotation.order = 'YXZ';
    group.add(part.mesh);
    this.stage.bodyRoot.add(group);
    return { group, part };
  }

  /** Synchronizes flat-space 10-bone DQ pose, sculpted lighting, floating 3D props, and face decal. */
  public syncPose(p: NailongPoseInput): void {
    this.stage.syncViewport(p.logicalW, p.logicalH, p.bodyShiftX, p.bodyShiftY);
    if (this.props && this.lastFocal !== this.stage.focalLength) {
      this.lastFocal = this.stage.focalLength;
      for (const slot of Object.values(this.props)) slot.part.ctrl.material.uniforms.uFocal.value = this.stage.focalLength;
    }

    const gazeX = p.saccadeX ?? p.gazeX, gazeY = p.saccadeY ?? p.gazeY;
    const driftYaw = p.driftYaw ?? 0, driftPitch = p.driftPitch ?? 0, driftRoll = p.driftRoll ?? 0;
    const breathInflate = p.breathInflate ?? clamp((p.breath + 1) * 0.5, 0, 1);
    const breathTrail = p.breathTrail ?? p.breath;
    const lightShiftX = p.lightShiftX ?? 0, lightShiftY = p.lightShiftY ?? 0;
    const deskBounce = clamp(p.deskBounce ?? 0, 0, 1);

    const rawBodyYaw = p.motion.yaw * 0.85 + gazeX * 0.03 + p.idleSway * 0.03 + driftYaw;
    const rawBodyPitch = gazeY * 0.03 + p.headNod * 0.008 + p.bowed * 0.14 + p.privacyBow * 0.12 + p.working * 0.09 + driftPitch;
    const bodyYaw = flatYaw(rawBodyYaw, FLAT.bodyYaw);
    const bodyPitch = flatPitch(rawBodyPitch);
    const vxBody = virtualAxis(rawBodyYaw, VIRTUAL_PERSP.bodyYaw);
    const vxHead = virtualAxis(p.motion.yaw * 0.9 + gazeX * 0.075 + p.idleSway * 0.03 + driftYaw * 1.4, VIRTUAL_PERSP.headYaw);
    const vyHead = virtualAxis(gazeY * 0.065 + p.headNod * 0.012 + p.bowed * 0.16 + p.privacyBow * 0.14 + p.working * 0.13 + driftPitch * 1.4, VIRTUAL_PERSP.headPitch);

    const lean = clamp(p.motion.lean * 0.56 + p.idleSway * 0.02 + gazeX * 0.003 + driftRoll * 0.3, -0.15, 0.15);
    const headTilt = clamp(p.headTilt + driftRoll * 0.7, -0.16, 0.16);
    const bounceY = clamp(p.squashValue * 5.2 - p.breath * 3.2, -7, 8);

    // 0–2) Pelvis, Torso, Head
    Object.assign(this.poses[0], {
      rot: 0, tx: 0, ty: bounceY, scale: 1 + clamp(p.breath * 0.024 - p.squashValue * 0.018, -0.04, 0.04), z: 0,
    });
    Object.assign(this.poses[1], { rot: lean, tx: p.idleSway * 1.4, ty: p.bowed * 3.0, scale: 1 + clamp(p.breath * 0.018, -0.028, 0.028), z: 0 });
    Object.assign(this.poses[2], {
      rot: headTilt,
      tx: clamp(gazeX * 0.65, -3.5, 3.5),
      ty: clamp(p.headNod * 0.5 + p.bowed * 4.5 + p.privacyBow * 3.5 + p.working * 2.5, -4.5, 8.5),
      scale: 1, z: 2 * FLAT.z,
    });

    // 3–6) Articulated 2-bone arms (smooth balanced arc, scale===1 zero kink, clean keycap lift when typing)
    const a = this.anchors;
    const maxUp = this.classic ? 1.18 : 1.24;
    for (const side of ['left', 'right'] as const) {
      const left = side === 'left', armIn = p.arms[side];
      const sh = left ? a.leftShoulder : a.rightShoulder, restPaw = left ? a.leftRestPaw : a.rightRestPaw;
      const typeAmt = armIn.device === 'keys' ? armIn.reach : 0;
      const frontGest = !armIn.overDesk && armIn.isFrontGesture;
      const maxIn = 1.28 + typeAmt * 0.22 + (frontGest ? 0.32 : 0);
      const dx = armIn.tipX - sh.x, dyUp = sh.y - armIn.tipY, dist = Math.hypot(dx, dyUp);
      const rawDelta = dist > 4 ? sleeveRotation(sh, restPaw, dx / dist, dyUp / dist) : 0;
      const total = left ? clamp(rawDelta, -maxIn, maxUp) : clamp(rawDelta, -maxUp, maxIn);
      const inward = clamp((left ? -total : total) / 1.05, 0, 1);
      const frontAmt = clamp(Math.max(armIn.reach, armIn.isFrontGesture ? 0.85 : 0, inward), 0, 1);
      const armZ = clamp(armIn.depthZ * 0.35, -6, 10) * FLAT.z;
      const shFrac = typeAmt > 0.1 || (frontGest && inward > 0.3) ? 0.54 : (left ? total > 0 : total < 0) ? 0.62 : 0.66;
      const shTx = (left ? 1 : -1) * (typeAmt * 8 + (frontGest ? inward * 9 : 0)), shTy = -typeAmt * 18;
      Object.assign(this.poses[left ? 3 : 5], { rot: total * shFrac - lean * 0.45, tx: shTx, ty: shTy, scale: 1, z: armZ + frontAmt * 12 });
      Object.assign(this.poses[left ? 4 : 6], { rot: total * (1 - shFrac), tx: 0, ty: 0, scale: 1, z: armZ + frontAmt * 22 });
    }

    // 7–8) Left & Right Legs + 9) Independent wagging tail
    for (const side of ['left', 'right'] as const) {
      const left = side === 'left', sign = left ? -1 : 1;
      const projFoot = project(p.motion[side]);
      const lift = clamp((680 - projFoot.y) * 0.52, -7, 34);
      const stepX = clamp((projFoot.x - (left ? 257 : 301)) * 0.38, -16, 16);
      const dragDangle = p.dragLift * Math.sin(p.now * 0.009 + (left ? 0 : 1.4)) * 0.12;
      const tapPhase = clamp((((p.now + (left ? 0 : 3200)) % 7600) - 6900) / 700, 0, 1);
      const toeTap = Math.sin(tapPhase * Math.PI) * (1 - Math.max(p.working, p.bowed)) * 4;
      Object.assign(this.poses[left ? 7 : 8], {
        rot: dragDangle + sign * lift * 0.013, tx: stepX * 0.78, ty: -(lift * 0.85 + toeTap * 0.45),
        scale: 1, z: clamp(p.motion[side].z * 0.35, -5, 10) * FLAT.z,
      });
    }
    Object.assign(this.poses[9], { rot: clamp(p.tailAngle * 0.42 + breathTrail * 0.03, -0.28, 0.28), tx: 0, ty: 0, scale: 1, z: -4 * FLAT.z });

    const dynLightX = lightShiftX + vxHead * 0.28, dynLightY = lightShiftY + vyHead * 0.12;
    const leftFront = p.arms.left.overDesk || p.arms.left.isFrontGesture;
    const rightFront = p.arms.right.overDesk || p.arms.right.isFrontGesture;
    this.hasForegroundArms = leftFront || rightFront;
    this.updateFaceTexture(p, gazeX, gazeY, vxHead, vyHead, dynLightX);
    this.skinned.syncBones(
      this.poses, ART_CENTER, this.stage.artMidY, this.stage.focalLength,
      bodyYaw, bodyPitch, leftFront, rightFront,
    );
    this.syncFootAnchors(p, bodyYaw, bodyPitch);
    this.skinned.setLightingFX(breathInflate, dynLightX, dynLightY, deskBounce, vxHead * 0.45, vyHead * 0.40);
    this.syncOccluders(p);
    if (this.props) {
      this.syncFloatingProps(
        p, bodyYaw, bodyPitch, vxBody, vxHead, vyHead,
        lean, this.poses[2].rot, this.poses[0].scale, breathInflate, breathTrail, dynLightX, dynLightY, deskBounce,
      );
    }
  }

  private syncFloatingProps(
    p: NailongPoseInput, bodyYaw: number, bodyPitch: number, vxBody: number, vxHead: number, vyHead: number,
    torsoRot: number, headLocalRot: number, bodyScale: number,
    breathInflate: number, breathTrail: number, lightShiftX: number, lightShiftY: number, deskBounce: number,
  ): void {
    const props = this.props!;
    const cosY = Math.cos(bodyYaw), sinY = Math.sin(bodyYaw);
    const cosP = Math.cos(bodyPitch), sinP = Math.sin(bodyPitch);
    const projectAnchor = (artX: number, artY: number, z: number): [number, number] => {
      const cx = artX - ART_CENTER, cy = this.stage.artMidY - artY;
      const rz = -cx * sinY + z * cosY;
      return [cx * cosY + z * sinY, cy * cosP - rz * sinP];
    };

    const btArt = this.skinned.transformPointByBone(1, 250, 263), [btX, btY] = projectAnchor(btArt.x, btArt.y, 18);
    const btWave = p.bowtieWave + breathTrail * 0.07;
    props.bowtie.group.position.set(btX + vxBody * 16.5, btY, 0);
    props.bowtie.group.rotation.set(bodyPitch * 0.65, bodyYaw * 0.92, -(torsoRot + btWave * 0.52));
    props.bowtie.group.scale.set(bodyScale * (1 + clamp(btWave * 0.11, -0.12, 0.12)), bodyScale * (1 - clamp(btWave * 0.08, -0.1, 0.1)), 1);
    props.bowtie.part.setPose(0, 0, 0, 44); props.bowtie.part.ctrl.setPoseHint(bodyYaw * 0.92, bodyPitch * 0.65);
    props.bowtie.part.ctrl.setLightingFX(breathInflate * 0.6, lightShiftX, lightShiftY, deskBounce * 0.72);

    const headWorldRot = torsoRot + headLocalRot, hatLift = clamp(p.hatLift, -18, 7), hatTilt = clamp(p.hatTilt, -0.34, 0.34);
    const hatBase = this.skinned.transformPointByBone(2, 250, 128);
    const liftDx = -Math.sin(headWorldRot) * (hatLift + 3.5), liftDy = Math.cos(headWorldRot) * (hatLift + 3.5);
    const ct = Math.cos(hatTilt), st = Math.sin(hatTilt);
    const attachHat = (pt: Pt2): Pt2 => ({ x: hatBase.x + (pt.x - hatBase.x) * ct - (pt.y - hatBase.y) * st + liftDx, y: hatBase.y + (pt.x - hatBase.x) * st + (pt.y - hatBase.y) * ct + liftDy });

    const fArt = attachHat(this.skinned.transformPointByBone(2, 294, 68)), [fX, fY] = projectAnchor(fArt.x, fArt.y, 8);
    const featherVal = clamp(p.featherTarget + breathTrail * 1.9, -22, 22);
    props.feather.group.position.set(fX - vxHead * 6.5, fY, 0);
    props.feather.group.rotation.set(bodyPitch * 0.85, bodyYaw * 0.95, -(headWorldRot + hatTilt + featherVal * 0.015));
    props.feather.group.scale.set(bodyScale, bodyScale, 1);
    props.feather.part.setPose(0, 0, 0, 45, { midShift: featherVal * 0.62, tipShift: featherVal * 0.95, waveAmp: 2.2 + Math.abs(featherVal) * 0.12, wavePhase: p.now * 0.0048, pinBottom: true });
    props.feather.part.ctrl.setPoseHint(bodyYaw * 0.95, bodyPitch * 0.85); props.feather.part.ctrl.setLightingFX(0, lightShiftX, lightShiftY, deskBounce * 0.35);

    const [hX, hY] = projectAnchor(hatBase.x + liftDx, hatBase.y + liftDy, 17);
    props.hat.group.position.set(hX + vxHead * 7.5, hY, 0);
    props.hat.group.rotation.set(bodyPitch * 0.9, bodyYaw, -(headWorldRot + hatTilt)); props.hat.group.scale.set(bodyScale, bodyScale, 1);
    props.hat.part.setPose(0, 0, 0, 48); props.hat.part.ctrl.setPoseHint(bodyYaw, bodyPitch * 0.9);
    props.hat.part.ctrl.setPerspWarp(vxHead, vyHead, 0.18); props.hat.part.ctrl.setLightingFX(0, lightShiftX, lightShiftY, deskBounce * 0.40);

    const wArt = attachHat(this.skinned.transformPointByBone(2, 297, 94)), [wX, wY] = projectAnchor(wArt.x, wArt.y, 21);
    const watchWarpDx = (evalContourWarpU(0.558, vxHead, 0.18) - 0.558) * 77;
    props.watch.group.position.set(wX + vxHead * 14.0 + watchWarpDx, wY, 0);
    props.watch.group.rotation.set(bodyPitch * 0.9, bodyYaw, -(headWorldRot + hatTilt + clamp(p.watchAngle * 1.25, -0.68, 0.68)));
    props.watch.group.scale.set(bodyScale, bodyScale, 1);
    props.watch.part.setPose(0, 0, 0, 50); props.watch.part.ctrl.setPoseHint(bodyYaw, bodyPitch * 0.9);
    props.watch.part.ctrl.setLightingFX(0, lightShiftX, lightShiftY, deskBounce * 0.48);
  }

  private syncOccluders(p: NailongPoseInput): void {
    const a = this.anchors;
    const chin = this.skinned.transformPointByBone(2, 250, a.neckY + 12);
    const belly = this.skinned.transformPointByBone(1, 250, 326);
    const hip = this.skinned.transformPointByBone(0, 250, a.legSplitY + 8);
    const pawL = this.skinned.transformPointByBone(4, a.leftRestPaw.x, a.leftRestPaw.y);
    const pawR = this.skinned.transformPointByBone(6, a.rightRestPaw.x, a.rightRestPaw.y);

    const distL = Math.min(Math.hypot(pawL.x - belly.x, pawL.y - belly.y), Math.hypot(p.arms.left.tipX - 250, p.arms.left.tipY - 326));
    const distR = Math.min(Math.hypot(pawR.x - belly.x, pawR.y - belly.y), Math.hypot(p.arms.right.tipX - 250, p.arms.right.tipY - 326));
    this.skinned.setOccluders(
      [
        [chin.x, chin.y, 48, 19],
        [pawL.x + (belly.x - pawL.x) * 0.32, pawL.y + 8, 32, 24],
        [pawR.x + (belly.x - pawR.x) * 0.32, pawR.y + 8, 32, 24],
        [hip.x, hip.y, 56, 16],
      ],
      [0.56, smoothstep(144, 58, distL) * 0.62, smoothstep(144, 58, distR) * 0.62, 0.48],
    );
  }

  private updateFaceTexture(
    p: NailongPoseInput, gazeX: number, gazeY: number, virtualYaw: number, virtualPitch: number, lightShiftX: number,
  ): void {
    if (!this.liveCtx) return;
    const eyeClosureL = p.eyeClosureL ?? p.eyeClosure, eyeClosureR = p.eyeClosureR ?? p.eyeClosure;
    const upperLidOffset = p.upperLidOffset ?? 0, pupilScale = p.pupilScale ?? 1, showHatShadow = !this.classic;
    const blush = Math.max(p.shy, p.petAmount * 0.75, p.cheering * 0.55, p.openLaugh * 0.45);
    const sig = [
      qInt(gazeX, 25), qInt(gazeY, 25), qInt(virtualYaw, 32), qInt(virtualPitch, 32),
      qInt(eyeClosureL, 45), qInt(eyeClosureR, 45), qInt(upperLidOffset, 35), qInt(pupilScale, 40),
      qInt(p.surprisedFace, 30), qInt(p.cheering, 30), qInt(p.openLaugh, 30), qInt(p.huff, 30),
      qInt(p.startled, 30), qInt(p.yawn, 30), qInt(blush, 25), qInt(p.sparkleLagX, 20), qInt(p.sparkleLagY, 20),
      showHatShadow ? qInt(p.hatLift, 8) : 0, showHatShadow ? qInt(p.hatTilt, 25) : 0,
      qInt(lightShiftX, 25), Math.floor(p.now * 0.018) % 24,
    ].join('|');
    if (sig === this.lastFaceSig) return;
    this.lastFaceSig = sig;
    paintNailongUnifiedFace(this.liveCtx, this.baseCanvas, {
      ...p, gazeX, gazeY, eyeClosureL, eyeClosureR, virtualYaw, virtualPitch,
      upperLidOffset, pupilScale, showHatShadow, lightShiftX,
    });
    this.liveTex.needsUpdate = true;
  }

  private syncFootAnchors(p: NailongPoseInput, bodyYaw: number, bodyPitch: number): void {
    const soleY = this.classic ? 440 : 426, focal = this.stage.focalLength, midY = this.stage.artMidY;
    const cy = Math.cos(bodyYaw), sy = Math.sin(bodyYaw), cp = Math.cos(bodyPitch), sp = Math.sin(bodyPitch);
    const toScr = (boneIdx: number, ax: number, z: number): Pt2 => {
      const pt = this.skinned.transformPointByBone(boneIdx, ax, soleY);
      const cx = pt.x - ART_CENTER, y0 = midY - pt.y, rz1 = -cx * sy + z * cy;
      const rx = cx * cy + z * sy, ry = y0 * cp - rz1 * sp, rz = y0 * sp + rz1 * cp;
      const ps = focal / Math.max(100, focal - rz);
      return { x: p.logicalW * 0.5 + (rx + p.bodyShiftX) * ps * ART_SCALE, y: ART_TOP + (midY - (ry - p.bodyShiftY) * ps) * ART_SCALE };
    };
    const lf = toScr(7, 209, this.poses[7].z), rf = toScr(8, 291, this.poses[8].z);
    const groundY = Math.max(lf.y, rf.y);
    this.footAnchors = {
      leftX: lf.x, leftY: lf.y, rightX: rf.x, rightY: rf.y, groundY,
      leftLift: clamp((groundY - lf.y) / 14, 0, 1), rightLift: clamp((groundY - rf.y) / 14, 0, 1),
    };
  }

  /** Returns exact live screen-space sole coordinates & ground line synced with 3D projection. */
  public getFootAnchors() { return this.footAnchors; }

  /** Renders the unified single-mesh character pass directly into the logical 2D canvas viewport. */
  public renderBody(renderer: THREE.WebGLRenderer, ctx: CanvasRenderingContext2D, w: number, h: number): boolean {
    return this.stage.renderPass(renderer, ctx, false, w, h);
  }

  /** Renders soft paw-tip overlay pass on top of the 3D keyboard/mouse deck when hands are over desk. */
  public renderForeground(renderer: THREE.WebGLRenderer, ctx: CanvasRenderingContext2D, w: number, h: number): boolean {
    return !this.hasForegroundArms || this.stage.renderPass(renderer, ctx, true, w, h);
  }

  /** Releases WebGL geometry, shaders, props, and owned textures (preserving shared volume caches). */
  public dispose(): void {
    if (this.props) for (const slot of Object.values(this.props)) slot.part.dispose();
    this.atlasTex?.dispose();
    if (this.baseVolumeTex !== getNeutralVolumeTexture()) this.baseVolumeTex.dispose();
    this.skinned.dispose();
    this.liveTex.dispose();
    this.baseCanvas.width = this.baseCanvas.height = 1;
    this.liveCanvas.width = this.liveCanvas.height = 1;
  }
}

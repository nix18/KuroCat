import * as THREE from 'three';
import type { DaFeiYuLayout } from './dafeiyuRenderer';
import { rosewatchParts } from './rosewatchParts';
import {
  armRest, legRest, perspectiveScale, project,
  type JointChain, type Palm, type Point3, type Side,
} from './rosewatchRig';
import {
  ArtSpritePart3D, createSpriteTexture, FaceCanvasDecal, RELIEF_KIND, StandingArtMeshStage,
  type ReliefKind, type StandingReliefDeformParams,
} from './standingArtMesh3d';
import { paintRosewatchFaceDecal } from './standingFaceDecal2d';
import { FLAT, flatPitch, flatYaw } from './standingFlatSpace';
import { buildRosewatchSleeveCanvas, ROSEWATCH_ARM_REST, ROSEWATCH_SLEEVE_RECT, solveRigidArm2D } from './standingGeodesicWeights';
import { SkinnedArtMesh3D, type SkinBonePose } from './standingSkinnedMesh3d';

type PartName = keyof typeof rosewatchParts;
type Point2 = { x: number; y: number };

const ART_CENTER = 278, ART_TOP = 5, ART_SCALE = 0.575;
const NECK: Point2 = { x: 278, y: 172 }, WAIST: Point2 = { x: 278, y: 307 }, WATCH_PIN: Point2 = { x: 309, y: 328 };
const RIM_COLOR = '#a8ceff', SHADOW_TINT = '#3f4d7a';
const SIDES = ['left', 'right'] as const;
const PALM_PARTS = { keys: 'palmDown', wave: 'palmForward', chin: 'palmCurl', up: 'palmUp', cover: 'palmDown' } as const;
const PALM_SCALE: Record<Palm, number> = { rest: 1.08, keys: 1.15, wave: 1.28, chin: 1.22, up: 1.25, cover: 1.24 };
const HAIR_SPECS = {
  left: { x: 163, y: 142, width: 87, height: 157, fallback: 'hairLeft' as const },
  right: { x: 312, y: 139, width: 80, height: 164, fallback: 'hairRight' as const },
};
const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const smoothstep = (e0: number, e1: number, x: number): number => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
const angle2d = (a: Point2, b: Point2): number => Math.atan2(b.y - a.y, b.x - a.x);
const wrapAngle = (a: number): number => { let d = a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; };

/** Per-frame articulated 3D pose & facial expression state passed from `RosewatchRenderer`. */
export interface RosewatchPoseSnapshot {
  now: number; bodyShiftX: number; bodyShiftY: number; bodyYaw: number; torsoLean: number;
  motionDown: number; motionPhase: number; motionFingers: number;
  breathScaleX: number; breathScaleY: number; skirtDrift: number; skirtBounce: number; watchSwing: number;
  headYaw: number; headPitch: number; headRoll: number;
  headOffsetX: number; headOffsetY: number; headScaleX: number; headScaleY: number;
  hairMid: Record<Side, number>; hairTip: Record<Side, number>; hairFloat: number;
  face: {
    gazeX: number; gazeY: number; liveYaw: number; eyeClosure: number; surprisedFace: number;
    cheering: number; bowed: number; puzzled: number; huff: number; shy: number;
    petAmount: number; hoverWarmth: number; yawn: number; sparkleX: number; sparkleY: number;
  };
  legs: Record<Side, { chain: JointChain; toeTap: number; footZ: number }>;
  hands: Record<Side, {
    arm: JointChain & { fingers: Point3 };
    palm: Palm; previousPalm: Palm; palmBlend: number; palmRoll: number;
    heading: number; reach: number; overDesk: boolean; fold: number;
  }>;
}

interface LimbRig3D { name: PartName; boneGroup: THREE.Group; alignGroup: THREE.Group; part: ArtSpritePart3D; }
interface PalmSlot3D { holder: THREE.Group; part: ArtSpritePart3D; }
interface SeamlessSleeveRig {
  tex: THREE.CanvasTexture;
  skinned: SkinnedArtMesh3D;
  poses: [SkinBonePose, SkinBonePose];
}

/** Flat-space bisque figurine 2.5D stage for Rosewatch (`铃兰·时光花园`) with seamless 2-bone DQ chiffon sleeves. */
export class RosewatchStage3D {
  public readonly stage = new StandingArtMeshStage(ART_CENTER, ART_TOP, ART_SCALE);

  private readonly placeholderTex = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
  private readonly faceDecal = new FaceCanvasDecal(288, 296);
  private readonly allParts: ArtSpritePart3D[] = [];
  private atlasImg: HTMLImageElement | null = null;
  private atlasTex: THREE.Texture | null = null;
  private hairImgs: Record<Side, HTMLImageElement | null> = { left: null, right: null };
  private hairTex: Record<Side, THREE.Texture | null> = { left: null, right: null };
  private sleeves: Record<Side, SeamlessSleeveRig | null> = { left: null, right: null };
  private lastFocal = 0;
  private syncedFrame = false;

  private readonly legs: Record<Side, LimbRig3D>;
  private readonly shoes: Record<Side, { group: THREE.Group; part: ArtSpritePart3D }>;
  private readonly skirtGroup = new THREE.Group(); private readonly spineGroup = new THREE.Group();
  private readonly bodiceScaleGroup = new THREE.Group(); private readonly watchGroup = new THREE.Group();
  private readonly headGroup = new THREE.Group();
  private readonly skirtPart: ArtSpritePart3D; private readonly bodicePart: ArtSpritePart3D;
  private readonly watchPart: ArtSpritePart3D; private readonly headPart: ArtSpritePart3D;
  private readonly outerHair: Record<Side, ArtSpritePart3D>; private readonly innerHair: Record<Side, ArtSpritePart3D>;
  private readonly palms: Record<Side, PalmSlot3D>;

  constructor() {
    this.placeholderTex.needsUpdate = true;
    for (const g of [this.skirtGroup, this.spineGroup, this.watchGroup, this.headGroup]) g.rotation.order = 'YXZ';

    this.legs = { left: this.makeLimb('legLeft', 10, 16, 10), right: this.makeLimb('legRight', 10, 16, 10) };
    this.shoes = {
      left: this.makeAnchoredPart('shoeLeft', 12, 12, RELIEF_KIND.ELLIPSOID, 12, project(legRest.left.ankle)),
      right: this.makeAnchoredPart('shoeRight', 12, 12, RELIEF_KIND.ELLIPSOID, 12, project(legRest.right.ankle)),
    };
    for (const side of SIDES) this.stage.bodyRoot.add(this.legs[side].boneGroup, this.shoes[side].group);

    this.skirtPart = this.makePart('skirt', 20, 24, RELIEF_KIND.BELL_SKIRT, 34);
    this.skirtGroup.add(this.skirtPart.mesh);
    this.stage.bodyRoot.add(this.skirtGroup);

    this.bodicePart = this.makePart('bodice', 18, 18, RELIEF_KIND.ELLIPSOID, 26);
    this.placePartFromAtlas(this.bodicePart, 'bodice', WAIST.x, WAIST.y, 0);
    this.bodiceScaleGroup.add(this.bodicePart.mesh);
    this.spineGroup.add(this.bodiceScaleGroup);

    this.watchPart = this.makePart('watch', 10, 12, RELIEF_KIND.ELLIPSOID, 8);
    this.placePartFromAtlas(this.watchPart, 'watch', WATCH_PIN.x, WATCH_PIN.y, 0);
    this.watchGroup.position.set(WATCH_PIN.x - WAIST.x, WAIST.y - WATCH_PIN.y, 8);
    this.watchGroup.add(this.watchPart.mesh);
    this.spineGroup.add(this.watchGroup);
    this.stage.bodyRoot.add(this.spineGroup);

    this.outerHair = {
      left: this.makePart('hairLeft', 12, 18, RELIEF_KIND.RIBBON_LIMB, 11),
      right: this.makePart('hairRight', 12, 18, RELIEF_KIND.RIBBON_LIMB, 11),
    };
    this.innerHair = {
      left: this.makePart('innerHairLeft', 8, 12, RELIEF_KIND.RIBBON_LIMB, 7),
      right: this.makePart('innerHairRight', 8, 12, RELIEF_KIND.RIBBON_LIMB, 7),
    };
    for (const side of SIDES) {
      this.placePartFromAtlas(this.outerHair[side], HAIR_SPECS[side].fallback, NECK.x, NECK.y, -10);
      this.placePartFromAtlas(this.innerHair[side], side === 'left' ? 'innerHairLeft' : 'innerHairRight', NECK.x, NECK.y, -5);
      this.headGroup.add(this.outerHair[side].mesh, this.innerHair[side].mesh);
    }

    const [, , headSw, headSh, headAx, headAy] = rosewatchParts.head;
    this.headPart = new ArtSpritePart3D({
      map: this.faceDecal.texture, segX: 20, segY: 20,
      reliefKind: RELIEF_KIND.HEAD_SNOUT, reliefDepth: 28 * FLAT.relief, snoutDepth: 4.5 * FLAT.relief, snoutCenterY: 0.56,
      halfSize: [headSw * 0.25, headSh * 0.25], rimColor: RIM_COLOR, shadowTint: SHADOW_TINT,
    });
    this.headPart.ctrl.setFullTexture();
    this.headPart.setArtRect(headAx, headAy, headSw * 0.5, headSh * 0.5, NECK.x, NECK.y, 0);
    this.allParts.push(this.headPart);
    this.headGroup.add(this.headPart.mesh);
    this.stage.bodyRoot.add(this.headGroup);

    this.palms = { left: this.makePalmSlot(), right: this.makePalmSlot() };
    for (const side of SIDES) this.stage.bodyRoot.add(this.palms[side].holder);
  }

  private makePart(name: PartName, segX: number, segY: number, reliefKind: ReliefKind, reliefDepth: number): ArtSpritePart3D {
    const [, , sw, sh] = rosewatchParts[name];
    const part = new ArtSpritePart3D({
      map: this.placeholderTex, segX, segY, reliefKind, reliefDepth: reliefDepth * FLAT.relief,
      halfSize: [sw * 0.25, sh * 0.25], rimColor: RIM_COLOR, shadowTint: SHADOW_TINT,
    });
    this.allParts.push(part);
    return part;
  }

  private placePartFromAtlas(part: ArtSpritePart3D, name: PartName, originX: number, originY: number, z: number): void {
    const [, , sw, sh, ax, ay] = rosewatchParts[name];
    part.setArtRect(ax, ay, sw * 0.5, sh * 0.5, originX, originY, z);
  }

  private makeLimb(name: PartName, segX: number, segY: number, depth: number): LimbRig3D {
    const part = this.makePart(name, segX, segY, RELIEF_KIND.RIBBON_LIMB, depth);
    const alignGroup = new THREE.Group(); alignGroup.add(part.mesh);
    const boneGroup = new THREE.Group(); boneGroup.rotation.order = 'YXZ'; boneGroup.add(alignGroup);
    return { name, boneGroup, alignGroup, part };
  }

  private makeAnchoredPart(name: PartName, segX: number, segY: number, kind: ReliefKind, depth: number, anchor: Point2) {
    const part = this.makePart(name, segX, segY, kind, depth);
    this.placePartFromAtlas(part, name, anchor.x, anchor.y, 0);
    const group = new THREE.Group(); group.rotation.order = 'YXZ'; group.add(part.mesh);
    return { group, part };
  }

  private makePalmSlot(): PalmSlot3D {
    const part = this.makePart('palmDown', 10, 10, RELIEF_KIND.ELLIPSOID, 7);
    const holder = new THREE.Group(); holder.rotation.order = 'YXZ'; holder.add(part.mesh);
    return { holder, part };
  }

  private buildSleeveRig(atlas: HTMLImageElement, side: Side): SeamlessSleeveRig {
    const tex = new THREE.CanvasTexture(buildRosewatchSleeveCanvas(atlas, side));
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = tex.magFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    const { shoulder: restSh, elbow: restEl, wrist: restWr } = ROSEWATCH_ARM_REST[side];
    const ax = restWr.x - restSh.x, ay = restWr.y - restSh.y, aLen = Math.hypot(ax, ay) || 1;
    const ux = ax / aLen, uy = ay / aLen;
    const skinned = new SkinnedArtMesh3D({
      map: tex, artRect: ROSEWATCH_SLEEVE_RECT[side], segX: 24, segY: 56,
      bones: [
        { name: 'upperArm', parent: -1, pivotX: restSh.x, pivotY: restSh.y },
        { name: 'forearm', parent: 0, pivotX: restEl.x, pivotY: restEl.y },
      ],
      sampleWeights: (x, y) => { const t = smoothstep(-32, 32, (x - restEl.x) * ux + (y - restEl.y) * uy); return [1 - t, t]; },
      sampleFgMask: (x, y) => smoothstep(-8, 24, (x - restEl.x) * ux + (y - restEl.y) * uy),
      reliefDepth: 10 * FLAT.relief, rimColor: RIM_COLOR, shadowTint: SHADOW_TINT,
      leftSideSplit: 1.0, bodyRenderOrder: 44, fgRenderOrder: 12,
    });
    this.stage.bodyRoot.add(skinned.mesh); this.stage.fgRoot.add(skinned.fgMesh);
    return { tex, skinned, poses: [{ rot: 0, tx: 0, ty: 0, scale: 1, z: 0 }, { rot: 0, tx: 0, ty: 0, scale: 1, z: 0 }] };
  }

  private syncTextures(atlas: HTMLImageElement, hair: Record<Side, HTMLImageElement> | null): void {
    if (this.atlasImg !== atlas) {
      this.atlasTex?.dispose();
      this.atlasTex = createSpriteTexture(atlas);
      this.atlasImg = atlas;
      this.faceDecal.invalidate();
      const bind = (part: ArtSpritePart3D, name: PartName) => {
        const [sx, sy, sw, sh] = rosewatchParts[name];
        part.ctrl.setMap(this.atlasTex!);
        part.ctrl.setAtlasRegion(sx, sy, sw, sh, atlas.naturalWidth, atlas.naturalHeight);
      };
      bind(this.skirtPart, 'skirt'); bind(this.bodicePart, 'bodice'); bind(this.watchPart, 'watch');
      for (const side of SIDES) {
        bind(this.legs[side].part, this.legs[side].name);
        bind(this.shoes[side].part, side === 'left' ? 'shoeLeft' : 'shoeRight');
        bind(this.innerHair[side], side === 'left' ? 'innerHairLeft' : 'innerHairRight');
        if (!this.hairTex[side]) bind(this.outerHair[side], HAIR_SPECS[side].fallback);
        const prev = this.sleeves[side];
        if (prev) {
          this.stage.bodyRoot.remove(prev.skinned.mesh); this.stage.fgRoot.remove(prev.skinned.fgMesh);
          prev.skinned.dispose(); prev.tex.dispose();
        }
        this.sleeves[side] = this.buildSleeveRig(atlas, side);
      }
    }
    for (const side of SIDES) {
      const img = hair?.[side] ?? null;
      if (img && img.complete && img.naturalWidth > 0 && this.hairImgs[side] !== img) {
        this.hairTex[side]?.dispose();
        this.hairTex[side] = createSpriteTexture(img);
        this.hairImgs[side] = img;
        const spec = HAIR_SPECS[side];
        this.outerHair[side].ctrl.setMap(this.hairTex[side]!);
        this.outerHair[side].ctrl.setFullTexture();
        this.outerHair[side].setArtRect(spec.x, spec.y, spec.width, spec.height, NECK.x, NECK.y, -10);
      }
    }
  }

  private placeInRoot(out: THREE.Vector3, artX: number, artY: number, z: number, shiftX: number, shiftY: number, lock = 0): void {
    const k = lock * (z / Math.max(240, this.stage.focalLength));
    const rx = artX - ART_CENTER;
    const ry = this.stage.artMidY - artY;
    out.set(rx - (rx + shiftX) * k, ry - (ry - shiftY) * k, z);
  }

  private updateLimb(
    limb: LimbRig3D, source2d: Point2, end2d: Point2, start2d: Point2, finish2d: Point2,
    zPos: number, pose: RosewatchPoseSnapshot, yawHint: number, pitchHint: number,
    renderOrder: number, deform: StandingReliefDeformParams, lock = 0,
  ): void {
    zPos *= FLAT.z;
    const restLen = Math.max(1, Math.hypot(end2d.x - source2d.x, end2d.y - source2d.y));
    const restAng = angle2d(source2d, end2d);
    const liveLen = Math.hypot(finish2d.x - start2d.x, finish2d.y - start2d.y);
    const liveAng = liveLen > 1e-3 ? angle2d(start2d, finish2d) : restAng;
    const stretch = liveLen / restLen;
    const crossScale = clamp(1 / Math.sqrt(Math.max(0.62, stretch)), 0.94, 1.15);
    const reachComp = 1 - lock * (zPos / Math.max(240, this.stage.focalLength));
    this.placePartFromAtlas(limb.part, limb.name, source2d.x, source2d.y, 0);
    limb.alignGroup.rotation.set(0, 0, restAng - Math.PI * 0.5);
    limb.boneGroup.scale.set(crossScale * reachComp, stretch * reachComp, 1);
    limb.boneGroup.rotation.set(0, 0, -(liveAng - Math.PI * 0.5));
    this.placeInRoot(limb.boneGroup.position, start2d.x, start2d.y, zPos, pose.bodyShiftX, pose.bodyShiftY, lock);
    limb.part.setPose(0, 0, 0, renderOrder, deform);
    limb.part.ctrl.setPoseHint(yawHint, pitchHint);
  }

  private updatePalmSlot(
    slot: PalmSlot3D, side: Side, kind: Palm, hand: RosewatchPoseSnapshot['hands'][Side],
    pose: RosewatchPoseSnapshot, zPos: number, renderOrder: number, depthShade: number, wrist: Point2,
  ): void {
    zPos *= FLAT.z;
    slot.holder.visible = Boolean(this.atlasTex && this.atlasImg);
    if (!slot.holder.visible || !this.atlasTex || !this.atlasImg) return;
    const reachComp = 1 - hand.reach * (zPos / Math.max(240, this.stage.focalLength));
    const baseScale = PALM_SCALE[kind] * (1 + clamp((hand.arm.end.z - 12) * 0.0008, -0.02, 0.04)) * reachComp;
    this.placeInRoot(slot.holder.position, wrist.x, wrist.y, zPos, pose.bodyShiftX, pose.bodyShiftY, hand.reach);

    if (kind === 'rest') {
      const rest = armRest[side];
      const [sx, sy, sw, sh, ax, ay] = rosewatchParts[rest.hand];
      const anchor = project(rest.wrist);
      slot.part.ctrl.setMap(this.atlasTex);
      slot.part.ctrl.setAtlasRegion(sx, sy, sw, sh, this.atlasImg.naturalWidth, this.atlasImg.naturalHeight);
      slot.part.setArtRect(ax, ay, sw * 0.5, sh * 0.5, anchor.x, anchor.y, 0);
      slot.holder.rotation.set(0, pose.bodyYaw * 0.35, -(hand.heading - angle2d(anchor, project(rest.fingertip))));
      slot.holder.scale.set(baseScale, baseScale, 1);
      slot.part.setPose(0, 0, 0, renderOrder, { opacity: 1, mirrorU: false, depthShade, waveAmp: 0, lengthScale: 1 });
      slot.part.ctrl.setPoseHint(pose.bodyYaw * 0.45, 0);
      return;
    }

    const [sx, sy, sw, sh, ax, ay] = rosewatchParts[PALM_PARTS[kind]];
    const dw = sw * 0.5, dh = sh * 0.5;
    const pf = project(hand.arm.fingers);
    const foreshorten = kind === 'keys' ? clamp(Math.hypot(pf.x, pf.y), 0.52, 1.15) : kind === 'cover' ? 1.12 : 1.04;
    const useRefSide = kind === 'wave' ? side === 'right' : side === 'left';
    const roll = kind === 'wave' ? hand.palmRoll : 0;
    const widthScale = baseScale * (kind === 'cover' ? 1.1 : kind === 'wave' ? Math.max(0.76, Math.cos(roll * 0.72)) : 1);
    const fingerCurl = kind === 'wave' && pose.motionFingers > 0.01 ? pose.motionFingers : 0;

    slot.part.ctrl.setMap(this.atlasTex);
    slot.part.ctrl.setAtlasRegion(sx, sy, sw, sh, this.atlasImg.naturalWidth, this.atlasImg.naturalHeight);
    slot.part.setArtRect(useRefSide ? ax : -(ax + dw), ay, dw, dh, 0, 0, 0);
    slot.holder.rotation.set(kind === 'keys' ? 0.16 : 0, (useRefSide ? 1 : -1) * roll * 0.52 + pose.bodyYaw * 0.25, -(hand.heading + Math.PI * 0.5));
    slot.holder.scale.set(widthScale, foreshorten * baseScale, 1);
    slot.part.setPose(0, 0, 0, renderOrder, {
      opacity: 1, mirrorU: !useRefSide, depthShade,
      waveAmp: fingerCurl * 2.6, wavePhase: pose.motionPhase * 1.64 + (side === 'left' ? 1.2 : 0),
      lengthScale: 1 - fingerCurl * 0.11,
    });
    slot.part.ctrl.setPoseHint(roll * 0.5 + pose.bodyYaw * 0.3, kind === 'keys' ? 0.16 : 0);
  }

  private updateFaceDecal(atlas: HTMLImageElement, pose: RosewatchPoseSnapshot): void {
    const f = pose.face;
    const q = (v: number, s: number) => Math.round(v * s);
    const sig = [
      q(f.gazeX, 36), q(f.gazeY, 36), q(f.liveYaw, 40), q(f.eyeClosure, 90), q(f.surprisedFace, 60),
      q(f.cheering, 60), q(f.bowed, 50), q(f.puzzled, 50), q(f.huff, 60), q(f.shy, 50),
      q(f.petAmount, 40), q(f.hoverWarmth, 40), q(f.yawn, 50), q(f.sparkleX, 32), q(f.sparkleY, 32),
      q(Math.sin(pose.now * 0.0052), 16),
    ].join('|');
    this.faceDecal.update(sig, (ctx, w, h) => paintRosewatchFaceDecal(ctx, w, h, atlas, { now: pose.now, ...f }));
  }

  private resolveLogicalH(layout: DaFeiYuLayout): number {
    return layout.logicalH ?? (layout.logicalW >= 540 ? 456 : layout.logicalW >= 480 ? 450 : 440);
  }

  /** Updates curved 3D meshes + seamless 2-bone DQ sleeves and renders `bodyScene` onto `ctx`. */
  public renderBody(
    renderer: THREE.WebGLRenderer, ctx: CanvasRenderingContext2D, layout: DaFeiYuLayout,
    atlas: HTMLImageElement, hair: Record<Side, HTMLImageElement> | null, rawPose: RosewatchPoseSnapshot,
  ): boolean {
    const pose: RosewatchPoseSnapshot = {
      ...rawPose,
      bodyYaw: flatYaw(rawPose.bodyYaw, FLAT.bodyYaw),
      headYaw: flatYaw(rawPose.headYaw, FLAT.headYaw),
      headPitch: flatPitch(rawPose.headPitch),
    };
    const logicalH = this.resolveLogicalH(layout);
    this.syncTextures(atlas, hair);
    this.stage.syncViewport(layout.logicalW, logicalH, pose.bodyShiftX, pose.bodyShiftY);
    if (this.lastFocal !== this.stage.focalLength) {
      this.lastFocal = this.stage.focalLength;
      for (const p of this.allParts) p.ctrl.material.uniforms.uFocal.value = this.stage.focalLength;
    }

    const leftZ = pose.legs.left.chain.end.z, rightZ = pose.legs.right.chain.end.z;
    for (const side of SIDES) {
      const left = side === 'left';
      const legData = pose.legs[side], rest = legRest[side];
      const knee2d = project(legData.chain.joint), ankle2d = project(legData.chain.end);
      const ankleZ = legData.chain.end.z, otherZ = left ? rightZ : leftZ;
      const isFront = left ? leftZ >= rightZ : rightZ > leftZ;
      const legShade = clamp((otherZ - ankleZ) * 0.018 + Math.max(0, -ankleZ) * 0.016, 0, 0.45);
      this.updateLimb(
        this.legs[side], project(rest.knee), project(rest.ankle), knee2d, ankle2d,
        (legData.chain.joint.z + ankleZ) * 0.5, pose, pose.bodyYaw * 0.55, 0, isFront ? 16 : 12, { depthShade: legShade },
      );
      const air = clamp(legData.footZ / 24, 0, 1);
      const shoeRoll = Math.atan2(knee2d.x - ankle2d.x, Math.max(38, ankle2d.y - knee2d.y)) * air * 0.45;
      const pScale = perspectiveScale(ankleZ * 0.35, 920);
      const shoe = this.shoes[side];
      shoe.group.position.copy(this.stage.artToStage(ankle2d.x, ankle2d.y, ankleZ * FLAT.z));
      shoe.group.rotation.set(-legData.toeTap * 0.12, pose.bodyYaw * 0.55, -shoeRoll);
      shoe.group.scale.set((1 + legData.toeTap * 0.03) * pScale, (1 - legData.toeTap * 0.08) * pScale, 1);
      shoe.part.setPose(0, 0, 0, isFront ? 18 : 14, { depthShade: legShade });
      shoe.part.ctrl.setPoseHint(pose.bodyYaw * 0.55, -legData.toeTap * 0.12);
    }

    // Align skirt rotation closely with spineGroup so waist lace & bodice never shear into an overlap seam
    const [, , skSw, skSh, skAx, skAy] = rosewatchParts.skirt;
    const bounce = clamp(pose.skirtBounce, -0.45, 0.7);
    const compression = clamp(1 - Math.max(0, pose.motionDown) * 0.00218 - bounce * 0.045, 0.84, 1.08);
    this.skirtGroup.position.copy(this.stage.artToStage(WAIST.x, WAIST.y, 1));
    this.skirtGroup.rotation.set(0, pose.bodyYaw * 0.96, -pose.torsoLean * 0.85);
    this.skirtPart.setArtRect(skAx, WAIST.y + (skAy - WAIST.y) * compression, skSw * 0.5, skSh * 0.5, WAIST.x, WAIST.y, 0);
    this.skirtPart.setPose(0, 0, 0, 24, {
      pleatAmp: 3.6, pleatFreq: 7, pleatPhase: pose.bodyYaw * 0.85, midShift: pose.skirtDrift,
      waveAmp: 1.4 + Math.abs(pose.skirtDrift) * 0.05, wavePhase: pose.now * 0.0038,
      flare: Math.max(-0.04, bounce * 0.12 + Math.abs(pose.skirtDrift) * 0.0012), lengthScale: compression,
    });
    this.skirtPart.ctrl.setPoseHint(pose.bodyYaw * 0.96, 0);

    this.spineGroup.position.copy(this.stage.artToStage(WAIST.x, WAIST.y, 3));
    this.spineGroup.rotation.set(0, pose.bodyYaw, -pose.torsoLean);
    this.bodiceScaleGroup.scale.set(pose.breathScaleX, pose.breathScaleY, 1);
    this.bodicePart.setPose(0, 0, 0, 40);
    this.bodicePart.ctrl.setPoseHint(pose.bodyYaw, 0);
    this.watchGroup.rotation.set(0, 0, -pose.watchSwing);
    this.watchPart.setPose(0, 0, 0, 46);
    this.watchPart.ctrl.setPoseHint(pose.bodyYaw, 0);

    const cy = Math.cos(pose.bodyYaw), sy = Math.sin(pose.bodyYaw);
    const cl = Math.cos(pose.torsoLean), sl = Math.sin(pose.torsoLean);
    const spinePoint2d = (artX: number, artY: number) => {
      const lx = (artX - WAIST.x) * pose.breathScaleX, ly = (WAIST.y - artY) * pose.breathScaleY;
      const x1 = lx * cl + ly * sl, y1 = -lx * sl + ly * cl;
      return { x: WAIST.x + x1 * cy, y: WAIST.y - y1, z: 3 - x1 * sy };
    };

    this.updateFaceDecal(atlas, pose);
    const neckLive = spinePoint2d(NECK.x, NECK.y);
    const headMicroX = clamp(pose.face.gazeX * 0.25, -1.4, 1.4);
    const headMicroY = clamp(pose.headOffsetY * 0.25, -2.5, 3.0);
    this.headGroup.position.copy(this.stage.artToStage(neckLive.x + headMicroX, neckLive.y + headMicroY, neckLive.z + 1 + pose.headPitch * 4));
    this.headGroup.rotation.set(pose.headPitch, pose.headYaw, -clamp(pose.headRoll, -0.15, 0.15));
    this.headGroup.scale.set(pose.headScaleX, pose.headScaleY, 1);
    const time = pose.now * 0.001, floatScale = clamp(1 - pose.hairFloat * 0.14, 0.88, 1.12);
    for (const side of SIDES) {
      const sign = side === 'left' ? -1 : 1, recede = Math.max(0, sign * pose.headYaw);
      const isNearHair = pose.headYaw >= 0 ? side === 'left' : side === 'right';
      const midShift = pose.hairMid[side], tipShift = pose.hairTip[side];
      this.outerHair[side].setPose(0, 0, 0, isNearHair ? 36 : 20, {
        midShift, tipShift, waveAmp: 2.6 + Math.abs(tipShift) * 0.14,
        wavePhase: time * 3.1 + (side === 'left' ? 0 : 1.3),
        flare: clamp(Math.abs(tipShift) * 0.004 + pose.hairFloat * 0.08, 0, 0.14),
        lengthScale: floatScale, depthShade: clamp(recede * 1.25, 0, 0.65),
      });
      this.outerHair[side].ctrl.setPoseHint(pose.headYaw, pose.headPitch);
      this.innerHair[side].setPose(0, 0, 0, 34, {
        midShift: midShift * 0.55, tipShift: tipShift * 0.45, waveAmp: 1.4,
        wavePhase: time * 3.1 + (side === 'left' ? 0.4 : 1.7),
        lengthScale: clamp(1 - pose.hairFloat * 0.08, 0.92, 1.08), depthShade: clamp(recede * 0.9, 0, 0.48),
      });
      this.innerHair[side].ctrl.setPoseHint(pose.headYaw, pose.headPitch);
    }
    this.headPart.setPose(0, 0, 0, 52);
    this.headPart.ctrl.setPoseHint(pose.headYaw, pose.headPitch);

    // Rigid anatomical 2-bone DQ chiffon sleeves (constant L1/L2, scale === 1.0) + pixel-welded palm
    for (const side of SIDES) {
      const hand = pose.hands[side];
      const farShade = clamp((side === 'right' ? pose.bodyYaw : -pose.bodyYaw) * 0.85, 0, 0.22);
      const { shoulder: restSh, elbow: restEl, wrist: restWr } = ROSEWATCH_ARM_REST[side];
      const shLive = spinePoint2d(restSh.x, restSh.y);
      const rawRoot = project(hand.arm.root), rawEl = project(hand.arm.joint), rawWr = project(hand.arm.end);
      const dxSh = shLive.x - rawRoot.x, dySh = shLive.y - rawRoot.y;
      const root2d = { x: shLive.x, y: shLive.y };
      const guideEl = { x: rawEl.x + dxSh * (1 - hand.reach * 0.35), y: rawEl.y + dySh * (1 - hand.reach * 0.35) };
      const targetWr = { x: rawWr.x + dxSh * (1 - hand.reach), y: rawWr.y + dySh * (1 - hand.reach) };
      const zArm = clamp((hand.arm.joint.z + hand.arm.end.z) * 0.25, -12, 20);

      const L1 = Math.hypot(restEl.x - restSh.x, restEl.y - restSh.y);
      const L2 = Math.hypot(restWr.x - restEl.x, restWr.y - restEl.y);
      const solved = solveRigidArm2D(root2d, targetWr, guideEl, L1, L2, side === 'left' ? 1 : -1);

      let liveWrist = solved.wrist;
      const sleeve = this.sleeves[side];
      if (sleeve) {
        const restLowerAng = angle2d(restEl, restWr);
        const uDelta = wrapAngle(angle2d(root2d, solved.elbow) - angle2d(restSh, restEl));
        const lDelta = wrapAngle(angle2d(solved.elbow, solved.wrist) - restLowerAng - uDelta);
        const slideAng = restLowerAng + lDelta;
        Object.assign(sleeve.poses[0], { rot: uDelta, tx: root2d.x - restSh.x, ty: root2d.y - restSh.y, scale: 1, z: zArm * FLAT.z });
        Object.assign(sleeve.poses[1], {
          rot: lDelta, tx: Math.cos(slideAng) * solved.foreSlide, ty: Math.sin(slideAng) * solved.foreSlide, scale: 1, z: 0,
        });
        sleeve.skinned.syncBones(sleeve.poses, ART_CENTER, this.stage.artMidY, this.stage.focalLength, 0, 0, hand.overDesk, hand.overDesk, farShade);
        liveWrist = sleeve.skinned.transformPointByBone(1, restWr.x, restWr.y);
      }

      const palmSlot = this.palms[side];
      const targetRoot = hand.overDesk ? this.stage.fgRoot : this.stage.bodyRoot;
      if (palmSlot.holder.parent !== targetRoot) targetRoot.add(palmSlot.holder);
      const activeKind = hand.palmBlend >= 0.5 ? hand.palm : hand.previousPalm;
      const palmOrder = hand.overDesk ? 14 : 56;
      this.updatePalmSlot(palmSlot, side, activeKind, hand, pose, zArm + 1, palmOrder, farShade * 0.5, liveWrist);
    }

    this.syncedFrame = true;
    return this.stage.renderPass(renderer, ctx, false, layout.logicalW, logicalH);
  }

  /** Renders over-desk sleeve forearms & palms (`fgScene`) directly onto logical `ctx`. */
  public renderForeground(renderer: THREE.WebGLRenderer, ctx: CanvasRenderingContext2D, layout: DaFeiYuLayout): boolean {
    if (!this.syncedFrame) return false;
    return this.stage.renderPass(renderer, ctx, true, layout.logicalW, this.resolveLogicalH(layout));
  }

  /** Disposes all GPU geometries, shader materials, skinned sleeves, face decal, and textures. */
  public dispose(): void {
    for (const part of this.allParts) part.dispose();
    this.allParts.length = 0;
    for (const side of SIDES) { this.sleeves[side]?.skinned.dispose(); this.sleeves[side]?.tex.dispose(); this.sleeves[side] = null; }
    this.faceDecal.dispose(); this.placeholderTex.dispose();
    this.atlasTex?.dispose(); this.hairTex.left?.dispose(); this.hairTex.right?.dispose();
    this.atlasTex = this.atlasImg = null;
    this.hairTex = { left: null, right: null }; this.hairImgs = { left: null, right: null };
    this.syncedFrame = false;
  }
}

import * as THREE from 'three';
import type { DaFeiYuLayout } from './dafeiyuRenderer';
import { rosewatchParts } from './rosewatchParts';
import { armRest, legRest, perspectiveScale, project, type JointChain, type Palm, type Point3, type Side } from './rosewatchRig';
import { ArtSpritePart3D, createSpriteTexture, FaceCanvasDecal, RELIEF_KIND, StandingArtMeshStage, type ReliefKind, type SculptPresetKey, type StandingReliefDeformParams } from './standingArtMesh3d';
import { paintRosewatchFaceDecal } from './standingFaceDecal2d';
import { FLAT, flatPitch, flatYaw, VIRTUAL_PERSP, virtualAxis } from './standingFlatSpace';
import { buildRosewatchSleeveCanvas, ROSEWATCH_ARM_REST, ROSEWATCH_SLEEVE_RECT, stepContinuousRigidArm, type ContinuousArmState } from './standingGeodesicWeights';
import { SkinnedArtMesh3D, type SkinBonePose } from './standingSkinnedMesh3d';
import { bakeVolumeTextureFromSource, getNeutralVolumeTexture } from './standingVolumeField';

type PartName = keyof typeof rosewatchParts;
type Point2 = { x: number; y: number };

const ART_CENTER = 278, ART_TOP = 5, ART_SCALE = 0.575;
const NECK: Point2 = { x: 278, y: 172 }, WAIST: Point2 = { x: 278, y: 307 }, WATCH_PIN: Point2 = { x: 309, y: 328 };
const RIM_COLOR = '#a8ceff', SHADOW_TINT = '#3f4d7a', DESK_BOUNCE_COLOR = '#8abaff';
const HEAD_EXCLUDE_RECT = [[0.16, 0.28, 0.84, 0.82]] as const;
const SIDES = ['left', 'right'] as const;
const PALM_PARTS = { keys: 'palmDown', wave: 'palmForward', chin: 'palmCurl', up: 'palmUp', cover: 'palmDown' } as const;
const PALM_SCALE: Record<Palm, number> = { rest: 1.08, keys: 1.15, wave: 1.34, chin: 1.24, up: 1.26, cover: 1.24 };
const HAIR_SPECS = {
  left: { x: 163, y: 142, width: 87, height: 157, fallback: 'hairLeft' as const },
  right: { x: 312, y: 139, width: 80, height: 164, fallback: 'hairRight' as const },
};
const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const smoothstep = (e0: number, e1: number, x: number): number => { const t = clamp((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t); };
const angle2d = (a: Point2, b: Point2): number => Math.atan2(b.y - a.y, b.x - a.x);
const disposePrivateVol = (tex: THREE.DataTexture | null): void => { if (tex && tex !== getNeutralVolumeTexture()) tex.dispose(); };
const makeYxzGroup = (...children: THREE.Object3D[]): THREE.Group => {
  const g = new THREE.Group(); g.rotation.order = 'YXZ'; if (children.length) g.add(...children); return g;
};

/** Per-frame articulated 3D pose & facial expression state passed from `RosewatchRenderer`. */
export interface RosewatchPoseSnapshot {
  now: number; bodyShiftX: number; bodyShiftY: number; bodyYaw: number; torsoLean: number;
  motionDown: number; motionPhase: number; motionFingers: number;
  breathScaleX: number; breathScaleY: number; skirtDrift: number; skirtBounce: number; watchSwing: number;
  headYaw: number; headPitch: number; headRoll: number;
  headOffsetX: number; headOffsetY: number; headScaleX: number; headScaleY: number;
  hairMid: Record<Side, number>; hairTip: Record<Side, number>; hairFloat: number;
  breathInflate?: number; lightShiftX?: number; lightShiftY?: number; deskBounce?: number;
  rawBodyYaw?: number; rawHeadYaw?: number; rawHeadPitch?: number;
  face: {
    gazeX: number; gazeY: number; liveYaw: number; eyeClosure: number; surprisedFace: number;
    cheering: number; bowed: number; puzzled: number; huff: number; shy: number;
    petAmount: number; hoverWarmth: number; yawn: number; sparkleX: number; sparkleY: number;
    eyeClosureL?: number; eyeClosureR?: number; virtualYaw?: number; virtualPitch?: number;
    upperLidOffset?: number; pupilScale?: number; hairFloat?: number; lightShiftX?: number;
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
  tex: THREE.CanvasTexture; volTex: THREE.DataTexture; skinned: SkinnedArtMesh3D;
  poses: [SkinBonePose, SkinBonePose]; armState: ContinuousArmState;
}

/** Flat-space bisque figurine 2.5D stage for Rosewatch (`铃兰·时光花园`) with EDT sculpt shading & seamless 2-bone DQ chiffon sleeves. */
export class RosewatchStage3D {
  public readonly stage = new StandingArtMeshStage(ART_CENTER, ART_TOP, ART_SCALE);

  private readonly placeholderTex = new THREE.DataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1);
  private readonly faceDecal = new FaceCanvasDecal(288, 296);
  private readonly allParts: ArtSpritePart3D[] = [];
  private atlasImg: HTMLImageElement | null = null; private atlasTex: THREE.Texture | null = null;
  private headVolTex: THREE.DataTexture | null = null;
  private hairImgs: Record<Side, HTMLImageElement | null> = { left: null, right: null };
  private hairTex: Record<Side, THREE.Texture | null> = { left: null, right: null };
  private hairBase = { outer: { left: { x: 0, y: 0 }, right: { x: 0, y: 0 } }, inner: { left: { x: 0, y: 0 }, right: { x: 0, y: 0 } } };
  private sleeves: Record<Side, SeamlessSleeveRig | null> = { left: null, right: null };
  private lastFocal = 0; private syncedFrame = false;

  private readonly legs: Record<Side, LimbRig3D>;
  private readonly shoes: Record<Side, { group: THREE.Group; part: ArtSpritePart3D }>;
  private readonly skirtGroup = makeYxzGroup(); private readonly spineGroup = makeYxzGroup();
  private readonly bodiceScaleGroup = new THREE.Group(); private readonly watchGroup = makeYxzGroup();
  private readonly headGroup = makeYxzGroup();
  private readonly skirtPart: ArtSpritePart3D; private readonly bodicePart: ArtSpritePart3D;
  private readonly watchPart: ArtSpritePart3D; private readonly headPart: ArtSpritePart3D;
  private readonly outerHair: Record<Side, ArtSpritePart3D>; private readonly innerHair: Record<Side, ArtSpritePart3D>;
  private readonly palms: Record<Side, PalmSlot3D>;

  constructor() {
    this.placeholderTex.needsUpdate = true;
    const mkLimb = (name: PartName): LimbRig3D => {
      const part = this.makePart(name, 10, 16, RELIEF_KIND.RIBBON_LIMB, 10, 'rosewatch_skin');
      part.ctrl.setOccluders([[0.5, 0.92, 0.46, 0.18]], [0.54, 0, 0, 0]);
      const alignGroup = new THREE.Group(); alignGroup.add(part.mesh);
      return { name, boneGroup: makeYxzGroup(alignGroup), alignGroup, part };
    };
    const mkShoe = (name: PartName, anchor: Point2) => {
      const part = this.makePart(name, 12, 12, RELIEF_KIND.ELLIPSOID, 12, 'rosewatch_skin');
      this.placePartFromAtlas(part, name, anchor.x, anchor.y, 0);
      return { group: makeYxzGroup(part.mesh), part };
    };
    this.legs = { left: mkLimb('legLeft'), right: mkLimb('legRight') };
    this.shoes = { left: mkShoe('shoeLeft', project(legRest.left.ankle)), right: mkShoe('shoeRight', project(legRest.right.ankle)) };
    for (const side of SIDES) this.stage.bodyRoot.add(this.legs[side].boneGroup, this.shoes[side].group);

    this.skirtPart = this.makePart('skirt', 20, 24, RELIEF_KIND.BELL_SKIRT, 34, 'rosewatch_silk');
    this.skirtPart.ctrl.setOccluders([[0.5, 0.94, 0.44, 0.12]], [0.50, 0, 0, 0]);
    this.skirtGroup.add(this.skirtPart.mesh); this.stage.bodyRoot.add(this.skirtGroup);

    this.bodicePart = this.makePart('bodice', 18, 18, RELIEF_KIND.ELLIPSOID, 26, 'rosewatch_silk');
    this.placePartFromAtlas(this.bodicePart, 'bodice', WAIST.x, WAIST.y, 0);
    this.bodiceScaleGroup.add(this.bodicePart.mesh); this.spineGroup.add(this.bodiceScaleGroup);

    this.watchPart = this.makePart('watch', 10, 12, RELIEF_KIND.ELLIPSOID, 8, 'rosewatch_brass');
    this.placePartFromAtlas(this.watchPart, 'watch', WATCH_PIN.x, WATCH_PIN.y, 0);
    this.watchGroup.position.set(WATCH_PIN.x - WAIST.x, WAIST.y - WATCH_PIN.y, 11);
    this.watchGroup.add(this.watchPart.mesh); this.spineGroup.add(this.watchGroup); this.stage.bodyRoot.add(this.spineGroup);

    this.outerHair = {
      left: this.makePart('hairLeft', 12, 18, RELIEF_KIND.RIBBON_LIMB, 11, 'rosewatch_hair'),
      right: this.makePart('hairRight', 12, 18, RELIEF_KIND.RIBBON_LIMB, 11, 'rosewatch_hair'),
    };
    this.innerHair = {
      left: this.makePart('innerHairLeft', 8, 12, RELIEF_KIND.RIBBON_LIMB, 7, 'rosewatch_hair'),
      right: this.makePart('innerHairRight', 8, 12, RELIEF_KIND.RIBBON_LIMB, 7, 'rosewatch_hair'),
    };
    for (const side of SIDES) {
      this.placePartFromAtlas(this.outerHair[side], HAIR_SPECS[side].fallback, NECK.x, NECK.y, -14);
      this.placePartFromAtlas(this.innerHair[side], side === 'left' ? 'innerHairLeft' : 'innerHairRight', NECK.x, NECK.y, -7);
      this.hairBase.outer[side] = { x: this.outerHair[side].mesh.position.x, y: this.outerHair[side].mesh.position.y };
      this.hairBase.inner[side] = { x: this.innerHair[side].mesh.position.x, y: this.innerHair[side].mesh.position.y };
      this.headGroup.add(this.outerHair[side].mesh, this.innerHair[side].mesh);
    }

    const [, , headSw, headSh, headAx, headAy] = rosewatchParts.head;
    this.headPart = new ArtSpritePart3D({
      map: this.faceDecal.texture, segX: 20, segY: 20, reliefKind: RELIEF_KIND.HEAD_SNOUT,
      reliefDepth: 28 * FLAT.relief, snoutDepth: 4.5 * FLAT.relief, snoutCenterY: 0.56,
      halfSize: [headSw * 0.25, headSh * 0.25], rimColor: RIM_COLOR, shadowTint: SHADOW_TINT,
      sculptPreset: 'rosewatch_skin', deskBounceColor: DESK_BOUNCE_COLOR,
    });
    this.headPart.ctrl.setFullTexture();
    this.headPart.setArtRect(headAx, headAy, headSw * 0.5, headSh * 0.5, NECK.x, NECK.y, 0);
    this.allParts.push(this.headPart); this.headGroup.add(this.headPart.mesh); this.stage.bodyRoot.add(this.headGroup);

    const mkPalm = (): PalmSlot3D => { const part = this.makePart('palmDown', 10, 10, RELIEF_KIND.ELLIPSOID, 7, 'rosewatch_skin'); return { holder: makeYxzGroup(part.mesh), part }; };
    this.palms = { left: mkPalm(), right: mkPalm() };
    for (const side of SIDES) this.stage.bodyRoot.add(this.palms[side].holder);
  }

  private makePart(
    name: PartName, segX: number, segY: number, reliefKind: ReliefKind, reliefDepth: number, sculptPreset: SculptPresetKey,
  ): ArtSpritePart3D {
    const [, , sw, sh] = rosewatchParts[name];
    const part = new ArtSpritePart3D({
      map: this.placeholderTex, segX, segY, reliefKind, reliefDepth: reliefDepth * FLAT.relief,
      halfSize: [sw * 0.25, sh * 0.25], rimColor: RIM_COLOR, shadowTint: SHADOW_TINT,
      sculptPreset, deskBounceColor: DESK_BOUNCE_COLOR,
    });
    this.allParts.push(part);
    return part;
  }

  private placePartFromAtlas(part: ArtSpritePart3D, name: PartName, originX: number, originY: number, z: number): void {
    const [, , sw, sh, ax, ay] = rosewatchParts[name];
    part.setArtRect(ax, ay, sw * 0.5, sh * 0.5, originX, originY, z);
  }

  private bakeHeadVolume(atlas: HTMLImageElement): THREE.DataTexture {
    if (typeof document === 'undefined' || !atlas.complete || atlas.naturalWidth <= 0) return getNeutralVolumeTexture();
    const [hsx, hsy, hsw, hsh] = rosewatchParts.head, c = document.createElement('canvas');
    c.width = hsw; c.height = hsh;
    const ctx = c.getContext('2d');
    if (!ctx) return getNeutralVolumeTexture();
    ctx.drawImage(atlas, hsx, hsy, hsw, hsh, 0, 0, hsw, hsh);
    const vol = bakeVolumeTextureFromSource(c, { maxDim: 256, cacheKey: 'rw-head', excludeRects: HEAD_EXCLUDE_RECT });
    c.width = 1; c.height = 1;
    return vol;
  }

  private buildSleeveRig(atlas: HTMLImageElement, side: Side): SeamlessSleeveRig {
    const canvas = buildRosewatchSleeveCanvas(atlas, side), tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace; tex.minFilter = tex.magFilter = THREE.LinearFilter; tex.generateMipmaps = false;
    const volTex = bakeVolumeTextureFromSource(canvas, { maxDim: 160, cacheKey: `rw-sleeve-${side}` });
    const { shoulder: restSh, elbow: restEl, wrist: restWr } = ROSEWATCH_ARM_REST[side];
    const ax = restWr.x - restSh.x, ay = restWr.y - restSh.y, aLen = Math.hypot(ax, ay) || 1, ux = ax / aLen, uy = ay / aLen;
    const skinned = new SkinnedArtMesh3D({
      map: tex, volumeMap: volTex, sculptPreset: 'rosewatch_chiffon', deskBounceColor: DESK_BOUNCE_COLOR,
      artRect: ROSEWATCH_SLEEVE_RECT[side], segX: 24, segY: 56,
      bones: [{ name: 'upperArm', parent: -1, pivotX: restSh.x, pivotY: restSh.y }, { name: 'forearm', parent: 0, pivotX: restEl.x, pivotY: restEl.y }],
      sampleWeights: (x, y) => { const t = smoothstep(-46, 46, (x - restEl.x) * ux + (y - restEl.y) * uy); return [1 - t, t]; },
      sampleFgMask: (x, y) => smoothstep(-8, 24, (x - restEl.x) * ux + (y - restEl.y) * uy),
      reliefDepth: 10 * FLAT.relief, rimColor: RIM_COLOR, shadowTint: SHADOW_TINT, leftSideSplit: 1.0, bodyRenderOrder: 44, fgRenderOrder: 12,
    });
    this.stage.bodyRoot.add(skinned.mesh); this.stage.fgRoot.add(skinned.fgMesh);
    return {
      tex, volTex, skinned, armState: { upperRot: 0, lowerRot: 0, upperSlide: 0, foreSlide: 0, ready: false },
      poses: [{ rot: 0, tx: 0, ty: 0, scale: 1, z: 0 }, { rot: 0, tx: 0, ty: 0, scale: 1, z: 0 }],
    };
  }

  private syncTextures(atlas: HTMLImageElement, hair: Record<Side, HTMLImageElement> | null): void {
    if (this.atlasImg !== atlas) {
      this.atlasTex?.dispose(); this.atlasTex = createSpriteTexture(atlas);
      this.atlasImg = atlas; this.faceDecal.invalidate();
      const [hsx, hsy, hsw, hsh] = rosewatchParts.head;
      const aw = Math.max(1, atlas.naturalWidth), ah = Math.max(1, atlas.naturalHeight);
      const atlasVol = bakeVolumeTextureFromSource(atlas, {
        maxDim: 512, cacheKey: 'rw-atlas',
        atlasRegions: Object.values(rosewatchParts).map(([sx, sy, sw, sh]) => [sx, sy, sw, sh] as const),
        excludeRects: [[(hsx + hsw * 0.16) / aw, (hsy + hsh * 0.28) / ah, (hsx + hsw * 0.84) / aw, (hsy + hsh * 0.82) / ah]],
      });
      disposePrivateVol(this.headVolTex);
      this.headVolTex = this.bakeHeadVolume(atlas);
      this.headPart.ctrl.setVolumeMap(this.headVolTex);
      const bind = (part: ArtSpritePart3D, name: PartName) => {
        const [sx, sy, sw, sh] = rosewatchParts[name];
        part.ctrl.setMap(this.atlasTex!); part.ctrl.setVolumeMap(atlasVol);
        part.ctrl.setAtlasRegion(sx, sy, sw, sh, atlas.naturalWidth, atlas.naturalHeight);
      };
      bind(this.skirtPart, 'skirt'); bind(this.bodicePart, 'bodice'); bind(this.watchPart, 'watch');
      for (const side of SIDES) {
        bind(this.legs[side].part, this.legs[side].name);
        bind(this.shoes[side].part, side === 'left' ? 'shoeLeft' : 'shoeRight');
        bind(this.innerHair[side], side === 'left' ? 'innerHairLeft' : 'innerHairRight');
        this.palms[side].part.ctrl.setVolumeMap(atlasVol);
        if (!this.hairTex[side]) bind(this.outerHair[side], HAIR_SPECS[side].fallback);
        const prev = this.sleeves[side];
        if (prev) {
          this.stage.bodyRoot.remove(prev.skinned.mesh); this.stage.fgRoot.remove(prev.skinned.fgMesh);
          prev.skinned.dispose(); prev.tex.dispose(); disposePrivateVol(prev.volTex);
        }
        this.sleeves[side] = this.buildSleeveRig(atlas, side);
      }
    }
    for (const side of SIDES) {
      const img = hair?.[side] ?? null;
      if (img && img.complete && img.naturalWidth > 0 && this.hairImgs[side] !== img) {
        this.hairTex[side]?.dispose(); this.hairTex[side] = createSpriteTexture(img); this.hairImgs[side] = img;
        const spec = HAIR_SPECS[side];
        this.outerHair[side].ctrl.setMap(this.hairTex[side]!); this.outerHair[side].ctrl.setFullTexture();
        this.outerHair[side].ctrl.setVolumeMap(bakeVolumeTextureFromSource(img, { maxDim: 160, cacheKey: `rw-hair-${side}` }));
        this.outerHair[side].setArtRect(spec.x, spec.y, spec.width, spec.height, NECK.x, NECK.y, -14);
        this.hairBase.outer[side] = { x: this.outerHair[side].mesh.position.x, y: this.outerHair[side].mesh.position.y };
      }
    }
  }

  private placeInRoot(out: THREE.Vector3, artX: number, artY: number, z: number, shiftX: number, shiftY: number, lock = 0): void {
    const k = lock * (z / Math.max(240, this.stage.focalLength));
    const rx = artX - ART_CENTER, ry = this.stage.artMidY - artY;
    out.set(rx - (rx + shiftX) * k, ry - (ry - shiftY) * k, z);
  }

  private updateLimb(
    limb: LimbRig3D, src: Point2, end: Point2, start: Point2, fin: Point2,
    zPos: number, yawHint: number, renderOrder: number, deform: StandingReliefDeformParams,
  ): void {
    const restLen = Math.max(1, Math.hypot(end.x - src.x, end.y - src.y)), restAng = angle2d(src, end);
    const liveLen = Math.hypot(fin.x - start.x, fin.y - start.y), liveAng = liveLen > 1e-3 ? angle2d(start, fin) : restAng;
    const stretch = liveLen / restLen, crossScale = clamp(1 / Math.sqrt(Math.max(0.62, stretch)), 0.94, 1.15);
    this.placePartFromAtlas(limb.part, limb.name, src.x, src.y, 0);
    limb.alignGroup.rotation.set(0, 0, restAng - Math.PI * 0.5);
    limb.boneGroup.scale.set(crossScale, stretch, 1);
    limb.boneGroup.rotation.set(0, 0, -(liveAng - Math.PI * 0.5));
    limb.boneGroup.position.copy(this.stage.artToStage(start.x, start.y, zPos * FLAT.z));
    limb.part.setPose(0, 0, 0, renderOrder, deform); limb.part.ctrl.setPoseHint(yawHint, 0);
  }

  private updatePalmSlot(
    slot: PalmSlot3D, side: Side, kind: Palm, hand: RosewatchPoseSnapshot['hands'][Side],
    pose: RosewatchPoseSnapshot, zPos: number, renderOrder: number, depthShade: number, wrist: Point2, heading: number,
  ): void {
    zPos *= FLAT.z;
    slot.holder.visible = Boolean(this.atlasTex && this.atlasImg);
    if (!slot.holder.visible || !this.atlasTex || !this.atlasImg) return;
    const reachComp = 1 - hand.reach * (zPos / Math.max(240, this.stage.focalLength));
    const baseScale = PALM_SCALE[kind] * (1 + clamp((hand.arm.end.z - 12) * 0.0008, -0.02, 0.04)) * reachComp;
    this.placeInRoot(slot.holder.position, wrist.x, wrist.y, zPos, pose.bodyShiftX, pose.bodyShiftY, hand.reach);

    const partName: PartName = kind === 'rest' ? armRest[side].hand : PALM_PARTS[kind];
    const [sx, sy, sw, sh, ax, ay] = rosewatchParts[partName], dw = sw * 0.5, dh = sh * 0.5;
    slot.part.ctrl.setMap(this.atlasTex);
    slot.part.ctrl.setAtlasRegion(sx, sy, sw, sh, this.atlasImg.naturalWidth, this.atlasImg.naturalHeight);
    if (kind === 'rest') {
      const rest = armRest[side], anchor = ROSEWATCH_ARM_REST[side].wrist;
      slot.part.setArtRect(ax, ay, dw, dh, anchor.x, anchor.y, 0);
      slot.holder.rotation.set(0, pose.bodyYaw * 0.35, -(heading - angle2d(anchor, project(rest.fingertip))));
      slot.holder.scale.set(baseScale, baseScale, 1);
      slot.part.setPose(0, 0, 0, renderOrder, { opacity: 1, mirrorU: false, depthShade, waveAmp: 0, lengthScale: 1 });
      slot.part.ctrl.setPoseHint(pose.bodyYaw * 0.45, 0);
      return;
    }
    const pf = project(hand.arm.fingers), useRefSide = kind === 'wave' ? side === 'right' : side === 'left';
    const foreshorten = kind === 'keys' ? clamp(Math.hypot(pf.x, pf.y), 0.72, 1.08) : kind === 'cover' ? 1.08 : 1.02;
    const roll = kind === 'wave' ? clamp(hand.palmRoll, -0.52, 0.52) : 0;
    const widthScale = baseScale * (kind === 'cover' ? 1.08 : kind === 'wave' ? Math.max(0.92, Math.cos(roll * 0.52)) : 1);
    const fingerCurl = kind === 'wave' && pose.motionFingers > 0.01 ? pose.motionFingers : 0;
    slot.part.setArtRect(useRefSide ? ax : -(ax + dw), ay, dw, dh, 0, 0, 0);
    slot.holder.rotation.set(kind === 'keys' ? 0.14 : 0, (useRefSide ? 1 : -1) * roll * 0.42 + pose.bodyYaw * 0.25, -(heading + Math.PI * 0.5));
    slot.holder.scale.set(widthScale, foreshorten * baseScale, 1);
    slot.part.setPose(0, 0, 0, renderOrder, {
      opacity: 1, mirrorU: !useRefSide, depthShade, waveAmp: fingerCurl * 2.6,
      wavePhase: pose.motionPhase * 1.64 + (side === 'left' ? 1.2 : 0), lengthScale: 1 - fingerCurl * 0.11,
    });
    slot.part.ctrl.setPoseHint(roll * 0.42 + pose.bodyYaw * 0.3, kind === 'keys' ? 0.14 : 0);
  }

  private updateFaceDecal(
    atlas: HTMLImageElement, pose: RosewatchPoseSnapshot, vxHead: number, vyHead: number, lightShiftX: number,
  ): void {
    const f = pose.face, cL = f.eyeClosureL ?? f.eyeClosure, cR = f.eyeClosureR ?? f.eyeClosure;
    const vYaw = f.virtualYaw ?? vxHead, vPitch = f.virtualPitch ?? vyHead;
    const lid = f.upperLidOffset ?? 0, pScale = f.pupilScale ?? 1;
    const hFloat = f.hairFloat ?? pose.hairFloat, lx = f.lightShiftX ?? lightShiftX;
    const q = (v: number, s: number) => Math.round(v * s);
    const sig = [
      q(f.gazeX, 36), q(f.gazeY, 36), q(f.liveYaw, 40), q(cL, 90), q(cR, 90),
      q(vYaw, 50), q(vPitch, 50), q(lid, 60), q(pScale, 80), q(hFloat, 40), q(lx, 30),
      q(f.surprisedFace, 60), q(f.cheering, 60), q(f.bowed, 50), q(f.puzzled, 50), q(f.huff, 60),
      q(f.shy, 50), q(f.petAmount, 40), q(f.hoverWarmth, 40), q(f.yawn, 50),
      q(f.sparkleX, 32), q(f.sparkleY, 32), q(Math.sin(pose.now * 0.0052), 16),
    ].join('|');
    this.faceDecal.update(sig, (ctx, w, h) => paintRosewatchFaceDecal(ctx, w, h, atlas, {
      now: pose.now, ...f, eyeClosureL: cL, eyeClosureR: cR, virtualYaw: vYaw, virtualPitch: vPitch,
      upperLidOffset: lid, pupilScale: pScale, hairFloat: hFloat, lightShiftX: lx,
    }));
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
      ...rawPose, bodyYaw: flatYaw(rawPose.bodyYaw, FLAT.bodyYaw),
      headYaw: flatYaw(rawPose.headYaw, FLAT.headYaw), headPitch: flatPitch(rawPose.headPitch),
    };
    const logicalH = this.resolveLogicalH(layout);
    this.syncTextures(atlas, hair);
    this.stage.syncViewport(layout.logicalW, logicalH, pose.bodyShiftX, pose.bodyShiftY);
    if (this.lastFocal !== this.stage.focalLength) {
      this.lastFocal = this.stage.focalLength;
      for (const p of this.allParts) p.ctrl.material.uniforms.uFocal.value = this.stage.focalLength;
    }

    const vxHead = virtualAxis(pose.rawHeadYaw ?? rawPose.headYaw, VIRTUAL_PERSP.headYaw);
    const vyHead = virtualAxis(pose.rawHeadPitch ?? rawPose.headPitch, VIRTUAL_PERSP.headPitch);
    const vxBody = virtualAxis(pose.rawBodyYaw ?? rawPose.bodyYaw, VIRTUAL_PERSP.bodyYaw);
    const breathInflate = pose.breathInflate ?? 0, deskBounce = pose.deskBounce ?? 0;
    const lightShiftX = pose.lightShiftX ?? 0, lightShiftY = pose.lightShiftY ?? 0;
    const setFX = (part: ArtSpritePart3D, breath: number, bounceScale = 1, lxExtra = 0) =>
      part.ctrl.setLightingFX(breath, lightShiftX + lxExtra, lightShiftY, deskBounce * bounceScale);

    const leftZ = pose.legs.left.chain.end.z, rightZ = pose.legs.right.chain.end.z;
    for (const side of SIDES) {
      const left = side === 'left', legData = pose.legs[side], rest = legRest[side];
      const knee2d = project(legData.chain.joint), ankle2d = project(legData.chain.end);
      const ankleZ = legData.chain.end.z, isFront = left ? leftZ >= rightZ : rightZ > leftZ;
      const legShade = clamp(((left ? rightZ : leftZ) - ankleZ) * 0.018 + Math.max(0, -ankleZ) * 0.016, 0, 0.45);
      this.updateLimb(this.legs[side], project(rest.knee), project(rest.ankle), knee2d, ankle2d,
        (legData.chain.joint.z + ankleZ) * 0.5, pose.bodyYaw * 0.55, isFront ? 16 : 12, { depthShade: legShade });
      setFX(this.legs[side].part, 0, 0.65);
      const air = clamp(legData.footZ / 24, 0, 1), shoe = this.shoes[side];
      const shoeRoll = Math.atan2(knee2d.x - ankle2d.x, Math.max(38, ankle2d.y - knee2d.y)) * air * 0.45;
      const pScale = perspectiveScale(ankleZ * 0.35, 920);
      shoe.group.position.copy(this.stage.artToStage(ankle2d.x, ankle2d.y, ankleZ * FLAT.z));
      shoe.group.rotation.set(-legData.toeTap * 0.12, pose.bodyYaw * 0.55, -shoeRoll);
      shoe.group.scale.set((1 + legData.toeTap * 0.03) * pScale, (1 - legData.toeTap * 0.08) * pScale, 1);
      shoe.part.setPose(0, 0, 0, isFront ? 18 : 14, { depthShade: legShade });
      shoe.part.ctrl.setPoseHint(pose.bodyYaw * 0.55, -legData.toeTap * 0.12); setFX(shoe.part, 0, 0.45);
    }

    // Align skirt rotation closely with spineGroup so waist lace & bodice never shear into an overlap seam
    const [, , skSw, skSh, skAx, skAy] = rosewatchParts.skirt, bounce = clamp(pose.skirtBounce, -0.45, 0.7);
    const compression = clamp(1 - Math.max(0, pose.motionDown) * 0.00218 - bounce * 0.045, 0.84, 1.08);
    this.skirtGroup.position.copy(this.stage.artToStage(WAIST.x, WAIST.y, 1));
    this.skirtGroup.rotation.set(0, pose.bodyYaw * 0.96, -pose.torsoLean * 0.85);
    this.skirtPart.setArtRect(skAx, WAIST.y + (skAy - WAIST.y) * compression, skSw * 0.5, skSh * 0.5, WAIST.x, WAIST.y, 0);
    this.skirtPart.setPose(0, 0, 0, 24, {
      pleatAmp: 3.6, pleatFreq: 7, pleatPhase: pose.bodyYaw * 0.85, midShift: pose.skirtDrift,
      waveAmp: 1.4 + Math.abs(pose.skirtDrift) * 0.05, wavePhase: pose.now * 0.0038,
      flare: Math.max(-0.04, bounce * 0.12 + Math.abs(pose.skirtDrift) * 0.0012), lengthScale: compression,
    });
    this.skirtPart.ctrl.setPoseHint(pose.bodyYaw * 0.96, 0); this.skirtPart.ctrl.setPerspWarp(vxBody, 0, 0.16); setFX(this.skirtPart, breathInflate, 1, vxBody * 0.20);

    this.spineGroup.position.copy(this.stage.artToStage(WAIST.x, WAIST.y, 3));
    this.spineGroup.rotation.set(0, pose.bodyYaw, -pose.torsoLean);
    this.bodiceScaleGroup.scale.set(pose.breathScaleX, pose.breathScaleY, 1);
    this.bodicePart.setPose(0, 0, 0, 40); this.bodicePart.ctrl.setPoseHint(pose.bodyYaw, 0);
    this.bodicePart.ctrl.setPerspWarp(vxBody, 0, 0.15); setFX(this.bodicePart, breathInflate, 1, vxBody * 0.20);
    const hairOccS = clamp(0.38 - pose.hairFloat * 0.12, 0.16, 0.44);
    this.bodicePart.ctrl.setOccluders([
      [0.5 + vxHead * 0.08, 0.90 - vyHead * 0.08, 0.24, 0.14],
      [0.14 + clamp(pose.hairMid.left * 0.004 - vxHead * 0.04, -0.08, 0.08), 0.72, 0.16, 0.24],
      [0.86 + clamp(pose.hairMid.right * 0.004 - vxHead * 0.04, -0.08, 0.08), 0.72, 0.16, 0.24],
    ], [clamp(0.52 + Math.max(0, pose.headPitch) * 0.72, 0.34, 0.72), hairOccS, hairOccS, 0]);
    this.watchGroup.rotation.set(0, 0, -pose.watchSwing);
    this.watchPart.setPose(0, 0, 0, 46); this.watchPart.ctrl.setPoseHint(pose.bodyYaw, 0); setFX(this.watchPart, 0);

    const cy = Math.cos(pose.bodyYaw), sy = Math.sin(pose.bodyYaw), cl = Math.cos(pose.torsoLean), sl = Math.sin(pose.torsoLean);
    const spinePoint2d = (artX: number, artY: number) => {
      const lx = (artX - WAIST.x) * pose.breathScaleX, ly = (WAIST.y - artY) * pose.breathScaleY;
      const x1 = lx * cl + ly * sl, y1 = -lx * sl + ly * cl;
      return { x: WAIST.x + x1 * cy, y: WAIST.y - y1, z: 3 - x1 * sy };
    };

    this.updateFaceDecal(atlas, pose, vxHead, vyHead, lightShiftX + vxHead * 0.24);
    const neckLive = spinePoint2d(NECK.x, NECK.y);
    this.headGroup.position.copy(this.stage.artToStage(neckLive.x + clamp(pose.face.gazeX * 0.25, -1.4, 1.4), neckLive.y + clamp(pose.headOffsetY * 0.25, -2.5, 3.0), neckLive.z + 1 + pose.headPitch * 4));
    this.headGroup.rotation.set(pose.headPitch, pose.headYaw, -clamp(pose.headRoll, -0.15, 0.15));
    this.headGroup.scale.set(pose.headScaleX, pose.headScaleY, 1);
    const time = pose.now * 0.001, floatScale = clamp(1 - pose.hairFloat * 0.14, 0.88, 1.12);
    for (const side of SIDES) {
      const sign = side === 'left' ? -1 : 1, recede = Math.max(0, sign * vxHead);
      const isNearHair = vxHead >= 0 ? side === 'left' : side === 'right';
      const midShift = pose.hairMid[side], tipShift = pose.hairTip[side];
      this.outerHair[side].mesh.position.set(this.hairBase.outer[side].x - vxHead * 11.5, this.hairBase.outer[side].y + vyHead * 2.4, -14);
      this.outerHair[side].setPose(0, 0, 0, isNearHair ? 36 : 20, {
        midShift, tipShift, waveAmp: 2.8 + Math.abs(tipShift) * 0.15, wavePhase: time * 3.1 + (side === 'left' ? 0 : 1.3),
        flare: clamp(Math.abs(tipShift) * 0.004 + pose.hairFloat * 0.08, 0, 0.15), lengthScale: floatScale, depthShade: clamp(0.12 + recede * 0.66, 0, 0.76),
      });
      this.outerHair[side].ctrl.setPoseHint(pose.headYaw, pose.headPitch); this.outerHair[side].ctrl.setPerspWarp(vxHead, vyHead, 0.17); setFX(this.outerHair[side], breathInflate, 1, vxHead * 0.24);
      this.innerHair[side].mesh.position.set(this.hairBase.inner[side].x - vxHead * 5.2, this.hairBase.inner[side].y + vyHead * 1.3, -7);
      this.innerHair[side].setPose(0, 0, 0, 34, {
        midShift: midShift * 0.55, tipShift: tipShift * 0.45, waveAmp: 1.5, wavePhase: time * 3.1 + (side === 'left' ? 0.4 : 1.7),
        lengthScale: clamp(1 - pose.hairFloat * 0.08, 0.92, 1.08), depthShade: clamp(0.08 + recede * 0.48, 0, 0.56),
      });
      this.innerHair[side].ctrl.setPoseHint(pose.headYaw, pose.headPitch); setFX(this.innerHair[side], 0, 0.8, vxHead * 0.24);
    }
    this.headPart.setPose(0, 0, 0, 52); this.headPart.ctrl.setPoseHint(pose.headYaw, pose.headPitch);
    this.headPart.ctrl.setPerspWarp(vxHead, vyHead, 0.21, -vyHead * 0.08); setFX(this.headPart, breathInflate, 1, vxHead * 0.24);

    // Branch-free rigid-width 2-bone DQ chiffon sleeves (scale === 1.0, zero twitch) + cuff-locked palm
    for (const side of SIDES) {
      const hand = pose.hands[side], rest = ROSEWATCH_ARM_REST[side];
      const farShade = clamp((side === 'right' ? pose.bodyYaw : -pose.bodyYaw) * 0.85, 0, 0.22);
      const shLive = spinePoint2d(rest.shoulder.x, rest.shoulder.y);
      const rawRoot = project(hand.arm.root), rawEl = project(hand.arm.joint), rawWr = project(hand.arm.end);
      const dxSh = shLive.x - rawRoot.x, dySh = shLive.y - rawRoot.y;
      const root2d = { x: shLive.x, y: shLive.y };
      const elbow2d = { x: rawEl.x + dxSh * (1 - hand.reach * 0.35), y: rawEl.y + dySh * (1 - hand.reach * 0.35) };
      const wrist2d = { x: rawWr.x + dxSh * (1 - hand.reach), y: rawWr.y + dySh * (1 - hand.reach) };
      const zArm = clamp((hand.arm.joint.z + hand.arm.end.z) * 0.25, -12, 20);

      let liveWrist = wrist2d, safeHeading = hand.heading;
      const sleeve = this.sleeves[side];
      if (sleeve) {
        const step = stepContinuousRigidArm(rest, root2d, elbow2d, wrist2d, hand.heading, sleeve.armState);
        Object.assign(sleeve.poses[0], { rot: step.upperRot, tx: root2d.x - rest.shoulder.x, ty: root2d.y - rest.shoulder.y, scale: 1, z: zArm * FLAT.z });
        Object.assign(sleeve.poses[1], { rot: step.lowerRot, tx: step.lowerTx, ty: step.lowerTy, scale: 1, z: 0 });
        sleeve.skinned.syncBones(sleeve.poses, ART_CENTER, this.stage.artMidY, this.stage.focalLength, 0, 0, hand.overDesk, hand.overDesk, farShade);
        sleeve.skinned.setLightingFX(0, lightShiftX + vxBody * 0.20, lightShiftY, deskBounce * 0.95, vxBody * 0.45, 0);
        const liveEl = sleeve.skinned.transformPointByBone(0, rest.elbow.x, rest.elbow.y);
        liveWrist = sleeve.skinned.transformPointByBone(1, rest.wrist.x, rest.wrist.y);
        safeHeading = step.safeHeadingFromFore(angle2d(liveEl, liveWrist));
      }

      const palmSlot = this.palms[side], targetRoot = hand.overDesk ? this.stage.fgRoot : this.stage.bodyRoot;
      if (palmSlot.holder.parent !== targetRoot) targetRoot.add(palmSlot.holder);
      const activeKind = hand.palmBlend >= 0.5 ? hand.palm : hand.previousPalm;
      this.updatePalmSlot(palmSlot, side, activeKind, hand, pose, zArm + 1, hand.overDesk ? 14 : 56, farShade * 0.5, liveWrist, safeHeading);
      setFX(palmSlot.part, 0);
    }

    this.syncedFrame = true;
    return this.stage.renderPass(renderer, ctx, false, layout.logicalW, logicalH);
  }

  /** Renders over-desk sleeve forearms & palms (`fgScene`) directly onto logical `ctx`. */
  public renderForeground(renderer: THREE.WebGLRenderer, ctx: CanvasRenderingContext2D, layout: DaFeiYuLayout): boolean {
    return this.syncedFrame && this.stage.renderPass(renderer, ctx, true, layout.logicalW, this.resolveLogicalH(layout));
  }

  /** Disposes owned GPU geometries, shaders, sleeves, face decal, and private textures (never shared WeakMap/neutral caches). */
  public dispose(): void {
    for (const part of this.allParts) part.dispose();
    this.allParts.length = 0;
    for (const side of SIDES) {
      const s = this.sleeves[side];
      if (s) {
        const c = s.tex.image as HTMLCanvasElement | undefined;
        s.skinned.dispose(); s.tex.dispose(); disposePrivateVol(s.volTex); if (c && 'width' in c) c.width = c.height = 1; this.sleeves[side] = null;
      }
    }
    disposePrivateVol(this.headVolTex); this.headVolTex = null;
    this.faceDecal.dispose(); this.placeholderTex.dispose();
    this.atlasTex?.dispose(); this.hairTex.left?.dispose(); this.hairTex.right?.dispose();
    this.atlasTex = this.atlasImg = null;
    this.hairTex = { left: null, right: null }; this.hairImgs = { left: null, right: null };
    this.syncedFrame = false;
  }
}

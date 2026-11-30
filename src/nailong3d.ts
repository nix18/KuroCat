import * as THREE from 'three';
import { nailongParts } from './nailongParts';
import type { BodyMotion } from './rosewatchMotion';
import { project, type Side } from './rosewatchRig';
import { Spring1D } from './springPhysics';
import {
  ArtSpritePart3D,
  createSpriteTexture,
  FaceCanvasDecal,
  PlushArmTube3D,
  RELIEF_KIND,
  StandingArtMeshStage,
  type ReliefKind,
} from './standingArtMesh3d';
import {
  buildNailongNeckShieldCanvas,
  buildNailongSleeveCuffCanvas,
  paintNailongFaceDecal,
} from './standingFaceDecal2d';

const ART_CENTER = 250;
const ART_TOP = 8;
const ART_SCALE = 0.77;
const NECK_PIVOT = { x: 250, y: 224, z: 0 } as const;
const TORSO_PIVOT = { x: 250, y: 344, z: 0 } as const;
const TORSO_DEPTH = 38;
const HAT_PIVOT = { x: 252, y: 126 } as const;
const FEATHER_PIN = { x: 294, y: 68 } as const;
const WATCH_PIN = { x: 298, y: 94 } as const;
const TAIL_PIN = { x: 310, y: 342, z: -18 } as const;
const BOWTIE_PIN = { x: 250, y: 264, z: 34 } as const;
const SLEEVE_SOCKET = { left: { x: 148.0, y: 281.5 }, right: { x: 351.7, y: 281.5 } } as const;
const SLEEVE_MOUTH = { left: { x: 135.0, y: 290.0 }, right: { x: 364.7, y: 290.0 } } as const;
const RIM_COLOR = '#ffe694';
const SHADOW_TINT = '#7a4e18';
const HAT_SHADOW_TINT = '#232d4b';

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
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
  dt: number;
  now: number;
  logicalW: number;
  logicalH: number;
  bodyShiftX: number;
  bodyShiftY: number;
  motion: BodyMotion;
  gazeX: number;
  gazeY: number;
  idleSway: number;
  breath: number;
  squashValue: number;
  headTilt: number;
  headNod: number;
  bowed: number;
  privacyBow: number;
  privacyMode: boolean;
  dragLift: number;
  working: number;
  shy: number;
  huff: number;
  cheering: number;
  openLaugh: number;
  surprisedFace: number;
  startled: number;
  yawn: number;
  eyeClosure: number;
  petAmount: number;
  sparkleLagX: number;
  sparkleLagY: number;
  hatLift: number;
  hatTilt: number;
  featherTarget: number;
  watchAngle: number;
  bowtieWave: number;
  tailAngle: number;
  arms: { left: NailongArmPoseInput; right: NailongArmPoseInput };
}

function toCanvasTex(c: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  return tex;
}

/**
 * Boutique Velveteen Plush 3D Curved ArtMesh Stage for Mad Hatter Nailong (奶龙·疯帽子).
 * Renders spherical belly/snout relief, cylindrical top hat with radial parallax,
 * collar-locked neck cylinder, 3D sleeve cuff sockets, and twist-free plush tube arms.
 */
export class NailongStage3D {
  private readonly stage = new StandingArtMeshStage(ART_CENTER, ART_TOP, ART_SCALE);
  private readonly atlas: HTMLImageElement;
  private readonly atlasTex: THREE.Texture;
  private readonly neckTex: THREE.CanvasTexture;
  private readonly cuffTex: { left: THREE.CanvasTexture; right: THREE.CanvasTexture };
  private readonly faceDecal = new FaceCanvasDecal(nailongParts.head[2], nailongParts.head[3]);

  private readonly pelvisGroup = new THREE.Group();
  private readonly hipGroups = { left: new THREE.Group(), right: new THREE.Group() };
  private readonly torsoRigGroup = new THREE.Group();
  private readonly torsoScaleGroup = new THREE.Group();
  private readonly fgTorsoRigGroup = new THREE.Group();
  private readonly fgTorsoScaleGroup = new THREE.Group();
  private readonly tailPivotGroup = new THREE.Group();
  private readonly bowtieGroup = new THREE.Group();
  private readonly headGroup = new THREE.Group();
  private readonly hatGroup = new THREE.Group();
  private readonly featherPivotGroup = new THREE.Group();
  private readonly watchPivotGroup = new THREE.Group();

  private readonly legLeft: ArtSpritePart3D;
  private readonly legRight: ArtSpritePart3D;
  private readonly tail: ArtSpritePart3D;
  private readonly neckBridge: ArtSpritePart3D;
  private readonly torso: ArtSpritePart3D;
  private readonly cuffs: { left: ArtSpritePart3D; right: ArtSpritePart3D };
  private readonly bowtie: ArtSpritePart3D;
  private readonly head: ArtSpritePart3D;
  private readonly hat: ArtSpritePart3D;
  private readonly feather: ArtSpritePart3D;
  private readonly watch: ArtSpritePart3D;
  private readonly arms3d: { left: PlushArmTube3D; right: PlushArmTube3D };
  private readonly allParts: ArtSpritePart3D[];

  private readonly featherMidSpring = new Spring1D(0);
  private readonly featherTipSpring = new Spring1D(0);
  private readonly armStart = new THREE.Vector3();
  private readonly armExit = new THREE.Vector3();
  private readonly armCtrl = new THREE.Vector3();
  private readonly armEnd = new THREE.Vector3();
  private hasForegroundArms = false;

  constructor(atlas: HTMLImageElement) {
    this.atlas = atlas;
    this.atlasTex = createSpriteTexture(atlas);
    this.neckTex = toCanvasTex(buildNailongNeckShieldCanvas());
    this.cuffTex = {
      left: toCanvasTex(buildNailongSleeveCuffCanvas(atlas, 'left')),
      right: toCanvasTex(buildNailongSleeveCuffCanvas(atlas, 'right')),
    };
    const texW = atlas.naturalWidth, texH = atlas.naturalHeight;

    const makePart = (
      name: keyof typeof nailongParts, segX: number, segY: number,
      reliefKind: ReliefKind, reliefDepth: number, shadowTint = SHADOW_TINT,
    ): ArtSpritePart3D => {
      const [sx, sy, sw, sh] = nailongParts[name];
      const p = new ArtSpritePart3D({
        map: this.atlasTex, segX, segY, reliefKind, reliefDepth,
        halfSize: [sw * 0.25, sh * 0.25], rimColor: RIM_COLOR, shadowTint,
      });
      p.ctrl.setAtlasRegion(sx, sy, sw, sh, texW, texH);
      return p;
    };

    const legLw = nailongParts.leg[2] * 0.5, legLh = nailongParts.leg[3] * 0.5;
    this.legLeft = makePart('leg', 10, 14, RELIEF_KIND.RIBBON_LIMB, 12);
    this.legRight = makePart('leg', 10, 14, RELIEF_KIND.RIBBON_LIMB, 12);
    this.legLeft.setArtRect(-legLw * 0.5, -12, legLw, legLh, 0, 0, 0);
    this.legRight.setArtRect(-legLw * 0.5, -12, legLw, legLh, 0, 0, 0);
    this.legLeft.ctrl.setDeform({ mirrorU: true });

    this.tail = makePart('tail', 12, 10, RELIEF_KIND.RIBBON_LIMB, 14);
    this.neckBridge = new ArtSpritePart3D({
      map: this.neckTex, segX: 12, segY: 10, reliefKind: RELIEF_KIND.ELLIPSOID,
      reliefDepth: 26, halfSize: [64, 28], rimColor: RIM_COLOR, shadowTint: SHADOW_TINT,
    });
    this.torso = makePart('torso', 20, 20, RELIEF_KIND.ELLIPSOID, TORSO_DEPTH);

    const [, , tsw, tsh, tax, tay] = nailongParts.torso;
    const makeCuff = (side: Side): ArtSpritePart3D => {
      const c = new ArtSpritePart3D({
        map: this.cuffTex[side], segX: 20, segY: 20, reliefKind: RELIEF_KIND.ELLIPSOID,
        reliefDepth: TORSO_DEPTH, halfSize: [tsw * 0.25, tsh * 0.25], rimColor: RIM_COLOR, shadowTint: SHADOW_TINT,
      });
      c.ctrl.material.depthTest = false;
      c.ctrl.material.depthWrite = false;
      c.setArtRect(tax, tay, tsw * 0.5, tsh * 0.5, TORSO_PIVOT.x, TORSO_PIVOT.y, 0);
      return c;
    };
    this.cuffs = { left: makeCuff('left'), right: makeCuff('right') };
    this.bowtie = makePart('bowtie', 12, 10, RELIEF_KIND.ELLIPSOID, 12);

    const [, , hw, hh, hx, hy] = nailongParts.head;
    this.head = new ArtSpritePart3D({
      map: this.faceDecal.texture, segX: 20, segY: 20, reliefKind: RELIEF_KIND.HEAD_SNOUT,
      reliefDepth: 26, snoutDepth: 18, snoutCenterY: 0.56, halfSize: [hw * 0.25, hh * 0.25],
      rimColor: RIM_COLOR, shadowTint: SHADOW_TINT,
    });
    this.head.setArtRect(hx, hy, hw * 0.5, hh * 0.5, NECK_PIVOT.x, NECK_PIVOT.y, 0);

    this.hat = makePart('hat', 16, 16, RELIEF_KIND.CYLINDER_HAT, 28, HAT_SHADOW_TINT);
    this.feather = makePart('feather', 10, 14, RELIEF_KIND.RIBBON_LIMB, 6);
    this.watch = makePart('watch', 10, 12, RELIEF_KIND.ELLIPSOID, 9);

    const place = (part: ArtSpritePart3D, name: keyof typeof nailongParts, ox: number, oy: number): void => {
      const [, , sw, sh, ax, ay] = nailongParts[name];
      part.setArtRect(ax, ay, sw * 0.5, sh * 0.5, ox, oy, 0);
    };
    place(this.tail, 'tail', TAIL_PIN.x, TAIL_PIN.y);
    this.neckBridge.setArtRect(186, 208, 128, 56, TORSO_PIVOT.x, TORSO_PIVOT.y, 0);
    place(this.torso, 'torso', TORSO_PIVOT.x, TORSO_PIVOT.y);
    place(this.bowtie, 'bowtie', BOWTIE_PIN.x, BOWTIE_PIN.y);
    place(this.hat, 'hat', HAT_PIVOT.x, HAT_PIVOT.y);
    place(this.feather, 'feather', FEATHER_PIN.x, FEATHER_PIN.y);
    place(this.watch, 'watch', WATCH_PIN.x, WATCH_PIN.y);

    for (const side of ['left', 'right'] as const) {
      this.hipGroups[side].rotation.order = 'YXZ';
      this.hipGroups[side].add(side === 'left' ? this.legLeft.mesh : this.legRight.mesh);
      this.pelvisGroup.add(this.hipGroups[side]);
    }
    this.tailPivotGroup.add(this.tail.mesh);
    this.bowtieGroup.add(this.bowtie.mesh);
    this.torsoScaleGroup.add(this.neckBridge.mesh, this.torso.mesh, this.cuffs.left.mesh, this.cuffs.right.mesh);
    this.torsoRigGroup.rotation.order = 'YXZ';
    this.torsoRigGroup.add(this.tailPivotGroup, this.torsoScaleGroup, this.bowtieGroup);

    this.fgTorsoRigGroup.rotation.order = 'YXZ';
    this.fgTorsoRigGroup.add(this.fgTorsoScaleGroup);
    this.stage.fgRoot.add(this.fgTorsoRigGroup);

    this.featherPivotGroup.add(this.feather.mesh);
    this.watchPivotGroup.add(this.watch.mesh);
    this.hatGroup.add(this.featherPivotGroup, this.hat.mesh, this.watchPivotGroup);
    this.headGroup.rotation.order = 'YXZ';
    this.headGroup.add(this.head.mesh, this.hatGroup);

    this.arms3d = { left: new PlushArmTube3D(), right: new PlushArmTube3D() };
    for (const side of ['left', 'right'] as const) {
      this.arms3d[side].group.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh && mesh.material instanceof THREE.ShaderMaterial) {
          mesh.material.uniforms.uShadowTint?.value.set(SHADOW_TINT);
        }
      });
      this.stage.bodyRoot.add(this.arms3d[side].group);
    }

    this.stage.bodyRoot.add(this.pelvisGroup, this.torsoRigGroup, this.headGroup);
    this.allParts = [
      this.legLeft, this.legRight, this.tail, this.neckBridge, this.torso,
      this.cuffs.left, this.cuffs.right, this.bowtie, this.head, this.hat, this.feather, this.watch,
    ];
  }

  private sampleTorsoWorld(
    ax: number, ay: number, extraZ: number, focal: number, midY: number,
    sx: number, sy: number, sz: number, cyaw: number, syaw: number, cl: number, sl: number,
    out: THREE.Vector3,
  ): void {
    const [, , tsw, tsh, tax, tay] = nailongParts.torso;
    const hw = tsw * 0.25, hh = tsh * 0.25, cx = tax + hw, cy = tay + hh;
    const u = clamp((ax - cx) / hw, -1, 1), v = clamp((ay - tay) / (tsh * 0.5), 0, 1);
    const surfZ = TORSO_DEPTH * Math.sqrt(Math.max(0, 1 - 0.84 * u * u)) * (0.4 + 0.6 * Math.sin(Math.PI * v));
    const rest = (focal - surfZ) / focal;
    const px = ((cx - TORSO_PIVOT.x) + (ax - cx) * rest) * sx;
    const py = ((TORSO_PIVOT.y - cy) + (cy - ay) * rest) * sy;
    const pz = (surfZ + extraZ) * sz;
    const x1 = px * cl + py * sl, y1 = -px * sl + py * cl;
    out.set(x1 * cyaw + pz * syaw, y1 + (midY - TORSO_PIVOT.y), -x1 * syaw + pz * cyaw);
  }

  /** Synchronizes 3D curved mesh transforms, springs, conformal face decal, and plush tube arms. */
  public syncPose(p: NailongPoseInput): void {
    this.stage.syncViewport(p.logicalW, p.logicalH, p.bodyShiftX, p.bodyShiftY);
    const focal = this.stage.focalLength, midY = this.stage.artMidY;
    for (const part of this.allParts) part.ctrl.material.uniforms.uFocal.value = focal;

    const bodyYaw = Math.tanh((p.motion.yaw * 0.92 + p.gazeX * 0.032 + p.idleSway * 0.035) / 0.42) * 0.42;
    const headYaw = Math.tanh((bodyYaw * 1.06 + p.gazeX * 0.048 - p.shy * 0.12 + p.huff * 0.09) / 0.45) * 0.45;
    const headPitch = clamp(p.gazeY * 0.042 + p.headNod * 0.011 + p.bowed * 0.22 + p.privacyBow * 0.18, -0.2, 0.26);
    const lean = p.motion.lean * 0.65 + p.idleSway * 0.022 + p.gazeX * 0.003;
    const headRoll = lean + clamp(p.headTilt, -0.14, 0.14);

    const squash = clamp(p.squashValue * 0.075, -0.09, 0.11);
    const sx = 1 + squash + p.breath * 0.014;
    const sy = 1 - squash * 0.9 - p.breath * 0.01;
    const sz = 1 + squash * 0.06;

    // 1) Independent grounded pelvis legs (decoupled from torso lean & squash)
    this.pelvisGroup.position.set(0, midY - 342, 0);
    const pelvisYaw = bodyYaw * 0.45;
    const legZ = { left: 0, right: 0 };
    for (const side of ['left', 'right'] as const) {
      const left = side === 'left', sign = left ? -1 : 1;
      const projFoot = project(p.motion[side]);
      const lift = clamp((680 - projFoot.y) * 0.45, -18, 44);
      const stepX = clamp((projFoot.x - (left ? 257 : 301)) * 0.45, -26, 26);
      const footZ = clamp(p.motion[side].z * 0.88, -18, 42);
      const dragDangle = p.dragLift * Math.sin(p.now * 0.009 + (left ? 0 : 1.4)) * 0.18;
      const tapPhase = clamp((((p.now + (left ? 0 : 3200)) % 7600) - 6900) / 700, 0, 1);
      const toeTap = Math.sin(tapPhase * Math.PI) * (1 - Math.max(p.working, p.bowed)) * 6;

      const hipX = sign * 40 * Math.cos(pelvisYaw) + stepX;
      const hipY = lift * 0.65 + toeTap * 0.5;
      const hipZ = -sign * 14 * Math.sin(pelvisYaw) + footZ * 0.72;
      legZ[side] = hipZ;

      const legRoll = (left ? 0.08 : -0.08) + dragDangle + sign * lift * 0.008;
      const legPitch = clamp(-footZ * 0.009, -0.34, 0.14);
      this.hipGroups[side].position.set(hipX, hipY, hipZ);
      this.hipGroups[side].rotation.set(legPitch, pelvisYaw * 0.75, -legRoll);
      const legPart = left ? this.legLeft : this.legRight;
      legPart.setPose(0, 0, 0, 16, { mirrorU: left, tipShift: stepX * 0.24 + dragDangle * 10 });
      legPart.ctrl.setPoseHint(pelvisYaw * 0.75, legPitch);
    }
    const leftInFront = legZ.left >= legZ.right;
    this.legLeft.mesh.renderOrder = leftInFront ? 18 : 14;
    this.legRight.mesh.renderOrder = leftInFront ? 14 : 18;
    this.legLeft.ctrl.setDeform({ depthShade: leftInFront ? 0 : clamp((legZ.right - legZ.left) * 0.018, 0, 0.34) });
    this.legRight.ctrl.setDeform({ depthShade: leftInFront ? clamp((legZ.left - legZ.right) * 0.018, 0, 0.34) : 0 });

    // 2) Flexible dino tail + unified pivot-scaled torso & collar throat shield + bowtie
    this.torsoRigGroup.position.set(0, midY - TORSO_PIVOT.y, TORSO_PIVOT.z);
    this.torsoRigGroup.rotation.set(0, bodyYaw, -lean);
    this.torsoScaleGroup.scale.set(sx, sy, sz);
    this.fgTorsoRigGroup.position.copy(this.torsoRigGroup.position);
    this.fgTorsoRigGroup.rotation.copy(this.torsoRigGroup.rotation);
    this.fgTorsoScaleGroup.scale.set(sx, sy, sz);

    this.tailPivotGroup.position.set(TAIL_PIN.x - TORSO_PIVOT.x, TORSO_PIVOT.y - TAIL_PIN.y, TAIL_PIN.z);
    this.tailPivotGroup.scale.setScalar((focal - TAIL_PIN.z) / focal);
    this.tailPivotGroup.rotation.set(0, -bodyYaw * 0.16, -p.tailAngle);
    this.tail.setPose(0, 0, 0, 12, {
      midShift: p.tailAngle * 9, tipShift: p.tailAngle * 20, waveAmp: 2.2, wavePhase: p.now * 0.0058, depthShade: 0.14,
    });
    this.tail.ctrl.setPoseHint(bodyYaw, 0);

    this.neckBridge.setPose(0, 0, 0, 33);
    this.neckBridge.ctrl.setPoseHint(bodyYaw, headPitch * 0.25);
    this.torso.setPose(0, 0, 0, 35);
    this.torso.ctrl.setPoseHint(bodyYaw, headPitch * 0.25);

    const btRest = (focal - BOWTIE_PIN.z) / focal;
    this.bowtieGroup.position.set(0, (TORSO_PIVOT.y - BOWTIE_PIN.y) * sy, BOWTIE_PIN.z * sz);
    this.bowtieGroup.scale.set(btRest * (1 + p.bowtieWave * 0.1), btRest * (1 - p.bowtieWave * 0.07), 1);
    this.bowtie.setPose(0, 0, p.bowtieWave * 0.32, 48);
    this.bowtie.ctrl.setPoseHint(bodyYaw, headPitch * 0.3);

    // 3) Collar-locked spherical head + +18px snout bulge + conformal face decal
    const neckLocalY = (TORSO_PIVOT.y - NECK_PIVOT.y) * sy;
    const cyaw = Math.cos(bodyYaw), syaw = Math.sin(bodyYaw);
    const cl = Math.cos(lean), sl = Math.sin(lean);
    const nx1 = neckLocalY * sl, ny1 = neckLocalY * cl;
    const headZ = -nx1 * syaw + NECK_PIVOT.z * cyaw;
    const headFocal = Math.max(240, focal - headZ);

    this.headGroup.position.set(nx1 * cyaw + NECK_PIVOT.z * syaw, ny1 + (midY - TORSO_PIVOT.y), headZ);
    this.headGroup.rotation.set(headPitch, headYaw, -headRoll);
    this.headGroup.scale.setScalar(headFocal / focal);
    for (const hp of [this.head, this.hat, this.feather, this.watch]) hp.ctrl.material.uniforms.uFocal.value = headFocal;

    this.updateFaceDecal(p);
    this.head.setPose(0, 0, 0, 34);
    this.head.ctrl.setPoseHint(headYaw, headPitch);

    // 4) Cylindrical Mad Hatter top hat + dual-spring white feather + brass pocket watch
    this.hatGroup.position.set(HAT_PIVOT.x - NECK_PIVOT.x, NECK_PIVOT.y - HAT_PIVOT.y - p.hatLift, 0);
    this.hatGroup.rotation.set(0, 0, -p.hatTilt);
    this.hat.setPose(0, 0, 0, 54);
    this.hat.ctrl.setPoseHint(headYaw, headPitch);

    const fMid = this.featherMidSpring.step(p.featherTarget * 0.52, p.dt, 92, 8.2);
    const fTip = this.featherTipSpring.step(p.featherTarget, p.dt, 54, 5.2);
    this.featherPivotGroup.position.set(FEATHER_PIN.x - HAT_PIVOT.x, HAT_PIVOT.y - FEATHER_PIN.y, -14);
    this.featherPivotGroup.scale.setScalar((headFocal + 14) / headFocal);
    this.featherPivotGroup.rotation.set(0, 0, -(0.22 + fMid * 0.008));
    this.feather.setPose(0, 0, 0, 50, {
      midShift: fMid * 0.42, tipShift: fTip * 0.85, waveAmp: 2.1, wavePhase: p.now * 0.0046, flare: 0.04, depthShade: 0.1,
    });
    this.feather.ctrl.setPoseHint(headYaw, headPitch);

    this.watchPivotGroup.position.set(WATCH_PIN.x - HAT_PIVOT.x, HAT_PIVOT.y - WATCH_PIN.y, 18);
    this.watchPivotGroup.scale.setScalar((headFocal - 18) / headFocal);
    this.watchPivotGroup.rotation.set(0, 0, -p.watchAngle);
    this.watch.setPose(0, 0, 0, 56);
    this.watch.ctrl.setPoseHint(headYaw, headPitch);

    // 5) Flicker-free 3D cubic-Bezier plush arms emerging from 3D sleeve cuff sockets
    this.hasForegroundArms = false;
    for (const side of ['left', 'right'] as const) {
      const sign = side === 'left' ? -1 : 1;
      const armIn = p.arms[side];
      const tube = this.arms3d[side];
      const cuff = this.cuffs[side];
      const targetArmParent = armIn.overDesk ? this.stage.fgRoot : this.stage.bodyRoot;
      const targetCuffParent = armIn.overDesk ? this.fgTorsoScaleGroup : this.torsoScaleGroup;
      if (tube.group.parent !== targetArmParent) targetArmParent.add(tube.group);
      if (cuff.mesh.parent !== targetCuffParent) targetCuffParent.add(cuff.mesh);
      if (armIn.overDesk) this.hasForegroundArms = true;

      const sock = SLEEVE_SOCKET[side], mouth = SLEEVE_MOUTH[side];
      this.sampleTorsoWorld(sock.x, sock.y, -2, focal, midY, sx, sy, sz, cyaw, syaw, cl, sl, this.armStart);
      this.sampleTorsoWorld(mouth.x, mouth.y, 6, focal, midY, sx, sy, sz, cyaw, syaw, cl, sl, this.armExit);

      const rawX = armIn.tipX - ART_CENTER, rawY = midY - armIn.tipY;
      const tipZ = armIn.device ? mix(this.armExit.z + 6, armIn.depthZ, armIn.reach) : armIn.depthZ;
      const ray = armIn.device ? (focal - tipZ) / focal : 1;
      const endX = armIn.device ? (rawX + p.bodyShiftX) * ray - p.bodyShiftX : rawX;
      const endY = armIn.device ? (rawY - p.bodyShiftY) * ray + p.bodyShiftY : rawY;

      const dx = endX - this.armStart.x, dy = endY - this.armStart.y, dz = tipZ - this.armStart.z;
      const len = Math.hypot(dx, dy, dz);
      const k = len > 112 ? 112 / len : 1;
      this.armEnd.set(this.armStart.x + dx * k, this.armStart.y + dy * k, this.armStart.z + dz * k);

      this.armCtrl.set(
        mix(this.armExit.x, this.armEnd.x, 0.45) + sign * 12,
        mix(this.armExit.y, this.armEnd.y, 0.48) - 6,
        mix(this.armExit.z, this.armEnd.z, 0.55) + 10,
      );

      const order = p.privacyMode ? 62 : 58;
      const farShade = clamp((side === 'right' ? bodyYaw : -bodyYaw) * 0.42, 0, 0.16);
      cuff.setPose(0, 0, 0, order);
      cuff.ctrl.setPoseHint(bodyYaw, headPitch * 0.25);
      tube.updateCurve(this.armStart, this.armCtrl, this.armEnd, 11.8, 11.4, order, farShade, this.armExit);
    }
  }

  private updateFaceDecal(p: NailongPoseInput): void {
    const blush = Math.max(p.shy, p.petAmount * 0.75, p.cheering * 0.55, p.openLaugh * 0.45);
    const sig = `${qInt(p.gazeX, 25)}|${qInt(p.gazeY, 25)}|${qInt(p.eyeClosure, 40)}|${qInt(p.surprisedFace, 30)}|${qInt(p.cheering, 30)}|${qInt(p.openLaugh, 30)}|${qInt(p.huff, 30)}|${qInt(p.startled, 30)}|${qInt(p.yawn, 30)}|${qInt(blush, 25)}|${qInt(p.sparkleLagX, 20)}|${qInt(p.sparkleLagY, 20)}|${Math.floor(p.now * 0.018) % 24}`;
    this.faceDecal.update(sig, (ctx, w, h) => paintNailongFaceDecal(ctx, w, h, this.atlas, p));
  }

  /** Renders the background 3D character pass directly into the logical 2D canvas viewport. */
  public renderBody(renderer: THREE.WebGLRenderer, ctx: CanvasRenderingContext2D, w: number, h: number): boolean {
    return this.stage.renderPass(renderer, ctx, false, w, h);
  }

  /** Renders over-desk 3D plush arms on top of the 3D keyboard/mouse deck when active. */
  public renderForeground(renderer: THREE.WebGLRenderer, ctx: CanvasRenderingContext2D, w: number, h: number): boolean {
    return !this.hasForegroundArms || this.stage.renderPass(renderer, ctx, true, w, h);
  }

  /** Releases all WebGL geometries, shaders, and offscreen textures. */
  public dispose(): void {
    for (const part of this.allParts) part.dispose();
    this.arms3d.left.dispose();
    this.arms3d.right.dispose();
    this.faceDecal.dispose();
    this.atlasTex.dispose();
    this.neckTex.dispose();
    this.cuffTex.left.dispose();
    this.cuffTex.right.dispose();
  }
}

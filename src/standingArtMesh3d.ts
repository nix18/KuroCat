import * as THREE from 'three';
import type { SculptMaterialProfile, SculptPresetKey } from './standingContactShadow';
import {
  createStandingReliefController,
  RELIEF_KIND,
  type ReliefKind,
  type StandingReliefController,
  type StandingReliefDeformParams,
} from './standingReliefShader3d';

export { RELIEF_KIND, type ReliefKind, type StandingReliefDeformParams, type SculptMaterialProfile, type SculptPresetKey };

const CAMERA_FOV_DEG = 22;
const HALF_FOV_TAN = Math.tan(((CAMERA_FOV_DEG * 0.5) * Math.PI) / 180);

/** Configuration for an individual 2.5D curved ArtMesh part. */
export interface ArtSpritePartConfig {
  map: THREE.Texture;
  segX?: number;
  segY?: number;
  reliefKind: ReliefKind;
  reliefDepth: number;
  halfSize: [number, number];
  focalLength?: number;
  rimColor?: THREE.ColorRepresentation;
  shadowTint?: THREE.ColorRepresentation;
  rimStrength?: number;
  shadeStrength?: number;
  snoutDepth?: number;
  snoutCenterY?: number;
  volumeMap?: THREE.Texture;
  sculptPreset?: SculptPresetKey | SculptMaterialProfile;
  deskBounceColor?: THREE.ColorRepresentation;
}

/** Wraps a subdivided `THREE.Mesh` and its `StandingReliefController` for a character layer. */
export class ArtSpritePart3D {
  public readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  public readonly ctrl: StandingReliefController;
  private readonly geometry: THREE.PlaneGeometry;

  constructor(cfg: ArtSpritePartConfig) {
    this.geometry = new THREE.PlaneGeometry(1, 1, cfg.segX ?? 16, cfg.segY ?? 16);
    this.ctrl = createStandingReliefController({
      map: cfg.map, reliefKind: cfg.reliefKind, reliefDepth: cfg.reliefDepth, halfSize: cfg.halfSize,
      focalLength: cfg.focalLength, rimColor: cfg.rimColor, shadowTint: cfg.shadowTint,
      rimStrength: cfg.rimStrength, shadeStrength: cfg.shadeStrength,
      snoutDepth: cfg.snoutDepth, snoutCenterY: cfg.snoutCenterY,
      volumeMap: cfg.volumeMap, sculptPreset: cfg.sculptPreset, deskBounceColor: cfg.deskBounceColor,
    });
    this.mesh = new THREE.Mesh(this.geometry, this.ctrl.material);
    this.mesh.frustumCulled = false;
    this.mesh.rotation.order = 'YXZ';
  }

  /** Positions the mesh from a 1x art-space top-left rectangle `(artX, artY, dw, dh)` relative to `(originArtX, originArtY)`. */
  public setArtRect(artX: number, artY: number, dw: number, dh: number, originArtX: number, originArtY: number, z = 0): void {
    const halfW = dw * 0.5, halfH = dh * 0.5;
    this.ctrl.setHalfSize(halfW, halfH);
    this.mesh.position.set(artX + halfW - originArtX, originArtY - (artY + halfH), z);
  }

  /** Applies 3D orientation (`yaw` right, `pitch` down, `roll2d` clockwise) and order. */
  public setPose(yaw: number, pitch: number, roll2d: number, renderOrder: number, deform?: StandingReliefDeformParams): void {
    this.mesh.rotation.set(pitch, yaw, -roll2d);
    this.mesh.renderOrder = renderOrder;
    this.ctrl.setPoseHint(yaw, pitch);
    if (deform) this.ctrl.setDeform(deform);
  }

  public dispose(): void {
    this.geometry.dispose();
    this.ctrl.dispose();
  }
}

/** Dirty-throttled offscreen `<canvas>` + `THREE.CanvasTexture` for conformal 3D facial decals. */
export class FaceCanvasDecal {
  public readonly canvas: HTMLCanvasElement;
  public readonly texture: THREE.CanvasTexture;
  private readonly ctx: CanvasRenderingContext2D | null;
  private lastSignature = '';

  constructor(width2x: number, height2x: number) {
    this.canvas = document.createElement('canvas');
    this.canvas.width = Math.max(16, Math.ceil(width2x));
    this.canvas.height = Math.max(16, Math.ceil(height2x));
    this.ctx = this.canvas.getContext('2d');
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.generateMipmaps = false;
  }

  /** Re-renders the composite face texture only when expression state changes beyond quantization threshold. */
  public update(signature: string, paint: (ctx: CanvasRenderingContext2D, w: number, h: number) => void): void {
    if (!this.ctx || signature === this.lastSignature) return;
    this.lastSignature = signature;
    const w = this.canvas.width, h = this.canvas.height;
    this.ctx.clearRect(0, 0, w, h);
    this.ctx.save();
    paint(this.ctx, w, h);
    this.ctx.restore();
    this.texture.needsUpdate = true;
  }

  public invalidate(): void { this.lastSignature = ''; }

  public dispose(): void {
    this.texture.dispose();
    this.canvas.width = 1;
    this.canvas.height = 1;
  }
}

const PLUSH_VERT = /* glsl */ `
  varying vec3 vColor;
  varying vec3 vNormalView;
  void main() {
    vColor = color;
    vNormalView = normalize(normalMatrix * normal);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const PLUSH_FRAG = /* glsl */ `
  uniform vec3 uRimColor;
  uniform vec3 uShadowTint;
  uniform float uDepthShade;
  varying vec3 vColor;
  varying vec3 vNormalView;
  void main() {
    vec3 n = normalize(vNormalView);
    vec3 keyDir = normalize(vec3(-0.38, 0.58, 0.72));
    float halfLambert = dot(n, keyDir) * 0.5 + 0.5;
    vec3 col = vColor;
    col = mix(mix(col * uShadowTint * 1.45, col * 0.84, 0.55), min(vec3(1.0), col * 1.06 + vec3(0.03, 0.025, 0.01)), smoothstep(0.22, 0.88, halfLambert));
    float edge = 1.0 - clamp(abs(n.z), 0.0, 1.0);
    float rim = (edge > 1e-5 ? pow(edge, 2.4) : 0.0) * 0.34;
    col = mix(col, uRimColor, rim * 0.45) + uRimColor * (rim * 0.14);
    col = mix(col, uShadowTint, clamp(uDepthShade, 0.0, 1.0) * 0.24);
    gl_FragColor = vec4(col, 1.0);
    #include <colorspace_fragment>
  }
`;

/** Optional palette overrides for `PlushArmTube3D` (defaults: charcoal paw for the Mad Hatter outfit). */
export interface PlushArmTubeOptions {
  rootColor?: string;
  tipColor?: string;
  pawColor?: string;
  toeColor?: string;
}

/** Dynamic 3D tapered Bezier plush tube arm + sculpted 3-toe paw for Nailong. */
export class PlushArmTube3D {
  public readonly group = new THREE.Group();
  private readonly proxGeo = new THREE.BufferGeometry();
  private readonly distGeo = new THREE.BufferGeometry();
  private readonly rootCapGeo = new THREE.SphereGeometry(1, 12, 10);
  private readonly pawGeo = new THREE.SphereGeometry(1, 14, 12);
  private readonly toeGeo = new THREE.SphereGeometry(1, 10, 8);
  private readonly proxMat: THREE.ShaderMaterial;
  private readonly distMat: THREE.ShaderMaterial;
  private readonly pawMat: THREE.ShaderMaterial;
  private readonly proxMesh: THREE.Mesh;
  private readonly distMesh: THREE.Mesh;
  private readonly rootCapMesh: THREE.Mesh;
  private readonly pawMesh: THREE.Mesh;
  private readonly toes: THREE.Mesh[] = [];
  private readonly radialSegs = 12;
  private readonly tubularSegs = 16;
  private readonly cuffSplitSeg = 5;
  private readonly positions: Float32Array;
  private readonly normals: Float32Array;
  private readonly colors: Float32Array;
  private readonly pScratch = new THREE.Vector3();
  private readonly c1Scratch = new THREE.Vector3();
  private readonly c2Scratch = new THREE.Vector3();
  private readonly tangScratch = new THREE.Vector3();
  private readonly prevTangScratch = new THREE.Vector3();
  private readonly normScratch = new THREE.Vector3();
  private readonly binormScratch = new THREE.Vector3();
  private readonly upScratch = new THREE.Vector3();
  private readonly rotQScratch = new THREE.Quaternion();

  constructor(opts: PlushArmTubeOptions = {}) {
    const ringCount = this.tubularSegs + 1, vertCount = ringCount * this.radialSegs;
    this.positions = new Float32Array(vertCount * 3);
    this.normals = new Float32Array(vertCount * 3);
    this.colors = new Float32Array(vertCount * 3);

    const cuffGold = new THREE.Color(opts.rootColor ?? '#d89a18'), brightYellow = new THREE.Color('#f4c22d');
    const warmGold = new THREE.Color('#e6aa22'), greyTip = new THREE.Color(opts.tipColor ?? '#5c5e68'), tmp = new THREE.Color();
    for (let i = 0; i < ringCount; i++) {
      const t = i / this.tubularSegs;
      if (t < 0.24) tmp.copy(cuffGold).lerp(brightYellow, t / 0.24);
      else if (t < 0.64) tmp.copy(brightYellow).lerp(warmGold, (t - 0.24) / 0.4);
      else tmp.copy(warmGold).lerp(greyTip, (t - 0.64) / 0.36);
      for (let j = 0; j < this.radialSegs; j++) {
        const idx = (i * this.radialSegs + j) * 3;
        this.colors[idx] = tmp.r; this.colors[idx + 1] = tmp.g; this.colors[idx + 2] = tmp.b;
      }
    }

    const posAttr = new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage);
    const normAttr = new THREE.BufferAttribute(this.normals, 3).setUsage(THREE.DynamicDrawUsage);
    const colAttr = new THREE.BufferAttribute(this.colors, 3);
    const buildIndices = (r0: number, r1: number): number[] => {
      const idx: number[] = [];
      for (let i = r0; i < r1; i++) {
        for (let j = 0; j < this.radialSegs; j++) {
          const nj = (j + 1) % this.radialSegs;
          const a = i * this.radialSegs + j, b = (i + 1) * this.radialSegs + j;
          const c = (i + 1) * this.radialSegs + nj, d = i * this.radialSegs + nj;
          idx.push(a, b, d, b, c, d);
        }
      }
      return idx;
    };

    for (const [geo, r0, r1] of [[this.proxGeo, 0, this.cuffSplitSeg], [this.distGeo, this.cuffSplitSeg, this.tubularSegs]] as const) {
      geo.setAttribute('position', posAttr);
      geo.setAttribute('normal', normAttr);
      geo.setAttribute('color', colAttr);
      geo.setIndex(buildIndices(r0, r1));
    }

    const makeMat = (depthWrite: boolean) => new THREE.ShaderMaterial({
      uniforms: { uRimColor: { value: new THREE.Color('#ffe694') }, uShadowTint: { value: new THREE.Color('#6e4818') }, uDepthShade: { value: 0 } },
      vertexShader: PLUSH_VERT, fragmentShader: PLUSH_FRAG, vertexColors: true, transparent: true, depthTest: true, depthWrite,
    });

    this.proxMat = makeMat(false);
    this.distMat = makeMat(true);
    this.pawMat = makeMat(true);
    this.proxMesh = new THREE.Mesh(this.proxGeo, this.proxMat);
    this.distMesh = new THREE.Mesh(this.distGeo, this.distMat);
    this.colorizeSphere(this.rootCapGeo, opts.rootColor ?? '#d89a18');
    this.rootCapMesh = new THREE.Mesh(this.rootCapGeo, this.proxMat);
    this.colorizeSphere(this.pawGeo, opts.pawColor ?? '#5a5c66');
    this.pawMesh = new THREE.Mesh(this.pawGeo, this.pawMat);
    for (const m of [this.proxMesh, this.distMesh, this.rootCapMesh, this.pawMesh]) m.frustumCulled = false;
    this.group.add(this.proxMesh, this.distMesh, this.rootCapMesh, this.pawMesh);

    this.colorizeSphere(this.toeGeo, opts.toeColor ?? '#6a6d78');
    for (let k = 0; k < 3; k++) {
      const toe = new THREE.Mesh(this.toeGeo, this.pawMat);
      toe.frustumCulled = false;
      this.toes.push(toe);
      this.group.add(toe);
    }
  }

  private colorizeSphere(geo: THREE.BufferGeometry, hex: string): void {
    const c = new THREE.Color(hex), count = geo.attributes.position.count, arr = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
    geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  }

  /** Updates the 3D Bezier plush arm with a twist-free Parallel-Transport frame and cuff occlusion split. */
  public updateCurve(
    start: THREE.Vector3, ctrl: THREE.Vector3, end: THREE.Vector3,
    rootRadius: number, tipRadius: number, renderOrder: number, depthShade = 0, exitCtrl?: THREE.Vector3,
    proxOrder?: number,
  ): void {
    const writeDepth = depthShade <= 0.1;
    this.proxMat.uniforms.uDepthShade.value = depthShade;
    this.distMat.uniforms.uDepthShade.value = depthShade;
    this.pawMat.uniforms.uDepthShade.value = depthShade;
    this.distMat.depthWrite = writeDepth;
    this.pawMat.depthWrite = writeDepth;
    const pOrd = proxOrder ?? renderOrder - 1;
    this.rootCapMesh.renderOrder = pOrd;
    this.proxMesh.renderOrder = pOrd;
    this.distMesh.renderOrder = renderOrder + 2;
    this.pawMesh.renderOrder = renderOrder + 3;

    const c1 = exitCtrl ? this.c1Scratch.copy(exitCtrl) : this.c1Scratch.copy(start).lerp(ctrl, 2 / 3);
    const c2 = exitCtrl ? this.c2Scratch.copy(ctrl) : this.c2Scratch.copy(end).lerp(ctrl, 2 / 3);
    const p = this.pScratch, tang = this.tangScratch, prevTang = this.prevTangScratch;
    const normal = this.normScratch, binorm = this.binormScratch, upRef = this.upScratch;

    for (let i = 0; i <= this.tubularSegs; i++) {
      const t = i / this.tubularSegs;
      const inv = 1 - t;
      const b0 = inv * inv * inv;
      const b1 = 3 * inv * inv * t;
      const b2 = 3 * inv * t * t;
      const b3 = t * t * t;
      p.set(
        b0 * start.x + b1 * c1.x + b2 * c2.x + b3 * end.x,
        b0 * start.y + b1 * c1.y + b2 * c2.y + b3 * end.y,
        b0 * start.z + b1 * c1.z + b2 * c2.z + b3 * end.z,
      );
      const d0 = 3 * inv * inv;
      const d1 = 6 * inv * t;
      const d2 = 3 * t * t;
      tang.set(
        d0 * (c1.x - start.x) + d1 * (c2.x - c1.x) + d2 * (end.x - c2.x),
        d0 * (c1.y - start.y) + d1 * (c2.y - c1.y) + d2 * (end.y - c2.y),
        d0 * (c1.z - start.z) + d1 * (c2.z - c1.z) + d2 * (end.z - c2.z),
      );
      if (tang.lengthSq() < 1e-6) {
        if (i > 0) tang.copy(prevTang);
        else tang.set(0, -1, 0.2).normalize();
      } else {
        tang.normalize();
      }

      if (i === 0) {
        upRef.set(Math.abs(tang.z) > 0.94 ? 1 : 0, 0, Math.abs(tang.z) > 0.94 ? 0 : 1);
        normal.crossVectors(tang, upRef).normalize();
      } else {
        if (prevTang.dot(tang) < -0.999) {
          upRef.set(Math.abs(tang.y) < 0.9 ? 0 : 1, Math.abs(tang.y) < 0.9 ? 1 : 0, 0);
          normal.crossVectors(tang, upRef).normalize();
        } else {
          this.rotQScratch.setFromUnitVectors(prevTang, tang);
          normal.applyQuaternion(this.rotQScratch);
          normal.addScaledVector(tang, -normal.dot(tang));
          if (normal.lengthSq() < 1e-6) {
            upRef.set(Math.abs(tang.z) > 0.94 ? 1 : 0, 0, Math.abs(tang.z) > 0.94 ? 0 : 1);
            normal.crossVectors(tang, upRef);
          }
          normal.normalize();
        }
      }
      binorm.crossVectors(tang, normal).normalize();
      prevTang.copy(tang);

      const r = rootRadius + (tipRadius - rootRadius) * t;
      for (let j = 0; j < this.radialSegs; j++) {
        const theta = (j / this.radialSegs) * Math.PI * 2;
        const cos = Math.cos(theta), sin = Math.sin(theta);
        const nx = normal.x * cos + binorm.x * sin;
        const ny = normal.y * cos + binorm.y * sin;
        const nz = normal.z * cos + binorm.z * sin;
        const idx = (i * this.radialSegs + j) * 3;
        this.positions[idx] = p.x + nx * r;
        this.positions[idx + 1] = p.y + ny * r;
        this.positions[idx + 2] = p.z + nz * r * 0.92;
        this.normals[idx] = nx;
        this.normals[idx + 1] = ny;
        this.normals[idx + 2] = nz;
      }
    }

    this.proxGeo.attributes.position.needsUpdate = true;
    this.proxGeo.attributes.normal.needsUpdate = true;

    this.rootCapMesh.position.copy(start);
    this.rootCapMesh.scale.set(rootRadius * 1.02, rootRadius * 1.02, rootRadius * 0.92);

    const pawYaw = Math.atan2(tang.x, -tang.y);
    this.pawMesh.position.copy(end);
    this.pawMesh.rotation.set(0, 0, pawYaw);
    this.pawMesh.scale.set(tipRadius * 1.12, tipRadius * 1.04, tipRadius * 0.94);

    normal.set(-tang.y, tang.x, 0);
    if (normal.lengthSq() < 1e-4) normal.set(1, 0, 0);
    normal.normalize();

    for (let k = 0; k < 3; k++) {
      const spread = (k - 1) * tipRadius * 0.62;
      const forward = tipRadius * (k === 1 ? 0.92 : 0.76);
      const toe = this.toes[k];
      toe.renderOrder = renderOrder + 3;
      toe.position.set(
        end.x + tang.x * forward + normal.x * spread,
        end.y + tang.y * forward + normal.y * spread,
        end.z + tang.z * forward + tipRadius * 0.16,
      );
      toe.scale.setScalar(tipRadius * 0.36);
    }
  }

  public dispose(): void {
    this.proxGeo.dispose();
    this.distGeo.dispose();
    this.rootCapGeo.dispose();
    this.pawGeo.dispose();
    this.toeGeo.dispose();
    this.proxMat.dispose();
    this.distMat.dispose();
    this.pawMat.dispose();
  }
}

/**
 * Shared 22° perspective Three.js stage that renders a standing character's
 * curved ArtMesh hierarchy (`BodyPass` and `ForegroundPass`) through the single
 * shared offscreen `THREE.WebGLRenderer` hosted by `RosewatchDesk3D`.
 */
export class StandingArtMeshStage {
  public readonly bodyScene = new THREE.Scene();
  public readonly fgScene = new THREE.Scene();
  public readonly bodyRoot = new THREE.Group();
  public readonly fgRoot = new THREE.Group();
  public readonly camera = new THREE.PerspectiveCamera(CAMERA_FOV_DEG, 1, 10, 8000);
  public focalLength = 1600;
  public artMidY = 360;

  private readonly sizeScratch = new THREE.Vector2();
  private logicalW = 0;
  private logicalH = 0;

  constructor(
    public readonly artCenter: number,
    public readonly artTop: number,
    public readonly artScale: number,
  ) {
    this.bodyScene.add(this.bodyRoot);
    this.fgScene.add(this.fgRoot);
  }

  /** Aligns the 22° perspective camera so the `z = 0` plane maps 1:1 to 1x art coordinates. */
  public syncViewport(logicalW: number, logicalH: number, bodyShiftX: number, bodyShiftY: number): void {
    if (logicalW !== this.logicalW || logicalH !== this.logicalH) {
      this.logicalW = logicalW;
      this.logicalH = logicalH;
      const viewArtH = logicalH / this.artScale;
      this.focalLength = (viewArtH * 0.5) / HALF_FOV_TAN;
      this.artMidY = (logicalH * 0.5 - this.artTop) / this.artScale;
      this.camera.aspect = logicalW / Math.max(1, logicalH);
      this.camera.near = Math.max(20, this.focalLength * 0.15);
      this.camera.far = this.focalLength * 3.5;
      this.camera.position.set(0, 0, this.focalLength);
      this.camera.lookAt(0, 0, 0);
      this.camera.updateProjectionMatrix();
      this.camera.updateMatrixWorld();
    }
    this.bodyRoot.position.set(bodyShiftX, -bodyShiftY, 0);
    this.fgRoot.position.set(bodyShiftX, -bodyShiftY, 0);
  }

  /** Converts a 1x art-space point `(artX, artY, z)` into stage root coordinates. */
  public artToStage(artX: number, artY: number, z = 0): THREE.Vector3 {
    return new THREE.Vector3(artX - this.artCenter, this.artMidY - artY, z);
  }

  /** Renders either the background `bodyScene` or over-desk `fgScene` and blits synchronously onto `ctx`. */
  public renderPass(
    renderer: THREE.WebGLRenderer,
    ctx: CanvasRenderingContext2D,
    foreground: boolean,
    logicalW: number,
    logicalH: number,
  ): boolean {
    if (logicalW <= 0 || logicalH <= 0) return false;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.6);
    if (renderer.getPixelRatio() !== dpr) renderer.setPixelRatio(dpr);
    const canvas = renderer.domElement;
    renderer.getSize(this.sizeScratch);
    if (
      this.sizeScratch.x !== logicalW ||
      this.sizeScratch.y !== logicalH ||
      canvas.width !== Math.floor(logicalW * dpr) ||
      canvas.height !== Math.floor(logicalH * dpr)
    ) {
      renderer.setSize(logicalW, logicalH, false);
    }
    if (renderer.getRenderTarget() !== null) renderer.setRenderTarget(null);
    renderer.setViewport(0, 0, logicalW, logicalH);
    renderer.setScissorTest(false);
    renderer.setClearColor(0x000000, 0);
    renderer.autoClear = true;
    renderer.render(foreground ? this.fgScene : this.bodyScene, this.camera);
    if (canvas.width <= 0 || canvas.height <= 0) return false;
    ctx.drawImage(canvas, 0, 0, logicalW, logicalH);
    return true;
  }
}

/** Creates an sRGB `THREE.Texture` from a loaded `HTMLImageElement`. */
export function createSpriteTexture(img: HTMLImageElement): THREE.Texture {
  const tex = new THREE.Texture(img);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

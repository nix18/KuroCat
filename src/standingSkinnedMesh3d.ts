import * as THREE from 'three';
import {
  bakeGeodesicWeights,
  pruneTransparentQuads,
  ROSEWATCH_ARM_REST,
  sampleAlphaGridFromCanvas,
  solveRigidArm2D,
  stepContinuousRigidArm,
  type AlphaMaskGrid,
  type ContinuousArmState,
  type GeodesicBoneSeed,
} from './standingGeodesicWeights';

export {
  bakeGeodesicWeights,
  ROSEWATCH_ARM_REST,
  sampleAlphaGridFromCanvas,
  solveRigidArm2D,
  stepContinuousRigidArm,
  type AlphaMaskGrid,
  type ContinuousArmState,
  type GeodesicBoneSeed,
};

/** Maximum number of 2D Dual-Quaternion bones supported by the single-mesh shader. */
export const MAX_SKIN_BONES = 12;

/** Hierarchical bone rest pose in 1x art space (origin top-left, Y down). */
export interface SkinBoneRest {
  name: string;
  parent: number;
  pivotX: number;
  pivotY: number;
}

/** Per-frame local pose delta for one bone (`rot` in radians, positive = clockwise on screen). */
export interface SkinBonePose {
  rot: number;
  tx: number;
  ty: number;
  /** Uniform local scale around bone pivot (`1.0` = pure volume-preserving rigid motion). */
  scale: number;
  /** Subtle per-bone depth lift in art px (compressed by `FLAT.z`). */
  z: number;
}

/** Weight assignment function returning unnormalized bone weights (`length <= MAX_SKIN_BONES`) at `(artX, artY)`. */
export type SkinWeightSampler = (artX: number, artY: number) => readonly number[];

export interface SkinnedArtMeshConfig {
  map: THREE.Texture;
  artRect: readonly [number, number, number, number];
  segX?: number;
  segY?: number;
  bones: readonly SkinBoneRest[];
  sampleWeights: SkinWeightSampler;
  sampleFgMask?: (artX: number, artY: number) => number;
  /** Optional alpha grid to prune transparent background quads so triangles never bridge across empty gaps. */
  alphaMask?: AlphaMaskGrid;
  reliefDepth?: number;
  rimColor?: THREE.ColorRepresentation;
  shadowTint?: THREE.ColorRepresentation;
  leftSideSplit?: number;
  bodyRenderOrder?: number;
  fgRenderOrder?: number;
}

/**
 * Pure CPU reference evaluator for 2D Dual-Quaternion volume-preserving skinning (matches the GLSL
 * vertex shader bit-for-bit, used by unit tests to verify zero `cos(θ/2)` collapse).
 */
export function evalDQSkinPoint(
  px: number, py: number,
  dq0: readonly { x: number; y: number; z: number; w: number }[],
  dq1: readonly { x: number; y: number }[],
  indices: readonly number[],
  weights: readonly number[],
): { x: number; y: number; z: number } {
  let qrx = 0, qry = 0, qdx = 0, qdy = 0, avgScale = 0, avgZ = 0;
  let hasRef = false, refX = 1, refY = 0;
  for (let k = 0; k < indices.length; k++) {
    const w = weights[k];
    if (w <= 1e-4) continue;
    const dq = dq0[indices[k]], ex = dq1[indices[k]];
    if (!hasRef) { refX = dq.x; refY = dq.y; hasRef = true; }
    const sign = refX * dq.x + refY * dq.y < 0 ? -1 : 1;
    const sw = w * sign;
    qrx += dq.x * sw; qry += dq.y * sw;
    qdx += dq.z * sw; qdy += dq.w * sw;
    avgScale += ex.x * w;
    avgZ += ex.y * w;
  }
  const invLen = 1 / Math.max(1e-5, Math.hypot(qrx, qry));
  qrx *= invLen; qry *= invLen; qdx *= invLen; qdy *= invLen;
  const cosT = qrx * qrx - qry * qry;
  const sinT = 2 * qrx * qry;
  const tx = 2 * (qdx * qrx - qdy * qry);
  const ty = 2 * (qdy * qrx + qdx * qry);
  const spx = px * avgScale, spy = py * avgScale;
  return { x: cosT * spx - sinT * spy + tx, y: sinT * spx + cosT * spy + ty, z: avgZ };
}

const SKIN_VERT = /* glsl */ `
  attribute vec4 aBoneIdx;
  attribute vec4 aBoneWgt;
  attribute float aFgMask;

  uniform vec4 uArtRect;
  uniform vec2 uStageOrigin;
  uniform vec4 uBoneDQ0[${MAX_SKIN_BONES}];
  uniform vec4 uBoneDQ1[${MAX_SKIN_BONES}];
  uniform float uReliefDepth;
  uniform float uBodyYaw;
  uniform float uBodyPitch;
  uniform float uFocal;

  varying vec2 vUv;
  varying vec3 vNormal;
  varying float vFgMask;

  vec3 skinArtPointDQ(vec2 p, vec4 idx, vec4 wgt) {
    vec2 qr = vec2(0.0);
    vec2 qd = vec2(0.0);
    float avgScale = 0.0;
    float avgZ = 0.0;
    vec2 refR = vec2(1.0, 0.0);
    bool hasRef = false;
    for (int k = 0; k < 4; k++) {
      float w = k == 0 ? wgt.x : (k == 1 ? wgt.y : (k == 2 ? wgt.z : wgt.w));
      if (w <= 0.0001) continue;
      int bi = int(k == 0 ? idx.x : (k == 1 ? idx.y : (k == 2 ? idx.z : idx.w)));
      vec4 dq = uBoneDQ0[bi];
      vec4 ex = uBoneDQ1[bi];
      if (!hasRef) { refR = dq.xy; hasRef = true; }
      float sgn = dot(refR, dq.xy) < 0.0 ? -1.0 : 1.0;
      qr += dq.xy * (w * sgn);
      qd += dq.zw * (w * sgn);
      avgScale += ex.x * w;
      avgZ += ex.y * w;
    }
    float invLen = 1.0 / max(1e-5, length(qr));
    qr *= invLen;
    qd *= invLen;
    float cosT = qr.x * qr.x - qr.y * qr.y;
    float sinT = 2.0 * qr.x * qr.y;
    float tx = 2.0 * (qd.x * qr.x - qd.y * qr.y);
    float ty = 2.0 * (qd.y * qr.x + qd.x * qr.y);
    vec2 sp = p * avgScale;
    return vec3(cosT * sp.x - sinT * sp.y + tx, sinT * sp.x + cosT * sp.y + ty, avgZ);
  }

  void main() {
    vUv = uv;
    vFgMask = aFgMask;
    float artX = uArtRect.x + (position.x + 0.5) * uArtRect.z;
    float artY = uArtRect.y + (0.5 - position.y) * uArtRect.w;
    vec3 skinned = skinArtPointDQ(vec2(artX, artY), aBoneIdx, aBoneWgt);

    float nx = clamp(position.x * 2.0, -1.0, 1.0);
    float ny = clamp(position.y * 2.0, -1.0, 1.0);
    float r2 = clamp(nx * nx * 0.85 + ny * ny * 0.65, 0.0, 1.0);
    float reliefZ = uReliefDepth * sqrt(max(0.0, 1.0 - r2));

    float cx = skinned.x - uStageOrigin.x;
    float cy = uStageOrigin.y - skinned.y;
    float cz = skinned.z + reliefZ;
    float rest = (uFocal - reliefZ) / max(200.0, uFocal);
    cx *= rest;
    cy *= rest;

    float sy = sin(uBodyYaw), cyaw = cos(uBodyYaw);
    float sp = sin(uBodyPitch), cp = cos(uBodyPitch);
    float rx = cx * cyaw + cz * sy;
    float rz1 = -cx * sy + cz * cyaw;
    float ry = cy * cp - rz1 * sp;
    float rz = cy * sp + rz1 * cp;

    vNormal = normalize(vec3(nx * 0.42 + sy * 0.25, ny * 0.35 - sp * 0.2, 1.0));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(rx, ry, rz, 1.0);
  }
`;

const SKIN_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec3 uRimColor;
  uniform vec3 uShadowTint;
  uniform float uDepthShade;
  uniform float uFgOnly;
  uniform vec2 uFgActive;
  uniform float uLeftSideSplit;

  varying vec2 vUv;
  varying vec3 vNormal;
  varying float vFgMask;

  void main() {
    vec4 tex = texture2D(uMap, vUv);
    if (tex.a < 0.02) discard;
    if (uFgOnly > 0.5) {
      float sideActive = vUv.x < uLeftSideSplit ? uFgActive.x : uFgActive.y;
      float m = smoothstep(0.35, 0.85, vFgMask) * sideActive;
      if (m < 0.02) discard;
      tex.a *= m;
    }
    vec3 n = normalize(vNormal);
    vec3 keyDir = normalize(vec3(-0.32, 0.52, 0.79));
    float hl = dot(n, keyDir) * 0.5 + 0.5;
    vec3 shaded = mix(tex.rgb * mix(vec3(0.9), uShadowTint * 1.45, 0.2), min(vec3(1.0), tex.rgb * 1.03), smoothstep(0.25, 0.85, hl));
    float rim = pow(1.0 - clamp(n.z, 0.0, 1.0), 2.8) * 0.2;
    vec3 col = mix(shaded, uRimColor, rim * 0.32);
    col = mix(col, uShadowTint, clamp(uDepthShade, 0.0, 1.0) * 0.24);
    gl_FragColor = vec4(col, tex.a);
    #include <colorspace_fragment>
  }
`;

/**
 * Single-image 2.5D Dual-Quaternion (DQ) Volume-Preserving Skinned ArtMesh.
 * Supports up to 12 hierarchical bones with zero `cos(θ/2)` volume collapse at large joint angles,
 * alpha-trimmed background quad pruning (zero cross-gap webbing), and `FrontSide` fold culling.
 */
export class SkinnedArtMesh3D {
  public readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  public readonly fgMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  public readonly dq0: THREE.Vector4[];
  public readonly dq1: THREE.Vector4[];
  private readonly geometry: THREE.PlaneGeometry;
  private readonly bodyMat: THREE.ShaderMaterial;
  private readonly fgMat: THREE.ShaderMaterial;
  private readonly bones: readonly SkinBoneRest[];
  private readonly worldRot = new Float32Array(MAX_SKIN_BONES);
  private readonly worldScale = new Float32Array(MAX_SKIN_BONES);
  private readonly worldTx = new Float32Array(MAX_SKIN_BONES);
  private readonly worldTy = new Float32Array(MAX_SKIN_BONES);
  private readonly worldZ = new Float32Array(MAX_SKIN_BONES);

  constructor(cfg: SkinnedArtMeshConfig) {
    this.bones = cfg.bones;
    const segX = cfg.segX ?? 60, segY = cfg.segY ?? 68;
    this.geometry = new THREE.PlaneGeometry(1, 1, segX, segY);
    if (cfg.alphaMask) pruneTransparentQuads(this.geometry, segX, segY, cfg.alphaMask);

    const pos = this.geometry.attributes.position;
    const vCount = pos.count;
    const boneIdx = new Float32Array(vCount * 4);
    const boneWgt = new Float32Array(vCount * 4);
    const fgMask = new Float32Array(vCount);
    const [ax, ay, aw, ah] = cfg.artRect;

    for (let i = 0; i < vCount; i++) {
      const artX = ax + (pos.getX(i) + 0.5) * aw;
      const artY = ay + (0.5 - pos.getY(i)) * ah;
      const raw = cfg.sampleWeights(artX, artY);
      const pairs: Array<[number, number]> = [];
      for (let b = 0; b < Math.min(raw.length, MAX_SKIN_BONES); b++) {
        if (raw[b] > 1e-4) pairs.push([b, raw[b]]);
      }
      if (pairs.length === 0) pairs.push([0, 1]);
      pairs.sort((a, b) => b[1] - a[1]);
      const top = pairs.slice(0, 4);
      let sum = 0;
      for (const [, w] of top) sum += w;
      if (sum <= 1e-6) sum = 1;
      for (let k = 0; k < 4; k++) {
        boneIdx[i * 4 + k] = k < top.length ? top[k][0] : 0;
        boneWgt[i * 4 + k] = k < top.length ? top[k][1] / sum : 0;
      }
      fgMask[i] = cfg.sampleFgMask ? cfg.sampleFgMask(artX, artY) : 0;
    }

    this.geometry.setAttribute('aBoneIdx', new THREE.BufferAttribute(boneIdx, 4));
    this.geometry.setAttribute('aBoneWgt', new THREE.BufferAttribute(boneWgt, 4));
    this.geometry.setAttribute('aFgMask', new THREE.BufferAttribute(fgMask, 1));

    this.dq0 = Array.from({ length: MAX_SKIN_BONES }, () => new THREE.Vector4(1, 0, 0, 0));
    this.dq1 = Array.from({ length: MAX_SKIN_BONES }, () => new THREE.Vector4(1, 0, 0, 0));

    const makeMat = (fgOnly: number) => new THREE.ShaderMaterial({
      vertexShader: SKIN_VERT,
      fragmentShader: SKIN_FRAG,
      uniforms: {
        uMap: { value: cfg.map },
        uArtRect: { value: new THREE.Vector4(ax, ay, aw, ah) },
        uStageOrigin: { value: new THREE.Vector2(ax + aw * 0.5, ay + ah * 0.5) },
        uBoneDQ0: { value: this.dq0 },
        uBoneDQ1: { value: this.dq1 },
        uReliefDepth: { value: cfg.reliefDepth ?? 14 },
        uBodyYaw: { value: 0 },
        uBodyPitch: { value: 0 },
        uFocal: { value: 1600 },
        uRimColor: { value: new THREE.Color(cfg.rimColor ?? '#ffe694') },
        uShadowTint: { value: new THREE.Color(cfg.shadowTint ?? '#7a4e18') },
        uDepthShade: { value: 0 },
        uFgOnly: { value: fgOnly },
        uFgActive: { value: new THREE.Vector2(0, 0) },
        uLeftSideSplit: { value: cfg.leftSideSplit ?? 0.5 },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: THREE.FrontSide,
    });

    this.bodyMat = makeMat(0);
    this.fgMat = makeMat(1);
    this.mesh = new THREE.Mesh(this.geometry, this.bodyMat);
    this.fgMesh = new THREE.Mesh(this.geometry, this.fgMat);
    this.mesh.frustumCulled = false;
    this.fgMesh.frustumCulled = false;
    this.mesh.renderOrder = cfg.bodyRenderOrder ?? 35;
    this.fgMesh.renderOrder = cfg.fgRenderOrder ?? 60;
  }

  /** Solves hierarchical 2D Dual-Quaternion world transforms for all bones and updates shader uniforms. */
  public syncBones(
    poses: readonly SkinBonePose[],
    stageCenterX: number,
    stageMidY: number,
    focal: number,
    bodyYaw: number,
    bodyPitch: number,
    leftOverDesk: boolean,
    rightOverDesk: boolean,
    depthShade = 0,
  ): void {
    const n = Math.min(this.bones.length, poses.length, MAX_SKIN_BONES);
    for (let i = 0; i < n; i++) {
      const b = this.bones[i], p = poses[i];
      const lc = Math.cos(p.rot), ls = Math.sin(p.rot);
      const ltx = b.pivotX + p.tx - p.scale * (lc * b.pivotX - ls * b.pivotY);
      const lty = b.pivotY + p.ty - p.scale * (ls * b.pivotX + lc * b.pivotY);

      let wRot = p.rot, wScale = p.scale, wTx = ltx, wTy = lty, wZ = p.z;
      if (b.parent >= 0 && b.parent < i) {
        const pr = this.worldRot[b.parent], ps = this.worldScale[b.parent];
        const pc = Math.cos(pr), psin = Math.sin(pr);
        wRot = pr + p.rot;
        wScale = ps * p.scale;
        wTx = ps * (pc * ltx - psin * lty) + this.worldTx[b.parent];
        wTy = ps * (psin * ltx + pc * lty) + this.worldTy[b.parent];
        wZ = this.worldZ[b.parent] + p.z;
      }

      this.worldRot[i] = wRot;
      this.worldScale[i] = wScale;
      this.worldTx[i] = wTx;
      this.worldTy[i] = wTy;
      this.worldZ[i] = wZ;

      const half = wRot * 0.5;
      const qrX = Math.cos(half), qrY = Math.sin(half);
      const qdX = 0.5 * (wTx * qrX + wTy * qrY);
      const qdY = 0.5 * (wTy * qrX - wTx * qrY);
      this.dq0[i].set(qrX, qrY, qdX, qdY);
      this.dq1[i].set(wScale, wZ, 0, 0);
    }

    for (const mat of [this.bodyMat, this.fgMat]) {
      mat.uniforms.uStageOrigin.value.set(stageCenterX, stageMidY);
      mat.uniforms.uFocal.value = focal;
      mat.uniforms.uBodyYaw.value = bodyYaw;
      mat.uniforms.uBodyPitch.value = bodyPitch;
      mat.uniforms.uDepthShade.value = depthShade;
      mat.uniforms.uFgActive.value.set(leftOverDesk ? 1 : 0, rightOverDesk ? 1 : 0);
    }
  }

  /** Evaluates the current skinned art-space position of any rest point under bone `boneIdx`. */
  public transformPointByBone(boneIdx: number, artX: number, artY: number): { x: number; y: number } {
    const i = Math.max(0, Math.min(boneIdx, MAX_SKIN_BONES - 1));
    const c = Math.cos(this.worldRot[i]), s = Math.sin(this.worldRot[i]), sc = this.worldScale[i];
    return {
      x: sc * (c * artX - s * artY) + this.worldTx[i],
      y: sc * (s * artX + c * artY) + this.worldTy[i],
    };
  }

  public dispose(): void {
    this.geometry.dispose();
    this.bodyMat.dispose();
    this.fgMat.dispose();
  }
}

import * as THREE from 'three';

/** Maximum number of 2D/2.5D linear-blend-skinning bones supported by the single-mesh shader. */
export const MAX_SKIN_BONES = 8;

/**
 * Bone definition in 1x art space (origin top-left, Y down) for single-image skeletal rigging.
 * Every bone rotates in-plane around `pivot`, translates by `(tx, ty)`, scales along its own axis,
 * and inherits its parent's transform (`parent = -1` for root).
 */
export interface SkinBoneRest {
  name: string;
  parent: number;
  pivotX: number;
  pivotY: number;
  /** Optional unit tip direction in art space (Y down) for stretch/capsule weighting. */
  tipX?: number;
  tipY?: number;
}

/** Per-frame local pose delta for one bone (angles in radians; positive `rot` = clockwise on screen). */
export interface SkinBonePose {
  rot: number;
  tx: number;
  ty: number;
  scaleX: number;
  scaleY: number;
  /** Subtle per-bone depth lift in art px (compressed by FLAT.z). */
  z: number;
}

/** Weight assignment function returning unnormalized bone weights (`length <= MAX_SKIN_BONES`) at `(artX, artY)`. */
export type SkinWeightSampler = (artX: number, artY: number) => readonly number[];

export interface SkinnedArtMeshConfig {
  map: THREE.Texture;
  /** 1x art-space bounding rect `[ax, ay, width, height]` covered by the full texture. */
  artRect: readonly [number, number, number, number];
  /** Stage reference origin `(artCenter, artMidY)` for positioning. */
  segX?: number;
  segY?: number;
  bones: readonly SkinBoneRest[];
  sampleWeights: SkinWeightSampler;
  /** Optional foreground-pass mask weight `[0..1]` per vertex (e.g. paw tips over the keyboard). */
  sampleFgMask?: (artX: number, artY: number) => number;
  reliefDepth?: number;
  rimColor?: THREE.ColorRepresentation;
  shadowTint?: THREE.ColorRepresentation;
}

const SKIN_VERT = /* glsl */ `
  attribute vec4 aBoneIdx;
  attribute vec4 aBoneWgt;
  attribute float aFgMask;

  uniform vec4 uArtRect;        // (ax, ay, w, h)
  uniform vec2 uStageOrigin;    // (artCenter, artMidY)
  uniform vec4 uBoneMat0[${MAX_SKIN_BONES}]; // (m00, m01, tx, z) in art space (Y down)
  uniform vec4 uBoneMat1[${MAX_SKIN_BONES}]; // (m10, m11, ty, 0) in art space (Y down)
  uniform float uReliefDepth;
  uniform float uBodyYaw;
  uniform float uBodyPitch;
  uniform float uFocal;

  varying vec2 vUv;
  varying vec3 vNormal;
  varying float vFgMask;

  vec3 skinArtPoint(vec2 p, vec4 idx, vec4 wgt) {
    vec3 outP = vec3(0.0);
    for (int k = 0; k < 4; k++) {
      float w = k == 0 ? wgt.x : (k == 1 ? wgt.y : (k == 2 ? wgt.z : wgt.w));
      if (w <= 0.0001) continue;
      int bi = int(k == 0 ? idx.x : (k == 1 ? idx.y : (k == 2 ? idx.z : idx.w)));
      vec4 r0 = uBoneMat0[bi];
      vec4 r1 = uBoneMat1[bi];
      float sx = r0.x * p.x + r0.y * p.y + r0.z;
      float sy = r1.x * p.x + r1.y * p.y + r1.z;
      outP += vec3(sx, sy, r0.w) * w;
    }
    return outP;
  }

  void main() {
    vUv = uv;
    vFgMask = aFgMask;

    // Map unit PlaneGeometry vertex (-0.5..0.5) to 1x art coordinates (Y down)
    float artX = uArtRect.x + (position.x + 0.5) * uArtRect.z;
    float artY = uArtRect.y + (0.5 - position.y) * uArtRect.w;

    vec3 skinned = skinArtPoint(vec2(artX, artY), aBoneIdx, aBoneWgt);

    // Subtle convex plush pillow relief in flat space (zero paper-cutout feel, zero tearing)
    float nx = clamp(position.x * 2.0, -1.0, 1.0);
    float ny = clamp(position.y * 2.0, -1.0, 1.0);
    float r2 = clamp(nx * nx * 0.85 + ny * ny * 0.65, 0.0, 1.0);
    float reliefZ = uReliefDepth * sqrt(max(0.0, 1.0 - r2));

    // Convert art space (Y down) -> stage space (Y up) around character center
    float cx = skinned.x - uStageOrigin.x;
    float cy = uStageOrigin.y - skinned.y;
    float cz = skinned.z + reliefZ;

    // Rest perspective compensation so yaw=0 matches 2D silhouette 1:1
    float rest = (uFocal - reliefZ) / max(200.0, uFocal);
    cx *= rest;
    cy *= rest;

    // Gentle flat-space yaw & pitch around body center (compressed to prevent paper edge-on)
    float sy = sin(uBodyYaw), cyaw = cos(uBodyYaw);
    float sp = sin(uBodyPitch), cp = cos(uBodyPitch);
    float rx = cx * cyaw + cz * sy;
    float rz1 = -cx * sy + cz * cyaw;
    float ry = cy * cp - rz1 * sp;
    float rz = cy * sp + rz1 * cp;

    // Analytic soft plush normal for rim & directional velveteen lighting
    vec3 n = normalize(vec3(nx * 0.42 + sy * 0.25, ny * 0.35 - sp * 0.2, 1.0));
    vNormal = n;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(rx, ry, rz, 1.0);
  }
`;

const SKIN_FRAG = /* glsl */ `
  uniform sampler2D uMap;
  uniform vec3 uRimColor;
  uniform vec3 uShadowTint;
  uniform float uFgOnly;
  uniform vec2 uFgActive; // (leftOverDesk, rightOverDesk)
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
    vec3 shaded = mix(tex.rgb * mix(vec3(0.88), uShadowTint * 1.45, 0.25), min(vec3(1.0), tex.rgb * 1.04), smoothstep(0.25, 0.85, hl));
    float rim = pow(1.0 - clamp(n.z, 0.0, 1.0), 2.8) * 0.22;
    vec3 col = mix(shaded, uRimColor, rim * 0.35);

    gl_FragColor = vec4(col, tex.a);
    #include <colorspace_fragment>
  }
`;

/**
 * Single-image 2.5D Linear Blend Skinning (LBS) ArtMesh.
 * Deforms one continuous subdivided character sprite with up to 8 hierarchical bones in the vertex
 * shader, guaranteeing mathematically zero seams, zero neck tearing, and zero sleeve/arm clipping.
 */
export class SkinnedArtMesh3D {
  public readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  public readonly fgMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly geometry: THREE.PlaneGeometry;
  private readonly bodyMat: THREE.ShaderMaterial;
  private readonly fgMat: THREE.ShaderMaterial;
  private readonly bones: readonly SkinBoneRest[];
  private readonly mat0: THREE.Vector4[];
  private readonly mat1: THREE.Vector4[];
  private readonly worldM: Float32Array; // 7 floats per bone: [m00, m01, tx, m10, m11, ty, z]

  constructor(cfg: SkinnedArtMeshConfig) {
    this.bones = cfg.bones;
    const segX = cfg.segX ?? 44;
    const segY = cfg.segY ?? 52;
    this.geometry = new THREE.PlaneGeometry(1, 1, segX, segY);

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
      // Pick top-4 bone influences and normalize so weights always sum to exactly 1.0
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

    this.mat0 = Array.from({ length: MAX_SKIN_BONES }, () => new THREE.Vector4(1, 0, 0, 0));
    this.mat1 = Array.from({ length: MAX_SKIN_BONES }, () => new THREE.Vector4(0, 1, 0, 0));
    this.worldM = new Float32Array(MAX_SKIN_BONES * 7);

    const makeUniforms = (fgOnly: number) => ({
      uMap: { value: cfg.map },
      uArtRect: { value: new THREE.Vector4(ax, ay, aw, ah) },
      uStageOrigin: { value: new THREE.Vector2(ax + aw * 0.5, ay + ah * 0.5) },
      uBoneMat0: { value: this.mat0 },
      uBoneMat1: { value: this.mat1 },
      uReliefDepth: { value: cfg.reliefDepth ?? 16 },
      uBodyYaw: { value: 0 },
      uBodyPitch: { value: 0 },
      uFocal: { value: 1600 },
      uRimColor: { value: new THREE.Color(cfg.rimColor ?? '#ffe694') },
      uShadowTint: { value: new THREE.Color(cfg.shadowTint ?? '#7a4e18') },
      uFgOnly: { value: fgOnly },
      uFgActive: { value: new THREE.Vector2(0, 0) },
      uLeftSideSplit: { value: 0.5 },
    });

    const matOpts = (fgOnly: number): THREE.ShaderMaterialParameters => ({
      vertexShader: SKIN_VERT,
      fragmentShader: SKIN_FRAG,
      uniforms: makeUniforms(fgOnly),
      transparent: true,
      depthTest: false,
      depthWrite: false,
      side: THREE.FrontSide,
    });

    this.bodyMat = new THREE.ShaderMaterial(matOpts(0));
    this.fgMat = new THREE.ShaderMaterial(matOpts(1));
    this.mesh = new THREE.Mesh(this.geometry, this.bodyMat);
    this.fgMesh = new THREE.Mesh(this.geometry, this.fgMat);
    this.mesh.frustumCulled = false;
    this.fgMesh.frustumCulled = false;
    this.mesh.renderOrder = 35;
    this.fgMesh.renderOrder = 60;
  }

  /**
   * Solves hierarchical 2D affine skinning matrices for all bones and updates shared uniforms.
   * For each bone `i`, local transform is `T(pivot + t) * R(rot) * S(sx, sy) * T(-pivot)` in art space.
   */
  public syncBones(
    poses: readonly SkinBonePose[],
    stageCenterX: number,
    stageMidY: number,
    focal: number,
    bodyYaw: number,
    bodyPitch: number,
    leftOverDesk: boolean,
    rightOverDesk: boolean,
  ): void {
    const n = Math.min(this.bones.length, poses.length, MAX_SKIN_BONES);
    for (let i = 0; i < n; i++) {
      const b = this.bones[i];
      const p = poses[i];
      const c = Math.cos(p.rot), s = Math.sin(p.rot);
      // Local 2x3 affine matrix: maps art point (x, y) -> pivot + t + R(rot) * S * (p - pivot)
      const l00 = c * p.scaleX;
      const l01 = -s * p.scaleY;
      const l10 = s * p.scaleX;
      const l11 = c * p.scaleY;
      const ltx = b.pivotX + p.tx - (l00 * b.pivotX + l01 * b.pivotY);
      const lty = b.pivotY + p.ty - (l10 * b.pivotX + l11 * b.pivotY);

      let w00 = l00, w01 = l01, wtx = ltx;
      let w10 = l10, w11 = l11, wty = lty;
      let wz = p.z;
      if (b.parent >= 0 && b.parent < i) {
        const pi = b.parent * 7;
        const p00 = this.worldM[pi], p01 = this.worldM[pi + 1], ptx = this.worldM[pi + 2];
        const p10 = this.worldM[pi + 3], p11 = this.worldM[pi + 4], pty = this.worldM[pi + 5];
        const pz = this.worldM[pi + 6];
        w00 = p00 * l00 + p01 * l10;
        w01 = p00 * l01 + p01 * l11;
        wtx = p00 * ltx + p01 * lty + ptx;
        w10 = p10 * l00 + p11 * l10;
        w11 = p10 * l01 + p11 * l11;
        wty = p10 * ltx + p11 * lty + pty;
        wz = pz + p.z;
      }

      const oi = i * 7;
      this.worldM[oi] = w00;
      this.worldM[oi + 1] = w01;
      this.worldM[oi + 2] = wtx;
      this.worldM[oi + 3] = w10;
      this.worldM[oi + 4] = w11;
      this.worldM[oi + 5] = wty;
      this.worldM[oi + 6] = wz;
      this.mat0[i].set(w00, w01, wtx, wz);
      this.mat1[i].set(w10, w11, wty, 0);
    }

    for (const mat of [this.bodyMat, this.fgMat]) {
      mat.uniforms.uStageOrigin.value.set(stageCenterX, stageMidY);
      mat.uniforms.uFocal.value = focal;
      mat.uniforms.uBodyYaw.value = bodyYaw;
      mat.uniforms.uBodyPitch.value = bodyPitch;
      mat.uniforms.uFgActive.value.set(leftOverDesk ? 1 : 0, rightOverDesk ? 1 : 0);
    }
  }

  /** Evaluates the current skinned art-space position of any rest point under bone `boneIdx`. */
  public transformPointByBone(boneIdx: number, artX: number, artY: number): { x: number; y: number } {
    const oi = Math.max(0, Math.min(boneIdx, MAX_SKIN_BONES - 1)) * 7;
    return {
      x: this.worldM[oi] * artX + this.worldM[oi + 1] * artY + this.worldM[oi + 2],
      y: this.worldM[oi + 3] * artX + this.worldM[oi + 4] * artY + this.worldM[oi + 5],
    };
  }

  public dispose(): void {
    this.geometry.dispose();
    this.bodyMat.dispose();
    this.fgMat.dispose();
  }
}

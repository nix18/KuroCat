import * as THREE from 'three';
import {
  packSculptParams,
  SCULPT_GLSL_HELPERS,
  type SculptMaterialProfile,
  type SculptPresetKey,
} from './standingContactShadow';
import { getNeutralVolumeTexture } from './standingVolumeField';

/** Analytic 3D relief surface families for standing plush/vinyl characters. */
export const RELIEF_KIND = {
  FLAT: 0,
  ELLIPSOID: 1,
  HEAD_SNOUT: 2,
  BELL_SKIRT: 3,
  CYLINDER_HAT: 4,
  RIBBON_LIMB: 5,
} as const;

/** Numeric union of supported relief surface kinds. */
export type ReliefKind = (typeof RELIEF_KIND)[keyof typeof RELIEF_KIND];

/** Parameters for evaluating the analytic heightfield and lateral deformation of a sprite part. */
export interface ReliefSampleParams {
  kind: ReliefKind;
  depth: number;
  snoutDepth?: number;
  snoutCenterY?: number;
  pleatAmp?: number;
  pleatFreq?: number;
  pleatPhase?: number;
  midShift?: number;
  tipShift?: number;
  waveAmp?: number;
  wavePhase?: number;
  flare?: number;
}

/** Creation options for a Three.js standing relief `ShaderMaterial` controller. */
export interface StandingReliefMaterialOptions {
  map: THREE.Texture;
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

/** Dynamic per-frame spring deformation, pleat wave, shading, and UV mirror parameters. */
export interface StandingReliefDeformParams {
  midShift?: number;
  tipShift?: number;
  waveAmp?: number;
  wavePhase?: number;
  pleatAmp?: number;
  pleatFreq?: number;
  pleatPhase?: number;
  flare?: number;
  lengthScale?: number;
  depthShade?: number;
  opacity?: number;
  mirrorU?: boolean;
  pinBottom?: boolean;
}

/** Runtime controller wrapping a standing relief `THREE.ShaderMaterial`. */
export interface StandingReliefController {
  readonly material: THREE.ShaderMaterial;
  setMap(map: THREE.Texture): void;
  setAtlasRegion(sx: number, sy: number, sw: number, sh: number, texW: number, texH: number): void;
  setFullTexture(): void;
  setRelief(kind: ReliefKind, depth: number, snoutDepth?: number, snoutCenterY?: number): void;
  setHalfSize(halfW: number, halfH: number): void;
  setPoseHint(yaw: number, pitch: number): void;
  setDeform(params: StandingReliefDeformParams): void;
  setVolumeMap(tex: THREE.Texture): void;
  setSculptProfile(profile: SculptPresetKey | SculptMaterialProfile): void;
  setPerspWarp(vx: number, vy: number, asym: number, trapShear?: number): void;
  setOccluders(
    rects: readonly (readonly [number, number, number, number])[],
    strengths: readonly [number, number, number, number],
  ): void;
  setLightingFX(breathInflate: number, lightShiftX: number, lightShiftY: number, deskBounceAmt: number): void;
  dispose(): void;
}

const DEFAULT_FOCAL_LENGTH = 680;
const WARM_KEY_HEX = '#fff6e8';
const DEFAULT_RIM_HEX = '#fff6e8';
const DEFAULT_SHADOW_HEX = '#4a5578';
const DEFAULT_DESK_BOUNCE_HEX = '#e8edf8';
const NORMAL_DIFF_EPS = 1e-3;

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const clampRange = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

function sampleHeightAndShift(u: number, v: number, halfW: number, p: ReliefSampleParams): { z: number; dx: number } {
  const { kind, depth } = p;
  switch (kind) {
    case RELIEF_KIND.FLAT:
      return { z: 0, dx: 0 };
    case RELIEF_KIND.ELLIPSOID:
      return {
        z: depth * Math.sqrt(Math.max(0, 1 - 0.84 * u * u)) * (0.4 + 0.6 * Math.sin(Math.PI * clamp01(v))),
        dx: 0,
      };
    case RELIEF_KIND.HEAD_SNOUT: {
      const dv = 2 * v - 0.96;
      const baseZ = depth * Math.sqrt(Math.max(0, 1 - 0.82 * u * u)) * Math.sqrt(Math.max(0, 1 - 0.65 * dv * dv));
      const sv = v - (p.snoutCenterY ?? 0.55);
      return { z: baseZ + (p.snoutDepth ?? 0) * Math.exp(-(u * u / 0.15 + (sv * sv) / 0.07)), dx: 0 };
    }
    case RELIEF_KIND.BELL_SKIRT: {
      const bell = (0.34 + 0.66 * Math.pow(clamp01(v), 0.75)) * Math.sqrt(Math.max(0, 1 - 0.86 * u * u));
      const v2 = v * v;
      const pleat = (p.pleatAmp ?? 0) * v2 * Math.cos((u * (p.pleatFreq ?? 7) + (p.pleatPhase ?? 0)) * Math.PI);
      const dx =
        (p.midShift ?? 0) * (0.35 * v2 + 0.65 * v2 * v) +
        (p.waveAmp ?? 0) * Math.sin((p.wavePhase ?? 0) - v * 3.4) * v2 +
        u * halfW * (p.flare ?? 0) * v2;
      return { z: depth * bell + pleat, dx };
    }
    case RELIEF_KIND.CYLINDER_HAT: {
      const brim = v < 0.76 ? 1 : 1 + 0.35 * ((v - 0.76) / 0.24);
      return { z: depth * brim * Math.sqrt(Math.max(0, 1 - 0.8 * u * u)), dx: 0 };
    }
    case RELIEF_KIND.RIBBON_LIMB: {
      const v2 = v * v;
      const tip = p.tipShift ?? 0;
      const z = depth * Math.sqrt(Math.max(0, 1 - 0.86 * u * u)) - 0.22 * tip * v2;
      const dx =
        (p.midShift ?? 0) * (2 * v2 * (1 - v)) +
        tip * (0.45 * v2 + 0.55 * v2 * v) +
        (p.waveAmp ?? 0) * Math.sin((p.wavePhase ?? 0) - v * 3.8) * v2 +
        u * halfW * (p.flare ?? 0) * v2;
      return { z, dx };
    }
  }
}

/**
 * Evaluates the 3D relief heightfield, lateral offset, and unit surface normal
 * (`+X` right, `+Y` up, `+Z` toward viewer) via central finite differences.
 *
 * @param u Normalized horizontal coordinate in `[-1, 1]` (left `-1` to right `+1`).
 * @param v Normalized vertical coordinate in `[0, 1]` (top `0` to bottom `1`).
 * @param halfW Half-width of the sprite quad in local space.
 * @param halfH Half-height of the sprite quad in local space.
 * @param params Surface family and deformation parameters.
 * @return Height `z`, offsets `dx`/`dy`, and unit outward normal `(nx, ny, nz)`.
 */
export function evalReliefSurface(
  u: number,
  v: number,
  halfW: number,
  halfH: number,
  params: ReliefSampleParams,
): { z: number; dx: number; dy: number; nx: number; ny: number; nz: number } {
  const center = sampleHeightAndShift(u, v, halfW, params);
  if (params.kind === RELIEF_KIND.FLAT) return { z: 0, dx: 0, dy: 0, nx: 0, ny: 0, nz: 1 };

  const safeW = Math.max(1e-4, Math.abs(halfW)), safeH = Math.max(1e-4, Math.abs(halfH));
  const uc = clampRange(u, -1, 1), vc = clamp01(v);
  const u0 = Math.max(-1, uc - NORMAL_DIFF_EPS), u1 = Math.min(1, uc + NORMAL_DIFF_EPS);
  const v0 = Math.max(0, vc - NORMAL_DIFF_EPS), v1 = Math.min(1, vc + NORMAL_DIFF_EPS);
  const sU0 = sampleHeightAndShift(u0, vc, safeW, params), sU1 = sampleHeightAndShift(u1, vc, safeW, params);
  const sV0 = sampleHeightAndShift(uc, v0, safeW, params), sV1 = sampleHeightAndShift(uc, v1, safeW, params);

  const dPuX = (u1 - u0) * safeW + (sU1.dx - sU0.dx), dPuZ = sU1.z - sU0.z;
  const dPvX = sV1.dx - sV0.dx, dPvY = -2 * safeH * (v1 - v0), dPvZ = sV1.z - sV0.z;
  const rx = dPvY * dPuZ, ry = dPvZ * dPuX - dPvX * dPuZ, rz = -dPvY * dPuX;
  const len = Math.hypot(rx, ry, rz);
  if (len <= 1e-8) return { z: center.z || 0, dx: center.dx || 0, dy: 0, nx: 0, ny: 0, nz: 1 };
  const invLen = (rz < 0 ? -1 : 1) / len;
  return { z: center.z || 0, dx: center.dx || 0, dy: 0, nx: rx * invLen || 0, ny: ry * invLen || 0, nz: rz * invLen || 0 };
}

/**
 * Projects a curved 3D local point onto 2D screen coordinates (Y-down) with optional
 * rest-depth pre-compensation so `yaw = 0, pitch = 0` produces zero perspective distortion.
 *
 * @param localX Local horizontal coordinate (`+X` right).
 * @param localY Local vertical screen coordinate (`+Y` downward).
 * @param localZ Local relief depth (`+Z` toward viewer).
 * @param yaw Horizontal turn angle in radians (`> 0` shifts `+Z` toward `+X`).
 * @param pitch Vertical nod angle in radians (`> 0` bows `+Z` toward `+Y`).
 * @param focalLength Camera focal distance in matching coordinate units.
 * @param restCompensate Whether to pre-scale `(localX, localY)` by `(focalLength - localZ) / focalLength`.
 * @return Projected screen coordinates `(x, y)`, rotated depth `z`, and perspective `scale`.
 */
export function projectCurvedPoint(
  localX: number,
  localY: number,
  localZ: number,
  yaw: number,
  pitch: number,
  focalLength: number,
  restCompensate = true,
): { x: number; y: number; z: number; scale: number } {
  const safeFocal = Math.abs(focalLength) > 1e-6 ? focalLength : DEFAULT_FOCAL_LENGTH;
  const restFactor = restCompensate ? (safeFocal - localZ) / safeFocal : 1;
  const x0 = localX * restFactor, y0 = localY * restFactor;
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const x1 = x0 * cy + localZ * sy, z1 = -x0 * sy + localZ * cy;
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const yRot = y0 * cp + z1 * sp, zRot = -y0 * sp + z1 * cp;
  const scale = safeFocal / Math.max(80, safeFocal - zRot);
  return { x: x1 * scale || 0, y: yRot * scale || 0, z: zRot || 0, scale };
}

const RELIEF_VERTEX_SHADER = /* glsl */ `
  uniform vec4 uUvRect, uPerspWarp;
  uniform vec2 uHalfSize;
  uniform int uReliefKind;
  uniform float uReliefDepth, uFocal, uSnoutDepth, uSnoutCenterY;
  uniform float uMidShift, uTipShift, uWaveAmp, uWavePhase;
  uniform float uPleatAmp, uPleatFreq, uPleatPhase, uFlare, uLengthScale, uMirrorU, uBreathInflate, uPinBottom;
  varying vec2 vSampleUv, vLocalUv;
  varying vec3 vNormalWorld, vNormalRest;
  const float PI = 3.141592653589793;

  vec2 evalHeightShift(float u, float v) {
    if (uReliefKind == 0) return vec2(0.0, 0.0);
    if (uReliefKind == 1) {
      return vec2(uReliefDepth * sqrt(max(0.0, 1.0 - 0.84 * u * u)) * (0.40 + 0.60 * sin(PI * clamp(v, 0.0, 1.0))), 0.0);
    }
    if (uReliefKind == 2) {
      float dv = 2.0 * v - 0.96, sv = v - uSnoutCenterY;
      float baseZ = uReliefDepth * sqrt(max(0.0, 1.0 - 0.82 * u * u)) * sqrt(max(0.0, 1.0 - 0.65 * dv * dv));
      return vec2(baseZ + uSnoutDepth * exp(-(u * u / 0.15 + (sv * sv) / 0.07)), 0.0);
    }
    if (uReliefKind == 3) {
      float vc = clamp(v, 0.0, 1.0), v2 = v * v;
      float bell = (0.34 + 0.66 * (vc > 1e-6 ? pow(vc, 0.75) : 0.0)) * sqrt(max(0.0, 1.0 - 0.86 * u * u));
      float pleat = uPleatAmp * v2 * cos((u * uPleatFreq + uPleatPhase) * PI);
      float dx = uMidShift * (0.35 * v2 + 0.65 * v2 * v) + uWaveAmp * sin(uWavePhase - v * 3.4) * v2 + u * uHalfSize.x * uFlare * v2;
      return vec2(uReliefDepth * bell + pleat, dx);
    }
    if (uReliefKind == 4) {
      float brim = v < 0.76 ? 1.0 : 1.0 + 0.35 * ((v - 0.76) / 0.24);
      return vec2(uReliefDepth * brim * sqrt(max(0.0, 1.0 - 0.80 * u * u)), 0.0);
    }
    float fb = uPinBottom > 0.5 ? (1.0 - v) : v;
    float v2 = fb * fb;
    float z = uReliefDepth * sqrt(max(0.0, 1.0 - 0.86 * u * u)) - 0.22 * uTipShift * v2;
    float dx = uMidShift * (2.0 * v2 * (1.0 - fb)) + uTipShift * (0.45 * v2 + 0.55 * v2 * fb)
      + uWaveAmp * sin(uWavePhase - fb * 3.8) * v2 + u * uHalfSize.x * uFlare * v2;
    return vec2(z, dx);
  }

  void main() {
    float u = uv.x * 2.0 - 1.0, v = 1.0 - uv.y;
    vLocalUv = uv;
    vSampleUv = vec2(uUvRect.x + (uMirrorU > 0.5 ? 1.0 - uv.x : uv.x) * uUvRect.z, uUvRect.y + uv.y * uUvRect.w);
    vec2 surf = evalHeightShift(u, v);
    float safeW = max(1e-4, abs(uHalfSize.x));
    float safeH = max(1e-4, abs(uHalfSize.y) * max(0.05, abs(uLengthScale)));
    vec3 nLocal = vec3(0.0, 0.0, 1.0);
    if (uReliefKind != 0) {
      float eps = 0.002, uc = clamp(u, -1.0, 1.0), vc = clamp(v, 0.0, 1.0);
      float u0 = max(-1.0, uc - eps), u1 = min(1.0, uc + eps);
      float v0 = max(0.0, vc - eps), v1 = min(1.0, vc + eps);
      vec2 sU0 = evalHeightShift(u0, vc), sU1 = evalHeightShift(u1, vc);
      vec2 sV0 = evalHeightShift(uc, v0), sV1 = evalHeightShift(uc, v1);
      float dPuX = (u1 - u0) * safeW + (sU1.y - sU0.y), dPuZ = sU1.x - sU0.x;
      float dPvX = sV1.y - sV0.y, dPvY = -2.0 * safeH * (v1 - v0), dPvZ = sV1.x - sV0.x;
      vec3 rawN = vec3(dPvY * dPuZ, dPvZ * dPuX - dPvX * dPuZ, -dPvY * dPuX);
      float lenN = length(rawN);
      if (lenN > 1e-7) nLocal = (rawN.z < 0.0 ? -rawN : rawN) / lenN;
    }
    vNormalRest = nLocal;
    mat3 m = mat3(modelMatrix[0].xyz, modelMatrix[1].xyz, modelMatrix[2].xyz);
    vec3 worldN = mat3(cross(m[1], m[2]), cross(m[2], m[0]), cross(m[0], m[1])) * nLocal;
    vNormalWorld = length(worldN) > 1e-7 ? normalize(worldN) : nLocal;
    float kWarp = clamp(uPerspWarp.x * uPerspWarp.z, -0.24, 0.24);
    float uWarp = u + kWarp * (1.0 - u * u);
    float trap = clamp(uPerspWarp.w, -0.35, 0.35);
    float baseX = (uWarp + trap * u * (v - 0.5)) * uHalfSize.x + surf.y;
    float baseY = uHalfSize.y * (1.0 - 2.0 * v * uLengthScale);
    float depthZ = surf.x * max(0.2, 1.0 + uBreathInflate * 0.14);
    float restFactor = uFocal > 1e-3 ? clamp((uFocal - depthZ) / uFocal, 0.25, 2.0) : 1.0;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(baseX * restFactor, baseY * restFactor, depthZ, 1.0);
  }
`;

const RELIEF_FRAGMENT_SHADER = /* glsl */ `
  uniform sampler2D uMap;
  uniform sampler2D uVolumeMap;
  uniform vec4 uUvRect, uSculptA, uSculptB, uSculptC, uOccStrength;
  uniform vec4 uOccRect[4];
  uniform vec2 uLightShift;
  uniform float uMapIsLinear, uMirrorU, uRimStrength, uShadeStrength, uYawHint, uPitchHint, uDepthShade, uOpacity, uDeskBounceAmt;
  uniform vec3 uWarmKey, uRimColor, uShadowTint, uSssColor, uDeskBounceColor;
  varying vec2 vSampleUv, vLocalUv;
  varying vec3 vNormalWorld, vNormalRest;

  vec3 decodeSrgb(vec3 c) {
    vec3 hi = pow(c * 0.9478672986 + vec3(0.0521327014), vec3(2.4));
    return mix(hi, c * 0.0773993808, vec3(lessThanEqual(c, vec3(0.04045))));
  }
${SCULPT_GLSL_HELPERS}
  void main() {
    float mirrorSign = uMirrorU > 0.5 ? -1.0 : 1.0;
    vec4 vol0 = texture2D(uVolumeMap, vSampleUv);
    float edgeSafe = smoothstep(0.08, 0.28, vol0.b);
    vec2 pxOff = vec2(-uYawHint * mirrorSign, uPitchHint) * ((vol0.b - 0.5) * edgeSafe * uSculptC.x) * uUvRect.zw;
    vec2 sampleUv = vSampleUv;
    bool hasParallax = dot(pxOff, pxOff) > 1e-10;
    if (hasParallax) {
      vec2 uvMin = min(uUvRect.xy, uUvRect.xy + uUvRect.zw);
      vec2 uvMax = max(uUvRect.xy, uUvRect.xy + uUvRect.zw);
      vec2 pad = (uvMax - uvMin) * 0.002;
      sampleUv = clamp(vSampleUv + pxOff, uvMin + pad, uvMax - pad);
    }

    vec4 texel = texture2D(uMap, sampleUv);
    if (texel.a < 0.008) discard;
    float alpha = texel.a * uOpacity;
    if (alpha < 0.004) discard;
    vec4 vol = hasParallax ? texture2D(uVolumeMap, sampleUv) : vol0;

    vec3 col = uMapIsLinear > 0.5 ? texel.rgb : decodeSrgb(texel.rgb);
    vec3 nWorld = normalize(vNormalWorld), nRest = normalize(vNormalRest);
    vec3 volN = normalize(vec3((vol.rg * 2.0 - 1.0) * vec2(mirrorSign, 1.0) * uSculptC.y, 1.0));
    vec3 nBlended = normalize(vec3(nWorld.xy + volN.xy * 0.85, max(0.15, nWorld.z * volN.z)));
    vec3 keyDir = normalize(vec3(-0.42 + uLightShift.x, 0.56 + uLightShift.y, 0.71));
    float deltaL = (dot(nWorld, keyDir) - dot(nRest, keyDir)) * uShadeStrength;
    float poseTurn = clamp(abs(uYawHint) * 2.4 + abs(uPitchHint) * 1.8, 0.0, 1.0);
    float occlude = evalAnalyticOccluders(vLocalUv, uOccRect, uOccStrength);
    float rimScale = max(0.0, uRimStrength) * (1.0 / 0.62);
    vec4 scA = vec4(uSculptA.xyz, uSculptA.w * rimScale);
    vec4 scB = vec4(uSculptB.x * rimScale, uSculptB.yzw);
    col = applySculptLighting(
      col, nBlended, keyDir, vol.b, vol.a, deltaL, poseTurn, occlude, uDepthShade,
      uWarmKey, uRimColor, uShadowTint, uSssColor, scA, scB, uSculptC,
      uDeskBounceColor, uDeskBounceAmt, vLocalUv.y
    );

    gl_FragColor = vec4(col, alpha);
    #include <colorspace_fragment>
  }
`;

const isLinearTex = (tex: THREE.Texture | null | undefined): number =>
  tex && (tex.colorSpace === THREE.SRGBColorSpace || tex.colorSpace === THREE.LinearSRGBColorSpace) ? 1 : 0;

/**
 * Creates a standing 3D relief `ShaderMaterial` controller with neutral-preserving
 * delta volumetric shading, grazing Fresnel rim velvet sheen, and flexible mesh deformation.
 *
 * @param opts Initial texture, surface relief geometry, and palette options.
 * @return A `StandingReliefController` managing uniforms and material lifecycle.
 */
export function createStandingReliefController(
  opts: StandingReliefMaterialOptions,
): StandingReliefController {
  let atlas: { sx: number; sy: number; sw: number; sh: number; texW: number; texH: number } | null = null;
  const sculpt = packSculptParams(opts.sculptPreset ?? 'neutral');
  const uniforms = {
    uMap: { value: opts.map }, uVolumeMap: { value: opts.volumeMap ?? getNeutralVolumeTexture() },
    uMapIsLinear: { value: isLinearTex(opts.map) },
    uUvRect: { value: new THREE.Vector4(0, 0, 1, 1) },
    uPerspWarp: { value: new THREE.Vector4(0, 0, 0, 0) },
    uHalfSize: { value: new THREE.Vector2(opts.halfSize[0], opts.halfSize[1]) },
    uReliefKind: { value: opts.reliefKind as number }, uReliefDepth: { value: opts.reliefDepth },
    uFocal: { value: opts.focalLength ?? DEFAULT_FOCAL_LENGTH },
    uSnoutDepth: { value: opts.snoutDepth ?? 0 }, uSnoutCenterY: { value: opts.snoutCenterY ?? 0.55 },
    uMidShift: { value: 0 }, uTipShift: { value: 0 }, uWaveAmp: { value: 0 }, uWavePhase: { value: 0 },
    uPleatAmp: { value: 0 }, uPleatFreq: { value: 7 }, uPleatPhase: { value: 0 }, uFlare: { value: 0 },
    uLengthScale: { value: 1 }, uMirrorU: { value: 0 }, uBreathInflate: { value: 0 }, uPinBottom: { value: 0 },
    uWarmKey: { value: new THREE.Color(WARM_KEY_HEX) },
    uRimColor: { value: new THREE.Color(opts.rimColor ?? DEFAULT_RIM_HEX) },
    uShadowTint: { value: new THREE.Color(opts.shadowTint ?? DEFAULT_SHADOW_HEX) },
    uSssColor: { value: sculpt.uSssColor },
    uDeskBounceColor: { value: new THREE.Color(opts.deskBounceColor ?? DEFAULT_DESK_BOUNCE_HEX) },
    uSculptA: { value: sculpt.uSculptA }, uSculptB: { value: sculpt.uSculptB }, uSculptC: { value: sculpt.uSculptC },
    uOccRect: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] },
    uOccStrength: { value: new THREE.Vector4(0, 0, 0, 0) },
    uLightShift: { value: new THREE.Vector2(0, 0) },
    uRimStrength: { value: opts.rimStrength ?? 0.62 }, uShadeStrength: { value: opts.shadeStrength ?? 1.0 },
    uYawHint: { value: 0 }, uPitchHint: { value: 0 }, uDepthShade: { value: 0 }, uOpacity: { value: 1 },
    uDeskBounceAmt: { value: 0 },
  };

  const syncUvRect = (): void => {
    const flipY = uniforms.uMap.value ? uniforms.uMap.value.flipY !== false : true;
    if (!atlas) {
      uniforms.uUvRect.value.set(0, flipY ? 0 : 1, 1, flipY ? 1 : -1);
      return;
    }
    const invW = atlas.texW > 0 ? 1 / atlas.texW : 1;
    const invH = atlas.texH > 0 ? 1 / atlas.texH : 1;
    const vOff = flipY ? 1 - (atlas.sy + atlas.sh) * invH : atlas.sy * invH;
    uniforms.uUvRect.value.set(atlas.sx * invW, vOff, atlas.sw * invW, atlas.sh * invH);
  };
  syncUvRect();

  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: RELIEF_VERTEX_SHADER,
    fragmentShader: RELIEF_FRAGMENT_SHADER,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  material.onBeforeRender = () => {
    uniforms.uMapIsLinear.value = isLinearTex(uniforms.uMap.value);
  };

  return {
    material,
    setMap(map: THREE.Texture): void {
      uniforms.uMap.value = map;
      uniforms.uMapIsLinear.value = isLinearTex(map);
      syncUvRect();
    },
    setAtlasRegion(sx: number, sy: number, sw: number, sh: number, texW: number, texH: number): void {
      atlas = { sx, sy, sw, sh, texW, texH };
      syncUvRect();
    },
    setFullTexture(): void {
      atlas = null;
      syncUvRect();
    },
    setRelief(kind: ReliefKind, depth: number, snoutDepth?: number, snoutCenterY?: number): void {
      uniforms.uReliefKind.value = kind;
      uniforms.uReliefDepth.value = depth;
      if (snoutDepth !== undefined) uniforms.uSnoutDepth.value = snoutDepth;
      if (snoutCenterY !== undefined) uniforms.uSnoutCenterY.value = snoutCenterY;
    },
    setHalfSize(halfW: number, halfH: number): void {
      uniforms.uHalfSize.value.set(halfW, halfH);
    },
    setPoseHint(yaw: number, pitch: number): void {
      uniforms.uYawHint.value = yaw;
      uniforms.uPitchHint.value = pitch;
    },
    setDeform(params: StandingReliefDeformParams): void {
      if (params.midShift !== undefined) uniforms.uMidShift.value = params.midShift;
      if (params.tipShift !== undefined) uniforms.uTipShift.value = params.tipShift;
      if (params.waveAmp !== undefined) uniforms.uWaveAmp.value = params.waveAmp;
      if (params.wavePhase !== undefined) uniforms.uWavePhase.value = params.wavePhase;
      if (params.pleatAmp !== undefined) uniforms.uPleatAmp.value = params.pleatAmp;
      if (params.pleatFreq !== undefined) uniforms.uPleatFreq.value = params.pleatFreq;
      if (params.pleatPhase !== undefined) uniforms.uPleatPhase.value = params.pleatPhase;
      if (params.flare !== undefined) uniforms.uFlare.value = params.flare;
      if (params.lengthScale !== undefined) uniforms.uLengthScale.value = params.lengthScale;
      if (params.depthShade !== undefined) uniforms.uDepthShade.value = params.depthShade;
      if (params.opacity !== undefined) uniforms.uOpacity.value = params.opacity;
      if (params.mirrorU !== undefined) uniforms.uMirrorU.value = params.mirrorU ? 1 : 0;
      if (params.pinBottom !== undefined) uniforms.uPinBottom.value = params.pinBottom ? 1 : 0;
    },
    setVolumeMap(tex: THREE.Texture): void {
      uniforms.uVolumeMap.value = tex;
    },
    setSculptProfile(profile: SculptPresetKey | SculptMaterialProfile): void {
      packSculptParams(profile, sculpt);
    },
    setPerspWarp(vx: number, vy: number, asym: number, trapShear = 0): void {
      uniforms.uPerspWarp.value.set(vx, vy, asym, trapShear);
    },
    setOccluders(
      rects: readonly (readonly [number, number, number, number])[],
      strengths: readonly [number, number, number, number],
    ): void {
      const dst = uniforms.uOccRect.value;
      for (let i = 0; i < 4; i++) {
        const r = rects[i];
        if (r) dst[i].set(r[0], r[1], r[2], r[3]);
        else dst[i].set(0, 0, 0, 0);
      }
      uniforms.uOccStrength.value.set(
        rects[0] ? strengths[0] : 0,
        rects[1] ? strengths[1] : 0,
        rects[2] ? strengths[2] : 0,
        rects[3] ? strengths[3] : 0,
      );
    },
    setLightingFX(breathInflate: number, lightShiftX: number, lightShiftY: number, deskBounceAmt: number): void {
      uniforms.uBreathInflate.value = breathInflate;
      uniforms.uLightShift.value.set(lightShiftX, lightShiftY);
      uniforms.uDeskBounceAmt.value = deskBounceAmt;
    },
    dispose(): void {
      material.dispose();
    },
  };
}

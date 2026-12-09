import * as THREE from 'three';

/** Sculpted studio-lighting & tactile material profile for 2.5D standing characters. */
export interface SculptMaterialProfile {
  sssColor: string;       // Warm/tinted subsurface scattering hex color
  wrap: number;           // Wrapped diffuse factor (0 = Lambert, ~0.5-0.6 = soft bisque/plush)
  baseLightAmp: number;   // Center-neutral static contour relief lighting amplitude
  sssStrength: number;    // Terminator + thin-edge subsurface translucency strength
  rimBase: number;        // Always-on studio Fresnel rim strength even at rest (poseTurn = 0)
  rimDynamic: number;     // Additional dynamic Fresnel rim gained during turns/dances
  specStrength: number;   // Soft Blinn-Phong specular intensity
  specPower: number;      // Blinn-Phong specular exponent
  velvetSheen: number;    // Wide grazing micro-fuzz / velvet sheen strength
  parallaxScale: number;  // Tangent micro-parallax UV scale (edge-clamped by callers)
  normalStrength: number; // Blend strength of baked Alpha-EDT volume normal
  anisoHair: number;      // Horizontal Kajiya-Kay hair angel-ring sheen (0 for non-hair)
}

/** Built-in figurine & tactile plush material presets for Rosewatch and Nailong. */
export const SCULPT_PRESETS = {
  neutral: { sssColor: '#fff0e6', wrap: 0.45, baseLightAmp: 0, sssStrength: 0, rimBase: 0, rimDynamic: 0.62,
    specStrength: 0, specPower: 24, velvetSheen: 0, parallaxScale: 0, normalStrength: 0, anisoHair: 0 },
  rosewatch_skin: { sssColor: '#ff9a84', wrap: 0.56, baseLightAmp: 0.34, sssStrength: 0.32, rimBase: 0.30, rimDynamic: 0.58,
    specStrength: 0.11, specPower: 22, velvetSheen: 0.09, parallaxScale: 0.008, normalStrength: 0.78, anisoHair: 0 },
  rosewatch_silk: { sssColor: '#ffece0', wrap: 0.46, baseLightAmp: 0.38, sssStrength: 0.22, rimBase: 0.28, rimDynamic: 0.62,
    specStrength: 0.16, specPower: 26, velvetSheen: 0.14, parallaxScale: 0.0095, normalStrength: 0.90, anisoHair: 0 },
  rosewatch_chiffon: { sssColor: '#c4e0ff', wrap: 0.60, baseLightAmp: 0.30, sssStrength: 0.38, rimBase: 0.34, rimDynamic: 0.64,
    specStrength: 0.09, specPower: 18, velvetSheen: 0.20, parallaxScale: 0.006, normalStrength: 0.76, anisoHair: 0 },
  rosewatch_hair: { sssColor: '#b4c8ff', wrap: 0.48, baseLightAmp: 0.36, sssStrength: 0.26, rimBase: 0.32, rimDynamic: 0.68,
    specStrength: 0.22, specPower: 32, velvetSheen: 0.14, parallaxScale: 0.0075, normalStrength: 0.86, anisoHair: 0.30 },
  rosewatch_brass: { sssColor: '#ffd98a', wrap: 0.34, baseLightAmp: 0.40, sssStrength: 0.12, rimBase: 0.34, rimDynamic: 0.70,
    specStrength: 0.40, specPower: 44, velvetSheen: 0.08, parallaxScale: 0.0085, normalStrength: 0.92, anisoHair: 0 },
  nailong_hatter: { sssColor: '#ffaa36', wrap: 0.54, baseLightAmp: 0.38, sssStrength: 0.34, rimBase: 0.32, rimDynamic: 0.64,
    specStrength: 0.12, specPower: 16, velvetSheen: 0.28, parallaxScale: 0.009, normalStrength: 0.96, anisoHair: 0 },
  nailong_classic: { sssColor: '#ffb23e', wrap: 0.56, baseLightAmp: 0.44, sssStrength: 0.40, rimBase: 0.36, rimDynamic: 0.70,
    specStrength: 0.18, specPower: 13, velvetSheen: 0.32, parallaxScale: 0.0105, normalStrength: 0.99, anisoHair: 0 },
} as const satisfies Record<string, SculptMaterialProfile>;

/** Union of built-in sculpt material preset names. */
export type SculptPresetKey = keyof typeof SCULPT_PRESETS;

/** Packed uniform payload matching `applySculptLighting` (`uSculptA/B/C` + `uSssColor`). */
export interface PackedSculptParams {
  uSculptA: THREE.Vector4; // (wrap, baseLightAmp, sssStrength, rimBase)
  uSculptB: THREE.Vector4; // (rimDynamic, specStrength, specPower, velvetSheen)
  uSculptC: THREE.Vector4; // (parallaxScale, normalStrength, anisoHair, 0)
  uSssColor: THREE.Color;
}

/**
 * Packs a `SculptMaterialProfile` (or preset key) into 3 `Vector4`s and a `THREE.Color`
 * to minimize WebGL1 uniform slots. Pass `target` to update existing uniforms in-place.
 */
export function packSculptParams(
  profile: SculptMaterialProfile | SculptPresetKey,
  target?: PackedSculptParams,
): PackedSculptParams {
  const p = typeof profile === 'string' ? SCULPT_PRESETS[profile] : profile;
  if (target) {
    target.uSculptA.set(p.wrap, p.baseLightAmp, p.sssStrength, p.rimBase);
    target.uSculptB.set(p.rimDynamic, p.specStrength, p.specPower, p.velvetSheen);
    target.uSculptC.set(p.parallaxScale, p.normalStrength, p.anisoHair, 0);
    target.uSssColor.set(p.sssColor);
    return target;
  }
  return {
    uSculptA: new THREE.Vector4(p.wrap, p.baseLightAmp, p.sssStrength, p.rimBase),
    uSculptB: new THREE.Vector4(p.rimDynamic, p.specStrength, p.specPower, p.velvetSheen),
    uSculptC: new THREE.Vector4(p.parallaxScale, p.normalStrength, p.anisoHair, 0),
    uSssColor: new THREE.Color(p.sssColor),
  };
}

/**
 * WebGL1/GLSL ES 1.00 compatible fragment helpers for analytic soft-ellipse occluders and
 * sculpted studio lighting.
 * Conventions: `rects[i] = (cx, cy, rx, ry)` in `pos` space; `volHeight` in `[0,1]` (0 edge, 1 crest);
 * `volAo` in `[0,1]` (1 open, 0 occluded); `localYNorm` in `[0,1]` (0 bottom/desk, 1 top/crown).
 */
export const SCULPT_GLSL_HELPERS = /* glsl */ `
float sculptWrapDiff(float ndotl, float wrapAmt) {
  float w = max(0.0, wrapAmt);
  return clamp((ndotl + w) / (1.0 + w), 0.0, 1.0);
}

float sculptEvalOneOcc(vec2 pos, vec4 rect, float strength) {
  if (strength <= 0.001 || rect.z <= 1e-4 || rect.w <= 1e-4) return 0.0;
  vec2 d = (pos - rect.xy) / rect.zw;
  return clamp(strength, 0.0, 1.0) * exp(-1.8 * dot(d, d));
}

float evalAnalyticOccluders(vec2 pos, vec4 rects[4], vec4 strengths) {
  float vis = 1.0;
  vis *= 1.0 - sculptEvalOneOcc(pos, rects[0], strengths.x);
  vis *= 1.0 - sculptEvalOneOcc(pos, rects[1], strengths.y);
  vis *= 1.0 - sculptEvalOneOcc(pos, rects[2], strengths.z);
  vis *= 1.0 - sculptEvalOneOcc(pos, rects[3], strengths.w);
  return clamp(1.0 - vis, 0.0, 1.0);
}

vec3 applySculptLighting(
  vec3 baseCol, vec3 nWorld, vec3 keyDir,
  float volHeight, float volAo, float deltaL, float poseTurn,
  float occlude, float depthShade,
  vec3 warmKey, vec3 rimColor, vec3 shadowTint, vec3 sssColor,
  vec4 sculptA, vec4 sculptB, vec4 sculptC,
  vec3 deskBounceColor, float deskBounceAmt, float localYNorm
) {
  vec3 n = normalize(nWorld);
  vec3 l = normalize(keyDir);
  float luma = dot(baseCol, vec3(0.299, 0.587, 0.114));
  float lineProtect = smoothstep(0.08, 0.32, luma);

  float ndotl = dot(n, l);
  float ndotl0 = dot(vec3(0.0, 0.0, 1.0), l);
  float staticRelief = (sculptWrapDiff(ndotl, sculptA.x) - sculptWrapDiff(ndotl0, sculptA.x)) * sculptA.y;
  float lightDelta = staticRelief * lineProtect + deltaL;
  vec3 col = baseCol;
  col = mix(col, min(vec3(1.0), col * 1.14 + warmKey * 0.15), clamp(lightDelta, 0.0, 1.0) * 0.56);
  vec3 formShadow = min(col, col * mix(vec3(1.0), shadowTint * 1.42, 0.72) * 0.80 + shadowTint * (0.09 * lineProtect));
  col = mix(col, formShadow, clamp(-lightDelta, 0.0, 1.0) * 0.54);

  float tDist = ndotl - 0.12;
  float termSss = exp(-7.5 * tDist * tDist);
  float edge = clamp(1.0 - abs(n.z), 0.0, 1.0);
  float thinSss = (1.0 - clamp(volHeight, 0.0, 1.0)) * edge;
  float sssMask = (termSss * 0.58 + thinSss * 0.76) * sculptA.z * lineProtect;
  col += sssColor * (col * 0.55 + vec3(0.18)) * sssMask;

  float aoDark = clamp(1.0 - volAo, 0.0, 1.0) * 0.42;
  float occDark = clamp(occlude, 0.0, 1.0) * 0.54;
  float cavity = clamp(aoDark + occDark * (1.0 - aoDark * 0.5), 0.0, 0.74);
  vec3 occTint = min(col, col * mix(vec3(1.0), shadowTint * 1.42, 0.78) * 0.74 + shadowTint * (0.08 * lineProtect));
  col = mix(col, occTint, cavity);
  col = mix(col, mix(col * shadowTint * 1.35, shadowTint, 0.35 * lineProtect), clamp(depthShade, 0.0, 1.0) * 0.24);

  float rimPow = edge > 1e-5 ? pow(edge, 2.5) : 0.0;
  float rimKeyBias = 0.65 + 0.35 * clamp(ndotl * 0.5 + 0.5, 0.0, 1.0);
  float rimAmt = (sculptA.w + clamp(poseTurn, 0.0, 1.0) * sculptB.x) * rimPow * rimKeyBias * mix(0.25, 1.0, lineProtect);
  col = mix(col, rimColor, clamp(rimAmt * 0.48, 0.0, 0.68)) + rimColor * (rimAmt * 0.22);

  float sheenPow = edge > 1e-5 ? pow(edge, 1.45) : 0.0;
  float sheenAmt = sheenPow * sculptB.w * (0.55 + 0.45 * clamp(ndotl, 0.0, 1.0)) * lineProtect;
  col += mix(rimColor, warmKey, 0.45) * (sheenAmt * 0.28);

  vec3 halfVec = normalize(l + vec3(0.0, 0.0, 1.0));
  float specAtten = 1.0 - clamp(occlude, 0.0, 1.0) * 0.85;
  if (sculptB.y > 0.001) {
    float ndoth = max(0.0, dot(n, halfVec));
    float spec = (ndoth > 1e-5 ? pow(ndoth, max(2.0, sculptB.z)) : 0.0) * sculptB.y * lineProtect * specAtten;
    col += mix(warmKey, rimColor, 0.25) * spec;
  }
  if (sculptC.z > 0.001) {
    vec3 strandT = normalize(vec3(0.0, 1.0, 0.0) - n * n.y + vec3(0.0, 1e-4, 0.0));
    float tDotH = dot(strandT, halfVec);
    float band = exp(-16.0 * (tDotH - 0.16) * (tDotH - 0.16));
    float hairGlow = band * sculptC.z * (0.45 + 0.55 * clamp(ndotl, 0.0, 1.0)) * lineProtect * specAtten;
    col += mix(rimColor, sssColor, 0.45) * (hairGlow * 0.65);
  }

  if (deskBounceAmt > 0.001) {
    float yAtten = 1.0 - smoothstep(0.0, 0.85, clamp(localYNorm, 0.0, 1.0));
    float downCatch = clamp(0.35 - n.y * 0.65, 0.0, 1.0);
    float bounceW = clamp(deskBounceAmt, 0.0, 1.0) * (yAtten * 0.72 + downCatch * 0.48) * lineProtect;
    col += deskBounceColor * (col * 0.45 + vec3(0.20)) * (bounceW * 0.42);
  }
  return clamp(col, 0.0, 1.0);
}
`;

/** Options for dual-foot tracking contact shadows + yaw/CoM ambient cast shadow. */
export interface StandingGroundShadowOptions {
  centerX: number; groundY: number;
  baseRx: number; baseRy: number;
  airFactor?: number; yaw?: number; shiftX?: number;
  leftFoot?: { x: number; y: number }; rightFoot?: { x: number; y: number };
  leftLift?: number; rightLift?: number; // Normalized [0, 1] elevation above ground (0 = planted)
  footRx?: number; footRy?: number;
  tintRgb?: readonly [number, number, number];
  opacity?: number;
}

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);

function fillSoftEllipse(
  ctx: CanvasRenderingContext2D,
  cx: number, cy: number, rx: number, ry: number,
  r: number, g: number, b: number, coreAlpha: number, midAlpha: number,
): void {
  if (rx <= 0.5 || ry <= 0.5 || coreAlpha <= 0.002) return;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(rx, ry);
  const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  grad.addColorStop(0, `rgba(${r},${g},${b},${coreAlpha.toFixed(3)})`);
  grad.addColorStop(0.55, `rgba(${r},${g},${b},${midAlpha.toFixed(3)})`);
  grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, 1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/**
 * Draws an ambient cast ground shadow shifted by body `yaw` and CoM `shiftX`, plus
 * independent left/right foot core contact shadows that shrink, diffuse, and shift with lift.
 */
export function drawStandingGroundShadow(
  ctx: CanvasRenderingContext2D,
  opts: StandingGroundShadowOptions,
): void {
  const opacity = clamp01(opts.opacity ?? 1);
  if (opacity <= 0.004) return;
  const air = clamp01(opts.airFactor ?? 0);
  const yaw = opts.yaw ?? 0;
  const shiftX = opts.shiftX ?? 0;
  const [r, g, b] = opts.tintRgb ?? [18, 24, 44];

  const ambScale = 1 - air * 0.24;
  const ambAlpha = (1 - air * 0.68) * 0.56 * opacity;
  const ambX = opts.centerX + 4 + shiftX * 0.85 + yaw * 16;
  fillSoftEllipse(ctx, ambX, opts.groundY + 1, opts.baseRx * 1.15 * ambScale, opts.baseRy * 1.18 * ambScale, r, g, b, ambAlpha, ambAlpha * 0.48);

  const fRx = opts.footRx ?? opts.baseRx * 0.34;
  const fRy = opts.footRy ?? opts.baseRy * 0.58;
  const paintFoot = (foot: { x: number; y: number } | undefined, rawLift: number | undefined): void => {
    if (!foot) return;
    const lift = clamp01(rawLift ?? 0);
    const totalLift = clamp01(lift + air * (1 - lift * 0.5));
    const scale = 1 - totalLift * 0.36;
    const coreA = (1 - totalLift * 0.84) * 0.92 * opacity;
    const sx = foot.x + 2 + totalLift * 13 + yaw * 5;
    const sy = foot.y + (opts.groundY - foot.y) * clamp01(totalLift * 0.88);
    fillSoftEllipse(ctx, sx, sy, fRx * 1.22 * scale, fRy * 1.18 * scale, r, g, b, coreA * 0.78, coreA * 0.36);
    fillSoftEllipse(ctx, sx, sy, fRx * 0.76 * scale, fRy * 0.70 * scale, 2, 3, 8, coreA * 0.96, coreA * 0.48);
  };
  paintFoot(opts.leftFoot, opts.leftLift);
  paintFoot(opts.rightFoot, opts.rightLift);
}

/**
 * Draws a soft fingertip/paw contact shadow over keycaps or mouse that tightens and deepens
 * as press `pressure` (`0..1`) increases.
 */
export function drawDeskHandContactShadow(
  ctx: CanvasRenderingContext2D,
  x: number, y: number, rx: number, ry: number,
  pressure: number, overDesk: boolean,
  tintRgb: readonly [number, number, number] = [20, 24, 38],
): void {
  if (!overDesk || rx <= 0.5 || ry <= 0.5) return;
  const p = clamp01(pressure);
  const [r, g, b] = tintRgb;
  const dx = 4.5 * (1 - p * 0.72);
  const dy = 5.5 * (1 - p * 0.78);
  const spread = 1.24 - p * 0.34;
  const outerA = 0.22 + p * 0.32;
  fillSoftEllipse(ctx, x + dx, y + dy, rx * spread, ry * spread, r, g, b, outerA, outerA * 0.44);
  if (p > 0.08) {
    const coreA = p * 0.42;
    fillSoftEllipse(ctx, x + dx * 0.4, y + dy * 0.4, rx * 0.62, ry * 0.58, 6, 8, 16, coreA, coreA * 0.36);
  }
}

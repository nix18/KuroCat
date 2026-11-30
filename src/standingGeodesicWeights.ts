import * as THREE from 'three';
import { rosewatchParts } from './rosewatchParts';
import { type Side } from './rosewatchRig';

export interface Point2D {
  x: number;
  y: number;
}

/** 1x art-space bounding rects for Rosewatch's fused continuous 2-bone chiffon sleeves. */
export const ROSEWATCH_SLEEVE_RECT: Record<Side, readonly [number, number, number, number]> = {
  left: [138, 186, 98, 224],
  right: [324, 184, 96, 224],
};

/**
 * Exact visual centerline shoulder/elbow/wrist pivots measured from `rosewatch/parts.webp`
 * so the elbow pivot sits dead-center inside the sleeve (preventing inner-edge lever over-bending).
 */
export const ROSEWATCH_ARM_REST: Record<Side, { shoulder: Point2D; elbow: Point2D; wrist: Point2D }> = {
  left: { shoulder: { x: 210.0, y: 214.0 }, elbow: { x: 199.2, y: 310.0 }, wrist: { x: 156.0, y: 390.0 } },
  right: { shoulder: { x: 346.2, y: 214.0 }, elbow: { x: 360.8, y: 310.0 }, wrist: { x: 397.0, y: 386.0 } },
};

/**
 * Rigid 2-bone human-anatomy 2D IK solver (Law of Cosines) with anti-twitch hysteresis.
 * Strictly preserves exact upper-arm length `L1` and forearm length `L2` (`scale === 1.0`).
 * Uses an outward-downward anatomical elbow pole plus bent-arm hysteresis (`prevBendSign` stays
 * locked whenever `h > 22px`) so the forearm can NEVER snap or twitch across the arm at large angles.
 */
export function solveRigidArm2D(
  shoulder: Point2D,
  targetWrist: Point2D,
  guideElbow: Point2D,
  L1: number,
  L2: number,
  sideSign: -1 | 1 = -1,
  prevBendSign: -1 | 0 | 1 = 0,
  maxBendRad = 2.0,
): { elbow: Point2D; wrist: Point2D; foreSlide: number; bendSign: -1 | 1 } {
  const dx = targetWrist.x - shoulder.x;
  const dy = targetWrist.y - shoulder.y;
  const rawDist = Math.hypot(dx, dy);
  const ux = rawDist > 1e-4 ? dx / rawDist : 0;
  const uy = rawDist > 1e-4 ? dy / rawDist : 1;

  const maxD = (L1 + L2) * 0.996;
  const minD = Math.sqrt(Math.max(16, L1 * L1 + L2 * L2 + 2 * L1 * L2 * Math.cos(maxBendRad)));
  const d = Math.max(minD, Math.min(maxD, rawDist));

  // Purely longitudinal rigid slide (zero width scaling) only for extreme near-face foreshortening
  const foreSlide = rawDist < minD ? Math.max(-20, (rawDist - minD) * 0.55) : 0;

  const wrist = { x: shoulder.x + ux * d, y: shoulder.y + uy * d };
  const a = (L1 * L1 - L2 * L2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, L1 * L1 - a * a));

  // Anatomical outward-downward pole blended gently with 3D guideElbow; hysteresis locks side when bent
  const px = -uy, py = ux;
  const gx = guideElbow.x - shoulder.x, gy = guideElbow.y - shoulder.y;
  const gLen = Math.hypot(gx, gy) || 1;
  const poleX = sideSign * 0.78 + (gx / gLen) * 0.3;
  const poleY = 0.62 + (gy / gLen) * 0.3;
  const score = poleX * px + poleY * py;
  const preferred: -1 | 1 = score >= 0 ? 1 : -1;
  const bendSign: -1 | 1 = prevBendSign !== 0 && h > 22 ? prevBendSign : preferred;

  const elbow = {
    x: shoulder.x + ux * a + px * h * bendSign,
    y: shoulder.y + uy * a + py * h * bendSign,
  };
  return { elbow, wrist, foreSlide, bendSign };
}

export interface ContinuousArmState {
  upperRot: number;
  lowerRot: number;
  upperSlide: number;
  foreSlide: number;
  ready: boolean;
}

const wrapRad = (a: number): number => {
  let d = a;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
};

/**
 * Topologically continuous elbow-bend mapping on S¹ (`[-π, π] -> [-1.95, 1.95]`):
 * linear 1:1 across normal anatomical flexion (`|a| <= 1.95`), then smoothly eases back to `0` at
 * `±π` so crossing a 3D foreshortening singularity NEVER produces a `-2 <-> +2` (`230°`) cliff snap.
 */
function safePeriodicElbowBend(rawL: number): number {
  const a = wrapRad(rawL);
  const abs = Math.abs(a);
  const limit = 1.95;
  if (abs <= limit) return a;
  const t = (abs - limit) / (Math.PI - limit);
  const smooth = 1 - t * t * (3 - 2 * t);
  return Math.sign(a) * limit * smooth;
}

/**
 * Branch-free continuous rigid-width 2-bone arm pose solver driven directly by smooth 3D-IK
 * projections `(root2d, elbow2d, wrist2d)`. Keeps `scale === 1.0` on every frame (zero width
 * pumping), is topologically continuous across `±π` with per-frame angular slew limiting (zero
 * large-angle twitching), handles 3D foreshortening via bounded longitudinal rigid sliding, and
 * clamps wrist heading within anatomical human flexion (`±0.34 rad`) of the rendered forearm cuff.
 */
export function stepContinuousRigidArm(
  rest: { shoulder: Point2D; elbow: Point2D; wrist: Point2D },
  root2d: Point2D,
  elbow2d: Point2D,
  wrist2d: Point2D,
  rawHeading: number,
  state: ContinuousArmState,
): {
  upperRot: number;
  lowerRot: number;
  lowerTx: number;
  lowerTy: number;
  safeHeadingFromFore: (liveForeAng: number) => number;
} {
  const restUpperAng = Math.atan2(rest.elbow.y - rest.shoulder.y, rest.elbow.x - rest.shoulder.x);
  const restLowerAng = Math.atan2(rest.wrist.y - rest.elbow.y, rest.wrist.x - rest.elbow.x);
  const L1 = Math.max(1, Math.hypot(rest.elbow.x - rest.shoulder.x, rest.elbow.y - rest.shoulder.y));
  const L2 = Math.max(1, Math.hypot(rest.wrist.x - rest.elbow.x, rest.wrist.y - rest.elbow.y));

  const liveU = Math.hypot(elbow2d.x - root2d.x, elbow2d.y - root2d.y);
  const liveL = Math.hypot(wrist2d.x - elbow2d.x, wrist2d.y - elbow2d.y);
  const liveUpperAng = liveU > 4 ? Math.atan2(elbow2d.y - root2d.y, elbow2d.x - root2d.x) : restUpperAng;
  const liveLowerAng = liveL > 4 ? Math.atan2(wrist2d.y - elbow2d.y, wrist2d.x - elbow2d.x) : liveUpperAng + wrapRad(restLowerAng - restUpperAng);

  const rawU = wrapRad(liveUpperAng - restUpperAng);
  const targetL = safePeriodicElbowBend(liveLowerAng - restLowerAng - rawU);
  const targetUSlide = Math.max(-16, Math.min(4, liveU - L1));
  const targetFSlide = Math.max(-20, Math.min(4, liveL - L2));

  if (!state.ready) {
    state.upperRot = rawU;
    state.lowerRot = targetL;
    state.upperSlide = targetUSlide;
    state.foreSlide = targetFSlide;
    state.ready = true;
  } else {
    // Continuous unwrap + bounded per-frame angular slew (≤0.24 rad/frame) makes 1-frame twitch impossible
    const du = Math.max(-0.24, Math.min(0.24, wrapRad(rawU - state.upperRot) * 0.48));
    const dl = Math.max(-0.24, Math.min(0.24, (targetL - state.lowerRot) * 0.45));
    state.upperRot += du;
    state.lowerRot += dl;
    state.upperSlide += Math.max(-4, Math.min(4, (targetUSlide - state.upperSlide) * 0.38));
    state.foreSlide += Math.max(-4, Math.min(4, (targetFSlide - state.foreSlide) * 0.38));
  }

  const slideAng = restLowerAng + state.lowerRot;
  const lowerTx = Math.cos(restUpperAng) * state.upperSlide + Math.cos(slideAng) * state.foreSlide;
  const lowerTy = Math.sin(restUpperAng) * state.upperSlide + Math.sin(slideAng) * state.foreSlide;

  return {
    upperRot: state.upperRot,
    lowerRot: state.lowerRot,
    lowerTx,
    lowerTy,
    safeHeadingFromFore: (liveForeAng: number) =>
      liveForeAng + Math.max(-0.34, Math.min(0.34, wrapRad(rawHeading - liveForeAng))),
  };
}

/**
 * Fuses Rosewatch's `upperLeft/Right` and `lowerLeft/Right` into ONE seamless 2x chiffon sleeve
 * texture using a premultiplied convex partition strictly inside the 100%-overlap full-width band
 * (`artY = 310..322`), preventing both double-alpha darkening and inner-elbow notch shaving.
 */
export function buildRosewatchSleeveCanvas(atlas: HTMLImageElement, side: Side): HTMLCanvasElement {
  const [rx, ry, rw, rh] = ROSEWATCH_SLEEVE_RECT[side];
  const w = rw * 2, h = rh * 2;
  const makeLayer = (partName: keyof typeof rosewatchParts): ImageData | null => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    const [sx, sy, sw, sh, ax, ay] = rosewatchParts[partName];
    ctx.drawImage(atlas, sx, sy, sw, sh, (ax - rx) * 2, (ay - ry) * 2, sw, sh);
    const data = ctx.getImageData(0, 0, w, h);
    c.width = 1; c.height = 1;
    return data;
  };
  const out = document.createElement('canvas');
  out.width = w; out.height = h;
  const ctx = out.getContext('2d');
  const upper = makeLayer(side === 'left' ? 'upperLeft' : 'upperRight');
  const lower = makeLayer(side === 'left' ? 'lowerLeft' : 'lowerRight');
  if (!ctx || !upper || !lower) return out;

  const img = ctx.createImageData(w, h);
  const a = upper.data, b = lower.data, o = img.data;
  // Both upper & lower share 100% identical full sleeve width across artY = 310..322 (zero inner notch)
  const y0 = 310, y1 = 322;
  for (let py = 0; py < h; py++) {
    const artY = ry + py * 0.5;
    const raw = Math.max(0, Math.min(1, (artY - y0) / (y1 - y0)));
    const t = raw * raw * (3 - 2 * raw);
    const wA = 1 - t, wB = t;
    for (let px = 0; px < w; px++) {
      const i = (py * w + px) * 4;
      const aA = a[i + 3], aB = b[i + 3];
      const outA = wA * aA + wB * aB;
      if (outA < 0.5) continue;
      const pA = wA * aA, pB = wB * aB, inv = 1 / (pA + pB);
      o[i] = Math.round((a[i] * pA + b[i] * pB) * inv);
      o[i + 1] = Math.round((a[i + 1] * pA + b[i + 1] * pB) * inv);
      o[i + 2] = Math.round((a[i + 2] * pA + b[i + 2] * pB) * inv);
      o[i + 3] = Math.round(outA);
    }
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

/** Capsule seed used by `bakeGeodesicWeights` to flood-fill bone distances strictly through opaque pixels. */
export interface GeodesicBoneSeed {
  boneIdx: number;
  ax: number;
  ay: number;
  bx: number;
  by: number;
  /** Core seed radius in 1x art px where geodesic distance starts at 0. */
  radius: number;
  /** Gaussian geodesic falloff length in 1x art px controlling joint bend softness. */
  falloff: number;
}

/** Downsampled alpha mask used for geodesic weight baking and empty-space triangle pruning. */
export interface AlphaMaskGrid {
  data: Uint8Array;
  width: number;
  height: number;
}

/** Downsamples a 2D canvas's alpha channel onto a compact `(gridW x gridH)` byte mask. */
export function sampleAlphaGridFromCanvas(
  canvas: HTMLCanvasElement,
  gridW: number,
  gridH: number,
): Uint8Array {
  const c = document.createElement('canvas');
  c.width = gridW;
  c.height = gridH;
  const ctx = c.getContext('2d');
  const out = new Uint8Array(gridW * gridH);
  if (!ctx) return out;
  ctx.drawImage(canvas, 0, 0, gridW, gridH);
  const data = ctx.getImageData(0, 0, gridW, gridH).data;
  for (let i = 0; i < out.length; i++) out[i] = data[i * 4 + 3];
  c.width = 1;
  c.height = 1;
  return out;
}

function pointToSegDist(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq));
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

/**
 * Prunes completely transparent background quads from a `PlaneGeometry` index buffer so no mesh
 * triangle can ever bridge across empty gaps (armpits, wrist-to-tail air, inter-leg gap).
 */
export function pruneTransparentQuads(
  geometry: THREE.PlaneGeometry,
  segX: number,
  segY: number,
  mask: AlphaMaskGrid,
  alphaThreshold = 6,
): void {
  const kept: number[] = [];
  const stride = segX + 1;
  const gw = mask.width, gh = mask.height, d = mask.data;
  for (let iy = 0; iy < segY; iy++) {
    // PlaneGeometry rows run top-to-bottom (iy=0 is top y=+0.5, matching canvas row 0)
    const y0 = Math.max(0, Math.floor((iy / segY) * gh));
    const y1 = Math.min(gh - 1, Math.ceil(((iy + 1) / segY) * gh));
    for (let ix = 0; ix < segX; ix++) {
      const x0 = Math.max(0, Math.floor((ix / segX) * gw));
      const x1 = Math.min(gw - 1, Math.ceil(((ix + 1) / segX) * gw));
      let hasOpaque = false;
      for (let py = y0; py <= y1 && !hasOpaque; py++) {
        const row = py * gw;
        for (let px = x0; px <= x1; px++) {
          if (d[row + px] >= alphaThreshold) { hasOpaque = true; break; }
        }
      }
      if (!hasOpaque) continue;
      const a = iy * stride + ix;
      const b = a + stride;
      const c = b + 1;
      const e = a + 1;
      kept.push(a, b, e, b, c, e);
    }
  }
  if (kept.length > 0) geometry.setIndex(kept);
}

/**
 * Bakes Alpha-aware geodesic bone weights via 8-connected Dijkstra strictly through opaque pixels.
 * Uses a tight 1-cell silhouette halo so AA edge vertices inherit their touching limb's exact weight
 * without bridging across narrow armpit or tail-to-wrist gaps.
 */
export function bakeGeodesicWeights(
  alpha: Uint8Array,
  gridW: number,
  gridH: number,
  artRect: readonly [number, number, number, number],
  boneCount: number,
  seeds: readonly GeodesicBoneSeed[],
  alphaThreshold = 20,
): (artX: number, artY: number) => readonly number[] {
  const [rx, ry, rw, rh] = artRect;
  const cellW = rw / gridW, cellH = rh / gridH;
  const stepX = cellW, stepY = cellH, stepD = Math.hypot(cellW, cellH);
  const total = gridW * gridH;
  const opaque = new Uint8Array(total);
  for (let i = 0; i < total; i++) opaque[i] = alpha[i] >= alphaThreshold ? 1 : 0;

  // Full-grid Voronoi BFS from opaque pixels: every transparent vertex on a kept silhouette quad
  // inherits the exact geodesic weights of its closest opaque pixel (never jumping across gaps).
  const nearest = new Int32Array(total).fill(-1);
  const q = new Int32Array(total);
  let qHead = 0, qTail = 0;
  for (let i = 0; i < total; i++) {
    if (opaque[i]) { nearest[i] = i; q[qTail++] = i; }
  }
  const n4x = [-1, 1, 0, 0], n4y = [0, 0, -1, 1];
  while (qHead < qTail) {
    const cur = q[qHead++];
    const cx = cur % gridW, cy = (cur - cx) / gridW;
    for (let k = 0; k < 4; k++) {
      const nx = cx + n4x[k], ny = cy + n4y[k];
      if (nx < 0 || nx >= gridW || ny < 0 || ny >= gridH) continue;
      const ni = ny * gridW + nx;
      if (nearest[ni] === -1) {
        nearest[ni] = nearest[cur];
        q[qTail++] = ni;
      }
    }
  }

  const INF = 1e9;
  const distMaps: Float32Array[] = Array.from({ length: boneCount }, () => new Float32Array(total).fill(INF));
  const falloffs = new Float32Array(boneCount).fill(24);
  const heapIdx = new Int32Array(total * 2);
  const heapDist = new Float32Array(total * 2);
  const d8x = [-1, 1, 0, 0, -1, 1, -1, 1];
  const d8y = [0, 0, -1, 1, -1, -1, 1, 1];
  const d8c = [stepX, stepX, stepY, stepY, stepD, stepD, stepD, stepD];

  for (let b = 0; b < boneCount; b++) {
    const bSeeds = seeds.filter((s) => s.boneIdx === b);
    if (bSeeds.length === 0) continue;
    falloffs[b] = bSeeds[0].falloff;
    const dist = distMaps[b];
    let hSize = 0;
    const push = (idx: number, d: number) => {
      let i = hSize++;
      heapIdx[i] = idx;
      heapDist[i] = d;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heapDist[p] <= heapDist[i]) break;
        const ti = heapIdx[p], td = heapDist[p];
        heapIdx[p] = heapIdx[i]; heapDist[p] = heapDist[i];
        heapIdx[i] = ti; heapDist[i] = td;
        i = p;
      }
    };

    for (let cy = 0; cy < gridH; cy++) {
      const artY = ry + (cy + 0.5) * cellH;
      for (let cx = 0; cx < gridW; cx++) {
        const ci = cy * gridW + cx;
        if (!opaque[ci]) continue;
        const artX = rx + (cx + 0.5) * cellW;
        let best = INF;
        for (const s of bSeeds) {
          const d = pointToSegDist(artX, artY, s.ax, s.ay, s.bx, s.by) - s.radius;
          if (d < best) best = d;
        }
        if (best <= 0) { dist[ci] = 0; push(ci, 0); }
      }
    }

    while (hSize > 0) {
      const u = heapIdx[0], du = heapDist[0];
      hSize--;
      if (hSize > 0) {
        heapIdx[0] = heapIdx[hSize]; heapDist[0] = heapDist[hSize];
        let i = 0;
        while (true) {
          const l = (i << 1) + 1, r = l + 1;
          let sm = i;
          if (l < hSize && heapDist[l] < heapDist[sm]) sm = l;
          if (r < hSize && heapDist[r] < heapDist[sm]) sm = r;
          if (sm === i) break;
          const ti = heapIdx[i], td = heapDist[i];
          heapIdx[i] = heapIdx[sm]; heapDist[i] = heapDist[sm];
          heapIdx[sm] = ti; heapDist[sm] = td;
          i = sm;
        }
      }
      if (du > dist[u] + 1e-4) continue;
      const ux = u % gridW, uy = (u - ux) / gridW;
      for (let k = 0; k < 8; k++) {
        const nx = ux + d8x[k], ny = uy + d8y[k];
        if (nx < 0 || nx >= gridW || ny < 0 || ny >= gridH) continue;
        const v = ny * gridW + nx;
        if (!opaque[v]) continue;
        const nd = du + d8c[k];
        if (nd < dist[v]) { dist[v] = nd; push(v, nd); }
      }
    }
  }

  return (artX: number, artY: number): readonly number[] => {
    const cx = Math.max(0, Math.min(gridW - 1, Math.floor((artX - rx) / cellW)));
    const cy = Math.max(0, Math.min(gridH - 1, Math.floor((artY - ry) / cellH)));
    const cell = nearest[cy * gridW + cx];
    const w = new Array<number>(boneCount).fill(0);
    if (cell < 0) {
      let bestB = 0, bestD = INF;
      for (const s of seeds) {
        const d = pointToSegDist(artX, artY, s.ax, s.ay, s.bx, s.by);
        if (d < bestD) { bestD = d; bestB = s.boneIdx; }
      }
      w[bestB] = 1;
      return w;
    }
    let minD = INF;
    for (let b = 0; b < boneCount; b++) {
      if (distMaps[b][cell] < minD) minD = distMaps[b][cell];
    }
    if (minD >= INF * 0.5) { w[0] = 1; return w; }
    for (let b = 0; b < boneCount; b++) {
      const d = distMaps[b][cell];
      if (d >= INF * 0.5) continue;
      const rel = Math.max(0, d - minD) / Math.max(4, falloffs[b]);
      if (rel < 4.5) w[b] = Math.exp(-(rel * rel) * 1.6);
    }
    return w;
  };
}

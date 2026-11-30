import * as THREE from 'three';
import { rosewatchParts } from './rosewatchParts';
import { armRest, project, type Side } from './rosewatchRig';

/** 1x art-space bounding rects for Rosewatch's fused continuous 2-bone chiffon sleeves. */
export const ROSEWATCH_SLEEVE_RECT: Record<Side, readonly [number, number, number, number]> = {
  left: [138, 186, 98, 224],
  right: [324, 184, 96, 224],
};

/**
 * Fuses Rosewatch's `upperLeft/Right` and `lowerLeft/Right` into ONE seamless 2x chiffon sleeve
 * texture using a premultiplied convex partition across the elbow, preventing double-alpha darkening.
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
  const elbowY = project(armRest[side].elbow).y;
  const y0 = elbowY - 9, y1 = elbowY + 9;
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

import * as THREE from 'three';

/** CPU Alpha-EDT volume field baking options. */
export interface VolumeBakeOptions {
  alphaThreshold?: number;
  macroRadius?: number;
  limbRadius?: number;
  macroWeight?: number;
  cushionPower?: number;
  detailStrength?: number;
  normalStrength?: number;
  aoStrength?: number;
  /** Normalized `[x0, y0, x1, y1]` regions where high-pass micro-detail is suppressed. */
  excludeRects?: readonly (readonly [number, number, number, number])[];
  /** Optional thickness multiplier callback evaluated at normalized `(nx, ny)` in `[0, 1]`. */
  anatomicBoost?: (nx: number, ny: number) => number;
}

/** Options for baking a cached `THREE.DataTexture` volume field from an image or canvas. */
export interface VolumeTextureOptions extends VolumeBakeOptions {
  maxDim?: number;
  cacheKey?: string;
  /** Source-pixel `[sx, sy, sw, sh]` atlas sub-rects baked in isolated 1px-padded slots. */
  atlasRegions?: readonly (readonly [number, number, number, number])[];
}

const EDT_INF = 1e15;
// 5x5 offsets sorted by ascending squared Euclidean distance for 2px Voronoi silhouette dilation.
const VORONOI_2PX = new Int8Array([
  -1, 0, 1, 0, 0, -1, 0, 1, -1, -1, 1, -1, -1, 1, 1, 1, -2, 0, 2, 0, 0, -2, 0, 2,
  -2, -1, 2, -1, -2, 1, 2, 1, -1, -2, 1, -2, -1, 2, 1, 2, -2, -2, 2, -2, -2, 2, 2, 2,
]);

// Module-level reusable scratch buffers to minimize GC pressure across bakes.
let edtF = new Float32Array(0), edtG = new Float32Array(0), edtV = new Int32Array(0), edtZ = new Float64Array(0);
let sInside = new Uint8Array(0), sLuma = new Float32Array(0), sTmp = new Float32Array(0);
let sBufA = new Float32Array(0), sBufB = new Float32Array(0);
let scratchCanvas: HTMLCanvasElement | null = null, scratchCtx: CanvasRenderingContext2D | null = null;
let neutralVolumeTex: THREE.DataTexture | null = null;
const texCache = new WeakMap<HTMLImageElement | HTMLCanvasElement, Map<string, THREE.DataTexture>>();

const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const clampByte = (v: number): number => (v < 0 ? 0 : v > 255 ? 255 : v);
const smoothstep = (e0: number, e1: number, x: number): number => {
  const t = clamp01((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
};
const inRects = (nx: number, ny: number, rects: readonly (readonly [number, number, number, number])[]): boolean => {
  for (let r = 0; r < rects.length; r++) {
    const rc = rects[r];
    if (nx >= rc[0] && nx <= rc[2] && ny >= rc[1] && ny <= rc[3]) return true;
  }
  return false;
};

function edt1d(f: Float32Array, n: number, out: Float32Array, v: Int32Array, z: Float64Array): void {
  let k = -1;
  for (let q = 0; q < n; q++) {
    const fq = f[q];
    if (fq >= EDT_INF) continue;
    if (k < 0) { k = 0; v[0] = q; z[0] = -Infinity; z[1] = Infinity; continue; }
    let s = 0;
    while (true) {
      const vk = v[k];
      s = ((fq + q * q) - (f[vk] + vk * vk)) / (2 * (q - vk));
      if (s <= z[k]) k--; else break;
    }
    v[++k] = q; z[k] = s; z[k + 1] = Infinity;
  }
  if (k < 0) { out.fill(EDT_INF, 0, n); return; }
  for (let q = 0, idx = 0; q < n; q++) {
    while (z[idx + 1] < q) idx++;
    const d = q - v[idx];
    out[q] = d * d + f[v[idx]];
  }
}

function computeSquaredEDT2DInto(inside: Uint8Array, width: number, height: number, out: Float32Array): void {
  const n = width * height, ph = height + 2, pw = width + 2, len = Math.max(pw, ph);
  if (edtF.length < len) {
    edtF = new Float32Array(len); edtG = new Float32Array(len);
    edtV = new Int32Array(len); edtZ = new Float64Array(len + 1);
  }
  if (sTmp.length < n) sTmp = new Float32Array(n);
  // Pass 1 (columns) & Pass 2 (rows) with virtual 1px transparent border around all edges.
  edtF[0] = 0; edtF[height + 1] = 0;
  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) edtF[y + 1] = inside[y * width + x] > 0 ? EDT_INF : 0;
    edt1d(edtF, ph, edtG, edtV, edtZ);
    for (let y = 0; y < height; y++) sTmp[y * width + x] = edtG[y + 1];
  }
  edtF[0] = 0; edtF[width + 1] = 0;
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) edtF[x + 1] = sTmp[row + x];
    edt1d(edtF, pw, edtG, edtV, edtZ);
    for (let x = 0; x < width; x++) out[row + x] = edtG[x + 1];
  }
}

/**
 * Exact O(W*H) 2D squared Euclidean Distance Transform (Felzenszwalb & Huttenlocher, 2012)
 * with a virtual 1px transparent border around all canvas edges.
 */
export function computeSquaredEDT2D(inside: Uint8Array, width: number, height: number): Float32Array {
  if (width <= 0 || height <= 0) return new Float32Array(0);
  const out = new Float32Array(width * height);
  computeSquaredEDT2DInto(inside, width, height, out);
  return out;
}

function blurAxis(src: Float32Array, dst: Float32Array, w: number, h: number, vert: boolean, mask?: Uint8Array): void {
  const step = vert ? w : 1;
  for (let y = 0; y < h; y++) {
    for (let x = 0, i = y * w; x < w; x++, i++) {
      const hasP = vert ? y > 0 : x > 0, hasN = vert ? y + 1 < h : x + 1 < w;
      if (!mask) {
        dst[i] = 0.25 * (hasP ? src[i - step] : 0) + 0.5 * src[i] + 0.25 * (hasN ? src[i + step] : 0);
      } else if (mask[i] === 0) {
        dst[i] = 0;
      } else {
        const lp = hasP && mask[i - step] > 0 ? 0.25 : 0, ln = hasN && mask[i + step] > 0 ? 0.25 : 0;
        dst[i] = (0.5 * src[i] + lp * (hasP ? src[i - step] : 0) + ln * (hasN ? src[i + step] : 0)) / (0.5 + lp + ln);
      }
    }
  }
}
function blur3Tap(src: Float32Array, dst: Float32Array, tmp: Float32Array, w: number, h: number, passes: number, mask?: Uint8Array): void {
  for (let p = 0; p < passes; p++) { blurAxis(p === 0 ? src : dst, tmp, w, h, false, mask); blurAxis(tmp, dst, w, h, true, mask); }
}

/**
 * Bakes an RGBA8 volume field (`R/G` OpenGL tangent normal, `B` cushion height, `A` cavity AO)
 * with ink-safe high-pass micro-relief, `excludeRects` suppression, and 2px Voronoi dilation.
 */
export function bakeVolumeFieldRGBA(
  rgba: Uint8ClampedArray | Uint8Array, width: number, height: number, opts?: VolumeBakeOptions,
): Uint8Array {
  const n = width * height;
  if (width <= 0 || height <= 0) return new Uint8Array(0);
  if (sInside.length < n) {
    sInside = new Uint8Array(n); sLuma = new Float32Array(n);
    sTmp = new Float32Array(n); sBufA = new Float32Array(n); sBufB = new Float32Array(n);
  }
  const inside = sInside, luma = sLuma, tmp = sTmp, bufA = sBufA, bufB = sBufB;
  const {
    alphaThreshold = 24, detailStrength = 0.14, normalStrength = 2.2, aoStrength = 0.42, excludeRects, anatomicBoost,
  } = opts ?? {};
  const macroRadius = Math.max(1, opts?.macroRadius ?? Math.max(10, Math.min(width, height) * 0.16));
  const limbRadius = Math.max(1, opts?.limbRadius ?? Math.max(4, macroRadius * 0.34));
  const macroWeight = clamp01(opts?.macroWeight ?? 0.62), limbWeight = 1 - macroWeight;
  const cushionPower = Math.max(0.25, opts?.cushionPower ?? 1.9);
  const inv255 = 1 / 255, invW = 1 / width, invH = 1 / height;

  for (let i = 0; i < n; i++) {
    const o = i * 4, a = rgba[o + 3];
    inside[i] = alphaThreshold > 0 ? (a >= alphaThreshold ? 1 : 0) : (a > 0 ? 1 : 0);
    luma[i] = (0.2126 * rgba[o] + 0.7152 * rgba[o + 1] + 0.0722 * rgba[o + 2]) * inv255;
  }

  // Exact squared EDT -> dual-scale spherical cushion height (bufB) -> 2-pass ridge smoothing.
  computeSquaredEDT2DInto(inside, width, height, bufA);
  const invMacro = 1 / macroRadius, invLimb = 1 / limbRadius;
  for (let y = 0; y < height; y++) {
    const ny = (y + 0.5) * invH;
    for (let x = 0, i = y * width; x < width; x++, i++) {
      if (inside[i] === 0) { bufB[i] = 0; continue; }
      const d = Math.sqrt(bufA[i]), rM = Math.min(1, d * invMacro), omL = 1 - Math.min(1, d * invLimb);
      let h = macroWeight * Math.pow(Math.max(0, 1 - Math.pow(1 - rM, cushionPower)), 0.55)
        + limbWeight * Math.sqrt(Math.max(0, 1 - omL * omL));
      if (anatomicBoost) {
        const boost = anatomicBoost((x + 0.5) * invW, ny);
        if (Number.isFinite(boost) && boost > 0) h *= boost;
      }
      bufB[i] = h;
    }
  }
  blur3Tap(bufB, bufB, tmp, width, height, 2);
  for (let i = 0; i < n; i++) if (inside[i] === 0) bufB[i] = 0;

  // Ink-protected high-pass micro-detail (zeroed in excludeRects) -> final height in bufA.
  if (detailStrength !== 0) {
    blur3Tap(luma, bufA, tmp, width, height, 2, inside);
    const rects = excludeRects && excludeRects.length > 0 ? excludeRects : null;
    for (let y = 0; y < height; y++) {
      const ny = (y + 0.5) * invH;
      for (let x = 0, i = y * width; x < width; x++, i++) {
        if (inside[i] === 0) { bufA[i] = 0; continue; }
        const hBase = bufB[i], L = luma[i];
        bufA[i] = rects && inRects((x + 0.5) * invW, ny, rects)
          ? hBase
          : Math.max(0, hBase + detailStrength * (L - bufA[i]) * smoothstep(0.18, 0.38, L) * smoothstep(0.1, 0.35, hBase));
      }
    }
  } else {
    bufA.set(bufB.subarray(0, n));
  }

  // Local average height (bufB) -> Scharr 3x3 OpenGL tangent normals + cavity AO -> RGBA8.
  blur3Tap(bufA, bufB, tmp, width, height, 2);
  const out = new Uint8Array(n * 4);
  const scharrNorm = (normalStrength * Math.max(1, Math.sqrt(macroRadius / 10))) / 32;
  for (let y = 0; y < height; y++) {
    const row = y * width, rowU = row - width, rowD = row + width, hasU = y > 0, hasD = y + 1 < height;
    for (let x = 0; x < width; x++) {
      const i = row + x, o = i * 4;
      if (inside[i] === 0) { out[o] = 128; out[o + 1] = 128; out[o + 2] = 0; out[o + 3] = 255; continue; }
      const hasL = x > 0, hasR = x + 1 < width;
      const tl = hasU && hasL ? bufA[rowU + x - 1] : 0, tm = hasU ? bufA[rowU + x] : 0, tr = hasU && hasR ? bufA[rowU + x + 1] : 0;
      const ml = hasL ? bufA[i - 1] : 0, mr = hasR ? bufA[i + 1] : 0;
      const bl = hasD && hasL ? bufA[rowD + x - 1] : 0, bm = hasD ? bufA[rowD + x] : 0, br = hasD && hasR ? bufA[rowD + x + 1] : 0;
      // OpenGL tangent frame: +X right (-dh/dx), +Y up (-dh/dY_up = +dh/dy_down), +Z toward viewer.
      const nxRaw = -(3 * (tr - tl) + 10 * (mr - ml) + 3 * (br - bl)) * scharrNorm;
      const nyRaw = (3 * (bl - tl) + 10 * (bm - tm) + 3 * (br - tr)) * scharrNorm;
      const invLen = 1 / Math.hypot(nxRaw, nyRaw, 1), h = bufA[i];
      const ao = Math.max(0.48, 1 - Math.min(1, Math.max(0, bufB[i] - h) * 3.2 + (1 - smoothstep(0, 0.45, h)) * 0.22) * aoStrength);
      out[o] = clampByte(Math.round((nxRaw * invLen * 0.5 + 0.5) * 255));
      out[o + 1] = clampByte(Math.round((nyRaw * invLen * 0.5 + 0.5) * 255));
      out[o + 2] = clampByte(Math.round(clamp01(h) * 255));
      out[o + 3] = clampByte(Math.round(clamp01(ao) * 255));
    }
  }
  // 2px Voronoi silhouette dilation to eliminate LinearFilter transparent-edge artifacts.
  for (let y = 0; y < height; y++) {
    for (let x = 0, i = y * width; x < width; x++, i++) {
      if (inside[i] > 0) continue;
      for (let k = 0; k < VORONOI_2PX.length; k += 2) {
        const nx = x + VORONOI_2PX[k], ny = y + VORONOI_2PX[k + 1];
        if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
        const ni = ny * width + nx;
        if (inside[ni] === 0) continue;
        const d = i * 4, s = ni * 4;
        out[d] = out[s]; out[d + 1] = out[s + 1]; out[d + 2] = out[s + 2]; out[d + 3] = out[s + 3];
        break;
      }
    }
  }
  return out;
}

function createVolumeDataTexture(data: Uint8Array, width: number, height: number): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
  tex.colorSpace = THREE.NoColorSpace;
  tex.minFilter = tex.magFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.generateMipmaps = false; tex.flipY = true; tex.needsUpdate = true;
  return tex;
}

/** Returns the singleton 1x1 neutral volume texture (`[128, 128, 128, 255]`). */
export function getNeutralVolumeTexture(): THREE.DataTexture {
  return (neutralVolumeTex ??= createVolumeDataTexture(new Uint8Array([128, 128, 128, 255]), 1, 1));
}

function getScratchContext(w: number, h: number): CanvasRenderingContext2D | null {
  if (typeof document === 'undefined') return null;
  if (!scratchCanvas) { scratchCanvas = document.createElement('canvas'); scratchCtx = scratchCanvas.getContext('2d', { willReadFrequently: true }); }
  if (!scratchCtx) return null;
  if (scratchCanvas.width < w) scratchCanvas.width = w;
  if (scratchCanvas.height < h) scratchCanvas.height = h;
  return scratchCtx;
}

/**
 * Bakes and caches a `THREE.DataTexture` volume field from an image or canvas source.
 * Supports `maxDim` downscaling, `WeakMap` caching (`cacheKey`), and 1px-padded `atlasRegions` isolation.
 */
export function bakeVolumeTextureFromSource(
  source: HTMLImageElement | HTMLCanvasElement, opts?: VolumeTextureOptions,
): THREE.DataTexture {
  if (typeof document === 'undefined') return getNeutralVolumeTexture();
  const srcW = 'naturalWidth' in source ? (source.complete ? source.naturalWidth : 0) : source.width;
  const srcH = 'naturalHeight' in source ? (source.complete ? source.naturalHeight : 0) : source.height;
  if (!(srcW > 0 && srcH > 0)) return getNeutralVolumeTexture();

  const maxDim = Math.max(1, Math.round(opts?.maxDim ?? 256)), regions = opts?.atlasRegions;
  const key = opts?.cacheKey ?? `${maxDim}|${regions ? regions.length : 'full'}`;
  let byKey = texCache.get(source);
  const cached = byKey?.get(key);
  if (cached) return cached;
  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const dstW = Math.max(1, Math.round(srcW * scale)), dstH = Math.max(1, Math.round(srcH * scale));
  let baked: Uint8Array;
  if (regions && regions.length > 0) {
    const scaleX = dstW / srcW, scaleY = dstH / srcH, alphaThresh = opts?.alphaThreshold ?? 24;
    baked = new Uint8Array(dstW * dstH * 4);
    for (let i = 0; i < dstW * dstH; i++) { const o = i * 4; baked[o] = 128; baked[o + 1] = 128; baked[o + 3] = 255; }
    const opaqueWritten = new Uint8Array(dstW * dstH);
    for (const [rx, ry, rwSrc, rhSrc] of regions) {
      const sx = Math.max(0, rx), sy = Math.max(0, ry), sw = Math.min(srcW, rx + rwSrc) - sx, sh = Math.min(srcH, ry + rhSrc) - sy;
      if (sw <= 0 || sh <= 0) continue;
      const dx0 = Math.max(0, Math.floor(sx * scaleX)), dy0 = Math.max(0, Math.floor(sy * scaleY));
      const rw = Math.min(dstW, Math.ceil((sx + sw) * scaleX)) - dx0, rh = Math.min(dstH, Math.ceil((sy + sh) * scaleY)) - dy0;
      if (rw <= 0 || rh <= 0) continue;
      const slotW = rw + 2, slotH = rh + 2, ctx = getScratchContext(slotW, slotH);
      if (!ctx) return getNeutralVolumeTexture();
      ctx.clearRect(0, 0, slotW, slotH);
      ctx.drawImage(source, sx, sy, sw, sh, 1, 1, rw, rh);
      const slotRgba = ctx.getImageData(0, 0, slotW, slotH).data;
      const regionExclude = opts?.excludeRects?.flatMap((er) => {
        const ix0 = Math.max(sx, er[0] * srcW), iy0 = Math.max(sy, er[1] * srcH);
        const ix1 = Math.min(sx + sw, er[2] * srcW), iy1 = Math.min(sy + sh, er[3] * srcH);
        return ix1 > ix0 && iy1 > iy0
          ? [[(((ix0 - sx) / sw) * rw + 1) / slotW, (((iy0 - sy) / sh) * rh + 1) / slotH, (((ix1 - sx) / sw) * rw + 1) / slotW, (((iy1 - sy) / sh) * rh + 1) / slotH] as const] : [];
      });
      const slotOut = bakeVolumeFieldRGBA(slotRgba, slotW, slotH, {
        ...opts, excludeRects: regionExclude,
        anatomicBoost: opts?.anatomicBoost
          ? (snx, sny) => opts.anatomicBoost!((sx + ((snx * slotW - 1) / rw) * sw) / srcW, (sy + ((sny * slotH - 1) / rh) * sh) / srcH) : undefined,
      });
      for (let y = 0; y < rh; y++) {
        for (let x = 0; x < rw; x++) {
          const srcI = (y + 1) * slotW + (x + 1), dstI = (dy0 + y) * dstW + (dx0 + x);
          const isOpaque = alphaThresh > 0 ? slotRgba[srcI * 4 + 3] >= alphaThresh : slotRgba[srcI * 4 + 3] > 0;
          if (!isOpaque && opaqueWritten[dstI] > 0) continue;
          if (isOpaque) opaqueWritten[dstI] = 1;
          const so = srcI * 4, d = dstI * 4;
          baked[d] = slotOut[so]; baked[d + 1] = slotOut[so + 1]; baked[d + 2] = slotOut[so + 2]; baked[d + 3] = slotOut[so + 3];
        }
      }
    }
  } else {
    const ctx = getScratchContext(dstW, dstH);
    if (!ctx) return getNeutralVolumeTexture();
    ctx.clearRect(0, 0, dstW, dstH);
    ctx.drawImage(source, 0, 0, srcW, srcH, 0, 0, dstW, dstH);
    baked = bakeVolumeFieldRGBA(ctx.getImageData(0, 0, dstW, dstH).data, dstW, dstH, opts);
  }
  const tex = createVolumeDataTexture(baked, dstW, dstH);
  if (!byKey) { byKey = new Map(); texCache.set(source, byKey); }
  byKey.set(key, tex);
  return tex;
}

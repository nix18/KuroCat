import { nailongParts } from './nailongParts';
import { rosewatchParts } from './rosewatchParts';

type RosewatchPartName = keyof typeof rosewatchParts;
type ColorStop = readonly [number, string];

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

const addStops = (g: CanvasGradient, stops: readonly ColorStop[]): CanvasGradient => {
  for (const [o, c] of stops) g.addColorStop(o, c);
  return g;
};
const makeLinear = (ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, s: readonly ColorStop[]) =>
  addStops(ctx.createLinearGradient(x0, y0, x1, y1), s);
const makeRadial = (ctx: CanvasRenderingContext2D, x0: number, y0: number, r0: number, x1: number, y1: number, r1: number, s: readonly ColorStop[]) =>
  addStops(ctx.createRadialGradient(x0, y0, r0, x1, y1, r1), s);

function fillOval(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, style: string, rot = 0): void {
  ctx.fillStyle = style; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2); ctx.fill();
}

function fillSoftOval(
  ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number,
  stops: readonly ColorStop[], rot = 0, atop = false, innerY = 0,
): void {
  ctx.save(); if (atop) ctx.globalCompositeOperation = 'source-atop';
  ctx.translate(x, y); if (rot) ctx.rotate(rot); ctx.scale(1, ry / Math.max(0.5, rx));
  ctx.fillStyle = makeRadial(ctx, 0, innerY * rx, rx * 0.08, 0, 0, rx, stops);
  ctx.fillRect(-rx, -rx, rx * 2, rx * 2); ctx.restore();
}

function fillAtopLinearRect(
  ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number,
  rx: number, ry: number, rw: number, rh: number, stops: readonly ColorStop[],
): void {
  ctx.save(); ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = makeLinear(ctx, x0, y0, x1, y1, stops); ctx.fillRect(rx, ry, rw, rh); ctx.restore();
}

function fillLidShadow(
  ctx: CanvasRenderingContext2D, halfW: number, topY: number, botY: number, archDip: number, stops: readonly ColorStop[],
): void {
  ctx.fillStyle = makeLinear(ctx, 0, topY, 0, botY, stops);
  ctx.beginPath(); ctx.moveTo(-halfW, topY - 1); ctx.lineTo(halfW, topY - 1);
  ctx.lineTo(halfW, botY); ctx.quadraticCurveTo(0, botY - archDip, -halfW, botY); ctx.closePath(); ctx.fill();
}

function strokeQuad(
  ctx: CanvasRenderingContext2D, x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, color: string, width: number,
): void {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x0, y0); ctx.quadraticCurveTo(cx, cy, x1, y1); ctx.stroke();
}

/** Expression parameters for compositing Rosewatch's 2x conformal face decal. */
export interface RosewatchFaceParams {
  now: number; gazeX: number; gazeY: number; liveYaw: number; eyeClosure: number;
  surprisedFace: number; cheering: number; bowed: number; puzzled: number; huff: number;
  shy: number; petAmount: number; hoverWarmth: number; yawn: number; sparkleX: number; sparkleY: number;
  eyeClosureL?: number; eyeClosureR?: number; virtualYaw?: number; virtualPitch?: number;
  upperLidOffset?: number; pupilScale?: number; hairFloat?: number; lightShiftX?: number;
}

/** Expression parameters for compositing Nailong's 2x conformal face decal. */
export interface NailongFaceParams {
  now: number; gazeX: number; gazeY: number; eyeClosure: number; surprisedFace: number;
  cheering: number; openLaugh: number; huff: number; startled: number; shy: number;
  petAmount: number; yawn: number; sparkleLagX: number; sparkleLagY: number; classicFade?: boolean;
  eyeClosureL?: number; eyeClosureR?: number; virtualYaw?: number; virtualPitch?: number;
  upperLidOffset?: number; pupilScale?: number; hatLift?: number; hatTilt?: number;
  showHatShadow?: boolean; lightShiftX?: number;
}

/** Paints Rosewatch's 2x eyeless head sprite with multi-plane spherical Live2D parallax features. */
export function paintRosewatchFaceDecal(
  ctx: CanvasRenderingContext2D, w: number, h: number, atlas: HTMLImageElement, f: RosewatchFaceParams,
): void {
  const [hsx, hsy, hsw, hsh, hax, hay] = rosewatchParts.head;
  ctx.drawImage(atlas, hsx, hsy, hsw, hsh, 0, 0, w, h);
  ctx.scale(2, 2);
  ctx.translate(-hax, -hay);

  const vx = clamp(f.virtualYaw ?? f.liveYaw * 1.45, -1, 1);
  const vy = clamp(f.virtualPitch ?? f.gazeY * 0.12, -1, 1);
  const lightX = clamp(f.lightShiftX ?? vx * 0.45, -1, 1), absVx = Math.abs(vx);
  const baseX = vx * 5.2 + clamp(f.gazeX * 0.28, -1.2, 1.2);
  const baseY = vy * 3.4 + clamp(f.gazeY * 0.18, -0.9, 0.9);
  const lidDrop = clamp(f.upperLidOffset ?? 0, -0.22, 0.55);
  const pScale = clamp(f.pupilScale ?? 1, 0.75, 1.32);
  const hairFloat = clamp(f.hairFloat ?? 0, -0.4, 1.5);
  const drawPart = (name: RosewatchPartName, dx = 0, dy = 0) => {
    const [sx, sy, sw, sh, ax, ay] = rosewatchParts[name];
    ctx.drawImage(atlas, sx, sy, sw, sh, ax + dx, ay + dy, sw * 0.5, sh * 0.5);
  };

  // Far-side cool lavender-violet contour rim for spherical cheek fullness
  if (absVx > 0.05) {
    fillAtopLinearRect(ctx, vx > 0 ? 334 : 224, 134, vx > 0 ? 296 : 262, 134, 212, 92, 134, 88, [
      [0, `rgba(92, 76, 122, ${0.26 * absVx})`], [0.55, `rgba(104, 88, 132, ${0.10 * absVx})`], [1, 'rgba(114, 98, 138, 0)'],
    ]);
  }

  // Soft lavender-grey air shadow cast by bangs across forehead (y=94..116)
  const bangAlpha = clamp(0.27 - hairFloat * 0.075, 0.06, 0.30);
  const bangY = 100.5 + vy * 2.2 - hairFloat * 3.0, bangBlur = 1 + Math.max(0, hairFloat) * 0.28;
  for (const [ox, oy, rx, ry, wt] of [[-19, 2.5, 22, 10.5, 0.85], [1, 0, 26, 11.5, 1.0], [22, 2.2, 21, 10.2, 0.85]] as const) {
    fillSoftOval(ctx, 279 + ox + vx * 4.4 - lightX * 2.2, clamp(bangY + oy, 94, 116), rx, ry * bangBlur,
      [[0, `rgba(96, 82, 126, ${bangAlpha * wt})`], [0.62, `rgba(112, 96, 138, ${bangAlpha * 0.44 * wt})`], [1, 'rgba(124, 110, 148, 0)']], 0, true);
  }

  const blush = Math.max(f.shy, f.cheering * 0.38, f.petAmount * 0.55);
  if (blush >= 0.04) {
    for (const left of [true, false]) {
      const near = left ? vx : -vx;
      fillSoftOval(ctx, (left ? 250 : 306) + baseX * 0.96, 133 + baseY * 0.85 - near * 0.5, 14 * (1 + near * 0.1), 8.7,
        [[0, `rgba(222, 94, 111, ${0.52 * blush})`], [1, 'rgba(222, 94, 111, 0)']], 0, true);
    }
  }

  // Brow ridge layer (1.12x depth): near brow widens, far brow narrows + spherical arc
  const browLift = f.surprisedFace * 2.8 - f.bowed * 0.85 + f.cheering * 0.75 + f.hoverWarmth * 0.55;
  for (const left of [true, false]) {
    const bx = left ? 259 : 299, near = left ? vx : -vx, arcY = -near * 0.5 + absVx * 0.35 - vy * 0.45;
    ctx.save();
    ctx.translate(baseX * 1.12 + bx, baseY * 0.92 + arcY - browLift - (left ? 0.25 : 1.35) * f.puzzled + f.huff * 1.6 + 101);
    ctx.rotate((left ? 1 : -1) * (f.puzzled * 0.045 - f.surprisedFace * 0.055 + f.huff * 0.26) - vx * 0.025);
    ctx.scale(1 + near * 0.08, 1);
    ctx.translate(-bx, -101);
    drawPart(left ? 'browLeft' : 'browRight');
    ctx.restore();
  }

  // Eyes layer (0.92x depth): +14% near / -24% far spherical foreshortening + reverse catchlights
  for (const left of [true, false]) {
    const near = left ? vx : -vx, perspX = 1 + (near >= 0 ? near * 0.14 : near * 0.24), width = 10.7 * perspX;
    const opening = clamp(1 - clamp((left ? f.eyeClosureL : f.eyeClosureR) ?? f.eyeClosure, 0, 1), 0.025, 1);
    const baseH = 7.6 + f.surprisedFace * 0.95 + f.cheering * 0.28;
    const lowerH = baseH * opening, upperH = baseH * clamp(opening - lidDrop * 0.65, Math.min(0.08, opening), 1.15);

    ctx.save();
    ctx.translate((left ? 258.7 : 300.7) + baseX * 0.92, (left ? 118.4 : 118.9) + baseY * 0.92 - near * 0.75 + vx * vx * 0.35);
    ctx.rotate((left ? -0.08 : 0.08) + vx * 0.02);
    ctx.beginPath();
    ctx.moveTo(-width, 1.0);
    ctx.bezierCurveTo(-7.7 * perspX, -upperH * 1.5, 5.2 * perspX, -upperH * 1.5, width, 1.4);
    ctx.bezierCurveTo(5.1 * perspX, lowerH * 0.96, -5.5 * perspX, lowerH * 0.92, -width, 1.0);
    ctx.closePath();

    const openAlpha = clamp((opening - 0.22) / 0.30, 0, 1);
    if (opening > 0.22) {
      ctx.save();
      ctx.clip();
      ctx.fillStyle = makeLinear(ctx, 0, -8, 0, 7, [[0, '#a77e71'], [0.55, '#deccbd'], [1, '#f0e0d5']]);
      ctx.fillRect(-14, -14, 28, 28);

      const irisX = clamp(f.gazeX * 0.84 - vx * 0.75 + (left ? 0.7 : -0.7), -4.2, 4.2);
      const irisY = clamp(f.gazeY * 0.86 + Math.max(0, vy) * 0.65 - Math.min(0, vy) * 0.35 + lidDrop * 1.9, -3.4, 4.4);
      const irisScale = (1 + f.cheering * 0.045 - f.surprisedFace * 0.05) * mix(1, pScale, 0.22);
      ctx.save();
      ctx.translate(irisX, irisY);
      ctx.scale(irisScale * mix(1, perspX, 0.35), irisScale);
      drawPart(left ? 'irisLeft' : 'irisRight', left ? -260.2 : -297.7, left ? -118.7 : -118.9);
      fillSoftOval(ctx, 0, 0.2, 2.6 * pScale, 2.6 * pScale, [[0, 'rgba(40, 22, 32, 0.44)'], [0.65, 'rgba(54, 30, 42, 0.22)'], [1, 'rgba(54, 30, 42, 0)']]);
      fillSoftOval(ctx, lightX * 0.75, 3.35, 4.4, 2.0, [[0, `rgba(255, 226, 184, ${0.50 * openAlpha})`], [0.55, `rgba(255, 198, 178, ${0.28 * openAlpha})`], [1, 'rgba(255, 192, 170, 0)']]);
      ctx.restore();

      const lidAlpha = clamp(0.34 + lidDrop * 0.20, 0.2, 0.50) * openAlpha;
      fillLidShadow(ctx, width + 2, -upperH * 1.18, -upperH * 0.08 + 2.3 + lidDrop * 2.2, 1.8, [
        [0, `rgba(88, 56, 68, ${lidAlpha})`], [0.58, `rgba(110, 74, 86, ${lidAlpha * 0.36})`], [1, 'rgba(110, 74, 86, 0)'],
      ]);

      // Floating corneal dual catchlights with reverse parallax relative to convex cornea
      const shimmer = (0.74 + 0.26 * Math.sin(f.now * 0.0052 + (left ? 0 : 1.1))) * openAlpha;
      const hlX = irisX * 0.42 - vx * 1.2 + lightX * 0.7 + f.sparkleX;
      const hlY = irisY * 0.42 - vy * 0.55 + f.sparkleY;
      fillOval(ctx, -2.5 + hlX, -2.35 + hlY, 1.85, 1.4, `rgba(255, 250, 242, ${(0.58 + f.cheering * 0.32) * shimmer})`, -0.35);
      const secR = 0.95 + f.cheering * 0.32;
      fillOval(ctx, 2.4 + hlX * 0.72, 2.55 + hlY * 0.72, secR, secR, `rgba(255, 236, 202, ${(0.38 + f.cheering * 0.30) * shimmer})`);

      // Soft skin-matched upper-eyelid descent only during brief mid-blink (0.22..0.56) — zero bright patch
      if (opening < 0.56) {
        const lidY = mix(lowerH * 0.62, -upperH * 1.38, clamp((opening - 0.22) / 0.34, 0, 1));
        ctx.fillStyle = makeLinear(ctx, 0, -upperH * 1.5, 0, lidY + 2, [[0, '#e2c5b7'], [0.72, '#d5b0a1'], [1, '#c09688']]);
        ctx.beginPath(); ctx.moveTo(-width - 2, -upperH * 1.55); ctx.lineTo(width + 2, -upperH * 1.55);
        ctx.lineTo(width + 2, lidY); ctx.quadraticCurveTo(0, lidY + 2.0, -width - 2, lidY); ctx.closePath(); ctx.fill();
        strokeQuad(ctx, -width, lidY, 0, lidY + 1.9, width, lidY, '#523126', 1.32);
      }
      ctx.restore();
    }

    if (opening <= 0.22) {
      fillSoftOval(ctx, 0, 0.8, width * 0.92, 3.6, [[0, 'rgba(148, 104, 92, 0.14)'], [1, 'rgba(148, 104, 92, 0)']]);
      strokeQuad(ctx, -width - 0.3, 1.0, 0, f.cheering > 0.42 ? -3.4 : 4.4, width + 0.3, 1.1, '#5e382b', 1.45);
    } else {
      ctx.strokeStyle = '#523126'; ctx.lineWidth = 1.44; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-width - 0.3, 1.0);
      ctx.bezierCurveTo(-7.7 * perspX, -upperH * 1.48, 5.2 * perspX, -upperH * 1.48, width + 0.3, 1.4);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Subtle warm-porcelain nose bridge dot (1.35x highest depth) sliding across midface on turns
  const noseX = 279.2 + baseX * 1.35 + lightX * 0.8, noseY = 131.6 + baseY * 1.25;
  fillSoftOval(ctx, noseX - lightX * 0.6, noseY + 1.3, 2.3, 1.6, [[0, 'rgba(156, 102, 92, 0.12)'], [1, 'rgba(156, 102, 92, 0)']]);
  fillSoftOval(ctx, noseX, noseY, 2.2, 1.45, [[0, 'rgba(255, 246, 236, 0.28)'], [0.6, 'rgba(255, 240, 226, 0.12)'], [1, 'rgba(255, 240, 226, 0)']]);

  // Mouth layer (1.25x depth) with subtle asymmetric yaw foreshortening
  const mouthX = 278.5 + baseX * 1.25, mouthY = 144 + baseY * 1.15, mouthNarrow = 1 - absVx * 0.1;
  if (f.huff > 0.13) {
    ctx.save();
    ctx.translate(mouthX, mouthY); ctx.scale(mouthNarrow, 1); ctx.globalAlpha *= f.huff;
    fillOval(ctx, 1.6 + vx * 0.7, 1.0, 6.4, 2.4 + f.huff * 1.15, '#a45553', -0.14 + vx * 0.04);
    ctx.restore();
  } else {
    const smile = f.cheering * (1 - f.surprisedFace), open = Math.max(f.surprisedFace * 0.53, f.yawn * 0.82);
    const expr = Math.max(smile * 0.9, open);
    if (expr >= 0.08) {
      const mw = (5 + 5.6 * smile) * mouthNarrow, mh = 1 + 4.9 * open + 1.3 * smile;
      const mwL = mw * (1 + vx * 0.13), mwR = mw * (1 - vx * 0.13);
      ctx.save();
      ctx.translate(mouthX, mouthY); ctx.globalAlpha *= expr; ctx.fillStyle = '#92524e';
      ctx.beginPath();
      ctx.moveTo(-mwL, -smile * 1.8);
      ctx.bezierCurveTo(-mwL * 0.57, -mh * 0.5, mwR * 0.56, -mh * 0.5, mwR, -smile * 1.8);
      ctx.bezierCurveTo(mwR * 0.63, mh, -mwL * 0.55, mh, -mwL, -smile * 1.8);
      ctx.fill(); ctx.clip();
      fillOval(ctx, 0.5 + vx * 0.5, mh * 0.65, mw * 0.66, mh * 0.39, '#c97871');
      if (smile > 0.28) { ctx.fillStyle = 'rgba(255, 222, 207, 0.72)'; ctx.fillRect(-mwL * 0.56, -1.3, (mwL + mwR) * 0.56, 1.2); }
      ctx.restore();
    }
  }
}

const headBaseCache = new WeakMap<HTMLImageElement, HTMLCanvasElement>();

/** Builds and caches a 2x Nailong head base with a continuous plush neck cylinder so tilts never tear. */
export function getSeamlessNailongHeadBase(atlas: HTMLImageElement): HTMLCanvasElement {
  const cached = headBaseCache.get(atlas);
  if (cached) return cached;
  const [hsx, hsy, hsw, hsh] = nailongParts.head;
  const c = document.createElement('canvas');
  c.width = hsw; c.height = hsh;
  const ctx = c.getContext('2d');
  if (ctx) {
    const seamY = 212;
    ctx.drawImage(atlas, hsx, hsy, hsw, seamY, 0, 0, hsw, seamY);
    for (let y = seamY; y <= 274; y++) {
      const widen = ((y - seamY) / (274 - seamY)) * 4;
      ctx.globalAlpha = y <= 262 ? 1 : clamp(1 - (y - 262) / 13, 0, 1);
      ctx.drawImage(atlas, hsx, hsy + seamY - 2, hsw, 2, -widen * 0.5, y, hsw + widen, 1.5);
    }
    ctx.globalAlpha = 1;
    fillAtopLinearRect(ctx, 0, seamY, 0, 276, 0, seamY, hsw, hsh - seamY, [[0, 'rgba(128, 74, 10, 0)'], [1, 'rgba(116, 66, 8, 0.24)']]);
  }
  headBaseCache.set(atlas, c);
  return c;
}

/** Shared 1x art-space bounding rect `[ax, ay, width, height]` of Nailong's single-image skeletal sheet. */
export const NAILONG_UNIFIED_RECT = [40, 0, 420, 460] as const;

/** Classic full-body A-pose placement inside `NAILONG_UNIFIED_RECT` (head top ~112, feet bottom ~446). */
export const NAILONG_CLASSIC_ART_RECT = [100.3, 112.0, 299.3, 334.0] as const;

/** Draws one plush forearm + 3-toed charcoal paw emerging from a Mad Hatter sleeve mouth in 1x art coords. */
function drawMadHatterForearm(ctx: CanvasRenderingContext2D, side: 'left' | 'right'): void {
  const left = side === 'left', sx = left ? 146 : 353.7, sy = 282, ex = left ? 100 : 399.7, ey = 326;
  const dx = ex - sx, dy = ey - sy, len = Math.hypot(dx, dy) || 1;
  const ux = dx / len, uy = dy / len, nx = -uy * (left ? -1 : 1), ny = ux * (left ? -1 : 1);

  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = makeLinear(ctx, sx + nx * 11, sy + ny * 11, sx - nx * 11, sy - ny * 11, [[0, '#e6b634'], [0.48, '#d6991c'], [1, '#a3660c']]);
  ctx.lineWidth = 22;
  ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(ex, ey); ctx.stroke();

  ctx.fillStyle = makeRadial(ctx, ex - 2, ey - 3, 2, ex, ey, 14, [[0, '#787b86'], [0.65, '#585b66'], [1, '#3d404a']]);
  ctx.beginPath(); ctx.arc(ex, ey, 12.2, 0, Math.PI * 2); ctx.fill();
  for (let k = -1; k <= 1; k++) {
    ctx.beginPath();
    ctx.arc(ex + ux * (k === 0 ? 11.2 : 9.4) + nx * (k * 6.8), ey + uy * (k === 0 ? 11.2 : 9.4) + ny * (k * 6.8), 4.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

/**
 * Builds the 2x (`840x920`) base sprite sheet for Nailong's unified skeletal mesh.
 * When `omitFloatingProps` is true on `mad_hatter`, bowtie/feather/hat/watch are skipped for 3D spring props.
 */
export function buildNailongUnifiedBaseCanvas(
  atlas: HTMLImageElement, classicFull: HTMLImageElement | null, omitFloatingProps = false,
): HTMLCanvasElement {
  const [rx, ry, rw, rh] = NAILONG_UNIFIED_RECT;
  const c = document.createElement('canvas');
  c.width = rw * 2; c.height = rh * 2;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  ctx.scale(2, 2); ctx.translate(-rx, -ry);

  if (classicFull) {
    const [cx, cy, cw, ch] = NAILONG_CLASSIC_ART_RECT;
    ctx.drawImage(classicFull, cx, cy, cw, ch);
    return c;
  }

  const drawPart = (name: keyof typeof nailongParts): void => {
    const [sx, sy, sw, sh, ax, ay] = nailongParts[name];
    ctx.drawImage(atlas, sx, sy, sw, sh, ax, ay, sw * 0.5, sh * 0.5);
  };

  // 1) Tail + symmetric grounded legs
  const [tSx, tSy, tSw, tSh, tAx, tAy] = nailongParts.tail;
  ctx.drawImage(atlas, tSx, tSy, tSw, tSh, tAx - 8, tAy + 32, tSw * 0.5, tSh * 0.5);
  const [lsx, lsy, lsw, lsh] = nailongParts.leg, legW = lsw * 0.5, legH = lsh * 0.5;
  ctx.save(); ctx.translate(210, 342); ctx.scale(-1, 1);
  ctx.drawImage(atlas, lsx, lsy, lsw, lsh, -legW * 0.5, -12, legW, legH);
  ctx.restore();
  ctx.drawImage(atlas, lsx, lsy, lsw, lsh, 290 - legW * 0.5, 330, legW, legH);

  // 2) Seamless eyeless head seated behind the collar + 3) Torso, sleeves, forearms, and cuff lips
  const [, , hsw, hsh, hx, hy] = nailongParts.head;
  ctx.drawImage(getSeamlessNailongHeadBase(atlas), hx, hy, hsw * 0.5, hsh * 0.5);
  drawPart('torso'); drawMadHatterForearm(ctx, 'left'); drawMadHatterForearm(ctx, 'right');
  const [tsx, tsy, tsw, tsh, tax, tay] = nailongParts.torso;
  for (const left of [true, false]) {
    ctx.save(); ctx.beginPath();
    if (left) { ctx.moveTo(158, 250); ctx.lineTo(130, 274); ctx.quadraticCurveTo(140, 286, 152, 294); ctx.lineTo(164, 286); }
    else { ctx.moveTo(341.7, 250); ctx.lineTo(369.7, 274); ctx.quadraticCurveTo(359.7, 286, 347.7, 294); ctx.lineTo(335.7, 286); }
    ctx.closePath(); ctx.clip();
    ctx.drawImage(atlas, tsx, tsy, tsw, tsh, tax, tay, tsw * 0.5, tsh * 0.5);
    ctx.restore();
  }

  // 4) Optional baked props (skipped when NailongStage3D mounts 3D floating spring props)
  if (!omitFloatingProps) { drawPart('bowtie'); drawPart('feather'); drawPart('hat'); drawPart('watch'); }
  return c;
}

/** Paints Nailong's hat shadow, blush, jewel emerald eyes, and 3D-parallax snout/mouth in 1x art space. */
export function paintNailongFaceOverlay(ctx: CanvasRenderingContext2D, p: NailongFaceParams): void {
  const vx = clamp(p.virtualYaw ?? p.gazeX * 0.18, -1, 1);
  const vy = clamp(p.virtualPitch ?? p.gazeY * 0.14, -1, 1);
  const lightX = clamp(p.lightShiftX ?? vx * 0.45, -1, 1), absVx = Math.abs(vx);
  const baseX = vx * 7.0 + clamp(p.gazeX * 0.22, -1.4, 1.4);
  const baseY = vy * 4.5 + clamp(p.gazeY * 0.16, -1.1, 1.1);
  const lidDrop = clamp(p.upperLidOffset ?? 0, -0.22, 0.52);
  const pScale = clamp(p.pupilScale ?? 1, 0.72, 1.35);

  if (absVx > 0.06) {
    fillAtopLinearRect(ctx, vx > 0 ? 318 : 182, 178, vx > 0 ? 270 : 230, 178, 172, 124, 156, 118, [
      [0, `rgba(126, 70, 10, ${0.26 * absVx})`], [1, 'rgba(134, 78, 14, 0)'],
    ]);
  }

  // Dynamic hat-brim soft contact shadow hugging forehead (y=136..162) when wearing the Mad Hatter hat
  if (p.showHatShadow) {
    const lift = clamp(p.hatLift ?? 0, -24, 10), liftUp = clamp(-lift / 22, 0, 1);
    const tilt = clamp(p.hatTilt ?? -0.11, -0.45, 0.45);
    const shAlpha = clamp(mix(0.32, 0.08, liftUp) + Math.max(0, lift) * 0.006, 0.06, 0.36);
    fillSoftOval(ctx, 250 + vx * 5.0 - lightX * 2.0, clamp(144 + lift * 0.34 + vy * 2.2, 136, 158), 62 + liftUp * 8, 16.5 + liftUp * 5.5,
      [[0, `rgba(104, 58, 12, ${shAlpha})`], [0.58, `rgba(122, 72, 16, ${shAlpha * 0.48})`], [1, 'rgba(134, 82, 20, 0)']], tilt * 0.38 + vx * 0.04, true, -0.22);
  }

  const blush = Math.max(p.shy, p.petAmount * 0.75, p.cheering * 0.55, p.openLaugh * 0.45);
  if (blush >= 0.04) {
    for (const left of [true, false]) {
      const near = left ? vx : -vx;
      fillSoftOval(ctx, (left ? 205 : 295) + baseX * 0.92, 198 + baseY * 0.85 - near * 0.6, 20.7 * (1 + near * 0.1), 12.2,
        [[0, `rgba(244, 102, 108, ${0.47 * blush})`], [1, 'rgba(244, 102, 108, 0)']], 0, true);
    }
  }

  // Jewel emerald eyes (0.95x depth, +14% near / -32% far spherical foreshortening + draped upper-eyelid blink)
  for (const left of [true, false]) {
    const near = left ? vx : -vx, perspX = 1 + (near >= 0 ? near * 0.14 : near * 0.32);
    const opening = clamp(1 - clamp((left ? p.eyeClosureL : p.eyeClosureR) ?? p.eyeClosure, 0, 1), 0.04, 1);
    const rx = 13.8 * (1 + p.surprisedFace * 0.07) * perspX, ry = 15.6 * (1 + p.surprisedFace * 0.1);
    const botRy = ry * mix(0.82, 1, opening), topRy = ry * clamp(1 - lidDrop * 0.52, 0.55, 1.12);

    ctx.save();
    ctx.translate((left ? 224 : 276) + baseX * 0.95, 173 + baseY * 0.95 - near * 1.15 + vx * vx * 0.55);
    ctx.rotate((left ? -0.06 : 0.06) + vx * 0.03);
    if (opening < 0.36) {
      const happy = p.cheering > 0.35 || p.openLaugh > 0.25;
      strokeQuad(ctx, -rx * 0.72, happy ? 2.5 : -1, 0, happy ? -9.5 : 7.5, rx * 0.72, happy ? 2.5 : -1, '#6c4215', 3.2);
      ctx.restore();
      continue;
    }

    const openAlpha = clamp((opening - 0.36) / 0.28, 0, 1);
    if (openAlpha > 0.02) {
      fillSoftOval(ctx, (left ? 0.5 : -0.5) - lightX * 0.6, 1.2, rx + 2.8, Math.max(topRy, botRy) + 2.3,
        [[0, `rgba(92, 52, 6, ${0.32 * openAlpha})`], [0.72, `rgba(112, 66, 10, ${0.15 * openAlpha})`], [1, 'rgba(92, 54, 6, 0)']], 0, false, -0.08);
    }

    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, topRy, 0, Math.PI, Math.PI * 2);
    ctx.ellipse(0, 0, rx, botRy, 0, 0, Math.PI);
    ctx.closePath(); ctx.clip();

    const angryAmt = Math.max(p.huff, p.startled * 0.7);
    if (angryAmt > 0.12) {
      ctx.beginPath();
      ctx.moveTo(-rx - 4, -topRy + angryAmt * (left ? 7 : 13));
      ctx.lineTo(rx + 4, -topRy + angryAmt * (left ? 13 : 7));
      ctx.lineTo(rx + 4, botRy + 4); ctx.lineTo(-rx - 4, botRy + 4);
      ctx.closePath(); ctx.clip();
    }

    ctx.fillStyle = makeRadial(ctx, -rx * 0.22 + lightX * 1.4, -ry * 0.28, 2, 0, 0, Math.max(rx, ry) * 1.15, [
      [0, '#5ce484'], [0.52, '#34b45c'], [0.85, '#1e8040'], [1, '#124f27'],
    ]);
    ctx.fillRect(-rx - 2, -ry - 2, rx * 2 + 4, ry * 2 + 4);

    // Recessed pupil + translucent emerald caustic crescent at eye bottom + curved top lid shadow
    const pupilX = clamp(p.gazeX * 0.95 - vx * 1.1 + (left ? 1.5 : -1.5), -5.4, 5.4);
    const pupilY = clamp(p.gazeY * 0.92 + Math.max(0, vy) * 0.78 - Math.min(0, vy) * 0.45 + lidDrop * 3.0, -4.4, 5.4);
    const pupilR = (9.1 - p.surprisedFace * 1.05 + p.cheering * 0.75) * pScale;
    fillOval(ctx, pupilX, pupilY, pupilR * 0.9 * mix(1, perspX, 0.35), pupilR * 1.03, '#0e130f');
    fillSoftOval(ctx, pupilX * 0.35 + lightX * 1.8, botRy * 0.62, rx * 0.68, botRy * 0.34,
      [[0, `rgba(176, 255, 206, ${0.66 * openAlpha})`], [0.52, `rgba(92, 232, 146, ${0.28 * openAlpha})`], [1, 'rgba(92, 232, 146, 0)']]);
    fillLidShadow(ctx, rx + 2, -topRy - 1, -topRy * 0.1 + 3.4 + lidDrop * 3.0, 2.6, [
      [0, `rgba(12, 46, 22, ${0.52 * openAlpha})`], [0.6, `rgba(18, 62, 30, ${0.20 * openAlpha})`], [1, 'rgba(18, 62, 30, 0)'],
    ]);

    // Floating corneal dual catchlights with reverse parallax (smoothly fade during blink)
    const shimmer = (0.78 + 0.22 * Math.sin(p.now * 0.0055 + (left ? 0 : 1.2))) * openAlpha;
    const hlX = pupilX * 0.52 - vx * 1.85 + lightX * 1.05 + p.sparkleLagX;
    const hlY = pupilY * 0.52 - vy * 1.15 + p.sparkleLagY;
    fillOval(ctx, hlX - 3.2, hlY - 3.5, 3.0 * mix(1, perspX, 0.25), 2.35, `rgba(255, 255, 255, ${0.9 * shimmer})`, -0.3);
    fillOval(ctx, hlX + 3.3, hlY + 4.0, 1.4, 1.4, `rgba(220, 255, 232, ${0.56 * shimmer})`);
    // Warm plush upper eyelid curtain lowers smoothly across the socket during real blinks/sleep (never sleepy on smiles!)
    if (opening < 0.66) {
      const lidY = mix(botRy * 0.78, -topRy - 2, clamp((opening - 0.36) / 0.30, 0, 1));
      ctx.fillStyle = makeLinear(ctx, 0, -topRy - 2, 0, lidY + 4, [[0, '#f0c850'], [0.75, '#e2ac2c'], [1, '#c4861c']]);
      ctx.beginPath(); ctx.moveTo(-rx - 2, -topRy - 2); ctx.lineTo(rx + 2, -topRy - 2);
      ctx.lineTo(rx + 2, lidY); ctx.quadraticCurveTo(0, lidY + 3.5, -rx - 2, lidY); ctx.closePath(); ctx.fill();
      strokeQuad(ctx, -rx * 0.85, lidY, 0, lidY + 3.4, rx * 0.85, lidY, '#6c4215', 2.4);
    }
    ctx.restore();
    ctx.restore();
  }

  // Protruding plush snout highlight/warm shadow + mouth (1.38x largest displacement)
  const snoutX = 250 + baseX * 1.38, snoutY = 191 + baseY * 1.26;
  fillSoftOval(ctx, snoutX - lightX * 1.1, snoutY + 4.2, 13.5, 6.2, [[0, 'rgba(164, 98, 14, 0.15)'], [1, 'rgba(164, 98, 14, 0)']], 0, true);
  fillSoftOval(ctx, snoutX + lightX * 1.4, snoutY - 3.2, 11.5 * (1 - absVx * 0.08), 5.2,
    [[0, 'rgba(255, 249, 214, 0.34)'], [0.6, 'rgba(255, 244, 198, 0.14)'], [1, 'rgba(255, 244, 198, 0)']], 0, true);

  ctx.save();
  ctx.translate(snoutX, 203 + baseY * 1.24);
  const mouthNarrow = 1 - absVx * 0.09, open = Math.max(p.openLaugh, p.surprisedFace * 0.72, p.yawn * 0.85);
  if (p.huff > 0.18) {
    strokeQuad(ctx, -14 * mouthNarrow * (1 + vx * 0.12), 3, vx * 1.2, -4 - p.huff * 3, 14 * mouthNarrow * (1 - vx * 0.12), 3, '#6f3e17', 3.2);
  } else if (open > 0.16) {
    const mw = mix(11, 18.5, p.openLaugh) * (1 - p.surprisedFace * 0.25) * mouthNarrow;
    const mwL = mw * (1 + vx * 0.13), mwR = mw * (1 - vx * 0.13), mh = mix(5, 14.5, open);
    ctx.fillStyle = '#4e1f19';
    ctx.beginPath(); ctx.moveTo(-mwL, -2);
    ctx.quadraticCurveTo(vx * 1.1, -4 + p.surprisedFace * 3, mwR, -2);
    ctx.bezierCurveTo(mwR * 0.82, mh, -mwL * 0.82, mh, -mwL, -2);
    ctx.closePath(); ctx.fill();
    ctx.save(); ctx.clip();
    fillOval(ctx, vx * 0.8, mh * 0.7, mw * 0.62, mh * 0.46, '#d16d6a');
    ctx.fillStyle = 'rgba(255, 244, 232, 0.78)';
    ctx.fillRect(-mwL * 0.55, -2.5, (mwL + mwR) * 0.55, 2.2);
    ctx.restore();
  } else {
    const lift = p.cheering * 3.5;
    strokeQuad(ctx, -15 * mouthNarrow * (1 + vx * 0.12), -1 - lift * 0.4, vx * 1.2, 6.5 + lift, 15 * mouthNarrow * (1 - vx * 0.12), -1 - lift * 0.4, '#7b491c', 2.8);
  }
  ctx.restore();
}

/** Repaints only the face crop on Nailong's unified live texture canvas from the cached base sheet. */
export function paintNailongUnifiedFace(
  ctx: CanvasRenderingContext2D, base: HTMLCanvasElement, p: NailongFaceParams,
): void {
  const [rx, ry] = NAILONG_UNIFIED_RECT;
  // Face crop in 1x art coords: x=[172..328], y=[124..242] -> 2x pixels (within NAILONG_UNIFIED_RECT)
  const fx = (172 - rx) * 2, fy = (124 - ry) * 2, fw = 156 * 2, fh = 118 * 2;
  ctx.save();
  ctx.clearRect(fx, fy, fw, fh);
  ctx.drawImage(base, fx, fy, fw, fh, fx, fy, fw, fh);
  ctx.beginPath(); ctx.rect(fx, fy, fw, fh); ctx.clip();
  ctx.scale(2, 2); ctx.translate(-rx, -ry);
  paintNailongFaceOverlay(ctx, p);
  ctx.restore();
}

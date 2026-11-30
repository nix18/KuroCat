import { nailongParts } from './nailongParts';
import { rosewatchParts } from './rosewatchParts';

type RosewatchPartName = keyof typeof rosewatchParts;

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Expression parameters for compositing Rosewatch's 2x conformal face decal. */
export interface RosewatchFaceParams {
  now: number;
  gazeX: number;
  gazeY: number;
  liveYaw: number;
  eyeClosure: number;
  surprisedFace: number;
  cheering: number;
  bowed: number;
  puzzled: number;
  huff: number;
  shy: number;
  petAmount: number;
  hoverWarmth: number;
  yawn: number;
  sparkleX: number;
  sparkleY: number;
}

/** Expression parameters for compositing Nailong's 2x conformal face decal. */
export interface NailongFaceParams {
  now: number;
  gazeX: number;
  gazeY: number;
  eyeClosure: number;
  surprisedFace: number;
  cheering: number;
  openLaugh: number;
  huff: number;
  startled: number;
  shy: number;
  petAmount: number;
  yawn: number;
  sparkleLagX: number;
  sparkleLagY: number;
}

/**
 * Paints Rosewatch's 2x eyeless head sprite plus blush, brows, iris eyes,
 * shimmering catchlights, and mouth onto the conformal 3D face decal canvas.
 */
export function paintRosewatchFaceDecal(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  atlas: HTMLImageElement,
  f: RosewatchFaceParams,
): void {
  const [hsx, hsy, hsw, hsh, hax, hay] = rosewatchParts.head;
  ctx.drawImage(atlas, hsx, hsy, hsw, hsh, 0, 0, w, h);
  ctx.scale(2, 2);
  ctx.translate(-hax, -hay);

  // Attenuate 2D facial shift to ~30% so the 3D spherical HEAD_SNOUT mesh owns side foreshortening
  const px = (f.gazeX * 0.92 + f.liveYaw * 8.5) * 0.3;
  const py = f.gazeY * 0.56 * 0.3;
  const yawRatio = clamp(f.gazeX * 0.11 + f.liveYaw * 0.62, -0.36, 0.36) * 0.3;
  const drawPart = (name: RosewatchPartName, dx = 0, dy = 0) => {
    const [sx, sy, sw, sh, ax, ay] = rosewatchParts[name];
    ctx.drawImage(atlas, sx, sy, sw, sh, ax + dx, ay + dy, sw * 0.5, sh * 0.5);
  };

  const blush = Math.max(f.shy, f.cheering * 0.38, f.petAmount * 0.55);
  if (blush >= 0.04) {
    for (const bx of [250, 306]) {
      ctx.save();
      ctx.globalCompositeOperation = 'source-atop';
      ctx.translate(bx + px * 0.88, 133 + py * 0.75);
      ctx.scale(1, 0.62);
      ctx.globalAlpha *= blush;
      const cheek = ctx.createRadialGradient(0, 0, 2, 0, 0, 14);
      cheek.addColorStop(0, 'rgba(222, 94, 111, 0.52)');
      cheek.addColorStop(1, 'rgba(222, 94, 111, 0)');
      ctx.fillStyle = cheek;
      ctx.fillRect(-14, -14, 28, 28);
      ctx.restore();
    }
  }

  const browLift = f.surprisedFace * 2.8 - f.bowed * 0.85 + f.cheering * 0.75 + f.hoverWarmth * 0.55;
  for (const left of [true, false]) {
    const bx = left ? 259 : 299;
    ctx.save();
    ctx.translate(px * 1.05 + bx, py * 0.8 - browLift - (left ? 0.25 : 1.35) * f.puzzled + f.huff * 1.6 + 101);
    ctx.rotate((left ? 1 : -1) * (f.puzzled * 0.045 - f.surprisedFace * 0.055 + f.huff * 0.26));
    ctx.translate(-bx, -101);
    drawPart(left ? 'browLeft' : 'browRight');
    ctx.restore();
  }

  for (const left of [true, false]) {
    const perspX = 1 + (left ? yawRatio : -yawRatio) * 0.14;
    const width = 10.7 * perspX;
    const opening = clamp(1 - f.eyeClosure, 0.025, 1);
    const height = (7.6 + f.surprisedFace * 0.95 + f.cheering * 0.28) * opening;
    ctx.save();
    ctx.translate((left ? 258.7 : 300.7) + px, (left ? 118.4 : 118.9) + py);
    ctx.rotate(left ? -0.08 : 0.08);
    ctx.beginPath();
    ctx.moveTo(-width, 1.0);
    ctx.bezierCurveTo(-7.7 * perspX, -height * 1.5, 5.2 * perspX, -height * 1.5, width, 1.4);
    ctx.bezierCurveTo(5.1 * perspX, height * 0.96, -5.5 * perspX, height * 0.92, -width, 1.0);
    ctx.closePath();
    if (opening > 0.12) {
      ctx.save();
      ctx.clip();
      const white = ctx.createLinearGradient(0, -8, 0, 7);
      white.addColorStop(0, '#a77e71');
      white.addColorStop(0.55, '#deccbd');
      white.addColorStop(1, '#f0e0d5');
      ctx.fillStyle = white;
      ctx.fillRect(-14, -14, 28, 28);
      const irisPulse = 1 + f.cheering * 0.045 - f.surprisedFace * 0.05;
      ctx.save();
      ctx.translate(f.gazeX * 0.84 + (left ? 0.7 : -0.7), f.gazeY * 0.72);
      ctx.scale(irisPulse, irisPulse);
      drawPart(left ? 'irisLeft' : 'irisRight', left ? -260.2 : -297.7, left ? -118.7 : -118.9);
      const shimmer = 0.72 + 0.28 * Math.sin(f.now * 0.0052 + (left ? 0 : 1.1));
      ctx.fillStyle = `rgba(255, 250, 240, ${(0.52 + f.cheering * 0.34) * shimmer})`;
      ctx.beginPath();
      ctx.ellipse(-2.6 + f.sparkleX, -2.5 + f.sparkleY, 1.85, 1.45, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(255, 236, 200, ${(0.34 + f.cheering * 0.32) * shimmer})`;
      ctx.beginPath();
      ctx.arc(2.5 + f.sparkleX * 0.7, 2.7 + f.sparkleY * 0.7, 0.95 + f.cheering * 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.restore();
    }
    ctx.strokeStyle = opening < 0.18 ? '#916552' : '#523126';
    ctx.lineWidth = opening < 0.18 ? 1.24 : 1.44;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-width - 0.3, 1.0);
    if (opening < 0.18) ctx.quadraticCurveTo(0, f.cheering > 0.42 ? -3.4 : 5.0, width + 0.3, 1.1);
    else ctx.bezierCurveTo(-7.7 * perspX, -height * 1.48, 5.2 * perspX, -height * 1.48, width + 0.3, 1.4);
    ctx.stroke();
    ctx.restore();
  }

  if (f.huff > 0.13) {
    ctx.save();
    ctx.translate(278.5 + px * 0.9, 144 + py * 0.8);
    ctx.globalAlpha *= f.huff;
    ctx.fillStyle = '#a45553';
    ctx.beginPath();
    ctx.ellipse(1.6, 1.0, 6.4, 2.4 + f.huff * 1.15, -0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else {
    const smile = f.cheering * (1 - f.surprisedFace);
    const open = Math.max(f.surprisedFace * 0.53, f.yawn * 0.82);
    const expr = Math.max(smile * 0.9, open);
    if (expr >= 0.08) {
      const mw = 5 + 5.6 * smile, mh = 1 + 4.9 * open + 1.3 * smile;
      ctx.save();
      ctx.translate(278.5 + px * 0.9, 144 + py * 0.8);
      ctx.globalAlpha *= expr;
      ctx.fillStyle = '#92524e';
      ctx.beginPath();
      ctx.moveTo(-mw, -smile * 1.8);
      ctx.bezierCurveTo(-mw * 0.57, -mh * 0.5, mw * 0.56, -mh * 0.5, mw, -smile * 1.8);
      ctx.bezierCurveTo(mw * 0.63, mh, -mw * 0.55, mh, -mw, -smile * 1.8);
      ctx.fill();
      ctx.clip();
      ctx.fillStyle = '#c97871';
      ctx.beginPath();
      ctx.ellipse(0.5, mh * 0.65, mw * 0.66, mh * 0.39, 0, 0, Math.PI * 2);
      ctx.fill();
      if (smile > 0.28) {
        ctx.fillStyle = 'rgba(255, 222, 207, 0.72)';
        ctx.fillRect(-mw * 0.56, -1.3, mw * 1.12, 1.2);
      }
      ctx.restore();
    }
  }
}

const headBaseCache = new WeakMap<HTMLImageElement, HTMLCanvasElement>();

/**
 * Builds and caches a 2x Nailong head base canvas with the V-cutout smear fringe replaced
 * by a continuous full-width plush neck cylinder so head tilts never tear at the collar.
 */
export function getSeamlessNailongHeadBase(atlas: HTMLImageElement): HTMLCanvasElement {
  const cached = headBaseCache.get(atlas);
  if (cached) return cached;
  const [hsx, hsy, hsw, hsh] = nailongParts.head;
  const c = document.createElement('canvas');
  c.width = hsw;
  c.height = hsh;
  const ctx = c.getContext('2d');
  if (ctx) {
    const seamY = 212;
    ctx.drawImage(atlas, hsx, hsy, hsw, seamY, 0, 0, hsw, seamY);
    for (let y = seamY; y <= 274; y++) {
      const t = (y - seamY) / (274 - seamY);
      const widen = t * 4;
      ctx.globalAlpha = y <= 262 ? 1 : clamp(1 - (y - 262) / 13, 0, 1);
      ctx.drawImage(atlas, hsx, hsy + seamY - 2, hsw, 2, -widen * 0.5, y, hsw + widen, 1.5);
    }
    ctx.globalAlpha = 1;
    ctx.save();
    ctx.globalCompositeOperation = 'source-atop';
    const shade = ctx.createLinearGradient(0, seamY, 0, 276);
    shade.addColorStop(0, 'rgba(128, 74, 10, 0)');
    shade.addColorStop(1, 'rgba(116, 66, 8, 0.24)');
    ctx.fillStyle = shade;
    ctx.fillRect(0, seamY, hsw, hsh - seamY);
    ctx.restore();
  }
  headBaseCache.set(atlas, c);
  return c;
}

/** Builds a 2x opaque collar-cavity plush throat shield (`artRect = [186, 208, 128, 56]`). */
export function buildNailongNeckShieldCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 112;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  ctx.scale(2, 2);
  ctx.translate(-186, -208);
  ctx.beginPath();
  ctx.moveTo(196, 210);
  ctx.lineTo(304, 210);
  ctx.quadraticCurveTo(311, 224, 313, 256);
  ctx.lineTo(187, 256);
  ctx.quadraticCurveTo(189, 224, 196, 210);
  ctx.closePath();

  const hGrad = ctx.createLinearGradient(196, 224, 304, 224);
  hGrad.addColorStop(0, '#ddb63c');
  hGrad.addColorStop(0.38, '#e3ac2a');
  hGrad.addColorStop(0.68, '#d79d21');
  hGrad.addColorStop(1, '#b18023');
  ctx.fillStyle = hGrad;
  ctx.fill();

  ctx.save();
  ctx.clip();
  const vGrad = ctx.createLinearGradient(250, 212, 250, 256);
  vGrad.addColorStop(0, 'rgba(255, 232, 160, 0.08)');
  vGrad.addColorStop(0.45, 'rgba(130, 76, 12, 0)');
  vGrad.addColorStop(1, 'rgba(112, 62, 8, 0.28)');
  ctx.fillStyle = vGrad;
  ctx.fillRect(186, 208, 128, 56);
  ctx.restore();
  return c;
}

/**
 * Extracts the upper/front blue felt sleeve cuff from Nailong's `torso` atlas sprite
 * (`503x386`) with sub-pixel separation from the golden inner sleeve cavity.
 */
export function buildNailongSleeveCuffCanvas(atlas: HTMLImageElement, side: 'left' | 'right'): HTMLCanvasElement {
  const [tsx, tsy, tsw, tsh, tax, tay] = nailongParts.torso;
  const c = document.createElement('canvas');
  c.width = tsw;
  c.height = tsh;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  const x0 = side === 'left' ? 0 : tsw - 102;
  const y0 = 88, boxW = 102, boxH = 112;
  ctx.drawImage(atlas, tsx + x0, tsy + y0, boxW, boxH, x0, y0, boxW, boxH);

  const img = ctx.getImageData(x0, y0, boxW, boxH);
  const d = img.data;
  for (let py = 0; py < boxH; py++) {
    const artY = tay + (y0 + py) * 0.5;
    const t = clamp((artY - 274.8) / 27.2, 0, 1);
    const rimLeft = artY <= 274.8 ? 124.0 : 132.2 + 16.5 * Math.pow(t, 0.72);
    const topFade = clamp((artY - 252) / 3, 0, 1) * clamp((302.8 - artY) / 1.8, 0, 1);
    for (let px = 0; px < boxW; px++) {
      const idx = (py * boxW + px) * 4;
      if (d[idx + 3] === 0) continue;
      const artX = tax + (x0 + px) * 0.5;
      const geom = side === 'left'
        ? clamp((artX - rimLeft) / 1.2, 0, 1) * clamp((168.5 - artX) / 2.5, 0, 1)
        : clamp((499.7 - rimLeft - artX) / 1.2, 0, 1) * clamp((artX - 331.2) / 2.5, 0, 1);
      const nearMouth = side === 'left' ? artX < 151.5 : artX > 348.2;
      const felt = nearMouth && artY >= 275.2 ? clamp((d[idx + 2] - d[idx] + 14) / 34, 0, 1) : 1;
      d[idx + 3] = Math.round(d[idx + 3] * topFade * geom * felt);
    }
  }
  ctx.putImageData(img, x0, y0);
  return c;
}

/**
 * Paints Nailong's 2x eyeless head sprite plus blush, emerald jewel eyes, and
 * expressive mouth onto the conformal 3D spherical + snout-bulged face decal canvas.
 */
export function paintNailongFaceDecal(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  atlas: HTMLImageElement,
  p: NailongFaceParams,
): void {
  const [, , , , hx, hy] = nailongParts.head;
  ctx.drawImage(getSeamlessNailongHeadBase(atlas), 0, 0, w, h);

  ctx.scale(2, 2);
  ctx.translate(-hx, -hy);

  const blush = Math.max(p.shy, p.petAmount * 0.75, p.cheering * 0.55, p.openLaugh * 0.45);
  if (blush >= 0.04) {
    const bxOff = clamp(p.gazeX * 0.2, -1.4, 1.4), byOff = clamp(p.gazeY * 0.16, -1.2, 1.2);
    for (const bx of [205, 295]) {
      ctx.save();
      ctx.globalCompositeOperation = 'source-atop';
      ctx.translate(bx + bxOff, 198 + byOff);
      ctx.scale(1.15, 0.68);
      ctx.globalAlpha = blush * 0.72;
      const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 18);
      g.addColorStop(0, 'rgba(244, 102, 108, 0.65)');
      g.addColorStop(1, 'rgba(244, 102, 108, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(-18, -18, 36, 36);
      ctx.restore();
    }
  }

  const px = clamp(p.gazeX * 0.35, -2.2, 2.2), py = clamp(p.gazeY * 0.25, -1.8, 1.8);
  const opening = clamp(1 - p.eyeClosure, 0.04, 1);
  for (const left of [true, false]) {
    const rx = 13.8 * (1 + p.surprisedFace * 0.07), ry = 15.6 * (1 + p.surprisedFace * 0.1);
    ctx.save();
    ctx.translate((left ? 224 : 276) + px, 173 + py);
    ctx.rotate(left ? -0.06 : 0.06);
    if (opening < 0.22) {
      ctx.strokeStyle = '#6c4215';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      const happy = p.cheering > 0.35 || p.openLaugh > 0.25;
      ctx.moveTo(-rx * 0.72, happy ? 2.5 : -1);
      ctx.quadraticCurveTo(0, happy ? -9.5 : 7.5, rx * 0.72, happy ? 2.5 : -1);
      ctx.stroke();
      ctx.restore();
      continue;
    }
    const openAlpha = clamp((opening - 0.22) / 0.35, 0, 1);
    if (openAlpha > 0.02) {
      const sock = ctx.createRadialGradient(left ? 1 : -1, 1.5, rx * 0.55, 0, 1.5, rx + 2.4);
      sock.addColorStop(0, `rgba(92, 54, 6, ${0.22 * openAlpha})`);
      sock.addColorStop(1, 'rgba(92, 54, 6, 0)');
      ctx.fillStyle = sock;
      ctx.beginPath();
      ctx.ellipse(0, 1.5, rx + 2.4, ry * opening + 2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry * opening, 0, 0, Math.PI * 2);
    ctx.clip();
    const angryAmt = Math.max(p.huff, p.startled * 0.7);
    if (angryAmt > 0.12) {
      ctx.beginPath();
      ctx.moveTo(-rx - 4, -ry * opening + angryAmt * (left ? 7 : 13));
      ctx.lineTo(rx + 4, -ry * opening + angryAmt * (left ? 13 : 7));
      ctx.lineTo(rx + 4, ry + 4);
      ctx.lineTo(-rx - 4, ry + 4);
      ctx.closePath();
      ctx.clip();
    }
    const greenGrad = ctx.createRadialGradient(-rx * 0.25, -ry * 0.3, 2, 0, 0, ry * 1.15);
    greenGrad.addColorStop(0, '#58dd7f');
    greenGrad.addColorStop(0.52, '#34b45c');
    greenGrad.addColorStop(0.85, '#1f8342');
    greenGrad.addColorStop(1, '#145a2c');
    ctx.fillStyle = greenGrad;
    ctx.fillRect(-rx - 2, -ry - 2, rx * 2 + 4, ry * 2 + 4);

    const pupilX = clamp(p.gazeX * 0.95 + (left ? 1.6 : -1.6), -5, 5);
    const pupilY = clamp(p.gazeY * 0.82, -4.2, 4.2);
    const pupilR = (9.4 - p.surprisedFace * 1.1 + p.cheering * 0.8) * Math.min(1, opening + 0.15);
    ctx.fillStyle = '#0e130f';
    ctx.beginPath();
    ctx.ellipse(pupilX, pupilY, pupilR * 0.92, pupilR * 1.04, 0, 0, Math.PI * 2);
    ctx.fill();

    const shimmer = 0.78 + 0.22 * Math.sin(p.now * 0.0055 + (left ? 0 : 1.2));
    ctx.fillStyle = `rgba(255, 255, 255, ${0.88 * shimmer})`;
    ctx.beginPath();
    ctx.ellipse(pupilX - 3.3 + p.sparkleLagX, pupilY - 3.6 + p.sparkleLagY, 2.9, 2.3, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = `rgba(220, 255, 232, ${0.52 * shimmer})`;
    ctx.beginPath();
    ctx.arc(pupilX + 3.4, pupilY + 4.1, 1.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.restore();
  }

  ctx.save();
  ctx.translate(250 + px, 202 + py * 0.9);
  const open = Math.max(p.openLaugh, p.surprisedFace * 0.72, p.yawn * 0.85);
  if (p.huff > 0.18) {
    ctx.strokeStyle = '#6f3e17';
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-14, 3);
    ctx.quadraticCurveTo(0, -4 - p.huff * 3, 14, 3);
    ctx.stroke();
  } else if (open > 0.16) {
    const mw = mix(11, 18.5, p.openLaugh) * (1 - p.surprisedFace * 0.25), mh = mix(5, 14.5, open);
    ctx.fillStyle = '#4e1f19';
    ctx.beginPath();
    ctx.moveTo(-mw, -2);
    ctx.quadraticCurveTo(0, -4 + p.surprisedFace * 3, mw, -2);
    ctx.bezierCurveTo(mw * 0.82, mh, -mw * 0.82, mh, -mw, -2);
    ctx.closePath();
    ctx.fill();
    ctx.save();
    ctx.clip();
    ctx.fillStyle = '#d16d6a';
    ctx.beginPath();
    ctx.ellipse(0, mh * 0.7, mw * 0.62, mh * 0.46, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 244, 232, 0.78)';
    ctx.fillRect(-mw * 0.55, -2.5, mw * 1.1, 2.2);
    ctx.restore();
  } else {
    const lift = p.cheering * 3.5;
    ctx.strokeStyle = '#7b491c';
    ctx.lineWidth = 2.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-15, -1 - lift * 0.4);
    ctx.quadraticCurveTo(0, 6.5 + lift, 15, -1 - lift * 0.4);
    ctx.stroke();
  }
  ctx.restore();
}

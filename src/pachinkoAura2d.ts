/**
 * Pure-2D wearable Starlight Orbit companion aura (Lv.1 - Lv.4) unlocked via Starlight Pachinko.
 * Stacks cleanly WITH Golden Crown, Santa Hat, headphones, and Skin Plaza headwear (never competes for headTop).
 * Two-pass sandwich rendering: Back Pass draws behind the pet; Front Pass draws strictly outside the Face No-Fly Zone.
 * Zero Three.js / WebGL / shadowBlur / ctx.roundRect / per-frame allocation overhead.
 */

export interface StarOrbit2DStyle {
  tier: 1 | 2 | 3 | 4;
  primary: string;
  secondary: string;
  glow: string;
  /** Typing / tail-slap twinkle pulse in [0, 1]. */
  pulse: number;
  /** Extra vertical clearance (px) when wearing a Golden Crown, Santa Hat, or tall hat. */
  headwearLift?: number;
}

function drawFourPointStar2D(
  c: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  outerR: number,
  rot: number,
): void {
  const innerR = outerR * 0.36;
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = rot + (i * Math.PI) / 4;
    const r = i % 2 === 0 ? outerR : innerR;
    const px = cx + Math.cos(a) * r;
    const py = cy + Math.sin(a) * r;
    if (i === 0) c.moveTo(px, py);
    else c.lineTo(px, py);
  }
  c.closePath();
}

function drawStarGem2D(
  c: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  fill: string,
  glow: string,
  rot: number,
  pulse: number,
  alpha: number,
): void {
  c.save();
  // Soft outer glow (no shadowBlur!)
  c.globalAlpha = alpha * (0.24 + pulse * 0.24);
  c.fillStyle = glow;
  c.beginPath();
  c.arc(x, y, r * (2.05 + pulse * 0.45), 0, Math.PI * 2);
  c.fill();

  // Luminous star core
  c.globalAlpha = alpha;
  c.fillStyle = fill;
  drawFourPointStar2D(c, x, y, r * (1.28 + pulse * 0.22), rot);
  c.fill();

  c.fillStyle = '#ffffff';
  c.beginPath();
  c.arc(x, y, r * 0.46, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

function computeOrbitCenter(
  anchorX: number,
  anchorY: number,
  headRx: number,
  headwearLift: number,
): { ox: number; oy: number; rx: number; ry: number } {
  const rx = Math.max(46, Math.min(96, headRx * 1.38));
  const ry = Math.max(12, rx * 0.24);
  const rawY = anchorY - 18 - headwearLift;
  const oy = Math.max(20, rawY);
  return { ox: anchorX, oy, rx, ry };
}

/**
 * Back Pass: drawn BEFORE the character body/head so the back arc and rear satellites sit cleanly behind hair & ears.
 */
export function drawStarOrbit2DBack(
  c: CanvasRenderingContext2D,
  anchorX: number,
  anchorY: number,
  headRx: number,
  tilt: number,
  phase: number,
  style: StarOrbit2DStyle,
): void {
  const lift = style.headwearLift ?? 0;
  const { ox, oy, rx, ry } = computeOrbitCenter(anchorX, anchorY, headRx, lift);
  const pulse = Math.max(0, Math.min(1, style.pulse));
  const tier = style.tier;

  c.save();
  c.translate(ox, oy);
  c.rotate(tilt * 0.55);

  // Feathered radial aurora halo behind head at Lv.3+ (soft edges on both light & dark wallpapers)
  if (tier >= 3) {
    c.save();
    c.scale(1, (ry * 1.95) / Math.max(1, rx * 0.92));
    const rOuter = rx * 0.96;
    const grad = c.createRadialGradient(0, 4, rOuter * 0.08, 0, 4, rOuter);
    grad.addColorStop(0, style.glow);
    grad.addColorStop(0.55, style.primary);
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    c.globalAlpha = 0.16 + pulse * 0.14;
    c.fillStyle = grad;
    c.beginPath();
    c.arc(0, 4, rOuter, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  // Rear half of slender orbital ring (sin < 0 => angle in [PI, 2*PI]) at Lv.2+
  if (tier >= 2) {
    c.globalAlpha = 0.22 + pulse * 0.2;
    c.strokeStyle = style.primary;
    c.lineWidth = tier >= 4 ? 1.8 : 1.3;
    c.beginPath();
    c.ellipse(0, 0, rx, ry, 0, Math.PI, Math.PI * 2);
    c.stroke();
  }

  // Rear satellites (sin(angle) < 0)
  const satCount = tier === 1 ? 1 : tier === 2 ? 2 : tier === 3 ? 3 : 4;
  for (let i = 0; i < satCount; i++) {
    const a = phase + (i * Math.PI * 2) / satCount;
    const s = Math.sin(a);
    if (s >= 0) continue;
    const sx = Math.cos(a) * rx;
    const sy = s * ry;
    const col = i % 2 === 0 ? style.primary : style.secondary;
    const r = (i === 0 ? 4.8 : 3.8) * (0.86 + 0.14 * (1 + s));
    drawStarGem2D(c, sx, sy, r, col, style.glow, phase * 1.4 + i, pulse, 0.72);
  }

  c.restore();
}

/**
 * Front Pass: drawn AFTER headwear so front satellites float cleanly ABOVE the crown/hat or outside the cheeks.
 * Strictly obeys the Face No-Fly Zone: never crosses the pet's eyes or mouth.
 */
export function drawStarOrbit2DFront(
  c: CanvasRenderingContext2D,
  anchorX: number,
  anchorY: number,
  headRx: number,
  tilt: number,
  phase: number,
  style: StarOrbit2DStyle,
): void {
  const lift = style.headwearLift ?? 0;
  const { ox, oy, rx, ry } = computeOrbitCenter(anchorX, anchorY, headRx, lift);
  const pulse = Math.max(0, Math.min(1, style.pulse));
  const tier = style.tier;

  c.save();
  c.translate(ox, oy);
  c.rotate(tilt * 0.55);

  // Subtle front-outer dashed sparkle arcs at Lv.2+ (kept strictly above the crown line!)
  if (tier >= 2) {
    c.globalAlpha = 0.34 + pulse * 0.28;
    c.strokeStyle = style.secondary;
    c.lineWidth = tier >= 4 ? 1.9 : 1.4;
    c.beginPath();
    c.ellipse(0, 0, rx, ry, 0, 0.08, Math.PI - 0.08);
    c.stroke();
  }

  // Zenith 4-point crown star hovering at apex (Lv.3+)
  if (tier >= 3) {
    const bob = Math.sin(phase * 2.1) * 2.4;
    const zenithY = Math.max(-oy + 12, -ry - 9 + bob);
    drawStarGem2D(
      c,
      0,
      zenithY,
      tier >= 4 ? 6.2 : 5.2,
      '#fde047',
      style.glow,
      phase * 0.9,
      pulse,
      0.95,
    );
  }

  // Lv.4 typing/tail burst ring echo
  if (tier >= 4 && pulse > 0.12) {
    c.globalAlpha = pulse * 0.42;
    c.strokeStyle = '#fde047';
    c.lineWidth = 1.6;
    c.beginPath();
    c.ellipse(0, 0, rx * (1 + (1 - pulse) * 0.22), ry * (1 + (1 - pulse) * 0.25), 0, 0, Math.PI * 2);
    c.stroke();
  }

  // Front satellites (sin(angle) >= 0) — orbit sits above the head crown, guaranteed clear of face
  const satCount = tier === 1 ? 1 : tier === 2 ? 2 : tier === 3 ? 3 : 4;
  for (let i = 0; i < satCount; i++) {
    const a = phase + (i * Math.PI * 2) / satCount;
    const s = Math.sin(a);
    if (s < 0) continue;
    const sx = Math.cos(a) * rx;
    const sy = s * ry;
    const col = i % 2 === 0 ? style.primary : style.secondary;
    const r = (i === 0 ? 5.2 : 4.1) * (0.94 + 0.14 * s);
    drawStarGem2D(c, sx, sy, r, col, style.glow, -phase * 1.6 + i, pulse, 0.96);
  }

  c.restore();
}

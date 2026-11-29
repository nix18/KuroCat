/**
 * Lightweight 2nd-order spring physics & curved 2D mesh-strip deformers
 * shared by Rosewatch (铃兰) and Mad Hatter Nailong (奶龙) for Live2D-like fluidity.
 */

export class Spring1D {
  public value: number;
  public velocity = 0;

  constructor(initial = 0) {
    this.value = initial;
  }

  public reset(value = 0): void {
    this.value = value;
    this.velocity = 0;
  }

  public impulse(deltaVelocity: number): void {
    this.velocity += deltaVelocity;
  }

  /**
   * Semi-implicit Euler step with fixed sub-stepping so springs stay unconditionally
   * stable even on frame hitches or high-refresh monitors.
   */
  public step(target: number, dt: number, stiffness = 140, damping = 16): number {
    const clampedDt = Math.min(Math.max(dt, 0), 0.1);
    const steps = clampedDt > 0.02 ? 2 : 1;
    const h = clampedDt / steps;
    for (let i = 0; i < steps; i++) {
      const accel = (target - this.value) * stiffness - this.velocity * damping;
      this.velocity += accel * h;
      this.value += this.velocity * h;
    }
    return this.value;
  }
}

export interface HairRibbonOptions {
  /** Number of horizontal strips to slice the image into (higher = smoother curve). */
  strips?: number;
  /** Lateral swing at mid-length (in art-space pixels). */
  midShift: number;
  /** Lateral swing at the hair tip (in art-space pixels). */
  tipShift: number;
  /** Gentle travelling sine wave amplitude near the tips (in art-space pixels). */
  waveAmp?: number;
  /** Travelling wave phase in radians. */
  wavePhase?: number;
  /** Vertical stretch/float factor (1 = neutral, <1 = slightly lifted/floating). */
  lengthScale?: number;
  /** Horizontal width flare near the tips (0 = neutral, >0 = billows outward). */
  flare?: number;
}

/**
 * Renders a vertical flexible sprite (hair lock, ribbon, feather) as an overlapping
 * curved strip mesh pinned at its top edge so it bends smoothly instead of rotating
 * like a rigid cardboard cutout.
 */
export function drawFlexVerticalSprite(
  ctx: CanvasRenderingContext2D,
  img: CanvasImageSource,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  dx: number,
  dy: number,
  dw: number,
  dh: number,
  opts: HairRibbonOptions,
): void {
  const strips = opts.strips ?? 14;
  const waveAmp = opts.waveAmp ?? 0;
  const wavePhase = opts.wavePhase ?? 0;
  const lengthScale = opts.lengthScale ?? 1;
  const flare = opts.flare ?? 0;

  // Quadratic-cubic blend curve pinned cleanly at t = 0 (zero offset and near-zero slope)
  const lateralAt = (t: number): number => {
    const t2 = t * t;
    const t3 = t2 * t;
    const mid = opts.midShift * (2 * t2 * (1 - t));
    const tip = opts.tipShift * (0.45 * t2 + 0.55 * t3);
    const wave = waveAmp * Math.sin(wavePhase - t * 3.8) * t2;
    return mid + tip + wave;
  };

  for (let i = 0; i < strips; i++) {
    const t0 = i / strips;
    const t1 = (i + 1) / strips;
    const first = Math.round(sh * t0);
    const last = Math.round(sh * t1);
    const segSrcH = last - first;
    if (segSrcH <= 0) continue;

    // Overlap 2 source pixels to eliminate subpixel seams between adjacent sheared strips
    const before = Math.min(first, 2);
    const after = Math.min(sh - last, 2);

    const x0 = lateralAt(t0);
    const x1 = lateralAt(t1);
    const y0 = dy + dh * t0 * lengthScale;
    const stepH = dh * (t1 - t0) * lengthScale;
    const shear = stepH > 0.01 ? (x1 - x0) / stepH : 0;

    const wScale = 1 + flare * t0 * t0;
    const stripW = dw * wScale;
    const xCenterOffset = (dw - stripW) * 0.5;

    ctx.save();
    ctx.translate(dx + xCenterOffset + x0, y0);
    ctx.transform(1, 0, shear, 1, 0, 0);
    const padTop = (before / sh) * dh * lengthScale;
    const padBottom = (after / sh) * dh * lengthScale;
    ctx.drawImage(
      img,
      sx,
      sy + first - before,
      sw,
      segSrcH + before + after,
      0,
      -padTop,
      stripW,
      stepH + padTop + padBottom,
    );
    ctx.restore();
  }
}

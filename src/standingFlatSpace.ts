/**
 * Flat-space (mostly in-plane) limits shared by the standing 2.5D characters.
 * Out-of-plane rotation and depth are compressed into the stereoscopic sweet spot
 * so parts retain rich volume without turning edge-on or interpenetrating.
 */
export const FLAT = {
  /** Multiplier applied to every analytic relief depth (< 1). */
  relief: 0.90,
  /** Multiplier applied to limb/hand Z offsets (< 1). */
  z: 0.72,
  /** Maximum body turn (radians, around the vertical axis). */
  bodyYaw: 0.28,
  /** Maximum head turn (radians, around the vertical axis). */
  headYaw: 0.36,
  /** Maximum nod (radians, around the horizontal axis). */
  pitch: 0.20,
} as const;

/**
 * Virtual-perspective parameters driving Live2D-style asymmetric contour warping
 * and layered parallax without exceeding physical out-of-plane rotation limits.
 */
export const VIRTUAL_PERSP = {
  /** Reference body yaw (radians) where the virtual axis begins saturating. */
  bodyYaw: 0.36,
  /** Reference head yaw (radians) where the virtual axis begins saturating. */
  headYaw: 0.48,
  /** Reference head pitch (radians) where the virtual axis begins saturating. */
  headPitch: 0.34,
  /** Upper bound on contour asymmetry |k| (< 0.5 ensures du'/du >= 0.52 > 0). */
  contourAsymMax: 0.24,
  /** Maximum in-plane parallax shift in art-space pixels. */
  parallaxMaxPx: 2.6,
} as const;

/** Soft-limits a turn angle to `±max` radians (linear near zero, saturating smoothly). */
export const flatYaw = (value: number, max: number): number => Math.tanh(value / max) * max;

/** Hard-limits a nod angle to `±FLAT.pitch` radians. */
export const flatPitch = (value: number): number => Math.max(-FLAT.pitch, Math.min(FLAT.pitch, value));

/** Smoothly maps a raw angle into `[-1, 1]` via `tanh(value / max(1e-4, max))`. */
export const virtualAxis = (value: number, max: number): number =>
  Math.tanh(value / Math.max(1e-4, max));

/**
 * Order-preserving asymmetric horizontal contour warp: `u' = u + k * (1 - u^2)`
 * with `k = clamp(vx * asym, -VIRTUAL_PERSP.contourAsymMax, VIRTUAL_PERSP.contourAsymMax)`.
 * Because `|k| <= 0.24 < 0.5`, `du'/du = 1 - 2ku >= 0.52 > 0` on `[-1, 1]` (never folds)
 * and endpoints `u = ±1` remain fixed.
 */
export function evalContourWarpU(u: number, vx: number, asym: number): number {
  const limit = VIRTUAL_PERSP.contourAsymMax;
  const k = Math.max(-limit, Math.min(limit, vx * asym));
  return u + k * (1 - u * u);
}

/**
 * Returns the in-plane angle (radians, positive = clockwise on screen) by which a rigid sleeve piece
 * must rotate about `pivot` so its rest axis `pivot -> restMouth` (art space, Y down) points along
 * the Y-up stage direction `(dirX, dirYUp)`.
 */
export function sleeveRotation(
  pivot: { x: number; y: number },
  restMouth: { x: number; y: number },
  dirX: number,
  dirYUp: number,
): number {
  const rest = Math.atan2(restMouth.y - pivot.y, restMouth.x - pivot.x);
  const live = Math.atan2(-dirYUp, dirX);
  let delta = live - rest;
  while (delta > Math.PI) delta -= Math.PI * 2;
  while (delta < -Math.PI) delta += Math.PI * 2;
  return delta;
}

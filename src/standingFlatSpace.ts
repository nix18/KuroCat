/**
 * Flat-space (mostly in-plane) limits shared by the standing 2.5D characters.
 * Out-of-plane rotation and depth are compressed so parts never read as paper cut-outs
 * turning edge-on, and layered parts never interpenetrate each other.
 */
export const FLAT = {
  /** Multiplier applied to every analytic relief depth. */
  relief: 0.55,
  /** Multiplier applied to limb/hand Z offsets. */
  z: 0.35,
  /** Maximum body turn (radians, around the vertical axis). */
  bodyYaw: 0.14,
  /** Maximum head turn (radians, around the vertical axis). */
  headYaw: 0.18,
  /** Maximum nod (radians, around the horizontal axis). */
  pitch: 0.1,
} as const;

/** Soft-limits a turn angle to `±max` radians (linear near zero, saturating smoothly). */
export const flatYaw = (value: number, max: number): number => Math.tanh(value / max) * max;

/** Hard-limits a nod angle to `±FLAT.pitch` radians. */
export const flatPitch = (value: number): number => Math.max(-FLAT.pitch, Math.min(FLAT.pitch, value));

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

import {blendPosedArm, gestureArm, imagePoint, point, posedArm, project, legRest, relaxedArm, type ArmIntent, type Point3, type Side} from './rosewatchRig';

export const rosewatchActions = ['stand', 'crouch', 'jump', 'twist', 'walk', 'dance', 'finger_dance', 'wave', 'kick', 'shy', 'delight', 'pout'] as const;
export type RosewatchAction = typeof rosewatchActions[number];
export const isRosewatchAction = (input: string): input is RosewatchAction =>
  rosewatchActions.some((action) => action === input);

export interface BodyMotion {
  x: number;
  down: number;
  yaw: number;
  lean: number;
  left: Point3;
  right: Point3;
  arms: number;
  phase: number;
  fingers: number;
}

const ease = (t: number) => (t = Math.max(0, Math.min(1, t)), t * t * (3 - 2 * t));
export const motionPulse = (time: number, rise: number, fall: number, end: number) =>
  ease(time / rise) * (1 - ease((time - fall) / (end - fall)));
const foot = (side: Side, x = 0, lift = 0, depth = 0) =>
  imagePoint(legRest[side].ankle.x + x, project(legRest[side].ankle).y - lift, depth);

export function getRosewatchDragMotion(lift: number, swing: number, landingAge: number, time: number): BodyMotion {
  const gettingLifted = motionPulse(time, 0.095, 0.21, 0.44);
  const sway = swing * lift;
  const cycle = time * 6.2 + sway * 0.8;
  const landing = motionPulse(landingAge / 1000 - 0.065, 0.127, 0.16, 0.353);
  const ankleSway = -sway * 21;
  return {
    x: sway * 7,
    down: -lift * (44 + gettingLifted * 8 + Math.sin(cycle * 0.67) * 2.2) + landing * 29,
    yaw: sway * 0.13 + Math.sin(cycle * 0.62) * lift * 0.055,
    lean: sway * 0.12 + Math.sin(cycle - 0.7) * lift * 0.028,
    left: foot('left', ankleSway - lift * (11 + Math.sin(cycle) * 3), lift * (45 + Math.sin(cycle) * 8 + gettingLifted * 10), lift * 23),
    right: foot('right', ankleSway + lift * (12 + Math.sin(cycle - 1.2) * 3), lift * (42 + Math.sin(cycle - 1.5) * 9 + gettingLifted * 4), lift * 18),
    arms: Math.max(lift, landing * 0.72), phase: 0, fingers: 0,
  };
}

export function dragMotionArm(side: Side, lift: number, swing: number, time: number, landingAge: number): ArmIntent {
  const sideSway = swing * (side === 'left' ? -1 : 1);
  const phase = side === 'left' ? 0 : 1.3;
  const ripple = Math.sin(time * 6.3 + phase);
  const brace = motionPulse(time, 0.10 + phase * 0.055, 0.18 + phase * 0.04, 0.48) +
    motionPulse(landingAge / 1000, 0.13, 0.23, 0.39) * 0.67;
  const suspended = posedArm(side, point(0.37 + sideSway * 0.13 + brace * 0.12, 0.92, -0.05 + ripple * 0.095),
    point(-0.11 + sideSway * 0.15 + ripple * 0.082, 0.83 - brace * 0.49, 0.32 + brace * 0.56),
    point(0.02 + sideSway * 0.12 + ripple * 0.08, 0.91 - brace * 0.43, 0.30 + brace * 0.55), 'rest');
  return blendPosedArm(side, suspended, lift);
}

export function bodyMotionArm(action: RosewatchAction, side: Side, motion: BodyMotion, time: number, leads: Side): ArmIntent {
  const rest = relaxedArm(side);
  const swing = Math.sin(motion.phase) * (side === 'left' ? -1 : 1);
  let pose = rest;
  switch (action) {
    case 'crouch':
      pose = posedArm(side, point(0.49, 0.87, -0.11), point(-0.37, 0.08, 0.92), point(-0.31, 0.23, 0.89), 'keys');
      break;
    case 'jump':
      pose = posedArm(side, point(0.51, 0.87, -0.06), point(-0.34, 0.12, 0.93), point(-0.20, 0.38, 0.86), 'rest');
      break;
    case 'twist':
      pose = posedArm(side, point(0.45 + swing * 0.10, 0.86, swing * 0.18),
        point(-0.29, 0.42 + swing * 0.20, 0.77 - swing * 0.13), point(-0.15, 0.60, 0.76), 'rest');
      break;
    case 'walk':
      pose = posedArm(side, point(0.30, 0.94, swing * 0.40),
        point(-0.14, 0.81, 0.32 + swing * 0.53), point(-0.03, 0.91, 0.28 + swing * 0.43), 'rest');
      break;
    case 'dance': {
      const accent = Math.sin(motion.phase - 0.55) * (side === 'left' ? -1 : 1);
      pose = posedArm(side, point(0.54 + swing * 0.15, 0.84, swing * 0.24),
        point(-0.38 + accent * 0.16, 0.52 - accent * 0.66, 0.79), point(-0.23 + accent * 0.12, 0.53 - accent * 0.46, 0.78), 'rest');
      break;
    }
    case 'finger_dance':
      pose = posedArm(side, point(0.67 + swing * 0.02, 0.76, -0.20),
        point(-0.25 + swing * 0.015, -0.93, -0.13 + swing * 0.06), point(-0.21 + swing * 0.14, -1, -0.12), 'wave');
      pose.palmRoll = (1 - motion.arms) * 0.68 + swing * 0.22;
      break;
    case 'wave':
      return side === leads ? gestureArm(side, 'wave', time) : rest;
    case 'shy':
      return side === leads ? blendPosedArm(side, gestureArm(side, 'think', time), motion.arms) : rest;
    case 'kick':
      pose = posedArm(side, point(0.35, 0.95, -0.15), point(-0.16, 0.66, 0.69), point(-0.09, 0.70, 0.68), 'rest');
      break;
    case 'delight':
      pose = posedArm(side, point(0.50, 0.80, -0.25), point(-0.035, -0.88, 0.46), point(0.07, -0.94, 0.31), 'wave');
      pose.palmRoll = (1 - motion.arms) * 0.58 + (side === leads ? 0.10 : 0.24);
      break;
    case 'pout':
      pose = posedArm(side, point(0.49, 0.86, -0.12), point(-0.33, 0.34, 0.89), point(-0.26, 0.44, 0.83), 'rest');
      break;
  }
  return blendPosedArm(side, pose, motion.arms);
}

export function torsoOffset(x: number, y: number, motion: BodyMotion): {x: number; y: number} {
  const dx = x - 278, dy = y - 307;
  const yawX = Math.cos(motion.yaw) * dx + motion.yaw * 0.17 * dy;
  const sin = Math.sin(motion.lean), cos = Math.cos(motion.lean);
  return {x: cos * yawX - sin * dy - dx, y: sin * yawX + cos * dy - dy};
}

export function getRosewatchMotion(action: RosewatchAction | null, age: number, leads: Side = 'right'): BodyMotion {
  const t = Math.max(0, age) / 1000;
  const pose: BodyMotion = {x: 0, down: 0, yaw: 0, lean: 0, left: foot('left'), right: foot('right'), arms: 0, phase: 0, fingers: 0};
  if (action === 'stand' || !action) return pose;
  const outward = leads === 'left' ? -1 : 1;
  if (action === 'wave') {
    const greeting = motionPulse(t, 0.26, 1.20, 1.97);
    pose.lean = outward * greeting * 0.065;
    pose.yaw = outward * greeting * (0.10 + Math.sin(t * 8) * 0.045);
    pose.x = -outward * greeting * 5;
    pose.down = motionPulse(t, 0.085, 0.14, 0.32) * 5;
    return pose;
  }
  if (action === 'shy' || action === 'pout') {
    const shy = action === 'shy';
    const weight = motionPulse(t, shy ? 0.27 : 0.16, shy ? 0.85 : 0.56, shy ? 1.48 : 1.22);
    pose.yaw = outward * weight * (shy ? 0.24 : 0.32);
    pose.lean = outward * weight * (shy ? -0.09 : 0.08);
    pose.x = outward * weight * (shy ? 7 : 12);
    pose.down = weight * (shy ? 10 : 5);
    pose.arms = weight * (shy ? 0.94 : 0.70);
    return pose;
  }
  if (action === 'kick') {
    const shift = motionPulse(t, 0.17, 0.63, 1.05);
    const strike = motionPulse(t - 0.13, 0.20, 0.39, 0.73);
    pose.x = -outward * shift * 24;
    pose.down = shift * 9;
    pose.lean = -outward * shift * 0.075;
    pose[leads] = foot(leads, outward * (strike * 42 + shift * 9), strike * 87, strike * 38);
    pose.arms = shift * 0.79;
    return pose;
  }
  if (action === 'delight') {
    const lift = motionPulse(t - 0.16, 0.16, 0.22, 0.57);
    const load = motionPulse(t, 0.12, 0.13, 0.23) + motionPulse(t - 0.65, 0.10, 0.11, 0.28);
    pose.down = load * 14 - lift * 24;
    pose.left = foot('left', -4 * lift, 27 * lift, 10 * lift);
    pose.right = foot('right', 5 * lift, 25 * lift, 13 * lift);
    pose.arms = motionPulse(t, 0.25, 0.63, 1.27);
    return pose;
  }
  if (action === 'crouch') {
    const weight = ease(t / 0.44) * (1 - ease((t - 0.91) / 0.54));
    pose.down = weight * 62;
    pose.lean = -0.09 * weight;
    pose.arms = weight * 0.65;
    return pose;
  }
  if (action === 'jump') {
    const load = t < 0.26 ? Math.sin(Math.PI * t / 0.26) * 32 : 0;
    const flight = t > 0.26 && t < 0.67 ? Math.sin(Math.PI * (t - 0.26) / 0.41) : 0;
    const land = t > 0.67 && t < 0.99 ? Math.sin(Math.PI * (t - 0.67) / 0.32) * 24 : 0;
    pose.down = load + land - flight * 52;
    pose.left = foot('left', -5 * flight, 48 * flight, 13 * flight);
    pose.right = foot('right', 5 * flight, 46 * flight, 17 * flight);
    pose.arms = Math.max(flight, (load + land) / 60);
    return pose;
  }
  if (action === 'twist' || action === 'finger_dance') {
    const weight = ease(t / 0.24) * (1 - ease((t - 2.02) / 0.47));
    pose.phase = t * Math.PI * 2;
    pose.yaw = Math.sin(pose.phase * 0.76) * weight * (action === 'twist' ? 0.38 : 0.14);
    pose.x = Math.sin(pose.phase * 0.76) * weight * 9;
    pose.down = weight * 6;
    pose.arms = weight * (action === 'twist' ? 0.58 : 1);
    pose.fingers = action === 'finger_dance' ? ease((t - 0.37) / 0.23) * (1 - ease((t - 1.96) / 0.31)) : 0;
    return pose;
  }
  const dance = action === 'dance';
  const timings = [0, 0.32, 0.59, 0.96, 1.43, 1.76, 2.04, 2.44, 3.14];
  const beats = dance ? timings.length - 1 : 6;
  const upcoming = dance ? timings.findIndex(mark => mark > t) : -1;
  const stage = dance ? upcoming < 0 ? beats : upcoming - 1 + (t - timings[upcoming - 1]) / (timings[upcoming] - timings[upcoming - 1]) : t / 0.43;
  const step = Math.min(beats, Math.floor(stage));
  const f = Math.min(1, stage - step);
  const weight = ease(stage / 0.8) * (1 - ease((stage - beats + 0.7) / 0.7));
  const distances = dance ? [0, 28, 40, 14, -20, -36, -24, 0, 0] : [0, 28, 55, 64, 34, 12, 0];
  const current = distances[step], next = distances[Math.min(beats, step + 1)];
  const previous = distances[Math.max(0, step - 1)];
  const stride = (next - previous) * ease(f);
  const lead = step % 2 === 0 ? 'right' : 'left';
  const lift = Math.sin(Math.PI * f) ** (dance ? 1.4 : 1) * weight * (dance ? [21, 33, 19, 26, 22, 31, 17, 13][Math.min(step, 7)] : 15);
  pose[lead] = foot(lead, previous + stride, lift, lift * 0.22);
  const support = lead === 'left' ? 'right' : 'left';
  pose[support] = foot(support, current);
  // The avatar faces the camera, so these are step-together moves. The swing foot
  // stays on its own side; the planted foot keeps its contact point while weight transfers.
  const stance = dance ? 35 : 41;
  if (lead === 'right') pose.right.x = Math.max(pose.right.x, pose.left.x + stance);
  else pose.left.x = Math.min(pose.left.x, pose.right.x - stance);
  pose.x = current + (next - current) * ease(f) * (dance ? 1 : 0.63);
  if (step === beats) pose.x = 0;
  pose.down = weight * (dance ? 7 + Math.cos(f * 2 * Math.PI) * 6 - Math.sin(Math.PI * f) * 5 : 4 + Math.cos(f * 2 * Math.PI) * 2);
  pose.phase = stage * Math.PI;
  pose.yaw = Math.sin(pose.phase) * weight * (dance ? 0.29 : 0.14);
  pose.lean = Math.sin(pose.phase + (dance ? 0.32 : 0)) * weight * (dance ? 0.092 : 0.058);
  pose.arms = weight * (dance ? 0.89 : 0.41);
  return pose;
}

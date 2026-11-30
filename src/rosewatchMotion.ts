import { popDanceArm, popDanceBody } from './popDanceChoreo';
import {
  blendPosedArm,
  gestureArm,
  imagePoint,
  legRest,
  point,
  posedArm,
  project,
  relaxedArm,
  type ArmIntent,
  type Point3,
  type Side,
} from './rosewatchRig';

export const rosewatchActions = [
  'stand',
  'crouch',
  'jump',
  'twist',
  'walk',
  'dance',
  'finger_dance',
  'wave',
  'kick',
  'shy',
  'delight',
  'pout',
] as const;
export type RosewatchAction = (typeof rosewatchActions)[number];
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

/** Natural playback duration (in ms) for each standing choreography action. */
export function rosewatchActionDuration(action: RosewatchAction | null): number {
  switch (action) {
    case 'dance':
      return 5200;
    case 'finger_dance':
      return 4200;
    case 'twist':
      return 3600;
    case 'walk':
      return 3100;
    case 'wave':
      return 2200;
    case 'delight':
      return 2200;
    case 'shy':
      return 2100;
    case 'pout':
      return 2000;
    case 'crouch':
      return 1600;
    case 'kick':
      return 1400;
    case 'jump':
      return 1200;
    default:
      return 3000;
  }
}

const ease = (t: number) => ((t = Math.max(0, Math.min(1, t))), t * t * (3 - 2 * t));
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
    arms: Math.max(lift, landing * 0.72),
    phase: 0,
    fingers: 0,
  };
}

export function dragMotionArm(side: Side, lift: number, swing: number, time: number, landingAge: number): ArmIntent {
  const sideSway = swing * (side === 'left' ? -1 : 1);
  const phase = side === 'left' ? 0 : 1.3;
  const ripple = Math.sin(time * 6.3 + phase);
  const brace =
    motionPulse(time, 0.1 + phase * 0.055, 0.18 + phase * 0.04, 0.48) +
    motionPulse(landingAge / 1000, 0.13, 0.23, 0.39) * 0.67;
  const suspended = posedArm(
    side,
    point(0.37 + sideSway * 0.13 + brace * 0.12, 0.92, -0.05 + ripple * 0.095),
    point(-0.11 + sideSway * 0.15 + ripple * 0.082, 0.83 - brace * 0.49, 0.32 + brace * 0.56),
    point(0.02 + sideSway * 0.12 + ripple * 0.08, 0.91 - brace * 0.43, 0.3 + brace * 0.55),
    'rest',
  );
  return blendPosedArm(side, suspended, lift);
}

export function bodyMotionArm(
  action: RosewatchAction,
  side: Side,
  motion: BodyMotion,
  time: number,
  leads: Side,
): ArmIntent {
  const rest = relaxedArm(side);
  const sign = side === 'left' ? -1 : 1;
  const swing = Math.sin(motion.phase) * sign;
  let pose = rest;

  switch (action) {
    case 'crouch':
      pose = posedArm(side, point(0.49, 0.87, -0.11), point(-0.37, 0.08, 0.92), point(-0.31, 0.23, 0.89), 'keys');
      break;
    case 'jump':
      pose = posedArm(side, point(0.56, 0.78, -0.08), point(-0.18, -0.68, 0.72), point(-0.06, -0.82, 0.58), 'wave');
      break;
    case 'twist':
    case 'finger_dance':
    case 'dance':
      pose = popDanceArm(action, side, time, leads);
      break;
    case 'walk':
      pose = posedArm(
        side,
        point(0.34, 0.91, swing * 0.44),
        point(-0.16, 0.68 - Math.max(0, swing) * 0.24, 0.38 + swing * 0.52),
        point(-0.04, 0.78 - Math.max(0, swing) * 0.22, 0.34 + swing * 0.45),
        'rest',
      );
      break;
    case 'wave':
      return side === leads
        ? gestureArm(side, 'wave', time)
        : blendPosedArm(
            side,
            posedArm(side, point(0.38, 0.9, 0.05), point(-0.22, 0.56, 0.62), point(-0.12, 0.68, 0.58), 'rest'),
            motion.arms * 0.55,
          );
    case 'shy':
      return side === leads
        ? blendPosedArm(side, gestureArm(side, 'think', time), motion.arms)
        : blendPosedArm(
            side,
            posedArm(side, point(0.42, 0.88, 0.08), point(-0.36, 0.22, 0.84), point(-0.28, 0.34, 0.82), 'chin'),
            motion.arms * 0.72,
          );
    case 'kick':
      pose = posedArm(side, point(0.46, 0.86, -0.12), point(-0.24, 0.36, 0.78), point(-0.14, 0.42, 0.76), 'wave');
      break;
    case 'delight': {
      const pump = Math.sin(time * 13 + (side === 'left' ? 0 : 0.9)) * 0.14;
      pose = posedArm(
        side,
        point(0.56, 0.76, -0.22),
        point(-0.08 + pump, -0.88, 0.48),
        point(0.04 + pump * 1.2, -0.95, 0.36),
        'wave',
      );
      pose.palmRoll = (1 - motion.arms) * 0.48 + pump * 0.9;
      break;
    }
    case 'pout':
      pose = posedArm(side, point(0.54, 0.82, -0.1), point(-0.42, 0.18, 0.88), point(-0.34, 0.28, 0.84), 'rest');
      break;
  }
  return blendPosedArm(side, pose, motion.arms);
}

export function torsoOffset(x: number, y: number, motion: BodyMotion): { x: number; y: number } {
  const dx = x - 278;
  const dy = y - 307;
  // Out-of-plane turn is capped so head, shoulders and bodice stay one flat connected figure
  const yaw = Math.max(-0.16, Math.min(0.16, motion.yaw));
  const yawX = Math.cos(yaw) * dx + yaw * 0.17 * dy;
  const sin = Math.sin(motion.lean);
  const cos = Math.cos(motion.lean);
  return { x: cos * yawX - sin * dy - dx, y: sin * yawX + cos * dy - dy };
}

export function getRosewatchMotion(
  action: RosewatchAction | null,
  age: number,
  leads: Side = 'right',
): BodyMotion {
  const t = Math.max(0, age) / 1000;
  const pose: BodyMotion = {
    x: 0,
    down: 0,
    yaw: 0,
    lean: 0,
    left: foot('left'),
    right: foot('right'),
    arms: 0,
    phase: 0,
    fingers: 0,
  };
  if (action === 'stand' || !action) {
    // Calm breathing idle poise without pendulum rocking
    const g = performance.now() * 0.001 * 1.9;
    const sway = Math.sin(g);
    pose.x = sway * 1.8;
    pose.down = Math.pow(Math.sin(g * 1.5), 2) * 2.2;
    pose.yaw = sway * 0.04;
    pose.lean = -sway * 0.015;
    pose.phase = g;
    return pose;
  }

  if (action === 'twist' || action === 'finger_dance' || action === 'dance') {
    return popDanceBody(action, t, leads);
  }

  const outward = leads === 'left' ? -1 : 1;
  if (action === 'wave') {
    const greeting = motionPulse(t, 0.22, 1.45, 2.18);
    const sway = Math.sin(t * 7.8);
    pose.lean = outward * greeting * (0.065 + sway * 0.02);
    pose.yaw = outward * greeting * (0.16 + sway * 0.05);
    pose.x = -outward * greeting * (6 + sway * 2.5);
    pose.down = greeting * (3 + Math.pow(Math.sin(t * 7.8), 2) * 5);
    pose.arms = greeting;
    pose.phase = t * 7.8;
    pose[leads] = foot(leads, outward * greeting * 8, Math.max(0, sway) * greeting * 16, greeting * 14);
    return pose;
  }
  if (action === 'shy' || action === 'pout') {
    const shy = action === 'shy';
    const dur = shy ? 2.05 : 1.95;
    const weight = motionPulse(t, 0.22, dur - 0.55, dur);
    const wiggle = Math.sin(t * (shy ? 7.2 : 9.6));
    pose.yaw = outward * weight * ((shy ? 0.24 : 0.26) + wiggle * 0.06);
    pose.lean = outward * weight * ((shy ? -0.075 : 0.07) + wiggle * 0.02);
    pose.x = outward * weight * ((shy ? 8 : 11) + wiggle * 3);
    pose.down = weight * ((shy ? 10 : 6) + Math.abs(wiggle) * 4);
    pose.arms = weight * (shy ? 0.96 : 0.85);
    pose.phase = t * 7.2;
    if (!shy) {
      const stomp = Math.max(0, Math.sin(t * 11)) * weight;
      pose[leads] = foot(leads, outward * 8, stomp * 24, stomp * 18);
    }
    return pose;
  }
  if (action === 'kick') {
    const shift = motionPulse(t, 0.16, 0.78, 1.35);
    const strike = motionPulse(t - 0.12, 0.18, 0.52, 0.95);
    pose.x = -outward * shift * 22;
    pose.down = shift * 9 - strike * 5;
    pose.yaw = -outward * strike * 0.22;
    pose.lean = -outward * shift * 0.075;
    pose[leads] = foot(leads, outward * (strike * 44 + shift * 8), strike * 88, strike * 38);
    pose.arms = shift * 0.88;
    return pose;
  }
  if (action === 'delight') {
    const env = motionPulse(t, 0.16, 1.65, 2.18);
    const hopCycle = t * Math.PI * 2.2;
    const air = Math.max(0, Math.sin(hopCycle));
    const squash = Math.max(0, -Math.sin(hopCycle));
    pose.down = env * (squash * 15 - air * 28);
    pose.yaw = Math.sin(hopCycle * 0.5) * env * 0.15;
    pose.lean = -Math.sin(hopCycle * 0.5) * env * 0.05;
    pose.x = Math.sin(hopCycle * 0.5) * env * 8;
    pose.left = foot('left', -6 * air * env, 30 * air * env, 14 * air * env);
    pose.right = foot('right', 6 * air * env, 28 * air * env, 18 * air * env);
    pose.arms = env * 0.96;
    pose.phase = hopCycle;
    pose.fingers = env * 0.55;
    return pose;
  }
  if (action === 'crouch') {
    const weight = ease(t / 0.36) * (1 - ease((t - 1.02) / 0.52));
    pose.down = weight * 58;
    pose.yaw = Math.sin(t * 4.2) * weight * 0.12;
    pose.lean = -0.07 * weight;
    pose.arms = weight * 0.72;
    return pose;
  }
  if (action === 'jump') {
    const load = t < 0.24 ? Math.sin((Math.PI * t) / 0.24) * 30 : 0;
    const flight = t > 0.24 && t < 0.72 ? Math.sin((Math.PI * (t - 0.24)) / 0.48) : 0;
    const land = t > 0.72 && t < 1.12 ? Math.sin((Math.PI * (t - 0.72)) / 0.4) * 22 : 0;
    pose.down = load + land - flight * 54;
    pose.yaw = flight * outward * 0.14;
    pose.left = foot('left', -7 * flight, 50 * flight, 16 * flight);
    pose.right = foot('right', 7 * flight, 48 * flight, 20 * flight);
    pose.arms = Math.max(flight, (load + land) / 50);
    return pose;
  }

  // 'walk': Brisk bouncy stage step-together stroll
  const beats = 6;
  const stage = t / 0.44;
  const step = Math.min(beats, Math.floor(stage));
  const f = Math.min(1, stage - step);
  const weight = ease(stage / 0.8) * (1 - ease((stage - beats + 0.7) / 0.7));
  const distances = [0, 28, 55, 64, 34, 12, 0];
  const current = distances[step];
  const next = distances[Math.min(beats, step + 1)];
  const previous = distances[Math.max(0, step - 1)];
  const stride = (next - previous) * ease(f);
  const lead = step % 2 === 0 ? 'right' : 'left';
  const lift = Math.sin(Math.PI * f) * weight * 22;
  pose[lead] = foot(lead, previous + stride, lift, lift * 0.45);
  const support = lead === 'left' ? 'right' : 'left';
  pose[support] = foot(support, current);
  const stance = 41;
  if (lead === 'right') pose.right.x = Math.max(pose.right.x, pose.left.x + stance);
  else pose.left.x = Math.min(pose.left.x, pose.right.x - stance);
  pose.x = current + (next - current) * ease(f) * 0.72;
  if (step === beats) pose.x = 0;
  pose.down = weight * (5 + Math.cos(f * 2 * Math.PI) * 4);
  pose.phase = stage * Math.PI;
  pose.yaw = Math.sin(pose.phase) * weight * 0.16;
  pose.lean = -Math.sin(pose.phase) * weight * 0.05;
  pose.arms = weight * 0.62;
  return pose;
}

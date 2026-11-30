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

/** Snappy idol beat curve: holds pose briefly on beat accent, whips crisply across center. */
const snapSin = (phase: number, sharpness = 0.72): number => {
  const s = Math.sin(phase);
  return Math.sign(s) * Math.pow(Math.abs(s), sharpness);
};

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
    case 'twist': {
      // Loli-Kami / Viral Hip-Twist Pendulum: wide 3D counter-swinging arms with wrist flicks
      const groove = snapSin(motion.phase - 0.35, 0.75) * sign;
      const pump = (1 + Math.sin(motion.phase * 2)) * 0.5;
      pose = posedArm(
        side,
        point(0.48 + groove * 0.16, 0.82 - pump * 0.12, groove * 0.28),
        point(-0.32 + groove * 0.26, 0.18 - groove * 0.48 - pump * 0.16, 0.78 - groove * 0.12),
        point(-0.18 + groove * 0.24, 0.24 - groove * 0.52, 0.82),
        groove > 0.25 ? 'wave' : 'rest',
      );
      pose.palmRoll = groove * 0.36;
      break;
    }
    case 'walk':
      pose = posedArm(
        side,
        point(0.34, 0.91, swing * 0.44),
        point(-0.16, 0.68 - Math.max(0, swing) * 0.24, 0.38 + swing * 0.52),
        point(-0.04, 0.78 - Math.max(0, swing) * 0.22, 0.34 + swing * 0.45),
        'rest',
      );
      break;
    case 'dance': {
      // 3-Phrase Viral Anime Otaku Medley:
      // 0.0–1.75s: Caramelldansen bunny-ear flicks beside head
      // 1.75–3.55s: Chika Dance snappy alternating chest-to-camera pushes & cheek framing
      // 3.55–5.20s: Loli-Kami electric figure-8 wrist waves & idol finale pose
      if (time < 1.75) {
        const flick = Math.sin(motion.phase * 2);
        pose = posedArm(
          side,
          point(0.64 + flick * 0.05, 0.72, -0.18),
          point(-0.22 + flick * 0.12, -0.92 + Math.abs(flick) * 0.08, 0.18),
          point(-0.14 + flick * 0.26, -0.96, 0.24),
          'wave',
        );
        pose.palmRoll = 0.24 + flick * 0.42;
      } else if (time < 3.55) {
        const alt = snapSin(motion.phase, 0.68) * sign;
        const pushForward = Math.max(0, alt);
        pose = posedArm(
          side,
          point(0.46 + pushForward * 0.14, 0.84 - pushForward * 0.14, 0.06 + pushForward * 0.22),
          point(-0.34 + pushForward * 0.22, -0.18 - (1 - pushForward) * 0.44, 0.64 + pushForward * 0.32),
          point(-0.18 + pushForward * 0.2, -0.22 - (1 - pushForward) * 0.52, 0.72 + pushForward * 0.26),
          pushForward > 0.35 ? 'wave' : 'chin',
        );
        pose.palmRoll = alt * 0.38;
      } else {
        const fig8X = Math.sin(motion.phase * 1.5 + (side === 'left' ? 0 : 1.57));
        const fig8Y = Math.sin(motion.phase * 3);
        pose = posedArm(
          side,
          point(0.58 + fig8X * 0.14, 0.78 - fig8Y * 0.08, fig8X * 0.2),
          point(-0.24 + fig8X * 0.28, -0.46 - fig8Y * 0.38, 0.72),
          point(-0.12 + fig8X * 0.32, -0.62 - fig8Y * 0.34, 0.76),
          'wave',
        );
        pose.palmRoll = 0.32 + fig8X * 0.45;
      }
      break;
    }
    case 'finger_dance': {
      // Phrase 1 (0–2.0s): Cute Neko-paw curls near cheeks; Phrase 2 (2.0–4.2s): Overhead heart/wrist circles
      const circleX = Math.cos(motion.phase * 1.4 + (side === 'left' ? 0 : Math.PI * 0.65));
      const circleY = Math.sin(motion.phase * 2.8);
      if (time < 2.0) {
        pose = posedArm(
          side,
          point(0.54 + circleX * 0.08, 0.82, -0.08),
          point(-0.34 + circleX * 0.14, -0.58 + circleY * 0.18, 0.68),
          point(-0.22 + circleX * 0.18, -0.74 + circleY * 0.2, 0.74),
          'chin',
        );
        pose.palmRoll = circleX * 0.32;
      } else {
        pose = posedArm(
          side,
          point(0.66 + circleX * 0.08, 0.74, -0.16),
          point(-0.24 + circleX * 0.18, -0.88 + circleY * 0.14, 0.12 + circleX * 0.16),
          point(-0.16 + circleX * 0.24, -0.96 + circleY * 0.12, 0.18),
          'wave',
        );
        pose.palmRoll = (1 - motion.arms) * 0.45 + circleX * 0.38;
      }
      break;
    }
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
    // Subtle rhythmic 114 BPM idol stand groove so characters stay organically alive even while idle
    const g = (performance.now() * 0.001) * 2.1;
    const sway = Math.sin(g);
    const kneeBounce = Math.pow(Math.sin(g * 2), 2);
    pose.x = sway * 5.2;
    pose.down = kneeBounce * 2.8;
    pose.yaw = sway * 0.085;
    pose.lean = -sway * 0.028;
    pose.phase = g;
    return pose;
  }

  const outward = leads === 'left' ? -1 : 1;
  if (action === 'wave') {
    const greeting = motionPulse(t, 0.22, 1.45, 2.18);
    const sway = Math.sin(t * 7.8);
    pose.lean = outward * greeting * (0.085 + sway * 0.025);
    pose.yaw = outward * greeting * (0.22 + sway * 0.08);
    pose.x = -outward * greeting * (8 + sway * 4);
    pose.down = greeting * (3 + Math.pow(Math.sin(t * 7.8), 2) * 6);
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
    pose.yaw = outward * weight * ((shy ? 0.34 : 0.38) + wiggle * 0.08);
    pose.lean = outward * weight * ((shy ? -0.105 : 0.095) + wiggle * 0.024);
    pose.x = outward * weight * ((shy ? 10 : 15) + wiggle * 4);
    pose.down = weight * ((shy ? 12 : 7) + Math.abs(wiggle) * 5);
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
    pose.x = -outward * shift * 26;
    pose.down = shift * 10 - strike * 6;
    pose.yaw = -outward * strike * 0.28;
    pose.lean = -outward * shift * 0.095;
    pose[leads] = foot(leads, outward * (strike * 46 + shift * 10), strike * 92, strike * 44);
    pose.arms = shift * 0.88;
    return pose;
  }
  if (action === 'delight') {
    // Double joyful idol hop with cheering arms!
    const env = motionPulse(t, 0.16, 1.65, 2.18);
    const hopCycle = t * Math.PI * 2.2;
    const air = Math.max(0, Math.sin(hopCycle));
    const squash = Math.max(0, -Math.sin(hopCycle));
    pose.down = env * (squash * 16 - air * 30);
    pose.yaw = Math.sin(hopCycle * 0.5) * env * 0.24;
    pose.lean = -Math.sin(hopCycle * 0.5) * env * 0.075;
    pose.x = Math.sin(hopCycle * 0.5) * env * 14;
    pose.left = foot('left', -6 * air * env, 32 * air * env, 16 * air * env);
    pose.right = foot('right', 6 * air * env, 30 * air * env, 20 * air * env);
    pose.arms = env * 0.96;
    pose.phase = hopCycle;
    pose.fingers = env * 0.55;
    return pose;
  }
  if (action === 'crouch') {
    const weight = ease(t / 0.36) * (1 - ease((t - 1.02) / 0.52));
    pose.down = weight * 62;
    pose.yaw = Math.sin(t * 4.2) * weight * 0.16;
    pose.lean = -0.09 * weight;
    pose.arms = weight * 0.72;
    return pose;
  }
  if (action === 'jump') {
    const load = t < 0.24 ? Math.sin((Math.PI * t) / 0.24) * 32 : 0;
    const flight = t > 0.24 && t < 0.72 ? Math.sin((Math.PI * (t - 0.24)) / 0.48) : 0;
    const land = t > 0.72 && t < 1.12 ? Math.sin((Math.PI * (t - 0.72)) / 0.4) * 24 : 0;
    pose.down = load + land - flight * 56;
    pose.yaw = flight * outward * 0.18;
    pose.left = foot('left', -7 * flight, 52 * flight, 18 * flight);
    pose.right = foot('right', 7 * flight, 50 * flight, 22 * flight);
    pose.arms = Math.max(flight, (load + land) / 52);
    return pose;
  }
  if (action === 'twist' || action === 'finger_dance') {
    const isTwist = action === 'twist';
    const endT = isTwist ? 3.55 : 4.15;
    const weight = ease(t / 0.22) * (1 - ease((t - (endT - 0.48)) / 0.48));
    // 132 BPM = 2.2 beats/sec -> 1.1 full L-R cycles/sec
    const cycle = t * Math.PI * 2.2;
    const groove = snapSin(cycle, 0.72);
    const beatBounce = Math.pow(Math.sin(cycle * 2), 2);
    pose.phase = cycle;
    pose.yaw = groove * weight * (isTwist ? 0.43 : 0.28);
    // Classic Otaku Dance S-curve: hips pop one way, upper torso counter-leans slightly!
    pose.x = groove * weight * (isTwist ? 22 : 14);
    pose.lean = -groove * weight * (isTwist ? 0.096 : 0.068);
    pose.down = weight * (4 + beatBounce * (isTwist ? 15 : 11));
    pose.arms = weight * (isTwist ? 0.92 : 1.0);
    pose.fingers = isTwist ? weight * 0.35 : ease((t - 0.18) / 0.22) * (1 - ease((t - (endT - 0.4)) / 0.38));

    // Alternating knee-bend & heel-pop footwork ("屈膝—顶胯—换边")
    const leftPop = Math.max(0, groove) * weight;
    const rightPop = Math.max(0, -groove) * weight;
    pose.left = foot('left', groove * weight * 8 - leftPop * 6, leftPop * (isTwist ? 24 : 16), leftPop * 22);
    pose.right = foot('right', groove * weight * 8 + rightPop * 6, rightPop * (isTwist ? 24 : 16), rightPop * 22);
    return pose;
  }

  if (action === 'dance') {
    // 5.2s 135 BPM Viral Anime Otaku Dance Medley (Caramelldansen -> Chika Step -> Loli-Kami Drop)
    const weight = ease(t / 0.22) * (1 - ease((t - 4.68) / 0.5));
    const beatHz = 2.25; // 135 BPM
    const halfCycle = t * Math.PI * beatHz;
    const hipSnap = snapSin(halfCycle, 0.68);
    const doubleBounce = Math.pow(Math.sin(halfCycle * 2), 2);

    pose.phase = halfCycle;
    if (t < 1.75) {
      // Phrase 1: Caramelldansen vigorous ∞ hip swing + bunny-ear knee bounce
      pose.x = hipSnap * weight * 26;
      pose.yaw = hipSnap * weight * 0.39;
      pose.lean = -hipSnap * weight * 0.108;
      pose.down = weight * (5 + doubleBounce * 17);
      const lKick = Math.max(0, hipSnap) * weight;
      const rKick = Math.max(0, -hipSnap) * weight;
      pose.left = foot('left', hipSnap * weight * 12 - lKick * 12, lKick * 29, lKick * 22);
      pose.right = foot('right', hipSnap * weight * 12 + rKick * 12, rKick * 29, rKick * 22);
      pose.fingers = weight * 0.65;
    } else if (t < 3.55) {
      // Phrase 2: Chika Dance crisp side-step travel + forward toe-point kicks
      const travel = Math.sin(((t - 1.75) / 1.8) * Math.PI * 2);
      const stepKick = Math.abs(Math.sin(halfCycle * 2));
      pose.x = travel * weight * 36;
      pose.yaw = (hipSnap * 0.75 + travel * 0.35) * weight * 0.4;
      pose.lean = -hipSnap * weight * 0.088;
      pose.down = weight * (4 + (1 - stepKick) * 14);
      const leadRight = Math.sin(halfCycle) >= 0;
      if (leadRight) {
        pose.right = foot('right', travel * weight * 30 + 16 * stepKick, stepKick * 34 * weight, stepKick * 28 * weight);
        pose.left = foot('left', travel * weight * 24, 0, 0);
      } else {
        pose.left = foot('left', travel * weight * 30 - 16 * stepKick, stepKick * 34 * weight, stepKick * 28 * weight);
        pose.right = foot('right', travel * weight * 24, 0, 0);
      }
      pose.fingers = weight * 0.45;
    } else {
      // Phrase 3: Loli-Kami high-energy Drop bounce + sweeping 3D skirt spin-sway
      const spinWave = snapSin(halfCycle * 1.15, 0.65);
      pose.x = spinWave * weight * 22;
      pose.yaw = spinWave * weight * 0.44;
      pose.lean = -spinWave * weight * 0.1;
      pose.down = weight * (6 + doubleBounce * 19);
      const hop = Math.max(0, -Math.cos(halfCycle * 2)) * weight;
      pose.left = foot('left', -8 * hop, 24 * hop, 18 * hop);
      pose.right = foot('right', 8 * hop, 24 * hop, 18 * hop);
      pose.fingers = weight * 0.85;
    }
    pose.arms = weight * 0.96;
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
  pose.yaw = Math.sin(pose.phase) * weight * 0.24;
  pose.lean = -Math.sin(pose.phase) * weight * 0.068;
  pose.arms = weight * 0.62;
  return pose;
}

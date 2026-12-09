import {
  blendArm,
  imagePoint,
  legRest,
  point,
  posedArm,
  project,
  type ArmIntent,
  type Point3,
  type Side,
} from './rosewatchRig';

export type PopDanceAction = 'twist' | 'finger_dance' | 'dance';

export interface PopDanceBody {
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

const ease = (t: number) => ((t = Math.max(0, Math.min(1, t))), t * t * (3 - 2 * t));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const foot = (side: Side, x = 0, lift = 0, depth = 0) =>
  imagePoint(legRest[side].ankle.x + x, project(legRest[side].ankle).y - lift, depth);
const lerpFoot = (a: Point3, b: Point3, t: number): Point3 =>
  point(lerp(a.x, b.x, t), lerp(a.y, b.y, t), lerp(a.z, b.z, t));
const mixArm = (a: ArmIntent, b: ArmIntent, t: number): ArmIntent => ({
  ...blendArm(a, b, t),
  palm: t >= 0.5 ? b.palm : a.palm,
});

/** Crisp K-Pop down-bounce groove: fast beat drop (0..0.24) + elastic buoyant rebound. */
export const downBounce = (beat: number): number => {
  const f = ((beat % 1) + 1) % 1;
  return f < 0.24 ? ease(f / 0.24) : 1 - ease((f - 0.24) / 0.76);
};

/** Hit-Hold-Switch envelope: snaps across center in 28% of a beat, holds cleanly at ±1 for 72%. */
export const holdSwitch = (beat: number): number => {
  const idx = Math.floor(beat);
  const f = beat - idx;
  const target = idx % 2 === 0 ? 1 : -1;
  return lerp(-target, target, ease(f / 0.28));
};

/** Crisp foot toe-tap / kick impulse returning solidly to planted ground. */
export const tapPulse = (beat: number): number => {
  const f = ((beat % 1) + 1) % 1;
  return f < 0.68 ? Math.pow(Math.sin((f / 0.68) * Math.PI), 1.15) : 0;
};

// Planar-readable pop & idol arm vocabulary (all elbow flexes kept <= 103 deg for plump zero-twitch sleeves)
const aptStackArm = (side: Side, top: number, hit: number): ArmIntent => {
  const pose = posedArm(
    side,
    point(lerp(0.28, 0.42, top), lerp(0.95, 0.86, top), 0.12),
    point(lerp(-0.70, -0.86, top), lerp(0.58 + hit * 0.14, 0.04 - hit * 0.22, top), 0.24),
    point(lerp(-0.62, -0.80, top), lerp(0.50, -0.04 - hit * 0.16, top), 0.28),
    top > 0.5 ? 'wave' : 'rest',
  );
  pose.palmRoll = lerp(-0.14, 0.24, top);
  return pose;
};

const shyWaveArm = (side: Side, fan: number): ArmIntent => {
  const pose = posedArm(
    side,
    point(0.90, -0.28, -0.14),
    point(0.16 + fan * 0.34, -0.94, -0.10),
    point(0.20 + fan * 0.44, -0.92, -0.06),
    'wave',
  );
  pose.palmRoll = 0.22 + fan * 0.34;
  return pose;
};

const cheekSweetArm = (side: Side, bob: number): ArmIntent => {
  const pose = posedArm(
    side,
    point(0.88, -0.06 + bob * 0.05, -0.16),
    point(-0.04, -0.96, 0.06),
    point(-0.18, -0.94, 0.08),
    'chin',
  );
  pose.palmRoll = 0.12;
  return pose;
};

const heartChestArm = (side: Side, pulse: number): ArmIntent => {
  const pose = posedArm(
    side,
    point(0.42, 0.89, 0.08),
    point(-0.82, 0.20 - pulse * 0.08, 0.22),
    point(-0.74, 0.14 - pulse * 0.08, 0.26),
    'chin',
  );
  pose.palmRoll = -0.08;
  return pose;
};

const diagAccentArm = (side: Side, lift = 0): ArmIntent => {
  const pose = posedArm(
    side,
    point(0.68, 0.72 - lift * 0.22, 0.04),
    point(0.56, 0.78 - lift * 0.28, 0.12),
    point(0.58, 0.76 - lift * 0.28, 0.16),
    'wave',
  );
  pose.palmRoll = 0.22;
  return pose;
};

const heartTopArm = (side: Side, pulse: number): ArmIntent => {
  const pose = posedArm(
    side,
    point(0.88, -0.40 - pulse * 0.06, -0.14),
    point(-0.40, -0.89, -0.06),
    point(-0.52, -0.84, -0.04),
    'wave',
  );
  pose.palmRoll = 0.28;
  return pose;
};

const starBloomArm = (side: Side, sway: number): ArmIntent => {
  const pose = posedArm(
    side,
    point(0.68, -0.72, -0.10),
    point(0.56 + sway * 0.14, -0.82, -0.06),
    point(0.60 + sway * 0.18, -0.78, -0.04),
    'wave',
  );
  pose.palmRoll = 0.26 + sway * 0.20;
  return pose;
};

/** Evaluates pop/K-Pop × sweet idol arm choreography for `twist`, `finger_dance`, and `dance`. */
export function popDanceArm(action: PopDanceAction, side: Side, time: number, leads: Side): ArmIntent {
  const sign = side === 'left' ? -1 : 1;
  const outward = leads === 'left' ? -1 : 1;

  if (action === 'twist') {
    // Super Shy x 《爱你》: crisp 2-beat asymmetric diagonal hits -> symmetric star bloom finale
    const beat = time * 2.167;
    const sideHold = holdSwitch(beat * 0.5) * outward;
    const isLead = (sideHold * sign + 1) * 0.5;
    const fan = Math.sin(beat * Math.PI * 2) * 0.85;
    const groovePose = mixArm(heartChestArm(side, downBounce(beat)), shyWaveArm(side, fan), ease(isLead));
    return mixArm(groovePose, starBloomArm(side, Math.sin(beat * Math.PI) * 0.35), ease((time - 2.66) / 0.28));
  }

  if (action === 'finger_dance') {
    // P1 (0–1.5s): APT. alternating chest-stack hits
    // P2 (1.5–2.85s): 《爱你》 cute cheek frame + off-hand wave switching sides
    // P3 (2.85–4.2s): Overhead heart arch -> sparkling star bloom
    const beat = time * 2.2;
    const hit = downBounce(beat);
    const p1Pose = aptStackArm(side, (holdSwitch(beat) * sign + 1) * 0.5, hit);

    const p2Hold = holdSwitch((time - 1.48) * 1.45) * outward;
    const isCheek = (p2Hold * sign + 1) * 0.5;
    const p2Pose = mixArm(shyWaveArm(side, Math.sin(beat * Math.PI * 2) * 0.55), cheekSweetArm(side, hit), ease(isCheek));

    const p3Pose = mixArm(
      heartTopArm(side, hit),
      starBloomArm(side, Math.sin(beat * Math.PI) * 0.35),
      ease((time - 3.55) / 0.32),
    );
    return mixArm(mixArm(p1Pose, p2Pose, ease((time - 1.42) / 0.26)), p3Pose, ease((time - 2.78) / 0.26));
  }

  // 'dance' (5.2s 134 BPM): APT. chest-stack -> Super Shy step-plant wave -> 《爱你》 bloom & toe-kick Ending
  const beat = time * 2.233;
  const hit = downBounce(beat);
  const p1Pose = mixArm(
    aptStackArm(side, (holdSwitch(beat) * sign + 1) * 0.5, hit),
    diagAccentArm(side, hit * 0.4),
    ease((time - 1.18) / 0.22),
  );

  const stepHold = holdSwitch((time - 1.72) * 1.12) * outward;
  const p2Pose = mixArm(
    heartChestArm(side, hit),
    shyWaveArm(side, Math.sin(beat * Math.PI * 2)),
    ease((stepHold * sign + 1) * 0.5),
  );

  const climaxPose = mixArm(
    heartTopArm(side, hit),
    starBloomArm(side, Math.sin(beat * Math.PI) * 0.4),
    ease((time - 3.85) / 0.28),
  );
  const endingPose = side === leads ? starBloomArm(side, 0.22) : cheekSweetArm(side, 0.2);
  const p3Pose = mixArm(climaxPose, endingPose, ease((time - 4.24) / 0.26));

  return mixArm(mixArm(p1Pose, p2Pose, ease((time - 1.66) / 0.28)), p3Pose, ease((time - 3.40) / 0.28));
}

/** Evaluates pop/K-Pop × sweet idol body groove and footwork for `twist`, `finger_dance`, and `dance`. */
export function popDanceBody(action: PopDanceAction, t: number, leads: Side): PopDanceBody {
  const outward = leads === 'left' ? -1 : 1;

  if (action === 'twist') {
    const weight = ease(t / 0.22) * (1 - ease((t - 3.12) / 0.44));
    const beat = t * 2.167;
    const sideHold = holdSwitch(beat * 0.5) * outward;
    const bounce = downBounce(beat);
    const tap = tapPulse(beat);
    const endMix = ease((t - 2.66) / 0.28);

    const gX = -sideHold * 10;
    const rActive = Math.max(0, sideHold);
    const lActive = Math.max(0, -sideHold);
    const gLeft = foot('left', (gX * 0.45 - 18 * tap * lActive) * weight, 24 * tap * lActive * weight, 20 * tap * lActive * weight);
    const gRight = foot('right', (gX * 0.45 + 18 * tap * rActive) * weight, 24 * tap * rActive * weight, 20 * tap * rActive * weight);

    const kickL = leads === 'left' ? 1 : 0;
    const kickR = leads === 'right' ? 1 : 0;
    const eLeft = foot('left', (-10 * (1 - kickL) - 28 * kickL) * weight, 48 * kickL * weight, 24 * kickL * weight);
    const eRight = foot('right', (10 * (1 - kickR) + 28 * kickR) * weight, 48 * kickR * weight, 24 * kickR * weight);

    return {
      phase: beat * Math.PI,
      x: lerp(gX, -outward * 14, endMix) * weight,
      down: lerp(4 + bounce * 14, 5 + bounce * 5, endMix) * weight,
      lean: lerp(sideHold * 0.045, -outward * 0.055, endMix) * weight,
      yaw: lerp(sideHold * 0.14, -outward * 0.14, endMix) * weight,
      left: lerpFoot(gLeft, eLeft, endMix),
      right: lerpFoot(gRight, eRight, endMix),
      arms: weight * 0.96,
      fingers: weight * (0.45 + endMix * 0.35),
    };
  }

  if (action === 'finger_dance') {
    const weight = ease(t / 0.22) * (1 - ease((t - 3.74) / 0.44));
    const beat = t * 2.2;
    const bounce = downBounce(beat);
    const tap = tapPulse(beat);
    const m12 = ease((t - 1.42) / 0.26);
    const m23 = ease((t - 2.78) / 0.26);

    const hSwitch = holdSwitch(beat);
    const p1L = foot('left', -4 * weight, Math.max(0, -hSwitch) * tap * 14 * weight, 12 * Math.max(0, -hSwitch) * tap * weight);
    const p1R = foot('right', 4 * weight, Math.max(0, hSwitch) * tap * 14 * weight, 12 * Math.max(0, hSwitch) * tap * weight);

    const p2Hold = holdSwitch((t - 1.48) * 1.45) * outward;
    const p2L = foot('left', -16 * Math.max(0, -p2Hold) * tap * weight, 22 * Math.max(0, -p2Hold) * tap * weight, 18 * Math.max(0, -p2Hold) * tap * weight);
    const p2R = foot('right', 16 * Math.max(0, p2Hold) * tap * weight, 22 * Math.max(0, p2Hold) * tap * weight, 18 * Math.max(0, p2Hold) * tap * weight);

    const hop = Math.max(0, -Math.cos(beat * Math.PI * 2)) * weight;
    const p3L = foot('left', -7 * hop, 18 * hop, 14 * hop);
    const p3R = foot('right', 7 * hop, 18 * hop, 14 * hop);

    return {
      phase: beat * Math.PI,
      x: lerp(lerp(0, p2Hold * 9, m12), 0, m23) * weight,
      lean: lerp(lerp(hSwitch * 0.018, p2Hold * 0.058, m12), Math.sin(beat * Math.PI) * 0.024, m23) * weight,
      yaw: lerp(lerp(hSwitch * 0.07, p2Hold * 0.13, m12), 0, m23) * weight,
      down: (4 + bounce * lerp(lerp(14, 11, m12), 13, m23)) * weight,
      left: lerpFoot(lerpFoot(p1L, p2L, m12), p3L, m23),
      right: lerpFoot(lerpFoot(p1R, p2R, m12), p3R, m23),
      arms: weight,
      fingers: ease((t - 0.18) / 0.22) * (1 - ease((t - 3.76) / 0.36)),
    };
  }

  // 'dance' (5.2s)
  const weight = ease(t / 0.22) * (1 - ease((t - 4.70) / 0.48));
  const beat = t * 2.233;
  const bounce = downBounce(beat);
  const tap = tapPulse(beat);
  const m12 = ease((t - 1.66) / 0.28);
  const m23 = ease((t - 3.40) / 0.28);
  const endMix = ease((t - 4.24) / 0.26);

  const p1Sign = holdSwitch(beat);
  const p1L = foot('left', -8 * Math.max(0, -p1Sign) * tap * weight, 16 * Math.max(0, -p1Sign) * tap * weight, 14 * Math.max(0, -p1Sign) * tap * weight);
  const p1R = foot('right', 8 * Math.max(0, p1Sign) * tap * weight, 16 * Math.max(0, p1Sign) * tap * weight, 14 * Math.max(0, p1Sign) * tap * weight);

  const stepHold = holdSwitch((t - 1.72) * 1.12) * outward;
  const stepX = stepHold * 22;
  const transit = 1 - Math.abs(stepHold);
  const p2L = foot('left', (stepX - 10 * Math.max(0, -stepHold) * tap) * weight, (transit * 24 + Math.max(0, -stepHold) * tap * 20) * weight, 18 * tap * weight);
  const p2R = foot('right', (stepX + 10 * Math.max(0, stepHold) * tap) * weight, (transit * 24 + Math.max(0, stepHold) * tap * 20) * weight, 18 * tap * weight);

  const hop = Math.max(0, -Math.cos(beat * Math.PI * 2)) * weight;
  const bloomL = foot('left', -8 * hop, 20 * hop, 14 * hop);
  const bloomR = foot('right', 8 * hop, 20 * hop, 14 * hop);
  const kickL = leads === 'left' ? 1 : 0;
  const kickR = leads === 'right' ? 1 : 0;
  const endL = foot('left', (-10 * (1 - kickL) - 34 * kickL) * weight, 52 * kickL * weight, 26 * kickL * weight);
  const endR = foot('right', (10 * (1 - kickR) + 34 * kickR) * weight, 52 * kickR * weight, 26 * kickR * weight);

  return {
    phase: beat * Math.PI,
    x: lerp(lerp(0, stepX, m12), lerp(0, -outward * 14, endMix), m23) * weight,
    lean: lerp(lerp(p1Sign * 0.022, stepHold * 0.052, m12), lerp(0, -outward * 0.06, endMix), m23) * weight,
    yaw: lerp(lerp(p1Sign * 0.09, stepHold * 0.14, m12), lerp(0, -outward * 0.14, endMix), m23) * weight,
    down: (4 + bounce * lerp(lerp(15, 13, m12), lerp(15, 5, endMix), m23)) * weight,
    left: lerpFoot(lerpFoot(p1L, p2L, m12), lerpFoot(bloomL, endL, endMix), m23),
    right: lerpFoot(lerpFoot(p1R, p2R, m12), lerpFoot(bloomR, endR, endMix), m23),
    arms: weight * 0.98,
    fingers: weight * lerp(lerp(0.5, 0.72, m12), 0.88, m23),
  };
}

export type Side = 'left' | 'right';
export type Point3 = {x: number; y: number; z: number};
export type Palm = 'rest' | 'keys' | 'wave' | 'chin' | 'up' | 'cover';

export const point = (x: number, y: number, z = 0): Point3 => ({x, y, z});
export const add = (a: Point3, b: Point3): Point3 => point(a.x + b.x, a.y + b.y, a.z + b.z);
export const subtract = (a: Point3, b: Point3): Point3 => point(a.x - b.x, a.y - b.y, a.z - b.z);
const scale = (a: Point3, n: number): Point3 => point(a.x * n, a.y * n, a.z * n);
export const magnitude = (a: Point3): number => Math.hypot(a.x, a.y, a.z);
const dot = (a: Point3, b: Point3): number => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: Point3, b: Point3): Point3 => point(
  a.y * b.z - a.z * b.y,
  a.z * b.x - a.x * b.z,
  a.x * b.y - a.y * b.x,
);
export const lerpPoint = (a: Point3, b: Point3, t: number): Point3 => add(a, scale(subtract(b, a), t));
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const radians = (degrees: number) => degrees * Math.PI / 180;
const unit = (a: Point3, fallback = point(0, 1)): Point3 => {
  const length = magnitude(a);
  return length > 1e-6 ? scale(a, 1 / length) : fallback;
};
const perpendicular = (a: Point3, axis: Point3): Point3 => subtract(a, scale(axis, dot(a, axis)));
const cameraSlope = 0.68;
export const keyFingerLength = 39;
export const project = (a: Point3): {x: number; y: number} => ({x: a.x, y: a.y + a.z * cameraSlope});
export const imagePoint = (x: number, y: number, z = 0): Point3 => point(x, y - cameraSlope * z, z);

// Coordinates on the 555 × 740 neutral reference, with z pointing towards the viewer.
// The sleeve flexes below the fabric puff, where the original artwork has its elbow.
export const armRest = {
  left: {
    shoulder: imagePoint(208, 214), elbow: imagePoint(184, 310, 6), wrist: imagePoint(156, 390, 11),
    fingertip: imagePoint(141, 423, 12), upper: 'upperLeft', lower: 'lowerLeft', hand: 'handLeft',
  },
  right: {
    shoulder: imagePoint(348, 214), elbow: imagePoint(371, 309, 6), wrist: imagePoint(399, 386, 11),
    fingertip: imagePoint(419, 421, 12), upper: 'upperRight', lower: 'lowerRight', hand: 'handRight',
  },
} as const;

export const legRest = {
  left: {hip: imagePoint(251, 344), knee: imagePoint(252, 521, 13), ankle: imagePoint(257, 680)},
  right: {hip: imagePoint(305, 344), knee: imagePoint(305, 521, 13), ankle: imagePoint(301, 680)},
} as const;

export interface ArmIntent {
  wrist: Point3;
  elbowGuide: Point3;
  fingertipDirection: Point3;
  palm: Palm;
  shoulderLift: number;
  minimumElbowFlex: number;
  wristSwing: number;
  minimumOutward: number;
  shoulderOffset?: Point3;
  forearmInward?: number;
  palmRoll?: number;
}

export type Gesture = 'cover' | 'think' | 'wave' | 'shrug' | 'sleep';

export interface JointChain {
  root: Point3;
  joint: Point3;
  end: Point3;
}

interface BendHistory {
  joint: Point3;
  seconds: number;
}

function solveHinge(
  root: Point3, target: Point3, guide: Point3, upper: number, lower: number,
  minimumFlex: number, maximumFlex: number, previous?: BendHistory, clearance?: {side: number; distance: number; inward?: number},
): JointChain {
  const delta = subtract(target, root);
  const axis = unit(delta);
  // Elbow and knee flexion are measured from straight. Clamp the goal using the law of cosines,
  // then solve both segments at their original lengths, including when the screen target is out of reach.
  const reachAt = (flexion: number) => Math.sqrt(upper ** 2 + lower ** 2 + 2 * upper * lower * Math.cos(radians(flexion)));
  const reach = clamp(magnitude(delta), reachAt(maximumFlex), reachAt(minimumFlex));
  const along = (upper ** 2 + reach ** 2 - lower ** 2) / (2 * reach);
  const height = Math.sqrt(Math.max(0, upper ** 2 - along ** 2));
  const end = add(root, scale(axis, reach));
  const fallback = Math.abs(axis.z) < 0.9 ? point(0, 0, 1) : point(0, 1);
  let pole = unit(perpendicular(subtract(guide, root), axis), unit(perpendicular(fallback, axis)));
  const keepOutward = (bend: Point3): Point3 => {
    if (!clearance || height <= 0.01) return bend;
    const lateral = point(clearance.side, 0);
    const projected = perpendicular(lateral, axis);
    const variation = magnitude(projected);
    if (variation <= 0.001) return bend;
    const outer = unit(projected);
    const fromShoulder = clearance.distance;
    const fromWrist = clearance.inward === undefined ? -Infinity : dot(subtract(end, root), lateral) + clearance.inward;
    const center = along * dot(axis, lateral);
    const minimum = clamp((Math.max(fromShoulder, fromWrist) - center) / (height * variation), -1, 1);
    const maximum = clearance.inward === undefined ? 1 : Math.max(minimum, (62 - center) / (height * variation));
    const lateralBend = dot(bend, outer);
    const limitedBend = clamp(lateralBend, minimum, maximum);
    if (lateralBend === limitedBend) return bend;
    const tangent = unit(perpendicular(bend, outer), unit(cross(axis, outer)));
    return add(scale(outer, limitedBend), scale(tangent, Math.sqrt(Math.max(0, 1 - limitedBend * limitedBend))));
  };
  pole = keepOutward(pole);
  if (previous) {
    // When the wrist passes through a near-straight pose, keep the elbow's previous bend plane
    // and turn it towards the next pose at a bounded rate instead of snapping around the arm axis.
    const last = unit(perpendicular(subtract(previous.joint, root), axis), pole);
    const tangent = cross(axis, last);
    const turn = Math.atan2(dot(tangent, pole), dot(last, pole));
    const limit = 6 * clamp(previous.seconds, 0, 0.12);
    const step = clamp(turn, -limit, limit);
    pole = add(scale(last, Math.cos(step)), scale(tangent, Math.sin(step)));
  }
  pole = keepOutward(pole);
  return {
    root,
    joint: add(root, add(scale(axis, along), scale(pole, height))),
    end,
  };
}

function limitWrist(forearm: Point3, requested: Point3, limit: number): Point3 {
  const axis = unit(forearm);
  const desired = unit(requested, axis);
  const angle = radians(limit);
  if (dot(axis, desired) >= Math.cos(angle)) return desired;
  const fallback = Math.abs(axis.z) < 0.9 ? point(0, 0, 1) : point(0, 1);
  const turn = unit(perpendicular(desired, axis), unit(perpendicular(fallback, axis)));
  return add(scale(axis, Math.cos(angle)), scale(turn, Math.sin(angle)));
}

export function relaxedArm(side: Side): ArmIntent {
  const rest = armRest[side];
  return {
    wrist: rest.wrist, elbowGuide: rest.elbow,
    fingertipDirection: subtract(rest.fingertip, rest.wrist), palm: 'rest', shoulderLift: 0,
    minimumElbowFlex: 9, wristSwing: 37, minimumOutward: 12,
  };
}

export function posedArm(side: Side, upper: Point3, lower: Point3, fingers: Point3, palm: Palm): ArmIntent {
  const rest = armRest[side];
  const sign = side === 'left' ? -1 : 1;
  const vector = (direction: Point3, length: number) => scale(unit(point(direction.x * sign, direction.y, direction.z)), length);
  const elbow = add(rest.shoulder, vector(upper, magnitude(subtract(rest.elbow, rest.shoulder))));
  return {
    ...relaxedArm(side), wrist: add(elbow, vector(lower, magnitude(subtract(rest.wrist, rest.elbow)))),
    elbowGuide: elbow, fingertipDirection: point(fingers.x * sign, fingers.y, fingers.z), palm,
  };
}

export function keyboardArm(side: Side, contact: Point3, pressed: boolean, deckCenterY = 365): ArmIntent {
  const {shoulder} = armRest[side];
  const outward = side === 'left' ? -1 : 1;
  const reachX = contact.x - shoulder.x;
  const depth = clamp(108 + (contact.y - deckCenterY) * 1.08, 78, 148);
  const inward = clamp(0.31 - outward * reachX * 0.007, -0.19, 0.58);
  const fingers = unit(point(-outward * inward, pressed ? 0.14 : 0.05, 1));
  const landing = imagePoint(contact.x, contact.y - (pressed ? 0 : 4), depth);
  return {
    wrist: subtract(landing, scale(fingers, keyFingerLength)),
    elbowGuide: point(shoulder.x + outward * 43, shoulder.y + 115, -25),
    fingertipDirection: fingers,
    palm: 'keys', shoulderLift: 0, minimumElbowFlex: 47, wristSwing: 26, minimumOutward: 36, forearmInward: 14,
  };
}

export function reachOverDeck(side: Side, contact: ArmIntent, reach: number): ArmIntent {
  const rest = relaxedArm(side);
  const lifted: ArmIntent = {
    ...contact,
    wrist: point(
      0.55 * rest.wrist.x + 0.45 * contact.wrist.x,
      Math.min(contact.wrist.y - 26, rest.wrist.y - 46),
      Math.min(rest.wrist.z + 5, contact.wrist.z),
    ),
  };
  const ease = (t: number) => t * t * (3 - 2 * t);
  if (reach < 0.43) {
    const goal = blendArm(rest, lifted, ease(reach / 0.43));
    return {...goal, palm: reach < 0.24 ? 'rest' : 'keys'};
  }
  return blendArm(lifted, contact, ease((reach - 0.43) / 0.57));
}

export function mouseArm(contact: Point3, pressed: boolean): ArmIntent {
  const {shoulder} = armRest.left;
  const fingers = unit(point(0.18, pressed ? 0.25 : 0.09, 1));
  const landing = imagePoint(contact.x, contact.y - (pressed ? 0 : 4), 111);
  return {
    wrist: subtract(landing, scale(fingers, keyFingerLength)),
    elbowGuide: point(shoulder.x - 44, shoulder.y + 115, -25),
    fingertipDirection: fingers,
    palm: 'keys', shoulderLift: 0, minimumElbowFlex: 44, wristSwing: 27, minimumOutward: 37, forearmInward: 14,
  };
}

export function fingerLanding(arm: ReturnType<typeof solveArm>): {x: number; y: number} {
  return project(add(arm.end, scale(arm.fingers, keyFingerLength)));
}

export function alignHand(side: Side, intent: ArmIntent, target: Point3, previous?: BendHistory): ArmIntent {
  // Correct for the wrist-angle limit in the projection. The solver still owns both bone lengths.
  let goal = intent;
  let tip = fingerLanding(solveArm(side, goal, previous));
  for (let i = 0; i < 5; i++) {
    const error = Math.hypot(target.x - tip.x, target.y - tip.y);
    if (error < 1.6) break;
    const dx = clamp(target.x - tip.x, -16, 16);
    const dy = clamp(target.y - tip.y, -12, 12);
    const next = {...goal, wrist: add(goal.wrist, point(dx * 0.68, dy * 0.68))};
    const nextTip = fingerLanding(solveArm(side, next, previous));
    if (Math.hypot(target.x - nextTip.x, target.y - nextTip.y) >= error) break;
    goal = next;
    tip = nextTip;
  }
  return goal;
}

export function gestureArm(side: Side, gesture: Gesture, time: number): ArmIntent {
  switch (gesture) {
    case 'cover':
      return posedArm(side, point(0.35, -0.70, 0.64), point(-0.875, -0.309, -0.373), point(-0.70, -0.95, -0.21), 'cover');
    case 'think':
      return posedArm(side, point(0.484, 0.583, -0.652), point(-0.763, -0.629, -0.147), point(-0.90, -0.42, -0.05), 'chin');
    case 'wave': {
      const pulse = (from: number, to: number) => {
        const t = clamp((time - from) / (to - from), 0, 1);
        return t * t * (3 - 2 * t);
      };
      const shoulder = pulse(0.015, 0.34) * (1 - pulse(1.23, 1.84));
      const lift = pulse(0.075, 0.50) * (1 - pulse(1.31, 1.95));
      const wave = pulse(0.34, 0.54) * (1 - pulse(1.14, 1.42));
      const beat = (time - 0.46) * 12.7;
      const wrist = Math.sin(beat + 0.47) * wave;
      const elbow = Math.sin(beat - 0.28) * wave;
      const raised = posedArm(side, point(0.52 + elbow * 0.05, 0.82, -0.24 + elbow * 0.06),
        point(0.12 + elbow * 0.22, -0.93, -0.36 + elbow * 0.10),
        point(0.15 + wrist * 0.59, -0.91, -0.23 + wrist * 0.13), 'wave');
      return {...blendPosedArm(side, raised, lift, shoulder), palmRoll: (1 - lift) * 0.95 + wrist * 0.49};
    }
    case 'shrug':
      return posedArm(side, point(0.52, 0.86, -0.06), point(0.71, -0.22, 0.66), point(0.66, -0.24, 0.76), 'up');
    case 'sleep':
      return posedArm(side, point(0.27, 0.96, 0.04), point(0.31, 0.93, 0.19), point(0.47, 0.87, 0.08), 'rest');
  }
}

const viewLength = Math.hypot(1, cameraSlope);

function blendBone(side: Side, from: Point3, to: Point3, amount: number): Point3 {
  // Interpolate in camera space so a rising hand arcs around the outside of the sleeve.
  const sign = side === 'left' ? -1 : 1;
  const viewAngle = (v: Point3) => {
    const angle = Math.atan2(sign * v.x, project(v).y / viewLength);
    return angle < -2.02 ? angle + 2 * Math.PI : angle;
  };
  const viewDepth = (v: Point3) => (v.z - cameraSlope * v.y) / viewLength;
  const a = unit(from), b = unit(to);
  const angle = viewAngle(a) * (1 - amount) + viewAngle(b) * amount;
  const depth = viewDepth(a) * (1 - amount) + viewDepth(b) * amount;
  const planar = Math.sqrt(Math.max(0, 1 - depth * depth));
  const down = Math.cos(angle) * planar;
  return point(sign * Math.sin(angle) * planar, (down - cameraSlope * depth) / viewLength, (depth + cameraSlope * down) / viewLength);
}

export function followPose(side: Side, previous: JointChain & {fingers: Point3}, goal: ArmIntent,
  amount: number, upperAmount = amount): JointChain & {fingers: Point3} {
  const rest = armRest[side];
  const root = add(rest.shoulder, goal.shoulderOffset ?? point(0, 0));
  const upper = blendBone(side, subtract(previous.joint, previous.root), subtract(goal.elbowGuide, rest.shoulder), upperAmount);
  const requestedLower = blendBone(side, subtract(previous.end, previous.joint), subtract(goal.wrist, goal.elbowGuide), amount);
  const lower = limitWrist(upper, requestedLower, 142);
  const joint = add(root, scale(upper, magnitude(subtract(rest.elbow, rest.shoulder))));
  const end = add(joint, scale(lower, magnitude(subtract(rest.wrist, rest.elbow))));
  const fingers = limitWrist(lower, blendBone(side, previous.fingers, goal.fingertipDirection, amount), goal.wristSwing);
  return {root, joint, end, fingers};
}

export function blendPosedArm(side: Side, pose: ArmIntent, weight: number, upperWeight = weight): ArmIntent {
  const rest = armRest[side];
  const start = {root: rest.shoulder, joint: rest.elbow, end: rest.wrist, fingers: subtract(rest.fingertip, rest.wrist)};
  const arm = followPose(side, start, pose, weight, upperWeight);
  return {...pose, wrist: arm.end, elbowGuide: arm.joint, fingertipDirection: arm.fingers, palm: weight > 0.44 ? pose.palm : 'rest'};
}

export function blendArm(start: ArmIntent, finish: ArmIntent, amount: number): ArmIntent {
  return {
    wrist: lerpPoint(start.wrist, finish.wrist, amount),
    elbowGuide: lerpPoint(start.elbowGuide, finish.elbowGuide, amount),
    fingertipDirection: lerpPoint(unit(start.fingertipDirection), unit(finish.fingertipDirection), amount),
    palm: finish.palm,
    shoulderLift: start.shoulderLift + (finish.shoulderLift - start.shoulderLift) * amount,
    minimumElbowFlex: start.minimumElbowFlex + (finish.minimumElbowFlex - start.minimumElbowFlex) * amount,
    wristSwing: start.wristSwing + (finish.wristSwing - start.wristSwing) * amount,
    minimumOutward: start.minimumOutward + (finish.minimumOutward - start.minimumOutward) * amount,
    shoulderOffset: lerpPoint(start.shoulderOffset ?? point(0, 0), finish.shoulderOffset ?? point(0, 0), amount),
    forearmInward: finish.forearmInward === undefined ? undefined :
      (start.forearmInward ?? -66) * (1 - amount) + finish.forearmInward * amount,
    palmRoll: (start.palmRoll ?? 0) * (1 - amount) + (finish.palmRoll ?? 0) * amount,
  };
}

export function solveArm(side: Side, intent: ArmIntent, previous?: BendHistory): JointChain & {fingers: Point3} {
  const rest = armRest[side];
  const shoulder = add(add(rest.shoulder, point(0, -intent.shoulderLift, intent.shoulderLift * 0.38)), intent.shoulderOffset ?? point(0, 0));
  const upper = magnitude(subtract(rest.elbow, rest.shoulder));
  const lower = magnitude(subtract(rest.wrist, rest.elbow));
  const chain = solveHinge(shoulder, intent.wrist, intent.elbowGuide, upper, lower, intent.minimumElbowFlex, 142, previous,
    {side: side === 'left' ? -1 : 1, distance: intent.minimumOutward, inward: intent.forearmInward});
  return {
    ...chain,
    fingers: limitWrist(subtract(chain.end, chain.joint), intent.fingertipDirection, intent.wristSwing),
  };
}

export function solveLeg(side: Side, ankleTarget: Point3): JointChain {
  const rest = legRest[side];
  return solveHinge(rest.hip, ankleTarget, point(rest.knee.x, rest.knee.y, 82),
    magnitude(subtract(rest.knee, rest.hip)), magnitude(subtract(rest.ankle, rest.knee)), 5, 111);
}

/**
 * Computes a clamped perspective magnification factor for a 3D depth offset.
 *
 * @param z Depth offset in 1x art units (`+Z` toward viewer).
 * @param focal Virtual camera focal distance in 1x art units.
 * @return Perspective scale factor clamped to `[0.86, 1.18]`.
 */
export function perspectiveScale(z: number, focal = 920): number {
  return clamp(focal / Math.max(240, focal - z), 0.86, 1.18);
}

/**
 * Orbits a rest-pose joint horizontally around `centerX` by `yaw` (`> 0` turns right,
 * advancing screen-left `+Z` and receding screen-right `-Z`).
 *
 * @param restPoint Rest-pose joint in solver 3D coordinates.
 * @param centerX Horizontal spine/pelvis pivot (`278`).
 * @param yaw Yaw rotation angle in radians.
 * @param depthRatio Ratio scaling Z depth excursion relative to horizontal radius.
 * @return Orbited 3D joint coordinate.
 */
export function orbitJoint3D(restPoint: Point3, centerX: number, yaw: number, depthRatio = 0.82): Point3 {
  const dx = restPoint.x - centerX;
  const x = centerX + dx * Math.cos(yaw);
  const z = restPoint.z - dx * Math.sin(yaw) * depthRatio;
  return point(x, restPoint.y, z);
}

/**
 * Solves the 2-bone leg chain with 3D hip yaw orbit around `centerX = 278`.
 *
 * @param side Leg side (`'left'` or `'right'`).
 * @param ankleTarget Target ankle position in solver 3D coordinates.
 * @param pelvisYaw Pelvis yaw angle in radians.
 * @return Solved hip-knee-ankle `JointChain`.
 */
export function solveLegWithYaw(side: Side, ankleTarget: Point3, pelvisYaw: number): JointChain {
  const rest = legRest[side];
  const hip = orbitJoint3D(rest.hip, 278, pelvisYaw * 0.55, 0.75);
  return solveHinge(
    hip,
    ankleTarget,
    point(rest.knee.x + (hip.x - rest.hip.x), rest.knee.y, 82 + hip.z),
    magnitude(subtract(rest.knee, rest.hip)),
    magnitude(subtract(rest.ankle, rest.knee)),
    5,
    111,
  );
}

/** Height and knee compression in canvas units at take-off, airborne, and landing. */
export function jumpMotion(age: number): {height: number; crouch: number} {
  if (age < 0 || age > 700) return {height: 0, crouch: 0};
  if (age < 170) {
    return {height: 0, crouch: 15 * Math.sin(Math.PI * age / 170)};
  }
  if (age < 465) {
    const flight = (age - 170) / 295;
    return {height: 78 * flight * (1 - flight), crouch: 0};
  }
  return {height: 0, crouch: 12 * Math.sin(Math.PI * (age - 465) / 235)};
}

import type { WebGLRenderer } from 'three';
import type { DaFeiYuLayout } from './dafeiyuRenderer';
import type { PetTapZone } from './petInteraction';
import { drawCatEmotionMark, type CatEmotionMark } from './catEmotionMarks';
import type { RosewatchPoseSnapshot, RosewatchStage3D } from './rosewatch3d';
import { StandingActivityScheduler } from './standingActivityScheduler';
import { StandingBioVitality, type BioVitalityOutput } from './standingBioVitality';
import { drawDeskHandContactShadow, drawStandingGroundShadow } from './standingContactShadow';
import { VIRTUAL_PERSP, virtualAxis } from './standingFlatSpace';
import { rosewatchParts } from './rosewatchParts';
import atlasUrl from './assets/rosewatch/parts.webp';
import hairLeftUrl from './assets/rosewatch/hair-left.webp';
import hairRightUrl from './assets/rosewatch/hair-right.webp';
import {
  bodyMotionArm,
  dragMotionArm,
  getRosewatchDragMotion,
  getRosewatchMotion,
  motionPulse,
  rosewatchActionDuration,
  rosewatchActions,
  torsoOffset,
  type BodyMotion,
  type RosewatchAction,
} from './rosewatchMotion';
import {
  alignHand,
  armRest,
  blendArm,
  blendPosedArm,
  fingerLanding,
  followPose,
  gestureArm,
  imagePoint,
  jumpMotion,
  keyboardArm,
  legRest,
  mouseArm,
  orbitJoint3D,
  point,
  posedArm,
  project,
  reachOverDeck,
  relaxedArm,
  solveArm,
  solveLegWithYaw,
  type ArmIntent,
  type Palm,
  type Side,
} from './rosewatchRig';
import { drawFlexVerticalSprite, Spring1D } from './springPhysics';

type Point = { x: number; y: number };
type Part = keyof typeof rosewatchParts;
type Paint = CanvasRenderingContext2D;
export type RosewatchTouchZone = Exclude<PetTapZone, 'tail'>;

interface BodyState {
  curious: boolean;
  cross: boolean;
  sleep: number;
  yawn: number;
  touch: number;
  boop: boolean;
  dragging: boolean;
  dragLift: number;
  dragSwing: number;
}

interface Hand {
  intent: ArmIntent;
  arm: ReturnType<typeof solveArm>;
  target: KeyContact | null;
  held: Map<number, KeyContact>;
  tappedAt: number;
  previousPalm: Palm;
  palmBlend: number;
  heading: number;
  reach: number;
  overDesk: boolean;
  device: 'keys' | 'mouse' | null;
  selected: KeyContact | null;
  selectedAt: number;
  moveFrom: Point | null;
  pressure: number;
}

type KeyContact = { id: string; point: Point };
type TapReaction = { action: RosewatchAction; side: Side; start: number };

const ART_CENTER = 278;
const ART_TOP = 5;
const ART_SCALE = 0.575;
const SIDES = ['left', 'right'] as const;
const PALM_PARTS = {
  keys: 'palmDown',
  wave: 'palmForward',
  chin: 'palmCurl',
  up: 'palmUp',
  cover: 'palmDown',
} as const;
const PALM_SCALE: Record<Palm, number> = {
  rest: 1.08,
  keys: 1.15,
  wave: 1.28,
  chin: 1.22,
  up: 1.25,
  cover: 1.24,
};
const ACTION_MARKS: Partial<Record<RosewatchAction, readonly CatEmotionMark[]>> = {
  wave: ['heart', 'sparkle'],
  shy: ['heart', 'sparkle'],
  delight: ['sparkle', 'heart'],
  pout: ['anger'],
  dance: ['sparkle', 'sparkle', 'heart'],
  finger_dance: ['sparkle'],
  twist: ['sparkle', 'heart'],
  kick: ['bang', 'sparkle'],
};
const NECK = { x: 278, y: 172 };
const EMPTY_BIO: BioVitalityOutput = {
  breathChest: 0,
  breathShoulder: 0,
  breathHead: 0,
  breathTrail: 0,
  breathInflate: 0.5,
  eyeClosureL: 0,
  eyeClosureR: 0,
  blinkNod: 0,
  upperLidOffset: 0,
  saccadeX: 0,
  saccadeY: 0,
  pupilScale: 1,
  driftYaw: 0,
  driftPitch: 0,
  driftRoll: 0,
  driftSwayX: 0,
  lightShiftX: 0,
  lightShiftY: 0,
};
const HAIR = {
  left: {
    url: hairLeftUrl,
    x: 163,
    y: 142,
    width: 87,
    height: 157,
    pin: { x: 220, y: 150 },
    fallback: 'hairLeft',
  },
  right: {
    url: hairRightUrl,
    x: 312,
    y: 139,
    width: 80,
    height: 164,
    pin: { x: 335, y: 147 },
    fallback: 'hairRight',
  },
} as const;

const clamp = (value: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, value));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const angle = (a: Point, b: Point) => Math.atan2(b.y - a.y, b.x - a.x);
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const inOval = ({ x, y }: Point, cx: number, cy: number, rx: number, ry: number) =>
  ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;

function segmentDistance(at: Point, a: Point, b: Point): number {
  const x = b.x - a.x;
  const y = b.y - a.y;
  const t = clamp(((at.x - a.x) * x + (at.y - a.y) * y) / Math.max(1, x * x + y * y), 0, 1);
  return Math.hypot(at.x - a.x - t * x, at.y - a.y - t * y);
}

const elbowFold = ({ root, joint, end }: Hand['arm']) =>
  Math.abs(Math.sin((angle(project(root), project(joint)) - angle(project(joint), project(end))) * 0.5));

function newHand(side: Side): Hand {
  const intent = relaxedArm(side);
  return {
    intent,
    arm: solveArm(side, intent),
    target: null,
    held: new Map(),
    tappedAt: -10000,
    previousPalm: 'rest',
    palmBlend: 1,
    heading: angle(project(armRest[side].wrist), project(armRest[side].fingertip)),
    reach: 0,
    overDesk: false,
    device: null,
    selected: null,
    selectedAt: -10000,
    moveFrom: null,
    pressure: 0,
  };
}

export class RosewatchRenderer {
  private atlas: HTMLImageElement | null = null;
  private hair: Record<Side, HTMLImageElement> | null = null;
  private hands = { left: newHand('left'), right: newHand('right') };
  private state: BodyState = {
    curious: false,
    cross: false,
    sleep: 0,
    yawn: 0,
    touch: 0,
    boop: false,
    dragging: false,
    dragLift: 0,
    dragSwing: 0,
  };
  private inputAt = -10000;
  private mouseAt = -10000;
  private privacyAt = -10000;
  private bio = new StandingBioVitality('rosewatch');
  private bioOut: BioVitalityOutput = EMPTY_BIO;
  private gaze = { x: 0, y: 0 };
  private eyeClosure = 0;
  private eyeClosureL = 0;
  private eyeClosureR = 0;
  private deskBounce = 0;
  private deskClearance = 0;
  private danceClimaxMarked = false;
  private headTilt = 0;
  private bodyShift = { x: 0, y: 0 };
  private working = 0;
  private puzzled = 0;
  private startled = 0;
  private surprisedFace = 0;
  private surpriseAt = -10000;
  private bowed = 0;
  private cheering = 0;
  private jumpAt = -10000;
  private waveAt = -10000;
  private jump = 0;
  private target: Point | null = null;
  private action: RosewatchAction | null = null;
  private actionAt = 0;
  private activityScheduler = new StandingActivityScheduler();
  private idleQueue: RosewatchAction[] = [];
  private lastIdleAction: RosewatchAction | null = null;
  private actionSide: Side = 'right';
  private motion = getRosewatchMotion(null, 0);
  private mouseContact = false;
  private pet: {
    zone: RosewatchTouchZone;
    point: Point;
    strength: number;
    start: number;
    until: number;
  } | null = null;
  private petAmount = 0;
  private privacyBow = 0;
  private dragReleasedAt = -10000;
  private dragStartedAt = -10000;
  private skirtDrift = 0;
  private emotionMark: { kind: CatEmotionMark; side: Side; at: number } | null = null;
  private reaction: TapReaction | null = null;
  private noseTapAt = -10000;
  private noseTapCount = 0;
  private shy = 0;
  private huff = 0;

  // 2nd-order damped springs for Live2D-style follow-through, anticipation & bounce
  private headTiltSpring = new Spring1D(0);
  private headNodSpring = new Spring1D(0);
  private bodySquashSpring = new Spring1D(0);
  private skirtSwaySpring = new Spring1D(0);
  private skirtBounceSpring = new Spring1D(0);
  private watchSpring = new Spring1D(0);
  private hairMidSpring = { left: new Spring1D(0), right: new Spring1D(0) };
  private hairTipSpring = { left: new Spring1D(0), right: new Spring1D(0) };
  private hairFloatSpring = new Spring1D(0);
  private sparkleLagX = new Spring1D(0);
  private sparkleLagY = new Spring1D(0);
  private prevBodyY = 0;
  private prevBodyVelX = 0;
  private hoverWarmth = 0;
  private breathValue = 0;
  private idleSway = 0;
  private sharedRenderer: WebGLRenderer | null = null;
  private stage3d: RosewatchStage3D | null = null;
  private stage3dLoading = false;
  private stage3dFailed = false;

  /** Connects the shared offscreen WebGLRenderer from `RosewatchDesk3D` (or `null` for 2D fallback). */
  public setSharedRenderer(renderer: WebGLRenderer | null): void {
    this.sharedRenderer = renderer;
    if (!renderer) {
      this.stage3d?.dispose();
      this.stage3d = null;
      return;
    }
    if (this.stage3d || this.stage3dLoading || this.stage3dFailed) return;
    this.stage3dLoading = true;
    void import('./rosewatch3d')
      .then(({ RosewatchStage3D }) => {
        if (!this.sharedRenderer || this.stage3d) return;
        this.stage3d = new RosewatchStage3D();
      })
      .catch(() => {
        this.stage3dFailed = true;
      })
      .finally(() => {
        this.stage3dLoading = false;
      });
  }

  public setBodyState(state: BodyState): void {
    const now = performance.now();
    const releaseDelay = this.hands.left.reach || this.hands.right.reach ? 430 : 0;
    if (state.touch > 0.65 && this.state.touch <= 0.65) {
      this.jumpAt = performance.now() + releaseDelay;
      this.bodySquashSpring.impulse(1.6);
    }
    if (state.touch > 0.5 && this.state.touch <= 0.5) {
      this.waveAt = now + releaseDelay;
      this.mark(['heart', 'sparkle'], 'left', this.waveAt + 180);
    }
    if (state.cross && !this.state.cross) {
      this.jumpAt = this.waveAt = -10000;
      this.surpriseAt = now;
      this.headNodSpring.impulse(-18);
      this.bodySquashSpring.impulse(-1.4);
      this.mark(['anger'], 'right', now + 95);
    }
    if (state.dragging && !this.state.dragging) {
      this.dragReleasedAt = -10000;
      this.dragStartedAt = now;
      this.mouseAt = this.jumpAt = this.waveAt = -10000;
      this.pet = null;
      this.reaction = null;
      this.bodySquashSpring.impulse(-1.8);
      this.hairFloatSpring.impulse(-1.5);
      this.mark(['bang'], 'left', now + 80);
    } else if (!state.dragging && this.state.dragging && this.state.dragLift > 0.16) {
      this.dragReleasedAt = now;
      this.activityScheduler.recordDragRelease(now);
      this.bodySquashSpring.impulse(2.8);
      this.skirtBounceSpring.impulse(2.6);
      this.hairFloatSpring.impulse(2.4);
    }
    this.state = state;
  }

  public isAnimating(): boolean {
    return this.action !== null || this.reaction !== null || this.pet !== null;
  }

  /** Smooth 0..1 desk stage-clearance weight during idol dance performances. */
  public getDeskClearance(): number {
    return this.deskClearance;
  }

  public play(action: RosewatchAction, now: number): void {
    this.action = action;
    this.actionAt = now;
    this.actionSide = Math.random() < 0.5 ? 'left' : 'right';
    this.activityScheduler.recordActionStarted(now + rosewatchActionDuration(action));
    this.reaction = null;
    if (action === 'jump' || action === 'delight' || action === 'dance') {
      this.bodySquashSpring.impulse(1.8);
      this.skirtBounceSpring.impulse(1.7);
    } else if (action === 'twist' || action === 'finger_dance') {
      this.watchSpring.impulse((this.actionSide === 'left' ? -1 : 1) * 1.6);
      this.skirtBounceSpring.impulse(1.2);
    }
    this.danceClimaxMarked = false;
    this.mark(
      ACTION_MARKS[action],
      this.actionSide === 'left' ? 'right' : 'left',
      now + (action === 'dance' ? 440 : 175),
    );
  }

  private mark(kinds: readonly CatEmotionMark[] | undefined, side: Side, at: number): void {
    if (kinds?.length) {
      this.emotionMark = { kind: kinds[Math.floor(Math.random() * kinds.length)], side, at };
    }
  }

  private playIdle(now: number): void {
    if (!this.idleQueue.length) {
      this.idleQueue = [
        'dance',
        'finger_dance',
        'twist',
        'dance',
        'wave',
        'delight',
        'twist',
        'finger_dance',
        'shy',
        'walk',
        'kick',
      ];
    }
    let index = Math.floor(Math.random() * this.idleQueue.length);
    if (this.idleQueue[index] === this.lastIdleAction && this.idleQueue.length > 1) {
      index = (index + 1) % this.idleQueue.length;
    }
    const [action] = this.idleQueue.splice(index, 1);
    this.lastIdleAction = action;
    this.play(action, now);
  }

  public releaseSprites(): void {
    this.stage3d?.dispose();
    this.stage3d = null;
    this.atlas = null;
    this.hair = null;
    this.hands = { left: newHand('left'), right: newHand('right') };
    this.inputAt = this.mouseAt = this.privacyAt = -10000;
    this.waveAt = this.jumpAt = -10000;
    this.target = null;
    this.action = null;
    this.activityScheduler.reset();
    this.bio.reset();
    this.bioOut = EMPTY_BIO;
    this.eyeClosure = this.eyeClosureL = this.eyeClosureR = 0;
    this.deskBounce = 0;
    this.deskClearance = 0;
    this.danceClimaxMarked = false;
    this.motion = getRosewatchMotion(null, 0);
    this.pet = null;
    this.petAmount = 0;
    this.privacyBow = 0;
    this.dragReleasedAt = -10000;
    this.dragStartedAt = -10000;
    this.skirtDrift = 0;
    this.emotionMark = null;
    this.reaction = null;
    this.shy = this.huff = 0;
    this.noseTapCount = 0;
    this.headTiltSpring.reset(0);
    this.headNodSpring.reset(0);
    this.bodySquashSpring.reset(0);
    this.skirtSwaySpring.reset(0);
    this.skirtBounceSpring.reset(0);
    this.watchSpring.reset(0);
    this.hairMidSpring.left.reset(0);
    this.hairMidSpring.right.reset(0);
    this.hairTipSpring.left.reset(0);
    this.hairTipSpring.right.reset(0);
    this.hairFloatSpring.reset(0);
    this.sparkleLagX.reset(0);
    this.sparkleLagY.reset(0);
  }

  public onPrivacyModeChanged(active: boolean): void {
    if (!active) return;
    this.pet = null;
    this.petAmount = 0;
    this.reaction = null;
    this.noseTapCount = 0;
    this.emotionMark = null;
    for (const side of SIDES) {
      const hand = this.hands[side];
      hand.held.clear();
      hand.tappedAt = -10000;
      hand.pressure = 0;
    }
  }

  public keyPressure(id: string): number {
    const matching = SIDES.find((side) => this.hands[side].selected?.id === id);
    return matching ? this.hands[matching].pressure : 0;
  }

  public contactKeys(): string[] {
    return SIDES.flatMap((side) => {
      const hand = this.hands[side];
      return hand.pressure > 0.17 && hand.selected ? [hand.selected.id] : [];
    });
  }

  public isMouseContact(): boolean {
    return this.mouseContact;
  }

  public onPrivacyTyping(): void {
    this.privacyAt = performance.now();
    this.activityScheduler.recordPrivacyTyping(this.privacyAt);
    this.headNodSpring.impulse(6);
  }

  public resetLeftHandForMouse(): void {
    if (!this.hands.left.held.size) this.hands.left.tappedAt = -10000;
  }

  public onMouseAction(now: number): void {
    if (!this.state.dragging) {
      this.mouseAt = now;
      this.activityScheduler.recordMouse(now);
      this.reaction = null;
    }
  }

  public onKeyDown(vk: number, id: string, point: Point, layout: DaFeiYuLayout, repeat: boolean): void {
    const now = performance.now();
    this.reaction = null;
    this.activityScheduler.recordKey(now, repeat);
    const prior = SIDES.find((side) => this.hands[side].held.has(vk));
    const handBoundary =
      layout.keyPoint && id !== 'space'
        ? (layout.keyPoint('f').x + layout.keyPoint('j').x) / 2
        : layout.kbCenterX;
    const side = prior ?? (point.x < handBoundary ? 'left' : 'right');
    const contact = { id, point };
    this.hands[side].held.set(vk, contact);
    this.hands[side].target = contact;
    if (!repeat || now - this.hands[side].tappedAt > 110) {
      this.hands[side].tappedAt = now;
      // Subtle lively head/body rhythm bounce per keystroke
      this.headNodSpring.impulse(4.5);
      this.bodySquashSpring.impulse(0.26);
    }
    this.target = point;
    this.inputAt = now;
  }

  public onKeyUp(vk: number): void {
    for (const side of SIDES) this.hands[side].held.delete(vk);
  }

  private unproject(point: Point, layout: DaFeiYuLayout): Point {
    return this.fromCanvas(point, layout.logicalW);
  }

  private fromCanvas(point: Point, width: number): Point {
    return {
      x: (point.x - width / 2) / ART_SCALE + ART_CENTER - this.bodyShift.x - this.motion.x,
      y: (point.y - ART_TOP) / ART_SCALE - this.bodyShift.y,
    };
  }

  private toCanvas(p: Point, layout: DaFeiYuLayout): Point {
    return {
      x: layout.logicalW / 2 + (p.x - ART_CENTER + this.bodyShift.x + this.motion.x) * ART_SCALE,
      y: ART_TOP + (p.y + this.bodyShift.y) * ART_SCALE,
    };
  }

  private headTransform(now: number): {
    rotation: number;
    x: number;
    y: number;
    scaleX: number;
    scaleY: number;
  } {
    const neck = torsoOffset(NECK.x, NECK.y, this.motion);
    const nod = this.bowed * (5.2 + Math.sin(now / 740) * 2.4) + this.headNodSpring.value;
    const squash = clamp(this.bodySquashSpring.value * 0.045, -0.05, 0.06);
    const breathLift = -this.bioOut.breathHead * 2.8 + this.bioOut.blinkNod * 1.45;
    return {
      rotation: this.headTilt + this.motion.lean * 0.48,
      x: this.gaze.x * 0.65 + neck.x + this.idleSway * 2.2 + this.bioOut.driftSwayX * 0.45,
      y:
        1.45 * this.gaze.y +
        nod +
        breathLift +
        neck.y +
        this.privacyBow * 10 -
        this.petAmount * (this.pet?.zone === 'chin' ? 8 : 0),
      scaleX: 1 + squash * 0.55,
      scaleY: 1 - this.bowed * 0.034 - squash * 0.72,
    };
  }

  public touchZone(x: number, y: number, width: number, headOnly: boolean): RosewatchTouchZone | null {
    const at = this.fromCanvas({ x, y }, width);
    const head = this.headTransform(performance.now());
    const dx = at.x - NECK.x;
    const dy = at.y - NECK.y;
    const cos = Math.cos(head.rotation);
    const sin = Math.sin(head.rotation);
    const face = {
      x: NECK.x + cos * dx + sin * dy - head.x,
      y: 151 + (NECK.y + cos * dy - sin * dx - head.y - 151) / head.scaleY,
    };
    if (inOval(face, 278, 131, 13, 10)) return 'nose';
    if (inOval(face, 278, 157, 23, 10)) return 'chin';
    if (inOval(face, 278, 107, 74, 69)) return 'head';
    if (headOnly) return null;

    for (const side of SIDES) {
      const { arm, heading } = this.hands[side];
      const wrist = project(arm.end);
      const tip = { x: wrist.x + 42 * Math.cos(heading), y: wrist.y + 42 * Math.sin(heading) };
      if (segmentDistance(at, wrist, tip) < 18) return side === 'left' ? 'leftHand' : 'rightHand';
      const elbow = project(arm.joint);
      if (segmentDistance(at, project(arm.root), elbow) < 21 || segmentDistance(at, elbow, wrist) < 19) {
        return side === 'left' ? 'leftArm' : 'rightArm';
      }
      const foot = this.legPose(side, performance.now()).ankle;
      if (inOval(at, foot.x, foot.y + 19, 22, 27)) return side === 'left' ? 'leftFoot' : 'rightFoot';
    }
    const torso = torsoOffset(278, 252, this.motion);
    if (inOval(at, 278 + torso.x, 252 + torso.y, 62, 75)) return 'body';
    const hem = 307 + 286 * (1 - Math.max(0, this.motion.down) * 0.00218);
    if (at.y > 313 && at.y < hem) {
      const height = (at.y - 313) / (hem - 313);
      if (Math.abs(at.x - ART_CENTER - this.skirtOffset(height)) < mix(47, 177, height)) return 'skirt';
    }
    return null;
  }

  public petAt(
    zone: RosewatchTouchZone,
    x: number,
    y: number,
    width: number,
    strength: number,
    now: number,
  ): void {
    const current = this.pet?.zone === zone && now < this.pet.until ? this.pet : null;
    this.pet = {
      zone,
      point: this.fromCanvas({ x, y }, width),
      strength: Math.min(1, (current?.strength ?? 0) + strength),
      start: current?.start ?? now,
      until: now + (zone === 'nose' ? 480 : 960),
    };
    this.activityScheduler.recordPet(now);
    this.headNodSpring.impulse(zone === 'head' ? 3.5 : zone === 'chin' ? -4.0 : 2.0);
  }

  public reactToTap(zone: RosewatchTouchZone, now: number): void {
    if (this.state.dragging || this.hands.left.held.size || this.hands.right.held.size) return;
    this.reaction = null;
    this.mouseAt = -10000;
    if (zone === 'nose') {
      this.noseTapCount = now - this.noseTapAt < 1550 ? this.noseTapCount + 1 : 1;
      this.noseTapAt = now;
      if (this.noseTapCount < 3) {
        this.headNodSpring.impulse(-8);
        return;
      }
      this.noseTapCount = 0;
    }
    const action =
      zone === 'nose'
        ? 'pout'
        : zone.endsWith('Foot')
          ? 'kick'
          : zone.endsWith('Arm') || zone.endsWith('Hand')
            ? 'wave'
            : zone === 'skirt'
              ? 'twist'
              : zone === 'head'
                ? 'shy'
                : 'delight';
    const side = zone.startsWith('left') ? 'left' : 'right';
    this.reaction = { action, side, start: now };
    this.activityScheduler.recordTapReaction(now + rosewatchActionDuration(action));
    this.bodySquashSpring.impulse(action === 'delight' ? 1.8 : 0.9);
    this.mark(ACTION_MARKS[action], side === 'left' ? 'right' : 'left', now + 155);
  }

  public update(dt: number, now: number, layout: DaFeiYuLayout): void {
    const safeDt = Math.min(Math.max(dt, 0.001), 0.12);
    const settle = 1 - Math.exp(-safeDt * 10);
    const pet = this.pet && now < this.pet.until && !layout.privacyMode ? this.pet : null;
    this.petAmount = mix(this.petAmount, pet ? pet.strength * clamp((pet.until - now) / 300, 0, 1) : 0, settle);
    const petZone = this.pet?.zone;
    const petting = this.petAmount;
    this.privacyBow = mix(this.privacyBow, layout.privacyMode ? 1 : 0, settle);
    const time = now / 1000;
    const landingAge = now - this.dragReleasedAt;
    const dragAge = (now - this.dragStartedAt) / 1000;
    const carrying = !layout.privacyMode && (this.state.dragging || landingAge < 418);
    const dragLift = carrying ? this.state.dragLift : 0;
    const reaction = this.reaction;
    const reactionAge = reaction ? now - reaction.start : 0;
    if ((reaction && reactionAge > rosewatchActionDuration(reaction.action)) || carrying || layout.privacyMode) {
      this.reaction = null;
    }
    const responding = this.reaction !== null;
    const expression = this.reaction?.action ?? this.action;
    const expressionAge = (responding ? reactionAge : now - this.actionAt) / 1000;
    this.shy = mix(this.shy, expression === 'shy' ? motionPulse(expressionAge, 0.17, 1.45, 2.05) : 0, settle);
    this.huff = mix(this.huff, expression === 'pout' ? motionPulse(expressionAge, 0.16, 1.35, 1.95) : 0, settle);
    const delight = expression === 'delight' ? motionPulse(expressionAge, 0.16, 1.65, 2.18) : 0;
    const waveAge = expression === 'wave' ? expressionAge : (now - this.waveAt) / 1000;
    const greeting = motionPulse(waveAge, 0.2, 1.45, 2.18);
    const glance =
      motionPulse(waveAge - 0.13, 0.12, 0.19, 0.47) *
      (expression === 'wave' && (reaction?.side ?? this.actionSide) === 'left' ? -1 : 1);
    const dancing =
      expression === 'dance' || expression === 'finger_dance' || expression === 'twist'
        ? motionPulse(
            expressionAge,
            0.22,
            rosewatchActionDuration(expression) / 1000 - 0.48,
            rosewatchActionDuration(expression) / 1000,
          )
        : 0;
    const heldKey = this.hands.left.held.size > 0 || this.hands.right.held.size > 0;
    const attendingToKey =
      !carrying &&
      !this.state.curious &&
      this.state.touch < 0.3 &&
      !this.state.cross &&
      (heldKey || now - this.inputAt < 510) &&
      !layout.privacyMode;
    const gazeTarget = attendingToKey ? this.target : layout.cursor;
    const look = gazeTarget && this.unproject(gazeTarget, layout);
    const cursorNearFace =
      !layout.privacyMode && !attendingToKey && look ? Math.hypot(look.x - ART_CENTER, look.y - 120) < 120 : false;
    this.hoverWarmth = mix(this.hoverWarmth, cursorNearFace ? 1 : 0, settle * 0.7);

    const prevEyeX = clamp(this.bioOut.saccadeX, -5.2, 5.2);
    const prevEyeY = clamp(this.bioOut.saccadeY, -3.4, 3.4);
    const eyesX = look ? clamp((look.x - ART_CENTER) / 62, -4.4, 4.4) : 0;
    const targetGazeX =
      eyesX * (1 - greeting * 0.65) -
      this.shy * 2.5 +
      glance * 3.4 +
      dancing * Math.sin(this.motion.phase + 0.52) * 2.2 -
      dragLift * this.state.dragSwing * 1.5;
    const targetGazeY = (look ? clamp((look.y - 118) / 96, -2.6, 2.6) : 0) + this.shy * 1.7 + this.working * 2.35;

    // Keep smooth head/body gaze decoupled from VOR saccade output to prevent feedback oscillation
    this.gaze.x = mix(this.gaze.x, targetGazeX, settle * 1.25);
    this.gaze.y = mix(this.gaze.y, targetGazeY, settle * 1.25);

    const liveHeadYaw = clamp(
      this.motion.yaw * 1.12 + this.gaze.x * 0.045 - this.shy * 0.14 + this.huff * 0.1 + this.bioOut.driftYaw,
      -0.46,
      0.46,
    );
    const liveHeadPitch = clamp(
      this.gaze.y * 0.045 + this.bowed * 0.22 + this.privacyBow * 0.18 + this.working * 0.11 + this.headNodSpring.value * 0.008 + this.bioOut.driftPitch,
      -0.22,
      0.34,
    );
    const actionWeight =
      this.action !== null || this.reaction !== null || carrying
        ? 1
        : clamp(Math.max(dancing, greeting, delight, petting), 0, 1);
    const arousal = clamp(
      Math.max(this.cheering, this.surprisedFace, this.startled, dancing, delight, this.working * 0.55),
      0,
      1,
    );
    const bio = this.bio.step({
      dt: safeDt,
      now,
      targetGazeX,
      targetGazeY,
      headYaw: liveHeadYaw,
      headPitch: liveHeadPitch,
      actionWeight,
      working: this.working,
      arousal,
      sleep: this.state.sleep,
      hovered: cursorNearFace,
    });
    this.bioOut = bio;
    this.breathValue = bio.breathChest;

    // Live2D-style eye specular highlight secondary jiggle
    const eyeGazeX = clamp(bio.saccadeX, -5.2, 5.2);
    const eyeGazeY = clamp(bio.saccadeY, -3.4, 3.4);
    const gazeVelX = (eyeGazeX - prevEyeX) / Math.max(0.008, safeDt);
    const gazeVelY = (eyeGazeY - prevEyeY) / Math.max(0.008, safeDt);
    this.sparkleLagX.step(clamp(-gazeVelX * 0.045, -1.2, 1.2), safeDt, 260, 15);
    this.sparkleLagY.step(clamp(-gazeVelY * 0.045, -1.0, 1.0), safeDt, 260, 15);

    const smileAge = now - this.waveAt;
    const smileBlink =
      smileAge > 105 && smileAge < 308 ? Math.sin(((smileAge - 105) / 203) * Math.PI) * 0.27 : 0;
    const baseClosure = Math.max(
      this.state.sleep * 0.99,
      this.state.yawn * 0.62,
      this.state.touch * 0.13 + smileBlink,
      this.state.boop ? 0.63 : 0,
      petting * (petZone === 'nose' ? 0.97 : petZone === 'chin' ? 0.78 : 0.57),
      delight * 0.67,
      this.cheering * 0.16,
      this.huff * 0.26,
      motionPulse(landingAge / 1000 - 0.1, 0.08, 0.1, 0.23) * 0.66,
      layout.privacyMode ? 0.99 : 0,
    );
    this.eyeClosureL = clamp(Math.max(bio.eyeClosureL, baseClosure), 0, 1);
    this.eyeClosureR = clamp(Math.max(bio.eyeClosureR, baseClosure), 0, 1);
    this.eyeClosure = Math.max(this.eyeClosureL, this.eyeClosureR);
    this.working = mix(this.working, attendingToKey ? 1 : 0, settle);
    this.puzzled = mix(this.puzzled, this.state.curious ? 1 : 0, settle);
    this.startled = mix(this.startled, this.state.cross ? 1 : 0, settle);
    this.surprisedFace = this.state.cross
      ? Math.exp(-Math.max(0, now - this.surpriseAt - 140) / 670)
      : this.state.dragging
        ? dragLift * (0.15 + motionPulse(dragAge, 0.08, 0.23, 0.59) * 0.7)
        : 0;
    this.bowed = mix(this.bowed, this.state.sleep, settle);
    this.cheering = mix(
      this.cheering,
      this.state.cross
        ? 0
        : Math.max(
            this.state.touch,
            petting * 0.93,
            delight,
            this.shy * 0.42,
            greeting * 0.54,
            dancing * 0.64,
            this.hoverWarmth * 0.28,
          ) *
            (1 - this.huff),
      settle,
    );

    const jump = jumpMotion(now - this.jumpAt);
    this.jump = jump.height;

    const { left: leftHand, right: rightHand } = this.hands;
    const leftReach = leftHand.held.size || now - leftHand.tappedAt < 240 ? leftHand.target?.point.x : undefined;
    const rightReach = rightHand.held.size || now - rightHand.tappedAt < 240 ? rightHand.target?.point.x : undefined;
    const reachX =
      leftReach !== undefined && rightReach !== undefined
        ? (leftReach + rightReach) / 2
        : leftReach !== undefined
          ? leftReach + 10
          : rightReach !== undefined
            ? rightReach - 10
            : layout.logicalW / 2;
    const reachShift = carrying ? 0 : clamp(((reachX - layout.logicalW / 2) / ART_SCALE) * 0.9, -45, 45) * this.working;
    const mousing = !carrying && !responding && (now - this.mouseAt < 670 || layout.mouseLeft || layout.mouseRight);
    const occupied =
      attendingToKey ||
      mousing ||
      carrying ||
      this.state.cross ||
      this.state.curious ||
      this.state.touch > 0.25 ||
      responding ||
      petting > 0.05 ||
      this.state.sleep > 0.72 ||
      layout.privacyMode ||
      (layout.peekAmount ?? 0) > 0.05;
    if (occupied) {
      if (this.action) this.action = null;
    }
    if (this.action && now - this.actionAt > rosewatchActionDuration(this.action)) this.action = null;
    if (this.activityScheduler.shouldTrigger(now, occupied, this.action !== null)) {
      this.playIdle(now);
    }
    const stageDance = !occupied && (expression === 'dance' || expression === 'twist' || expression === 'finger_dance');
    this.deskClearance = mix(this.deskClearance, stageDance ? 1 : 0, 1 - Math.exp(-safeDt * 11));
    if (expression === 'dance' && expressionAge >= 4.1 && !this.danceClimaxMarked) {
      this.danceClimaxMarked = true;
      this.mark(['sparkle', 'heart'], this.actionSide, now);
    }

    // Lively contrapposto idol groove so she stays expressively alive even between dances
    const idleFactor = occupied || this.action ? 0.22 : 1.0;
    this.idleSway = mix(
      this.idleSway,
      (Math.sin(time * 2.1) * 0.76 + Math.sin(time * 4.2 + 0.6) * 0.24) * idleFactor,
      settle * 0.85,
    );

    const action = this.reaction?.action ?? this.action;
    const actionAge = responding ? reactionAge : now - this.actionAt;
    const actionSide = this.reaction?.side ?? this.actionSide;
    const targetMotion = carrying
      ? getRosewatchDragMotion(dragLift, this.state.dragSwing, landingAge, dragAge)
      : getRosewatchMotion(action, actionAge, actionSide);
    const previousX = this.motion.x + this.bodyShift.x;
    this.motion = this.smoothMotion(this.motion, targetMotion, 1 - Math.exp(-safeDt * 29));

    const expectedTilt =
      0.015 * this.gaze.x +
      bio.driftRoll +
      Math.sin(time * 1.9) * 0.008 +
      this.idleSway * 0.036 -
      this.motion.yaw * 0.22 +
      this.puzzled * 0.085 +
      this.bowed * 0.048 -
      dragLift * this.state.dragSwing * 0.105 +
      this.shy * 0.14 -
      this.huff * 0.105 +
      this.motion.lean * 0.48 +
      dancing * Math.sin(this.motion.phase + 0.35) * 0.042 +
      glance * 0.088 +
      petting * (petZone === 'head' ? 0.12 : petZone === 'nose' ? -0.11 : 0);
    const previousTilt = this.headTilt;
    this.headTilt = this.headTiltSpring.step(expectedTilt, safeDt, 128, 13.5);
    const danceBeatNod = dancing * Math.sin(this.motion.phase * 2) * 3.4;
    this.headNodSpring.step(danceBeatNod, safeDt, 145, 13.5);

    const mouseLean =
      mousing && leftReach === undefined && !layout.privacyMode
        ? clamp(((layout.mouseBtnX - layout.logicalW / 2 + 35) / ART_SCALE) * 0.58, -58, 0)
        : 0;
    this.bodyShift.x = mix(
      this.bodyShift.x,
      this.gaze.x * 0.72 + reachShift + mouseLean + this.idleSway * 1.5 + bio.driftSwayX,
      settle,
    );

    const nextBodyY =
      2.2 -
      this.breathValue * 3.5 +
      this.working * 2.2 +
      this.bowed * 5 +
      jump.crouch -
      jump.height +
      this.motion.down +
      petting * (petZone === 'body' ? 9 : petZone === 'nose' ? 4 : 0);
    const verticalVel = clamp((nextBodyY - this.prevBodyY) / Math.max(0.008, safeDt), -420, 420);
    this.prevBodyY = nextBodyY;
    this.bodyShift.y = nextBodyY;

    const visualVelocity = clamp(
      (this.motion.x + this.bodyShift.x - previousX) / Math.max(safeDt, 0.008),
      -520,
      520,
    );
    const horizontalAccel = clamp((visualVelocity - this.prevBodyVelX) / Math.max(safeDt, 0.008), -2600, 2600);
    this.prevBodyVelX = visualVelocity;

    // Elastic squash-and-stretch spring driven by vertical momentum + crouch/jump
    const squashTarget = clamp(jump.crouch * 0.015 - jump.height * 0.006 + verticalVel * 0.0009, -0.45, 0.55);
    this.bodySquashSpring.step(squashTarget, safeDt, 155, 14);

    // 2nd-order spring skirt physics (sway + hem billow bounce)
    const skirtTouch = petZone === 'skirt' ? petting * Math.sin(now / 139) * 14 : 0;
    const fabricTarget = clamp(
      -visualVelocity * 0.165 -
        this.motion.lean * 92 -
        this.idleSway * 5.2 -
        (carrying ? dragLift * this.state.dragSwing * 22 : 0) +
        skirtTouch,
      -42,
      42,
    );
    this.skirtDrift = this.skirtSwaySpring.step(fabricTarget, safeDt, 76, 9.5);
    const billowTarget = clamp(
      -verticalVel * 0.0032 +
        Math.abs(this.motion.yaw) * 0.28 +
        bio.breathTrail * 0.045 +
        (carrying ? dragLift * 0.22 : 0) +
        (dancing > 0.1 ? Math.abs(Math.sin(this.motion.phase)) * 0.18 : 0),
      -0.35,
      0.65,
    );
    this.skirtBounceSpring.step(billowTarget, safeDt, 92, 9.8);

    // Real pendulum spring for the waist pocket watch
    const watchTarget = clamp(
      -visualVelocity * 0.0014 -
        horizontalAccel * 0.000045 -
        this.motion.lean * 0.85 -
        (carrying ? dragLift * this.state.dragSwing * 0.25 : 0) +
        Math.sin(time * 2.2) * 0.025,
      -0.42,
      0.42,
    );
    this.watchSpring.step(watchTarget, safeDt, 64, 6.2);

    // 2-stage spring chain for flowing left & right wavy hair strands
    const tiltVel = clamp((this.headTilt - previousTilt) / Math.max(0.008, safeDt), -4, 4);
    const hairFloatTarget = clamp(-verticalVel * 0.0024 + bio.breathTrail * 0.045 + (carrying ? dragLift * 0.14 : 0), -0.3, 0.35);
    this.hairFloatSpring.step(hairFloatTarget, safeDt, 78, 8.8);
    for (const side of SIDES) {
      const sign = side === 'left' ? -1 : 1;
      const breeze = Math.sin(time * 1.7 + (side === 'left' ? 0 : 1.1)) * 2.2 + sign * bio.breathTrail * 1.8;
      const baseForce = clamp(
        -visualVelocity * 0.085 -
          tiltVel * 11 -
          this.motion.lean * 38 -
          (carrying ? dragLift * this.state.dragSwing * 14 : 0) +
          breeze +
          sign * (Math.abs(this.motion.yaw) * 7 + this.hairFloatSpring.value * 12),
        -28,
        28,
      );
      const midVal = this.hairMidSpring[side].step(baseForce * 0.72, safeDt, 82, 8.5);
      this.hairTipSpring[side].step(midVal * 1.48 + baseForce * 0.38, safeDt, 56, 6.4);
    }

    this.mouseContact = false;

    for (const side of SIDES) {
      const hand = this.hands[side];
      const left = side === 'left';
      let key: KeyContact | undefined;
      for (const held of hand.held.values()) key = held;
      const recentPress = now - hand.tappedAt < 240;
      const click = left && mousing && !layout.privacyMode;
      const contact = key ?? (recentPress ? hand.target : null);
      const activeDevice = layout.privacyMode || carrying ? null : contact ? 'keys' : click ? 'mouse' : null;
      if (activeDevice) hand.device = activeDevice;
      hand.reach = carrying ? 0 : clamp(hand.reach + safeDt * (activeDevice ? 5.8 : -6.4), 0, 1);
      if (hand.reach === 0) {
        hand.device = null;
        hand.selected = hand.moveFrom = null;
      }
      hand.overDesk = hand.overDesk ? hand.reach > 0.24 : hand.reach > 0.34;
      const rest = relaxedArm(side);
      const previous = { joint: hand.arm.joint, seconds: safeDt };
      let goal = rest;
      let keyAim: Point | null = null;
      let mouseAim: Point | null = null;
      if (hand.device === 'mouse') {
        const target = this.unproject(
          { x: layout.mouseBtnX + (layout.keyPoint ? 0 : 3), y: layout.mouseBtnY + (layout.keyPoint ? 0 : 1) },
          layout,
        );
        const aim = point(target.x, target.y);
        goal = reachOverDeck(
          side,
          alignHand(side, mouseArm(aim, layout.mouseLeft || layout.mouseRight), aim, previous),
          hand.reach,
        );
        if (click && hand.reach > 0.86) mouseAim = aim;
      } else if (hand.device === 'keys' && hand.target) {
        const next = contact ?? hand.target;
        if (!hand.selected || (next.id !== hand.selected.id && now - hand.selectedAt >= 108)) {
          hand.moveFrom = hand.selected?.point ?? null;
          hand.selected = next;
          hand.selectedAt = now;
          hand.pressure = 0;
        }
        const active = hand.selected;
        const move = clamp((now - hand.selectedAt) / 98, 0, 1);
        const eased = move * move * (3 - 2 * move);
        const from = hand.moveFrom ?? active.point;
        const lift = hand.moveFrom ? Math.sin(eased * Math.PI) * 9 : 0;
        const projected = layout.keyPoint?.(active.id) ?? active.point;
        const travel = layout.keyPoint ? 0 : layout.keyTravel?.(active.id) ?? 0;
        const offset = layout.keyPoint ? 0 : layout.keyboardOffsetY ?? 0;
        const target = this.unproject(
          {
            x: mix(from.x, projected.x, eased) - Math.sin(layout.kbTiltRad) * travel,
            y: mix(from.y, projected.y, eased) + 5 + offset + Math.cos(layout.kbTiltRad) * travel - lift,
          },
          layout,
        );
        const center = this.unproject({ x: layout.kbCenterX, y: layout.kbCenterY + offset }, layout);
        const touch = move > 0.92 && (key?.id === active.id || (recentPress && next.id === active.id));
        const aim = point(target.x, target.y);
        const contactPose = keyboardArm(side, aim, touch, center.y);
        goal = reachOverDeck(side, alignHand(side, contactPose, aim, previous), hand.reach);
        if (touch && hand.reach > 0.86) keyAim = aim;
      } else if (layout.privacyMode) {
        goal = gestureArm(side, 'cover', time);
        goal.wrist.y += Math.max(0, 1 - (now - this.privacyAt) / 170) * 2;
      } else if (carrying) {
        goal = dragMotionArm(side, this.motion.arms, dragLift * this.state.dragSwing, dragAge, landingAge);
      } else if (this.state.cross) {
        goal = gestureArm(side, 'shrug', time);
      } else if (this.state.curious && !left) {
        goal = gestureArm(side, 'think', time);
      } else if (!left && now - this.waveAt < 2000) {
        goal = gestureArm(side, 'wave', (now - this.waveAt) / 1000);
      } else if (this.bowed > 0.18) {
        goal = gestureArm(side, 'sleep', time);
      } else if (action) {
        goal = bodyMotionArm(action, side, this.motion, actionAge / 1000, actionSide);
      } else if (petting > 0.03 && (petZone === `${side}Arm` || petZone === `${side}Hand`)) {
        const palm = petZone === `${side}Hand`;
        const sway = Math.sin((now - (this.pet?.start ?? now)) / 82) * 0.14;
        const lifted = posedArm(
          side,
          point(0.41, 0.9, -0.06),
          point(-0.24 + sway, 0.48, 0.76),
          point(-0.12 + sway, 0.41, 0.83),
          palm ? 'up' : 'rest',
        );
        goal = blendPosedArm(side, lifted, petting);
      } else {
        // Living breathing micro-sway on resting arms following the 40/60 physiological breath chain
        const armBreath = left ? bio.breathShoulder : bio.breathTrail;
        const sign = left ? -1 : 1;
        goal = {
          ...rest,
          wrist: point(rest.wrist.x + sign * armBreath * 3.4, rest.wrist.y + armBreath * 3.0, rest.wrist.z),
          elbowGuide: point(rest.elbowGuide.x + sign * armBreath * 2.4, rest.elbowGuide.y + armBreath * 1.8, rest.elbowGuide.z),
        };
      }

      const shoulder = armRest[side].shoulder;
      const shoulderImage = project(shoulder);
      const offset = torsoOffset(shoulderImage.x, shoulderImage.y, this.motion);
      const orbited = orbitJoint3D(shoulder, ART_CENTER, this.motion.yaw, 0.82);
      const shoulderBreathY = -bio.breathShoulder * 3.0;
      goal = {
        ...goal,
        shoulderOffset: imagePoint(
          offset.x + (orbited.x - shoulder.x) * 0.45,
          offset.y + shoulderBreathY,
          orbited.z - shoulder.z,
        ),
      };
      if (goal.palm !== hand.intent.palm) {
        if (hand.palmBlend > 0.5) hand.previousPalm = hand.intent.palm;
        hand.palmBlend = 0;
      }
      const rate = hand.reach > 0 ? 1 - Math.exp(-safeDt * 33) : settle;
      hand.palmBlend = Math.min(1, hand.palmBlend + safeDt * (recentPress || click ? 14 : 8));
      hand.intent = blendArm(hand.intent, goal, rate);
      if (hand.device) {
        hand.arm = solveArm(side, hand.intent, previous);
      } else {
        hand.arm = followPose(side, hand.arm, goal, settle);
        hand.intent.wrist = hand.arm.end;
        hand.intent.elbowGuide = hand.arm.joint;
        hand.intent.fingertipDirection = hand.arm.fingers;
      }
      if (mouseAim) this.mouseContact = distance(fingerLanding(hand.arm), mouseAim) < 10;
      hand.pressure = 0;
      if (keyAim) {
        const finger = fingerLanding(hand.arm);
        const error = distance(finger, keyAim);
        hand.pressure = clamp((15 - error) / 8, 0, 1);
      }
      const viewDirection = project(hand.arm.fingers);
      if (Math.hypot(viewDirection.x, viewDirection.y) > 0.18) {
        const heading = Math.atan2(viewDirection.y, viewDirection.x);
        const turn = Math.atan2(Math.sin(heading - hand.heading), Math.cos(heading - hand.heading));
        hand.heading = hand.device ? heading : hand.heading + clamp(turn, -12 * safeDt, 12 * safeDt);
      }
    }

    const keyGlow = Math.exp(-Math.max(0, now - this.inputAt) / 260) * 0.34;
    const mouseGlow =
      (layout.mouseLeft || layout.mouseRight ? 0.26 : 0) +
      Math.exp(-Math.max(0, now - this.mouseAt) / 300) * 0.2;
    const pressGlow =
      Math.max(leftHand.pressure, rightHand.pressure) * 0.22 + (heldKey ? 0.1 : 0);
    const deskBounceTarget =
      carrying || layout.privacyMode ? 0 : clamp(0.08 + keyGlow * 1.35 + mouseGlow + pressGlow * 1.25, 0, 0.72);
    this.deskBounce = mix(this.deskBounce, deskBounceTarget, 1 - Math.exp(-safeDt * 14));
  }

  private smoothMotion(start: BodyMotion, end: BodyMotion, rate: number): BodyMotion {
    const blendFoot = (side: Side) =>
      point(
        mix(start[side].x, end[side].x, rate),
        mix(start[side].y, end[side].y, rate),
        mix(start[side].z, end[side].z, rate),
      );
    return {
      x: mix(start.x, end.x, rate),
      down: mix(start.down, end.down, rate),
      yaw: mix(start.yaw, end.yaw, rate),
      lean: mix(start.lean, end.lean, rate),
      left: blendFoot('left'),
      right: blendFoot('right'),
      phase: end.phase,
      arms: mix(start.arms, end.arms, rate),
      fingers: mix(start.fingers, end.fingers, rate),
    };
  }

  private ensureAtlas(): boolean {
    if (!this.atlas) {
      this.atlas = new Image();
      this.atlas.decoding = 'async';
      this.atlas.src = atlasUrl;
    }
    if (!this.hair) {
      const load = (side: Side) => {
        const image = new Image();
        image.decoding = 'async';
        image.src = HAIR[side].url;
        return image;
      };
      this.hair = { left: load('left'), right: load('right') };
    }
    return this.atlas.complete && this.atlas.naturalWidth > 0;
  }

  private part(ctx: Paint, name: Part, dx = 0, dy = 0): void {
    if (!this.atlas) return;
    const [sx, sy, sw, sh, x, y] = rosewatchParts[name];
    ctx.drawImage(this.atlas, sx, sy, sw, sh, x + dx, y + dy, sw / 2, sh / 2);
  }

  private at(ctx: Paint, pivot: Point, rotation: number, draw: () => void): void {
    ctx.save();
    ctx.translate(pivot.x, pivot.y);
    ctx.rotate(rotation);
    ctx.translate(-pivot.x, -pivot.y);
    draw();
    ctx.restore();
  }

  private scene(ctx: Paint, layout: DaFeiYuLayout): void {
    ctx.translate(layout.logicalW / 2, ART_TOP);
    ctx.scale(ART_SCALE, ART_SCALE);
    ctx.translate(-ART_CENTER + this.bodyShift.x + this.motion.x, this.bodyShift.y);
  }

  private legPose(side: Side, now: number) {
    const left = side === 'left';
    const tapPhase = clamp((((now + (left ? 0 : 3800)) % 8300) - 7470) / 830, 0, 1);
    const tickle =
      this.pet?.zone === `${side}Foot`
        ? this.petAmount * (0.4 + 0.6 * Math.sin(now / 68) ** 2) * 1.75
        : 0;
    const toeTap = Math.max(
      tickle,
      Math.sin(tapPhase * Math.PI) * (1 - Math.max(this.working, this.bowed, this.startled)),
    );
    const foot = project(this.motion[side]);
    const ankle = imagePoint(
      foot.x - this.bodyShift.x - this.motion.x,
      foot.y - this.bodyShift.y - this.jump - toeTap * 8,
      this.motion[side].z + toeTap * 19,
    );
    const leg = solveLegWithYaw(side, ankle, this.motion.yaw);
    return { chain: leg, ankle: project(leg.end), knee: project(leg.joint), toeTap };
  }

  private leg(ctx: Paint, side: Side, now: number): void {
    const left = side === 'left';
    const rest = legRest[side];
    const { ankle, knee, toeTap } = this.legPose(side, now);
    this.segment(ctx, left ? 'legLeft' : 'legRight', project(rest.knee), project(rest.ankle), knee, ankle);
    ctx.save();
    ctx.translate(ankle.x, ankle.y);
    const air = clamp(this.motion[side].z / 24, 0, 1);
    ctx.rotate(Math.atan2(knee.x - ankle.x, Math.max(38, ankle.y - knee.y)) * air * 0.45);
    ctx.scale(1 + toeTap * 0.03, 1 - toeTap * 0.08);
    ctx.translate(-rest.ankle.x, -rest.ankle.y);
    this.part(ctx, left ? 'shoeLeft' : 'shoeRight');
    ctx.restore();
  }

  private faceParallax(): { x: number; y: number; yawRatio: number } {
    const liveYaw = clamp(this.motion.yaw + this.gaze.x * 0.032 + this.bioOut.driftYaw, -0.42, 0.42);
    const yawRatio = clamp(this.gaze.x * 0.11 + liveYaw * 0.62, -0.36, 0.36);
    return {
      x: this.gaze.x * 0.92 + liveYaw * 8.5,
      y: this.gaze.y * 0.56,
      yawRatio,
    };
  }

  private eye(ctx: Paint, left: boolean, now: number): void {
    const parallax = this.faceParallax();
    const x = (left ? 258.7 : 300.7) + parallax.x;
    const y = (left ? 118.4 : 118.9) + parallax.y;
    const perspX = 1 + (left ? parallax.yawRatio : -parallax.yawRatio) * 0.14;
    const width = 10.7 * perspX;
    const opening = clamp(1 - (left ? this.eyeClosureL : this.eyeClosureR), 0.025, 1);
    const lidDrop = clamp(this.bioOut.upperLidOffset, -0.22, 0.55);
    const baseH = 7.6 + this.surprisedFace * 0.95 + this.cheering * 0.28;
    const lowerH = baseH * opening;
    const upperH = baseH * clamp(opening - lidDrop * 0.65, Math.min(0.08, opening), 1.15);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(left ? -0.08 : 0.08);
    ctx.beginPath();
    ctx.moveTo(-width, 1.0);
    ctx.bezierCurveTo(-7.7 * perspX, -upperH * 1.5, 5.2 * perspX, -upperH * 1.5, width, 1.4);
    ctx.bezierCurveTo(5.1 * perspX, lowerH * 0.96, -5.5 * perspX, lowerH * 0.92, -width, 1.0);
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

      const irisX = left ? 260.2 : 297.7;
      const irisY = left ? 118.7 : 118.9;
      const ix = this.gaze.x * 0.92 + (left ? 0.7 : -0.7);
      const iy = this.gaze.y * 0.76 + lidDrop * 0.85;
      const irisPulse = (1 + this.cheering * 0.045 - this.surprisedFace * 0.05) * mix(1, this.bioOut.pupilScale, 0.25);
      ctx.save();
      ctx.translate(ix, iy);
      ctx.scale(irisPulse, irisPulse);
      this.part(ctx, left ? 'irisLeft' : 'irisRight', -irisX, -irisY);

      // Live2D-style shimmering dual catchlights with spring micro-jiggle
      const shimmer = 0.72 + 0.28 * Math.sin(now * 0.0052 + (left ? 0 : 1.1));
      const spX = this.sparkleLagX.value;
      const spY = this.sparkleLagY.value;
      ctx.fillStyle = `rgba(255, 250, 240, ${(0.52 + this.cheering * 0.34) * shimmer})`;
      ctx.beginPath();
      ctx.ellipse(-2.6 + spX, -2.5 + spY, 1.85, 1.45, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = `rgba(255, 236, 200, ${(0.34 + this.cheering * 0.32) * shimmer})`;
      ctx.beginPath();
      ctx.arc(2.5 + spX * 0.7, 2.7 + spY * 0.7, 0.95 + this.cheering * 0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.restore();
    }
    ctx.strokeStyle = opening < 0.18 ? '#916552' : '#523126';
    ctx.lineWidth = opening < 0.18 ? 1.24 : 1.44;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-width - 0.3, 1.0);
    if (opening < 0.18) {
      ctx.quadraticCurveTo(0, this.cheering > 0.42 ? -3.4 : 5.0, width + 0.3, 1.1);
    } else {
      ctx.bezierCurveTo(-7.7 * perspX, -upperH * 1.48, 5.2 * perspX, -upperH * 1.48, width + 0.3, 1.4);
    }
    ctx.stroke();
    ctx.restore();
  }

  private eyebrows(ctx: Paint): void {
    const parallax = this.faceParallax();
    const lift =
      this.surprisedFace * 2.8 -
      this.bowed * 0.85 +
      this.cheering * 0.75 +
      this.hoverWarmth * 0.55;
    for (const side of SIDES) {
      const left = side === 'left';
      const x = left ? 259 : 299;
      ctx.save();
      ctx.translate(
        parallax.x * 1.05,
        parallax.y * 0.8 - lift - (left ? 0.25 : 1.35) * this.puzzled + this.huff * 1.6,
      );
      this.at(
        ctx,
        { x, y: 101 },
        (left ? 1 : -1) * (this.puzzled * 0.045 - this.surprisedFace * 0.055 + this.huff * 0.26),
        () => this.part(ctx, left ? 'browLeft' : 'browRight'),
      );
      ctx.restore();
    }
  }

  private mouth(ctx: Paint): void {
    const parallax = this.faceParallax();
    if (this.huff > 0.13) {
      ctx.save();
      ctx.translate(278.5 + parallax.x * 0.9, 144 + parallax.y * 0.8);
      ctx.globalAlpha *= this.huff;
      ctx.fillStyle = '#a45553';
      ctx.beginPath();
      ctx.ellipse(1.6, 1.0, 6.4, 2.4 + this.huff * 1.15, -0.14, 0, 2 * Math.PI);
      ctx.fill();
      ctx.restore();
      return;
    }
    const smile = this.cheering * (1 - this.surprisedFace);
    const open = Math.max(this.surprisedFace * 0.53, this.state.yawn * 0.82);
    const expression = Math.max(smile * 0.9, open);
    if (expression < 0.08) return;
    const width = 5 + 5.6 * smile;
    const height = 1 + 4.9 * open + 1.3 * smile;
    ctx.save();
    ctx.translate(278.5 + parallax.x * 0.9, 144 + parallax.y * 0.8);
    ctx.globalAlpha *= expression;
    ctx.fillStyle = '#92524e';
    ctx.beginPath();
    ctx.moveTo(-width, -smile * 1.8);
    ctx.bezierCurveTo(-width * 0.57, -height * 0.5, width * 0.56, -height * 0.5, width, -smile * 1.8);
    ctx.bezierCurveTo(width * 0.63, height, -width * 0.55, height, -width, -smile * 1.8);
    ctx.fill();
    ctx.clip();
    ctx.fillStyle = '#c97871';
    ctx.beginPath();
    ctx.ellipse(0.5, height * 0.65, width * 0.66, height * 0.39, 0, 0, Math.PI * 2);
    ctx.fill();
    if (smile > 0.28) {
      ctx.fillStyle = 'rgba(255, 222, 207, 0.72)';
      ctx.fillRect(-width * 0.56, -1.3, width * 1.12, 1.2);
    }
    ctx.restore();
  }

  private blush(ctx: Paint): void {
    const blushStrength = Math.max(this.shy, this.cheering * 0.38, this.petAmount * 0.55);
    if (blushStrength < 0.04) return;
    const parallax = this.faceParallax();
    for (const x of [250, 306]) {
      ctx.save();
      ctx.translate(x + parallax.x * 0.88, 133 + parallax.y * 0.75);
      ctx.scale(1, 0.62);
      ctx.globalAlpha *= blushStrength;
      const cheek = ctx.createRadialGradient(0, 0, 2, 0, 0, 14);
      cheek.addColorStop(0, 'rgba(222, 94, 111, 0.52)');
      cheek.addColorStop(1, 'rgba(222, 94, 111, 0)');
      ctx.fillStyle = cheek;
      ctx.fillRect(-14, -14, 28, 28);
      ctx.restore();
    }
  }

  private drawFlowingHair(ctx: Paint, now: number): void {
    const time = now / 1000;
    const backParallaxX = -this.gaze.x * 0.85 - this.motion.yaw * 7.5;
    const floatScale = clamp(1 - this.hairFloatSpring.value * 0.14, 0.88, 1.12);
    const wavePhase = time * 3.1;

    for (const side of SIDES) {
      const { x, y, width, height, fallback } = HAIR[side];
      const strand = this.hair?.[side];
      const midShift = this.hairMidSpring[side].value;
      const tipShift = this.hairTipSpring[side].value;
      const waveAmp = 2.6 + Math.abs(tipShift) * 0.14;
      const flare = clamp(Math.abs(tipShift) * 0.004 + this.hairFloatSpring.value * 0.08, 0, 0.14);

      if (strand?.complete && strand.naturalWidth > 0) {
        drawFlexVerticalSprite(
          ctx,
          strand,
          0,
          0,
          strand.naturalWidth,
          strand.naturalHeight,
          x + backParallaxX,
          y,
          width,
          height,
          {
            strips: 14,
            midShift,
            tipShift,
            waveAmp,
            wavePhase: wavePhase + (side === 'left' ? 0 : 1.3),
            lengthScale: floatScale,
            flare,
          },
        );
      } else if (this.atlas) {
        const [sx, sy, sw, sh, px, py] = rosewatchParts[fallback];
        drawFlexVerticalSprite(
          ctx,
          this.atlas,
          sx,
          sy,
          sw,
          sh,
          px + backParallaxX,
          py,
          sw / 2,
          sh / 2,
          {
            strips: 12,
            midShift,
            tipShift,
            waveAmp,
            wavePhase: wavePhase + (side === 'left' ? 0 : 1.3),
            lengthScale: floatScale,
            flare,
          },
        );
      }
    }
  }

  private buildPoseSnapshot(now: number): RosewatchPoseSnapshot {
    const head = this.headTransform(now);
    const bio = this.bioOut;
    const rawBodyYaw = this.motion.yaw + this.gaze.x * 0.035 + this.idleSway * 0.04 + bio.driftYaw * 0.65;
    const bodyYaw = Math.tanh(rawBodyYaw / 0.42) * 0.42;
    const rawHeadYaw = bodyYaw * 1.12 + this.gaze.x * 0.045 - this.shy * 0.14 + this.huff * 0.1 + bio.driftYaw;
    const headYaw = Math.tanh(rawHeadYaw / 0.46) * 0.46;
    const rawHeadPitch =
      this.gaze.y * 0.045 +
      this.bowed * 0.22 +
      this.privacyBow * 0.18 +
      this.working * 0.11 +
      this.headNodSpring.value * 0.008 +
      bio.driftPitch -
      bio.breathHead * 0.016 +
      bio.blinkNod * 0.022;
    const headPitch = clamp(rawHeadPitch, -0.22, 0.34);
    const torsoLean = this.motion.lean + this.idleSway * 0.018 + this.gaze.x * 0.003;
    const breathScaleX = 1 + this.breathValue * 0.032 + clamp(this.bodySquashSpring.value * 0.035, -0.04, 0.05);
    const breathScaleY = 1 - this.breathValue * 0.022 - clamp(this.bodySquashSpring.value * 0.045, -0.05, 0.06);
    const leftLeg = this.legPose('left', now);
    const rightLeg = this.legPose('right', now);
    const packHand = (side: Side) => {
      const h = this.hands[side];
      return {
        arm: h.arm,
        palm: h.intent.palm,
        previousPalm: h.previousPalm,
        palmBlend: h.palmBlend,
        palmRoll: h.intent.palmRoll ?? 0,
        heading: h.heading,
        reach: h.reach,
        overDesk: h.overDesk,
        fold: elbowFold(h.arm),
      };
    };
    return {
      now,
      bodyShiftX: this.bodyShift.x + this.motion.x,
      bodyShiftY: this.bodyShift.y,
      bodyYaw,
      torsoLean,
      motionDown: this.motion.down,
      motionPhase: this.motion.phase,
      motionFingers: this.motion.fingers,
      breathScaleX,
      breathScaleY,
      skirtDrift: this.skirtDrift,
      skirtBounce: this.skirtBounceSpring.value,
      watchSwing: this.watchSpring.value,
      headYaw,
      headPitch,
      headRoll: head.rotation,
      headOffsetX: head.x,
      headOffsetY: head.y,
      headScaleX: head.scaleX,
      headScaleY: head.scaleY,
      hairMid: { left: this.hairMidSpring.left.value, right: this.hairMidSpring.right.value },
      hairTip: { left: this.hairTipSpring.left.value, right: this.hairTipSpring.right.value },
      hairFloat: this.hairFloatSpring.value,
      breathInflate: bio.breathInflate,
      lightShiftX: bio.lightShiftX,
      lightShiftY: bio.lightShiftY,
      deskBounce: this.deskBounce,
      rawBodyYaw,
      rawHeadYaw,
      rawHeadPitch,
      face: {
        gazeX: clamp(bio.saccadeX, -5.2, 5.2),
        gazeY: clamp(bio.saccadeY, -3.4, 4.6),
        liveYaw: clamp(this.motion.yaw + this.gaze.x * 0.032 + bio.driftYaw, -0.42, 0.42),
        eyeClosure: this.eyeClosure,
        eyeClosureL: this.eyeClosureL,
        eyeClosureR: this.eyeClosureR,
        virtualYaw: virtualAxis(rawHeadYaw, VIRTUAL_PERSP.headYaw),
        virtualPitch: virtualAxis(rawHeadPitch, VIRTUAL_PERSP.headPitch),
        upperLidOffset: bio.upperLidOffset,
        pupilScale: bio.pupilScale,
        hairFloat: this.hairFloatSpring.value,
        lightShiftX: bio.lightShiftX,
        surprisedFace: this.surprisedFace,
        cheering: this.cheering,
        bowed: this.bowed,
        puzzled: this.puzzled,
        huff: this.huff,
        shy: this.shy,
        petAmount: this.petAmount,
        hoverWarmth: this.hoverWarmth,
        yawn: this.state.yawn,
        sparkleX: this.sparkleLagX.value,
        sparkleY: this.sparkleLagY.value,
      },
      legs: {
        left: { chain: leftLeg.chain, toeTap: leftLeg.toeTap, footZ: this.motion.left.z },
        right: { chain: rightLeg.chain, toeTap: rightLeg.toeTap, footZ: this.motion.right.z },
      },
      hands: { left: packHand('left'), right: packHand('right') },
    };
  }

  private drawCylindricalPart2D(ctx: Paint, name: Part, yaw: number, depth: number): void {
    if (!this.atlas) return;
    const [sx, sy, sw, sh, ax, ay] = rosewatchParts[name];
    const dw = sw / 2;
    const dh = sh / 2;
    const cx = ax + dw * 0.5;
    const strips = 12;
    const cy = Math.cos(yaw);
    const syaw = Math.sin(yaw);
    const projX = (u: number) => {
      const lx = u * dw * 0.5;
      const lz = depth * Math.sqrt(Math.max(0, 1 - 0.84 * u * u));
      return cx + lx * cy + lz * syaw;
    };
    for (let i = 0; i < strips; i++) {
      const t0 = i / strips;
      const t1 = (i + 1) / strips;
      const x0 = projX(t0 * 2 - 1);
      const x1 = projX(t1 * 2 - 1);
      const outW = x1 - x0;
      if (outW <= 0.25) continue;
      const srcX = Math.round(sw * t0);
      const srcW = Math.max(1, Math.round(sw * t1) - srcX);
      ctx.drawImage(this.atlas, sx + srcX, sy, srcW, sh, x0, ay, outW + 0.5, dh);
    }
  }

  private drawGroundShadow(ctx: Paint, now: number, layout: DaFeiYuLayout, peek = 0): void {
    const shadowAlpha = clamp(1 - peek * 1.6, 0, 1);
    if (shadowAlpha <= 0.01) return;
    const airFactor = clamp((this.jump + this.state.dragLift * 55) / 70, 0, 1);
    const leftLeg = this.legPose('left', now);
    const rightLeg = this.legPose('right', now);
    const leftFoot = this.toCanvas({ x: leftLeg.ankle.x, y: leftLeg.ankle.y + 38 }, layout);
    const rightFoot = this.toCanvas({ x: rightLeg.ankle.x, y: rightLeg.ankle.y + 38 }, layout);
    const leftLift = clamp((680 - (leftLeg.ankle.y + this.bodyShift.y + this.jump)) / 42, 0, 1);
    const rightLift = clamp((680 - (rightLeg.ankle.y + this.bodyShift.y + this.jump)) / 42, 0, 1);
    drawStandingGroundShadow(ctx, {
      centerX: layout.logicalW / 2,
      groundY: ART_TOP + 722 * ART_SCALE,
      baseRx: 94 * ART_SCALE,
      baseRy: 18 * ART_SCALE,
      airFactor,
      yaw: clamp(this.motion.yaw + this.bioOut.driftYaw * 0.65, -0.45, 0.45),
      shiftX: (this.bodyShift.x + this.motion.x) * ART_SCALE,
      leftFoot,
      rightFoot,
      leftLift,
      rightLift,
      footRx: 30 * ART_SCALE,
      footRy: 10.5 * ART_SCALE,
      tintRgb: [3, 5, 11],
      opacity: shadowAlpha,
    });
  }

  public renderBody(ctx: Paint, now: number, layout: DaFeiYuLayout, peek = 0): void {
    if (!this.ensureAtlas()) return;

    // 0) Grounded dual-foot contact shadow + CoM ambient cast shadow in screen space
    this.drawGroundShadow(ctx, now, layout, peek);

    // 1) Primary Three.js WebGL 3D Curved ArtMesh pass on unscaled logical ctx
    let rendered3d = false;
    if (this.sharedRenderer && this.stage3d && this.atlas) {
      try {
        rendered3d = this.stage3d.renderBody(
          this.sharedRenderer,
          ctx,
          layout,
          this.atlas,
          this.hair,
          this.buildPoseSnapshot(now),
        );
      } catch {
        rendered3d = false;
      }
    }

    // 2) Upgraded 2.5D Canvas fallback (cylindrical bodice warp, innerHair, dynamic arm Z-order, fixed watch)
    if (!rendered3d) {
      ctx.save();
      this.scene(ctx, layout);
      const legOrder: readonly Side[] = this.motion.left.z < this.motion.right.z ? ['left', 'right'] : ['right', 'left'];
      for (const side of legOrder) this.leg(ctx, side, now);
      this.drawSkirt(ctx, now);

      const liveYaw = clamp(this.motion.yaw + this.gaze.x * 0.025 + this.bioOut.driftYaw * 0.65, -0.4, 0.4);
      const farSide: Side | null = Math.abs(liveYaw) > 0.08 ? (liveYaw > 0 ? 'right' : 'left') : null;
      const drawUpper = (side: Side) => {
        const rest = armRest[side];
        const { arm } = this.hands[side];
        this.segment(
          ctx,
          rest.upper,
          project(rest.shoulder),
          project(rest.elbow),
          project(arm.root),
          project(arm.joint),
          { at: 'end', fold: elbowFold(arm) },
        );
      };

      this.atHead(ctx, now, () => {
        this.drawFlowingHair(ctx, now);
        this.part(ctx, 'innerHairLeft');
        this.part(ctx, 'innerHairRight');
      });

      if (farSide) drawUpper(farSide);

      const breathScaleX = 1 + this.breathValue * 0.011 + clamp(this.bodySquashSpring.value * 0.035, -0.04, 0.05);
      const breathScaleY = 1 - this.breathValue * 0.008 - clamp(this.bodySquashSpring.value * 0.045, -0.05, 0.06);
      this.at(ctx, { x: 278, y: 307 }, this.motion.lean + this.idleSway * 0.018 + this.gaze.x * 0.003, () => {
        ctx.save();
        ctx.translate(278, 307);
        ctx.scale(breathScaleX, breathScaleY);
        ctx.translate(-278, -307);
        this.drawCylindricalPart2D(ctx, 'bodice', liveYaw, 26);
        ctx.restore();
      });

      // Waist pocket watch in foreground with single yaw wrap offset (fixes legacy behind-bodice & double offset)
      const watchX = 309 + Math.sin(liveYaw) * 20;
      this.at(ctx, { x: watchX, y: 328 }, this.watchSpring.value, () =>
        this.part(ctx, 'watch', Math.sin(liveYaw) * 20, 0),
      );

      for (const side of SIDES) {
        if (side !== farSide) drawUpper(side);
      }

      this.atHead(ctx, now, () => {
        this.part(ctx, 'head');
        this.blush(ctx);
        this.eyebrows(ctx);
        this.eye(ctx, true, now);
        this.eye(ctx, false, now);
        this.mouth(ctx);
      });

      for (const side of SIDES) {
        if (!this.hands[side].overDesk) this.forearm(ctx, side);
      }
      ctx.restore();
    }

    if (peek < 0.3) {
      ctx.save();
      this.scene(ctx, layout);
      this.effects(ctx, now);
      ctx.restore();
    }
  }

  private skirtOffset(height: number): number {
    return this.skirtDrift * (0.35 * height * height + 0.65 * height * height * height);
  }

  private drawSkirt(ctx: Paint, now: number): void {
    if (!this.atlas) return;
    const [sx, sy, sw, sh, x, y] = rosewatchParts.skirt;
    const width = sw / 2;
    const height = sh / 2;
    const bounce = clamp(this.skirtBounceSpring.value, -0.45, 0.7);
    const compression = clamp(1 - Math.max(0, this.motion.down) * 0.00218 - bounce * 0.045, 0.84, 1.08);
    const turn = 1 - Math.abs(this.motion.yaw) * 0.07;
    const top = 307 + (y - 307) * compression;
    const segments = 16;
    const wavePhase = now * 0.0038;

    for (let segment = 0; segment < segments; segment++) {
      const t0 = segment / segments;
      const t1 = (segment + 1) / segments;
      const first = Math.round(sh * t0);
      const last = Math.round(sh * t1);
      const wave0 = Math.sin(wavePhase - t0 * 3.4) * (1.5 + Math.abs(this.skirtDrift) * 0.06) * t0 * t0;
      const wave1 = Math.sin(wavePhase - t1 * 3.4) * (1.5 + Math.abs(this.skirtDrift) * 0.06) * t1 * t1;
      const start = this.skirtOffset(t0) + wave0;
      const end = this.skirtOffset(t1) + wave1;
      const step = (last - first) / 2;
      // Progressive hem flare when jumping, dancing, or dragged
      const flare = 1 + Math.max(-0.04, bounce * 0.13 + Math.abs(this.skirtDrift) * 0.0012) * t0 * t0;
      const stripTurn = turn * flare;
      const before = Math.min(first, 3);
      const after = Math.min(sh - last, 3);
      ctx.save();
      ctx.translate(
        ART_CENTER + (x - ART_CENTER) * stripTurn + start,
        top + height * t0 * compression,
      );
      ctx.transform(stripTurn, 0, (end - start) / Math.max(0.5, step), compression, 0, 0);
      ctx.drawImage(
        this.atlas,
        sx,
        sy + first - before,
        sw,
        last - first + before + after,
        0,
        -before / 2,
        width,
        step + (before + after) / 2,
      );
      ctx.restore();
    }
  }

  private atHead(ctx: Paint, now: number, draw: () => void): void {
    const head = this.headTransform(now);
    this.at(ctx, NECK, head.rotation, () => {
      ctx.translate(head.x, head.y + 151);
      ctx.scale(head.scaleX, head.scaleY);
      ctx.translate(0, -151);
      draw();
    });
  }

  private segment(
    ctx: Paint,
    name: Part,
    source: Point,
    end: Point,
    start: Point,
    finish: Point,
    elbow?: { at: 'start' | 'end'; fold: number },
  ): void {
    const length = distance(start, finish);
    const stretch = length / Math.max(1, distance(source, end));
    // Preserve 3D volume/fullness when sleeves foreshorten toward the viewer
    const crossScale = clamp(1 / Math.sqrt(Math.max(0.62, stretch)), 0.94, 1.15);
    ctx.save();
    ctx.translate(start.x, start.y);
    ctx.rotate(angle(start, finish));
    if (elbow && elbow.fold > 0.3) {
      const bend = clamp((elbow.fold - 0.3) / 0.5, 0, 1);
      const radius = mix(46, 20, bend);
      const cap = mix(30, 11, bend);
      const along = elbow.at === 'start' ? (x: number) => x : (x: number) => length - x;
      ctx.beginPath();
      ctx.moveTo(along(180), -80);
      ctx.lineTo(along(36), -80);
      ctx.quadraticCurveTo(along(28), -radius - 4, along(5), -radius);
      ctx.bezierCurveTo(along(-cap), -radius, along(-cap), radius, along(5), radius);
      ctx.quadraticCurveTo(along(28), radius + 4, along(36), 80);
      ctx.lineTo(along(180), 80);
      ctx.closePath();
      ctx.clip();
    }
    ctx.scale(stretch, crossScale);
    ctx.rotate(-angle(source, end));
    ctx.translate(-source.x, -source.y);
    this.part(ctx, name);
    ctx.restore();
  }

  private palm(ctx: Paint, side: Side, hand: Hand, kind: Palm, alpha: number): void {
    const rest = armRest[side];
    const { end, fingers } = hand.arm;
    ctx.save();
    ctx.globalAlpha *= alpha;
    const wrist = project(end);
    const projectedFingers = project(fingers);
    ctx.translate(wrist.x, wrist.y);

    // Subtle perspective fullness when the hand is lifted forward toward the viewer
    const depthBoost = 1 + clamp((end.z - 12) * 0.0012, -0.04, 0.12);
    const baseScale = PALM_SCALE[kind] * depthBoost;

    const heading = hand.heading;
    if (kind === 'rest') {
      const anchor = project(rest.wrist);
      ctx.rotate(heading - angle(anchor, project(rest.fingertip)));
      ctx.scale(baseScale, baseScale);
      ctx.translate(-anchor.x, -anchor.y);
      this.part(ctx, rest.hand);
    } else {
      ctx.rotate(heading + Math.PI / 2);
      const foreshortening =
        kind === 'keys'
          ? clamp(Math.hypot(projectedFingers.x, projectedFingers.y), 0.52, 1.15)
          : kind === 'cover'
            ? 1.12
            : 1.04;
      const useReferenceSide = kind === 'wave' ? side === 'right' : side === 'left';
      const roll = kind === 'wave' ? hand.intent.palmRoll ?? 0 : 0;
      // Keep raised palms gracefully proportioned instead of collapsing too thin during wave roll
      const rollWidth = kind === 'wave' ? Math.max(0.76, Math.cos(roll * 0.72)) : 1;
      const width = (useReferenceSide ? 1 : -1) * baseScale * (kind === 'cover' ? 1.1 : rollWidth);
      ctx.transform(
        width,
        Math.sin(roll) * (side === 'left' ? -0.14 : 0.14) * baseScale,
        0,
        foreshortening * baseScale,
        0,
        0,
      );
      if (kind === 'wave' && this.motion.fingers > 0.01 && this.atlas) {
        const [sx, sy, sw, sh, x, y] = rosewatchParts.palmForward;
        const knuckles = Math.floor(sh * 0.43);
        ctx.drawImage(
          this.atlas,
          sx,
          sy + knuckles,
          sw,
          sh - knuckles,
          x,
          y + knuckles / 2,
          sw / 2,
          (sh - knuckles) / 2,
        );
        const bands = [0, 0.285, 0.44, 0.61, 0.78, 1];
        for (let digit = 0; digit < bands.length - 1; digit++) {
          const start = Math.round(sw * bands[digit]);
          const bandWidth = Math.round(sw * bands[digit + 1]) - start;
          const ripple =
            (1 + Math.sin(this.motion.phase * 1.64 - digit * 0.93 + (side === 'left' ? 1.2 : 0))) / 2;
          const curl = this.motion.fingers * ripple * (digit === 0 ? 0.14 : 0.38);
          const shortened = knuckles * (1 - curl);
          ctx.drawImage(
            this.atlas,
            sx + start,
            sy,
            bandWidth,
            knuckles,
            x + start / 2,
            y + (knuckles - shortened) / 2,
            bandWidth / 2,
            shortened / 2,
          );
        }
      } else {
        this.part(ctx, PALM_PARTS[kind]);
      }
    }
    ctx.restore();
  }

  private forearm(ctx: Paint, side: Side): void {
    const hand = this.hands[side];
    const rest = armRest[side];
    const artworkElbow = project(rest.elbow);
    const upper = project(hand.arm.root);
    const elbow = project(hand.arm.joint);
    const wrist = project(hand.arm.end);
    const fold = elbowFold(hand.arm);

    // Soft ambient-occlusion shadow at the elbow joint to soften the 2D sleeve transition
    if (fold > 0.16) {
      ctx.save();
      const ao = ctx.createRadialGradient(elbow.x, elbow.y, 2, elbow.x, elbow.y, 24);
      ao.addColorStop(0, `rgba(26, 38, 66, ${clamp((fold - 0.16) * 0.28, 0, 0.22)})`);
      ao.addColorStop(1, 'rgba(26, 38, 66, 0)');
      ctx.fillStyle = ao;
      ctx.beginPath();
      ctx.arc(elbow.x, elbow.y, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (fold > 0.2) {
      ctx.save();
      ctx.globalAlpha *= clamp((fold - 0.2) * 1.15, 0, 0.68);
      ctx.translate(elbow.x, elbow.y);
      ctx.rotate(angle(upper, elbow) - angle(project(rest.shoulder), artworkElbow));
      ctx.scale(0.82, 0.86);
      this.part(ctx, side === 'left' ? 'elbowLeft' : 'elbowRight', -artworkElbow.x, -artworkElbow.y);
      ctx.restore();
    }
    this.segment(ctx, rest.lower, artworkElbow, project(rest.wrist), elbow, wrist, { at: 'start', fold });
    if (hand.palmBlend < 1) this.palm(ctx, side, hand, hand.previousPalm, 1 - hand.palmBlend);
    this.palm(ctx, side, hand, hand.intent.palm, hand.palmBlend);
  }

  public renderForeground(ctx: Paint, _dt: number, _now: number, layout: DaFeiYuLayout): void {
    if (!this.ensureAtlas()) return;
    for (const side of SIDES) {
      const hand = this.hands[side];
      if (!hand.overDesk || hand.reach <= 0.32) continue;
      const tip = this.toCanvas(fingerLanding(hand.arm), layout);
      const reachFactor = clamp((hand.reach - 0.32) / 0.35, 0.35, 1);
      const contactPressure =
        hand.device === 'mouse' && this.mouseContact
          ? layout.mouseLeft || layout.mouseRight
            ? 0.85
            : 0.35
          : hand.pressure;
      drawDeskHandContactShadow(
        ctx,
        tip.x,
        tip.y,
        18 * reachFactor,
        10 * reachFactor,
        contactPressure,
        hand.overDesk,
        [18, 24, 42],
      );
    }
    if (this.sharedRenderer && this.stage3d) {
      try {
        if (this.stage3d.renderForeground(this.sharedRenderer, ctx, layout)) return;
      } catch {
        // Fall back to 2D foreground pass below
      }
    }
    ctx.save();
    this.scene(ctx, layout);
    for (const side of SIDES) {
      if (this.hands[side].overDesk) this.forearm(ctx, side);
    }
    ctx.restore();
  }

  public renderEdgePeekHands(
    ctx: Paint,
    edge: number,
    mid: number,
    left: boolean,
    amount: number,
    _now?: number,
  ): void {
    if (!this.ensureAtlas()) return;
    ctx.save();
    ctx.globalAlpha *= clamp((amount - 0.22) * 2.8, 0, 1);
    const direction = left ? 1 : -1;
    ctx.translate(edge - direction * 4, mid + 29);
    ctx.rotate(direction * 1.33);
    ctx.scale(direction * 0.56, 0.56);
    this.part(ctx, 'palmCurl');
    ctx.restore();
  }

  private effects(ctx: Paint, now: number): void {
    const pet = this.pet;
    if (pet && this.petAmount > 0.04) {
      const age = now - pet.start;
      for (let i = 0; i < 2; i++) {
        const t = ((age + i * 260) % 620) / 620;
        ctx.save();
        ctx.globalAlpha *= this.petAmount * Math.sin(Math.PI * t) * 0.82;
        ctx.translate(pet.point.x + (i === 0 ? -1 : 1) * (13 + t * 14), pet.point.y - 9 - 32 * t);
        ctx.rotate((i === 0 ? -1 : 1) * 0.17);
        ctx.scale(0.72 + t * 0.23, 0.72 + t * 0.23);
        ctx.fillStyle = pet.zone === 'nose' ? '#ffdfab' : '#ffb2be';
        ctx.beginPath();
        ctx.moveTo(0, 7);
        ctx.bezierCurveTo(-17, -2, -8, -12, 0, -5);
        ctx.bezierCurveTo(8, -12, 17, -2, 0, 7);
        ctx.fill();
        ctx.restore();
      }
    }
    const mark = this.emotionMark;
    if (mark && now >= mark.at && now < mark.at + 920) {
      const age = (now - mark.at) / 920;
      const side = mark.side === 'left' ? -1 : 1;
      const pop = Math.min(1, age / 0.2);
      const scale = (0.7 + Math.sin((pop * Math.PI) / 2) * 0.46) * (1 - age * 0.14);
      ctx.save();
      ctx.globalAlpha *= pop * clamp((1 - age) / 0.31, 0, 1);
      ctx.translate(ART_CENTER + side * (101 + 22 * age) + Math.sin(Math.PI * age) * 7, 88 - 39 * age);
      ctx.rotate(side * (-0.15 + 0.31 * age));
      ctx.scale(scale, scale);
      drawCatEmotionMark(ctx, mark.kind, mark.kind === 'heart' ? 24 : 13);
      ctx.restore();
    }
    if (this.bowed > 0.62) {
      const phase = (now % 2400) / 2400;
      ctx.save();
      ctx.globalAlpha *= Math.min(1, phase / 0.13) * (1 - phase) * this.bowed;
      ctx.translate(357 + phase * 21, 104 - phase * 45);
      drawCatEmotionMark(ctx, 'z', 23);
      ctx.restore();
    }
  }
}

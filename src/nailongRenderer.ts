import type { WebGLRenderer } from 'three';
import type { DaFeiYuLayout } from './dafeiyuRenderer';
import { drawCatEmotionMark, type CatEmotionMark } from './catEmotionMarks';
import type { NailongPoseInput, NailongStage3D, NailongVariant } from './nailong3d';
import { nailongParts } from './nailongParts';
import atlasUrl from './assets/nailong/parts.webp';
import classicTorsoUrl from './assets/nailong/classic_torso.webp';
import {
  getRosewatchDragMotion,
  getRosewatchMotion,
  motionPulse,
  rosewatchActionDuration,
  rosewatchActions,
  type BodyMotion,
  type RosewatchAction,
} from './rosewatchMotion';
import { jumpMotion, point, project, type Side } from './rosewatchRig';
import type { RosewatchTouchZone } from './rosewatchRenderer';
import { drawFlexVerticalSprite, Spring1D } from './springPhysics';
import { StandingActivityScheduler } from './standingActivityScheduler';
import { StandingBioVitality, type BioVitalityOutput } from './standingBioVitality';
import { drawDeskHandContactShadow, drawStandingGroundShadow } from './standingContactShadow';

type Point = { x: number; y: number };
type Part = keyof typeof nailongParts;
type Paint = CanvasRenderingContext2D;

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

type KeyContact = { id: string; point: Point };
type TapReaction = { action: RosewatchAction; side: Side; start: number };

interface NailongArmState {
  tip: Point;
  targetTip: Point;
  held: Map<number, KeyContact>;
  target: KeyContact | null;
  selected: KeyContact | null;
  selectedAt: number;
  moveFrom: Point | null;
  tappedAt: number;
  reach: number;
  overDesk: boolean;
  device: 'keys' | 'mouse' | null;
  pressure: number;
}

const ART_CENTER = 250;
const ART_TOP = 8;
const ART_SCALE = 0.77;
const SIDES = ['left', 'right'] as const;
const NECK_PIVOT = { x: 250, y: 244 };
const TORSO_PIVOT = { x: 250, y: 344 };
const SHOULDER = {
  left: { x: 141.5, y: 288.5 },
  right: { x: 358.5, y: 288.5 },
} as const;
const REST_PAW = {
  left: { x: 118, y: 344 },
  right: { x: 382, y: 344 },
} as const;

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

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const dist = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const inOval = ({ x, y }: Point, cx: number, cy: number, rx: number, ry: number) =>
  ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1;

function newArm(side: Side): NailongArmState {
  const rest = REST_PAW[side];
  return {
    tip: { ...rest },
    targetTip: { ...rest },
    held: new Map(),
    target: null,
    selected: null,
    selectedAt: -10000,
    moveFrom: null,
    tappedAt: -10000,
    reach: 0,
    overDesk: false,
    device: null,
    pressure: 0,
  };
}

/**
 * 2D Layered Plush Renderer for Mad Hatter Nailong (奶龙·疯帽子).
 * Combines 2x studio felt/plush sprite layers with 2nd-order spring physics
 * (bouncing top hat, fluttering feather, pendulum pocket watch, wagging dino tail),
 * 3D-shaded Live2D emerald-green eyes & expressive mouth, and smooth volumetric
 * golden-to-charcoal plush arms reaching directly onto the 3D keyboard/mouse/trackpad.
 */
export class NailongRenderer {
  private atlas: HTMLImageElement | null = null;
  private arms = { left: newArm('left'), right: newArm('right') };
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
  private gaze = { x: 0, y: 0 };
  private eyeClosure = 0;
  private eyeClosureL = 0;
  private eyeClosureR = 0;
  private bio = new StandingBioVitality('nailong');
  private bioOut: BioVitalityOutput = this.idleBioOut();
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
  private motion: BodyMotion = getRosewatchMotion(null, 0);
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
  private emotionMark: { kind: CatEmotionMark; side: Side; at: number } | null = null;
  private reaction: TapReaction | null = null;
  private noseTapAt = -10000;
  private noseTapCount = 0;
  private shy = 0;
  private huff = 0;
  private openLaugh = 0;

  // 2nd-order springs for lively bouncy plush charm
  private headTiltSpring = new Spring1D(0);
  private headNodSpring = new Spring1D(0);
  private squashSpring = new Spring1D(0);
  private hatLiftSpring = new Spring1D(0);
  private hatTiltSpring = new Spring1D(-0.11);
  private featherSpring = new Spring1D(0);
  private watchSpring = new Spring1D(0);
  private bowtieSpring = new Spring1D(0);
  private tailSpring = new Spring1D(0);
  private sparkleLagX = new Spring1D(0);
  private sparkleLagY = new Spring1D(0);
  private prevBodyY = 0;
  private prevBodyX = 0;
  private breath = 0;
  private idleSway = 0;
  private lastDt = 1 / 60;
  private sharedRenderer: WebGLRenderer | null = null;
  private stage3d: NailongStage3D | null = null;
  private stage3dCtor: (new (atlas: HTMLImageElement, variant: NailongVariant, classicTorso: HTMLImageElement | null) => NailongStage3D) | null = null;
  private stage3dLoading = false;
  private stage3dFailed = false;
  private variant: NailongVariant = 'mad_hatter';
  private classicImg: HTMLImageElement | null = null;

  private idleBioOut(): BioVitalityOutput {
    return this.bio.step({
      dt: 0, now: 0, targetGazeX: 0, targetGazeY: 0,
      headYaw: 0, headPitch: 0, actionWeight: 0, working: 0, arousal: 0, sleep: 0, hovered: false,
    });
  }

  /** Switches between the Mad Hatter outfit and the clothes-free classic Nailong (rebuilds the 3D stage lazily). */
  public setVariant(variant: NailongVariant): void {
    if (variant === this.variant) return;
    this.variant = variant;
    this.action = null;
    this.reaction = null;
    this.deskClearance = 0;
    this.danceClimaxMarked = false;
    this.activityScheduler.reset();
    this.bio = new StandingBioVitality(variant === 'classic' ? 'nailong_classic' : 'nailong');
    this.bioOut = this.idleBioOut();
    this.stage3d?.dispose();
    this.stage3d = null;
  }

  private classicReady(): boolean {
    if (!this.classicImg) {
      this.classicImg = new Image();
      this.classicImg.decoding = 'async';
      this.classicImg.src = classicTorsoUrl;
    }
    return this.classicImg.complete && this.classicImg.naturalWidth > 0;
  }

  /** Connects the shared offscreen WebGLRenderer from `RosewatchDesk3D` (or `null` for 2D fallback). */
  public setSharedRenderer(renderer: WebGLRenderer | null): void {
    this.sharedRenderer = renderer;
    if (!renderer) {
      this.stage3d?.dispose();
      this.stage3d = null;
      return;
    }
    if (this.stage3d || this.stage3dCtor || this.stage3dLoading || this.stage3dFailed) return;
    this.stage3dLoading = true;
    void import('./nailong3d')
      .then(({ NailongStage3D }) => {
        this.stage3dCtor = NailongStage3D;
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
    const releaseDelay = this.arms.left.reach || this.arms.right.reach ? 360 : 0;
    if (state.touch > 0.65 && this.state.touch <= 0.65) {
      this.jumpAt = now + releaseDelay;
      this.squashSpring.impulse(2.1);
      this.hatLiftSpring.impulse(-24);
    }
    if (state.touch > 0.5 && this.state.touch <= 0.5) {
      this.waveAt = now + releaseDelay;
      this.mark(['heart', 'sparkle'], 'left', this.waveAt + 160);
    }
    if (state.cross && !this.state.cross) {
      this.jumpAt = this.waveAt = -10000;
      this.surpriseAt = now;
      this.hatLiftSpring.impulse(-38);
      this.hatTiltSpring.impulse(1.8);
      this.squashSpring.impulse(-1.8);
      this.mark(['anger'], 'right', now + 90);
    }
    if (state.dragging && !this.state.dragging) {
      this.dragReleasedAt = -10000;
      this.dragStartedAt = now;
      this.mouseAt = this.jumpAt = this.waveAt = -10000;
      this.pet = null;
      this.reaction = null;
      this.hatLiftSpring.impulse(-26);
      this.squashSpring.impulse(-2.0);
      this.mark(['bang'], 'left', now + 70);
    } else if (!state.dragging && this.state.dragging && this.state.dragLift > 0.16) {
      this.dragReleasedAt = now;
      this.activityScheduler.recordDragRelease(now);
      this.squashSpring.impulse(3.2);
      this.hatLiftSpring.impulse(18);
      this.bowtieSpring.impulse(2.5);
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
      this.squashSpring.impulse(2.4);
      this.hatLiftSpring.impulse(-26);
    } else if (action === 'twist' || action === 'finger_dance') {
      this.watchSpring.impulse((this.actionSide === 'left' ? -1 : 1) * 1.9);
      this.bowtieSpring.impulse(1.8);
      this.squashSpring.impulse(1.5);
    }
    this.danceClimaxMarked = false;
    this.mark(
      ACTION_MARKS[action],
      this.actionSide === 'left' ? 'right' : 'left',
      now + (action === 'dance' ? (this.variant === 'classic' ? 640 : 260) : 150),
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
        'twist',
        'finger_dance',
        'delight',
        'dance',
        'twist',
        'wave',
        'kick',
        'pout',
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
    this.classicImg = null;
    this.arms = { left: newArm('left'), right: newArm('right') };
    this.inputAt = this.mouseAt = this.privacyAt = -10000;
    this.waveAt = this.jumpAt = -10000;
    this.target = null;
    this.action = null;
    this.activityScheduler.reset();
    this.motion = getRosewatchMotion(null, 0);
    this.pet = null;
    this.petAmount = 0;
    this.privacyBow = 0;
    this.dragReleasedAt = this.dragStartedAt = -10000;
    this.emotionMark = null;
    this.reaction = null;
    this.shy = this.huff = this.openLaugh = 0;
    this.noseTapCount = 0;
    this.headTiltSpring.reset(0);
    this.headNodSpring.reset(0);
    this.squashSpring.reset(0);
    this.hatLiftSpring.reset(0);
    this.hatTiltSpring.reset(-0.11);
    this.featherSpring.reset(0);
    this.watchSpring.reset(0);
    this.bowtieSpring.reset(0);
    this.tailSpring.reset(0);
    this.bio.reset();
    this.bioOut = this.idleBioOut();
    this.deskBounce = 0;
    this.deskClearance = 0;
    this.danceClimaxMarked = false;
    this.eyeClosureL = this.eyeClosureR = 0;
  }

  public onPrivacyModeChanged(active: boolean): void {
    if (!active) return;
    this.pet = null;
    this.petAmount = 0;
    this.reaction = null;
    this.noseTapCount = 0;
    this.emotionMark = null;
    for (const side of SIDES) {
      const arm = this.arms[side];
      arm.held.clear();
      arm.tappedAt = -10000;
      arm.pressure = 0;
    }
  }

  public keyPressure(id: string): number {
    const matching = SIDES.find((side) => this.arms[side].selected?.id === id);
    return matching ? this.arms[matching].pressure : 0;
  }

  public contactKeys(): string[] {
    return SIDES.flatMap((side) => {
      const arm = this.arms[side];
      return arm.pressure > 0.17 && arm.selected ? [arm.selected.id] : [];
    });
  }

  public isMouseContact(): boolean {
    return this.mouseContact;
  }

  public onPrivacyTyping(): void {
    this.privacyAt = performance.now();
    this.activityScheduler.recordPrivacyTyping(this.privacyAt);
    this.headNodSpring.impulse(7);
    this.hatLiftSpring.impulse(-8);
  }

  public resetLeftHandForMouse(): void {
    if (!this.arms.left.held.size) this.arms.left.tappedAt = -10000;
  }

  public onMouseAction(now: number): void {
    if (!this.state.dragging) {
      this.mouseAt = now;
      this.activityScheduler.recordMouse(now);
      this.reaction = null;
    }
  }

  public onKeyDown(vk: number, id: string, pt: Point, layout: DaFeiYuLayout, repeat: boolean): void {
    const now = performance.now();
    this.reaction = null;
    this.activityScheduler.recordKey(now, repeat);
    const prior = SIDES.find((side) => this.arms[side].held.has(vk));
    const handBoundary =
      layout.keyPoint && id !== 'space'
        ? (layout.keyPoint('f').x + layout.keyPoint('j').x) / 2
        : layout.kbCenterX;
    const side = prior ?? (pt.x < handBoundary ? 'left' : 'right');
    const contact = { id, point: pt };
    this.arms[side].held.set(vk, contact);
    this.arms[side].target = contact;
    if (!repeat || now - this.arms[side].tappedAt > 110) {
      this.arms[side].tappedAt = now;
      this.squashSpring.impulse(0.45);
      this.headNodSpring.impulse(5.5);
      this.hatLiftSpring.impulse(-6.5);
      this.bowtieSpring.impulse(0.9);
      this.tailSpring.impulse((side === 'left' ? -1 : 1) * 1.1);
    }
    this.target = pt;
    this.inputAt = now;
  }

  public onKeyUp(vk: number): void {
    for (const side of SIDES) this.arms[side].held.delete(vk);
  }

  private fromCanvas(pt: Point, width: number): Point {
    return {
      x: (pt.x - width / 2) / ART_SCALE + ART_CENTER - this.bodyShift.x - this.motion.x * 0.55,
      y: (pt.y - ART_TOP) / ART_SCALE - this.bodyShift.y,
    };
  }

  public touchZone(x: number, y: number, width: number, headOnly: boolean): RosewatchTouchZone | null {
    const at = this.fromCanvas({ x, y }, width);
    if (inOval(at, 250, 198, 22, 16)) return 'nose';
    if (inOval(at, 250, 232, 34, 18)) return 'chin';
    if (inOval(at, 250, 145, 76, 98)) return 'head';
    if (headOnly) return null;
    if (inOval(at, 250, 315, 118, 92)) return 'body';
    for (const side of SIDES) {
      const tip = this.arms[side].tip;
      if (dist(at, tip) < 28) return side === 'left' ? 'leftHand' : 'rightHand';
      const footX = side === 'left' ? 206 : 294;
      if (inOval(at, footX, 415, 34, 34)) return side === 'left' ? 'leftFoot' : 'rightFoot';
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
    this.squashSpring.impulse(0.55);
    this.hatTiltSpring.impulse((Math.random() - 0.5) * 0.6);
  }

  public reactToTap(zone: RosewatchTouchZone, now: number): void {
    if (this.state.dragging || this.arms.left.held.size || this.arms.right.held.size) return;
    this.reaction = null;
    this.mouseAt = -10000;
    if (zone === 'nose') {
      this.noseTapCount = now - this.noseTapAt < 1550 ? this.noseTapCount + 1 : 1;
      this.noseTapAt = now;
      if (this.noseTapCount < 3) {
        this.squashSpring.impulse(0.9);
        this.hatLiftSpring.impulse(-12);
        return;
      }
      this.noseTapCount = 0;
    }
    const action: RosewatchAction =
      zone === 'nose'
        ? 'pout'
        : zone.endsWith('Foot')
          ? 'kick'
          : zone.endsWith('Arm') || zone.endsWith('Hand')
            ? 'wave'
            : zone === 'head'
              ? 'delight'
              : 'dance';
    const side: Side = zone.startsWith('left') ? 'left' : 'right';
    this.reaction = { action, side, start: now };
    this.activityScheduler.recordTapReaction(now + rosewatchActionDuration(action));
    this.squashSpring.impulse(1.8);
    this.hatLiftSpring.impulse(-22);
    this.mark(ACTION_MARKS[action], side === 'left' ? 'right' : 'left', now + 140);
  }

  public update(dt: number, now: number, layout: DaFeiYuLayout): void {
    const safeDt = Math.min(Math.max(dt, 0.001), 0.12);
    this.lastDt = safeDt;
    const settle = 1 - Math.exp(-safeDt * 10);
    const time = now / 1000;

    const pet = this.pet && now < this.pet.until && !layout.privacyMode ? this.pet : null;
    this.petAmount = mix(this.petAmount, pet ? pet.strength * clamp((pet.until - now) / 300, 0, 1) : 0, settle);
    const petZone = this.pet?.zone;
    const petting = this.petAmount;
    this.privacyBow = mix(this.privacyBow, layout.privacyMode ? 1 : 0, settle);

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
    const dancing =
      expression === 'dance' || expression === 'twist' || expression === 'finger_dance'
        ? motionPulse(
            expressionAge,
            0.22,
            rosewatchActionDuration(expression) / 1000 - 0.48,
            rosewatchActionDuration(expression) / 1000,
          )
        : 0;

    const heldKey = this.arms.left.held.size > 0 || this.arms.right.held.size > 0;
    const attendingToKey =
      !carrying &&
      !this.state.curious &&
      this.state.touch < 0.3 &&
      !this.state.cross &&
      (heldKey || now - this.inputAt < 510) &&
      !layout.privacyMode;

    const gazeTarget = attendingToKey ? this.target : layout.cursor;
    const look = gazeTarget && this.fromCanvas(gazeTarget, layout.logicalW);
    const prevGX = this.gaze.x;
    const prevGY = this.gaze.y;
    const eyesX = look ? clamp((look.x - ART_CENTER) / 48, -5.5, 5.5) : 0;
    const eyesY = look ? clamp((look.y - 178) / 70, -3.5, 3.8) : 0;
    const targetGazeX =
      eyesX * (1 - greeting * 0.45) +
      dancing * Math.sin(this.motion.phase) * 2.5 -
      dragLift * this.state.dragSwing * 2.2;
    const targetGazeY = eyesY + this.shy * 1.4 + this.working * 2.65;
    this.gaze.x = mix(this.gaze.x, targetGazeX, settle * 1.3);
    this.gaze.y = mix(this.gaze.y, targetGazeY, settle * 1.3);

    const gvx = (this.gaze.x - prevGX) / Math.max(0.008, safeDt);
    const gvy = (this.gaze.y - prevGY) / Math.max(0.008, safeDt);
    this.sparkleLagX.step(clamp(-gvx * 0.04, -1.4, 1.4), safeDt, 240, 14);
    this.sparkleLagY.step(clamp(-gvy * 0.04, -1.2, 1.2), safeDt, 240, 14);

    this.working = mix(this.working, attendingToKey ? 1 : 0, settle);
    this.puzzled = mix(this.puzzled, this.state.curious ? 1 : 0, settle);
    this.startled = mix(this.startled, this.state.cross ? 1 : 0, settle);
    this.surprisedFace = this.state.cross
      ? Math.exp(-Math.max(0, now - this.surpriseAt - 120) / 650)
      : this.state.dragging
        ? dragLift * (0.25 + motionPulse(dragAge, 0.08, 0.25, 0.6) * 0.65)
        : 0;
    this.bowed = mix(this.bowed, this.state.sleep, settle);
    this.cheering = mix(
      this.cheering,
      this.state.cross
        ? 0
        : Math.max(this.state.touch, petting * 0.95, delight, greeting * 0.85, dancing * 0.9, this.shy * 0.4) *
            (1 - this.huff),
      settle,
    );
    // Nailong loves to open his mouth in a joyful D-smile (Image 3!) on delight/dance/wave/jump/pet!
    const laughTarget = Math.max(
      delight,
      dancing * 0.85,
      greeting * 0.75,
      petting * 0.85,
      expression === 'jump' ? 0.85 : 0,
    );
    this.openLaugh = mix(this.openLaugh, laughTarget * (1 - this.huff) * (1 - this.bowed), settle);

    const cursorLook = !layout.privacyMode && layout.cursor ? this.fromCanvas(layout.cursor, layout.logicalW) : null;
    const hovered = Boolean(cursorLook && Math.hypot(cursorLook.x - ART_CENTER, cursorLook.y - 245) < 135);
    const bio = this.bio.step({
      dt: safeDt,
      now,
      targetGazeX,
      targetGazeY,
      headYaw: this.motion.yaw * 0.85 + this.gaze.x * 0.03,
      headPitch: this.gaze.y * 0.03 + this.working * 0.11 + this.headNodSpring.value * 0.008 + this.bowed * 0.14,
      actionWeight: this.action !== null || responding || carrying ? 1 : 0,
      working: this.working,
      arousal: clamp(
        Math.max(this.cheering, this.openLaugh, this.surprisedFace, petting, dancing * 0.9, this.state.touch),
        0,
        1,
      ),
      sleep: this.state.sleep,
      hovered,
    });
    this.bioOut = bio;
    this.breath = bio.breathChest;

    const exprClosure = Math.max(
      this.state.sleep * 0.99,
      this.state.yawn * 0.78,
      this.state.boop ? 0.72 : 0,
      petting * (petZone === 'nose' ? 0.95 : 0.78),
      delight * 0.85,
      this.huff * 0.3,
      layout.privacyMode ? 0.99 : 0,
    );
    this.eyeClosureL = clamp(Math.max(bio.eyeClosureL, exprClosure), 0, 1);
    this.eyeClosureR = clamp(Math.max(bio.eyeClosureR, exprClosure), 0, 1);
    this.eyeClosure = Math.max(this.eyeClosureL, this.eyeClosureR);

    const jump = jumpMotion(now - this.jumpAt);
    this.jump = jump.height;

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
    const climaxAt = this.variant === 'classic' ? 4.25 : 4.05;
    if (expression === 'dance' && expressionAge >= climaxAt && !this.danceClimaxMarked) {
      this.danceClimaxMarked = true;
      this.mark(['sparkle', 'heart'], this.actionSide, now);
    }

    const idleFactor = occupied || this.action ? 0.22 : 1.0;
    this.idleSway = mix(
      this.idleSway,
      (Math.sin(time * 2.15) * 0.78 + Math.sin(time * 4.3 + 0.5) * 0.22) * idleFactor,
      settle * 0.85,
    );

    const action = this.reaction?.action ?? this.action;
    const actionAge = responding ? reactionAge : now - this.actionAt;
    const actionSide = this.reaction?.side ?? this.actionSide;
    const targetMotion = carrying
      ? getRosewatchDragMotion(dragLift, this.state.dragSwing, landingAge, dragAge)
      : getRosewatchMotion(action, actionAge, actionSide);
    this.motion = this.smoothMotion(this.motion, targetMotion, 1 - Math.exp(-safeDt * 28));

    const leftActiveX =
      this.arms.left.held.size || now - this.arms.left.tappedAt < 240 ? this.arms.left.target?.point.x : undefined;
    const rightActiveX =
      this.arms.right.held.size || now - this.arms.right.tappedAt < 240 ? this.arms.right.target?.point.x : undefined;
    const reachX =
      leftActiveX !== undefined && rightActiveX !== undefined
        ? (leftActiveX + rightActiveX) / 2
        : leftActiveX !== undefined
          ? leftActiveX + 12
          : rightActiveX !== undefined
            ? rightActiveX - 12
            : layout.logicalW / 2;
    const reachShift = carrying ? 0 : clamp(((reachX - layout.logicalW / 2) / ART_SCALE) * 0.55, -28, 28) * this.working;
    const mouseLean =
      mousing && leftActiveX === undefined && !layout.privacyMode
        ? clamp(((layout.mouseBtnX - layout.logicalW / 2 + 24) / ART_SCALE) * 0.45, -36, 0)
        : 0;
    this.bodyShift.x = mix(
      this.bodyShift.x,
      this.gaze.x * 0.9 + reachShift + mouseLean + this.idleSway * 1.8 + bio.driftSwayX,
      settle,
    );

    const nextBodyY =
      -this.breath * 4.2 +
      this.working * 2.4 +
      this.bowed * 6 +
      jump.crouch * 0.8 -
      jump.height * 0.85 +
      this.motion.down * 0.55 +
      petting * (petZone === 'body' ? 8 : 3);
    const velY = clamp((nextBodyY - this.prevBodyY) / Math.max(0.008, safeDt), -420, 420);
    const velX = clamp((this.bodyShift.x + this.motion.x * 0.55 - this.prevBodyX) / Math.max(0.008, safeDt), -420, 420);
    this.prevBodyY = nextBodyY;
    this.prevBodyX = this.bodyShift.x + this.motion.x * 0.55;
    this.bodyShift.y = nextBodyY;

    const expectedTilt =
      this.gaze.x * 0.018 +
      Math.sin(time * 2.1) * 0.036 +
      this.idleSway * 0.042 -
      this.motion.yaw * 0.24 +
      this.puzzled * 0.14 +
      this.bowed * 0.06 -
      dragLift * this.state.dragSwing * 0.12 +
      this.shy * 0.12 -
      this.huff * 0.11 +
      this.motion.lean * 0.45 +
      dancing * Math.sin(this.motion.phase + 0.3) * 0.055 +
      petting * (petZone === 'head' ? 0.13 : -0.08) +
      bio.driftRoll;
    this.headTilt = this.headTiltSpring.step(expectedTilt, safeDt, 126, 12.2);
    const danceBeatNod = dancing * Math.sin(this.motion.phase * 2) * 3.8 - bio.breathHead * 1.65 + bio.blinkNod * 2.2;
    this.headNodSpring.step(danceBeatNod, safeDt, 142, 12.5);

    // Chubby jelly squash-and-stretch spring (pulses joyfully during belly-pat DJ dance!)
    const bellyPatBounce =
      action === 'dance' && expressionAge >= 1.75 && expressionAge < 3.55
        ? Math.sin(this.motion.phase * 2) * 0.22
        : 0;
    const squashTarget = clamp(
      jump.crouch * 0.018 - jump.height * 0.007 + velY * 0.0012 + bellyPatBounce,
      -0.45,
      0.65,
    );
    this.squashSpring.step(squashTarget, safeDt, 145, 11.2);

    // Mad Hatter top hat secondary bounce & tilt spring!
    const hatLiftTarget = clamp(velY * 0.05 - this.surprisedFace * 11 - (carrying ? dragLift * 7 : 0), -22, 9);
    this.hatLiftSpring.step(hatLiftTarget, safeDt, 120, 10.2);
    const hatTiltTarget =
      -0.11 +
      this.headTilt * 0.35 -
      velX * 0.00055 +
      Math.sin(time * 1.7) * 0.018 +
      (this.puzzled ? 0.09 : 0);
    this.hatTiltSpring.step(hatTiltTarget, safeDt, 88, 9.2);

    // Feather flutter spring
    const featherTarget = clamp(
      -velX * 0.075 -
        this.headTilt * 28 +
        Math.sin(time * 3.4) * 5.2 +
        bio.breathTrail * 2.8 -
        (carrying ? dragLift * this.state.dragSwing * 14 : 0),
      -22,
      22,
    );
    this.featherSpring.step(featherTarget, safeDt, 65, 6.2);

    // Pocket watch real pendulum on hatband
    const watchTarget = clamp(
      -this.hatTiltSpring.value * 0.65 - velX * 0.0016 + Math.sin(time * 2.6) * 0.035,
      -0.55,
      0.55,
    );
    this.watchSpring.step(watchTarget, safeDt, 58, 5.4);

    // Bowtie joyful wiggle spring
    this.bowtieSpring.step(
      this.breath * 0.06 + bio.breathTrail * 0.045 + this.openLaugh * Math.sin(time * 12) * 0.09,
      safeDt,
      160,
      11,
    );

    // Dino tail wag spring (wags enthusiastically when happy, dancing, or typing!)
    const wagSpeed = 3.2 + this.cheering * 5.8 + this.working * 4.2 + (dancing > 0.1 ? 5.0 : 0);
    const wagAmp = 0.14 + this.cheering * 0.24 + this.working * 0.14 + (dancing > 0.1 ? 0.22 : 0);
    this.tailSpring.step(Math.sin(time * wagSpeed) * wagAmp + bio.breathTrail * 0.055, safeDt, 95, 8.5);

    // Update chubby arms for keyboard typing, mouse/trackpad, gestures, and actions
    this.mouseContact = false;
    for (const side of SIDES) {
      const arm = this.arms[side];
      const left = side === 'left';
      const sign = left ? -1 : 1;
      let key: KeyContact | undefined;
      for (const held of arm.held.values()) key = held;
      const recentPress = now - arm.tappedAt < 240;
      const click = left && mousing && !layout.privacyMode;
      const contact = key ?? (recentPress ? arm.target : null);
      const activeDevice = layout.privacyMode || carrying ? null : contact ? 'keys' : click ? 'mouse' : null;
      if (activeDevice) arm.device = activeDevice;
      arm.reach = carrying ? 0 : clamp(arm.reach + safeDt * (activeDevice ? 6.8 : -7.2), 0, 1);
      if (arm.reach === 0) {
        arm.device = null;
        arm.selected = arm.moveFrom = null;
      }
      arm.overDesk = arm.overDesk ? arm.reach > 0.20 : arm.reach > 0.30;

      const rest = REST_PAW[side];
      const armBreath = left ? bio.breathShoulder : bio.breathTrail;
      let goalTip: Point = {
        x: rest.x + sign * (Math.sin(time * 2.35 - 0.5) * 4 + armBreath * 3.6),
        y: rest.y + Math.cos(time * 2.35 - 0.5) * 3.5 + armBreath * 4.2,
      };
      let keyAim: Point | null = null;
      let mouseAim: Point | null = null;

      if (arm.device === 'mouse') {
        const tgt = this.fromCanvas({ x: layout.mouseBtnX, y: layout.mouseBtnY }, layout.logicalW);
        const pressed = layout.mouseLeft || layout.mouseRight;
        const aim = { x: tgt.x, y: tgt.y - (pressed ? 1 : 6) };
        const eased = arm.reach * arm.reach * (3 - 2 * arm.reach);
        goalTip = { x: mix(rest.x, aim.x, eased), y: mix(rest.y, aim.y, eased) };
        if (click && arm.reach > 0.8) mouseAim = aim;
      } else if (arm.device === 'keys' && arm.target) {
        const next = contact ?? arm.target;
        if (!arm.selected || (next.id !== arm.selected.id && now - arm.selectedAt >= 95)) {
          arm.moveFrom = arm.selected?.point ?? null;
          arm.selected = next;
          arm.selectedAt = now;
          arm.pressure = 0;
        }
        const active = arm.selected;
        const move = clamp((now - arm.selectedAt) / 86, 0, 1);
        const easedMove = move * move * (3 - 2 * move);
        const from = arm.moveFrom ?? active.point;
        const arcLift = arm.moveFrom ? Math.sin(easedMove * Math.PI) * 14 : 0;
        const projected = layout.keyPoint?.(active.id) ?? active.point;
        const offset = layout.keyPoint ? 0 : layout.keyboardOffsetY ?? 0;
        const tgt = this.fromCanvas(
          {
            x: mix(from.x, projected.x, easedMove),
            y: mix(from.y, projected.y, easedMove) + offset - arcLift,
          },
          layout.logicalW,
        );
        const touch = move > 0.88 && (key?.id === active.id || (recentPress && next.id === active.id));
        const aim = { x: tgt.x + sign * 4, y: tgt.y - (touch ? 11 : 17) };
        const eased = arm.reach * arm.reach * (3 - 2 * arm.reach);
        goalTip = { x: mix(rest.x, aim.x, eased), y: mix(rest.y, aim.y, eased) };
        if (touch && arm.reach > 0.8) keyAim = aim;
      } else if (layout.privacyMode) {
        // Adorable shy paws covering his big green eyes!
        const tapWiggle = Math.max(0, 1 - (now - this.privacyAt) / 170) * 4;
        goalTip = {
          x: ART_CENTER + sign * 30,
          y: 174 + Math.sin(time * 4 + sign) * 2 + tapWiggle,
        };
      } else if (carrying) {
        // Flailing chubby arms while picked up!
        const flail = Math.sin(time * 13 + (left ? 0 : Math.PI)) * 18;
        goalTip = {
          x: SHOULDER[side].x + sign * 62 - dragLift * this.state.dragSwing * 14,
          y: SHOULDER[side].y - 34 + flail * dragLift,
        };
      } else if (this.state.cross) {
        // Hands up surprised / huffing!
        goalTip = { x: SHOULDER[side].x + sign * 58, y: SHOULDER[side].y - 42 };
      } else if (this.state.curious && !left) {
        // Pointing excitedly like Reference Image 2!
        goalTip = { x: SHOULDER.right.x + 68, y: SHOULDER.right.y - 54 + Math.sin(time * 5) * 4 };
      } else if ((!left && now - this.waveAt < 1900) || (action === 'wave' && side === actionSide)) {
        const w = Math.sin(time * 13) * 18;
        goalTip = { x: SHOULDER[side].x + sign * 52 + w, y: SHOULDER[side].y - 68 + Math.abs(w) * 0.25 };
      } else if (this.bowed > 0.2) {
        // Drooped sleepy paws
        goalTip = { x: SHOULDER[side].x + sign * 20, y: SHOULDER[side].y + 62 };
      } else if (action === 'delight' || action === 'jump') {
        const cheer = Math.sin(time * 13 + (left ? 0 : 1.2)) * 16;
        goalTip = { x: SHOULDER[side].x + sign * 62, y: SHOULDER[side].y - 64 + cheer };
      } else if (action === 'finger_dance') {
        // 3-Phrase Pop Gesture Routine: APT. chest stack -> cheek-frame cute tilt -> overhead heart bloom
        const beatIdx = Math.floor(expressionAge * 2.2);
        const topNow = (beatIdx % 2 === 0 ? 1 : -1) * sign > 0;
        if (expressionAge < 1.5) {
          const hit = Math.sin(this.motion.phase * 2) * 10;
          goalTip = { x: ART_CENTER + sign * 30, y: (topNow ? 278 : 316) + hit };
        } else if (expressionAge < 2.85) {
          const cheekSide = (Math.floor((expressionAge - 1.48) * 1.45) % 2 === 0 ? 1 : -1) * (actionSide === 'left' ? -1 : 1);
          const isCheek = cheekSide * sign > 0;
          const wave = Math.sin(this.motion.phase * 2) * 14;
          goalTip = isCheek
            ? { x: ART_CENTER + sign * 44, y: 214 }
            : { x: SHOULDER[side].x + sign * (52 + wave * 0.6), y: 196 + Math.abs(wave) * 0.4 };
        } else {
          const bloom = clamp((expressionAge - 3.55) / 0.32, 0, 1);
          goalTip = {
            x: ART_CENTER + sign * mix(38, 78, bloom),
            y: mix(172, 186, bloom) + Math.sin(this.motion.phase) * 8,
          };
        }
      } else if (action === 'dance') {
        // 3-Phrase Pop Idol Medley:
        // 0.00–1.75s: APT. alternating chest-stack hits -> crisp outward diagonal accent
        // 1.75–3.50s: Iconic Douyin 《我是奶龙》 chubby belly-pat & tummy rubs (preserved!)
        // 3.50–5.20s: 《爱你》 high-V star bloom -> playful single-leg kick Ending Pose
        if (expressionAge < 1.75) {
          const beatIdx = Math.floor(expressionAge * 2.233);
          const topNow = (beatIdx % 2 === 0 ? 1 : -1) * sign > 0;
          const hitOut = clamp((expressionAge - 1.18) / 0.22, 0, 1);
          goalTip = {
            x: mix(ART_CENTER + sign * 30, SHOULDER[side].x + sign * 64, hitOut),
            y: mix(topNow ? 276 : 318, 296, hitOut) + Math.sin(this.motion.phase * 2) * 8,
          };
        } else if (expressionAge < 3.5) {
          const pat = Math.sin(this.motion.phase * 2 + (left ? 0 : Math.PI));
          const rub = Math.cos(this.motion.phase * 2 + (left ? 0 : Math.PI));
          goalTip = {
            x: ART_CENTER + sign * (26 + rub * 12),
            y: 298 + pat * 14,
          };
        } else if (expressionAge < 4.24) {
          const bloom = clamp((expressionAge - 3.85) / 0.28, 0, 1);
          goalTip = {
            x: ART_CENTER + sign * mix(40, 82, bloom),
            y: mix(174, 186, bloom) - Math.abs(Math.sin(this.motion.phase)) * 10,
          };
        } else {
          // Idol Ending Pose: lead paw raised high cheering, other paw framing cheek!
          const isLead = side === actionSide;
          goalTip = isLead
            ? { x: SHOULDER[side].x + sign * 62, y: 184 }
            : { x: ART_CENTER + sign * 42, y: 218 };
        }
      } else if (action === 'twist') {
        // Super Shy x 《爱你》 2-beat Hit-Hold-Switch: high waving paw + belly pat -> double-paw finale
        const beat = expressionAge * 2.167;
        const holdDir = (Math.floor(beat * 0.5) % 2 === 0 ? 1 : -1) * (actionSide === 'left' ? -1 : 1);
        if (expressionAge >= 2.66) {
          goalTip = { x: SHOULDER[side].x + sign * 64, y: 186 + Math.sin(beat * Math.PI) * 8 };
        } else if (holdDir * sign > 0) {
          const fan = Math.sin(beat * Math.PI * 2) * 14;
          goalTip = { x: SHOULDER[side].x + sign * (54 + fan * 0.5), y: 194 + Math.abs(fan) * 0.35 };
        } else {
          goalTip = { x: ART_CENTER + sign * 36, y: 324 + Math.sin(beat * Math.PI * 2) * 8 };
        }
      } else if (action === 'walk') {
        const swing = Math.sin(this.motion.phase + (left ? 0 : Math.PI));
        goalTip = {
          x: SHOULDER[side].x + sign * (42 + swing * 20),
          y: SHOULDER[side].y + 8 - swing * 36,
        };
      } else if (action === 'shy' || action === 'pout') {
        const wiggle = Math.sin(time * 9) * 8;
        goalTip = {
          x: ART_CENTER + sign * (action === 'shy' ? 36 : 52),
          y: (action === 'shy' ? 216 : 292) + wiggle * 0.5,
        };
      } else if (action === 'crouch' || action === 'kick') {
        goalTip = { x: SHOULDER[side].x + sign * 64, y: SHOULDER[side].y - 12 };
      }

      const armRate = 1 - Math.exp(-safeDt * (arm.device ? 34 : 22));
      arm.tip.x = mix(arm.tip.x, goalTip.x, armRate);
      arm.tip.y = mix(arm.tip.y, goalTip.y, armRate);
      arm.targetTip = goalTip;

      if (mouseAim) this.mouseContact = dist(arm.tip, mouseAim) < 18;
      arm.pressure = 0;
      if (keyAim) {
        arm.pressure = clamp((22 - dist(arm.tip, keyAim)) / 10, 0, 1);
      }
    }

    // Warm golden desk-bounce glow responding to keystrokes, mouse clicks, and active paw pressure
    const keyFlash = Math.exp(-Math.max(0, now - this.inputAt) / 260);
    const clickFlash = Math.exp(-Math.max(0, now - Math.max(this.mouseAt, layout.mouseClickAt)) / 240);
    const maxPress = Math.max(
      this.arms.left.pressure,
      this.arms.right.pressure,
      this.mouseContact && (layout.mouseLeft || layout.mouseRight) ? 0.85 : 0,
    );
    const deskTarget = layout.privacyMode || carrying
      ? 0
      : clamp(
          0.10 +
            Math.max(this.working * 0.22, mousing ? 0.14 : 0) +
            Math.max(keyFlash, clickFlash) * 0.34 +
            maxPress * 0.20,
          0,
          0.74,
        );
    this.deskBounce = mix(this.deskBounce, deskTarget, 1 - Math.exp(-safeDt * 18));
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
    return this.atlas.complete && this.atlas.naturalWidth > 0;
  }

  private part(ctx: Paint, name: Part, dx = 0, dy = 0): void {
    if (!this.atlas) return;
    const [sx, sy, sw, sh, x, y] = nailongParts[name];
    ctx.drawImage(this.atlas, sx, sy, sw, sh, x + dx, y + dy, sw / 2, sh / 2);
  }

  private scene(ctx: Paint, layout: DaFeiYuLayout): void {
    ctx.translate(layout.logicalW / 2, ART_TOP);
    ctx.scale(ART_SCALE, ART_SCALE);
    ctx.translate(-ART_CENTER + this.bodyShift.x + this.motion.x * 0.55, this.bodyShift.y);
  }

  private torsoTransformParams(): { lean: number; sx: number; sy: number; liveYaw: number; squash: number } {
    const squash = clamp(this.squashSpring.value * 0.075, -0.09, 0.11);
    const sx = 1 + squash + this.breath * 0.014;
    const sy = 1 - squash * 0.9 - this.breath * 0.01;
    const liveYaw = clamp(this.motion.yaw * 0.55 + this.gaze.x * 0.02 + this.bioOut.driftYaw, -0.28, 0.28);
    const lean = this.motion.lean * 0.65 + this.idleSway * 0.022 + this.gaze.x * 0.003;
    return { lean, sx, sy, liveYaw, squash };
  }

  /** Applies the exact same torso transform to a local art-space point (used to keep foreground arms welded to sleeves). */
  private mapTorsoPoint(pt: Point): Point {
    const { lean, sx, sy, liveYaw } = this.torsoTransformParams();
    const dx = pt.x - TORSO_PIVOT.x;
    const dy = pt.y - TORSO_PIVOT.y;
    const yx = Math.cos(liveYaw) * dx + liveYaw * 0.12 * dy;
    const scaledX = yx * sx;
    const scaledY = dy * sy;
    const c = Math.cos(lean);
    const s = Math.sin(lean);
    return {
      x: TORSO_PIVOT.x + scaledX * c - scaledY * s,
      y: TORSO_PIVOT.y + scaledX * s + scaledY * c,
    };
  }

  /**
   * Draws a chubby tapered velvety plush arm emerging cleanly from inside the blue jacket sleeve,
   * transitioning smoothly from golden-yellow fur to charcoal-grey rounded paw with stubby fingers.
   */
  private drawPlushArm(ctx: Paint, side: Side, useMappedShoulder = false): void {
    const left = side === 'left';
    const sign = left ? -1 : 1;
    const shoulder = useMappedShoulder ? this.mapTorsoPoint(SHOULDER[side]) : SHOULDER[side];
    const tip = this.arms[side].tip;
    const dx = tip.x - shoulder.x;
    const dy = tip.y - shoulder.y;
    const len = Math.hypot(dx, dy);
    const maxLen = 104;
    const clampedLen = Math.min(len, maxLen);
    const ux = len > 0.1 ? dx / len : sign;
    const uy = len > 0.1 ? dy / len : 0.6;
    const endX = shoulder.x + ux * clampedLen;
    const endY = shoulder.y + uy * clampedLen;

    const midX = (shoulder.x + endX) * 0.5 + sign * 8;
    const midY = (shoulder.y + endY) * 0.5 + 8;

    ctx.save();
    // Clip the arm neatly inside the lower/outer opening of the blue sleeve when inside torso space
    // so the arm visibly slides INTO the sleeve throat with zero overhang onto the shoulder!
    if (!useMappedShoulder) {
      ctx.beginPath();
      if (left) {
        // Everything outside & below the sleeve throat line from top-outer cuff (128, 274) to inner-bottom cuff (149, 300)
        ctx.moveTo(126, 273);
        ctx.quadraticCurveTo(143, 278, 151, 303);
        ctx.lineTo(151, 480);
        ctx.lineTo(-40, 480);
        ctx.lineTo(-40, 120);
        ctx.lineTo(126, 120);
      } else {
        ctx.moveTo(374, 273);
        ctx.quadraticCurveTo(357, 278, 349, 303);
        ctx.lineTo(349, 480);
        ctx.lineTo(540, 480);
        ctx.lineTo(540, 120);
        ctx.lineTo(374, 120);
      }
      ctx.closePath();
      ctx.clip();
    }

    // Plump golden-yellow plush root filling the exact sleeve opening cleanly (zero dark hollow gap!)
    const plugGrad = ctx.createRadialGradient(shoulder.x + sign * 2, shoulder.y - 3, 2, shoulder.x, shoulder.y, 15);
    plugGrad.addColorStop(0.0, '#edb61d');
    plugGrad.addColorStop(0.7, '#d39514');
    plugGrad.addColorStop(1.0, '#a6700d');
    ctx.fillStyle = plugGrad;
    ctx.beginPath();
    ctx.ellipse(shoulder.x, shoulder.y, 12.2, 13.8, left ? -0.35 : 0.35, 0, Math.PI * 2);
    ctx.fill();

    // Smooth tapered velvety plush arm silhouette (continuous bezier contour — zero ribbing!)
    const segs = 12;
    const leftPts: Point[] = [];
    const rightPts: Point[] = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const it = 1 - t;
      const px = it * it * shoulder.x + 2 * it * t * midX + t * t * endX;
      const py = it * it * shoulder.y + 2 * it * t * midY + t * t * endY;
      const tx = 2 * it * (midX - shoulder.x) + 2 * t * (endX - midX);
      const ty = 2 * it * (midY - shoulder.y) + 2 * t * (endY - midY);
      const tLen = Math.hypot(tx, ty) || 1;
      const nx = -ty / tLen;
      const ny = tx / tLen;
      const r = mix(13.8, 12.2, t) * (1 + Math.sin(t * Math.PI) * 0.08);
      leftPts.push({ x: px + nx * r, y: py + ny * r });
      rightPts.push({ x: px - nx * r, y: py - ny * r });
    }

    const grad = ctx.createLinearGradient(shoulder.x, shoulder.y, endX, endY);
    grad.addColorStop(0.0, '#c98c12');
    grad.addColorStop(0.16, '#f0bc22');
    grad.addColorStop(0.56, '#ebb21b');
    grad.addColorStop(0.76, '#8f774d');
    grad.addColorStop(0.92, '#544b44');
    grad.addColorStop(1.0, '#453e38');

    ctx.beginPath();
    ctx.moveTo(leftPts[0].x, leftPts[0].y);
    for (let i = 1; i <= segs; i++) ctx.lineTo(leftPts[i].x, leftPts[i].y);
    for (let i = segs; i >= 0; i--) ctx.lineTo(rightPts[i].x, rightPts[i].y);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Soft cast shadow from the upper blue felt cuff onto the arm root for real 3D sleeve depth!
    const cuffShadow = ctx.createRadialGradient(
      shoulder.x - sign * 3,
      shoulder.y - 4,
      2,
      shoulder.x,
      shoulder.y,
      16,
    );
    cuffShadow.addColorStop(0.0, 'rgba(32, 38, 56, 0.34)');
    cuffShadow.addColorStop(0.65, 'rgba(54, 42, 24, 0.14)');
    cuffShadow.addColorStop(1.0, 'rgba(54, 42, 24, 0)');
    ctx.fillStyle = cuffShadow;
    ctx.beginPath();
    ctx.arc(shoulder.x, shoulder.y, 16, 0, Math.PI * 2);
    ctx.fill();

    // Soft velvety top specular highlight along the upper curve
    const hlGrad = ctx.createLinearGradient(shoulder.x, shoulder.y - 5, endX, endY - 5);
    hlGrad.addColorStop(0.0, 'rgba(255, 240, 175, 0.0)');
    hlGrad.addColorStop(0.32, 'rgba(255, 242, 185, 0.34)');
    hlGrad.addColorStop(0.72, 'rgba(255, 232, 160, 0.12)');
    hlGrad.addColorStop(1.0, 'rgba(215, 205, 196, 0.08)');
    ctx.strokeStyle = hlGrad;
    ctx.lineCap = 'round';
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(shoulder.x, shoulder.y - 4);
    ctx.quadraticCurveTo(midX, midY - 5, endX, endY - 3);
    ctx.stroke();

    // Soft rounded charcoal-grey paw with 3 adorable stubby plush fingers
    const pawAngle = Math.atan2(endY - midY, endX - midX);
    ctx.translate(endX, endY);
    ctx.rotate(pawAngle);
    const pawGrad = ctx.createRadialGradient(-3, -4, 2, 0, 0, 16);
    pawGrad.addColorStop(0, '#6a6058');
    pawGrad.addColorStop(0.62, '#4c443e');
    pawGrad.addColorStop(1, '#36302b');
    ctx.fillStyle = pawGrad;
    ctx.beginPath();
    ctx.ellipse(1.5, 0, 13.5, 12.8, 0, 0, Math.PI * 2);
    ctx.fill();

    for (const fy of [-6.2, 0, 6.2]) {
      ctx.beginPath();
      ctx.arc(10.2 - Math.abs(fy) * 0.25, fy, 4.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(255, 245, 232, 0.13)';
    ctx.beginPath();
    ctx.ellipse(-1, -4, 6.5, 3.6, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawLegs(ctx: Paint, now: number): void {
    const [, , sw, sh, ax, ay] = nailongParts.leg;
    const lw = sw / 2;
    const lh = sh / 2;
    for (const side of SIDES) {
      const left = side === 'left';
      const footMotion = project(this.motion[side]);
      const restAnkle = side === 'left' ? 680 : 680;
      const lift = clamp((restAnkle - footMotion.y) * 0.45, -18, 42);
      const stepX = clamp((footMotion.x - (left ? 257 : 301)) * 0.45, -24, 24);
      const dragDangle = this.state.dragLift * Math.sin(now * 0.009 + (left ? 0 : 1.4)) * 0.18;
      const tapPhase = clamp((((now + (left ? 0 : 3200)) % 7600) - 6900) / 700, 0, 1);
      const toeTap = Math.sin(tapPhase * Math.PI) * (1 - Math.max(this.working, this.bowed)) * 6;

      const hipX = left ? 210 : 290;
      const hipY = 342;

      ctx.save();
      ctx.translate(hipX + stepX, hipY - lift * 0.65 - toeTap * 0.5);
      ctx.rotate((left ? 0.08 : -0.08) + dragDangle + (left ? -1 : 1) * lift * 0.008);
      if (left) ctx.scale(-1, 1);
      ctx.drawImage(
        this.atlas!,
        nailongParts.leg[0],
        nailongParts.leg[1],
        sw,
        sh,
        -lw * 0.5,
        -12,
        lw,
        lh,
      );
      ctx.restore();
    }
    void ax;
    void ay;
  }

  /**
   * Draws Nailong's iconic protruding 3D-shaded emerald-green eyes with moving glossy
   * black pupils, smooth blinking, joyful ^ ^ squints, and Pixar-like soft snout contact shadow.
   */
  private drawEyes(ctx: Paint, now: number): void {
    // Tightly bounded socket parallax so eyeballs stay 100% embedded inside the yellow plush head!
    const gx = this.bioOut.saccadeX;
    const gy = this.bioOut.saccadeY;
    const lidDrop = clamp(this.bioOut.upperLidOffset, -0.22, 0.52);
    const pScale = clamp(this.bioOut.pupilScale, 0.72, 1.35);
    const px = clamp(gx * 0.72 + this.motion.yaw * 5.0, -4.5, 4.5);
    const py = clamp(gy * 0.48, -3.2, 3.2);
    const yawPersp = clamp(gx * 0.035 + this.motion.yaw * 0.25, -0.16, 0.16);
    const eyeSpecs = [
      { left: true, x: 224 + px, y: 173 + py, tilt: -0.06, scaleX: 1 + yawPersp * 0.18, closure: this.eyeClosureL },
      { left: false, x: 276 + px, y: 173 + py, tilt: 0.06, scaleX: 1 - yawPersp * 0.18, closure: this.eyeClosureR },
    ];

    for (const e of eyeSpecs) {
      const opening = clamp(1 - e.closure, 0.04, 1);
      const rx = 13.8 * e.scaleX * (1 + this.surprisedFace * 0.07);
      const ry = 15.6 * (1 + this.surprisedFace * 0.1);
      const lidOpening = clamp(opening - lidDrop * 0.5, Math.min(0.1, opening), 1.15);

      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.rotate(e.tilt);

      if (opening < 0.22) {
        // Draw ONLY the cute curved eyelid crease directly on the real plush head texture (100% seamless skin match!)
        ctx.strokeStyle = '#6c4215';
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        if (this.cheering > 0.35 || this.openLaugh > 0.25) {
          // Adorable happy ^ ^ arc!
          ctx.moveTo(-rx * 0.72, 2.5);
          ctx.quadraticCurveTo(0, -9.5, rx * 0.72, 2.5);
        } else {
          // Calm sleepy / blink arc
          ctx.moveTo(-rx * 0.72, -1);
          ctx.quadraticCurveTo(0, 7.5, rx * 0.72, -1);
        }
        ctx.stroke();
        ctx.restore();
        continue;
      }

      // Whisper-soft translucent contact shadow under open eyeball (never paints flat mismatched yellow!)
      const openAlpha = clamp((opening - 0.22) / 0.35, 0, 1);
      if (openAlpha > 0.02) {
        const sock = ctx.createRadialGradient(e.left ? 1.0 : -1.0, 1.5, rx * 0.55, 0, 1.5, rx + 2.4);
        sock.addColorStop(0, `rgba(92, 54, 6, ${0.22 * openAlpha})`);
        sock.addColorStop(1, 'rgba(92, 54, 6, 0)');
        ctx.fillStyle = sock;
        ctx.beginPath();
        ctx.ellipse(0, 1.5, rx + 2.4, ry * opening + 2.0, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3D spherical emerald-green eyeball (matching Reference Images 1, 2, 3!)
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry * lidOpening, 0, Math.PI, Math.PI * 2);
      ctx.ellipse(0, 0, rx, ry * opening, 0, 0, Math.PI);
      ctx.closePath();
      ctx.clip();

      // Angry/pout slanted upper eyelid clips cleanly so the real plush head texture shows through natively!
      const angryAmt = Math.max(this.huff, this.startled * 0.7);
      if (angryAmt > 0.12) {
        const yL = -ry * lidOpening + angryAmt * (e.left ? 7 : 13);
        const yR = -ry * lidOpening + angryAmt * (e.left ? 13 : 7);
        ctx.beginPath();
        ctx.moveTo(-rx - 4, yL);
        ctx.lineTo(rx + 4, yR);
        ctx.lineTo(rx + 4, ry + 4);
        ctx.lineTo(-rx - 4, ry + 4);
        ctx.closePath();
        ctx.clip();
      }

      const greenGrad = ctx.createRadialGradient(-rx * 0.25, -ry * 0.3, 2, 0, 0, ry * 1.15);
      greenGrad.addColorStop(0.0, '#58dd7f');
      greenGrad.addColorStop(0.52, '#34b45c');
      greenGrad.addColorStop(0.85, '#1f8342');
      greenGrad.addColorStop(1.0, '#145a2c');
      ctx.fillStyle = greenGrad;
      ctx.fillRect(-rx - 2, -ry - 2, rx * 2 + 4, ry * 2 + 4);

      // Large glossy black pupil tracking gaze smoothly inside the green dome
      const pupilOffX = clamp(gx * 1.05 + (e.left ? 1.8 : -1.8), -5.5, 5.5);
      const pupilOffY = clamp(gy * 0.9 + lidDrop * 1.2, -4.5, 4.5);
      const pupilR = (9.4 - this.surprisedFace * 1.1 + this.cheering * 0.8) * pScale * Math.min(1, opening + 0.15);
      ctx.fillStyle = '#0e130f';
      ctx.beginPath();
      ctx.ellipse(pupilOffX, pupilOffY, pupilR * 0.92, pupilR * 1.04, 0, 0, Math.PI * 2);
      ctx.fill();

      // Shimmering Live2D specular catchlights
      const shimmer = 0.78 + 0.22 * Math.sin(now * 0.0055 + (e.left ? 0 : 1.2));
      ctx.fillStyle = `rgba(255, 255, 255, ${0.88 * shimmer})`;
      ctx.beginPath();
      ctx.ellipse(
        pupilOffX - 3.3 + this.sparkleLagX.value,
        pupilOffY - 3.6 + this.sparkleLagY.value,
        2.9,
        2.3,
        -0.3,
        0,
        Math.PI * 2,
      );
      ctx.fill();
      ctx.fillStyle = `rgba(220, 255, 232, ${0.52 * shimmer})`;
      ctx.beginPath();
      ctx.arc(pupilOffX + 3.4, pupilOffY + 4.1, 1.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.restore();
    }
  }

  private drawMouth(ctx: Paint): void {
    const mx = 250 + clamp(this.gaze.x * 0.72 + this.motion.yaw * 5.0, -4.5, 4.5);
    const my = 202 + clamp(this.gaze.y * 0.45, -3.0, 3.0);
    ctx.save();
    ctx.translate(mx, my);

    if (this.huff > 0.18) {
      // Cute grumpy pouty curve
      ctx.strokeStyle = '#6f3e17';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-14, 3);
      ctx.quadraticCurveTo(0, -4 - this.huff * 3, 14, 3);
      ctx.stroke();
      ctx.restore();
      return;
    }

    const open = Math.max(this.openLaugh, this.surprisedFace * 0.72, this.state.yawn * 0.85);
    if (open > 0.16) {
      // Joyful open D-smile matching Reference Image 3!
      const w = mix(11, 18.5, this.openLaugh) * (1 - this.surprisedFace * 0.25);
      const h = mix(5, 14.5, open);
      ctx.fillStyle = '#4e1f19';
      ctx.beginPath();
      ctx.moveTo(-w, -2);
      ctx.quadraticCurveTo(0, -4 + this.surprisedFace * 3, w, -2);
      ctx.bezierCurveTo(w * 0.82, h, -w * 0.82, h, -w, -2);
      ctx.closePath();
      ctx.fill();

      ctx.save();
      ctx.clip();
      // Cute warm pink tongue peeking inside
      ctx.fillStyle = '#d16d6a';
      ctx.beginPath();
      ctx.ellipse(0, h * 0.7, w * 0.62, h * 0.46, 0, 0, Math.PI * 2);
      ctx.fill();
      // Subtle upper highlight
      ctx.fillStyle = 'rgba(255, 244, 232, 0.78)';
      ctx.fillRect(-w * 0.55, -2.5, w * 1.1, 2.2);
      ctx.restore();
    } else {
      // Gentle cute closed smile matching Reference Images 1 & 2!
      const smileLift = this.cheering * 3.5;
      ctx.strokeStyle = '#7b491c';
      ctx.lineWidth = 2.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-15, -1 - smileLift * 0.4);
      ctx.quadraticCurveTo(0, 6.5 + smileLift, 15, -1 - smileLift * 0.4);
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawBlush(ctx: Paint): void {
    const strength = Math.max(this.shy, this.petAmount * 0.75, this.cheering * 0.55, this.openLaugh * 0.45);
    if (strength < 0.04) return;
    const px = this.gaze.x * 1.05 + this.motion.yaw * 8;
    const py = this.gaze.y * 0.55;
    for (const bx of [205, 295]) {
      ctx.save();
      ctx.translate(bx + px, 198 + py);
      ctx.scale(1.15, 0.68);
      ctx.globalAlpha *= strength * 0.72;
      const g = ctx.createRadialGradient(0, 0, 2, 0, 0, 18);
      g.addColorStop(0, 'rgba(244, 102, 108, 0.65)');
      g.addColorStop(1, 'rgba(244, 102, 108, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(-18, -18, 36, 36);
      ctx.restore();
    }
  }

  private drawHatAssembly(ctx: Paint, now: number): void {
    if (!this.atlas) return;
    const hatPivot = { x: 252, y: 126 };
    ctx.save();
    ctx.translate(hatPivot.x, hatPivot.y + this.hatLiftSpring.value);
    ctx.rotate(this.hatTiltSpring.value);
    ctx.translate(-hatPivot.x, -hatPivot.y);

    // 1) Multi-strip fluttering cream-white feather tucked behind the hatband!
    const [fsx, fsy, fsw, fsh, fx, fy] = nailongParts.feather;
    ctx.save();
    ctx.translate(fx + 6, fy + 62);
    ctx.rotate(0.22 + this.featherSpring.value * 0.008);
    ctx.translate(-(fx + 6), -(fy + 62));
    drawFlexVerticalSprite(ctx, this.atlas, fsx, fsy, fsw, fsh, fx, fy, fsw / 2, fsh / 2, {
      strips: 10,
      midShift: this.featherSpring.value * 0.45,
      tipShift: this.featherSpring.value,
      waveAmp: 2.2,
      wavePhase: now * 0.0045,
    });
    ctx.restore();

    // 2) Navy-blue felt Mad Hatter top hat with rust-red band & diamond playing card
    this.part(ctx, 'hat');

    // 3) Real pendulum golden brass pocket watch dangling on right of hatband!
    const watchPivot = { x: 298, y: 94 };
    ctx.save();
    ctx.translate(watchPivot.x, watchPivot.y);
    ctx.rotate(this.watchSpring.value);
    ctx.translate(-watchPivot.x, -watchPivot.y);
    this.part(ctx, 'watch');
    ctx.restore();

    ctx.restore();
  }

  private resolveLogicalH(layout: DaFeiYuLayout): number {
    return layout.logicalH ?? (layout.logicalW >= 540 ? 456 : layout.logicalW >= 480 ? 450 : 440);
  }

  private drawCylindricalTorso2D(ctx: Paint, yaw: number, depth: number): void {
    if (!this.atlas) return;
    const [sx, sy, sw, sh, ax, ay] = nailongParts.torso;
    const dw = sw / 2;
    const dh = sh / 2;
    const cx = ax + dw * 0.5;
    const strips = 14;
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

  private buildPoseInput(now: number, layout: DaFeiYuLayout): NailongPoseInput {
    const logicalH = this.resolveLogicalH(layout);
    const action = this.reaction?.action ?? this.action;
    const actionSide = this.reaction?.side ?? this.actionSide;
    const packArm = (side: Side) => {
      const arm = this.arms[side];
      const left = side === 'left';
      const waving = (!left && now - this.waveAt < 1900) || (action === 'wave' && side === actionSide);
      const cheering = action === 'delight' || action === 'jump' || action === 'finger_dance' || (this.state.curious && !left);
      const shyPout = action === 'shy' || action === 'pout';
      const dancingFront = action === 'dance' || action === 'twist' || action === 'finger_dance';
      const isFrontGesture = Boolean(
        arm.device || layout.privacyMode || waving || cheering || shyPout || dancingFront || this.state.cross,
      );
      const depthZ = arm.device
        ? 48
        : layout.privacyMode
          ? 46
          : action === 'dance' || action === 'twist'
            ? 50
            : action === 'finger_dance'
              ? 46
              : waving || cheering
                ? 40
                : shyPout || this.state.cross
                  ? 34
                  : 28;
      return {
        tipX: arm.tip.x,
        tipY: arm.tip.y,
        reach: arm.reach,
        overDesk: arm.overDesk,
        device: arm.device,
        pressure: arm.pressure,
        depthZ,
        isFrontGesture,
      };
    };
    return {
      dt: this.lastDt,
      now,
      logicalW: layout.logicalW,
      logicalH,
      bodyShiftX: this.bodyShift.x + this.motion.x * 0.55,
      bodyShiftY: this.bodyShift.y,
      motion: this.motion,
      gazeX: this.gaze.x,
      gazeY: this.gaze.y,
      idleSway: this.idleSway,
      breath: this.breath,
      squashValue: this.squashSpring.value,
      headTilt: this.headTilt,
      headNod: this.headNodSpring.value,
      bowed: this.bowed,
      privacyBow: this.privacyBow,
      privacyMode: layout.privacyMode,
      dragLift: this.state.dragging ? this.state.dragLift : 0,
      working: this.working,
      shy: this.shy,
      huff: this.huff,
      cheering: this.cheering,
      openLaugh: this.openLaugh,
      surprisedFace: this.surprisedFace,
      startled: this.startled,
      yawn: this.state.yawn,
      eyeClosure: this.eyeClosure,
      petAmount: this.petAmount,
      sparkleLagX: this.sparkleLagX.value,
      sparkleLagY: this.sparkleLagY.value,
      hatLift: this.hatLiftSpring.value,
      hatTilt: this.hatTiltSpring.value,
      featherTarget: this.featherSpring.value,
      watchAngle: this.watchSpring.value,
      bowtieWave: this.bowtieSpring.value,
      tailAngle: this.tailSpring.value,
      arms: { left: packArm('left'), right: packArm('right') },
      eyeClosureL: this.eyeClosureL,
      eyeClosureR: this.eyeClosureR,
      upperLidOffset: this.bioOut.upperLidOffset,
      pupilScale: this.bioOut.pupilScale,
      saccadeX: this.bioOut.saccadeX,
      saccadeY: this.bioOut.saccadeY,
      breathInflate: this.bioOut.breathInflate,
      breathTrail: this.bioOut.breathTrail,
      lightShiftX: this.bioOut.lightShiftX,
      lightShiftY: this.bioOut.lightShiftY,
      deskBounce: this.deskBounce,
      driftYaw: this.bioOut.driftYaw,
      driftPitch: this.bioOut.driftPitch,
      driftRoll: this.bioOut.driftRoll,
    };
  }

  public renderBody(ctx: Paint, now: number, layout: DaFeiYuLayout, peek = 0): void {
    if (!this.ensureAtlas()) return;

    // 0) Sync 3D stage first so ground contact shadows lock sub-pixel-exact to live projected soles (zero floating feet!)
    if (this.sharedRenderer && !this.stage3d && this.stage3dCtor && this.atlas && (this.variant !== 'classic' || this.classicReady())) {
      try {
        this.stage3d = new this.stage3dCtor(this.atlas, this.variant, this.variant === 'classic' ? this.classicImg : null);
      } catch {
        this.stage3dFailed = true;
      }
    }
    let poseIn: NailongPoseInput | null = null;
    if (this.sharedRenderer && this.stage3d) {
      try {
        poseIn = this.buildPoseInput(now, layout);
        this.stage3d.syncPose(poseIn);
      } catch {
        poseIn = null;
      }
    }

    // 1) Soft dual-foot tracking contact shadow + CoM/yaw ambient ground shadow
    const bodyX = this.bodyShift.x + this.motion.x * 0.55;
    const airFactor = clamp((this.jump + this.state.dragLift * 45 + Math.max(0, -this.motion.down) * 0.65) / 65, 0, 1);
    const fa = poseIn && this.stage3d ? this.stage3d.getFootAnchors() : null;
    const groundArtY = this.variant === 'classic' ? 440 : 426;
    const fallbackGroundY = ART_TOP + (groundArtY + this.bodyShift.y) * ART_SCALE;
    const sampleFoot = (side: Side) => {
      const left = side === 'left';
      const projFoot = project(this.motion[side]);
      const lift = clamp((680 - projFoot.y) * 0.52, -7, 34);
      const stepX = clamp((projFoot.x - (left ? 257 : 301)) * 0.38, -16, 16);
      const tapPhase = clamp((((now + (left ? 0 : 3200)) % 7600) - 6900) / 700, 0, 1);
      const toeTap = Math.sin(tapPhase * Math.PI) * (1 - Math.max(this.working, this.bowed)) * 4;
      const elev = Math.max(0, lift * 0.85 + toeTap * 0.45);
      const artX = (left ? 209 : 291) + stepX * 0.78;
      return {
        pt: { x: layout.logicalW * 0.5 + (artX - ART_CENTER + bodyX) * ART_SCALE, y: fallbackGroundY - elev * ART_SCALE * 0.2 },
        lift: clamp(elev / 7.5, 0, 1),
      };
    };
    const leftFoot = fa ? { pt: { x: fa.leftX, y: fa.leftY }, lift: fa.leftLift } : sampleFoot('left');
    const rightFoot = fa ? { pt: { x: fa.rightX, y: fa.rightY }, lift: fa.rightLift } : sampleFoot('right');
    const groundY = fa ? fa.groundY : fallbackGroundY;
    const shadowAlpha = 0.94 * clamp(1 - peek * 1.6, 0, 1);
    if (shadowAlpha > 0.01) {
      drawStandingGroundShadow(ctx, {
        centerX: layout.logicalW * 0.5,
        groundY,
        baseRx: 84 * ART_SCALE,
        baseRy: 16 * ART_SCALE,
        airFactor,
        yaw: clamp(this.motion.yaw * 0.85 + this.gaze.x * 0.03 + this.bioOut.driftYaw, -0.3, 0.3),
        shiftX: bodyX * ART_SCALE,
        leftFoot: leftFoot.pt,
        rightFoot: rightFoot.pt,
        leftLift: leftFoot.lift,
        rightLift: rightFoot.lift,
        footRx: 28 * ART_SCALE,
        footRy: 9.5 * ART_SCALE,
        tintRgb: [10, 7, 6],
        opacity: shadowAlpha,
      });
    }

    // 2) Primary Three.js WebGL 3D Curved ArtMesh pass on unscaled logical ctx
    let rendered3d = false;
    if (this.sharedRenderer && this.stage3d && poseIn) {
      try {
        rendered3d = this.stage3d.renderBody(this.sharedRenderer, ctx, poseIn.logicalW, poseIn.logicalH);
      } catch {
        rendered3d = false;
      }
    }

    // 2) Upgraded 2.5D Canvas fallback (grounded legs outside torso shear, cylindrical torso, far-arm occlusion)
    if (!rendered3d) {
      ctx.save();
      this.scene(ctx, layout);
      const { lean, sx, sy, liveYaw, squash } = this.torsoTransformParams();

      // Grounded legs decoupled from torso lean/shear so feet stay planted
      this.drawLegs(ctx, now);

      ctx.save();
      ctx.translate(TORSO_PIVOT.x, TORSO_PIVOT.y);
      ctx.rotate(lean);
      ctx.scale(sx, sy);
      ctx.translate(-TORSO_PIVOT.x, -TORSO_PIVOT.y);

      const tailPivot = { x: 310, y: 342 };
      ctx.save();
      ctx.translate(tailPivot.x, tailPivot.y);
      ctx.rotate(this.tailSpring.value);
      ctx.translate(-310, -342);
      this.part(ctx, 'tail');
      ctx.restore();

      const neckBridge = ctx.createLinearGradient(196, 224, 304, 224);
      neckBridge.addColorStop(0.0, '#ddb63c');
      neckBridge.addColorStop(0.38, '#e3ac2a');
      neckBridge.addColorStop(0.68, '#d79d21');
      neckBridge.addColorStop(1.0, '#b18023');
      ctx.fillStyle = neckBridge;
      ctx.beginPath();
      ctx.moveTo(196, 210);
      ctx.lineTo(304, 210);
      ctx.quadraticCurveTo(311, 224, 313, 256);
      ctx.lineTo(187, 256);
      ctx.quadraticCurveTo(189, 224, 196, 210);
      ctx.closePath();
      ctx.fill();

      if (this.variant === 'classic' && this.classicReady() && this.classicImg) {
        ctx.drawImage(this.classicImg, 100.3, 112.0, 299.3, 334.0);
        this.drawBlush(ctx);
        this.drawEyes(ctx, now);
        this.drawMouth(ctx);
        ctx.restore();
        ctx.restore();
      } else {
      const clampedTilt = clamp(this.headTilt, -0.14, 0.14);
      ctx.save();
      ctx.translate(
        NECK_PIVOT.x + clamp(this.gaze.x * 0.28, -2.5, 2.5),
        224 + clamp(this.headNodSpring.value, -6, 6) + this.privacyBow * 5,
      );
      ctx.rotate(clampedTilt);
      ctx.scale(1 + squash * 0.25, 1 - this.bowed * 0.03 - squash * 0.28);
      ctx.translate(-NECK_PIVOT.x, -224);
      this.part(ctx, 'head');
      this.drawBlush(ctx);
      this.drawEyes(ctx, now);
      this.drawMouth(ctx);
      ctx.save();
      ctx.translate(clamp(this.gaze.x * 0.35 + liveYaw * 10, -8, 8), clamp(this.gaze.y * 0.25, -2.5, 2.5));
      this.drawHatAssembly(ctx, now);
      ctx.restore();
      ctx.restore();

      this.drawCylindricalTorso2D(ctx, liveYaw * 1.35, 36);

      for (const side of SIDES) {
        if (!this.arms[side].overDesk) {
          this.drawPlushArm(ctx, side, false);
          ctx.save();
          ctx.beginPath();
          if (side === 'left') {
            ctx.moveTo(120, 250);
            ctx.lineTo(175, 250);
            ctx.lineTo(156, 294);
            ctx.quadraticCurveTo(143, 275, 127, 276);
            ctx.closePath();
          } else {
            ctx.moveTo(380, 250);
            ctx.lineTo(325, 250);
            ctx.lineTo(344, 294);
            ctx.quadraticCurveTo(357, 275, 373, 276);
            ctx.closePath();
          }
          ctx.clip();
          this.part(ctx, 'torso');
          ctx.restore();
        }
      }

      const btPivot = { x: 250 + Math.sin(liveYaw) * 26, y: 264 + clamp(this.gaze.y * 0.2, -2, 2) };
      ctx.save();
      ctx.translate(btPivot.x, btPivot.y);
      ctx.rotate(this.bowtieSpring.value * 0.32);
      ctx.scale(1 + this.bowtieSpring.value * 0.1, 1 - this.bowtieSpring.value * 0.07);
      ctx.translate(-250, -264);
      this.part(ctx, 'bowtie');
      ctx.restore();

      ctx.restore();
      ctx.restore();
      }
    }

    if (peek < 0.3) {
      ctx.save();
      this.scene(ctx, layout);
      this.effects(ctx, now);
      ctx.restore();
    }
  }

  public renderForeground(ctx: Paint, _dt: number, _now: number, layout: DaFeiYuLayout): void {
    if (!this.ensureAtlas()) return;
    const bodyX = this.bodyShift.x + this.motion.x * 0.55;
    for (const side of SIDES) {
      const arm = this.arms[side];
      if (!arm.overDesk || arm.reach <= 0.30) continue;
      const sx = layout.logicalW * 0.5 + (arm.tip.x - ART_CENTER + bodyX) * ART_SCALE;
      const sy = ART_TOP + (arm.tip.y + this.bodyShift.y) * ART_SCALE;
      const press = Math.max(
        arm.pressure,
        arm.device === 'mouse' && this.mouseContact && (layout.mouseLeft || layout.mouseRight) ? 0.85 : 0,
      );
      ctx.save();
      ctx.globalAlpha *= clamp((arm.reach - 0.30) / 0.32, 0.25, 1);
      drawDeskHandContactShadow(ctx, sx, sy + 1, 17.5 * ART_SCALE, 10.5 * ART_SCALE, press, true, [28, 22, 18]);
      ctx.restore();
    }
    if (this.sharedRenderer && this.stage3d) {
      try {
        if (this.stage3d.renderForeground(this.sharedRenderer, ctx, layout.logicalW, this.resolveLogicalH(layout))) {
          return;
        }
      } catch {
        // Fall back to 2D foreground pass below
      }
    }
    if (this.variant === 'classic') return;
    ctx.save();
    this.scene(ctx, layout);
    for (const side of SIDES) {
      if (this.arms[side].overDesk) this.drawPlushArm(ctx, side, true);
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
    ctx.save();
    ctx.globalAlpha *= clamp((amount - 0.22) * 2.8, 0, 1);
    const dir = left ? 1 : -1;
    ctx.translate(edge + dir * 2, mid + 24);
    // Cute charcoal-grey Nailong paw clinging to the screen edge!
    const grad = ctx.createRadialGradient(0, -3, 2, 0, 0, 18);
    grad.addColorStop(0, '#6e645c');
    grad.addColorStop(0.7, '#4e4640');
    grad.addColorStop(1, '#3b342f');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, 0, 14, 17, 0, 0, Math.PI * 2);
    ctx.fill();
    for (const fy of [-9, 0, 9]) {
      ctx.beginPath();
      ctx.arc(dir * 9, fy, 5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private effects(ctx: Paint, now: number): void {
    const pet = this.pet;
    if (pet && this.petAmount > 0.04) {
      const age = now - pet.start;
      for (let i = 0; i < 2; i++) {
        const t = ((age + i * 260) % 620) / 620;
        ctx.save();
        ctx.globalAlpha *= this.petAmount * Math.sin(Math.PI * t) * 0.85;
        ctx.translate(pet.point.x + (i === 0 ? -1 : 1) * (14 + t * 14), pet.point.y - 10 - 32 * t);
        ctx.rotate((i === 0 ? -1 : 1) * 0.16);
        ctx.scale(0.76 + t * 0.24, 0.76 + t * 0.24);
        ctx.fillStyle = '#ffcb6b';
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
      const scale = (0.72 + Math.sin((pop * Math.PI) / 2) * 0.46) * (1 - age * 0.14);
      ctx.save();
      ctx.globalAlpha *= pop * clamp((1 - age) / 0.31, 0, 1);
      ctx.translate(ART_CENTER + side * (98 + 22 * age) + Math.sin(Math.PI * age) * 7, 74 - 36 * age);
      ctx.rotate(side * (-0.15 + 0.31 * age));
      ctx.scale(scale, scale);
      drawCatEmotionMark(ctx, mark.kind, mark.kind === 'heart' ? 24 : 13);
      ctx.restore();
    }
    if (this.bowed > 0.62) {
      const phase = (now % 2400) / 2400;
      ctx.save();
      ctx.globalAlpha *= Math.min(1, phase / 0.13) * (1 - phase) * this.bowed;
      ctx.translate(335 + phase * 21, 90 - phase * 42);
      drawCatEmotionMark(ctx, 'z', 23);
      ctx.restore();
    }
  }
}

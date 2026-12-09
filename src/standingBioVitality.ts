import { createNoise2D, type NoiseFunction2D } from 'simplex-noise';

export type BioCharacterPreset = 'rosewatch' | 'nailong' | 'nailong_classic';

export interface BioVitalityInput {
  dt: number; now: number; targetGazeX: number; targetGazeY: number;
  headYaw: number; headPitch: number; actionWeight: number;
  working: number; arousal: number; sleep: number; hovered: boolean;
}

export interface BioVitalityOutput {
  breathChest: number; breathShoulder: number; breathHead: number; breathTrail: number; breathInflate: number;
  eyeClosureL: number; eyeClosureR: number; blinkNod: number; upperLidOffset: number;
  saccadeX: number; saccadeY: number; pupilScale: number;
  driftYaw: number; driftPitch: number; driftRoll: number; driftSwayX: number;
  lightShiftX: number; lightShiftY: number;
}

const PRESETS = {
  rosewatch: {
    breathPeriodSec: 3.8, sighMin: 22, sighMax: 38, blinkMin: 2.6, blinkMax: 5.2, doubleBlinkChance: 0.18,
    saccadeMin: 0.9, saccadeMax: 2.4, microSaccadeAmp: 0.26,
    driftYawAmp: 0.036, driftPitchAmp: 0.024, driftRollAmp: 0.022, driftSwayAmp: 2.2, driftSpeed: 0.24,
    vorGain: 0.95, defaultSeed: 104729,
  },
  nailong: {
    breathPeriodSec: 3.2, sighMin: 18, sighMax: 32, blinkMin: 2.2, blinkMax: 4.6, doubleBlinkChance: 0.18,
    saccadeMin: 0.75, saccadeMax: 1.9, microSaccadeAmp: 0.3,
    driftYawAmp: 0.044, driftPitchAmp: 0.03, driftRollAmp: 0.028, driftSwayAmp: 2.7, driftSpeed: 0.29,
    vorGain: 0.85, defaultSeed: 224737,
  },
  nailong_classic: {
    breathPeriodSec: 3.0, sighMin: 16, sighMax: 28, blinkMin: 1.9, blinkMax: 4.1, doubleBlinkChance: 0.2,
    saccadeMin: 0.6, saccadeMax: 1.55, microSaccadeAmp: 0.34,
    driftYawAmp: 0.048, driftPitchAmp: 0.033, driftRollAmp: 0.032, driftSwayAmp: 3.0, driftSpeed: 0.34,
    vorGain: 0.88, defaultSeed: 350377,
  },
} as const;

type PresetConfig = (typeof PRESETS)[BioCharacterPreset];

const MAX_DT = 0.25;
const MAX_SUBSTEP = 1 / 60;
const HIST_DT = 0.01;
const HIST_LEN = 64;
const BLINK_CLOSE = 0.044;
const BLINK_HOLD = 0.016;
const BLINK_OPEN = 0.088;
const BLINK_TOTAL = BLINK_CLOSE + BLINK_HOLD + BLINK_OPEN;

const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
const clamp01 = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const damp = (cur: number, target: number, rate: number, dt: number): number => cur + (target - cur) * (1 - Math.exp(-rate * dt));
const finiteOr = (v: number, fb: number): number => (Number.isFinite(v) ? v : fb);
const smootherstep = (t: number): number => {
  const x = clamp01(t);
  return x * x * x * (x * (6 * x - 15) + 10);
};

/** Deterministic Mulberry32 PRNG returning numbers in `[0, 1)`. */
export function createSeededPrng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * C¹-smooth asymmetric physiological breath curve in `[-1, 1]`:
 * `[0, 0.40]` inhale to `+1`, `[0.40, 0.92]` soft exhale to `-1`, `[0.92, 1.0]` pause at `-1`.
 */
export function sampleAsymmetricBreath(phase01: number): number {
  if (!Number.isFinite(phase01)) return -1;
  const p = ((phase01 % 1) + 1) % 1;
  if (p < 0.4) return -1 + 2 * smootherstep(p / 0.4);
  if (p < 0.92) {
    const w = smootherstep((p - 0.4) / 0.52);
    return 1 - 2 * (w + 0.22 * w * (1 - w));
  }
  return -1;
}

function sampleBlinkEnvelope(tSec: number): number {
  if (tSec <= 0 || tSec >= BLINK_TOTAL) return 0;
  if (tSec < BLINK_CLOSE) return Math.sin((tSec / BLINK_CLOSE) * (Math.PI * 0.5));
  if (tSec < BLINK_CLOSE + BLINK_HOLD) return 1;
  const u = (tSec - BLINK_CLOSE - BLINK_HOLD) / BLINK_OPEN;
  return Math.pow(Math.max(0, Math.cos(u * Math.PI * 0.5)), 1.35);
}

function createInitialState(cfg: PresetConfig, prng: () => number) {
  const breathChest = -0.84;
  const breathHist = new Float32Array(HIST_LEN);
  breathHist.fill(breathChest);
  return {
    timeSec: 0, breathPhase: 0, breathChest, sighTimer: lerp(cfg.sighMin, cfg.sighMax, prng()), sighStrength: 0,
    breathHist, histHead: 0, histAccum: 0,
    blinkActive: false, blinkElapsed: 0, blinkAsyncSec: 0.005, blinkLeadRight: false,
    pendingDouble: false, doubleGapTimer: 0, nextBlinkTimer: lerp(cfg.blinkMin, cfg.blinkMax, prng()) * 0.45,
    lastProtectBlinkSec: -10, lastHoverBlinkSec: -10, hoverBlinkUsed: false, prevHovered: false,
    eyeClosureL: 0, eyeClosureR: 0, blinkNod: 0, upperLidOffset: 0,
    hasPrevGaze: false, prevTargetGazeX: 0, prevTargetGazeY: 0, gazePosX: 0, gazePosY: 0,
    sacActive: false, sacElapsed: 0, sacDuration: 0.05, sacStartX: 0, sacStartY: 0, sacEndX: 0, sacEndY: 0,
    microX: 0, microY: 0, microTargetX: 0, microTargetY: 0, microTimer: lerp(cfg.saccadeMin, cfg.saccadeMax, prng()),
    hasPrevHead: false, prevHeadYaw: 0, prevHeadPitch: 0, headYawVel: 0, headPitchVel: 0,
    pupilScale: 1, smoothAction: 0, smoothHover: 0, lightShiftX: 0, lightShiftY: 0,
  };
}

type BioState = ReturnType<typeof createInitialState>;

/**
 * Self-contained physiological micro-vitality engine driving layered breathing,
 * asymmetric blinks, ballistic saccades with VOR, pupil pulse, Simplex drift, and ambient light shift.
 */
export class StandingBioVitality {
  private readonly cfg: PresetConfig;
  private readonly seed: number;
  private prng!: () => number;
  private noise2D!: NoiseFunction2D;
  private s!: BioState;

  constructor(preset: BioCharacterPreset, seed?: number) {
    this.cfg = PRESETS[preset];
    this.seed = seed ?? this.cfg.defaultSeed;
    this.reset();
  }

  public reset(): void {
    this.prng = createSeededPrng(this.seed);
    this.noise2D = createNoise2D(this.prng);
    this.s = createInitialState(this.cfg, this.prng);
  }

  public triggerBlink(double = false): void {
    if (!this.s.blinkActive) this.startBlink(double);
    else if (double) this.s.pendingDouble = true;
  }

  public step(input: BioVitalityInput): BioVitalityOutput {
    const s = this.s;
    const dt = Number.isFinite(input.dt) ? clamp(input.dt, 0, MAX_DT) : 0;
    const targetGazeX = finiteOr(input.targetGazeX, s.prevTargetGazeX);
    const targetGazeY = finiteOr(input.targetGazeY, s.prevTargetGazeY);
    const headYaw = finiteOr(input.headYaw, s.prevHeadYaw);
    const headPitch = finiteOr(input.headPitch, s.prevHeadPitch);
    const actionWeight = clamp01(finiteOr(input.actionWeight, 0));
    const working = clamp01(finiteOr(input.working, 0));
    const arousal = clamp01(finiteOr(input.arousal, 0));
    const sleep = clamp01(finiteOr(input.sleep, 0));
    const hovered = Boolean(input.hovered);

    // Frame-level edge triggers: large gaze jump protective blink (avoid synchronized start-of-typing blinks)
    if (s.hasPrevGaze) {
      const jump = Math.hypot(targetGazeX - s.prevTargetGazeX, targetGazeY - s.prevTargetGazeY);
      if (working < 0.25 && jump > 3.1 && s.timeSec - s.lastProtectBlinkSec > 0.38 && !s.blinkActive && this.prng() < 0.45) {
        s.lastProtectBlinkSec = s.timeSec;
        this.startBlink(false);
      }
    } else {
      s.gazePosX = targetGazeX;
      s.gazePosY = targetGazeY;
      s.hasPrevGaze = true;
    }
    s.prevTargetGazeX = targetGazeX;
    s.prevTargetGazeY = targetGazeY;

    if (hovered && !s.prevHovered && (!s.hoverBlinkUsed || s.timeSec - s.lastHoverBlinkSec > 1.5)) {
      s.hoverBlinkUsed = true;
      s.lastHoverBlinkSec = s.timeSec;
      this.triggerBlink(false);
    }
    s.prevHovered = hovered;

    const invDt = s.hasPrevHead && dt > 0 ? 1 / Math.max(dt, 0.004) : 0;
    const frameYawVel = clamp((headYaw - s.prevHeadYaw) * invDt, -8, 8);
    const framePitchVel = clamp((headPitch - s.prevHeadPitch) * invDt, -8, 8);
    s.prevHeadYaw = headYaw;
    s.prevHeadPitch = headPitch;
    s.hasPrevHead = true;

    const steps = dt > 0 ? Math.max(1, Math.ceil(dt / MAX_SUBSTEP)) : 0;
    const subDt = steps > 0 ? dt / steps : 0;
    for (let i = 0; i < steps; i++) {
      this.stepSub(subDt, targetGazeX, targetGazeY, frameYawVel, framePitchVel, actionWeight, working, arousal, sleep, hovered);
    }
    return this.buildOutput(sleep);
  }

  private startBlink(double: boolean): void {
    const s = this.s;
    s.blinkActive = true;
    s.blinkElapsed = 0;
    s.blinkAsyncSec = 0.004 + this.prng() * 0.0025;
    s.blinkLeadRight = this.prng() < 0.5;
    s.pendingDouble = double;
    s.doubleGapTimer = 0;
    s.nextBlinkTimer = lerp(this.cfg.blinkMin, this.cfg.blinkMax, this.prng());
  }

  private stepSub(
    dt: number, targetGazeX: number, targetGazeY: number, frameYawVel: number, framePitchVel: number,
    actionWeight: number, working: number, arousal: number, sleep: number, hovered: boolean,
  ): void {
    const s = this.s;
    s.timeSec += dt;
    s.smoothAction = damp(s.smoothAction, actionWeight, 8.5, dt);
    s.smoothHover = damp(s.smoothHover, hovered ? 1 : 0, 7, dt);

    // 1. Asymmetric breath + occasional light sigh + 4-stage lag ring buffer
    s.sighTimer -= dt;
    const jitter = 1 + this.noise2D(s.timeSec * 0.14, 7.3) * 0.04;
    const rate = (1 + arousal * 0.22 + working * 0.08 - sleep * 0.28) * (s.sighStrength > 0 ? 0.82 : 1);
    const nextPhase = s.breathPhase + (dt / this.cfg.breathPeriodSec) * clamp(rate * jitter, 0.55, 1.55);
    if (nextPhase >= 1) {
      if (s.sighStrength > 0) s.sighStrength = 0;
      else if (s.sighTimer <= 0) {
        s.sighStrength = 1;
        s.sighTimer = lerp(this.cfg.sighMin, this.cfg.sighMax, this.prng());
      }
    }
    s.breathPhase = nextPhase % 1;
    const prevChest = s.breathChest;
    const amp = clamp(0.84 + arousal * 0.05 + sleep * 0.06 + s.sighStrength * 0.16, 0.78, 1);
    s.breathChest = clamp(sampleAsymmetricBreath(s.breathPhase) * amp, -1, 1);
    this.recordBreath(prevChest, s.breathChest, dt);

    // 2. Blink envelope (50ms close -> 18ms hold -> 125ms open) with L/R micro-asynchrony
    if (s.blinkActive) {
      s.blinkElapsed += dt;
      s.eyeClosureL = sampleBlinkEnvelope(s.blinkElapsed - (s.blinkLeadRight ? s.blinkAsyncSec : 0));
      s.eyeClosureR = sampleBlinkEnvelope(s.blinkElapsed - (s.blinkLeadRight ? 0 : s.blinkAsyncSec));
      if (s.blinkElapsed >= BLINK_TOTAL + s.blinkAsyncSec) {
        s.blinkActive = false;
        s.eyeClosureL = s.eyeClosureR = 0;
        if (s.pendingDouble) {
          s.pendingDouble = false;
          s.doubleGapTimer = 0.055 + this.prng() * 0.03;
        }
      }
    } else if (s.doubleGapTimer > 0) {
      s.doubleGapTimer -= dt;
      if (s.doubleGapTimer <= 0) this.startBlink(false);
    } else {
      s.nextBlinkTimer -= dt / (1 + working * 0.35 + sleep * 0.2);
      if (s.nextBlinkTimer <= 0) this.startBlink(this.prng() < this.cfg.doubleBlinkChance);
    }
    s.blinkNod = clamp(damp(s.blinkNod, 0.45 * (s.eyeClosureL + s.eyeClosureR), 26, dt), 0, 1);

    // 3. Ballistic saccade + fixation microsaccades + VOR velocity tracking
    const goalDist = Math.hypot(targetGazeX - (s.sacActive ? s.sacEndX : s.gazePosX), targetGazeY - (s.sacActive ? s.sacEndY : s.gazePosY));
    if (goalDist > 0.65) {
      s.sacActive = true;
      s.sacElapsed = 0;
      s.sacStartX = s.gazePosX;
      s.sacStartY = s.gazePosY;
      s.sacEndX = targetGazeX;
      s.sacEndY = targetGazeY;
      s.sacDuration = clamp(0.032 + 0.011 * Math.hypot(targetGazeX - s.gazePosX, targetGazeY - s.gazePosY), 0.036, 0.085);
    }
    if (s.sacActive) {
      s.sacElapsed += dt;
      const u = clamp01(s.sacElapsed / s.sacDuration);
      const curve = smootherstep(u) + 0.035 * Math.sin(Math.PI * u) * u;
      s.gazePosX = lerp(s.sacStartX, s.sacEndX, curve);
      s.gazePosY = lerp(s.sacStartY, s.sacEndY, curve);
      if (u >= 1) s.sacActive = false;
    } else {
      s.gazePosX = damp(s.gazePosX, targetGazeX, 14, dt);
      s.gazePosY = damp(s.gazePosY, targetGazeY, 14, dt);
    }

    s.microTimer -= dt;
    if (s.microTimer <= 0) {
      const radius = (0.35 + this.prng() * 0.65) * this.cfg.microSaccadeAmp * (1 - working * 0.35) * (1 - sleep * 0.55);
      const angle = this.prng() * Math.PI * 2;
      s.microTargetX = Math.cos(angle) * radius;
      s.microTargetY = Math.sin(angle) * radius * 0.58;
      s.microTimer = lerp(this.cfg.saccadeMin, this.cfg.saccadeMax, this.prng());
    }
    s.microX = damp(s.microX, s.microTargetX, 28, dt);
    s.microY = damp(s.microY, s.microTargetY, 28, dt);
    s.headYawVel = damp(s.headYawVel, frameYawVel, 32, dt);
    s.headPitchVel = damp(s.headPitchVel, framePitchVel, 32, dt);

    // 4. Vertical gaze eyelid tracking, pupil micro-dilation, and soft window-light drift
    s.upperLidOffset = damp(s.upperLidOffset, clamp((s.gazePosY + s.microY) * 0.105 + working * 0.32 + sleep * 0.22, -0.14, 0.50), 14, dt);
    const pupilTarget = clamp(
      1 + arousal * 0.055 + s.smoothHover * 0.038 - sleep * 0.048 + s.breathChest * 0.014 + this.noise2D(s.timeSec * 0.35, 31.7) * 0.012,
      0.94, 1.1,
    );
    s.pupilScale = damp(s.pupilScale, pupilTarget, 7.5, dt);
    s.lightShiftX = damp(s.lightShiftX, clamp(this.noise2D(s.timeSec * 0.11, 53.2) * 0.12 + s.smoothHover * 0.04 + clamp(s.gazePosX * 0.012, -0.05, 0.05), -0.22, 0.22), 3.5, dt);
    s.lightShiftY = damp(s.lightShiftY, clamp(this.noise2D(s.timeSec * 0.09, 77.9) * 0.1 + s.smoothHover * 0.03 + clamp(s.gazePosY * 0.01, -0.04, 0.04), -0.2, 0.2), 3.5, dt);
  }

  private recordBreath(prevVal: number, nextVal: number, dt: number): void {
    const s = this.s;
    let tCursor = HIST_DT - s.histAccum;
    while (tCursor <= dt) {
      s.histHead = (s.histHead + 1) % HIST_LEN;
      s.breathHist[s.histHead] = lerp(prevVal, nextVal, dt > 0 ? clamp01(tCursor / dt) : 1);
      tCursor += HIST_DT;
    }
    s.histAccum = clamp(dt - (tCursor - HIST_DT), 0, HIST_DT);
  }

  private sampleLag(delaySec: number): number {
    const s = this.s;
    const back = clamp((delaySec - s.histAccum) / HIST_DT, 0, HIST_LEN - 2);
    const i0 = Math.floor(back);
    const idx0 = (s.histHead - i0 + HIST_LEN) % HIST_LEN;
    const idx1 = (s.histHead - i0 - 1 + HIST_LEN) % HIST_LEN;
    return lerp(s.breathHist[idx0], s.breathHist[idx1], back - i0);
  }

  private buildOutput(sleep: number): BioVitalityOutput {
    const s = this.s;
    const t = s.timeSec;
    const sp = this.cfg.driftSpeed;
    const driftGain = (1 - s.smoothAction * 0.92) * (1 - sleep * 0.35);
    const ch1 = 0.68 * this.noise2D(t * sp, 3.17) + 0.32 * this.noise2D(t * sp * 2.13, 17.41);
    const ch2 = 0.7 * this.noise2D(t * sp * 0.87, 41.83) + 0.3 * this.noise2D(t * sp * 1.91, 63.29);
    const ch3 = 0.65 * this.noise2D(t * sp * 0.73, 89.51) + 0.35 * this.noise2D(t * sp * 1.67, 113.17);
    const vorX = clamp(-this.cfg.vorGain * s.headYawVel, -1.6, 1.6);
    const vorY = clamp(-this.cfg.vorGain * 0.55 * s.headPitchVel, -1, 1);

    return {
      breathChest: s.breathChest, breathShoulder: this.sampleLag(0.14),
      breathHead: this.sampleLag(0.28), breathTrail: this.sampleLag(0.42),
      breathInflate: clamp01((s.breathChest + 1) * 0.5),
      eyeClosureL: s.eyeClosureL, eyeClosureR: s.eyeClosureR,
      blinkNod: s.blinkNod, upperLidOffset: s.upperLidOffset,
      saccadeX: s.gazePosX + s.microX + vorX, saccadeY: s.gazePosY + s.microY + vorY,
      pupilScale: s.pupilScale,
      driftYaw: ch1 * this.cfg.driftYawAmp * 1.42 * driftGain,
      driftPitch: ch2 * this.cfg.driftPitchAmp * 1.38 * driftGain,
      driftRoll: ch3 * this.cfg.driftRollAmp * 1.45 * driftGain,
      driftSwayX: (0.78 * ch1 - 0.22 * ch3) * this.cfg.driftSwayAmp * 1.45 * driftGain,
      lightShiftX: s.lightShiftX, lightShiftY: s.lightShiftY,
    };
  }
}

import {
  DEFAULT_FLOATING_LABELS,
  MARBLES_PER_RUN,
  MAX_ACTIVE_RELICS,
  PACHINKO_RELICS,
  addPachinkoScore,
  clampPachinkoScore,
  formatPachinkoScore,
  type PachinkoBoardId,
  type PachinkoFloatingLabels,
  type PachinkoHeadwearTier,
  type PachinkoPlayMode,
  type PachinkoRelicId,
  type PachinkoRelicSpec,
} from './pachinkoTypes';

export type PachinkoPhase = 'aiming' | 'playing' | 'draft' | 'round_over';
export type PachinkoPegKind = 'normal' | 'gold' | 'bumper';

export interface PachinkoPeg {
  id: number;
  x: number;
  y: number;
  baseY: number;
  nx?: number;
  ny?: number;
  r: number;
  kind: PachinkoPegKind;
  hit: boolean;
  hitAge: number;
  flash: number;
  pulsePhase: number;
  echoTimer: number;
  echoOwnerId?: number;
  pairId?: number;
  waveAmp?: number;
  waveSpeed?: number;
}

export interface PachinkoMarble {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  isGold: boolean;
  gateBoosted: boolean;
  tailCrit: boolean;
  fromTyping: boolean;
  isSplit: boolean;
  portalUses: number;
  hitCount: number;
  stallTime: number;
  flightScore: number;
  trail: Array<{ x: number; y: number }>;
}

export interface PachinkoKeyRipple {
  x: number;
  y: number;
  r: number;
  maxR: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface PachinkoCrystalChest {
  x: number;
  y: number;
  r: number;
  hp: number;
  maxHp: number;
  flash: number;
  cracked: boolean;
  hitCooldown: number;
}

export interface PachinkoFloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  scale: number;
  life: number;
  maxLife: number;
}

export interface PachinkoParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface PachinkoLightningArc {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface PachinkoShockwave {
  x: number;
  y: number;
  r: number;
  maxR: number;
  color: string;
  life: number;
  maxLife: number;
}

export interface PachinkoTrajectoryPreview {
  points: Array<{ x: number; y: number }>;
  hitPoint: { x: number; y: number } | null;
  bouncePoints: Array<{ x: number; y: number }>;
}

export interface PachinkoSimEvent {
  type:
    | 'peg_hit'
    | 'gold_hit'
    | 'bumper_hit'
    | 'head_bonk'
    | 'head_approach'
    | 'lightning'
    | 'split'
    | 'portal'
    | 'fever_start'
    | 'typing_fever'
    | 'free_ball'
    | 'bucket_bonus'
    | 'board_clear'
    | 'midas_burst'
    | 'gate_boost'
    | 'flipper_save'
    | 'tail_whip'
    | 'chest_hit'
    | 'chest_cracked'
    | 'auto_relic'
    | 'gutter_miss'
    | 'draft_ready'
    | 'round_over';
  combo?: number;
  points?: number;
  x?: number;
  y?: number;
  side?: -1 | 1;
  relicId?: PachinkoRelicId;
  relicLevel?: number;
}

export interface PachinkoDraftOption {
  spec: PachinkoRelicSpec;
  nextLevel: number;
}

const GRAVITY = 560;
const MAX_SPEED = 690;
const LAUNCH_SPEED = 475;
const MARBLE_RADIUS = 7.2;
const SUB_STEPS = 3;
const FEVER_COMBO_THRESHOLD = 7;

/**
 * Computes the TOP CREST Y coordinate (ratio of stage height) for the Pet Head-Bonk Starlight Halo.
 * Strictly sits ABOVE the pet's head/ears/hat so it NEVER crosses the face or turns 3D cats into a frown!
 */
export function getHeadHaloTopYRatio(tier: PachinkoHeadwearTier, is3d: boolean): number {
  if (is3d) {
    switch (tier) {
      case 'tall':
        return 0.125;
      case 'hat':
        return 0.135;
      case 'crown':
        return 0.145;
      default:
        return 0.155;
    }
  }
  switch (tier) {
    case 'tall':
      return 0.125;
    case 'hat':
      return 0.145;
    case 'crown':
      return 0.158;
    default:
      return 0.175;
  }
}

export class PachinkoSimulation {
  width = 420;
  height = 440;
  headwearTier: PachinkoHeadwearTier = 'none';
  is3d = false;
  playMode: PachinkoPlayMode = 'companion';
  boardId: PachinkoBoardId = 'archway';
  pendingBoardId: PachinkoBoardId | null = null;
  phase: PachinkoPhase = 'aiming';

  aimAngle = Math.PI * 0.5;
  launchOriginX = 210;
  launchOriginY = 26;

  // Pet Head-Bonk Starlight Halo (upper arc crest strictly above pet's crown/ears/hat!)
  headHaloTopY = 77;
  headBumperX = 210;
  headBumperY = 123;
  headBumperR = 46;
  headBumperBounce = 0;
  headBumperCooldown = 0;
  private headApproachCooldown = 0;

  // Starlight Crystal Chest gliding cleanly along upper arch (3 HP -> bursts Cat Treat + Gold Marble!)
  chest: PachinkoCrystalChest = {
    x: 277,
    y: 52,
    r: 11,
    hp: 3,
    maxHp: 3,
    flash: 0,
    cracked: false,
    hitCooldown: 0,
  };
  private chestPhase = 0;

  // Left / Right Paw Star-Flippers flanking lower keyboard edges
  flipperY = 318;
  leftFlipperX = 64;
  rightFlipperX = 356;
  flipperLen = 54;
  leftFlipperSwing = 0;
  rightFlipperSwing = 0;
  private leftFlipperCooldown = 0;
  private rightFlipperCooldown = 0;

  // Third-Hand Tail-Whip Super-Shot arc & cooldown
  tailWhipCooldown = 0;
  readonly tailWhipMaxCooldown = 1.6;
  tailWhipArcLife = 0;
  tailWhipArcMaxLife = 0.34;
  tailWhipSide: -1 | 1 = 1;

  // Real-time typing flow CPS heat
  private typingTimestamps: number[] = [];
  typingCps = 0;
  typingHeat = 0;
  private typingFeverCooldown = 0;
  private companionPegMilestone = 0;

  // Crown Vault x2 Golden Gate coordinates (active only on crown_vault board)
  gateLeftX = 148;
  gateRightX = 272;
  gateY = 60;
  gateFlash = 0;

  catcherX = 210;
  catcherY = 401;
  catcherW = 66;
  catcherDir = 1;
  catcherFlash = 0;

  pegs: PachinkoPeg[] = [];
  marbles: PachinkoMarble[] = [];
  particles: PachinkoParticle[] = [];
  floatingTexts: PachinkoFloatingText[] = [];
  lightningArcs: PachinkoLightningArc[] = [];
  shockwaves: PachinkoShockwave[] = [];
  keyRipples: PachinkoKeyRipple[] = [];

  activeRelics: Map<PachinkoRelicId, number> = new Map();
  draftOptions: PachinkoDraftOption[] = [];
  private flightScores: Map<number, number> = new Map();

  score = 0;
  ballScore = 0;
  combo = 0;
  private feverTriggeredInChain = false;
  bestRunCombo = 0;
  bestRunBallScore = 0;
  pegsHitInRun = 0;
  boardsClearedInRun = 0;
  goldTotalInBoard = 0;
  marblesLeft = MARBLES_PER_RUN;
  ballsFiredInRun = 0;
  nextBallIsGold = false;

  feverTimer = 0;
  hitstopTimer = 0;
  shakeTimer = 0;
  shakeAmp = 0;
  animPhase = 0;
  pendingBoardClear = false;
  private labels: PachinkoFloatingLabels = { ...DEFAULT_FLOATING_LABELS };
  private nextEntityId = 1;
  private rng: () => number;

  constructor(rng: () => number = Math.random) {
    this.rng = rng;
    this.resize(420, 440, 'none', false);
    this.startNewRun('archway', MARBLES_PER_RUN, false);
  }

  private locale = 'en-US';

  setLocale(locale: string): void {
    if (locale) this.locale = locale;
  }

  private addRunScore(
    points: number,
    marble?: PachinkoMarble | null,
    ownerId?: number,
  ): number {
    const safePts = clampPachinkoScore(points);
    this.score = addPachinkoScore(this.score, safePts);
    if (marble) {
      marble.flightScore = addPachinkoScore(marble.flightScore, safePts);
      this.flightScores.set(marble.id, marble.flightScore);
      this.ballScore = addPachinkoScore(this.ballScore, safePts);
      if (marble.flightScore > this.bestRunBallScore) {
        this.bestRunBallScore = marble.flightScore;
      }
    } else if (ownerId !== undefined) {
      const nextFlight = addPachinkoScore(this.flightScores.get(ownerId) ?? 0, safePts);
      this.flightScores.set(ownerId, nextFlight);
      if (this.playMode === 'manual') {
        this.ballScore = addPachinkoScore(this.ballScore, safePts);
      }
      const bestCandidate =
        this.playMode === 'manual' ? Math.max(nextFlight, this.ballScore) : nextFlight;
      if (bestCandidate > this.bestRunBallScore) {
        this.bestRunBallScore = bestCandidate;
      }
    } else if (this.playMode === 'manual') {
      this.ballScore = addPachinkoScore(this.ballScore, safePts);
      if (this.ballScore > this.bestRunBallScore) {
        this.bestRunBallScore = this.ballScore;
      }
    }
    return safePts;
  }

  setLabels(next: Partial<PachinkoFloatingLabels>): void {
    this.labels = { ...DEFAULT_FLOATING_LABELS, ...next };
  }

  resize(width: number, height: number, headwearTier: PachinkoHeadwearTier, is3d = false): void {
    const w = Math.max(260, Math.round(width));
    const h = Math.max(280, Math.round(height));
    const prevW = Math.max(1, this.width);
    const prevH = Math.max(1, this.height);
    const changed =
      w !== this.width || h !== this.height || headwearTier !== this.headwearTier || is3d !== this.is3d;
    this.width = w;
    this.height = h;
    this.headwearTier = headwearTier;
    this.is3d = is3d;
    this.launchOriginX = w * 0.5;
    this.launchOriginY = Math.max(24, Math.round(h * 0.062));

    const hyperLv = this.getRelicLevel('hyper_bumper');
    this.headBumperR = Math.round(Math.min(w, h) * (hyperLv > 0 ? 0.125 + hyperLv * 0.01 : 0.11));
    this.headHaloTopY = Math.round(h * getHeadHaloTopYRatio(headwearTier, is3d));
    this.headBumperX = w * 0.5;
    this.headBumperY = this.headHaloTopY + this.headBumperR;

    this.gateLeftX = w * 0.34;
    this.gateRightX = w * 0.66;
    this.gateY = Math.max(this.launchOriginY + 28, this.headHaloTopY - 12);

    this.chest.x = w * (0.5 + 0.16 * Math.cos(this.chestPhase));
    this.chest.y = Math.max(this.launchOriginY + 24, Math.min(this.headHaloTopY - 16, Math.round(h * 0.115)));

    this.flipperY = Math.round(h * 0.725);
    this.leftFlipperX = Math.round(w * 0.085);
    this.rightFlipperX = Math.round(w * 0.915);
    this.flipperLen = Math.max(44, Math.round(w * 0.155));

    this.catcherY = h - 43;
    this.catcherW = Math.max(56, Math.round(w * 0.16));
    const effCatchW = this.feverTimer > 0 ? Math.round(this.catcherW * 1.25) : this.catcherW;
    const catchMinX = effCatchW * 0.5 + 22;
    const catchMaxX = Math.max(catchMinX, w - effCatchW * 0.5 - 22);
    this.catcherX = Math.max(catchMinX, Math.min(catchMaxX, this.catcherX * (w / prevW)));

    if (changed && this.pegs.length > 0) {
      const sx = w / prevW;
      const sy = h / prevH;
      for (let i = 0; i < this.pegs.length; i++) {
        const peg = this.pegs[i];
        const minX = 10 + peg.r + 2;
        const maxX = Math.max(minX, w - 10 - peg.r - 2);
        const minY = 24 + peg.r + 2;
        const maxY = Math.max(minY, h - 46);
        const rawX = peg.nx !== undefined ? peg.nx * w : peg.x * sx;
        const rawBaseY = peg.ny !== undefined ? peg.ny * h : peg.baseY * sy;
        peg.x = Math.max(minX, Math.min(maxX, rawX));
        peg.baseY = Math.max(minY, Math.min(maxY, rawBaseY));
        const rawY =
          peg.waveAmp && !peg.hit
            ? peg.baseY + Math.sin(peg.pulsePhase) * peg.waveAmp
            : peg.baseY;
        peg.y = Math.max(minY, Math.min(maxY, rawY));
      }
      for (let i = 0; i < this.marbles.length; i++) {
        const m = this.marbles[i];
        m.x = Math.max(10 + m.r, Math.min(w - 10 - m.r, m.x * sx));
        m.y = Math.max(24 + m.r, Math.min(h - 18, m.y * sy));
        for (let t = 0; t < m.trail.length; t++) {
          m.trail[t].x = Math.max(10, Math.min(w - 10, m.trail[t].x * sx));
          m.trail[t].y = Math.max(24, Math.min(h - 14, m.trail[t].y * sy));
        }
      }
    }
  }

  getRelicLevel(id: PachinkoRelicId): number {
    return this.activeRelics.get(id) ?? 0;
  }

  startNewRun(boardId: PachinkoBoardId, marblesCount: number, firstBallGold: boolean): void {
    this.boardId = boardId;
    this.pendingBoardId = null;
    this.activeRelics.clear();
    this.draftOptions = [];
    this.flightScores.clear();
    this.score = 0;
    this.ballScore = 0;
    this.resetCombo();
    this.bestRunCombo = 0;
    this.bestRunBallScore = 0;
    this.pegsHitInRun = 0;
    this.boardsClearedInRun = 0;
    this.marblesLeft = Math.max(0, marblesCount);
    this.ballsFiredInRun = 0;
    this.nextBallIsGold = firstBallGold;
    this.feverTimer = 0;
    this.hitstopTimer = 0;
    this.shakeTimer = 0;
    this.gateFlash = 0;
    this.pendingBoardClear = false;
    this.marbles = [];
    this.particles = [];
    this.floatingTexts = [];
    this.lightningArcs = [];
    this.shockwaves = [];
    this.keyRipples = [];
    this.leftFlipperSwing = 0;
    this.rightFlipperSwing = 0;
    this.tailWhipArcLife = 0;
    this.companionPegMilestone = 0;
    this.phase = this.playMode === 'companion' ? 'aiming' : this.marblesLeft > 0 ? 'aiming' : 'round_over';
    this.aimAngle = Math.PI * 0.5;
    this.rebuildBoard(boardId);
  }

  setPlayMode(mode: PachinkoPlayMode): PachinkoSimEvent[] {
    this.playMode = mode;
    const events: PachinkoSimEvent[] = [];
    if (mode === 'companion' && (this.phase === 'draft' || this.phase === 'round_over')) {
      if (this.phase === 'draft' && this.draftOptions.length > 0) {
        this.chooseDraftRelic(this.draftOptions[0].spec.id);
      }
      const transEvs = this.finalizePendingBoardTransition();
      for (let i = 0; i < transEvs.length; i++) events.push(transEvs[i]);
      this.phase = this.marbles.length > 0 || this.hasPendingPrismEcho() ? 'playing' : 'aiming';
    }
    return events;
  }

  private resetChest(): void {
    this.chestPhase = 0;
    this.chest.x = this.width * 0.66;
    this.chest.y = Math.max(
      this.launchOriginY + 24,
      Math.min(this.headHaloTopY - 16, Math.round(this.height * 0.115)),
    );
    this.chest.hp = 3;
    this.chest.maxHp = 3;
    this.chest.flash = 0;
    this.chest.cracked = false;
    this.chest.hitCooldown = 0;
  }

  setBoard(boardId: PachinkoBoardId): void {
    if (this.marbles.length === 0 && !this.hasPendingPrismEcho()) {
      this.pendingBoardId = null;
      this.pendingBoardClear = false;
      this.rebuildBoard(boardId);
    } else {
      // Mid-flight or pending-echo board switch applies cleanly the moment current flight & echoes settle!
      this.pendingBoardId = boardId;
    }
  }

  /** Finalizes any pending board clear or switch when the arena is empty and echoes have settled. */
  finalizePendingBoardTransition(): PachinkoSimEvent[] {
    const events: PachinkoSimEvent[] = [];
    if (this.marbles.length > 0 || this.hasPendingPrismEcho()) return events;
    const hadPendingClear = this.pendingBoardClear;
    const needsRebuild =
      Boolean(this.pendingBoardId) ||
      hadPendingClear ||
      (this.goldTotalInBoard > 0 && this.countRemainingGoldPegs() === 0);
    if (!needsRebuild) return events;
    const targetBoard = this.pendingBoardId ?? this.boardId;
    this.pendingBoardId = null;
    this.pendingBoardClear = false;
    this.draftOptions = [];
    this.rebuildBoard(targetBoard);
    if (this.playMode === 'companion' && hadPendingClear) {
      const picked = this.autoPickCompanionRelic();
      if (picked) {
        events.push({ type: 'auto_relic', relicId: picked.id, relicLevel: picked.level });
      }
    }
    this.resetCombo();
    return events;
  }

  rebuildBoard(boardId: PachinkoBoardId): void {
    this.boardId = boardId;
    const w = this.width;
    const h = this.height;
    const hyperLv = this.getRelicLevel('hyper_bumper');
    this.headBumperR = Math.round(Math.min(w, h) * (hyperLv > 0 ? 0.125 + hyperLv * 0.01 : 0.11));
    this.headBumperY = this.headHaloTopY + this.headBumperR;

    // Strictly frames left/right flanks & upper corners:
    // - ZERO pegs near cannon mouth (x=0.50, y<0.25)
    // - ZERO pegs inside central pet face/body zone (x in 0.29..0.71)
    // - ZERO pegs over keyboard & mouse (y <= 0.65)!
    const raw: Array<[number, number, PachinkoPegKind?, number?, number?]> = [];
    if (boardId === 'archway') {
      raw.push(
        // Upper shoulder arcs (flanking cannon cleanly, 6 gold targets total)
        [0.21, 0.18, 'gold'], [0.32, 0.16], [0.68, 0.16], [0.79, 0.18, 'gold'],
        // Upper-mid flanks
        [0.11, 0.27], [0.23, 0.29], [0.77, 0.29], [0.89, 0.27],
        // Mid side bumpers & gold pegs
        [0.10, 0.39, 'bumper'], [0.22, 0.41, 'gold'], [0.78, 0.41, 'gold'], [0.90, 0.39, 'bumper'],
        // Lower-mid flank funnels (strictly above mouse/keyboard!)
        [0.12, 0.51], [0.24, 0.54], [0.76, 0.54], [0.88, 0.51],
        [0.14, 0.62, 'gold'], [0.26, 0.64], [0.74, 0.64], [0.86, 0.62, 'gold'],
      );
    } else if (boardId === 'constellation') {
      // Paired twin-star links across left & right flanks (pairId = 1, 2, 3)!
      raw.push(
        [0.19, 0.18, 'gold', 1], [0.81, 0.18, 'gold', 1],
        [0.31, 0.17], [0.69, 0.17],
        [0.10, 0.29], [0.23, 0.31, 'gold', 2], [0.77, 0.31, 'gold', 2], [0.90, 0.29],
        [0.15, 0.42, 'bumper'], [0.85, 0.42, 'bumper'],
        [0.10, 0.52], [0.24, 0.51], [0.76, 0.51], [0.90, 0.52],
        [0.17, 0.62, 'gold', 3], [0.83, 0.62, 'gold', 3],
        [0.27, 0.64], [0.73, 0.64],
      );
    } else if (boardId === 'cascade') {
      // Moving wave pegs (5th arg = vertical sine amplitude in px!)
      raw.push(
        [0.24, 0.17, 'gold'], [0.76, 0.17, 'gold'],
        [0.12, 0.25], [0.25, 0.29, 'normal', undefined, 12], [0.75, 0.29, 'normal', undefined, 12], [0.88, 0.25],
        [0.10, 0.38, 'gold', undefined, 14], [0.23, 0.42], [0.77, 0.42], [0.90, 0.38, 'gold', undefined, 14],
        [0.15, 0.50, 'bumper'], [0.85, 0.50, 'bumper'],
        [0.11, 0.59], [0.25, 0.60, 'gold', undefined, 10], [0.75, 0.60, 'gold', undefined, 10], [0.89, 0.59],
        [0.17, 0.65], [0.83, 0.65],
      );
    } else {
      // crown_vault: Top x2 Golden Gate + concentrated upper-flank gold vault!
      raw.push(
        [0.20, 0.17, 'gold'], [0.30, 0.21, 'gold'], [0.70, 0.21, 'gold'], [0.80, 0.17, 'gold'],
        [0.10, 0.28], [0.22, 0.32], [0.78, 0.32], [0.90, 0.28],
        [0.11, 0.41, 'bumper'], [0.24, 0.44, 'gold'], [0.76, 0.44, 'gold'], [0.89, 0.41, 'bumper'],
        [0.12, 0.54], [0.25, 0.57], [0.75, 0.57], [0.88, 0.54],
        [0.16, 0.64], [0.84, 0.64],
      );
    }

    const pegs: PachinkoPeg[] = [];
    for (let i = 0; i < raw.length; i++) {
      const [nx, ny, kind, pairId, waveAmp] = raw[i];
      const px = nx * w;
      const py = ny * h;
      const pegKind: PachinkoPegKind = kind ?? 'normal';
      pegs.push({
        id: this.nextEntityId++,
        x: px,
        y: py,
        baseY: py,
        nx,
        ny,
        r: pegKind === 'bumper' ? 10.8 : pegKind === 'gold' ? 9.2 : 7.6,
        kind: pegKind,
        hit: false,
        hitAge: 0,
        flash: 0,
        pulsePhase: (i * 0.62) % (Math.PI * 2),
        echoTimer: 0,
        pairId,
        waveAmp,
        waveSpeed: waveAmp ? 1.8 + (i % 3) * 0.35 : undefined,
      });
    }

    this.pegs = pegs;
    this.resetChest();
    const midasLv = this.getRelicLevel('midas_touch');
    if (midasLv > 0) {
      this.applyMidasToLiveBoard(midasLv * 3, false);
    }
    this.goldTotalInBoard = this.countTotalGoldPegs();
  }

  /** Immediately transmutes live unhit normal pegs into Golden x4 Jackpot pegs (fixes Midas dead-code bug!). */
  applyMidasToLiveBoard(count: number, withFx: boolean): number {
    const normals = this.pegs.filter((p) => p.kind === 'normal' && !p.hit);
    const n = Math.min(normals.length, count);
    let converted = 0;
    for (let i = 0; i < n; i++) {
      const idx = Math.floor(this.rng() * normals.length);
      const target = normals.splice(idx, 1)[0];
      if (!target) continue;
      target.kind = 'gold';
      target.r = 9.2;
      target.flash = 1;
      converted += 1;
      if (withFx) {
        this.spawnParticles(target.x, target.y, '#fde047', 10);
        this.addShockwave(target.x, target.y, 34, '#fde047');
      }
    }
    if (converted > 0) {
      this.goldTotalInBoard = this.countTotalGoldPegs();
      if (withFx) {
        this.addFloatingText(this.width * 0.5, this.height * 0.26, `${this.labels.midasBurst} +${converted}`, '#fde047', 1.12);
      }
    }
    return converted;
  }

  setAimTarget(targetX: number, targetY: number): void {
    const dx = targetX - this.launchOriginX;
    const dy = Math.max(18, targetY - this.launchOriginY);
    const raw = Math.atan2(dy, dx);
    this.aimAngle = Math.max(0.28, Math.min(Math.PI - 0.28, raw));
  }

  nudgeAim(deltaRad: number): void {
    this.aimAngle = Math.max(0.28, Math.min(Math.PI - 0.28, this.aimAngle + deltaRad));
  }

  /** Peggle-grade 1-bounce reflection preview: traces until first real peg/wall/halo hit + short bounce arc! */
  computeAimTrajectory(maxSteps = 26): PachinkoTrajectoryPreview {
    const points: Array<{ x: number; y: number }> = [];
    const bouncePoints: Array<{ x: number; y: number }> = [];
    let hitPoint: { x: number; y: number } | null = null;
    let x = this.launchOriginX;
    let y = this.launchOriginY;
    let vx = Math.cos(this.aimAngle) * LAUNCH_SPEED;
    let vy = Math.sin(this.aimAngle) * LAUNCH_SPEED;
    const dt = 0.016;
    let bounced = false;

    for (let i = 0; i < maxSteps; i++) {
      vy += GRAVITY * dt;
      x += vx * dt;
      y += vy * dt;

      if (!bounced) {
        // Check side wall hit
        if (x - MARBLE_RADIUS < 10) {
          x = 10 + MARBLE_RADIUS;
          vx = Math.abs(vx) * 0.86;
          hitPoint = { x, y };
          bounced = true;
        } else if (x + MARBLE_RADIUS > this.width - 10) {
          x = this.width - 10 - MARBLE_RADIUS;
          vx = -Math.abs(vx) * 0.86;
          hitPoint = { x, y };
          bounced = true;
        }
        // Check upper head-halo hit
        if (!bounced) {
          const hdx = x - this.headBumperX;
          const hdy = y - this.headBumperY;
          const hDist = Math.hypot(hdx, hdy);
          if (hDist < MARBLE_RADIUS + this.headBumperR && hdy < -this.headBumperR * 0.35 && hDist > 0.01) {
            const nx = hdx / hDist;
            const ny = hdy / hDist;
            const dot = vx * nx + vy * ny;
            vx = (vx - 2 * dot * nx) * 1.1;
            vy = Math.min(-220, (vy - 2 * dot * ny) * 1.1);
            hitPoint = { x, y };
            bounced = true;
          }
        }
        // Check active peg hit
        if (!bounced) {
          for (let pIdx = 0; pIdx < this.pegs.length; pIdx++) {
            const p = this.pegs[pIdx];
            if (p.hit) continue;
            const dx = x - p.x;
            const dy = y - p.y;
            const dist = Math.hypot(dx, dy);
            if (dist < MARBLE_RADIUS + p.r && dist > 0.01) {
              const nx = dx / dist;
              const ny = dy / dist;
              const dot = vx * nx + vy * ny;
              const b = p.kind === 'bumper' ? 1.15 : 0.84;
              vx = (vx - 2 * dot * nx) * b;
              vy = (vy - 2 * dot * ny) * b;
              hitPoint = { x: p.x + nx * (MARBLE_RADIUS + p.r), y: p.y + ny * (MARBLE_RADIUS + p.r) };
              bounced = true;
              break;
            }
          }
        }
      }

      if (!bounced) {
        if (i % 2 === 0) points.push({ x, y });
      } else {
        if (bouncePoints.length < 5) bouncePoints.push({ x, y });
        else break;
      }
      if (y > this.height - 46) break;
    }
    return { points, hitPoint, bouncePoints };
  }

  launchMarble(forceGold = false): boolean {
    if (this.phase !== 'aiming' || this.marblesLeft <= 0) return false;
    const isGold = forceGold || this.nextBallIsGold;
    this.nextBallIsGold = false;
    this.marblesLeft -= 1;
    this.ballsFiredInRun += 1;
    this.ballScore = 0;
    this.resetCombo();
    this.pendingBoardClear = false;
    this.phase = 'playing';

    this.marbles.push({
      id: this.nextEntityId++,
      x: this.launchOriginX,
      y: this.launchOriginY,
      vx: Math.cos(this.aimAngle) * LAUNCH_SPEED,
      vy: Math.sin(this.aimAngle) * LAUNCH_SPEED,
      r: isGold ? MARBLE_RADIUS + 1.1 : MARBLE_RADIUS,
      isGold,
      gateBoosted: false,
      tailCrit: false,
      fromTyping: false,
      isSplit: false,
      portalUses: 0,
      hitCount: 0,
      stallTime: 0,
      flightScore: 0,
      trail: [],
    });
    return true;
  }

  /**
   * Companion / Typing-linked launch: pops a luminous Starball UPWARD right off the pressed keycap!
   */
  launchFromKeycap(keyNormX: number, isGold = false, tailCrit = false): boolean {
    if (
      this.marbles.length === 0 &&
      !this.hasPendingPrismEcho() &&
      (this.pendingBoardClear || this.pendingBoardId)
    ) {
      this.finalizePendingBoardTransition();
    }
    if (this.marbles.length >= 5 || this.pendingBoardClear || this.pendingBoardId) return false;
    if (this.marbles.length === 0) {
      this.ballScore = 0;
    }
    const clampedX = Math.max(0.14, Math.min(0.86, keyNormX));
    const startX = clampedX * this.width;
    const startY = this.height - 86;
    // Aim naturally up and slightly toward the nearest flank gold pegs so keycap launches feel heroic!
    const targetSide = clampedX < 0.5 ? -1 : 1;
    const vx = targetSide * (45 + this.rng() * 85) + (0.5 - clampedX) * 140;
    const vy = -(540 + this.rng() * 65);
    this.phase = 'playing';
    this.marbles.push({
      id: this.nextEntityId++,
      x: startX,
      y: startY,
      vx,
      vy,
      r: isGold || tailCrit ? MARBLE_RADIUS + 1.0 : MARBLE_RADIUS - 0.2,
      isGold,
      gateBoosted: false,
      tailCrit,
      fromTyping: true,
      isSplit: false,
      portalUses: 0,
      hitCount: 0,
      stallTime: 0,
      flightScore: 0,
      trail: [],
    });
    this.spawnParticles(startX, startY, tailCrit ? '#fde047' : '#7dd3fc', 7);
    this.addShockwave(startX, startY, 26, tailCrit ? '#fde047' : '#7dd3fc');
    return true;
  }

  /**
   * Real-time OS keystroke impulse: spawns a keycap ripple, nudges nearby low marbles,
   * activates Left/Right Paw Star-Flipper, and tracks rolling 3-second Typing Flow CPS!
   */
  applyTypingImpulse(
    nowSec: number,
    keyNormX: number,
    isLeftHalf: boolean,
    color = '#7dd3fc',
  ): PachinkoSimEvent[] {
    const events: PachinkoSimEvent[] = [];
    const clampedX = Math.max(0.12, Math.min(0.88, keyNormX));
    const kx = clampedX * this.width;
    const ky = this.height - 84;

    if (this.keyRipples.length > 12) this.keyRipples.shift();
    this.keyRipples.push({
      x: kx,
      y: ky,
      r: 5,
      maxR: 28,
      color,
      life: 0.34,
      maxLife: 0.34,
    });

    // Update rolling 3.0s CPS heat
    this.typingTimestamps.push(nowSec);
    while (this.typingTimestamps.length > 0 && nowSec - this.typingTimestamps[0] > 3.0) {
      this.typingTimestamps.shift();
    }
    this.typingCps = this.typingTimestamps.length / 3.0;
    this.typingHeat = Math.min(1, Math.max(0, (this.typingCps - 1.5) / 4.5));

    if (this.typingCps >= 5.0 && this.typingFeverCooldown <= 0 && this.feverTimer <= 0.5) {
      this.feverTimer = Math.max(this.feverTimer, 4.8);
      this.typingFeverCooldown = 12;
      this.addFloatingText(this.width * 0.5, this.height - 104, this.labels.typingFever, '#fb923c', 1.15);
      events.push({ type: 'typing_fever', combo: this.combo });
    }

    // Trigger Left / Right Paw Star-Flipper first so flank saves get priority & combo reward!
    const flipEv = this.triggerFlipper(isLeftHalf ? 'left' : 'right');
    const savedByFlipper = flipEv.some((e) => e.type === 'flipper_save');
    for (let i = 0; i < flipEv.length; i++) events.push(flipEv[i]);

    // Keycap updraft nudge on nearby low-flying marbles not already saved by flipper
    const drainingCompanion =
      this.playMode === 'companion' && (this.pendingBoardClear || Boolean(this.pendingBoardId));
    if (!savedByFlipper && !drainingCompanion) {
      for (let i = 0; i < this.marbles.length; i++) {
        const m = this.marbles[i];
        if (m.y > this.height * 0.58 && m.y < this.height - 46 && Math.abs(m.x - kx) < 62 && m.vy > -80) {
          m.vy = Math.min(m.vy - 145, -185);
          m.vx += (m.x - kx) * 1.4;
        }
      }
    }

    return events;
  }

  /** Swings Left or Right Paw Star-Flipper upward, saving falling flank marbles! */
  triggerFlipper(side: 'left' | 'right'): PachinkoSimEvent[] {
    const events: PachinkoSimEvent[] = [];
    if (side === 'left') {
      if (this.leftFlipperCooldown > 0) return events;
      this.leftFlipperSwing = 1;
      this.leftFlipperCooldown = 0.13;
    } else {
      if (this.rightFlipperCooldown > 0) return events;
      this.rightFlipperSwing = 1;
      this.rightFlipperCooldown = 0.13;
    }

    const baseX = side === 'left' ? this.leftFlipperX : this.rightFlipperX;
    const tipX = side === 'left' ? baseX + this.flipperLen : baseX - this.flipperLen;
    const minX = Math.min(baseX, tipX) - 18;
    const maxX = Math.max(baseX, tipX) + 18;
    let saved = false;
    const drainingCompanion =
      this.playMode === 'companion' && (this.pendingBoardClear || Boolean(this.pendingBoardId));

    if (!drainingCompanion) {
      for (let i = 0; i < this.marbles.length; i++) {
        const m = this.marbles[i];
        if (m.x >= minX && m.x <= maxX && Math.abs(m.y - this.flipperY) <= 34 && m.vy > -120) {
          m.vy = -(425 + this.rng() * 55);
          m.vx = (side === 'left' ? 1 : -1) * (155 + this.rng() * 85);
          m.y = Math.min(m.y, this.flipperY - 12);
          this.advanceCombo(events);
          const pts = this.addRunScore(45 * this.getComboMultiplier(), m);
          this.spawnParticles(m.x, this.flipperY, '#38bdf8', 8);
          this.addShockwave(m.x, this.flipperY, 30, '#38bdf8');
          this.addFloatingText(
            m.x,
            this.flipperY - 16,
            `${this.labels.flipperSave} +${formatPachinkoScore(pts, this.locale)}`,
            '#7dd3fc',
            0.96,
          );
          events.push({ type: 'flipper_save', points: pts, combo: this.combo, x: m.x, y: this.flipperY, side: side === 'left' ? -1 : 1 });
          saved = true;
        }
      }
    }
    if (saved) {
      this.shakeTimer = Math.max(this.shakeTimer, 0.08);
      this.shakeAmp = Math.max(this.shakeAmp, 2.0);
    }
    return events;
  }

  /**
   * Signature Third-Hand Tail-Whip Super-Shot (triggered by Enter/Space/Tail Key):
   * Supercharges low airborne marbles into x2 Tail-Crit Orbs aimed at Gold Pegs / Starlight Chest,
   * or whips out a fresh Tail-Crit Orb directly in Companion mode!
   */
  triggerTailWhip(keyNormX = 0.72): PachinkoSimEvent[] {
    const events: PachinkoSimEvent[] = [];
    if (this.tailWhipCooldown > 0) return events;
    this.tailWhipCooldown = this.tailWhipMaxCooldown;
    this.tailWhipArcLife = this.tailWhipArcMaxLife;
    this.tailWhipSide = keyNormX < 0.5 ? -1 : 1;

    // Pick highest-value target (unhit Crystal Chest or nearest unhit Gold Peg)
    let targetX = this.width * 0.5;
    let targetY = this.height * 0.22;
    if (!this.chest.cracked) {
      targetX = this.chest.x;
      targetY = this.chest.y;
    } else {
      const gold = this.pegs.find((p) => p.kind === 'gold' && !p.hit);
      if (gold) {
        targetX = gold.x;
        targetY = gold.y;
      }
    }

    let boostedAny = false;
    const drainingCompanion =
      this.playMode === 'companion' && (this.pendingBoardClear || Boolean(this.pendingBoardId));
    if (!drainingCompanion) {
      for (let i = 0; i < this.marbles.length; i++) {
        const m = this.marbles[i];
        if (m.y > this.height * 0.42) {
          const dx = targetX - m.x;
          const dy = targetY - m.y;
          const dist = Math.max(20, Math.hypot(dx, dy));
          const speed = 560;
          m.vx = (dx / dist) * speed * 0.75 + m.vx * 0.25;
          m.vy = Math.min(-380, (dy / dist) * speed);
          m.tailCrit = true;
          m.r = Math.max(m.r, MARBLE_RADIUS + 0.9);
          this.spawnParticles(m.x, m.y, '#fde047', 10);
          this.addShockwave(m.x, m.y, 38, '#fde047');
          boostedAny = true;
        }
      }

      if (!boostedAny && this.playMode === 'companion' && this.marbles.length < 5) {
        if (this.marbles.length === 0) {
          this.ballScore = 0;
        }
        const startX = (this.tailWhipSide > 0 ? 0.76 : 0.24) * this.width;
        const startY = this.height * 0.7;
        const dx = targetX - startX;
        const dy = targetY - startY;
        const dist = Math.max(20, Math.hypot(dx, dy));
        this.phase = 'playing';
        this.marbles.push({
          id: this.nextEntityId++,
          x: startX,
          y: startY,
          vx: (dx / dist) * 545,
          vy: Math.min(-420, (dy / dist) * 565),
          r: MARBLE_RADIUS + 0.9,
          isGold: false,
          gateBoosted: false,
          tailCrit: true,
          fromTyping: true,
          isSplit: false,
          portalUses: 0,
          hitCount: 0,
          stallTime: 0,
          flightScore: 0,
          trail: [],
        });
        boostedAny = true;
      }
    }

    if (drainingCompanion) return events;

    const fxX = this.width * (this.tailWhipSide > 0 ? 0.68 : 0.32);
    const fxY = this.height * 0.64;
    this.addFloatingText(fxX, fxY, this.labels.tailWhip, '#fde047', 1.08);
    this.shakeTimer = Math.max(this.shakeTimer, 0.12);
    this.shakeAmp = Math.max(this.shakeAmp, 2.8);
    events.push({ type: 'tail_whip', side: this.tailWhipSide, x: fxX, y: fxY });
    return events;
  }

  /** Returns normalized (0..1) coords of the primary active marble for live pet eye/head tracking! */
  getFocusMarbleNormalized(): { nx: number; ny: number } | null {
    if (this.marbles.length === 0) return null;
    let best = this.marbles[0];
    let bestScore = -Infinity;
    for (let i = 0; i < this.marbles.length; i++) {
      const m = this.marbles[i];
      const distHead = Math.hypot(m.x - this.headBumperX, m.y - this.headHaloTopY);
      const priority = (m.isGold || m.tailCrit ? 120 : 0) - distHead;
      if (priority > bestScore) {
        bestScore = priority;
        best = m;
      }
    }
    return {
      nx: Math.max(0, Math.min(1, best.x / Math.max(1, this.width))),
      ny: Math.max(0, Math.min(1, best.y / Math.max(1, this.height))),
    };
  }

  /** True when at least one peg still has an active delayed Prism Echo waiting to fire. */
  hasPendingPrismEcho(): boolean {
    for (let i = 0; i < this.pegs.length; i++) {
      if (this.pegs[i].echoTimer > 0) return true;
    }
    return false;
  }

  private triggerPrismEcho(peg: PachinkoPeg, events: PachinkoSimEvent[] | null): void {
    peg.echoTimer = 0;
    const echoLv = this.getRelicLevel('prism_echo');
    const ownerId = peg.echoOwnerId;
    const owner =
      ownerId !== undefined
        ? this.marbles.find((m) => m.id === ownerId) ?? null
        : null;
    peg.echoOwnerId = undefined;
    if (echoLv <= 0) return;
    this.advanceCombo(events);
    const pts = this.addRunScore(25 * echoLv * this.getComboMultiplier(), owner, ownerId);
    this.addFloatingText(peg.x, peg.y - 12, `💎 +${formatPachinkoScore(pts, this.locale)}`, '#93c5fd', 0.9);
    this.addShockwave(peg.x, peg.y, 24, '#60a5fa');
  }

  /** Immediately settles any pending Prism Echoes so abrupt run exits/resets never drop earned points. */
  settlePendingEchoes(): void {
    for (let i = 0; i < this.pegs.length; i++) {
      const peg = this.pegs[i];
      if (peg.echoTimer > 0) {
        this.triggerPrismEcho(peg, null);
      }
    }
  }

  /** True when zero animations/marbles/FX are active (enables true 0-FPS companion idle sleep). */
  isVisuallyIdle(): boolean {
    return (
      this.marbles.length === 0 &&
      !this.hasPendingPrismEcho() &&
      this.particles.length === 0 &&
      this.floatingTexts.length === 0 &&
      this.lightningArcs.length === 0 &&
      this.shockwaves.length === 0 &&
      this.keyRipples.length === 0 &&
      this.headBumperBounce <= 0 &&
      this.leftFlipperSwing <= 0 &&
      this.rightFlipperSwing <= 0 &&
      this.tailWhipArcLife <= 0 &&
      this.shakeTimer <= 0 &&
      this.catcherFlash <= 0 &&
      this.gateFlash <= 0 &&
      this.chest.flash <= 0 &&
      this.feverTimer <= 0
    );
  }

  /** Auto-picks the best relic in Companion mode so players get builds without blocking popups! */
  private autoPickCompanionRelic(): { id: PachinkoRelicId; level: number } | null {
    const canAddNew = this.activeRelics.size < MAX_ACTIVE_RELICS;
    const eligible = PACHINKO_RELICS.filter((r) => {
      const lv = this.getRelicLevel(r.id);
      return lv < 3 && (lv > 0 || canAddNew);
    });
    if (eligible.length === 0) return null;
    const spec = eligible[Math.floor(this.rng() * eligible.length)];
    const nextLv = Math.min(3, this.getRelicLevel(spec.id) + 1);
    this.activeRelics.set(spec.id, nextLv);
    const hyperLv = this.getRelicLevel('hyper_bumper');
    this.headBumperR = Math.round(Math.min(this.width, this.height) * (hyperLv > 0 ? 0.125 + hyperLv * 0.01 : 0.11));
    this.headBumperY = this.headHaloTopY + this.headBumperR;
    if (spec.id === 'midas_touch') {
      this.applyMidasToLiveBoard(3, true);
    }
    return { id: spec.id, level: nextLv };
  }

  getEligibleDraftRelics(): PachinkoRelicSpec[] {
    const canAddNew = this.activeRelics.size < MAX_ACTIVE_RELICS;
    return PACHINKO_RELICS.filter((r) => {
      const lv = this.getRelicLevel(r.id);
      if (lv >= 3) return false;
      return lv > 0 || canAddNew;
    });
  }

  openDraft(): boolean {
    const eligible = this.getEligibleDraftRelics();
    if (eligible.length === 0) {
      this.draftOptions = [];
      return false;
    }
    const picks: PachinkoDraftOption[] = [];
    const bag = eligible.slice();
    while (picks.length < 3 && bag.length > 0) {
      const idx = Math.floor(this.rng() * bag.length);
      const spec = bag.splice(idx, 1)[0];
      picks.push({ spec, nextLevel: Math.min(3, this.getRelicLevel(spec.id) + 1) });
    }
    this.draftOptions = picks;
    this.phase = 'draft';
    return true;
  }

  chooseDraftRelic(relicId: PachinkoRelicId): boolean {
    if (this.phase !== 'draft') return false;
    const chosen = this.draftOptions.find((o) => o.spec.id === relicId);
    if (!chosen) return false;
    const currentLv = this.getRelicLevel(relicId);
    if (currentLv >= 3 || (currentLv === 0 && this.activeRelics.size >= MAX_ACTIVE_RELICS)) {
      return false;
    }
    const nextLv = Math.min(3, currentLv + 1);
    this.activeRelics.set(relicId, nextLv);
    this.draftOptions = [];
    const hyperLv = this.getRelicLevel('hyper_bumper');
    this.headBumperR = Math.round(Math.min(this.width, this.height) * (hyperLv > 0 ? 0.125 + hyperLv * 0.01 : 0.11));
    this.headBumperY = this.headHaloTopY + this.headBumperR;

    if (this.pendingBoardId) {
      const nextB = this.pendingBoardId;
      this.pendingBoardId = null;
      this.pendingBoardClear = false;
      this.rebuildBoard(nextB);
    } else if (this.pendingBoardClear || this.countRemainingGoldPegs() === 0) {
      this.pendingBoardClear = false;
      this.rebuildBoard(this.boardId);
    } else if (relicId === 'midas_touch') {
      // Immediately transmute 4 live pegs so Midas Touch pays off on the very next shot!
      this.applyMidasToLiveBoard(4, true);
    }
    this.phase = this.marblesLeft > 0 ? 'aiming' : 'round_over';
    return true;
  }

  countTotalGoldPegs(): number {
    let n = 0;
    for (let i = 0; i < this.pegs.length; i++) {
      if (this.pegs[i].kind === 'gold') n += 1;
    }
    return n;
  }

  countRemainingGoldPegs(): number {
    let n = 0;
    for (let i = 0; i < this.pegs.length; i++) {
      if (this.pegs[i].kind === 'gold' && !this.pegs[i].hit) n += 1;
    }
    return n;
  }

  countRemainingActivePegs(): number {
    let n = 0;
    for (let i = 0; i < this.pegs.length; i++) {
      const p = this.pegs[i];
      if (p.kind !== 'bumper' && !p.hit) n += 1;
    }
    return n;
  }

  private getComboMultiplier(): number {
    const surgeLv = this.getRelicLevel('combo_surge');
    const step = surgeLv > 0 ? 3 : 4;
    const maxMult = surgeLv > 0 ? 4 + surgeLv : 4;
    const base = Math.min(maxMult, 1 + Math.floor(this.combo / step));
    return this.feverTimer > 0 ? base * 2 : base;
  }

  public resetCombo(): void {
    this.combo = 0;
    this.feverTriggeredInChain = false;
  }

  private advanceCombo(events: PachinkoSimEvent[] | null): void {
    this.combo += 1;
    if (this.combo > this.bestRunCombo) this.bestRunCombo = this.combo;
    const surgeLv = this.getRelicLevel('combo_surge');
    const feverThreshold = Math.max(5, FEVER_COMBO_THRESHOLD - surgeLv);
    if (events && !this.feverTriggeredInChain && this.combo >= feverThreshold) {
      this.feverTriggeredInChain = true;
      this.feverTimer = Math.max(this.feverTimer, 5.2 + surgeLv * 1.2);
      this.addFloatingText(this.width * 0.5, this.headHaloTopY - 6, this.labels.fever, '#fb923c', 1.22);
      events.push({ type: 'fever_start', combo: this.combo });
    }
  }

  private spawnParticles(x: number, y: number, color: string, count: number): void {
    const maxTotal = 64;
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= maxTotal) this.particles.shift();
      const ang = this.rng() * Math.PI * 2;
      const spd = 55 + this.rng() * 140;
      this.particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 30,
        r: 2 + this.rng() * 2.2,
        color,
        life: 0.4 + this.rng() * 0.25,
        maxLife: 0.65,
      });
    }
  }

  /** Anti-overlap floating text spawner shared by sim events and overlay callouts! */
  public pushFloatingText(
    x: number,
    y: number,
    text: string,
    color: string,
    scale = 1,
    life = 0.88,
  ): void {
    this.addFloatingText(x, y, text, color, scale, life);
  }

  private addFloatingText(
    x: number,
    y: number,
    text: string,
    color: string,
    scale = 1,
    life = 0.82,
  ): void {
    if (this.floatingTexts.length > 16) this.floatingTexts.shift();
    const minY = 48;
    const maxY = this.height - 72;
    let fy = Math.max(minY, Math.min(maxY, y));
    let fx = Math.max(76, Math.min(this.width - 76, x));
    // Keep top-band announcements cleanly below the left/right HUD pills
    if (fy < 58) {
      fx = Math.max(106, Math.min(this.width - 106, fx));
    }
    // Anti-overlap cascade: try shifting downward first when near top band, else upward, else horizontal offset
    for (let pass = 0; pass < 6; pass++) {
      let collided = false;
      for (let i = 0; i < this.floatingTexts.length; i++) {
        const ft = this.floatingTexts[i];
        if (Math.abs(ft.x - fx) < 88 && Math.abs(ft.y - fy) < 19) {
          collided = true;
          break;
        }
      }
      if (!collided) break;
      if (fy <= 62) {
        fy = Math.min(maxY, fy + 20);
      } else if (fy - 20 >= minY) {
        fy -= 20;
      } else {
        fy = Math.min(maxY, fy + 20);
        fx = Math.max(82, Math.min(this.width - 82, fx + (pass % 2 === 0 ? 44 : -44)));
      }
    }
    this.floatingTexts.push({
      x: fx,
      y: fy,
      vy: -32,
      text,
      color,
      scale,
      life,
      maxLife: life,
    });
  }

  private addShockwave(x: number, y: number, maxR: number, color: string): void {
    if (this.shockwaves.length > 10) this.shockwaves.shift();
    this.shockwaves.push({ x, y, r: 8, maxR, color, life: 0.32, maxLife: 0.32 });
  }

  private scorePegHit(
    peg: PachinkoPeg,
    marble: PachinkoMarble | null,
    events: PachinkoSimEvent[],
    bonusFactor = 1,
    allowTwinChain = true,
    allowChainBolt = true,
  ): void {
    peg.flash = 1;
    if (peg.kind !== 'bumper' && !peg.hit) {
      peg.hit = true;
      peg.hitAge = 0;
      this.pegsHitInRun += 1;
      const echoLv = this.getRelicLevel('prism_echo');
      if (echoLv > 0) {
        peg.echoTimer = 0.25;
        peg.echoOwnerId = marble?.id;
      }
    }

    this.advanceCombo(events);

    const basePts = peg.kind === 'gold' ? 90 : peg.kind === 'bumper' ? 35 : 20;
    const goldBallMult = marble?.isGold ? 2 : 1;
    const gateMult = marble?.gateBoosted ? 2 : 1;
    const tailMult = marble?.tailCrit ? 2 : 1;
    const mult = this.getComboMultiplier();
    const pts = this.addRunScore(Math.round(basePts * mult * goldBallMult * gateMult * tailMult * bonusFactor), marble);

    const color = peg.kind === 'gold' ? '#fde047' : peg.kind === 'bumper' ? '#f472b6' : '#7dd3fc';
    this.spawnParticles(peg.x, peg.y, color, peg.kind === 'gold' ? 11 : 5);
    const ptsText = formatPachinkoScore(pts, this.locale);
    this.addFloatingText(
      peg.x,
      peg.y - 10,
      mult > 1 ? `+${ptsText} ×${mult}` : `+${ptsText}`,
      color,
      peg.kind === 'gold' ? 1.12 : 0.94,
    );

    if (peg.kind === 'gold') {
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.024);
      this.addShockwave(peg.x, peg.y, 40, '#fde047');
      events.push({ type: 'gold_hit', combo: this.combo, points: pts, x: peg.x, y: peg.y });
    } else if (peg.kind === 'bumper') {
      this.addShockwave(peg.x, peg.y, 32, '#f472b6');
      events.push({ type: 'bumper_hit', combo: this.combo, points: pts, x: peg.x, y: peg.y });
    } else {
      events.push({ type: 'peg_hit', combo: this.combo, points: pts, x: peg.x, y: peg.y });
    }

    // Constellation board signature mechanic: paired Twin-Star chain detonation!
    if (allowTwinChain && peg.pairId !== undefined) {
      const twin = this.pegs.find((p) => p.id !== peg.id && p.pairId === peg.pairId && !p.hit);
      if (twin) {
        this.lightningArcs.push({
          x1: peg.x,
          y1: peg.y,
          x2: twin.x,
          y2: twin.y,
          color: '#fde047',
          life: 0.3,
          maxLife: 0.3,
        });
        this.addFloatingText(twin.x, twin.y - 16, this.labels.twinLink, '#fde047', 1.0);
        this.scorePegHit(twin, marble, events, 1.25, false, false);
        events.push({ type: 'lightning', combo: this.combo, x: twin.x, y: twin.y });
      }
    }

    // Chain Bolt relic: every 3rd hit zaps nearby unhit pegs!
    const boltLv = this.getRelicLevel('chain_bolt');
    if (allowChainBolt && boltLv > 0 && marble && marble.hitCount > 0 && marble.hitCount % 3 === 0) {
      const targets = this.pegs
        .filter((p) => p.id !== peg.id && p.kind !== 'bumper' && !p.hit)
        .sort((a, b) => Math.hypot(a.x - peg.x, a.y - peg.y) - Math.hypot(b.x - peg.x, b.y - peg.y))
        .slice(0, boltLv + 1);
      for (let i = 0; i < targets.length; i++) {
        const t = targets[i];
        this.lightningArcs.push({
          x1: peg.x,
          y1: peg.y,
          x2: t.x,
          y2: t.y,
          color: '#38bdf8',
          life: 0.24,
          maxLife: 0.24,
        });
        this.scorePegHit(t, marble, events, 1.35, false, false);
      }
      if (targets.length > 0) {
        events.push({ type: 'lightning', combo: this.combo, x: peg.x, y: peg.y });
      }
    }
  }

  step(rawDt: number): PachinkoSimEvent[] {
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    const events: PachinkoSimEvent[] = [];

    this.animPhase = (this.animPhase + dt * 2.8) % (Math.PI * 2);
    if (!this.chest.cracked) {
      this.chestPhase = (this.chestPhase + dt * 0.72) % (Math.PI * 2);
      this.chest.x = this.width * (0.5 + 0.16 * Math.cos(this.chestPhase));
    }
    if (this.headBumperBounce > 0) this.headBumperBounce = Math.max(0, this.headBumperBounce - dt * 4.5);
    if (this.headBumperCooldown > 0) this.headBumperCooldown = Math.max(0, this.headBumperCooldown - dt);
    if (this.headApproachCooldown > 0) this.headApproachCooldown = Math.max(0, this.headApproachCooldown - dt);
    if (this.leftFlipperSwing > 0) this.leftFlipperSwing = Math.max(0, this.leftFlipperSwing - dt * 5.2);
    if (this.rightFlipperSwing > 0) this.rightFlipperSwing = Math.max(0, this.rightFlipperSwing - dt * 5.2);
    if (this.leftFlipperCooldown > 0) this.leftFlipperCooldown = Math.max(0, this.leftFlipperCooldown - dt);
    if (this.rightFlipperCooldown > 0) this.rightFlipperCooldown = Math.max(0, this.rightFlipperCooldown - dt);
    if (this.tailWhipCooldown > 0) this.tailWhipCooldown = Math.max(0, this.tailWhipCooldown - dt);
    if (this.tailWhipArcLife > 0) this.tailWhipArcLife = Math.max(0, this.tailWhipArcLife - dt);
    if (this.typingFeverCooldown > 0) this.typingFeverCooldown = Math.max(0, this.typingFeverCooldown - dt);
    if (this.typingHeat > 0) this.typingHeat = Math.max(0, this.typingHeat - dt * 0.22);
    if (this.typingHeat <= 0.01 && this.typingCps > 0) {
      this.typingCps = Math.max(0, this.typingCps - dt * 2.5);
    }
    if (this.chest.flash > 0) this.chest.flash = Math.max(0, this.chest.flash - dt * 3.5);
    if (this.chest.hitCooldown > 0) this.chest.hitCooldown = Math.max(0, this.chest.hitCooldown - dt);
    if (this.catcherFlash > 0) this.catcherFlash = Math.max(0, this.catcherFlash - dt * 2.6);
    if (this.gateFlash > 0) this.gateFlash = Math.max(0, this.gateFlash - dt * 2.4);
    if (this.feverTimer > 0) this.feverTimer = Math.max(0, this.feverTimer - dt);
    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);

    // Move bottom free-ball catcher smoothly left <-> right (widens +25% during Fever!)
    const effCatchW = this.feverTimer > 0 ? Math.round(this.catcherW * 1.25) : this.catcherW;
    const catchMinX = effCatchW * 0.5 + 22;
    const catchMaxX = this.width - effCatchW * 0.5 - 22;
    const catchSpeed = this.feverTimer > 0 ? 112 : 84;
    this.catcherX += this.catcherDir * catchSpeed * dt;
    if (this.catcherX >= catchMaxX) {
      this.catcherX = catchMaxX;
      this.catcherDir = -1;
    } else if (this.catcherX <= catchMinX) {
      this.catcherX = catchMinX;
      this.catcherDir = 1;
    }

    // Update FX
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.vy += 260 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y += ft.vy * dt;
      ft.vy *= 0.96;
      ft.life -= dt;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
    for (let i = this.lightningArcs.length - 1; i >= 0; i--) {
      this.lightningArcs[i].life -= dt;
      if (this.lightningArcs[i].life <= 0) this.lightningArcs.splice(i, 1);
    }
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.life -= dt;
      const t = 1 - Math.max(0, sw.life / sw.maxLife);
      sw.r = 8 + (sw.maxR - 8) * t;
      if (sw.life <= 0) this.shockwaves.splice(i, 1);
    }
    for (let i = this.keyRipples.length - 1; i >= 0; i--) {
      const kr = this.keyRipples[i];
      kr.life -= dt;
      const t = 1 - Math.max(0, kr.life / kr.maxLife);
      kr.r = 5 + (kr.maxR - 5) * t;
      if (kr.life <= 0) this.keyRipples.splice(i, 1);
    }

    // Update pegs (Cascade board animated vertical wave + Prism Echo)
    for (let i = 0; i < this.pegs.length; i++) {
      const peg = this.pegs[i];
      peg.pulsePhase = (peg.pulsePhase + dt * (peg.waveSpeed ?? 2.2)) % (Math.PI * 2);
      if (peg.waveAmp && !peg.hit) {
        peg.y = peg.baseY + Math.sin(peg.pulsePhase) * peg.waveAmp;
      }
      if (peg.flash > 0) peg.flash = Math.max(0, peg.flash - dt * 3.4);
      if (peg.hit) peg.hitAge += dt;
      if (this.phase !== 'round_over' && peg.echoTimer > 0) {
        peg.echoTimer -= dt;
        if (peg.echoTimer <= 0) {
          this.triggerPrismEcho(peg, events);
        }
      }
    }

    if (this.phase !== 'playing') return events;
    if (this.hitstopTimer > 0) {
      this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
      return events;
    }

    const subDt = dt / SUB_STEPS;
    const magnetLv = this.getRelicLevel('magnet_pull');
    const splitLv = this.getRelicLevel('head_split');
    const hyperLv = this.getRelicLevel('hyper_bumper');
    const portalLv = this.getRelicLevel('portal_loop');

    for (let s = 0; s < SUB_STEPS; s++) {
      for (let mIdx = this.marbles.length - 1; mIdx >= 0; mIdx--) {
        const m = this.marbles[mIdx];
        const prevY = m.y;
        m.vy += GRAVITY * subDt;

        // Gravity Magnet relic gently curves falling marbles toward Gold pegs
        if (magnetLv > 0 && m.vy > 20) {
          let bestPeg: PachinkoPeg | null = null;
          let bestDist = 118 + magnetLv * 25;
          for (let i = 0; i < this.pegs.length; i++) {
            const p = this.pegs[i];
            if (p.hit || p.kind === 'bumper') continue;
            const d = Math.hypot(p.x - m.x, p.y - m.y);
            const effD = p.kind === 'gold' ? d * 0.65 : d;
            if (effD < bestDist) {
              bestDist = effD;
              bestPeg = p;
            }
          }
          if (bestPeg) {
            const dx = bestPeg.x - m.x;
            const dy = bestPeg.y - m.y;
            const dist = Math.max(12, Math.hypot(dx, dy));
            const pull = (165 + magnetLv * 75) * subDt;
            m.vx += (dx / dist) * pull;
            m.vy += (dy / dist) * pull;
          }
        }

        const spd = Math.hypot(m.vx, m.vy);
        if (spd > MAX_SPEED) {
          const k = MAX_SPEED / spd;
          m.vx *= k;
          m.vy *= k;
        }
        m.x += m.vx * subDt;
        m.y += m.vy * subDt;

        // Crown Vault signature mechanic: passing through top x2 Golden Gate supercharges marble!
        if (
          this.boardId === 'crown_vault' &&
          !m.gateBoosted &&
          prevY <= this.gateY &&
          m.y >= this.gateY &&
          m.x >= this.gateLeftX &&
          m.x <= this.gateRightX
        ) {
          m.gateBoosted = true;
          this.gateFlash = 1;
          this.spawnParticles(m.x, this.gateY, '#fde047', 10);
          this.addFloatingText(m.x, this.gateY + 14, this.labels.gateBoost, '#fde047', 1.05);
          events.push({ type: 'gate_boost', x: m.x, y: this.gateY });
        }

        // Side & top walls
        if (m.x - m.r < 10) {
          m.x = 10 + m.r;
          m.vx = Math.abs(m.vx) * 0.86;
        } else if (m.x + m.r > this.width - 10) {
          m.x = this.width - 10 - m.r;
          m.vx = -Math.abs(m.vx) * 0.86;
        }
        if (m.y - m.r < 24) {
          m.y = 24 + m.r;
          m.vy = Math.abs(m.vy) * 0.78;
        }

        // Anti-stall nudge
        if (spd < 38) {
          m.stallTime += subDt;
          if (m.stallTime > 0.7) {
            m.vx += (this.rng() < 0.5 ? -1 : 1) * 145;
            m.vy -= 120;
            m.stallTime = 0;
          }
        } else {
          m.stallTime = 0;
        }

        // Starlight Crystal Chest collision (upper-center bonus pinata -> drops Cat Treat + Gold Marble!)
        if (!this.chest.cracked) {
          const cdx = m.x - this.chest.x;
          const cdy = m.y - this.chest.y;
          const cDist = Math.hypot(cdx, cdy);
          const cMin = m.r + this.chest.r;
          if (cDist < cMin && cDist > 0.001) {
            const nx = cdx / cDist;
            const ny = cdy / cDist;
            m.x = this.chest.x + nx * (cMin + 0.8);
            m.y = this.chest.y + ny * (cMin + 0.8);
            const dot = m.vx * nx + m.vy * ny;
            if (dot < 0) {
              m.vx = (m.vx - 2 * dot * nx) * 1.06 + (nx >= 0 ? 55 : -55);
              m.vy = (m.vy - 2 * dot * ny) * 1.06;
            }
            if (this.chest.hitCooldown <= 0) {
              this.chest.hitCooldown = 0.14;
              this.chest.flash = 1;
              const dmg = m.isGold || m.tailCrit || m.gateBoosted ? 2 : 1;
              this.chest.hp = Math.max(0, this.chest.hp - dmg);
              this.advanceCombo(events);
              if (this.chest.hp <= 0) {
                this.chest.cracked = true;
                const cPts = this.addRunScore(260 * this.getComboMultiplier(), m);
                this.hitstopTimer = Math.max(this.hitstopTimer, 0.045);
                this.shakeTimer = Math.max(this.shakeTimer, 0.18);
                this.shakeAmp = Math.max(this.shakeAmp, 3.6);
                this.spawnParticles(this.chest.x, this.chest.y, '#fde047', 16);
                this.addShockwave(this.chest.x, this.chest.y, 64, '#fde047');
                this.addFloatingText(
                  this.chest.x,
                  this.chest.y - 6,
                  `${this.labels.chestCrack} +${formatPachinkoScore(cPts, this.locale)}`,
                  '#fde047',
                  1.16,
                );
                events.push({ type: 'chest_cracked', points: cPts, combo: this.combo, x: this.chest.x, y: this.chest.y });
              } else {
                const hPts = this.addRunScore(65 * this.getComboMultiplier(), m);
                this.spawnParticles(this.chest.x, this.chest.y, '#c4b5fd', 7);
                this.addShockwave(this.chest.x, this.chest.y, 32, '#c4b5fd');
                this.addFloatingText(
                  this.chest.x,
                  this.chest.y - 8,
                  `+${formatPachinkoScore(hPts, this.locale)}`,
                  '#e9d5ff',
                  0.98,
                );
                events.push({ type: 'chest_hit', points: hPts, combo: this.combo, x: this.chest.x, y: this.chest.y });
              }
            }
          }
        }

        // Pet Head-Bonk anticipation (eyes widen curiously right before orb hits crown halo!)
        const hdx = m.x - this.headBumperX;
        const hdy = m.y - this.headBumperY;
        const hDist = Math.hypot(hdx, hdy);
        const hMin = m.r + this.headBumperR;
        if (
          this.headApproachCooldown <= 0 &&
          m.vy > 45 &&
          hDist > hMin &&
          hDist < hMin + 42 &&
          hdy < -this.headBumperR * 0.35 &&
          Math.abs(hdx) < this.headBumperR * 0.9
        ) {
          this.headApproachCooldown = 1.25;
          events.push({ type: 'head_approach', x: m.x, y: m.y });
        }
        if (hDist < hMin && hDist > 0.001 && hdy < -this.headBumperR * 0.32 && Math.abs(hdx) <= this.headBumperR * 0.85) {
          const nx = hdx / hDist;
          const ny = hdy / hDist;
          m.x = this.headBumperX + nx * (hMin + 1);
          m.y = this.headBumperY + ny * (hMin + 1);
          const dot = m.vx * nx + m.vy * ny;
          const boost = hyperLv > 0 ? 1.24 + hyperLv * 0.06 : 1.14;
          if (dot < 0) {
            m.vx = (m.vx - 2 * dot * nx) * boost;
            m.vy = Math.min(-245, (m.vy - 2 * dot * ny) * boost);
          } else {
            m.vy = Math.min(m.vy, -245);
          }
          // Give gentle outward deflection so straight-down shots rebound dramatically into the side arches!
          if (Math.abs(m.vx) < 75) {
            m.vx += (this.rng() < 0.5 ? -1 : 1) * 135;
          }

          if (this.headBumperCooldown <= 0) {
            this.headBumperBounce = 1;
            this.headBumperCooldown = 0.16;
            this.hitstopTimer = Math.max(this.hitstopTimer, 0.026);
            this.shakeTimer = 0.14;
            this.shakeAmp = 3.2;
            this.advanceCombo(events);
            const bonkPts = this.addRunScore(Math.round((hyperLv > 0 ? 115 + hyperLv * 45 : 80) * this.getComboMultiplier()), m);
            this.spawnParticles(m.x, m.y, '#fde047', 12);
            this.addShockwave(this.headBumperX, this.headHaloTopY + 4, 42, '#fde047');
            this.addFloatingText(
              this.headBumperX,
              this.headHaloTopY - 10,
              `${this.labels.headBonk} +${formatPachinkoScore(bonkPts, this.locale)}`,
              '#fde047',
              1.12,
            );
            events.push({ type: 'head_bonk', combo: this.combo, points: bonkPts, x: m.x, y: m.y });

            if (hyperLv > 0) {
              const reach = this.headBumperR + 82 + hyperLv * 20;
              for (let i = 0; i < this.pegs.length; i++) {
                const p = this.pegs[i];
                if (!p.hit && p.kind !== 'bumper' && Math.hypot(p.x - this.headBumperX, p.y - this.headHaloTopY) <= reach) {
                  this.scorePegHit(p, m, events, 1.2, true, false);
                }
              }
            }

            if (splitLv > 0 && !m.isSplit && !this.pendingBoardClear && !this.pendingBoardId && this.marbles.length < 4 + splitLv) {
              m.isSplit = true;
              this.marbles.push({
                id: this.nextEntityId++,
                x: m.x + (m.vx >= 0 ? -10 : 10),
                y: m.y - 4,
                vx: -m.vx * 0.92 + (this.rng() - 0.5) * 65,
                vy: Math.min(-260, m.vy * 1.04),
                r: Math.max(6, m.r - 0.8),
                isGold: m.isGold,
                gateBoosted: m.gateBoosted,
                tailCrit: m.tailCrit,
                fromTyping: m.fromTyping,
                isSplit: true,
                portalUses: 0,
                hitCount: 0,
                stallTime: 0,
                flightScore: 0,
                trail: [],
              });
              this.addFloatingText(m.x, m.y - 20, this.labels.split, '#f472b6', 1.05);
              events.push({ type: 'split', x: m.x, y: m.y });
            }
          }
        }

        // Peg collisions
        for (let pIdx = 0; pIdx < this.pegs.length; pIdx++) {
          const peg = this.pegs[pIdx];
          if (peg.hit && peg.hitAge > 0.22) continue;
          const dx = m.x - peg.x;
          const dy = m.y - peg.y;
          const dist = Math.hypot(dx, dy);
          const minDist = m.r + peg.r;
          if (dist < minDist && dist > 0.0001) {
            const nx = dx / dist;
            const ny = dy / dist;
            m.x = peg.x + nx * (minDist + 0.5);
            m.y = peg.y + ny * (minDist + 0.5);
            const dot = m.vx * nx + m.vy * ny;
            const bounce = peg.kind === 'bumper' ? 1.18 : 0.84;
            if (dot < 0) {
              m.vx = (m.vx - 2 * dot * nx) * bounce + (this.rng() - 0.5) * 14;
              m.vy = (m.vy - 2 * dot * ny) * bounce;
            }
            if (!peg.hit || peg.kind === 'bumper') {
              m.hitCount += 1;
              this.scorePegHit(peg, m, events);
            }
          }
        }

        // Bottom moving free-ball catcher (widens +25% in Fever!)
        const activeCatchW = this.feverTimer > 0 ? this.catcherW * 1.25 : this.catcherW;
        if (
          m.vy > 0 &&
          m.y + m.r >= this.catcherY - 6 &&
          m.y - m.r <= this.catcherY + 10 &&
          Math.abs(m.x - this.catcherX) <= activeCatchW * 0.52
        ) {
          this.marblesLeft += 1;
          this.catcherFlash = 1;
          const catchPts = this.addRunScore(120 * this.getComboMultiplier(), m);
          this.spawnParticles(m.x, this.catcherY, '#34d399', 14);
          this.addShockwave(this.catcherX, this.catcherY, 48, '#34d399');
          this.addFloatingText(
            this.catcherX,
            this.catcherY - 18,
            `${this.labels.freeBall} +${formatPachinkoScore(catchPts, this.locale)}`,
            '#34d399',
            1.12,
          );
          events.push({ type: 'free_ball', points: catchPts, x: this.catcherX, y: this.catcherY });
          this.marbles.splice(mIdx, 1);
          continue;
        }

        // Bottom out-of-bounds
        if (m.y - m.r > this.height - 14) {
          const inCorner = m.x < this.width * 0.22 || m.x > this.width * 0.78;
          if (inCorner) {
            const bonus = this.addRunScore(Math.max(60, Math.round(m.flightScore * 0.25)), m);
            this.addFloatingText(
              m.x,
              this.height - 44,
              `${this.labels.cornerBonus} +${formatPachinkoScore(bonus, this.locale)}`,
              '#c084fc',
              0.98,
            );
            events.push({ type: 'bucket_bonus', points: bonus, x: m.x, y: this.height - 44 });
          }

          if (portalLv > 0 && m.portalUses < portalLv && !this.pendingBoardClear && !this.pendingBoardId) {
            m.portalUses += 1;
            m.y = this.launchOriginY + 12;
            m.x = Math.max(44, Math.min(this.width - 44, this.width - m.x));
            m.vy = 185;
            m.vx = (this.rng() - 0.5) * 165;
            m.trail = [];
            const portalPts = this.addRunScore(35 * portalLv * this.getComboMultiplier(), m);
            this.addShockwave(m.x, m.y, 32, '#2dd4bf');
            this.addFloatingText(
              m.x,
              m.y + 18,
              `${this.labels.portal} ${m.portalUses}/${portalLv} +${formatPachinkoScore(portalPts, this.locale)}`,
              '#2dd4bf',
              1.0,
            );
            events.push({ type: 'portal', points: portalPts, x: m.x, y: m.y });
          } else {
            if (!inCorner && this.playMode === 'manual' && m.hitCount <= 1 && this.marbles.length === 1) {
              events.push({ type: 'gutter_miss', x: m.x, y: this.height - 20 });
            }
            this.marbles.splice(mIdx, 1);
          }
        }
      }
    }

    for (let i = 0; i < this.marbles.length; i++) {
      const m = this.marbles[i];
      m.trail.push({ x: m.x, y: m.y });
      if (m.trail.length > 10) m.trail.shift();
    }

    // Peggle-style Aurora Clear: clearing ALL Gold Star Pegs detonates remaining pegs in fireworks!
    if (this.goldTotalInBoard > 0 && this.countRemainingGoldPegs() === 0 && !this.pendingBoardClear) {
      this.pendingBoardClear = true;
      this.boardsClearedInRun += 1;
      this.hitstopTimer = Math.max(this.hitstopTimer, 0.08);
      this.shakeTimer = 0.22;
      this.shakeAmp = 4.2;
      // Cascade-pop remaining normal pegs for bonus fireworks!
      let bonusCascade = 0;
      for (let i = 0; i < this.pegs.length; i++) {
        const p = this.pegs[i];
        if (!p.hit && p.kind === 'normal') {
          p.hit = true;
          p.hitAge = 0;
          p.flash = 1;
          bonusCascade += 30;
          this.spawnParticles(p.x, p.y, '#7dd3fc', 4);
        }
      }
      const clearPts = this.addRunScore(500 * this.boardsClearedInRun + bonusCascade);
      this.marblesLeft += 1;
      this.addShockwave(this.width * 0.5, this.height * 0.34, 150, '#fde047');
      this.addFloatingText(
        this.width * 0.5,
        this.height * 0.28,
        `${this.labels.boardClear} +${formatPachinkoScore(clearPts, this.locale)}`,
        '#fde047',
        1.24,
      );
      events.push({ type: 'board_clear', points: clearPts });
    }

    if (this.playMode === 'companion') {
      const liveMilestone = Math.floor(this.pegsHitInRun / 28);
      if (liveMilestone > this.companionPegMilestone) {
        this.companionPegMilestone = liveMilestone;
        const livePicked = this.autoPickCompanionRelic();
        if (livePicked) {
          events.push({ type: 'auto_relic', relicId: livePicked.id, relicLevel: livePicked.level });
        }
      }
    }

    if (this.marbles.length === 0) {
      if (this.hasPendingPrismEcho()) {
        return events;
      }
      this.flightScores.clear();
      if (this.playMode === 'manual' && this.ballScore > this.bestRunBallScore) {
        this.bestRunBallScore = this.ballScore;
      }
      if (this.playMode === 'companion') {
        this.ballScore = 0;
        // Companion mode NEVER interrupts the user with blocking modals!
        const hitMilestone = Math.floor(this.pegsHitInRun / 28);
        if (this.pendingBoardClear || hitMilestone > this.companionPegMilestone) {
          this.companionPegMilestone = hitMilestone;
          const picked = this.autoPickCompanionRelic();
          if (picked) {
            events.push({ type: 'auto_relic', relicId: picked.id, relicLevel: picked.level });
          }
        }
        if (this.pendingBoardId) {
          const nextB = this.pendingBoardId;
          this.pendingBoardId = null;
          this.pendingBoardClear = false;
          this.rebuildBoard(nextB);
        } else if (this.pendingBoardClear || this.countRemainingGoldPegs() === 0) {
          this.pendingBoardClear = false;
          this.rebuildBoard(this.boardId);
        }
        this.resetCombo();
        this.phase = 'aiming';
        return events;
      }
      const shouldDraft =
        this.marblesLeft > 0 &&
        (this.pendingBoardClear || this.ballsFiredInRun === 1 || this.ballsFiredInRun === 3);
      if (shouldDraft && this.openDraft()) {
        events.push({ type: 'draft_ready' });
      } else if (this.marblesLeft > 0) {
        if (this.pendingBoardId) {
          const nextB = this.pendingBoardId;
          this.pendingBoardId = null;
          this.pendingBoardClear = false;
          this.rebuildBoard(nextB);
        } else if (this.pendingBoardClear || this.countRemainingGoldPegs() === 0) {
          this.pendingBoardClear = false;
          this.rebuildBoard(this.boardId);
        }
        this.phase = 'aiming';
      } else {
        // Reset stale combo/fever cleanly so Round Over modal sits on a calm frame!
        this.resetCombo();
        this.feverTimer = 0;
        this.phase = 'round_over';
        events.push({ type: 'round_over', points: this.score, combo: this.bestRunCombo });
      }
    }

    return events;
  }
}

import {
  DEFAULT_FLOATING_LABELS,
  MARBLES_PER_RUN,
  MAX_ACTIVE_RELICS,
  PACHINKO_RELICS,
  type PachinkoBoardId,
  type PachinkoFloatingLabels,
  type PachinkoHeadwearTier,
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
  r: number;
  kind: PachinkoPegKind;
  hit: boolean;
  hitAge: number;
  flash: number;
  pulsePhase: number;
  echoTimer: number;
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
  isSplit: boolean;
  portalUsed: boolean;
  hitCount: number;
  stallTime: number;
  trail: Array<{ x: number; y: number }>;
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
    | 'lightning'
    | 'split'
    | 'portal'
    | 'fever_start'
    | 'free_ball'
    | 'bucket_bonus'
    | 'board_clear'
    | 'midas_burst'
    | 'gate_boost'
    | 'draft_ready'
    | 'round_over';
  combo?: number;
  points?: number;
  x?: number;
  y?: number;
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

  activeRelics: Map<PachinkoRelicId, number> = new Map();
  draftOptions: PachinkoDraftOption[] = [];

  score = 0;
  ballScore = 0;
  combo = 0;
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

  setLabels(next: Partial<PachinkoFloatingLabels>): void {
    this.labels = { ...DEFAULT_FLOATING_LABELS, ...next };
  }

  resize(width: number, height: number, headwearTier: PachinkoHeadwearTier, is3d = false): void {
    const w = Math.max(260, Math.round(width));
    const h = Math.max(280, Math.round(height));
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

    this.catcherY = h - 43;
    this.catcherW = Math.max(56, Math.round(w * 0.16));
    if (changed && this.pegs.length > 0 && this.marbles.length === 0) {
      this.rebuildBoard(this.boardId);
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
    this.score = 0;
    this.ballScore = 0;
    this.combo = 0;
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
    this.phase = this.marblesLeft > 0 ? 'aiming' : 'round_over';
    this.aimAngle = Math.PI * 0.5;
    this.rebuildBoard(boardId);
  }

  setBoard(boardId: PachinkoBoardId): void {
    if (this.marbles.length === 0) {
      this.pendingBoardId = null;
      this.rebuildBoard(boardId);
    } else {
      // Mid-flight board switch applies cleanly the moment current ball finishes!
      this.pendingBoardId = boardId;
    }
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
    this.combo = 0;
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
      isSplit: false,
      portalUsed: false,
      hitCount: 0,
      stallTime: 0,
      trail: [],
    });
    return true;
  }

  openDraft(): void {
    const pool = PACHINKO_RELICS.slice();
    const canAddNew = this.activeRelics.size < MAX_ACTIVE_RELICS;
    const eligible = pool.filter((r) => {
      const lv = this.getRelicLevel(r.id);
      if (lv >= 3) return false;
      return lv > 0 || canAddNew;
    });
    const source = eligible.length >= 3 ? eligible : pool;
    const picks: PachinkoDraftOption[] = [];
    const bag = source.slice();
    while (picks.length < 3 && bag.length > 0) {
      const idx = Math.floor(this.rng() * bag.length);
      const spec = bag.splice(idx, 1)[0];
      picks.push({ spec, nextLevel: Math.min(3, this.getRelicLevel(spec.id) + 1) });
    }
    this.draftOptions = picks;
    this.phase = 'draft';
  }

  chooseDraftRelic(relicId: PachinkoRelicId): boolean {
    if (this.phase !== 'draft') return false;
    const chosen = this.draftOptions.find((o) => o.spec.id === relicId);
    if (!chosen) return false;
    this.activeRelics.set(relicId, chosen.nextLevel);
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

  private addFloatingText(x: number, y: number, text: string, color: string, scale = 1): void {
    if (this.floatingTexts.length > 16) this.floatingTexts.shift();
    let fy = Math.max(44, Math.min(this.height - 62, y));
    const fx = Math.max(66, Math.min(this.width - 66, x));
    // Anti-overlap vertical stacking so rapid combo numbers stay crystal clear!
    for (let pass = 0; pass < 3; pass++) {
      let collided = false;
      for (let i = 0; i < this.floatingTexts.length; i++) {
        const ft = this.floatingTexts[i];
        if (Math.abs(ft.x - fx) < 46 && Math.abs(ft.y - fy) < 17) {
          fy = Math.max(42, fy - 17);
          collided = true;
          break;
        }
      }
      if (!collided) break;
    }
    this.floatingTexts.push({
      x: fx,
      y: fy,
      vy: -36,
      text,
      color,
      scale,
      life: 0.82,
      maxLife: 0.82,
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
  ): void {
    peg.flash = 1;
    if (peg.kind !== 'bumper' && !peg.hit) {
      peg.hit = true;
      peg.hitAge = 0;
      this.pegsHitInRun += 1;
      const echoLv = this.getRelicLevel('prism_echo');
      if (echoLv > 0) peg.echoTimer = 0.25;
    }

    this.combo += 1;
    if (this.combo > this.bestRunCombo) this.bestRunCombo = this.combo;

    const surgeLv = this.getRelicLevel('combo_surge');
    const feverThreshold = Math.max(5, FEVER_COMBO_THRESHOLD - surgeLv);
    if (this.combo === feverThreshold && this.feverTimer <= 0) {
      this.feverTimer = 5.2 + surgeLv * 1.2;
      this.addFloatingText(this.width * 0.5, this.headHaloTopY - 6, this.labels.fever, '#fb923c', 1.22);
      events.push({ type: 'fever_start', combo: this.combo });
    }

    const basePts = peg.kind === 'gold' ? 90 : peg.kind === 'bumper' ? 35 : 20;
    const goldBallMult = marble?.isGold ? 2 : 1;
    const gateMult = marble?.gateBoosted ? 2 : 1;
    const mult = this.getComboMultiplier();
    const pts = Math.round(basePts * mult * goldBallMult * gateMult * bonusFactor);
    this.score += pts;
    this.ballScore += pts;
    if (this.ballScore > this.bestRunBallScore) this.bestRunBallScore = this.ballScore;

    const color = peg.kind === 'gold' ? '#fde047' : peg.kind === 'bumper' ? '#f472b6' : '#7dd3fc';
    this.spawnParticles(peg.x, peg.y, color, peg.kind === 'gold' ? 11 : 5);
    this.addFloatingText(
      peg.x,
      peg.y - 10,
      mult > 1 ? `+${pts} ×${mult}` : `+${pts}`,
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
        this.scorePegHit(twin, marble, events, 1.25, false);
        events.push({ type: 'lightning', combo: this.combo, x: twin.x, y: twin.y });
      }
    }

    // Chain Bolt relic: every 3rd hit zaps nearby unhit pegs!
    const boltLv = this.getRelicLevel('chain_bolt');
    if (boltLv > 0 && marble && marble.hitCount > 0 && marble.hitCount % 3 === 0) {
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
        this.scorePegHit(t, null, events, 1.35, false);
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
    if (this.headBumperBounce > 0) this.headBumperBounce = Math.max(0, this.headBumperBounce - dt * 4.5);
    if (this.headBumperCooldown > 0) this.headBumperCooldown = Math.max(0, this.headBumperCooldown - dt);
    if (this.catcherFlash > 0) this.catcherFlash = Math.max(0, this.catcherFlash - dt * 2.6);
    if (this.gateFlash > 0) this.gateFlash = Math.max(0, this.gateFlash - dt * 2.4);
    if (this.feverTimer > 0) this.feverTimer = Math.max(0, this.feverTimer - dt);
    if (this.shakeTimer > 0) this.shakeTimer = Math.max(0, this.shakeTimer - dt);

    // Move bottom free-ball catcher smoothly left <-> right
    const catchMinX = this.catcherW * 0.5 + 22;
    const catchMaxX = this.width - this.catcherW * 0.5 - 22;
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

    // Update pegs (Cascade board animated vertical wave + Prism Echo)
    for (let i = 0; i < this.pegs.length; i++) {
      const peg = this.pegs[i];
      peg.pulsePhase = (peg.pulsePhase + dt * (peg.waveSpeed ?? 2.2)) % (Math.PI * 2);
      if (peg.waveAmp && !peg.hit) {
        peg.y = peg.baseY + Math.sin(peg.pulsePhase) * peg.waveAmp;
      }
      if (peg.flash > 0) peg.flash = Math.max(0, peg.flash - dt * 3.4);
      if (peg.hit) peg.hitAge += dt;
      if (peg.echoTimer > 0) {
        peg.echoTimer -= dt;
        if (peg.echoTimer <= 0) {
          const echoLv = this.getRelicLevel('prism_echo');
          const pts = 25 * echoLv * this.getComboMultiplier();
          this.score += pts;
          this.ballScore += pts;
          this.combo += 1;
          if (this.combo > this.bestRunCombo) this.bestRunCombo = this.combo;
          this.addFloatingText(peg.x, peg.y - 12, `💎 +${pts}`, '#93c5fd', 0.9);
          this.addShockwave(peg.x, peg.y, 24, '#60a5fa');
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

        // Pet Head-Bonk Starlight Halo collision (strictly UPPER crown arc above head!)
        const hdx = m.x - this.headBumperX;
        const hdy = m.y - this.headBumperY;
        const hDist = Math.hypot(hdx, hdy);
        const hMin = m.r + this.headBumperR;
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
            const bonkPts = Math.round((hyperLv > 0 ? 115 + hyperLv * 45 : 80) * this.getComboMultiplier());
            this.score += bonkPts;
            this.ballScore += bonkPts;
            this.combo += 1;
            if (this.combo > this.bestRunCombo) this.bestRunCombo = this.combo;
            this.spawnParticles(m.x, m.y, '#fde047', 12);
            this.addShockwave(this.headBumperX, this.headHaloTopY + 4, 42, '#fde047');
            this.addFloatingText(this.headBumperX, this.headHaloTopY - 10, `${this.labels.headBonk} +${bonkPts}`, '#fde047', 1.12);
            events.push({ type: 'head_bonk', combo: this.combo, points: bonkPts, x: m.x, y: m.y });

            if (hyperLv > 0) {
              const reach = this.headBumperR + 82 + hyperLv * 20;
              for (let i = 0; i < this.pegs.length; i++) {
                const p = this.pegs[i];
                if (!p.hit && p.kind !== 'bumper' && Math.hypot(p.x - this.headBumperX, p.y - this.headHaloTopY) <= reach) {
                  this.scorePegHit(p, m, events, 1.2);
                }
              }
            }

            if (splitLv > 0 && !m.isSplit && this.marbles.length < 4 + splitLv) {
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
                isSplit: true,
                portalUsed: m.portalUsed,
                hitCount: 0,
                stallTime: 0,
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

        // Bottom moving free-ball catcher
        if (
          m.vy > 0 &&
          m.y + m.r >= this.catcherY - 6 &&
          m.y - m.r <= this.catcherY + 10 &&
          Math.abs(m.x - this.catcherX) <= this.catcherW * 0.52
        ) {
          this.marblesLeft += 1;
          this.catcherFlash = 1;
          const catchPts = 120 * this.getComboMultiplier();
          this.score += catchPts;
          this.ballScore += catchPts;
          this.spawnParticles(m.x, this.catcherY, '#34d399', 14);
          this.addShockwave(this.catcherX, this.catcherY, 48, '#34d399');
          this.addFloatingText(this.catcherX, this.catcherY - 18, `${this.labels.freeBall} +${catchPts}`, '#34d399', 1.12);
          events.push({ type: 'free_ball', points: catchPts, x: this.catcherX, y: this.catcherY });
          this.marbles.splice(mIdx, 1);
          continue;
        }

        // Bottom out-of-bounds
        if (m.y - m.r > this.height - 14) {
          const inCorner = m.x < this.width * 0.22 || m.x > this.width * 0.78;
          if (inCorner) {
            const bonus = Math.max(60, Math.round(this.ballScore * 0.25));
            this.score += bonus;
            this.ballScore += bonus;
            this.addFloatingText(m.x, this.height - 44, `${this.labels.cornerBonus} +${bonus}`, '#c084fc', 0.98);
            events.push({ type: 'bucket_bonus', points: bonus, x: m.x, y: this.height - 44 });
          }

          if (portalLv > 0 && !m.portalUsed) {
            m.portalUsed = true;
            m.y = this.launchOriginY + 12;
            m.x = Math.max(44, Math.min(this.width - 44, this.width - m.x));
            m.vy = 185;
            m.vx = (this.rng() - 0.5) * 165;
            m.trail = [];
            this.addShockwave(m.x, m.y, 32, '#2dd4bf');
            this.addFloatingText(m.x, m.y + 18, this.labels.portal, '#2dd4bf', 1.0);
            events.push({ type: 'portal', x: m.x, y: m.y });
          } else {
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
      const clearPts = 500 * this.boardsClearedInRun + bonusCascade;
      this.score += clearPts;
      this.ballScore += clearPts;
      this.marblesLeft += 1;
      this.addShockwave(this.width * 0.5, this.height * 0.34, 150, '#fde047');
      this.addFloatingText(this.width * 0.5, this.height * 0.28, `${this.labels.boardClear} +${clearPts}`, '#fde047', 1.24);
      events.push({ type: 'board_clear', points: clearPts });
    }

    if (this.marbles.length === 0) {
      if (this.ballScore > this.bestRunBallScore) this.bestRunBallScore = this.ballScore;
      const shouldDraft =
        this.marblesLeft > 0 &&
        (this.pendingBoardClear || this.ballsFiredInRun === 1 || this.ballsFiredInRun === 3);
      if (shouldDraft) {
        this.openDraft();
        events.push({ type: 'draft_ready' });
      } else if (this.marblesLeft > 0) {
        if (this.pendingBoardId) {
          const nextB = this.pendingBoardId;
          this.pendingBoardId = null;
          this.pendingBoardClear = false;
          this.rebuildBoard(nextB);
        } else if (this.pendingBoardClear) {
          this.pendingBoardClear = false;
          this.rebuildBoard(this.boardId);
        }
        this.phase = 'aiming';
      } else {
        // Reset stale combo/fever cleanly so Round Over modal sits on a calm frame!
        this.combo = 0;
        this.feverTimer = 0;
        this.phase = 'round_over';
        events.push({ type: 'round_over', points: this.score, combo: this.bestRunCombo });
      }
    }

    return events;
  }
}

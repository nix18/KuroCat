import { getActiveLocale, t } from './i18n';
import { PachinkoAudio } from './pachinkoAudio';
import { PachinkoSimulation, type PachinkoSimEvent } from './pachinkoPhysics';
import {
  KEYS_PER_COMPANION_LAUNCH,
  MARBLES_PER_RUN,
  MAX_CHARGED_GOLD_MARBLES,
  PACHINKO_BOARDS,
  PACHINKO_RELICS,
  PACHINKO_THEMES,
  addPachinkoScore,
  buildPachinkoSnapshot,
  computeStarOrbitTier,
  computeUnlockedThemes,
  formatPachinkoScore,
  resolvePaletteForTheme,
  type PachinkoBoardId,
  type PachinkoCallbacks,
  type PachinkoGlobalKeyInput,
  type PachinkoGlobalMouseInput,
  type PachinkoMenuCommand,
  type PachinkoPersistedState,
  type PachinkoPlayMode,
  type PachinkoRuleMode,
  type PachinkoSnapshot,
  type PachinkoThemeId,
  type PachinkoTreatFlavor,
} from './pachinkoTypes';

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rad = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawFourPointStar(ctx: CanvasRenderingContext2D, cx: number, cy: number, outerR: number, rot: number): void {
  const innerR = outerR * 0.38;
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = rot + (i * Math.PI) / 4;
    const r = i % 2 === 0 ? outerR : innerR;
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

export class PachinkoOverlayController {
  private readonly sim = new PachinkoSimulation();
  private readonly audio: PachinkoAudio;
  private readonly ctx: CanvasRenderingContext2D | null;
  private lootPillEl: HTMLDivElement | null = null;
  private lootPillTimer: number | null = null;
  private persisted: PachinkoPersistedState;
  private active = false;
  private sleeping = false;
  private rafId: number | null = null;
  private lastFrameMs = 0;
  private lastDrawMs = 0;
  private idleQuietSec = 0;
  private width = 420;
  private height = 440;
  private dpr = 1;
  private pointerDownPos: { x: number; y: number } | null = null;
  private lastModalKey = '';
  private lastModalOpen = false;
  private lastRunWasNewRecord = false;
  private lastRunNewlyUnlockedThemes: PachinkoThemeId[] = [];
  private companionKeyCounter = 0;
  private committedCompanionScore = 0;
  private committedCompanionPegs = 0;
  private committedCompanionClears = 0;
  private lastGazeCleared = true;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly barEl: HTMLDivElement,
    private readonly modalEl: HTMLDivElement,
    initialState: PachinkoPersistedState,
    private readonly callbacks: PachinkoCallbacks,
  ) {
    this.persisted = {
      ...initialState,
      discoveredRelics: initialState.discoveredRelics.slice(),
      unlockedThemes: initialState.unlockedThemes.slice(),
    };
    this.ctx = canvas.getContext('2d');
    this.audio = new PachinkoAudio(
      () => this.callbacks.isSoundMuted(),
      () => this.callbacks.getSoundVolume(),
    );
    this.sim.setPlayMode(this.persisted.playMode);
    this.syncSimLabels();
    this.bindEvents();
  }

  private syncSimLabels(): void {
    this.sim.setLocale(getActiveLocale());
    this.sim.setLabels({
      fever: t('pachinko.fx_fever'),
      typingFever: t('pachinko.fx_typing_fever'),
      headBonk: t('pachinko.fx_head_bonk'),
      split: t('pachinko.fx_split'),
      freeBall: t('pachinko.fx_free_ball'),
      cornerBonus: t('pachinko.fx_corner_bonus'),
      portal: t('pachinko.fx_portal'),
      boardClear: t('pachinko.fx_board_clear'),
      twinLink: t('pachinko.fx_twin_link'),
      gateBoost: t('pachinko.fx_gate_boost'),
      midasBurst: t('pachinko.fx_midas_burst'),
      tailWhip: t('pachinko.fx_tail_whip'),
      flipperSave: t('pachinko.fx_flipper_save'),
      chestCrack: t('pachinko.fx_chest_crack'),
      orbitLevelUp: t('pachinko.fx_orbit_unlock'),
    });
  }

  isActive(): boolean {
    return this.active;
  }

  isModalOpen(): boolean {
    return this.active && this.lastModalOpen;
  }

  getPlayMode(): PachinkoPlayMode {
    return this.persisted.playMode;
  }

  getLootPillElement(): HTMLDivElement | null {
    return this.lootPillEl && !this.lootPillEl.classList.contains('hidden') ? this.lootPillEl : null;
  }

  getSnapshot(): PachinkoSnapshot {
    return buildPachinkoSnapshot(this.persisted, {
      active: this.active,
      currentScore: this.sim.score,
      currentCombo: this.sim.combo,
      marblesLeft: this.sim.marblesLeft,
      feverActive: this.sim.feverTimer > 0,
      typingCps: this.sim.typingCps,
    });
  }

  syncStateRevision(rev: number): void {
    if (rev > this.persisted.stateRevision) {
      this.persisted.stateRevision = rev;
    }
  }

  applyPersistedState(next: PachinkoPersistedState): void {
    const prevPlayMode = this.persisted.playMode;
    const prevFocusMarbles = this.persisted.focusMarbles;
    const prevTypingProgress = this.persisted.typingProgress;
    const prevRuleMode = this.persisted.ruleMode;
    this.persisted = {
      ...next,
      discoveredRelics: next.discoveredRelics.slice(),
      unlockedThemes: next.unlockedThemes.slice(),
    };
    const modeEvs = this.sim.setPlayMode(this.persisted.playMode);
    this.syncGoldEligibility();
    if (this.active) {
      if (modeEvs.length > 0) this.handleEvents(modeEvs);
      if (this.sim.boardId !== this.persisted.boardId) {
        this.sim.setBoard(this.persisted.boardId);
      }
      if (prevPlayMode !== this.persisted.playMode) {
        this.syncCanvasInteractionMode();
        this.syncModalUI();
      } else if (
        this.sim.phase === 'round_over' &&
        (prevFocusMarbles !== this.persisted.focusMarbles ||
          prevTypingProgress !== this.persisted.typingProgress ||
          prevRuleMode !== this.persisted.ruleMode)
      ) {
        this.syncModalUI();
      }
      this.renderToolbar();
      this.wakeLoop();
    }
  }

  refreshCharacterTheme(): void {
    if (!this.active) return;
    const ch = this.callbacks.getCharacterTheme();
    this.sim.resize(this.width, this.height, ch.headwearTier, ch.is3d);
    this.renderToolbar();
    this.draw();
  }

  refreshLocale(): void {
    this.syncSimLabels();
    if (!this.active) return;
    this.lastModalKey = '';
    this.renderToolbar();
    this.syncModalUI();
    this.draw();
  }

  resize(): void {
    if (!this.active) return;
    const rect = this.canvas.parentElement?.getBoundingClientRect();
    const w = Math.max(260, Math.round(rect?.width || window.innerWidth || 420));
    const h = Math.max(280, Math.round(rect?.height || window.innerHeight || 440));
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const targetW = Math.round(w * dpr);
    const targetH = Math.round(h * dpr);
    if (
      w !== this.width ||
      h !== this.height ||
      dpr !== this.dpr ||
      this.canvas.width !== targetW ||
      this.canvas.height !== targetH
    ) {
      this.width = w;
      this.height = h;
      this.dpr = dpr;
      this.canvas.width = targetW;
      this.canvas.height = targetH;
    }
    const ch = this.callbacks.getCharacterTheme();
    this.sim.resize(w, h, ch.headwearTier, ch.is3d);
    if (this.rafId === null) {
      this.draw();
    }
  }

  private syncCanvasInteractionMode(): void {
    const isCompanion = this.persisted.playMode === 'companion';
    this.canvas.classList.toggle('companion-passthrough', isCompanion);
    this.callbacks.onPlayModeChange?.(this.persisted.playMode);
  }

  start(): void {
    if (this.active) return;
    this.active = true;
    this.idleQuietSec = 0;
    this.syncSimLabels();
    this.sim.setPlayMode(this.persisted.playMode);
    this.canvas.classList.remove('hidden');
    this.barEl.classList.remove('hidden');
    this.syncCanvasInteractionMode();
    this.resize();
    this.beginFreshRun();
    this.renderToolbar();
    this.syncModalUI();
    this.emitSnapshot();
    this.wakeLoop();
  }

  stop(): void {
    if (!this.active) return;
    if (this.persisted.playMode === 'companion' || this.sim.phase !== 'round_over') {
      this.sim.settlePendingEchoes();
      this.flushCompanionProgress();
    }
    this.active = false;
    this.stopLoop();
    this.hideLootPill();
    this.audio.dispose();
    this.callbacks.onGazeTarget?.(null);
    this.lastGazeCleared = true;
    this.canvas.classList.add('hidden');
    this.canvas.classList.remove('companion-passthrough');
    this.barEl.classList.add('hidden');
    this.modalEl.classList.add('hidden');
    this.modalEl.textContent = '';
    this.lastModalKey = '';
    if (this.lastModalOpen) {
      this.lastModalOpen = false;
      this.callbacks.onModalStateChange?.(false);
    }
    this.canvas.width = 1;
    this.canvas.height = 1;
    this.emitSnapshot();
  }

  onDisplaySleep(sleeping: boolean): void {
    this.sleeping = sleeping;
    if (sleeping) {
      if (this.active && this.persisted.playMode === 'companion') {
        this.sim.settlePendingEchoes();
        if (this.flushCompanionProgress()) {
          this.renderToolbar();
          this.emitSnapshot();
        }
      }
      this.stopLoop();
      this.audio.dispose();
    } else if (this.active) {
      this.wakeLoop();
    }
  }

  handleMenuCommand(cmd: PachinkoMenuCommand): void {
    if (cmd.action === 'start') this.start();
    else if (cmd.action === 'stop') this.stop();
    else if (cmd.action === 'toggle') {
      if (this.active) this.stop();
      else this.start();
    } else if (cmd.action === 'set-rule-mode') this.setRuleMode(cmd.mode);
    else if (cmd.action === 'set-play-mode') this.setPlayMode(cmd.mode);
    else if (cmd.action === 'set-board') this.setBoard(cmd.boardId);
    else if (cmd.action === 'set-theme') this.setTheme(cmd.themeId);
    else if (cmd.action === 'set-wear-star-orbit') this.setWearStarOrbit(cmd.wear);
    else if (cmd.action === 'set-mcp-trigger') this.setMcpTrigger(cmd.enabled);
  }

  setRuleMode(mode: PachinkoRuleMode): void {
    this.persisted.ruleMode = mode;
    if (this.active && this.sim.marbles.length === 0) {
      this.beginFreshRun();
    }
    this.renderToolbar();
    this.emitSnapshot();
    this.wakeLoop();
  }

  setPlayMode(mode: PachinkoPlayMode): void {
    if (this.persisted.playMode === mode) return;
    if (this.persisted.playMode === 'companion' || this.sim.phase !== 'round_over') {
      this.sim.settlePendingEchoes();
      this.flushCompanionProgress();
    }
    this.persisted.playMode = mode;
    const modeEvs = this.sim.setPlayMode(mode);
    // Emit snapshot before syncing capture so main.ts always sees the new playMode immediately!
    this.emitSnapshot();
    if (this.active) {
      if (modeEvs.length > 0) this.handleEvents(modeEvs);
      this.syncCanvasInteractionMode();
      if (mode === 'manual' && this.sim.marbles.length === 0) {
        this.beginFreshRun();
      } else {
        this.syncModalUI();
      }
      this.renderToolbar();
      this.wakeLoop();
      this.emitSnapshot();
    }
  }

  setWearStarOrbit(wear: boolean): void {
    if (this.persisted.starOrbitTier <= 0) return;
    const next = Boolean(wear);
    this.persisted.wearStarOrbit = next;
    this.callbacks.onWearStarOrbitChange?.(next, this.persisted.starOrbitTier);
    if (this.active) this.renderToolbar();
    this.emitSnapshot();
  }

  setMcpTrigger(enabled: boolean): void {
    const next = Boolean(enabled);
    if (this.persisted.mcpTrigger === next) return;
    this.persisted.mcpTrigger = next;
    this.emitSnapshot();
  }

  setBoard(boardId: PachinkoBoardId): void {
    this.persisted.boardId = boardId;
    this.sim.setBoard(boardId);
    this.renderToolbar();
    this.emitSnapshot();
    this.wakeLoop();
  }

  setTheme(themeId: PachinkoThemeId): void {
    if (this.persisted.unlockedThemes.indexOf(themeId) < 0) return;
    this.persisted.themeId = themeId;
    if (this.persisted.wearStarOrbit && this.persisted.starOrbitTier > 0) {
      this.callbacks.onWearStarOrbitChange?.(true, this.persisted.starOrbitTier);
    }
    this.renderToolbar();
    this.emitSnapshot();
    this.wakeLoop();
  }

  /**
   * Real-time OS global keyboard handler (called by main.ts handleKuroInput even while focus:false!).
   * Drives keycap ripples, Left/Right Paw Star-Flippers, Companion auto-launch, and Third-Hand Tail Whip!
   */
  onGlobalKeyDown(input: PachinkoGlobalKeyInput): void {
    if (!this.active || this.sleeping) return;
    const nowSec = performance.now() / 1000;
    const ch = this.callbacks.getCharacterTheme();
    const pal = resolvePaletteForTheme(this.persisted.themeId, ch);

    this.idleQuietSec = 0;
    this.wakeLoop();

    const impulseEvents = this.sim.applyTypingImpulse(
      nowSec,
      input.keyNormX,
      input.isLeftHalf,
      pal.primary,
    );
    if (impulseEvents.length > 0) {
      this.handleEvents(impulseEvents);
    }

    // Enter / Space / Tail-Key -> Signature Third-Hand Tail-Whip Super-Shot!
    if (input.isTailKey || input.isEnterOrSpace) {
      const tailEvents = this.sim.triggerTailWhip(input.keyNormX);
      if (tailEvents.length > 0) {
        this.handleEvents(tailEvents);
      }
    }

    // Companion Mode: every KEYS_PER_COMPANION_LAUNCH keystrokes pops a Starball right off that keycap!
    if (this.persisted.playMode === 'companion') {
      this.advanceCompanionLaunch(1, input.keyNormX, input.isLeftHalf);
    }
  }

  /**
   * Real-time OS global mouse handler with a much lower trigger threshold than keyboard
   * (e.g. 3 mouse clicks = 1 companion starball, plus paw flipper saves & wheel charge).
   */
  onGlobalMouseInput(input: PachinkoGlobalMouseInput): void {
    if (!this.active || this.sleeping) return;
    const nowSec = performance.now() / 1000;
    const ch = this.callbacks.getCharacterTheme();
    const pal = resolvePaletteForTheme(this.persisted.themeId, ch);

    this.idleQuietSec = 0;
    this.wakeLoop();

    const normX = Math.max(0.12, Math.min(0.88, input.normX));
    const isLeftHalf = input.button === 'left' || (input.button === 'wheel' && normX < 0.5);
    const impulseEvents = this.sim.applyTypingImpulse(
      nowSec,
      normX,
      isLeftHalf,
      input.button === 'right' ? pal.secondary : pal.primary,
    );
    if (impulseEvents.length > 0) {
      this.handleEvents(impulseEvents);
    }

    if (input.triggerTailWhip) {
      const tailEvents = this.sim.triggerTailWhip(normX);
      if (tailEvents.length > 0) {
        this.handleEvents(tailEvents);
      }
    }

    if (this.persisted.playMode === 'companion' && input.weight > 0) {
      this.advanceCompanionLaunch(input.weight, normX, isLeftHalf);
    }
  }

  private advanceCompanionLaunch(weight: number, normX: number, isLeftHalf: boolean): void {
    this.companionKeyCounter += Math.max(1, Math.round(weight));
    if (this.companionKeyCounter >= KEYS_PER_COMPANION_LAUNCH) {
      const useGold = this.persisted.chargedGoldMarbles > 0;
      if (this.sim.launchFromKeycap(normX, useGold, false)) {
        this.companionKeyCounter = Math.max(0, this.companionKeyCounter - KEYS_PER_COMPANION_LAUNCH);
        if (useGold) {
          this.persisted.chargedGoldMarbles = Math.max(0, this.persisted.chargedGoldMarbles - 1);
          this.syncGoldEligibility();
        }
        this.persisted.typingLaunches += 1;
        this.audio.playLaunch();
        this.callbacks.onPetAction?.('charge', {
          side: isLeftHalf ? -1 : 1,
          intensity: 0.72,
          durationMs: 420,
        });
        this.flushCompanionProgress();
        this.emitSnapshot();
      }
      this.companionKeyCounter = Math.min(this.companionKeyCounter, KEYS_PER_COMPANION_LAUNCH * 2);
    }
  }

  private syncGoldEligibility(): void {
    const nextGold = this.persisted.chargedGoldMarbles > 0;
    if (this.sim.nextBallIsGold !== nextGold) {
      this.sim.nextBallIsGold = nextGold;
      if (this.active && this.rafId === null) {
        this.draw();
      }
    }
  }

  private beginFreshRun(): void {
    if (this.active && this.sim.phase !== 'round_over') {
      this.sim.settlePendingEchoes();
      this.flushCompanionProgress();
    }
    this.lastRunWasNewRecord = false;
    this.lastRunNewlyUnlockedThemes = [];
    this.committedCompanionScore = 0;
    this.committedCompanionPegs = 0;
    this.committedCompanionClears = 0;
    const ch = this.callbacks.getCharacterTheme();
    this.sim.resize(this.width, this.height, ch.headwearTier, ch.is3d);
    const hasGold = this.persisted.chargedGoldMarbles > 0;
    const marbles =
      this.persisted.playMode === 'companion'
        ? MARBLES_PER_RUN
        : this.persisted.ruleMode === 'focus'
          ? Math.min(MARBLES_PER_RUN, this.persisted.focusMarbles)
          : MARBLES_PER_RUN;
    this.sim.startNewRun(this.persisted.boardId, marbles, hasGold);
    this.lastModalKey = '';
    this.syncModalUI();
  }

  private tryLaunch(): void {
    if (!this.active || this.persisted.playMode !== 'manual' || this.sim.phase !== 'aiming') return;
    if (this.persisted.ruleMode === 'focus' && this.persisted.focusMarbles <= 0) {
      this.sim.settlePendingEchoes();
      const hadRunActivity =
        this.sim.ballsFiredInRun > 0 ||
        this.sim.score > 0 ||
        this.sim.pegsHitInRun > 0 ||
        this.sim.boardsClearedInRun > 0;
      this.sim.marblesLeft = 0;
      this.sim.resetCombo();
      this.sim.feverTimer = 0;
      if (hadRunActivity) {
        this.commitRunStats();
        this.audio.playCelebration();
      }
      this.sim.phase = 'round_over';
      this.syncModalUI();
      this.renderToolbar();
      this.emitSnapshot();
      return;
    }
    const useGold = this.persisted.chargedGoldMarbles > 0;
    const ok = this.sim.launchMarble(useGold);
    if (!ok) return;
    if (useGold) {
      this.persisted.chargedGoldMarbles = Math.max(0, this.persisted.chargedGoldMarbles - 1);
    }
    this.syncGoldEligibility();
    if (this.persisted.ruleMode === 'focus') {
      this.persisted.focusMarbles = Math.max(0, this.persisted.focusMarbles - 1);
    }
    this.idleQuietSec = 0;
    this.audio.playLaunch();
    this.callbacks.onPetAction?.('charge', {
      side: Math.cos(this.sim.aimAngle) < 0 ? -1 : 1,
      intensity: 0.75,
      durationMs: 420,
    });
    this.renderToolbar();
    this.emitSnapshot();
    this.wakeLoop();
  }

  private rollTreatFlavor(source: 'chest' | 'clear'): PachinkoTreatFlavor {
    const r = Math.random();
    if (source === 'clear') {
      return r < 0.35 ? 'lobster' : r < 0.8 ? 'salmon' : 'chicken';
    }
    return r < 0.18 ? 'lobster' : r < 0.62 ? 'salmon' : 'chicken';
  }

  private showLootPill(flavor: PachinkoTreatFlavor, source: 'chest' | 'clear'): void {
    const host = this.canvas.parentElement;
    if (!host) return;
    if (!this.lootPillEl) {
      const el = document.createElement('div');
      el.id = 'pachinko-loot-pill';
      el.className = 'pachinko-loot-pill hidden';
      el.setAttribute('role', 'status');
      host.appendChild(el);
      this.lootPillEl = el;
    }
    const el = this.lootPillEl;
    el.textContent = '';

    const canFeed = Boolean(this.callbacks.canFeedCatTreat?.());
    const icon = canFeed
      ? flavor === 'lobster'
        ? '🦞'
        : flavor === 'salmon'
          ? '🍣'
          : '🍗'
      : '🍬';
    const labelSpan = document.createElement('span');
    labelSpan.className = 'pachinko-loot-text';
    labelSpan.textContent = canFeed
      ? t('pachinko.loot_treat_earned', {
          icon,
          flavor: t(`menu.treat_flavor_${flavor}`),
        })
      : t(source === 'clear' ? 'pachinko.loot_candy_clear' : 'pachinko.loot_candy_chest', { icon });
    el.appendChild(labelSpan);

    // Keep the mid-game loot banner purely informational & click-through so it never
    // interrupts Starlight Pachinko gameplay or steals focus with an in-game feed button.
    el.classList.remove('hidden');
    if (this.lootPillTimer !== null) window.clearTimeout(this.lootPillTimer);
    this.lootPillTimer = window.setTimeout(() => {
      this.hideLootPill();
    }, 3800);
  }

  private hideLootPill(): void {
    if (this.lootPillTimer !== null) {
      window.clearTimeout(this.lootPillTimer);
      this.lootPillTimer = null;
    }
    if (this.lootPillEl) {
      this.lootPillEl.classList.add('hidden');
    }
  }

  private checkOrbitProgression(): void {
    const prevTier = this.persisted.starOrbitTier;
    const nextTier = computeStarOrbitTier(
      this.persisted.totalScore,
      this.persisted.boardsCleared,
      this.persisted.bestCombo,
      this.persisted.discoveredRelics.length,
      prevTier,
    );
    if (nextTier > prevTier) {
      this.persisted.starOrbitTier = nextTier;
      this.persisted.wearStarOrbit = true;
      this.callbacks.onWearStarOrbitChange?.(true, nextTier);
      this.audio.playCelebration();
      this.callbacks.onPetAction?.('combo_happy', { intensity: 1.35, durationMs: 2200 });
      this.sim.pushFloatingText(
        this.width * 0.5,
        Math.max(54, this.sim.headHaloTopY - 12),
        t('pachinko.fx_orbit_unlock', { tier: String(nextTier) }),
        '#fde047',
        1.16,
        1.5,
      );
    }
  }

  private flushCompanionProgress(): boolean {
    const deltaScore = Math.max(0, this.sim.score - this.committedCompanionScore);
    const deltaPegs = Math.max(0, this.sim.pegsHitInRun - this.committedCompanionPegs);
    const deltaClears = Math.max(0, this.sim.boardsClearedInRun - this.committedCompanionClears);
    let hasNewRelic = false;
    this.sim.activeRelics.forEach((_lv, relicId) => {
      if (this.persisted.discoveredRelics.indexOf(relicId) < 0) {
        hasNewRelic = true;
      }
    });
    if (deltaScore === 0 && deltaPegs === 0 && deltaClears === 0 && !hasNewRelic) return false;

    this.committedCompanionScore = this.sim.score;
    this.committedCompanionPegs = this.sim.pegsHitInRun;
    this.committedCompanionClears = this.sim.boardsClearedInRun;

    this.persisted.totalScore = addPachinkoScore(this.persisted.totalScore, deltaScore);
    this.persisted.totalPegsHit += deltaPegs;
    this.persisted.boardsCleared += deltaClears;
    if (this.sim.score > this.persisted.highScore) this.persisted.highScore = this.sim.score;
    if (this.sim.bestRunCombo > this.persisted.bestCombo) this.persisted.bestCombo = this.sim.bestRunCombo;
    if (this.sim.bestRunBallScore > this.persisted.bestSingleBall) {
      this.persisted.bestSingleBall = this.sim.bestRunBallScore;
    }
    this.sim.activeRelics.forEach((_lv, relicId) => {
      if (this.persisted.discoveredRelics.indexOf(relicId) < 0) {
        this.persisted.discoveredRelics.push(relicId);
      }
    });
    this.persisted.unlockedThemes = computeUnlockedThemes(
      this.persisted.totalScore,
      this.persisted.bestCombo,
      this.persisted.unlockedThemes,
    );
    this.checkOrbitProgression();
    return true;
  }

  private handleEvents(events: PachinkoSimEvent[]): void {
    let dirty = false;
    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (ev.type === 'peg_hit' || ev.type === 'bumper_hit' || ev.type === 'chest_hit') {
        this.audio.playPegHit(ev.combo ?? 0, ev.type === 'chest_hit');
      } else if (ev.type === 'gold_hit' || ev.type === 'gate_boost' || ev.type === 'midas_burst') {
        this.audio.playPegHit(ev.combo ?? 2, true);
      } else if (ev.type === 'head_approach') {
        this.callbacks.onTriggerPetReaction('curious', 0.72);
      } else if (ev.type === 'head_bonk') {
        this.audio.playHeadBonk();
        this.callbacks.onTriggerPetReaction('boop', 1);
      } else if (ev.type === 'flipper_save') {
        this.audio.playPegHit((ev.combo ?? 1) + 2, false);
        this.callbacks.onPetAction?.('charge', { side: ev.side ?? 1, intensity: 0.65, durationMs: 360 });
      } else if (ev.type === 'tail_whip') {
        this.audio.playFreeBall();
        this.callbacks.onPetAction?.('bat', { side: ev.side ?? 1, intensity: 1.25, durationMs: 520 });
      } else if (ev.type === 'fever_start' || ev.type === 'typing_fever') {
        this.audio.playCelebration();
        this.callbacks.onPetAction?.('fever_dance', { intensity: 1.2, durationMs: 3200 });
        dirty = true;
      } else if (ev.type === 'chest_cracked') {
        this.audio.playCelebration();
        this.persisted.chestsCracked += 1;
        this.persisted.treatsEarned += 1;
        this.persisted.chargedGoldMarbles = Math.min(
          MAX_CHARGED_GOLD_MARBLES,
          this.persisted.chargedGoldMarbles + 1,
        );
        this.syncGoldEligibility();
        const flavor = this.rollTreatFlavor('chest');
        this.callbacks.onGrantTreatReward?.(flavor, 0, 'chest');
        this.callbacks.onPetAction?.('combo_happy', { intensity: 1.25, durationMs: 2100 });
        this.showLootPill(flavor, 'chest');
        if (this.persisted.playMode === 'companion') this.flushCompanionProgress();
        dirty = true;
      } else if (ev.type === 'board_clear') {
        this.audio.playCelebration();
        this.persisted.treatsEarned += 1;
        if (this.persisted.ruleMode === 'focus') {
          this.persisted.focusMarbles = Math.min(999, this.persisted.focusMarbles + 1);
        }
        const flavor = this.rollTreatFlavor('clear');
        this.callbacks.onGrantTreatReward?.(flavor, 1, 'clear');
        this.callbacks.onPetAction?.('combo_happy', { intensity: 1.35, durationMs: 2400 });
        this.showLootPill(flavor, 'clear');
        if (this.persisted.playMode === 'companion') this.flushCompanionProgress();
        dirty = true;
      } else if (ev.type === 'free_ball') {
        this.audio.playFreeBall();
        if (this.persisted.ruleMode === 'focus') {
          this.persisted.focusMarbles = Math.min(999, this.persisted.focusMarbles + 1);
        }
        this.callbacks.onPetAction?.('combo_happy', { intensity: 0.85, durationMs: 1200 });
        dirty = true;
      } else if (ev.type === 'auto_relic' && ev.relicId) {
        const spec = PACHINKO_RELICS.find((r) => r.id === ev.relicId);
        if (spec) {
          this.audio.playPegHit(4, true);
          this.sim.pushFloatingText(
            this.width * 0.5,
            Math.max(56, this.sim.headHaloTopY - 6),
            `${spec.icon} ${t(spec.nameKey)} Lv.${ev.relicLevel ?? 1}`,
            spec.color,
            1.04,
            1.35,
          );
        }
        if (this.persisted.playMode === 'companion') this.flushCompanionProgress();
        dirty = true;
      } else if (ev.type === 'gutter_miss') {
        this.callbacks.onPetAction?.('miss_pout', { side: (ev.x ?? this.width * 0.5) < this.width * 0.5 ? -1 : 1 });
      } else if (ev.type === 'draft_ready') {
        this.syncModalUI();
        dirty = true;
      } else if (ev.type === 'round_over') {
        this.commitRunStats();
        this.audio.playCelebration();
        this.syncModalUI();
        dirty = true;
      }
    }
    if (dirty) {
      this.renderToolbar();
      this.emitSnapshot();
    }
  }

  private commitRunStats(): void {
    const prevHigh = this.persisted.highScore;
    const prevUnlocked = new Set(this.persisted.unlockedThemes);

    const deltaScore = Math.max(0, this.sim.score - this.committedCompanionScore);
    const deltaPegs = Math.max(0, this.sim.pegsHitInRun - this.committedCompanionPegs);
    const deltaClears = Math.max(0, this.sim.boardsClearedInRun - this.committedCompanionClears);
    this.committedCompanionScore = this.sim.score;
    this.committedCompanionPegs = this.sim.pegsHitInRun;
    this.committedCompanionClears = this.sim.boardsClearedInRun;

    this.persisted.runsPlayed += 1;
    this.persisted.totalScore = addPachinkoScore(this.persisted.totalScore, deltaScore);
    this.persisted.totalPegsHit += deltaPegs;
    this.persisted.boardsCleared += deltaClears;
    this.lastRunWasNewRecord = this.sim.score > 0 && this.sim.score > prevHigh;
    if (this.sim.score > this.persisted.highScore) this.persisted.highScore = this.sim.score;
    if (this.sim.bestRunCombo > this.persisted.bestCombo) this.persisted.bestCombo = this.sim.bestRunCombo;
    if (this.sim.bestRunBallScore > this.persisted.bestSingleBall) {
      this.persisted.bestSingleBall = this.sim.bestRunBallScore;
    }
    this.sim.activeRelics.forEach((_lv, relicId) => {
      if (this.persisted.discoveredRelics.indexOf(relicId) < 0) {
        this.persisted.discoveredRelics.push(relicId);
      }
    });
    const nextUnlocked = computeUnlockedThemes(
      this.persisted.totalScore,
      this.persisted.bestCombo,
      this.persisted.unlockedThemes,
    );
    this.lastRunNewlyUnlockedThemes = nextUnlocked.filter((id) => !prevUnlocked.has(id));
    this.persisted.unlockedThemes = nextUnlocked;
    this.checkOrbitProgression();
  }

  private emitSnapshot(): void {
    this.callbacks.onSnapshotChange(this.getSnapshot());
  }

  private wakeLoop(): void {
    this.idleQuietSec = 0;
    if (!this.active || this.sleeping) return;
    if (this.rafId === null) {
      this.startLoop();
    }
  }

  private startLoop(): void {
    if (this.rafId !== null || !this.active || this.sleeping) return;
    this.lastFrameMs = performance.now();
    this.lastDrawMs = 0;
    const tick = (now: number) => {
      if (!this.active || this.sleeping) {
        this.rafId = null;
        return;
      }
      const eco = Boolean(this.callbacks.isGpuEco?.());
      const rawCap = this.callbacks.getFpsCap?.() ?? 60;
      const targetFps = eco ? 30 : Math.max(24, Math.min(60, rawCap || 60));
      const minIntervalMs = 1000 / targetFps;
      if (this.lastDrawMs > 0 && now - this.lastDrawMs < minIntervalMs * 0.92) {
        this.rafId = requestAnimationFrame(tick);
        return;
      }

      const dt = Math.min(0.05, Math.max(0.004, (now - this.lastFrameMs) / 1000));
      this.lastFrameMs = now;
      this.lastDrawMs = now;

      const events = this.sim.step(dt);
      if (events.length > 0) this.handleEvents(events);

      // Drive live pet gaze toward the highest-priority airborne marble!
      const focus = this.sim.getFocusMarbleNormalized();
      if (focus) {
        this.callbacks.onGazeTarget?.(focus.nx, focus.ny);
        this.lastGazeCleared = false;
      } else if (!this.lastGazeCleared) {
        this.callbacks.onGazeTarget?.(null);
        this.lastGazeCleared = true;
      }

      this.draw();

      // True 0-FPS Companion Idle Sleep: pause rAF after 1.5s of stillness!
      if (this.persisted.playMode === 'companion' && this.sim.isVisuallyIdle()) {
        this.idleQuietSec += dt;
        if (this.idleQuietSec >= 1.5) {
          if (this.flushCompanionProgress()) {
            this.renderToolbar();
            this.emitSnapshot();
          }
          if (!this.sim.isVisuallyIdle()) {
            this.idleQuietSec = 0;
            this.rafId = requestAnimationFrame(tick);
            return;
          }
          this.rafId = null;
          return;
        }
      } else {
        this.idleQuietSec = 0;
      }

      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  /** Fast halo-without-shadowBlur helper: 40-60% faster on software/iGPU WebViews! */
  private drawLuminousOrb(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    fill: string,
    glow: string,
    isGold: boolean,
    flash: number,
  ): void {
    ctx.save();
    ctx.globalAlpha = 0.22 + flash * 0.35;
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, r * (1.72 + flash * 0.45), 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = flash > 0.32 ? '#ffffff' : fill;
    ctx.fill();
    ctx.lineWidth = isGold ? 1.5 : 1.15;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.88)';
    ctx.stroke();

    if (isGold) {
      drawFourPointStar(ctx, x, y, r * 0.54, this.sim.animPhase * 0.45);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(x - r * 0.28, y - r * 0.28, r * 0.26, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
      ctx.fill();
    }
    ctx.restore();
  }

  private drawFlipper(
    ctx: CanvasRenderingContext2D,
    baseX: number,
    y: number,
    dir: -1 | 1,
    len: number,
    swing: number,
    color: string,
  ): void {
    const restAngle = dir > 0 ? 0.34 : Math.PI - 0.34;
    const activeAngle = dir > 0 ? -0.52 : Math.PI + 0.52;
    const ang = restAngle + (activeAngle - restAngle) * swing;
    const tipX = baseX + Math.cos(ang) * len;
    const tipY = y + Math.sin(ang) * len;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.22 + swing * 0.4;
    ctx.strokeStyle = color;
    ctx.lineWidth = 9 + swing * 4;
    ctx.beginPath();
    ctx.moveTo(baseX, y);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();

    ctx.globalAlpha = 0.72 + swing * 0.28;
    ctx.strokeStyle = swing > 0.35 ? '#ffffff' : color;
    ctx.lineWidth = 3.6 + swing * 1.4;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(baseX, y, 3.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawCrystalChest(ctx: CanvasRenderingContext2D, glow: string): void {
    const ch = this.sim.chest;
    if (ch.cracked) return;
    const pulse = 1 + Math.sin(this.sim.animPhase * 1.6) * 0.06 + ch.flash * 0.26;
    const r = ch.r * pulse;

    ctx.save();
    ctx.translate(ch.x, ch.y);
    // Outer soft aura
    ctx.globalAlpha = 0.24 + ch.flash * 0.38;
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.78, 0, Math.PI * 2);
    ctx.fill();

    // Faceted crystal diamond/chest body
    ctx.globalAlpha = 0.96;
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(r * 0.92, -r * 0.28);
    ctx.lineTo(r * 0.72, r * 0.85);
    ctx.lineTo(-r * 0.72, r * 0.85);
    ctx.lineTo(-r * 0.92, -r * 0.28);
    ctx.closePath();
    ctx.fillStyle = ch.flash > 0.35 ? '#ffffff' : ch.hp === 1 ? '#fb923c' : '#f59e0b';
    ctx.fill();
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = '#fef08a';
    ctx.stroke();

    // Ribbon clasp highlight
    ctx.strokeStyle = '#fffbeb';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-r * 0.8, 0);
    ctx.lineTo(r * 0.8, 0);
    ctx.stroke();

    // 3-pip shield indicator cleanly above chest
    for (let i = 0; i < ch.maxHp; i++) {
      const px = (i - (ch.maxHp - 1) * 0.5) * 6.5;
      ctx.beginPath();
      ctx.arc(px, -r - 4.5, 2.1, 0, Math.PI * 2);
      ctx.fillStyle = i < ch.hp ? '#fde047' : 'rgba(148, 163, 184, 0.35)';
      ctx.fill();
    }
    ctx.restore();
  }

  private draw(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const w = this.width;
    const h = this.height;
    const ch = this.callbacks.getCharacterTheme();
    const pal = resolvePaletteForTheme(this.persisted.themeId, ch);
    const isCompanion = this.persisted.playMode === 'companion';

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    if (this.sim.shakeTimer > 0) {
      const k = this.sim.shakeTimer / 0.16;
      ctx.translate(
        Math.sin(this.sim.animPhase * 19) * this.sim.shakeAmp * k,
        Math.cos(this.sim.animPhase * 23) * this.sim.shakeAmp * k,
      );
    }

    // 1. Sleek Left/Right Starlight Energy Rails + Typing Heat Shimmer
    const isFever = this.sim.feverTimer > 0;
    ctx.save();
    const railColor = isFever
      ? 'rgba(251, 146, 60, 0.78)'
      : this.sim.typingHeat > 0.25
        ? pal.primary
        : 'rgba(255, 255, 255, 0.16)';
    ctx.globalAlpha = isFever ? 0.92 : 0.35 + this.sim.typingHeat * 0.45;
    ctx.strokeStyle = railColor;
    ctx.lineWidth = isFever ? 2.5 : 1.3 + this.sim.typingHeat * 1.1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(8, 38);
    ctx.lineTo(8, h - 46);
    ctx.moveTo(w - 8, 38);
    ctx.lineTo(w - 8, h - 46);
    ctx.stroke();
    ctx.restore();

    // 2. Constellation Twin-Star Link Beams / Crown Vault x2 Golden Gate
    if (this.sim.boardId === 'constellation') {
      ctx.save();
      ctx.setLineDash([4, 5]);
      ctx.lineWidth = 1.1;
      for (let pairId = 1; pairId <= 3; pairId++) {
        const pair = this.sim.pegs.filter((p) => p.pairId === pairId && !p.hit);
        if (pair.length === 2) {
          ctx.strokeStyle = 'rgba(253, 224, 71, 0.28)';
          ctx.beginPath();
          ctx.moveTo(pair[0].x, pair[0].y);
          ctx.lineTo(pair[1].x, pair[1].y);
          ctx.stroke();
        }
      }
      ctx.restore();
    } else if (this.sim.boardId === 'crown_vault') {
      ctx.save();
      const gy = this.sim.gateY;
      ctx.strokeStyle = this.sim.gateFlash > 0 ? '#ffffff' : 'rgba(253, 224, 71, 0.65)';
      ctx.lineWidth = this.sim.gateFlash > 0 ? 3.2 : 1.8;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(this.sim.gateLeftX, gy);
      ctx.lineTo(this.sim.gateRightX, gy);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.arc(this.sim.gateLeftX, gy, 3.5, 0, Math.PI * 2);
      ctx.arc(this.sim.gateRightX, gy, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = '700 9px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(254, 240, 138, 0.92)';
      ctx.fillText('×2', (this.sim.gateLeftX + this.sim.gateRightX) * 0.5, gy - 5);
      ctx.restore();
    }

    // 3. Corner Bonus Wells (high-contrast dark glass for both light & dark wallpapers) + Left/Right Paw Star-Flippers
    const cornerY = h - 18;
    ctx.save();
    ctx.font = '700 9px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(15, 19, 28, 0.78)';
    ctx.strokeStyle = 'rgba(192, 132, 252, 0.72)';
    ctx.lineWidth = 1.1;
    drawRoundRect(ctx, 10, cornerY - 10, 44, 15, 7.5);
    ctx.fill();
    ctx.stroke();
    drawRoundRect(ctx, w - 54, cornerY - 10, 44, 15, 7.5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f3e8ff';
    ctx.fillText('+25%', 32, cornerY + 0.5);
    ctx.fillText('+25%', w - 32, cornerY + 0.5);
    ctx.restore();

    this.drawFlipper(
      ctx,
      this.sim.leftFlipperX,
      this.sim.flipperY,
      1,
      this.sim.flipperLen,
      this.sim.leftFlipperSwing,
      pal.primary,
    );
    this.drawFlipper(
      ctx,
      this.sim.rightFlipperX,
      this.sim.flipperY,
      -1,
      this.sim.flipperLen,
      this.sim.rightFlipperSwing,
      pal.secondary,
    );

    // 4. Keycap Star-Ripples & Signature Tail-Whip Luminous Slash Arc
    for (let i = 0; i < this.sim.keyRipples.length; i++) {
      const kr = this.sim.keyRipples[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, kr.life / kr.maxLife) * 0.72;
      ctx.strokeStyle = kr.color;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(kr.x, kr.y, kr.r, kr.r * 0.42, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    if (this.sim.tailWhipArcLife > 0) {
      const tFrac = this.sim.tailWhipArcLife / this.sim.tailWhipArcMaxLife;
      ctx.save();
      ctx.globalAlpha = tFrac * 0.9;
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3.5 + tFrac * 3.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      const arcY = h * 0.68;
      if (this.sim.tailWhipSide > 0) {
        ctx.arc(w * 0.64, arcY + 34, 86, Math.PI * 1.12, Math.PI * 1.78, false);
      } else {
        ctx.arc(w * 0.36, arcY + 34, 86, Math.PI * 1.22, Math.PI * 1.88, false);
      }
      ctx.stroke();
      ctx.restore();
    }

    // 5. Moving Free-Ball Catcher (+1 ★ slim luminous cradle below keyboard edge)
    const cx = this.sim.catcherX;
    const cy = this.sim.catcherY;
    const cw = isFever ? Math.round(this.sim.catcherW * 1.25) : this.sim.catcherW;
    ctx.save();
    const catchGrad = ctx.createLinearGradient(cx - cw * 0.5, cy, cx + cw * 0.5, cy);
    catchGrad.addColorStop(0, 'rgba(52, 211, 153, 0.35)');
    catchGrad.addColorStop(0.5, this.sim.catcherFlash > 0 ? 'rgba(209, 250, 229, 0.96)' : 'rgba(52, 211, 153, 0.85)');
    catchGrad.addColorStop(1, 'rgba(52, 211, 153, 0.35)');
    drawRoundRect(ctx, cx - cw * 0.5, cy - 5, cw, 11, 5.5);
    ctx.fillStyle = catchGrad;
    ctx.fill();
    ctx.strokeStyle = 'rgba(209, 250, 229, 0.92)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.fillStyle = '#052e22';
    ctx.font = '700 8.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('+1 ★', cx, cy + 3.5);
    ctx.restore();

    // 6. Pet Head-Bonk Starlight Halo Crown + Starlight Crystal Chest
    const bx = this.sim.headBumperX;
    const by = this.sim.headBumperY + this.sim.headBumperBounce * 4;
    const br = this.sim.headBumperR * (1 + this.sim.headBumperBounce * 0.08);
    const haloStart = Math.PI * 1.28;
    const haloEnd = Math.PI * 1.72;
    const haloActive = this.sim.headBumperBounce > 0;
    ctx.save();
    ctx.beginPath();
    ctx.arc(bx, by, br, haloStart, haloEnd, false);
    ctx.strokeStyle = haloActive ? 'rgba(253, 224, 71, 0.55)' : pal.glow;
    ctx.globalAlpha = haloActive ? 0.65 : 0.24;
    ctx.lineWidth = 7 + this.sim.headBumperBounce * 4;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.globalAlpha = haloActive ? 0.98 : 0.62;
    ctx.strokeStyle = haloActive ? '#fef08a' : pal.primary;
    ctx.lineWidth = 2.4 + this.sim.headBumperBounce * 1.6;
    ctx.stroke();
    ctx.globalAlpha = haloActive ? 1 : 0.78;
    ctx.fillStyle = haloActive ? '#ffffff' : '#fef08a';
    drawFourPointStar(ctx, bx, by - br, haloActive ? 6.5 : 4.2, this.sim.animPhase * 0.6);
    ctx.fill();
    ctx.restore();

    this.drawCrystalChest(ctx, '#fde047');

    // 7. Pegs (flank archway strictly clear of cannon, pet face & keyboard!)
    for (let i = 0; i < this.sim.pegs.length; i++) {
      const peg = this.sim.pegs[i];
      if (peg.hit && peg.hitAge > 0.25) continue;
      const alpha = peg.hit ? Math.max(0, 1 - peg.hitAge / 0.25) : 1;
      const pulse = 1 + Math.sin(peg.pulsePhase) * 0.05 + peg.flash * 0.3;
      const fill =
        peg.kind === 'gold'
          ? '#fbbf24'
          : peg.kind === 'bumper'
            ? '#f472b6'
            : peg.id % 2 === 0
              ? pal.primary
              : pal.secondary;
      const glow = peg.kind === 'gold' ? '#fde047' : peg.kind === 'bumper' ? '#f472b6' : pal.glow;
      ctx.save();
      ctx.globalAlpha = alpha;
      this.drawLuminousOrb(ctx, peg.x, peg.y, peg.r * pulse, fill, glow, peg.kind === 'gold', peg.flash);
      ctx.restore();
    }

    // 8. Shockwaves & Lightning Arcs
    for (let i = 0; i < this.sim.shockwaves.length; i++) {
      const sw = this.sim.shockwaves[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, sw.life / sw.maxLife) * 0.82;
      ctx.beginPath();
      ctx.arc(sw.x, sw.y, sw.r, 0, Math.PI * 2);
      ctx.strokeStyle = sw.color;
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.restore();
    }
    for (let i = 0; i < this.sim.lightningArcs.length; i++) {
      const arc = this.sim.lightningArcs[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, arc.life / arc.maxLife);
      ctx.strokeStyle = arc.color;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      const mx = (arc.x1 + arc.x2) * 0.5 + Math.sin(this.sim.animPhase * 31 + i) * 9;
      const my = (arc.y1 + arc.y2) * 0.5 + Math.cos(this.sim.animPhase * 27 + i) * 9;
      ctx.moveTo(arc.x1, arc.y1);
      ctx.lineTo(mx, my);
      ctx.lineTo(arc.x2, arc.y2);
      ctx.stroke();
      ctx.restore();
    }

    // 9. Manual Crystal Launcher & 1-Bounce Preview (ONLY drawn in Manual mode — Companion stays clean!)
    if (!isCompanion) {
      const lx = this.sim.launchOriginX;
      const ly = this.sim.launchOriginY;
      if (this.sim.phase === 'aiming' && this.sim.marblesLeft > 0) {
        const traj = this.sim.computeAimTrajectory(28);
        ctx.save();
        for (let i = 0; i < traj.points.length; i++) {
          const a = (1 - i / Math.max(1, traj.points.length)) * 0.9;
          const r = Math.max(2.0, 3.4 - i * 0.09);
          ctx.beginPath();
          ctx.arc(traj.points[i].x, traj.points[i].y, r, 0, Math.PI * 2);
          ctx.fillStyle = this.sim.nextBallIsGold
            ? `rgba(253, 224, 71, ${a.toFixed(2)})`
            : `rgba(224, 242, 254, ${a.toFixed(2)})`;
          ctx.fill();
          ctx.strokeStyle = `rgba(15, 23, 42, ${(a * 0.78).toFixed(2)})`;
          ctx.lineWidth = 1.25;
          ctx.stroke();
        }
        if (traj.hitPoint) {
          ctx.beginPath();
          ctx.arc(traj.hitPoint.x, traj.hitPoint.y, 6.2, 0, Math.PI * 2);
          ctx.strokeStyle = 'rgba(15, 23, 42, 0.72)';
          ctx.lineWidth = 3.2;
          ctx.stroke();
          ctx.strokeStyle = this.sim.nextBallIsGold ? '#fde047' : pal.primary;
          ctx.lineWidth = 1.8;
          ctx.stroke();
          for (let i = 0; i < traj.bouncePoints.length; i++) {
            const ba = Math.max(0.28, 0.82 - i * 0.14);
            ctx.beginPath();
            ctx.arc(traj.bouncePoints[i].x, traj.bouncePoints[i].y, 2.5, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(253, 224, 71, ${ba.toFixed(2)})`;
            ctx.fill();
            ctx.strokeStyle = `rgba(15, 23, 42, ${(ba * 0.76).toFixed(2)})`;
            ctx.lineWidth = 1.15;
            ctx.stroke();
          }
        }
        ctx.restore();
      }
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(this.sim.aimAngle - Math.PI * 0.5);
      drawRoundRect(ctx, -5.5, 0, 11, 15, 5);
      ctx.fillStyle = 'rgba(20, 26, 38, 0.88)';
      ctx.fill();
      ctx.strokeStyle = this.sim.nextBallIsGold ? '#fde047' : pal.primary;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
      this.drawLuminousOrb(
        ctx,
        lx,
        ly,
        9.2,
        this.sim.nextBallIsGold ? '#fbbf24' : pal.primary,
        this.sim.nextBallIsGold ? '#fde047' : pal.glow,
        this.sim.nextBallIsGold,
        0.1,
      );
    }

    // 10. Active Marbles & Trails
    for (let i = 0; i < this.sim.marbles.length; i++) {
      const m = this.sim.marbles[i];
      const baseColor =
        m.isGold || m.gateBoosted || m.tailCrit ? '#fde047' : isFever ? '#fb923c' : pal.primary;
      for (let tIdx = 0; tIdx < m.trail.length; tIdx++) {
        const pt = m.trail[tIdx];
        const frac = (tIdx + 1) / (m.trail.length + 1);
        ctx.save();
        ctx.globalAlpha = frac * 0.44;
        ctx.fillStyle = baseColor;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, m.r * frac * 0.85, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      this.drawLuminousOrb(
        ctx,
        m.x,
        m.y,
        m.r,
        baseColor,
        baseColor,
        m.isGold || m.gateBoosted || m.tailCrit,
        m.tailCrit ? 0.25 : 0.15,
      );
    }

    // 11. Particles & Anti-Overlap Floating Score Popups
    for (let i = 0; i < this.sim.particles.length; i++) {
      const p = this.sim.particles[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    for (let i = 0; i < this.sim.floatingTexts.length; i++) {
      const ft = this.sim.floatingTexts[i];
      ctx.save();
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.font = `700 ${Math.round(11.5 * ft.scale)}px system-ui, -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(10, 14, 22, 0.88)';
      ctx.strokeText(ft.text, ft.x, ft.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, ft.x, ft.y);
      ctx.restore();
    }

    // 12. Compact Top HUD Pills
    this.drawTopHud(ctx, w, h, pal, ch, isCompanion);

    ctx.restore();
  }

  private drawTopHud(
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    pal: { primary: string; secondary: string; glow: string },
    ch: { name: string; isPlaza: boolean },
    isCompanion: boolean,
  ): void {
    ctx.save();
    const pillW = Math.min(146, Math.floor((w - 76) * 0.5));
    // Left Score + Gold Peg Objective Pill
    drawRoundRect(ctx, 10, 6, pillW, 24, 12);
    ctx.fillStyle = 'rgba(15, 19, 28, 0.82)';
    ctx.fill();
    ctx.strokeStyle = this.sim.feverTimer > 0 ? 'rgba(251, 146, 60, 0.88)' : 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.font = '700 11.5px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#f8fafc';
    const scoreText = formatPachinkoScore(this.sim.score, getActiveLocale());
    ctx.fillText(scoreText, 20, 22, Math.max(40, pillW - 64));

    ctx.font = '600 10px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'right';
    if (this.sim.combo > 1) {
      ctx.fillStyle = this.sim.combo >= 6 ? '#fb923c' : '#7dd3fc';
      ctx.fillText(`×${this.sim.combo}`, 10 + pillW - 10, 21.5);
    } else {
      const remGold = this.sim.countRemainingGoldPegs();
      ctx.fillStyle = '#fde047';
      ctx.fillText(`⭐ ${this.sim.goldTotalInBoard - remGold}/${this.sim.goldTotalInBoard}`, 10 + pillW - 10, 21.5);
    }

    // Right Pill: Companion Typing Progress & Tail-Ready OR Manual Marbles & Relics
    const rx = w - 10 - pillW;
    drawRoundRect(ctx, rx, 6, pillW, 24, 12);
    ctx.fillStyle = 'rgba(15, 19, 28, 0.82)';
    ctx.fill();
    ctx.strokeStyle =
      isCompanion && this.sim.tailWhipCooldown <= 0
        ? 'rgba(253, 224, 71, 0.45)'
        : 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = 1;
    ctx.stroke();

    if (isCompanion) {
      ctx.font = '700 10.5px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillStyle = pal.primary;
      ctx.fillText(`⌨️ ${this.companionKeyCounter}/${KEYS_PER_COMPANION_LAUNCH}`, rx + 10, 21.5);

      ctx.textAlign = 'right';
      const tailReady = this.sim.tailWhipCooldown <= 0;
      ctx.fillStyle = tailReady ? '#fde047' : 'rgba(203, 213, 225, 0.84)';
      ctx.fillText(tailReady ? '⚡✨' : `⚡ ${this.sim.tailWhipCooldown.toFixed(1)}s`, rx + pillW - 10, 21.5);
    } else {
      ctx.beginPath();
      ctx.arc(rx + 12, 18, 4.4, 0, Math.PI * 2);
      ctx.fillStyle = this.sim.nextBallIsGold ? '#fde047' : pal.primary;
      ctx.fill();

      ctx.font = '700 11px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#f8fafc';
      const ballLabel =
        this.persisted.ruleMode === 'focus' && this.persisted.focusMarbles > this.sim.marblesLeft
          ? `×${this.sim.marblesLeft} (${this.persisted.focusMarbles})`
          : `×${this.sim.marblesLeft}`;
      ctx.fillText(ballLabel, rx + 21, 22);

      const relicIcons: string[] = [];
      this.sim.activeRelics.forEach((_lv, id) => {
        const spec = PACHINKO_RELICS.find((r) => r.id === id);
        if (spec) relicIcons.push(spec.icon);
      });
      ctx.textAlign = 'right';
      if (relicIcons.length > 0) {
        ctx.font = '11.5px system-ui, -apple-system, sans-serif';
        ctx.fillText(relicIcons.join(''), rx + pillW - 9, 22);
      } else if (this.persisted.chargedGoldMarbles > 0) {
        ctx.font = '600 10px system-ui, -apple-system, sans-serif';
        ctx.fillStyle = '#fde047';
        ctx.fillText(`✨×${this.persisted.chargedGoldMarbles}`, rx + pillW - 9, 21.5);
      } else if (ch.isPlaza) {
        ctx.font = '600 9.5px system-ui, -apple-system, sans-serif';
        ctx.fillStyle = pal.primary;
        ctx.fillText(ch.name.slice(0, 6), rx + pillW - 9, 21.5);
      }
    }

    // Hint pill tucked cleanly above catcher when idle at start
    if (
      this.sim.marbles.length === 0 &&
      ((isCompanion && this.sim.score === 0) ||
        (!isCompanion && this.sim.phase === 'aiming' && this.sim.ballsFiredInRun === 0 && this.sim.marblesLeft > 0))
    ) {
      const hint = isCompanion ? t('pachinko.companion_hint') : t('pachinko.aim_hint');
      ctx.font = '600 10px system-ui, -apple-system, sans-serif';
      const tw = Math.min(w - 44, ctx.measureText(hint).width + 20);
      const hy = h - 68;
      drawRoundRect(ctx, (w - tw) * 0.5, hy, tw, 20, 10);
      ctx.fillStyle = 'rgba(12, 16, 26, 0.8)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#e2e8f0';
      ctx.textAlign = 'center';
      ctx.fillText(hint, w * 0.5, hy + 13.5);
    }
    ctx.restore();
  }

  private renderToolbar(): void {
    this.syncGoldEligibility();
    this.barEl.textContent = '';

    const dragBtn = document.createElement('button');
    dragBtn.type = 'button';
    dragBtn.className = 'pachinko-bar-btn pachinko-drag-handle';
    dragBtn.textContent = '⠿';
    dragBtn.title = t('pachinko.drag_title');
    dragBtn.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      this.callbacks.onDragWindowRequested?.();
    });
    this.barEl.appendChild(dragBtn);

    // Companion vs Manual instant toggle pill (mirrors Fishing companion/manual UX!)
    const playBtn = document.createElement('button');
    playBtn.type = 'button';
    playBtn.className =
      this.persisted.playMode === 'companion'
        ? 'pachinko-bar-btn pachinko-play-pill is-companion'
        : 'pachinko-bar-btn pachinko-play-pill';
    playBtn.textContent =
      this.persisted.playMode === 'companion' ? t('pachinko.play_companion') : t('pachinko.play_manual');
    playBtn.title = t('pachinko.play_mode_switch_tip');
    playBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      playBtn.blur();
      this.setPlayMode(this.persisted.playMode === 'companion' ? 'manual' : 'companion');
    });
    this.barEl.appendChild(playBtn);

    const boardSpec = PACHINKO_BOARDS.find((b) => b.id === this.persisted.boardId) ?? PACHINKO_BOARDS[0];
    const boardBtn = document.createElement('button');
    boardBtn.type = 'button';
    boardBtn.className = 'pachinko-bar-btn';
    boardBtn.textContent = `${boardSpec.icon} ${t(boardSpec.shortNameKey)}`;
    boardBtn.title = `${t(boardSpec.nameKey)} · ${t('pachinko.switch_board')}`;
    boardBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      boardBtn.blur();
      const idx = PACHINKO_BOARDS.findIndex((b) => b.id === this.persisted.boardId);
      const next = PACHINKO_BOARDS[(idx + 1) % PACHINKO_BOARDS.length];
      this.setBoard(next.id);
    });
    this.barEl.appendChild(boardBtn);

    const themeSpec = PACHINKO_THEMES.find((x) => x.id === this.persisted.themeId) ?? PACHINKO_THEMES[0];
    const themeBtn = document.createElement('button');
    themeBtn.type = 'button';
    themeBtn.className = 'pachinko-bar-btn';
    themeBtn.textContent = themeSpec.icon;
    themeBtn.title = `${t(themeSpec.unlockHintKey)} (${this.persisted.unlockedThemes.length}/${PACHINKO_THEMES.length})`;
    themeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      themeBtn.blur();
      const unlocked = this.persisted.unlockedThemes;
      const idx = unlocked.indexOf(this.persisted.themeId);
      const next = unlocked[(idx + 1) % unlocked.length] ?? 'skin_sync';
      this.setTheme(next);
    });
    this.barEl.appendChild(themeBtn);

    if (this.persisted.starOrbitTier > 0) {
      const orbitBtn = document.createElement('button');
      orbitBtn.type = 'button';
      orbitBtn.className = this.persisted.wearStarOrbit
        ? 'pachinko-bar-btn pachinko-orbit-btn is-on'
        : 'pachinko-bar-btn pachinko-orbit-btn';
      orbitBtn.textContent = `🪐${this.persisted.starOrbitTier}`;
      orbitBtn.title = t('pachinko.star_orbit_toggle_tip', { tier: String(this.persisted.starOrbitTier) });
      orbitBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        orbitBtn.blur();
        this.setWearStarOrbit(!this.persisted.wearStarOrbit);
      });
      this.barEl.appendChild(orbitBtn);
    }

    if (this.persisted.playMode === 'manual') {
      const modeBtn = document.createElement('button');
      modeBtn.type = 'button';
      modeBtn.className = 'pachinko-bar-btn';
      modeBtn.textContent = this.persisted.ruleMode === 'focus' ? '⌨️' : '☕';
      modeBtn.title =
        this.persisted.ruleMode === 'focus' ? t('pachinko.mode_focus') : t('pachinko.mode_casual');
      modeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        modeBtn.blur();
        this.setRuleMode(this.persisted.ruleMode === 'focus' ? 'casual' : 'focus');
      });
      this.barEl.appendChild(modeBtn);
    }

    const restartBtn = document.createElement('button');
    restartBtn.type = 'button';
    restartBtn.className = 'pachinko-bar-btn';
    restartBtn.textContent = '↻';
    restartBtn.title = t('pachinko.restart_run');
    restartBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      restartBtn.blur();
      this.beginFreshRun();
      this.renderToolbar();
      this.emitSnapshot();
      this.wakeLoop();
    });
    this.barEl.appendChild(restartBtn);

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'pachinko-bar-btn pachinko-bar-close';
    closeBtn.textContent = '×';
    closeBtn.title = t('pachinko.close_title');
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeBtn.blur();
      this.callbacks.onExitRequested();
    });
    this.barEl.appendChild(closeBtn);
  }

  private syncModalUI(): void {
    const suppressModal = this.persisted.playMode === 'companion';
    const key = suppressModal
      ? 'none'
      : this.sim.phase === 'draft'
        ? `draft:${this.sim.draftOptions.map((o) => `${o.spec.id}${o.nextLevel}`).join(',')}`
        : this.sim.phase === 'round_over'
          ? `over:${this.sim.score}:${this.sim.marblesLeft}:${this.persisted.ruleMode}:${this.persisted.focusMarbles > 0 ? 1 : 0}:${this.persisted.typingProgress}:${this.lastRunWasNewRecord ? 1 : 0}:${this.lastRunNewlyUnlockedThemes.join(',')}`
          : 'none';
    if (key === this.lastModalKey) return;
    this.lastModalKey = key;

    if (key === 'none') {
      this.modalEl.classList.add('hidden');
      this.modalEl.textContent = '';
      if (this.lastModalOpen) {
        this.lastModalOpen = false;
        this.callbacks.onModalStateChange?.(false);
      }
      return;
    }

    this.modalEl.textContent = '';
    this.modalEl.classList.remove('hidden');
    if (!this.lastModalOpen) {
      this.lastModalOpen = true;
      this.callbacks.onModalStateChange?.(true);
    }

    if (this.sim.phase === 'draft') {
      const title = document.createElement('div');
      title.className = 'pachinko-modal-title';
      title.textContent = t('pachinko.draft_title');
      this.modalEl.appendChild(title);

      const grid = document.createElement('div');
      grid.className = 'pachinko-relic-grid';
      const cardCount = Math.max(1, Math.min(3, this.sim.draftOptions.length));
      grid.style.gridTemplateColumns = `repeat(${cardCount}, minmax(0, 1fr))`;
      for (let i = 0; i < this.sim.draftOptions.length; i++) {
        const opt = this.sim.draftOptions[i];
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'pachinko-relic-card';
        card.dataset.relicId = opt.spec.id;
        card.style.borderColor = opt.spec.color;

        const top = document.createElement('div');
        top.className = 'pachinko-relic-head';
        const keyBadge = document.createElement('span');
        keyBadge.className = 'pachinko-relic-key';
        keyBadge.textContent = `${i + 1}`;
        const iconSpan = document.createElement('span');
        iconSpan.textContent = opt.spec.icon;
        const lvSpan = document.createElement('span');
        lvSpan.className = 'pachinko-relic-lv';
        lvSpan.textContent = `Lv.${opt.nextLevel}`;
        top.appendChild(keyBadge);
        top.appendChild(iconSpan);
        top.appendChild(lvSpan);

        const nameEl = document.createElement('div');
        nameEl.className = 'pachinko-relic-name';
        nameEl.textContent = t(opt.spec.nameKey);

        const descEl = document.createElement('div');
        descEl.className = 'pachinko-relic-desc';
        descEl.textContent = t(opt.spec.descKey);

        card.appendChild(top);
        card.appendChild(nameEl);
        card.appendChild(descEl);
        card.addEventListener('click', (e) => {
          e.stopPropagation();
          if (this.sim.chooseDraftRelic(opt.spec.id)) {
            this.audio.playPegHit(4, true);
            this.syncModalUI();
            this.renderToolbar();
            this.emitSnapshot();
          }
        });
        grid.appendChild(card);
      }
      this.modalEl.appendChild(grid);
      return;
    }

    // Round Over celebration & summary card
    const isOutFocus = this.persisted.ruleMode === 'focus' && this.persisted.focusMarbles <= 0;
    const headRow = document.createElement('div');
    headRow.className = 'pachinko-modal-title';
    headRow.textContent = isOutFocus ? t('pachinko.focus_empty_title') : t('pachinko.round_over_title');
    if (!isOutFocus && this.lastRunWasNewRecord) {
      const badge = document.createElement('span');
      badge.className = 'pachinko-new-record-badge';
      badge.textContent = t('pachinko.new_record');
      headRow.appendChild(badge);
    }
    this.modalEl.appendChild(headRow);

    const loc = getActiveLocale();
    const stats = document.createElement('div');
    stats.className = 'pachinko-summary-stats';
    stats.textContent = isOutFocus
      ? t('pachinko.focus_empty_hint', {
          left: String(Math.max(1, 150 - this.persisted.typingProgress)),
        })
      : t('pachinko.round_over_stats', {
          score: formatPachinkoScore(this.sim.score, loc),
          best: formatPachinkoScore(this.persisted.highScore, loc),
          combo: String(this.sim.bestRunCombo),
        });
    this.modalEl.appendChild(stats);

    if (!isOutFocus && this.sim.activeRelics.size > 0) {
      const relicRow = document.createElement('div');
      relicRow.className = 'pachinko-summary-relics';
      this.sim.activeRelics.forEach((lv, id) => {
        const spec = PACHINKO_RELICS.find((r) => r.id === id);
        if (!spec) return;
        const pill = document.createElement('span');
        pill.className = 'pachinko-summary-relic-pill';
        pill.textContent = `${spec.icon} ${t(spec.nameKey)} Lv.${lv}`;
        relicRow.appendChild(pill);
      });
      this.modalEl.appendChild(relicRow);
    }

    if (!isOutFocus && this.lastRunNewlyUnlockedThemes.length > 0) {
      const unlockedId = this.lastRunNewlyUnlockedThemes[0];
      const spec = PACHINKO_THEMES.find((x) => x.id === unlockedId);
      if (spec) {
        const unlockRow = document.createElement('div');
        unlockRow.className = 'pachinko-unlock-banner';
        const txt = document.createElement('span');
        const cleanThemeName = t(spec.unlockHintKey)
          .split('（')[0]
          .split('(')[0]
          .replace(spec.icon, '')
          .trim();
        txt.textContent = t('pachinko.theme_unlocked_toast', { icon: spec.icon, name: cleanThemeName });
        const equipBtn = document.createElement('button');
        equipBtn.type = 'button';
        equipBtn.className = 'pachinko-unlock-equip-btn';
        equipBtn.textContent = t('pachinko.equip_now');
        equipBtn.addEventListener('click', (e) => {
          e.stopPropagation();
          this.setTheme(unlockedId);
          equipBtn.textContent = '✓';
          equipBtn.disabled = true;
        });
        unlockRow.appendChild(txt);
        unlockRow.appendChild(equipBtn);
        this.modalEl.appendChild(unlockRow);
      }
    }

    const actions = document.createElement('div');
    actions.className = 'pachinko-summary-actions';
    const playBtn = document.createElement('button');
    playBtn.type = 'button';
    playBtn.className = 'pachinko-primary-btn';
    playBtn.textContent = isOutFocus ? t('pachinko.switch_to_casual') : t('pachinko.play_again');
    playBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (isOutFocus) {
        this.setRuleMode('casual');
      } else {
        this.beginFreshRun();
        this.renderToolbar();
        this.emitSnapshot();
        this.wakeLoop();
      }
    });
    actions.appendChild(playBtn);

    const exitBtn = document.createElement('button');
    exitBtn.type = 'button';
    exitBtn.className = 'pachinko-secondary-btn';
    exitBtn.textContent = t('pachinko.exit_btn');
    exitBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.callbacks.onExitRequested();
    });
    actions.appendChild(exitBtn);
    this.modalEl.appendChild(actions);
  }

  private getLocalPoint(e: PointerEvent | MouseEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * this.width,
      y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * this.height,
    };
  }

  private readonly onPointerMove = (e: PointerEvent): void => {
    if (!this.active || this.persisted.playMode !== 'manual') return;
    if (this.sim.phase === 'aiming') {
      const pt = this.getLocalPoint(e);
      this.sim.setAimTarget(pt.x, pt.y);
      this.wakeLoop();
    }
  };

  private readonly onPointerDown = (e: PointerEvent): void => {
    if (!this.active || this.persisted.playMode !== 'manual') return;
    const activeEl = typeof document !== 'undefined' ? (document.activeElement as HTMLElement | null) : null;
    if (activeEl && activeEl !== document.body && typeof activeEl.blur === 'function') {
      activeEl.blur();
    }
    if (e.button === 2) return;
    if (e.button === 1 || e.altKey) {
      e.preventDefault();
      this.callbacks.onDragWindowRequested?.();
      return;
    }
    if (e.button !== 0) return;
    if (this.sim.phase === 'aiming') {
      const pt = this.getLocalPoint(e);
      this.pointerDownPos = pt;
      this.sim.setAimTarget(pt.x, pt.y);
      e.preventDefault();
      e.stopPropagation();
      this.wakeLoop();
    }
  };

  private readonly onPointerUp = (e: PointerEvent): void => {
    if (!this.active || this.persisted.playMode !== 'manual' || e.button !== 0) return;
    if (!this.pointerDownPos) {
      // macOS Accessory WKWebView fallback when first pointerdown is absorbed
      if (e.target !== this.canvas || this.sim.phase !== 'aiming') return;
    }
    const pt = this.getLocalPoint(e);
    this.pointerDownPos = null;
    if (this.sim.phase === 'aiming') {
      this.sim.setAimTarget(pt.x, pt.y);
      this.tryLaunch();
      e.preventDefault();
      e.stopPropagation();
    }
  };

  private readonly onPointerCancel = (): void => {
    this.pointerDownPos = null;
  };

  private readonly onContextMenu = (e: MouseEvent): void => {
    if (!this.active) return;
    this.pointerDownPos = null;
    e.preventDefault();
    e.stopPropagation();
    this.callbacks.onContextMenuRequested?.(e.clientX, e.clientY);
  };

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    if (!this.active || this.persisted.playMode !== 'manual') return;
    const targetEl =
      e.target && (e.target as Node).nodeType === 1
        ? (e.target as Element)
        : typeof document !== 'undefined'
          ? document.activeElement
          : null;
    const onInteractiveControl = Boolean(
      targetEl &&
        typeof targetEl.closest === 'function' &&
        targetEl.closest('button, a, input, select, textarea, [role="button"]'),
    );
    if (e.key === 'Escape') {
      e.preventDefault();
      this.callbacks.onExitRequested();
    } else if (this.sim.phase === 'aiming') {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        this.sim.nudgeAim(0.08);
        this.wakeLoop();
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        this.sim.nudgeAim(-0.08);
        this.wakeLoop();
      } else if (e.key === ' ' || e.key === 'Enter') {
        if (onInteractiveControl) return;
        e.preventDefault();
        this.tryLaunch();
      }
    } else if (this.sim.phase === 'draft') {
      const idx = e.key === '1' ? 0 : e.key === '2' ? 1 : e.key === '3' ? 2 : -1;
      if (idx >= 0 && this.sim.draftOptions[idx]) {
        e.preventDefault();
        if (this.sim.chooseDraftRelic(this.sim.draftOptions[idx].spec.id)) {
          this.audio.playPegHit(4, true);
          this.syncModalUI();
          this.renderToolbar();
          this.emitSnapshot();
          this.wakeLoop();
        }
      }
    } else if (this.sim.phase === 'round_over' && (e.key === ' ' || e.key === 'Enter')) {
      if (onInteractiveControl) return;
      e.preventDefault();
      const isOutFocus = this.persisted.ruleMode === 'focus' && this.persisted.focusMarbles <= 0;
      if (isOutFocus) {
        this.setRuleMode('casual');
      } else {
        this.beginFreshRun();
        this.renderToolbar();
        this.emitSnapshot();
        this.wakeLoop();
      }
    }
  };

  private bindEvents(): void {
    this.canvas.addEventListener('pointermove', this.onPointerMove);
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerCancel);
    this.canvas.addEventListener('contextmenu', this.onContextMenu);
    window.addEventListener('keydown', this.onKeyDown);
  }

  dispose(): void {
    this.stop();
    this.lootPillEl?.remove();
    this.lootPillEl = null;
    this.canvas.removeEventListener('pointermove', this.onPointerMove);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerCancel);
    this.canvas.removeEventListener('contextmenu', this.onContextMenu);
    window.removeEventListener('keydown', this.onKeyDown);
  }
}

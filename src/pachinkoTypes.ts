export type PachinkoRuleMode = 'casual' | 'focus';
export type PachinkoPlayMode = 'companion' | 'manual';
export type PachinkoBoardId = 'archway' | 'constellation' | 'cascade' | 'crown_vault';
export type PachinkoThemeId = 'skin_sync' | 'starlight' | 'sakura' | 'cyber' | 'koi' | 'prism';
export type PachinkoRelicId =
  | 'chain_bolt'
  | 'head_split'
  | 'midas_touch'
  | 'magnet_pull'
  | 'hyper_bumper'
  | 'combo_surge'
  | 'portal_loop'
  | 'prism_echo';

export type PachinkoHeadwearTier = 'none' | 'crown' | 'hat' | 'tall';
export type PachinkoStarOrbitTier = 0 | 1 | 2 | 3 | 4;
export type PachinkoTreatFlavor = 'chicken' | 'salmon' | 'lobster';

export type PachinkoPetAction =
  | 'charge'
  | 'bat'
  | 'combo_happy'
  | 'fever_dance'
  | 'miss_pout'
  | 'dizzy';

export interface PachinkoGlobalKeyInput {
  vk: number;
  /** Normalized keyboard X coordinate in [0.12, 0.88]. */
  keyNormX: number;
  isLeftHalf: boolean;
  isTailKey: boolean;
  isEnterOrSpace: boolean;
}

export interface PachinkoGlobalMouseInput {
  button: 'left' | 'right' | 'middle' | 'wheel';
  /** Normalized launch/ripple X coordinate in [0.12, 0.88]. */
  normX: number;
  /** Weighted progress toward KEYS_PER_COMPANION_LAUNCH (mouse clicks count 4x vs single keys). */
  weight: number;
  triggerTailWhip?: boolean;
}

export const PACHINKO_STORAGE_KEY = 'kurocat_pachinko_v1';
export const PACHINKO_CHANNEL_NAME = 'kurocat-pachinko-v1';
export const KEYS_PER_PACHINKO_MARBLE = 150;
export const KEYS_PER_GOLD_CHARGE = 120;
export const KEYS_PER_COMPANION_LAUNCH = 12;
/** Mouse clicks happen much less often than typing: 3 clicks (3 * 4 = 12) launch a companion starball! */
export const MOUSE_CLICK_COMPANION_WEIGHT = 4;
/** Silent Gold/Focus marble charge weight per mouse click (4x a single keystroke). */
export const MOUSE_CLICK_CHARGE_WEIGHT = 4;
export const MOUSE_WHEEL_COMPANION_WEIGHT = 1;
export const INITIAL_FOCUS_MARBLES = 5;
export const MAX_CHARGED_GOLD_MARBLES = 5;
export const MARBLES_PER_RUN = 5;
export const MAX_ACTIVE_RELICS = 3;

export interface PachinkoCharacterTheme {
  id: string;
  name: string;
  isPlaza: boolean;
  is3d: boolean;
  primary: string;
  secondary: string;
  glow: string;
  headwearTier: PachinkoHeadwearTier;
}

export interface PachinkoRelicSpec {
  id: PachinkoRelicId;
  icon: string;
  color: string;
  nameKey: string;
  descKey: string;
}

export interface PachinkoThemeSpec {
  id: PachinkoThemeId;
  icon: string;
  primary: string;
  secondary: string;
  glow: string;
  unlockHintKey: string;
  unlockScore?: number;
  unlockCombo?: number;
}

export interface PachinkoBoardSpec {
  id: PachinkoBoardId;
  icon: string;
  nameKey: string;
  shortNameKey: string;
}

export interface PachinkoFloatingLabels {
  fever: string;
  typingFever: string;
  headBonk: string;
  split: string;
  freeBall: string;
  cornerBonus: string;
  portal: string;
  boardClear: string;
  twinLink: string;
  gateBoost: string;
  midasBurst: string;
  tailWhip: string;
  flipperSave: string;
  chestCrack: string;
  orbitLevelUp: string;
}

export const DEFAULT_FLOATING_LABELS: PachinkoFloatingLabels = {
  fever: '🔥 FEVER ×2!',
  typingFever: '⌨️ FLOW FEVER ×2!',
  headBonk: '⚡ CRIT',
  split: '🌈 SPLIT!',
  freeBall: '✨ +1 BALL!',
  cornerBonus: '💫 +25%',
  portal: '🌀 WARP!',
  boardClear: '🌟 AURORA CLEAR!',
  twinLink: '✨ LINK!',
  gateBoost: '👑 ×2 GATE!',
  midasBurst: '⭐ MIDAS!',
  tailWhip: '🐾 TAIL CRIT ×2!',
  flipperSave: '⚡ SAVE!',
  chestCrack: '🎁 CHEST!',
  orbitLevelUp: '✨ ORBIT LV.{tier}!',
};

export const PACHINKO_RELICS: readonly PachinkoRelicSpec[] = [
  { id: 'chain_bolt', icon: '⚡', color: '#38bdf8', nameKey: 'pachinko.relic_chain_bolt', descKey: 'pachinko.relic_chain_bolt_desc' },
  { id: 'head_split', icon: '🌈', color: '#f472b6', nameKey: 'pachinko.relic_head_split', descKey: 'pachinko.relic_head_split_desc' },
  { id: 'midas_touch', icon: '⭐', color: '#fbbf24', nameKey: 'pachinko.relic_midas_touch', descKey: 'pachinko.relic_midas_touch_desc' },
  { id: 'magnet_pull', icon: '🧲', color: '#a78bfa', nameKey: 'pachinko.relic_magnet_pull', descKey: 'pachinko.relic_magnet_pull_desc' },
  { id: 'hyper_bumper', icon: '🍄', color: '#fb7185', nameKey: 'pachinko.relic_hyper_bumper', descKey: 'pachinko.relic_hyper_bumper_desc' },
  { id: 'combo_surge', icon: '🔥', color: '#fb923c', nameKey: 'pachinko.relic_combo_surge', descKey: 'pachinko.relic_combo_surge_desc' },
  { id: 'portal_loop', icon: '🌀', color: '#2dd4bf', nameKey: 'pachinko.relic_portal_loop', descKey: 'pachinko.relic_portal_loop_desc' },
  { id: 'prism_echo', icon: '💎', color: '#60a5fa', nameKey: 'pachinko.relic_prism_echo', descKey: 'pachinko.relic_prism_echo_desc' },
];

export const PACHINKO_BOARDS: readonly PachinkoBoardSpec[] = [
  { id: 'archway', icon: '🏛️', nameKey: 'pachinko.board_archway', shortNameKey: 'pachinko.board_archway_short' },
  { id: 'constellation', icon: '✨', nameKey: 'pachinko.board_constellation', shortNameKey: 'pachinko.board_constellation_short' },
  { id: 'cascade', icon: '🌊', nameKey: 'pachinko.board_cascade', shortNameKey: 'pachinko.board_cascade_short' },
  { id: 'crown_vault', icon: '👑', nameKey: 'pachinko.board_crown_vault', shortNameKey: 'pachinko.board_crown_vault_short' },
];

export const PACHINKO_THEMES: readonly PachinkoThemeSpec[] = [
  { id: 'skin_sync', icon: '🎨', primary: '#6ee7b7', secondary: '#93c5fd', glow: '#38bdf8', unlockHintKey: 'pachinko.theme_skin_sync' },
  { id: 'starlight', icon: '✨', primary: '#7dd3fc', secondary: '#c4b5fd', glow: '#38bdf8', unlockHintKey: 'pachinko.theme_starlight' },
  { id: 'sakura', icon: '🌸', primary: '#f9a8d4', secondary: '#fde68a', glow: '#f472b6', unlockHintKey: 'pachinko.theme_sakura', unlockScore: 1500 },
  { id: 'cyber', icon: '⚡', primary: '#22d3ee', secondary: '#e879f9', glow: '#06b6d4', unlockHintKey: 'pachinko.theme_cyber', unlockScore: 5000 },
  { id: 'koi', icon: '🎏', primary: '#fb923c', secondary: '#fde047', glow: '#f59e0b', unlockHintKey: 'pachinko.theme_koi', unlockScore: 12000 },
  { id: 'prism', icon: '💎', primary: '#c084fc', secondary: '#5eead4', glow: '#a855f7', unlockHintKey: 'pachinko.theme_prism', unlockCombo: 12 },
];

export interface PachinkoPersistedState {
  ruleMode: PachinkoRuleMode;
  playMode: PachinkoPlayMode;
  boardId: PachinkoBoardId;
  themeId: PachinkoThemeId;
  highScore: number;
  bestCombo: number;
  bestSingleBall: number;
  totalScore: number;
  totalPegsHit: number;
  runsPlayed: number;
  boardsCleared: number;
  chestsCracked: number;
  treatsEarned: number;
  typingLaunches: number;
  typingProgress: number;
  typingTotalKeys: number;
  goldChargeProgress: number;
  focusMarbles: number;
  chargedGoldMarbles: number;
  starOrbitTier: PachinkoStarOrbitTier;
  wearStarOrbit: boolean;
  /** Whether synthetic key/tail actions driven by MCP / AI coding companion also trigger Starlight Pachinko. */
  mcpTrigger: boolean;
  discoveredRelics: PachinkoRelicId[];
  unlockedThemes: PachinkoThemeId[];
  /** Monotonic save revision so older WebView profiles cannot overwrite newer balances/preferences. */
  stateRevision: number;
}

export interface PachinkoSnapshot extends PachinkoPersistedState {
  active: boolean;
  currentScore: number;
  currentCombo: number;
  marblesLeft: number;
  feverActive: boolean;
  typingCps: number;
}

export type PachinkoMenuCommand =
  | { action: 'toggle' }
  | { action: 'start' }
  | { action: 'stop' }
  | { action: 'set-rule-mode'; mode: PachinkoRuleMode }
  | { action: 'set-play-mode'; mode: PachinkoPlayMode }
  | { action: 'set-board'; boardId: PachinkoBoardId }
  | { action: 'set-theme'; themeId: PachinkoThemeId }
  | { action: 'set-wear-star-orbit'; wear: boolean }
  | { action: 'set-mcp-trigger'; enabled: boolean };

export interface PachinkoCallbacks {
  onSnapshotChange(snapshot: PachinkoSnapshot): void;
  onExitRequested(): void;
  onDragWindowRequested?: () => void;
  onContextMenuRequested?: (clientX: number, clientY: number) => void;
  onTriggerPetReaction(kind: 'boop' | 'happy' | 'curious', intensity?: number): void;
  onPetAction?: (
    action: PachinkoPetAction,
    opts?: { side?: -1 | 1; intensity?: number; durationMs?: number },
  ) => void;
  onGazeTarget?: (nx: number | null, ny?: number) => void;
  onPlayModeChange?: (mode: PachinkoPlayMode) => void;
  onModalStateChange?: (open: boolean) => void;
  onWearStarOrbitChange?: (wear: boolean, tier: PachinkoStarOrbitTier) => void;
  onGrantTreatReward?: (flavor: PachinkoTreatFlavor, luckyCasts: number, source: 'chest' | 'clear') => void;
  onQuickFeedTreat?: (flavor: PachinkoTreatFlavor) => void;
  canFeedCatTreat?: () => boolean;
  getFpsCap?: () => number;
  isGpuEco?: () => boolean;
  getCharacterTheme(): PachinkoCharacterTheme;
  isSoundMuted(): boolean;
  getSoundVolume(): number;
}

export const DEFAULT_PACHINKO_PERSISTED: PachinkoPersistedState = {
  ruleMode: 'casual',
  playMode: 'companion',
  boardId: 'archway',
  themeId: 'skin_sync',
  highScore: 0,
  bestCombo: 0,
  bestSingleBall: 0,
  totalScore: 0,
  totalPegsHit: 0,
  runsPlayed: 0,
  boardsCleared: 0,
  chestsCracked: 0,
  treatsEarned: 0,
  typingLaunches: 0,
  typingProgress: 0,
  typingTotalKeys: 0,
  goldChargeProgress: 0,
  focusMarbles: INITIAL_FOCUS_MARBLES,
  chargedGoldMarbles: 1,
  starOrbitTier: 0,
  wearStarOrbit: false,
  mcpTrigger: true,
  discoveredRelics: [],
  unlockedThemes: ['skin_sync', 'starlight'],
  stateRevision: 0,
};

const VALID_BOARDS: readonly PachinkoBoardId[] = ['archway', 'constellation', 'cascade', 'crown_vault'];
const VALID_THEMES: readonly PachinkoThemeId[] = ['skin_sync', 'starlight', 'sakura', 'cyber', 'koi', 'prism'];
const VALID_RELICS: readonly PachinkoRelicId[] = [
  'chain_bolt',
  'head_split',
  'midas_touch',
  'magnet_pull',
  'hyper_bumper',
  'combo_surge',
  'portal_loop',
  'prism_echo',
];

export const MAX_PACHINKO_SCORE = Number.MAX_SAFE_INTEGER;

export function clampPachinkoScore(raw: unknown): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) {
    return n === Infinity ? MAX_PACHINKO_SCORE : 0;
  }
  if (n <= 0) return 0;
  return Math.min(MAX_PACHINKO_SCORE, Math.floor(n));
}

export function addPachinkoScore(current: number, delta: number): number {
  const base = clampPachinkoScore(current);
  const inc = clampPachinkoScore(delta);
  if (inc >= MAX_PACHINKO_SCORE - base) return MAX_PACHINKO_SCORE;
  return base + inc;
}

interface ScoreUnitTier {
  readonly threshold: number;
  readonly unit: string;
}

const SI_SCORE_TIERS: readonly ScoreUnitTier[] = [
  { threshold: 1e3, unit: 'K' },
  { threshold: 1e6, unit: 'M' },
  { threshold: 1e9, unit: 'B' },
  { threshold: 1e12, unit: 'T' },
  { threshold: 1e15, unit: 'Qa' },
];

const ZH_CN_SCORE_TIERS: readonly ScoreUnitTier[] = [
  { threshold: 1e4, unit: '万' },
  { threshold: 1e8, unit: '亿' },
  { threshold: 1e12, unit: '兆' },
];

const ZH_TW_SCORE_TIERS: readonly ScoreUnitTier[] = [
  { threshold: 1e4, unit: '萬' },
  { threshold: 1e8, unit: '億' },
  { threshold: 1e12, unit: '兆' },
];

const JA_SCORE_TIERS: readonly ScoreUnitTier[] = [
  { threshold: 1e4, unit: '万' },
  { threshold: 1e8, unit: '億' },
  { threshold: 1e12, unit: '兆' },
];

const KO_SCORE_TIERS: readonly ScoreUnitTier[] = [
  { threshold: 1e4, unit: '만' },
  { threshold: 1e8, unit: '억' },
  { threshold: 1e12, unit: '조' },
];

function resolveScoreTiers(locale?: string): readonly ScoreUnitTier[] {
  const norm = (locale || '').trim().replace(/_/g, '-').toLowerCase();
  if (norm.startsWith('zh')) {
    const parts = norm.split('-');
    const isTrad = parts.some((p) => p === 'tw' || p === 'hk' || p === 'mo' || p === 'hant');
    return isTrad ? ZH_TW_SCORE_TIERS : ZH_CN_SCORE_TIERS;
  }
  if (norm.startsWith('ja')) return JA_SCORE_TIERS;
  if (norm.startsWith('ko')) return KO_SCORE_TIERS;
  return SI_SCORE_TIERS;
}

/**
 * Formats large Pachinko scores into compact, HUD-safe strings with automatic unit scaling
 * (万/亿/兆 for CJK, K/M/B/T/Qa for Latin/Cyrillic) at >= 10,000 so scores never overflow.
 */
export function formatPachinkoScore(raw: number, locale?: string): string {
  const n = clampPachinkoScore(raw);
  if (n < 10_000) return String(n);
  const tiers = resolveScoreTiers(locale);
  let tierIdx = 0;
  for (let i = tiers.length - 1; i >= 0; i--) {
    if (n >= tiers[i].threshold) {
      tierIdx = i;
      break;
    }
  }
  const formatAt = (idx: number): { text: string; promoted: boolean } => {
    const { threshold, unit } = tiers[idx];
    const scaled = n / threshold;
    const decimals = scaled >= 100 ? 0 : scaled >= 10 ? 1 : 2;
    const factor = decimals === 0 ? 1 : decimals === 1 ? 10 : 100;
    const rounded = Math.round(scaled * factor) / factor;
    if (idx + 1 < tiers.length && rounded * threshold >= tiers[idx + 1].threshold) {
      return { text: '', promoted: true };
    }
    const numStr = rounded.toFixed(decimals).replace(/\.0+$|(\.\d*[1-9])0+$/, '$1');
    return { text: `${numStr}${unit}`, promoted: false };
  };
  let res = formatAt(tierIdx);
  if (res.promoted && tierIdx + 1 < tiers.length) {
    res = formatAt(tierIdx + 1);
  }
  return res.text;
}

function nonNegInt(raw: unknown, fallback = 0, max = 999_999_999): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.min(max, Math.floor(n));
}

/**
 * Computes the wearable Starlight Orbit evolution tier (0 = locked, 1..4 = unlocked & evolving).
 * Milestones are deliberately rewarding so players visibly transform their pet early and keep evolving!
 */
export function computeStarOrbitTier(
  totalScore: number,
  boardsCleared: number,
  bestCombo: number,
  discoveredRelicsCount: number,
  existingTier: PachinkoStarOrbitTier = 0,
): PachinkoStarOrbitTier {
  let tier: PachinkoStarOrbitTier = existingTier;
  if (totalScore >= 800 || boardsCleared >= 1) tier = Math.max(tier, 1) as PachinkoStarOrbitTier;
  if (totalScore >= 3000 || boardsCleared >= 3) tier = Math.max(tier, 2) as PachinkoStarOrbitTier;
  if (totalScore >= 9000 || bestCombo >= 8) tier = Math.max(tier, 3) as PachinkoStarOrbitTier;
  if (totalScore >= 20000 || boardsCleared >= 10 || discoveredRelicsCount >= PACHINKO_RELICS.length) {
    tier = Math.max(tier, 4) as PachinkoStarOrbitTier;
  }
  return tier;
}

/**
 * Ensures any Skin Plaza or built-in hex color becomes a luminous, jewel-like peg/glow tone
 * (clamping HSL lightness >= 0.64 and saturation >= 0.52 so dark coats/eyes never look muddy).
 */
export function ensureLuminousHex(rawHex: unknown, fallback: string): string {
  const clean = typeof rawHex === 'string' ? rawHex.trim() : '';
  const m = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.exec(clean);
  if (!m) return fallback;
  const hStr = m[1].length === 3
    ? m[1][0] + m[1][0] + m[1][1] + m[1][1] + m[1][2] + m[1][2]
    : m[1];
  const r = parseInt(hStr.slice(0, 2), 16) / 255;
  const g = parseInt(hStr.slice(2, 4), 16) / 255;
  const b = parseInt(hStr.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  if (d < 0.04 && max < 0.28) return fallback;

  let h = 0;
  let l = (max + min) * 0.5;
  let s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  if (d !== 0) {
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    else if (max === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
  }
  s = Math.max(0.55, Math.min(0.92, s));
  l = Math.max(0.64, Math.min(0.78, l));

  const hue2rgb = (p: number, q: number, tVal: number) => {
    let tt = tVal;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const toHex = (v: number) => Math.round(Math.max(0, Math.min(255, v * 255))).toString(16).padStart(2, '0');
  return `#${toHex(hue2rgb(p, q, h + 1 / 3))}${toHex(hue2rgb(p, q, h))}${toHex(hue2rgb(p, q, h - 1 / 3))}`;
}

export function computeUnlockedThemes(
  totalScore: number,
  bestCombo: number,
  existing: readonly PachinkoThemeId[] = [],
): PachinkoThemeId[] {
  const out = new Set<PachinkoThemeId>(['skin_sync', 'starlight']);
  for (let i = 0; i < existing.length; i++) {
    const id = existing[i];
    if (VALID_THEMES.indexOf(id) >= 0) out.add(id);
  }
  for (let i = 0; i < PACHINKO_THEMES.length; i++) {
    const spec = PACHINKO_THEMES[i];
    if (spec.unlockScore !== undefined && totalScore >= spec.unlockScore) out.add(spec.id);
    if (spec.unlockCombo !== undefined && bestCombo >= spec.unlockCombo) out.add(spec.id);
  }
  return Array.from(out);
}

export function normalizePachinkoPersisted(raw: unknown): PachinkoPersistedState {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_PACHINKO_PERSISTED,
      discoveredRelics: [],
      unlockedThemes: ['skin_sync', 'starlight'],
    };
  }
  const obj = raw as Record<string, unknown>;
  const ruleMode: PachinkoRuleMode = obj.ruleMode === 'focus' ? 'focus' : 'casual';
  const playMode: PachinkoPlayMode = obj.playMode === 'manual' ? 'manual' : 'companion';
  const boardId: PachinkoBoardId =
    typeof obj.boardId === 'string' && VALID_BOARDS.indexOf(obj.boardId as PachinkoBoardId) >= 0
      ? (obj.boardId as PachinkoBoardId)
      : 'archway';
  const totalScore = clampPachinkoScore(obj.totalScore);
  const bestCombo = nonNegInt(obj.bestCombo, 0, 9999);
  const boardsCleared = nonNegInt(obj.boardsCleared, 0);
  const rawThemes = Array.isArray(obj.unlockedThemes)
    ? obj.unlockedThemes.filter((x): x is PachinkoThemeId => typeof x === 'string' && VALID_THEMES.indexOf(x as PachinkoThemeId) >= 0)
    : [];
  const unlockedThemes = computeUnlockedThemes(totalScore, bestCombo, rawThemes);
  const rawThemeId = typeof obj.themeId === 'string' ? (obj.themeId as PachinkoThemeId) : 'skin_sync';
  const themeId: PachinkoThemeId = unlockedThemes.indexOf(rawThemeId) >= 0 ? rawThemeId : 'skin_sync';
  const discoveredRelics = Array.isArray(obj.discoveredRelics)
    ? Array.from(
        new Set(
          obj.discoveredRelics.filter(
            (x): x is PachinkoRelicId => typeof x === 'string' && VALID_RELICS.indexOf(x as PachinkoRelicId) >= 0,
          ),
        ),
      )
    : [];
  const rawOrbitTier = Math.min(4, nonNegInt(obj.starOrbitTier, 0, 4)) as PachinkoStarOrbitTier;
  const starOrbitTier = computeStarOrbitTier(
    totalScore,
    boardsCleared,
    bestCombo,
    discoveredRelics.length,
    rawOrbitTier,
  );
  const wearStarOrbit = starOrbitTier > 0 && Boolean(obj.wearStarOrbit);

  return {
    ruleMode,
    playMode,
    boardId,
    themeId,
    highScore: clampPachinkoScore(obj.highScore),
    bestCombo,
    bestSingleBall: clampPachinkoScore(obj.bestSingleBall),
    totalScore,
    totalPegsHit: nonNegInt(obj.totalPegsHit, 0),
    runsPlayed: nonNegInt(obj.runsPlayed, 0),
    boardsCleared,
    chestsCracked: nonNegInt(obj.chestsCracked, 0),
    treatsEarned: nonNegInt(obj.treatsEarned, 0),
    typingLaunches: nonNegInt(obj.typingLaunches, 0),
    typingProgress: nonNegInt(obj.typingProgress, 0, KEYS_PER_PACHINKO_MARBLE - 1),
    typingTotalKeys: nonNegInt(obj.typingTotalKeys, 0),
    goldChargeProgress: nonNegInt(obj.goldChargeProgress, 0, KEYS_PER_GOLD_CHARGE - 1),
    focusMarbles: nonNegInt(obj.focusMarbles, INITIAL_FOCUS_MARBLES, 999),
    chargedGoldMarbles: nonNegInt(obj.chargedGoldMarbles, 1, MAX_CHARGED_GOLD_MARBLES),
    starOrbitTier,
    wearStarOrbit,
    mcpTrigger: typeof obj.mcpTrigger === 'boolean' ? obj.mcpTrigger : true,
    discoveredRelics,
    unlockedThemes,
    stateRevision: clampPachinkoScore(obj.stateRevision),
  };
}

export function hasPachinkoProgress(state: PachinkoPersistedState): boolean {
  if (
    state.totalScore > 0 ||
    state.highScore > 0 ||
    state.bestCombo > 0 ||
    state.bestSingleBall > 0 ||
    state.totalPegsHit > 0 ||
    state.runsPlayed > 0 ||
    state.boardsCleared > 0 ||
    state.chestsCracked > 0 ||
    state.treatsEarned > 0 ||
    state.typingLaunches > 0 ||
    state.typingTotalKeys > 0 ||
    state.typingProgress > 0 ||
    state.goldChargeProgress > 0 ||
    state.starOrbitTier > 0 ||
    state.discoveredRelics.length > 0
  ) {
    return true;
  }
  return state.unlockedThemes.some((id) => id !== 'skin_sync' && id !== 'starlight');
}

function isUnhydratedDefaultPachinko(state: PachinkoPersistedState): boolean {
  return (
    !hasPachinkoProgress(state) &&
    state.focusMarbles === INITIAL_FOCUS_MARBLES &&
    state.chargedGoldMarbles === 1 &&
    !state.wearStarOrbit &&
    state.ruleMode === 'casual' &&
    state.playMode === 'companion' &&
    state.boardId === 'archway' &&
    state.themeId === 'skin_sync' &&
    state.mcpTrigger === true
  );
}

function isStrictlyAheadPachinko(
  a: PachinkoPersistedState,
  b: PachinkoPersistedState,
): boolean {
  const pairs: Array<[number, number]> = [
    [a.totalScore, b.totalScore],
    [a.highScore, b.highScore],
    [a.bestCombo, b.bestCombo],
    [a.bestSingleBall, b.bestSingleBall],
    [a.totalPegsHit, b.totalPegsHit],
    [a.runsPlayed, b.runsPlayed],
    [a.boardsCleared, b.boardsCleared],
    [a.chestsCracked, b.chestsCracked],
    [a.treatsEarned, b.treatsEarned],
    [a.typingLaunches, b.typingLaunches],
    [a.typingTotalKeys, b.typingTotalKeys],
    [a.starOrbitTier, b.starOrbitTier],
    [a.discoveredRelics.length, b.discoveredRelics.length],
    [a.unlockedThemes.length, b.unlockedThemes.length],
  ];
  let aAhead = false;
  let bAhead = false;
  for (let i = 0; i < pairs.length; i++) {
    const [av, bv] = pairs[i];
    if (av > bv) aAhead = true;
    else if (bv > av) bAhead = true;
  }
  return aAhead && !bAhead;
}

/**
 * Monotonically merges an incoming Starlight Pachinko state over an existing canonical state.
 * Mirrors `merge_pachinko_json` in Rust so unlocks/scores/balances never regress across WebView profiles.
 */
export function mergePachinkoPersisted(
  existing: PachinkoPersistedState,
  incoming: PachinkoPersistedState,
): PachinkoPersistedState {
  const oldClean = normalizePachinkoPersisted(existing);
  const newClean = normalizePachinkoPersisted(incoming);
  const oldRev = oldClean.stateRevision;
  const newRev = newClean.stateRevision;
  const preferExistingMutable =
    newRev < oldRev ||
    (newRev === oldRev &&
      ((hasPachinkoProgress(oldClean) && isUnhydratedDefaultPachinko(newClean)) ||
        isStrictlyAheadPachinko(oldClean, newClean)));
  const stateRevision = Math.max(oldRev, newRev);

  const highScore = Math.max(oldClean.highScore, newClean.highScore);
  const bestCombo = Math.max(oldClean.bestCombo, newClean.bestCombo);
  const bestSingleBall = Math.max(oldClean.bestSingleBall, newClean.bestSingleBall);
  const totalScore = Math.max(oldClean.totalScore, newClean.totalScore);
  const totalPegsHit = Math.max(oldClean.totalPegsHit, newClean.totalPegsHit);
  const runsPlayed = Math.max(oldClean.runsPlayed, newClean.runsPlayed);
  const boardsCleared = Math.max(oldClean.boardsCleared, newClean.boardsCleared);
  const chestsCracked = Math.max(oldClean.chestsCracked, newClean.chestsCracked);
  const treatsEarned = Math.max(oldClean.treatsEarned, newClean.treatsEarned);
  const typingLaunches = Math.max(oldClean.typingLaunches, newClean.typingLaunches);
  const typingTotalKeys = Math.max(oldClean.typingTotalKeys, newClean.typingTotalKeys);

  const discoveredRelics = Array.from(
    new Set<PachinkoRelicId>([...oldClean.discoveredRelics, ...newClean.discoveredRelics]),
  );
  const unlockedThemes = computeUnlockedThemes(totalScore, bestCombo, [
    ...oldClean.unlockedThemes,
    ...newClean.unlockedThemes,
  ]);
  const starOrbitTier = computeStarOrbitTier(
    totalScore,
    boardsCleared,
    bestCombo,
    discoveredRelics.length,
    Math.max(oldClean.starOrbitTier, newClean.starOrbitTier) as PachinkoStarOrbitTier,
  );
  const wearStarOrbit =
    starOrbitTier <= 0
      ? false
      : preferExistingMutable
        ? oldClean.wearStarOrbit
        : oldClean.starOrbitTier > 0 && newClean.starOrbitTier === 0
          ? oldClean.wearStarOrbit
          : newClean.wearStarOrbit;

  const auth = preferExistingMutable ? oldClean : newClean;
  const fallback = preferExistingMutable ? newClean : oldClean;
  const themeId: PachinkoThemeId =
    unlockedThemes.indexOf(auth.themeId) >= 0
      ? auth.themeId
      : unlockedThemes.indexOf(fallback.themeId) >= 0
        ? fallback.themeId
        : 'skin_sync';

  return {
    ruleMode: auth.ruleMode,
    playMode: auth.playMode,
    boardId: auth.boardId,
    themeId,
    highScore,
    bestCombo,
    bestSingleBall,
    totalScore,
    totalPegsHit,
    runsPlayed,
    boardsCleared,
    chestsCracked,
    treatsEarned,
    typingLaunches,
    typingProgress: auth.typingProgress,
    typingTotalKeys,
    goldChargeProgress: auth.goldChargeProgress,
    focusMarbles: auth.focusMarbles,
    chargedGoldMarbles: auth.chargedGoldMarbles,
    starOrbitTier,
    wearStarOrbit,
    mcpTrigger: auth.mcpTrigger,
    discoveredRelics,
    unlockedThemes,
    stateRevision,
  };
}

export function applySilentTypingCharge(
  state: PachinkoPersistedState,
  count = 1,
): { next: PachinkoPersistedState; gainedFocusMarbles: number; gainedGoldMarbles: number } {
  const step = Math.max(1, Math.floor(count));
  const typingTotalKeys = state.typingTotalKeys + step;

  let focusProgress = state.typingProgress + step;
  let gainedFocusMarbles = 0;
  if (focusProgress >= KEYS_PER_PACHINKO_MARBLE) {
    gainedFocusMarbles = Math.floor(focusProgress / KEYS_PER_PACHINKO_MARBLE);
    focusProgress = focusProgress % KEYS_PER_PACHINKO_MARBLE;
  }

  let goldProg = state.goldChargeProgress + step;
  let gainedGoldMarbles = 0;
  let chargedGoldMarbles = state.chargedGoldMarbles;
  if (chargedGoldMarbles < MAX_CHARGED_GOLD_MARBLES && goldProg >= KEYS_PER_GOLD_CHARGE) {
    const rawGold = Math.floor(goldProg / KEYS_PER_GOLD_CHARGE);
    gainedGoldMarbles = Math.min(rawGold, MAX_CHARGED_GOLD_MARBLES - chargedGoldMarbles);
    chargedGoldMarbles += gainedGoldMarbles;
    goldProg = chargedGoldMarbles >= MAX_CHARGED_GOLD_MARBLES ? 0 : goldProg % KEYS_PER_GOLD_CHARGE;
  } else if (chargedGoldMarbles >= MAX_CHARGED_GOLD_MARBLES) {
    goldProg = 0;
  }

  return {
    next: {
      ...state,
      typingTotalKeys,
      typingProgress: focusProgress,
      goldChargeProgress: goldProg,
      focusMarbles: Math.min(999, state.focusMarbles + gainedFocusMarbles),
      chargedGoldMarbles,
    },
    gainedFocusMarbles,
    gainedGoldMarbles,
  };
}

export function buildPachinkoSnapshot(
  persisted: PachinkoPersistedState,
  runtime: {
    active?: boolean;
    currentScore?: number;
    currentCombo?: number;
    marblesLeft?: number;
    feverActive?: boolean;
    typingCps?: number;
  } = {},
): PachinkoSnapshot {
  return {
    ...persisted,
    active: Boolean(runtime.active),
    currentScore: nonNegInt(runtime.currentScore, 0),
    currentCombo: nonNegInt(runtime.currentCombo, 0, 9999),
    marblesLeft: nonNegInt(runtime.marblesLeft, MARBLES_PER_RUN, 999),
    feverActive: Boolean(runtime.feverActive),
    typingCps: typeof runtime.typingCps === 'number' && Number.isFinite(runtime.typingCps) ? Math.max(0, runtime.typingCps) : 0,
  };
}

export function loadPachinkoPersisted(storageKey = PACHINKO_STORAGE_KEY): PachinkoPersistedState {
  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) return normalizePachinkoPersisted(null);
    return normalizePachinkoPersisted(JSON.parse(raw));
  } catch {
    return normalizePachinkoPersisted(null);
  }
}

export function savePachinkoPersisted(
  state: PachinkoPersistedState,
  storageKey = PACHINKO_STORAGE_KEY,
): void {
  try {
    const clean = normalizePachinkoPersisted(state);
    window.localStorage.setItem(storageKey, JSON.stringify(clean));
  } catch {
    // Ignore storage quota or restricted context
  }
}

export function resolvePaletteForTheme(
  themeId: PachinkoThemeId,
  characterTheme: PachinkoCharacterTheme,
): { primary: string; secondary: string; glow: string } {
  if (themeId === 'skin_sync') {
    return {
      primary: ensureLuminousHex(characterTheme.primary, '#7dd3fc'),
      secondary: ensureLuminousHex(characterTheme.secondary, '#c4b5fd'),
      glow: ensureLuminousHex(characterTheme.glow, '#38bdf8'),
    };
  }
  const spec = PACHINKO_THEMES.find((x) => x.id === themeId) ?? PACHINKO_THEMES[1];
  return { primary: spec.primary, secondary: spec.secondary, glow: spec.glow };
}

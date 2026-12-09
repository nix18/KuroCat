export type PachinkoRuleMode = 'casual' | 'focus';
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

export const PACHINKO_STORAGE_KEY = 'kurocat_pachinko_v1';
export const PACHINKO_CHANNEL_NAME = 'kurocat-pachinko-v1';
export const KEYS_PER_PACHINKO_MARBLE = 150;
export const KEYS_PER_GOLD_CHARGE = 120;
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
  headBonk: string;
  split: string;
  freeBall: string;
  cornerBonus: string;
  portal: string;
  boardClear: string;
  twinLink: string;
  gateBoost: string;
  midasBurst: string;
}

export const DEFAULT_FLOATING_LABELS: PachinkoFloatingLabels = {
  fever: '🔥 FEVER ×2!',
  headBonk: '⚡ CRIT',
  split: '🌈 SPLIT!',
  freeBall: '✨ +1 BALL!',
  cornerBonus: '💫 +25%',
  portal: '🌀 WARP!',
  boardClear: '🌟 AURORA CLEAR!',
  twinLink: '✨ LINK!',
  gateBoost: '👑 ×2 GATE!',
  midasBurst: '⭐ MIDAS!',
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
  boardId: PachinkoBoardId;
  themeId: PachinkoThemeId;
  highScore: number;
  bestCombo: number;
  bestSingleBall: number;
  totalScore: number;
  totalPegsHit: number;
  runsPlayed: number;
  boardsCleared: number;
  typingProgress: number;
  typingTotalKeys: number;
  goldChargeProgress: number;
  focusMarbles: number;
  chargedGoldMarbles: number;
  discoveredRelics: PachinkoRelicId[];
  unlockedThemes: PachinkoThemeId[];
}

export interface PachinkoSnapshot extends PachinkoPersistedState {
  active: boolean;
  currentScore: number;
  currentCombo: number;
  marblesLeft: number;
  feverActive: boolean;
}

export type PachinkoMenuCommand =
  | { action: 'toggle' }
  | { action: 'start' }
  | { action: 'stop' }
  | { action: 'set-rule-mode'; mode: PachinkoRuleMode }
  | { action: 'set-board'; boardId: PachinkoBoardId }
  | { action: 'set-theme'; themeId: PachinkoThemeId };

export interface PachinkoCallbacks {
  onSnapshotChange(snapshot: PachinkoSnapshot): void;
  onExitRequested(): void;
  onDragWindowRequested?: () => void;
  onContextMenuRequested?: (clientX: number, clientY: number) => void;
  onTriggerPetReaction(kind: 'boop' | 'happy' | 'curious', intensity?: number): void;
  getCharacterTheme(): PachinkoCharacterTheme;
  isSoundMuted(): boolean;
  getSoundVolume(): number;
}

export const DEFAULT_PACHINKO_PERSISTED: PachinkoPersistedState = {
  ruleMode: 'casual',
  boardId: 'archway',
  themeId: 'skin_sync',
  highScore: 0,
  bestCombo: 0,
  bestSingleBall: 0,
  totalScore: 0,
  totalPegsHit: 0,
  runsPlayed: 0,
  boardsCleared: 0,
  typingProgress: 0,
  typingTotalKeys: 0,
  goldChargeProgress: 0,
  focusMarbles: INITIAL_FOCUS_MARBLES,
  chargedGoldMarbles: 1,
  discoveredRelics: [],
  unlockedThemes: ['skin_sync', 'starlight'],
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

function nonNegInt(raw: unknown, fallback = 0, max = 999_999_999): number {
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return fallback;
  return Math.min(max, Math.floor(n));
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
  if (d < 0.04 && max < 0.28) return fallback; // Near-black neutral coat -> luminous fallback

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
  const boardId: PachinkoBoardId =
    typeof obj.boardId === 'string' && VALID_BOARDS.indexOf(obj.boardId as PachinkoBoardId) >= 0
      ? (obj.boardId as PachinkoBoardId)
      : 'archway';
  const totalScore = nonNegInt(obj.totalScore, 0);
  const bestCombo = nonNegInt(obj.bestCombo, 0, 9999);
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

  return {
    ruleMode,
    boardId,
    themeId,
    highScore: nonNegInt(obj.highScore, 0),
    bestCombo,
    bestSingleBall: nonNegInt(obj.bestSingleBall, 0),
    totalScore,
    totalPegsHit: nonNegInt(obj.totalPegsHit, 0),
    runsPlayed: nonNegInt(obj.runsPlayed, 0),
    boardsCleared: nonNegInt(obj.boardsCleared, 0),
    typingProgress: nonNegInt(obj.typingProgress, 0, KEYS_PER_PACHINKO_MARBLE - 1),
    typingTotalKeys: nonNegInt(obj.typingTotalKeys, 0),
    goldChargeProgress: nonNegInt(obj.goldChargeProgress, 0, KEYS_PER_GOLD_CHARGE - 1),
    focusMarbles: nonNegInt(obj.focusMarbles, INITIAL_FOCUS_MARBLES, 999),
    chargedGoldMarbles: nonNegInt(obj.chargedGoldMarbles, 1, MAX_CHARGED_GOLD_MARBLES),
    discoveredRelics,
    unlockedThemes,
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
  } = {},
): PachinkoSnapshot {
  return {
    ...persisted,
    active: Boolean(runtime.active),
    currentScore: nonNegInt(runtime.currentScore, 0),
    currentCombo: nonNegInt(runtime.currentCombo, 0, 9999),
    marblesLeft: nonNegInt(runtime.marblesLeft, MARBLES_PER_RUN, 999),
    feverActive: Boolean(runtime.feverActive),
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
  charTheme: PachinkoCharacterTheme,
): { primary: string; secondary: string; glow: string } {
  if (themeId === 'skin_sync') {
    const primary = ensureLuminousHex(charTheme.primary, '#7dd3fc');
    const secondary = ensureLuminousHex(charTheme.secondary, '#c4b5fd');
    const glow = ensureLuminousHex(charTheme.glow, primary);
    return { primary, secondary, glow };
  }
  const found = PACHINKO_THEMES.find((t) => t.id === themeId) ?? PACHINKO_THEMES[1];
  return { primary: found.primary, secondary: found.secondary, glow: found.glow };
}

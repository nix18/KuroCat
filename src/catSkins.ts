export interface CatSpot {
  part: 'head' | 'body' | 'leftArm' | 'rightArm';
  x: number;
  y: number;
  rx: number;
  ry: number;
  rotation?: number;
  color: string;
  opacity?: number;
}

export type CatPattern = 'solid' | 'bicolor' | 'tuxedo' | 'tabby' | 'calico' | 'siamese' | 'shaded';
export type CatFaceShape = 'round' | 'square' | 'wide' | 'fox' | 'oval' | 'yuumi';
export type CatTailStyle = 'classic' | 'plume';
export type CatEyeCatchlightStyle = 'none' | 'single' | 'double' | 'star';
export type CatEarShape = 'cat' | 'round' | 'tall' | 'small' | 'wide' | 'folded' | 'floppy' | 'none';
export type CatPupilShape = 'oval' | 'round' | 'slit' | 'dot' | 'star';
export type CatNoseShape = 'cat' | 'round' | 'wide' | 'small' | 'none';
export type CatMouthShape = 'w' | 'smile' | 'flat' | 'blep' | 'none';
export type CatEyebrowStyle = 'none' | 'soft' | 'thick' | 'angry' | 'worried';

export interface CatContourResolved {
  faceShape: CatFaceShape;
  headWidth: number;
  jawSquareness: number;
  earShape: CatEarShape;
  earScale: number;
  earSpacing: number;
  earTilt: number;
  eyeSquint: number;
  eyeScale: number;
  eyeAspect: number;
  eyeSpacing: number;
  eyeOffsetY: number;
  eyeTilt: number;
  pupilShape: CatPupilShape;
  pupilScale: number;
  noseShape: CatNoseShape;
  noseScale: number;
  noseOffsetY: number;
  mouthShape: CatMouthShape;
  mouthScale: number;
  mouthOffsetY: number;
  whiskerLength: number;
  eyebrowStyle: CatEyebrowStyle;
  blushAlways: boolean;
  blushScale: number;
  bodyChubbiness: number;
}

export const ROSEWATCH_ID = 'rosewatch';
export const NAILONG_ID = 'nailong';
export const NAILONG_CLASSIC_ID = 'nailong_classic';
export const DOUBAO_ID = 'doubao';
export const GPT_ID = 'gpt';
export const GEMINI_ID = 'gemini';
export const GUGUGAGA_ID = 'gugugaga';
export const GROK_ID = 'grok';
export const QWEN_ID = 'qwen';
export const KIMI_ID = 'kimi';
export const GLM_ID = 'glm';
export const MINIMAX_ID = 'minimax';

export const ILLUSTRATED_BREED_IDS: ReadonlySet<string> = new Set([
  'dafeiyu',
  ROSEWATCH_ID,
  NAILONG_ID,
  NAILONG_CLASSIC_ID,
  DOUBAO_ID,
  GPT_ID,
  GEMINI_ID,
  GUGUGAGA_ID,
  GROK_ID,
  QWEN_ID,
  KIMI_ID,
  GLM_ID,
  MINIMAX_ID,
]);

/** True for both Nailong outfits (Mad Hatter and the clothes-free classic). */
export function isNailongFamily(id?: string): id is typeof NAILONG_ID | typeof NAILONG_CLASSIC_ID {
  return id === NAILONG_ID || id === NAILONG_CLASSIC_ID;
}

/** True for all 13 HD DaFeiYu-template chibi companions (big head + animated third-hand tail). */
export function isIllustratedBreed(id?: string): boolean {
  return Boolean(id && ILLUSTRATED_BREED_IDS.has(id));
}

export interface CatSkinConfig {
  id: string;
  name: string;
  emoji?: string;
  builtin?: boolean;

  furColor: string;
  furSecondaryColor?: string;
  outlineColor?: string;
  legLineColor?: string;

  pattern?: CatPattern;
  maskColor?: string;
  foreheadBridgeColor?: string;
  flankColor?: string;
  bellyBibColor?: string;
  stripeColor?: string;
  calicoPatchColor?: string;

  earOuterColor?: string;
  earTipColor?: string;
  earInnerColor?: string;
  earTuftColor?: string;

  tailColor?: string;
  tailTipColor?: string;
  tailFluffy?: boolean;
  tailStripes?: boolean;
  tailGradient?: boolean;
  tailHidden?: boolean;
  tailStyle?: CatTailStyle;

  eyeColorTop: string;
  eyeColorBottom?: string;
  pupilColor?: string;
  eyeCatchlight?: boolean;
  eyeCatchlightStyle?: CatEyeCatchlightStyle;
  eyeEyeliner?: boolean;
  eyeRimColor?: string;
  squintColor?: string;
  squintGlowColor?: string;
  noseColor?: string;
  mouthColor?: string;
  blushColor?: string;
  whiskerColor?: string;

  armColor?: string;
  pawColor?: string;
  pawOutlineColor?: string;
  armCreaseColor?: string;

  accentColor?: string;
  accentSideColor?: string;

  // Optional contour & full facial sculpting overrides (v5.1.3+)
  faceShape?: CatFaceShape;
  headWidth?: number;
  jawSquareness?: number;
  earShape?: CatEarShape;
  earScale?: number;
  earSpacing?: number;
  earTilt?: number;
  eyeSquint?: number;
  eyeScale?: number;
  eyeAspect?: number;
  eyeSpacing?: number;
  eyeOffsetY?: number;
  eyeTilt?: number;
  pupilShape?: CatPupilShape;
  pupilScale?: number;
  rightEyeColorTop?: string;
  rightEyeColorBottom?: string;
  noseShape?: CatNoseShape;
  noseScale?: number;
  noseOffsetY?: number;
  mouthShape?: CatMouthShape;
  mouthScale?: number;
  mouthOffsetY?: number;
  whiskerLength?: number;
  eyebrowStyle?: CatEyebrowStyle;
  eyebrowColor?: string;
  blushAlways?: boolean;
  blushScale?: number;
  bodyChubbiness?: number;

  spots?: CatSpot[];
}

export interface ResolvedSkin {
  id: string;
  name: string;
  isDarkBase: boolean;
  furColor: string;
  furSecondaryColor: string;
  outlineColor: string | null;
  legLineColor: string;
  pattern: CatPattern;
  maskColor: string | null;
  foreheadBridgeColor: string | null;
  flankColor: string | null;
  bellyBibColor: string | null;
  stripeColor: string | null;
  calicoPatchColor: string | null;
  earOuterColor: string;
  earTipColor: string | null;
  earInnerColor: string | null;
  earTuftColor: string | null;
  tailColor: string;
  tailTipColor: string;
  tailFluffy: boolean;
  tailStripes: boolean;
  tailGradient: boolean;
  tailCalicoBands: boolean;
  tailHidden: boolean;
  tailStyle: CatTailStyle;
  eyeColorTop: string;
  eyeColorBottom: string;
  rightEyeColorTop: string;
  rightEyeColorBottom: string;
  pupilColor: string;
  eyeCatchlight: boolean;
  eyeCatchlightStyle: CatEyeCatchlightStyle;
  eyeEyeliner: boolean;
  eyeRimColor: string | null;
  squintColor: string;
  squintGlowColor: string | null;
  noseColor: string | null;
  mouthColor: string | null;
  blushColor: string | null;
  whiskerColor: string;
  eyebrowColor: string;
  armColor: string;
  pawColor: string;
  pawOutlineColor: string | null;
  armCreaseColor: string | null;
  accentColor: string;
  accentSideColor: string;
  contour: CatContourResolved;
  spots: CatSpot[];
}

function clampNum(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function resolveCatContour(raw?: Partial<CatSkinConfig> | null): CatContourResolved {
  const fsRaw = (raw?.faceShape || 'round').toLowerCase();
  const faceShape: CatFaceShape =
    fsRaw === 'square' || fsRaw === 'wide' || fsRaw === 'fox' || fsRaw === 'oval' || fsRaw === 'yuumi'
      ? fsRaw
      : 'round';

  const esRaw = (raw?.earShape || 'cat').toLowerCase();
  const earShape: CatEarShape =
    esRaw === 'round' ||
    esRaw === 'tall' ||
    esRaw === 'small' ||
    esRaw === 'wide' ||
    esRaw === 'folded' ||
    esRaw === 'floppy' ||
    esRaw === 'none'
      ? esRaw
      : 'cat';

  const psRaw = (raw?.pupilShape || 'oval').toLowerCase();
  const pupilShape: CatPupilShape =
    psRaw === 'round' || psRaw === 'slit' || psRaw === 'dot'
      ? psRaw
      : 'oval';

  const nsRaw = (raw?.noseShape || 'cat').toLowerCase();
  const noseShape: CatNoseShape =
    nsRaw === 'round' || nsRaw === 'wide' || nsRaw === 'small' || nsRaw === 'none'
      ? nsRaw
      : 'cat';

  const msRaw = (raw?.mouthShape || 'w').toLowerCase();
  const mouthShape: CatMouthShape =
    msRaw === 'smile' || msRaw === 'flat' || msRaw === 'blep' || msRaw === 'none'
      ? msRaw
      : 'w';

  const ebRaw = (raw?.eyebrowStyle || 'none').toLowerCase();
  const eyebrowStyle: CatEyebrowStyle =
    ebRaw === 'soft' || ebRaw === 'thick' || ebRaw === 'angry' || ebRaw === 'worried'
      ? ebRaw
      : 'none';

  const numOr = (val: number | undefined, lo: number, hi: number, fallback: number): number =>
    typeof val === 'number' && Number.isFinite(val) ? clampNum(val, lo, hi) : fallback;

  const defaultHeadWidth =
    faceShape === 'yuumi'
      ? 1.01
      : faceShape === 'fox'
        ? 0.98
        : faceShape === 'oval'
          ? 0.93
          : 1.0;

  const defaultJawSquareness = 0.0;

  return {
    faceShape,
    headWidth: numOr(raw?.headWidth, 0.78, 1.32, defaultHeadWidth),
    jawSquareness: numOr(raw?.jawSquareness, 0.0, 1.0, defaultJawSquareness),
    earShape,
    earScale: numOr(raw?.earScale, 0.55, 1.55, 1.0),
    earSpacing: numOr(raw?.earSpacing, 0.70, 1.35, 1.0),
    earTilt: numOr(raw?.earTilt, -0.45, 0.65, 0.0),
    eyeSquint: numOr(raw?.eyeSquint, 0.0, 0.75, 0.0),
    eyeScale: numOr(raw?.eyeScale, 0.55, 1.45, 1.0),
    eyeAspect: numOr(raw?.eyeAspect, 0.60, 1.40, 1.0),
    eyeSpacing: numOr(raw?.eyeSpacing, 0.72, 1.35, 1.0),
    eyeOffsetY: numOr(raw?.eyeOffsetY, -1.0, 1.0, 0.0),
    eyeTilt: numOr(raw?.eyeTilt, -0.50, 0.50, 0.0),
    pupilShape,
    pupilScale: numOr(raw?.pupilScale, 0.40, 1.45, 1.0),
    noseShape,
    noseScale: numOr(raw?.noseScale, 0.50, 1.80, 1.0),
    noseOffsetY: numOr(raw?.noseOffsetY, -1.0, 1.0, 0.0),
    mouthShape,
    mouthScale: numOr(raw?.mouthScale, 0.55, 1.70, 1.0),
    mouthOffsetY: numOr(raw?.mouthOffsetY, -1.0, 1.0, 0.0),
    whiskerLength: numOr(raw?.whiskerLength, 0.0, 1.60, 1.0),
    eyebrowStyle,
    blushAlways: Boolean(raw?.blushAlways),
    blushScale: numOr(raw?.blushScale, 0.50, 1.60, 1.0),
    bodyChubbiness: numOr(raw?.bodyChubbiness, 0.80, 1.25, 1.0),
  };
}

function parseHexLuminance(hex: string): number {
  const m = hex.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return 0.5;
  let h = m[1];
  if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const r = parseInt(h.slice(0, 2), 16) / 255;
  const g = parseInt(h.slice(2, 4), 16) / 255;
  const b = parseInt(h.slice(4, 6), 16) / 255;
  return 0.299 * r + 0.587 * g + 0.114 * b;
}

export function isLightColor(hex: string): boolean {
  return parseHexLuminance(hex) > 0.48;
}

export function resolveEyeCatchlightStyle(
  raw?: Partial<CatSkinConfig> | null,
  darkBase?: boolean,
): CatEyeCatchlightStyle {
  const style = raw?.eyeCatchlightStyle;
  if (style === 'none' || style === 'single' || style === 'double' || style === 'star') {
    return style;
  }
  if (typeof raw?.pupilShape === 'string' && (raw.pupilShape as string).toLowerCase() === 'star') {
    return 'star';
  }
  if (raw?.eyeCatchlight === false) return 'none';
  if (raw?.eyeCatchlight === true) return 'double';
  const isDark = darkBase ?? (raw?.furColor ? !isLightColor(raw.furColor) : false);
  return isDark ? 'none' : 'double';
}

export function resolveCustomSkin(raw: CatSkinConfig): ResolvedSkin {
  const fur = raw.furColor || '#f2a452';
  const darkBase = !isLightColor(fur);
  const pattern: CatPattern = raw.pattern || 'solid';
  const defaultOutline = darkBase ? null : '#524840';
  const outlineColor = raw.outlineColor !== undefined ? (raw.outlineColor || null) : defaultOutline;
  const pawColor = raw.pawColor || (pattern === 'tuxedo' ? '#faf9f5' : fur);
  const armColor = raw.armColor || fur;
  const pawIsLight = isLightColor(pawColor);
  const eyeCatchlightStyle = resolveEyeCatchlightStyle(raw, darkBase);
  const eyeCatchlight = eyeCatchlightStyle !== 'none';
  const calicoOrange = raw.maskColor || '#ea9446';
  const calicoDark = raw.calicoPatchColor || '#3a3533';
  const rawTail = raw.tailColor?.trim().toLowerCase() || '';
  const rawTailTip = raw.tailTipColor?.trim().toLowerCase() || '';
  const tailStripes = raw.tailStripes !== undefined ? Boolean(raw.tailStripes) : pattern === 'tabby';
  const tailGradient =
    raw.tailGradient !== undefined
      ? Boolean(raw.tailGradient)
      : pattern === 'bicolor' || pattern === 'siamese';
  const tailCalicoBands =
    pattern === 'calico' &&
    !tailStripes &&
    !tailGradient &&
    ((!rawTail && !rawTailTip) ||
      (rawTail === calicoDark.toLowerCase() && (!rawTailTip || rawTailTip === calicoOrange.toLowerCase())) ||
      (rawTail === '#3c3634' && rawTailTip === '#ea9446'));

  const resolvedStripeColor = raw.stripeColor || (pattern === 'tabby' ? '#9e5318' : null);
  const resolvedTailColor =
    raw.tailColor || (pattern === 'calico' ? calicoDark : raw.earOuterColor || raw.maskColor || fur);
  const resolvedTailTipColor =
    raw.tailTipColor ||
    (tailStripes
      ? resolvedStripeColor || (isLightColor(resolvedTailColor) ? '#8f5220' : '#4a4e5c')
      : pattern === 'calico'
        ? calicoDark
        : raw.earTipColor || resolvedTailColor);

  return {
    id: raw.id,
    name: raw.name || raw.id,
    isDarkBase: darkBase,
    furColor: fur,
    furSecondaryColor: pattern === 'bicolor' ? fur : raw.furSecondaryColor || fur,
    outlineColor,
    legLineColor:
      raw.legLineColor || (darkBase ? 'rgba(214, 218, 224, 0.62)' : 'rgba(82, 72, 64, 0.62)'),
    pattern,
    maskColor: raw.maskColor || (pattern === 'siamese' ? '#4a382c' : pattern === 'bicolor' ? '#9a897d' : null),
    foreheadBridgeColor: pattern === 'bicolor' ? null : raw.foreheadBridgeColor || null,
    flankColor: pattern === 'bicolor' ? null : raw.flankColor || null,
    bellyBibColor:
      pattern === 'bicolor' ? null : raw.bellyBibColor || (pattern === 'tuxedo' ? '#faf9f5' : null),
    stripeColor: resolvedStripeColor,
    calicoPatchColor:
      raw.calicoPatchColor || (pattern === 'calico' ? '#3a3533' : null),
    earOuterColor: raw.earOuterColor || raw.maskColor || fur,
    earTipColor: raw.earTipColor || null,
    earInnerColor: raw.earInnerColor || (darkBase ? null : '#efc4c8'),
    earTuftColor: raw.earTuftColor || null,
    tailColor: resolvedTailColor,
    tailTipColor: resolvedTailTipColor,
    tailFluffy: Boolean(raw.tailFluffy),
    tailStripes,
    tailGradient,
    tailCalicoBands,
    tailHidden: Boolean(raw.tailHidden),
    tailStyle: raw.tailStyle === 'plume' ? 'plume' : 'classic',
    eyeColorTop: raw.eyeColorTop || '#5a94d6',
    eyeColorBottom: raw.eyeColorBottom || raw.eyeColorTop || '#a3d2f2',
    rightEyeColorTop: raw.rightEyeColorTop || raw.eyeColorTop || '#5a94d6',
    rightEyeColorBottom:
      raw.rightEyeColorBottom ||
      raw.rightEyeColorTop ||
      raw.eyeColorBottom ||
      raw.eyeColorTop ||
      '#a3d2f2',
    pupilColor: raw.pupilColor || '#10141e',
    eyeCatchlight,
    eyeCatchlightStyle,
    eyeEyeliner: Boolean(raw.eyeEyeliner),
    eyeRimColor: raw.eyeRimColor || (darkBase ? null : 'rgba(42, 46, 58, 0.78)'),
    squintColor: raw.squintColor || (darkBase ? raw.eyeColorTop || '#d4f044' : '#2c2928'),
    squintGlowColor: raw.squintGlowColor || null,
    noseColor: raw.noseColor !== undefined ? (raw.noseColor || null) : (darkBase ? null : '#ee8e9e'),
    mouthColor: raw.mouthColor || (darkBase ? null : 'rgba(72, 68, 76, 0.78)'),
    blushColor: raw.blushColor || (darkBase ? null : '#f492a6'),
    whiskerColor:
      raw.whiskerColor || (darkBase ? 'rgba(210, 214, 220, 0.56)' : 'rgba(84, 76, 70, 0.56)'),
    eyebrowColor: raw.eyebrowColor || (darkBase ? '#e8e2d4' : outlineColor || '#4a3d35'),
    armColor,
    pawColor,
    pawOutlineColor:
      raw.pawOutlineColor !== undefined
        ? (raw.pawOutlineColor || null)
        : (pawIsLight ? outlineColor || '#524840' : null),
    armCreaseColor:
      raw.armCreaseColor !== undefined
        ? (raw.armCreaseColor || null)
        : (!pawIsLight ? 'rgba(216, 218, 222, 0.62)' : null),
    accentColor: raw.accentColor || '#d2f244',
    accentSideColor: raw.accentSideColor || '#8cb014',
    contour: resolveCatContour(raw),
    spots: Array.isArray(raw.spots) ? raw.spots : [],
  };
}

export function isNonCatBreedId(id: string | null | undefined): boolean {
  return isIllustratedBreed(id ?? undefined) || id === 'naiwa';
}

export type PlazaAccessorySlotId = 'headTop' | 'face' | 'neck' | 'headset';

/**
 * Returns whether a given breed supports wearing a Plaza accessory slot.
 * - Standard cats support all 4 slots (headTop, face, neck, headset).
 * - Naiwa ("奶蛙", 3D frog) supports 3D hats/headwear (`headTop`) and glasses (`face`).
 * - Illustrated 2D chibi companions (DaFeiYu, Rosewatch, Nailong, AI chibis) do not support cat/plaza accessories.
 */
export function isPlazaAccessorySlotSupportedForBreed(
  breedId: string | null | undefined,
  slot: PlazaAccessorySlotId,
): boolean {
  if (isIllustratedBreed(breedId ?? undefined)) return false;
  if (breedId === 'naiwa') return slot === 'headTop' || slot === 'face';
  return true;
}

export function supportsAnyPlazaAccessories(breedId: string | null | undefined): boolean {
  return !isIllustratedBreed(breedId ?? undefined);
}

export const DEFAULT_BUILTIN_CATS: CatSkinConfig[] = [
  {
    id: 'black',
    name: '小黑猫',
    emoji: '🐈‍⬛',
    builtin: true,
    furColor: '#141314',
    eyeColorTop: '#d4f044',
    accentColor: '#d2f244',
    accentSideColor: '#8cb014',
  },
  {
    id: 'ragdoll',
    name: '布偶猫',
    emoji: '🐱',
    builtin: true,
    furColor: '#fbf9f3',
    faceShape: 'yuumi',
    headWidth: 1.01,
    tailFluffy: true,
    tailGradient: true,
    tailStyle: 'plume',
    eyeColorTop: '#244b8f',
    eyeColorBottom: '#92d6ff',
    pupilShape: 'round',
    eyeCatchlight: true,
    eyeCatchlightStyle: 'single',
    eyeEyeliner: true,
    accentColor: '#7ac7ff',
    accentSideColor: '#4690d8',
  },
  {
    id: 'dafeiyu',
    name: '大肥鱼',
    emoji: '🐳',
    builtin: true,
    furColor: '#2957a4',
    eyeColorTop: '#2563eb',
    accentColor: '#5cc8ff',
    accentSideColor: '#2563eb',
  },
  {
    id: 'naiwa',
    name: '奶蛙',
    emoji: '',
    builtin: true,
    furColor: '#f8df49',
    eyeColorTop: '#ffffff',
    accentColor: '#ffe14d',
    accentSideColor: '#d99f18',
  },
  {
    id: ROSEWATCH_ID,
    name: '铃兰·时光花园',
    emoji: '💠',
    builtin: true,
    furColor: '#264d92',
    eyeColorTop: '#634126',
    accentColor: '#8abaff',
    accentSideColor: '#4763a4',
  },
  {
    id: NAILONG_ID,
    name: '奶龙·疯帽子',
    emoji: '🎩',
    builtin: true,
    furColor: '#f3be22',
    eyeColorTop: '#33b85b',
    accentColor: '#f5c542',
    accentSideColor: '#9e4138',
  },
  {
    id: NAILONG_CLASSIC_ID,
    name: '奶龙·经典原版',
    emoji: '🐲',
    builtin: true,
    furColor: '#f3be22',
    eyeColorTop: '#33b85b',
    accentColor: '#f5c542',
    accentSideColor: '#c98a14',
  },
  {
    id: DOUBAO_ID,
    name: '豆包·经典原版',
    emoji: '🧣',
    builtin: true,
    furColor: '#d9282f',
    eyeColorTop: '#522814',
    accentColor: '#ef4444',
    accentSideColor: '#991b1b',
  },
  {
    id: GPT_ID,
    name: 'GPT·白龙娘',
    emoji: '🐉',
    builtin: true,
    furColor: '#eef0fa',
    eyeColorTop: '#8e88cc',
    accentColor: '#b8c4ff',
    accentSideColor: '#6474b8',
  },
  {
    id: GEMINI_ID,
    name: 'Gemini·星光偶像',
    emoji: '✨',
    builtin: true,
    furColor: '#8c6ef2',
    eyeColorTop: '#e84086',
    rightEyeColorTop: '#ebb022',
    accentColor: '#c084fc',
    accentSideColor: '#6d28d9',
  },
  {
    id: GUGUGAGA_ID,
    name: '咕咕嘎嘎',
    emoji: '🐧',
    builtin: true,
    furColor: '#434a5e',
    eyeColorTop: '#589cc4',
    accentColor: '#fbbf24',
    accentSideColor: '#475569',
  },
  {
    id: GROK_ID,
    name: 'Grok·哥特双马尾',
    emoji: '🦇',
    builtin: true,
    furColor: '#261e2e',
    eyeColorTop: '#3c8cf0',
    accentColor: '#f43f5e',
    accentSideColor: '#9f1239',
  },
  {
    id: QWEN_ID,
    name: 'Qwen·青紫华裳',
    emoji: '🎐',
    builtin: true,
    furColor: '#6878dc',
    eyeColorTop: '#9c7ef0',
    accentColor: '#818cf8',
    accentSideColor: '#4338ca',
  },
  {
    id: KIMI_ID,
    name: 'Kimi·月相少女',
    emoji: '🌙',
    builtin: true,
    furColor: '#3e4e98',
    eyeColorTop: '#8898e6',
    accentColor: '#a5b4fc',
    accentSideColor: '#3730a3',
  },
  {
    id: GLM_ID,
    name: 'GLM·智谱狐娘',
    emoji: '🦊',
    builtin: true,
    furColor: '#1e2438',
    eyeColorTop: '#587eb8',
    accentColor: '#60a5fa',
    accentSideColor: '#1e3a8a',
  },
  {
    id: MINIMAX_ID,
    name: 'MiniMax·海螺娘',
    emoji: '🐚',
    builtin: true,
    furColor: '#f5886c',
    eyeColorTop: '#ec6c44',
    accentColor: '#fb923c',
    accentSideColor: '#e11d48',
  },
];

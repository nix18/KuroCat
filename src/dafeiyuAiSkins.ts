import doubaoIdle from './assets/ai_chibis/doubao_idle.webp';
import doubaoBlink from './assets/ai_chibis/doubao_blink.webp';
import doubaoShy from './assets/ai_chibis/doubao_shy.webp';
import doubaoHappy from './assets/ai_chibis/doubao_happy.webp';
import gptIdle from './assets/ai_chibis/gpt_idle.webp';
import gptBlink from './assets/ai_chibis/gpt_blink.webp';
import gptShy from './assets/ai_chibis/gpt_shy.webp';
import gptHappy from './assets/ai_chibis/gpt_happy.webp';
import geminiIdle from './assets/ai_chibis/gemini_idle.webp';
import geminiBlink from './assets/ai_chibis/gemini_blink.webp';
import geminiShy from './assets/ai_chibis/gemini_shy.webp';
import geminiHappy from './assets/ai_chibis/gemini_happy.webp';
import gugugagaIdle from './assets/ai_chibis/gugugaga_idle.webp';
import gugugagaBlink from './assets/ai_chibis/gugugaga_blink.webp';
import gugugagaShy from './assets/ai_chibis/gugugaga_shy.webp';
import gugugagaHappy from './assets/ai_chibis/gugugaga_happy.webp';
import grokIdle from './assets/ai_chibis/grok_idle.webp';
import grokBlink from './assets/ai_chibis/grok_blink.webp';
import grokShy from './assets/ai_chibis/grok_shy.webp';
import grokHappy from './assets/ai_chibis/grok_happy.webp';
import qwenIdle from './assets/ai_chibis/qwen_idle.webp';
import qwenBlink from './assets/ai_chibis/qwen_blink.webp';
import qwenShy from './assets/ai_chibis/qwen_shy.webp';
import qwenHappy from './assets/ai_chibis/qwen_happy.webp';
import kimiIdle from './assets/ai_chibis/kimi_idle.webp';
import kimiBlink from './assets/ai_chibis/kimi_blink.webp';
import kimiShy from './assets/ai_chibis/kimi_shy.webp';
import kimiHappy from './assets/ai_chibis/kimi_happy.webp';
import glmIdle from './assets/ai_chibis/glm_idle.webp';
import glmBlink from './assets/ai_chibis/glm_blink.webp';
import glmShy from './assets/ai_chibis/glm_shy.webp';
import glmHappy from './assets/ai_chibis/glm_happy.webp';
import minimaxIdle from './assets/ai_chibis/minimax_idle.webp';
import minimaxBlink from './assets/ai_chibis/minimax_blink.webp';
import minimaxShy from './assets/ai_chibis/minimax_shy.webp';
import minimaxHappy from './assets/ai_chibis/minimax_happy.webp';

import type { ChibiBangsSpec, ChibiEyeSocket, ChibiSkinProfile } from './dafeiyuSkins';

export type AiChibiCompanionId =
  | 'doubao'
  | 'gpt'
  | 'gemini'
  | 'gugugaga'
  | 'grok'
  | 'qwen'
  | 'kimi'
  | 'glm'
  | 'minimax';

function makeAnimeEyeSocket(
  side: -1 | 1,
  ix: number,
  iy: number,
  irx: number,
  iry: number,
  sw = 11.8,
  shTop = 8.0,
  shBot = 10.2,
): ChibiEyeSocket {
  const pts: Array<readonly [number, number]> =
    side === -1
      ? [
          [ix - sw * 0.98, iy - shTop * 0.28], [ix - sw * 0.56, iy - shTop * 0.90], [ix + sw * 0.04, iy - shTop * 1.0],
          [ix + sw * 0.66, iy - shTop * 0.78], [ix + sw * 0.96, iy - shTop * 0.22], [ix + sw * 0.88, iy + shBot * 0.62],
          [ix + sw * 0.38, iy + shBot * 1.0], [ix - sw * 0.34, iy + shBot * 1.0], [ix - sw * 0.86, iy + shBot * 0.68],
          [ix - sw * 0.98, iy + shBot * 0.16],
        ]
      : [
          [ix - sw * 0.96, iy - shTop * 0.22], [ix - sw * 0.66, iy - shTop * 0.78], [ix - sw * 0.04, iy - shTop * 1.0],
          [ix + sw * 0.56, iy - shTop * 0.90], [ix + sw * 0.98, iy - shTop * 0.28], [ix + sw * 0.98, iy + shBot * 0.16],
          [ix + sw * 0.86, iy + shBot * 0.68], [ix + sw * 0.34, iy + shBot * 1.0], [ix - sw * 0.38, iy + shBot * 1.0],
          [ix - sw * 0.88, iy + shBot * 0.62],
        ];
  return { side, ix, iy, irx, iry, pts };
}

function makeBangs(
  cropX: number,
  cropY: number,
  cropW: number,
  cropH: number,
  cx0: number,
  cx1: number,
  yMax: number,
  ox0: number,
  ox1: number,
  oYMax: number,
  colorFn: (r: number, g: number, b: number) => boolean,
): ChibiBangsSpec {
  return {
    cropX,
    cropY,
    cropW,
    cropH,
    isHairPixel: (r, g, b, a, x, y) => {
      if (a <= 90) return false;
      const inZone = (x >= cx0 && x <= cx1 && y <= yMax) || ((x <= ox0 || x >= ox1) && y <= oYMax);
      if (!inZone) return false;
      const isSkin = r > 232 && g > 202 && b > 180 && r >= b + 12;
      return !isSkin && colorFn(r, g, b);
    },
  };
}

const PRIVACY_LABEL = '🔒 非礼勿视 · 已隐藏按键';

export const AI_CHIBI_SKINS: Record<AiChibiCompanionId, ChibiSkinProfile> = {
  doubao: {
    id: 'doubao',
    sprites: { idle: doubaoIdle, blink: doubaoBlink, shy: doubaoShy, happy: doubaoHappy },
    anchors: {
      eyeWorld: [0.513, 0.444], cheekL: [0.384, 0.495], cheekR: [0.629, 0.495],
      shL: [0.411, 0.626], shR: [0.594, 0.626],
      privacyEyeL: [0.425, 0.444], privacyEyeR: [0.602, 0.444], tailRoot: [0.578, 0.752],
    },
    eyes: {
      left: makeAnimeEyeSocket(-1, 96.0, 125.6, 8.6, 9.2, 12.2, 8.4, 9.8),
      right: makeAnimeEyeSocket(1, 134.2, 125.6, 8.6, 9.2, 12.2, 8.4, 9.8),
      palette: {
        scleraStops: ['#d8c4bc', '#f2e4de', '#fcf4f0', '#fffaf8'],
        rim: '#2e160d',
        irisStops: ['#2b130a', '#522814', '#8c522c', '#dfae74', '#b8824c'],
        lowerGlow: 'rgba(255, 224, 174, 0.70)',
        pupilOuter: 'rgba(40, 16, 8, 0.92)',
        pupilInner: 'rgba(22, 8, 4, 0.96)',
        upperShadow: 'rgba(42, 18, 10, 0.38)',
        catchlight: 'rgba(255, 252, 248, 0.98)',
      },
    },
    bangs: null,
    arm: {
      mode: 'sleeved',
      sleeveStops: ['#20232a', '#2b2e37', '#373b46'], sleeveOutline: '#16181e',
      trimColor: 'rgba(218, 44, 52, 0.85)', cuffFill: '#2f333e', cuffOutline: '#16181e',
      handFill: '#fde7dd', handOutline: '#462b22', handShade: 'rgba(232, 164, 150, 0.24)',
    },
    tailKind: 'knit_scarf',
    fx: { rippleColor: '#f87171', heartEmoji: '❤️', dropEmoji: '✨' },
    accentColor: '#ef4444',
    accentSideColor: '#991b1b',
    privacyLabel: PRIVACY_LABEL,
  },

  gpt: {
    id: 'gpt',
    sprites: { idle: gptIdle, blink: gptBlink, shy: gptShy, happy: gptHappy },
    anchors: {
      eyeWorld: [0.486, 0.464], cheekL: [0.357, 0.509], cheekR: [0.616, 0.509],
      shL: [0.415, 0.626], shR: [0.571, 0.626],
      privacyEyeL: [0.394, 0.464], privacyEyeR: [0.578, 0.464], tailRoot: [0.592, 0.762],
    },
    eyes: {
      left: makeAnimeEyeSocket(-1, 88.2, 132.4, 8.5, 9.5, 11.8, 8.0, 10.4),
      right: makeAnimeEyeSocket(1, 129.6, 132.4, 8.5, 9.5, 11.8, 8.0, 10.4),
      palette: {
        scleraStops: ['#d2cedc', '#ebe8f2', '#f7f5fc', '#ffffff'],
        rim: '#3f3860',
        irisStops: ['#473e72', '#7068a6', '#a4a0dc', '#dfe0ff', '#c6c6f4'],
        lowerGlow: 'rgba(226, 232, 255, 0.76)',
        pupilOuter: 'rgba(66, 56, 114, 0.82)',
        pupilInner: 'rgba(42, 36, 78, 0.90)',
        upperShadow: 'rgba(72, 62, 114, 0.34)',
        catchlight: 'rgba(255, 255, 255, 0.98)',
      },
    },
    bangs: makeBangs(70, 105, 78, 34, 98, 119, 134, 75, 143, 138, (r, _g, b) => b >= r - 8 && r > 110),
    arm: {
      mode: 'sleeved',
      sleeveStops: ['#dfe3f4', '#eff1fa', '#ffffff'], sleeveOutline: '#565378',
      trimColor: 'rgba(176, 182, 224, 0.92)', buttonColor: '#dbe4ff',
      cuffFill: '#ffffff', cuffOutline: '#5d5a82',
      handFill: '#fef0ea', handOutline: '#52445a', handShade: 'rgba(228, 178, 174, 0.22)',
    },
    tailKind: 'white_dragon',
    fx: { rippleColor: '#c7d2fe', heartEmoji: '🤍', dropEmoji: '💠' },
    accentColor: '#b8c4ff',
    accentSideColor: '#6474b8',
    privacyLabel: PRIVACY_LABEL,
  },

  gemini: {
    id: 'gemini',
    sprites: { idle: geminiIdle, blink: geminiBlink, shy: geminiShy, happy: geminiHappy },
    anchors: {
      eyeWorld: [0.490, 0.469], cheekL: [0.357, 0.511], cheekR: [0.625, 0.511],
      shL: [0.415, 0.626], shR: [0.571, 0.626],
      privacyEyeL: [0.398, 0.469], privacyEyeR: [0.582, 0.469], tailRoot: [0.594, 0.758],
    },
    eyes: {
      left: makeAnimeEyeSocket(-1, 89.2, 132.2, 8.4, 9.2, 11.6, 8.0, 9.8),
      right: makeAnimeEyeSocket(1, 130.6, 132.2, 8.4, 9.2, 11.6, 8.0, 9.8),
      palette: {
        scleraStops: ['#d8c4d2', '#f0e2ec', '#faf2f8', '#ffffff'],
        rim: '#4e1232',
        irisStops: ['#5c0e36', '#a41e5c', '#e84086', '#ffa2ca', '#f270a6'],
        lowerGlow: 'rgba(255, 190, 224, 0.78)',
        pupilOuter: 'rgba(78, 12, 46, 0.90)',
        pupilInner: 'rgba(42, 6, 26, 0.96)',
        upperShadow: 'rgba(84, 18, 52, 0.36)',
        catchlight: 'rgba(255, 252, 255, 0.98)',
        sparkle: true,
      },
      rightPalette: {
        scleraStops: ['#dcd2c0', '#f2eadc', '#fcf7ee', '#ffffff'],
        rim: '#4e280a',
        irisStops: ['#663408', '#b06410', '#ebb022', '#fff098', '#f2ca4e'],
        lowerGlow: 'rgba(255, 240, 146, 0.78)',
        pupilOuter: 'rgba(88, 42, 6, 0.90)',
        pupilInner: 'rgba(48, 20, 4, 0.96)',
        upperShadow: 'rgba(92, 46, 10, 0.36)',
        catchlight: 'rgba(255, 254, 246, 0.98)',
        sparkle: true,
      },
    },
    bangs: makeBangs(72, 108, 76, 30, 99, 120, 134, 76, 144, 138, (r, g, b) => b > g + 8 && b >= r - 12),
    arm: {
      mode: 'sleeved',
      sleeveStops: ['#282254', '#403482', '#6450b6'], sleeveOutline: '#2a1d4c',
      trimColor: '#f6dc84', buttonColor: '#c084fc', cuffFill: '#faf6ff', cuffOutline: '#3c2a6c',
      handFill: '#fdeae4', handOutline: '#4b2f44', handShade: 'rgba(232, 166, 174, 0.24)',
    },
    tailKind: 'star_cat',
    fx: { rippleColor: '#d8b4fe', heartEmoji: '💜', dropEmoji: '✦' },
    accentColor: '#c084fc',
    accentSideColor: '#6d28d9',
    privacyLabel: PRIVACY_LABEL,
  },

  gugugaga: {
    id: 'gugugaga',
    sprites: { idle: gugugagaIdle, blink: gugugagaBlink, shy: gugugagaShy, happy: gugugagaHappy },
    anchors: {
      eyeWorld: [0.494, 0.498], cheekL: [0.366, 0.532], cheekR: [0.625, 0.532],
      shL: [0.388, 0.640], shR: [0.603, 0.640],
      privacyEyeL: [0.400, 0.496], privacyEyeR: [0.588, 0.496], tailRoot: [0.592, 0.784],
    },
    eyes: {
      left: makeAnimeEyeSocket(-1, 89.8, 138.6, 9.0, 10.6, 12.6, 9.2, 11.8),
      right: makeAnimeEyeSocket(1, 131.8, 138.6, 9.0, 10.6, 12.6, 9.2, 11.8),
      palette: {
        scleraStops: ['#ced2da', '#eaecf0', '#f6f8fa', '#ffffff'],
        rim: '#1c2638',
        irisStops: ['#162844', '#26527c', '#589cc4', '#f6cf78', '#e6ad54'],
        lowerGlow: 'rgba(255, 224, 146, 0.78)',
        pupilOuter: 'rgba(18, 36, 64, 0.90)',
        pupilInner: 'rgba(10, 20, 38, 0.96)',
        upperShadow: 'rgba(22, 32, 54, 0.38)',
        catchlight: 'rgba(255, 254, 252, 0.98)',
      },
    },
    bangs: {
      cropX: 68, cropY: 106, cropW: 86, cropH: 20,
      isHairPixel: (r, g, b, a, _x, y) => a > 90 && y <= 122 && r < 120 && g < 120 && b < 142,
    },
    arm: {
      mode: 'plush_bare',
      sleeveStops: ['#323746', '#434a5e', '#535c72'], sleeveOutline: '#1f232e',
      handFill: '#4a5266', handOutline: '#1f232e', handShade: 'rgba(22, 26, 38, 0.28)',
    },
    tailKind: 'penguin_plush',
    fx: { rippleColor: '#fbbf24', heartEmoji: '💛', dropEmoji: '🐧' },
    accentColor: '#fbbf24',
    accentSideColor: '#475569',
    privacyLabel: PRIVACY_LABEL,
  },

  grok: {
    id: 'grok',
    sprites: { idle: grokIdle, blink: grokBlink, shy: grokShy, happy: grokHappy },
    anchors: {
      eyeWorld: [0.490, 0.469], cheekL: [0.366, 0.509], cheekR: [0.616, 0.509],
      shL: [0.411, 0.626], shR: [0.571, 0.626],
      privacyEyeL: [0.407, 0.469], privacyEyeR: [0.573, 0.469], tailRoot: [0.592, 0.758],
    },
    eyes: {
      left: makeAnimeEyeSocket(-1, 91.4, 133.6, 8.4, 9.5, 11.4, 8.0, 10.2),
      right: makeAnimeEyeSocket(1, 128.4, 133.6, 8.4, 9.5, 11.4, 8.0, 10.2),
      palette: {
        scleraStops: ['#d0d0dc', '#ececf2', '#f8f8fc', '#ffffff'],
        rim: '#122452',
        irisStops: ['#0d2466', '#1c4cb8', '#3c8cf0', '#a6dcff', '#74bef6'],
        lowerGlow: 'rgba(176, 232, 255, 0.76)',
        pupilOuter: 'rgba(10, 30, 88, 0.92)',
        pupilInner: 'rgba(6, 16, 52, 0.96)',
        upperShadow: 'rgba(16, 28, 72, 0.40)',
        catchlight: 'rgba(250, 254, 255, 0.98)',
      },
    },
    bangs: makeBangs(74, 108, 72, 30, 101, 118, 135, 78, 142, 138, (r, _g, b) => r > 170 && r - b > 24),
    arm: {
      mode: 'sleeved',
      sleeveStops: ['#191420', '#261e2e', '#35263a'], sleeveOutline: '#120e16',
      trimColor: '#e8c06c', buttonColor: '#df2942', cuffFill: '#fcf7f4', cuffOutline: '#261b28',
      handFill: '#feece4', handOutline: '#462c30', handShade: 'rgba(228, 162, 160, 0.24)',
    },
    tailKind: 'demon_arrow',
    fx: { rippleColor: '#fb7185', heartEmoji: '🖤', dropEmoji: '❤️' },
    accentColor: '#f43f5e',
    accentSideColor: '#9f1239',
    privacyLabel: PRIVACY_LABEL,
  },

  qwen: {
    id: 'qwen',
    sprites: { idle: qwenIdle, blink: qwenBlink, shy: qwenShy, happy: qwenHappy },
    anchors: {
      eyeWorld: [0.495, 0.447], cheekL: [0.366, 0.491], cheekR: [0.625, 0.491],
      shL: [0.411, 0.612], shR: [0.580, 0.612],
      privacyEyeL: [0.407, 0.447], privacyEyeR: [0.582, 0.447], tailRoot: [0.592, 0.758],
    },
    eyes: {
      left: makeAnimeEyeSocket(-1, 91.2, 127.0, 8.5, 9.5, 11.6, 8.0, 10.4),
      right: makeAnimeEyeSocket(1, 130.6, 127.0, 8.5, 9.5, 11.6, 8.0, 10.4),
      palette: {
        scleraStops: ['#d4cee0', '#eeeaf6', '#f8f6fc', '#ffffff'],
        rim: '#362468',
        irisStops: ['#3c267c', '#6848b8', '#9c7ef0', '#ded4ff', '#bea8fc'],
        lowerGlow: 'rgba(224, 212, 255, 0.76)',
        pupilOuter: 'rgba(54, 34, 112, 0.88)',
        pupilInner: 'rgba(32, 18, 72, 0.94)',
        upperShadow: 'rgba(54, 36, 108, 0.36)',
        catchlight: 'rgba(255, 254, 255, 0.98)',
      },
    },
    bangs: makeBangs(74, 102, 72, 28, 101, 119, 128, 78, 143, 132, (r, g, b) => b > g + 8 && b >= r - 10),
    arm: {
      mode: 'sleeved',
      sleeveStops: ['#303a82', '#4452a6', '#5e6ec8'], sleeveOutline: '#262e66',
      trimColor: '#f2d686', buttonColor: '#dbe2ff', cuffFill: '#fcfaff', cuffOutline: '#323c7a',
      handFill: '#fdebe4', handOutline: '#463456', handShade: 'rgba(224, 168, 174, 0.22)',
    },
    tailKind: 'silk_tassel',
    fx: { rippleColor: '#a5b4fc', heartEmoji: '💙', dropEmoji: '🎐' },
    accentColor: '#818cf8',
    accentSideColor: '#4338ca',
    privacyLabel: PRIVACY_LABEL,
  },

  kimi: {
    id: 'kimi',
    sprites: { idle: kimiIdle, blink: kimiBlink, shy: kimiShy, happy: kimiHappy },
    anchors: {
      eyeWorld: [0.487, 0.464], cheekL: [0.357, 0.509], cheekR: [0.616, 0.509],
      shL: [0.411, 0.619], shR: [0.571, 0.619],
      privacyEyeL: [0.396, 0.464], privacyEyeR: [0.578, 0.464], tailRoot: [0.592, 0.758],
    },
    eyes: {
      left: makeAnimeEyeSocket(-1, 89.0, 132.6, 8.8, 9.8, 12.0, 8.2, 10.8),
      right: makeAnimeEyeSocket(1, 129.4, 132.6, 8.8, 9.8, 12.0, 8.2, 10.8),
      palette: {
        scleraStops: ['#d2d0e0', '#eceaf6', '#f8f7fc', '#ffffff'],
        rim: '#2c3064',
        irisStops: ['#303676', '#5460ad', '#8898e6', '#d8e0ff', '#b2bef8'],
        lowerGlow: 'rgba(218, 228, 255, 0.76)',
        pupilOuter: 'rgba(42, 48, 108, 0.88)',
        pupilInner: 'rgba(24, 28, 70, 0.94)',
        upperShadow: 'rgba(42, 48, 102, 0.36)',
        catchlight: 'rgba(255, 255, 255, 0.98)',
      },
    },
    bangs: makeBangs(70, 105, 78, 34, 99, 118, 134, 75, 143, 138, (r, _g, b) => b >= r - 8 && r > 110),
    arm: {
      mode: 'sleeved',
      sleeveStops: ['#1e2652', '#2c3876', '#3e4e98'], sleeveOutline: '#181e42',
      trimColor: '#d8e0fc', buttonColor: '#f4dc86', cuffFill: '#fbfcff', cuffOutline: '#2c3566',
      handFill: '#fdebe6', handOutline: '#443452', handShade: 'rgba(224, 168, 178, 0.22)',
    },
    tailKind: 'moon_ribbon',
    fx: { rippleColor: '#c7d2fe', heartEmoji: '💜', dropEmoji: '🌙' },
    accentColor: '#a5b4fc',
    accentSideColor: '#3730a3',
    privacyLabel: PRIVACY_LABEL,
  },

  glm: {
    id: 'glm',
    sprites: { idle: glmIdle, blink: glmBlink, shy: glmShy, happy: glmHappy },
    anchors: {
      eyeWorld: [0.495, 0.474], cheekL: [0.366, 0.518], cheekR: [0.625, 0.518],
      shL: [0.411, 0.629], shR: [0.580, 0.629],
      privacyEyeL: [0.409, 0.474], privacyEyeR: [0.580, 0.474], tailRoot: [0.592, 0.762],
    },
    eyes: {
      left: makeAnimeEyeSocket(-1, 91.6, 134.8, 8.8, 9.6, 11.8, 8.0, 10.6),
      right: makeAnimeEyeSocket(1, 130.2, 134.8, 8.8, 9.6, 11.8, 8.0, 10.6),
      palette: {
        scleraStops: ['#cdd2de', '#e9ecf4', '#f6f8fc', '#ffffff'],
        rim: '#182442',
        irisStops: ['#162448', '#2a447c', '#587eb8', '#b8d4f8', '#8eb0e0'],
        lowerGlow: 'rgba(196, 224, 255, 0.72)',
        pupilOuter: 'rgba(18, 30, 62, 0.92)',
        pupilInner: 'rgba(10, 18, 40, 0.96)',
        upperShadow: 'rgba(20, 28, 56, 0.40)',
        catchlight: 'rgba(250, 254, 255, 0.98)',
      },
    },
    bangs: makeBangs(74, 108, 72, 32, 102, 118, 136, 78, 143, 140, (r, g, b) => r < 115 && g < 115 && b < 140),
    arm: {
      mode: 'sleeved',
      sleeveStops: ['#161926', '#22283c', '#303852'], sleeveOutline: '#10121c',
      trimColor: '#6aa6ff', buttonColor: '#ffffff', cuffFill: '#f9fbff', cuffOutline: '#181c2c',
      handFill: '#fdece6', handOutline: '#3c3040', handShade: 'rgba(224, 168, 172, 0.22)',
    },
    tailKind: 'fox_flame',
    fx: { rippleColor: '#60a5fa', heartEmoji: '💙', dropEmoji: '🦊' },
    accentColor: '#60a5fa',
    accentSideColor: '#1e3a8a',
    privacyLabel: PRIVACY_LABEL,
  },

  minimax: {
    id: 'minimax',
    sprites: { idle: minimaxIdle, blink: minimaxBlink, shy: minimaxShy, happy: minimaxHappy },
    anchors: {
      eyeWorld: [0.495, 0.486], cheekL: [0.366, 0.531], cheekR: [0.625, 0.531],
      shL: [0.420, 0.633], shR: [0.571, 0.633],
      privacyEyeL: [0.407, 0.486], privacyEyeR: [0.582, 0.486], tailRoot: [0.588, 0.762],
    },
    eyes: {
      left: makeAnimeEyeSocket(-1, 91.2, 138.2, 8.6, 9.5, 11.6, 8.0, 10.5),
      right: makeAnimeEyeSocket(1, 130.6, 138.2, 8.6, 9.5, 11.6, 8.0, 10.5),
      palette: {
        scleraStops: ['#dcc8c0', '#f4e8e2', '#fcf5f2', '#ffffff'],
        rim: '#561c16',
        irisStops: ['#6e1c18', '#b83828', '#ec6c44', '#ffd092', '#f49a68'],
        lowerGlow: 'rgba(255, 218, 152, 0.76)',
        pupilOuter: 'rgba(84, 22, 16, 0.90)',
        pupilInner: 'rgba(46, 10, 8, 0.96)',
        upperShadow: 'rgba(88, 28, 20, 0.36)',
        catchlight: 'rgba(255, 253, 248, 0.98)',
      },
    },
    bangs: makeBangs(74, 112, 72, 30, 101, 119, 139, 78, 143, 142, (r, g, _b) => r > 175 && r - g > 22),
    arm: {
      mode: 'sleeved',
      sleeveStops: ['#eedad2', '#f8e8e2', '#fff4ef'], sleeveOutline: '#703830',
      trimColor: '#f07470', buttonColor: '#f5b084', cuffFill: '#ffe4e6', cuffOutline: '#743630',
      handFill: '#fde8de', handOutline: '#563028', handShade: 'rgba(235, 162, 148, 0.24)',
    },
    tailKind: 'conch_ribbon',
    fx: { rippleColor: '#fb923c', heartEmoji: '🧡', dropEmoji: '🐚' },
    accentColor: '#fb923c',
    accentSideColor: '#e11d48',
    privacyLabel: PRIVACY_LABEL,
  },
};

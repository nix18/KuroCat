import dafeiyuIdleUrl from './assets/dafeiyu/notail_idle.webp';
import dafeiyuBlinkUrl from './assets/dafeiyu/notail_blink.webp';
import dafeiyuShyUrl from './assets/dafeiyu/notail_shy.webp';
import dafeiyuHappyUrl from './assets/dafeiyu/notail_happy2.webp';

import rosewatchIdleUrl from './assets/rosewatch/chibi_idle.webp';
import rosewatchBlinkUrl from './assets/rosewatch/chibi_blink.webp';
import rosewatchShyUrl from './assets/rosewatch/chibi_shy.webp';
import rosewatchHappyUrl from './assets/rosewatch/chibi_happy.webp';

import hatterIdleUrl from './assets/nailong/hatter_idle.webp';
import hatterBlinkUrl from './assets/nailong/hatter_blink.webp';
import hatterShyUrl from './assets/nailong/hatter_shy.webp';
import hatterHappyUrl from './assets/nailong/hatter_happy.webp';

import classicIdleUrl from './assets/nailong/classic_idle.webp';
import classicBlinkUrl from './assets/nailong/classic_blink.webp';
import classicShyUrl from './assets/nailong/classic_shy.webp';
import classicHappyUrl from './assets/nailong/classic_happy.webp';

export { drawChibiTail, type ChibiTailKind } from './dafeiyuTails';
import type { ChibiTailKind } from './dafeiyuTails';
import { AI_CHIBI_SKINS, type AiChibiCompanionId } from './dafeiyuAiSkins';

export type ChibiCompanionId = 'dafeiyu' | 'rosewatch' | 'nailong' | 'nailong_classic' | AiChibiCompanionId;

export interface ChibiEyeSocket {
  side: -1 | 1;
  ix: number;
  iy: number;
  irx: number;
  iry: number;
  pts: ReadonlyArray<readonly [number, number]>;
}

export interface ChibiEyePalette {
  scleraStops: readonly [string, string, string, string];
  rim: string;
  irisStops: readonly [string, string, string, string, string];
  lowerGlow: string;
  pupilOuter: string;
  pupilInner: string;
  upperShadow: string;
  catchlight: string;
  sparkle?: boolean;
}

export interface ChibiBangsSpec {
  cropX: number;
  cropY: number;
  cropW: number;
  cropH: number;
  isHairPixel: (r: number, g: number, b: number, a: number, x: number, y: number) => boolean;
}

export interface ChibiArmPalette {
  mode: 'sleeved' | 'plush_bare';
  sleeveStops: readonly [string, string, string];
  sleeveOutline: string;
  trimColor?: string;
  buttonColor?: string;
  cuffFill?: string;
  cuffOutline?: string;
  handFill: string;
  handOutline: string;
  handShade: string;
}

export interface ChibiSkinProfile {
  id: ChibiCompanionId;
  sprites: { idle: string; blink: string; shy: string; happy: string };
  anchors: {
    eyeWorld: readonly [number, number];
    cheekL: readonly [number, number];
    cheekR: readonly [number, number];
    shL: readonly [number, number];
    shR: readonly [number, number];
    privacyEyeL: readonly [number, number];
    privacyEyeR: readonly [number, number];
    tailRoot: readonly [number, number];
  };
  eyes: {
    left: ChibiEyeSocket;
    right: ChibiEyeSocket;
    palette: ChibiEyePalette;
    /** Optional right-eye palette override for heterochromia characters (e.g. Gemini pink/gold eyes). */
    rightPalette?: ChibiEyePalette;
  };
  bangs: ChibiBangsSpec | null;
  arm: ChibiArmPalette;
  tailKind: ChibiTailKind;
  fx: { rippleColor: string; heartEmoji: string; dropEmoji: string };
  accentColor: string;
  accentSideColor: string;
  privacyLabel: string;
}

export function resolveChibiCompanionId(breedId?: string): ChibiCompanionId {
  if (breedId && Object.prototype.hasOwnProperty.call(CHIBI_SKINS, breedId)) {
    return breedId as ChibiCompanionId;
  }
  return 'dafeiyu';
}

const NAILONG_EMERALD_EYE_PALETTE: ChibiEyePalette = {
  scleraStops: ['#d6dfd8', '#edf2ee', '#f8faf8', '#ffffff'],
  rim: '#153022',
  irisStops: ['#0d3820', '#1c6338', '#3db064', '#9ceab4', '#74cc92'],
  lowerGlow: 'rgba(182, 248, 200, 0.72)',
  pupilOuter: 'rgba(8, 42, 24, 0.92)',
  pupilInner: 'rgba(4, 22, 12, 0.96)',
  upperShadow: 'rgba(12, 42, 26, 0.36)',
  catchlight: 'rgba(250, 255, 252, 0.98)',
  sparkle: true,
};

export const CHIBI_SKINS: Record<ChibiCompanionId, ChibiSkinProfile> = {
  dafeiyu: {
    id: 'dafeiyu',
    sprites: {
      idle: dafeiyuIdleUrl,
      blink: dafeiyuBlinkUrl,
      shy: dafeiyuShyUrl,
      happy: dafeiyuHappyUrl,
    },
    anchors: {
      eyeWorld: [0.49, 0.494],
      cheekL: [0.363, 0.548],
      cheekR: [0.609, 0.548],
      shL: [0.402, 0.646],
      shR: [0.594, 0.646],
      privacyEyeL: [0.382, 0.484],
      privacyEyeR: [0.596, 0.484],
      tailRoot: [0.566, 0.772],
    },
    eyes: {
      left: {
        side: -1,
        ix: 85.0,
        iy: 137.0,
        irx: 9.4,
        iry: 10.2,
        pts: [
          [70.2, 132.5], [76.2, 127.6], [85.2, 127.0], [93.6, 129.0], [97.4, 134.2],
          [95.6, 143.2], [89.2, 147.0], [80.2, 147.0], [72.8, 143.5], [70.2, 137.8],
        ],
      },
      right: {
        side: 1,
        ix: 132.8,
        iy: 137.0,
        irx: 9.4,
        iry: 10.2,
        pts: [
          [120.4, 134.2], [124.2, 129.0], [132.8, 127.0], [141.6, 127.6], [147.4, 132.5],
          [147.4, 137.8], [144.8, 143.5], [137.4, 147.0], [128.6, 147.0], [122.2, 143.2],
        ],
      },
      palette: {
        scleraStops: ['#c0b4c8', '#e8dce2', '#f6ecf0', '#faf3f5'],
        rim: '#1a2446',
        irisStops: ['#162654', '#28407c', '#5898ca', '#b6e4f6', '#90b8cc'],
        lowerGlow: 'rgba(164, 226, 248, 0.62)',
        pupilOuter: 'rgba(10, 30, 74, 0.92)',
        pupilInner: 'rgba(4, 18, 52, 0.96)',
        upperShadow: 'rgba(18, 28, 64, 0.40)',
        catchlight: 'rgba(244, 250, 255, 0.97)',
      },
    },
    bangs: {
      cropX: 60,
      cropY: 105,
      cropW: 102,
      cropH: 42,
      isHairPixel: (r, g, b, a, x, y) => {
        const inCenter = (x >= 96 && x <= 122 && y <= 137) || (x >= 100 && x <= 118 && y <= 141);
        const inOuter = (x <= 69 || x >= 149) && y <= 145;
        return a > 90 && (inCenter || inOuter) && ((r < 175 && b >= r - 6) || (r < 125 && g < 120 && b < 165));
      },
    },
    arm: {
      mode: 'sleeved',
      sleeveStops: ['#1f223b', '#272b4b', '#31365e'],
      sleeveOutline: '#181a2e',
      trimColor: 'rgba(205, 212, 232, 0.85)',
      buttonColor: '#e7c67b',
      cuffFill: '#f8f9fe',
      cuffOutline: '#252844',
      handFill: '#fde7df',
      handOutline: '#3d2c35',
      handShade: 'rgba(235, 168, 158, 0.24)',
    },
    tailKind: 'whale',
    fx: { rippleColor: '#67d8ff', heartEmoji: '💙', dropEmoji: '💧' },
    accentColor: '#5cc8ff',
    accentSideColor: '#2563eb',
    privacyLabel: '🔒 非礼勿视 · 已隐藏按键',
  },

  rosewatch: {
    id: 'rosewatch',
    sprites: {
      idle: rosewatchIdleUrl,
      blink: rosewatchBlinkUrl,
      shy: rosewatchShyUrl,
      happy: rosewatchHappyUrl,
    },
    anchors: {
      eyeWorld: [0.5, 0.462],
      cheekL: [0.376, 0.515],
      cheekR: [0.624, 0.515],
      shL: [0.418, 0.634],
      shR: [0.582, 0.634],
      privacyEyeL: [0.394, 0.456],
      privacyEyeR: [0.606, 0.456],
      tailRoot: [0.592, 0.764],
    },
    eyes: {
      left: {
        side: -1,
        ix: 88.0,
        iy: 128.0,
        irx: 8.9,
        iry: 9.4,
        pts: [
          [74.2, 123.6], [80.0, 118.6], [88.4, 118.2], [96.6, 120.2], [100.6, 125.5],
          [98.8, 134.2], [92.2, 137.8], [83.6, 137.8], [76.5, 134.2], [74.2, 128.8],
        ],
      },
      right: {
        side: 1,
        ix: 135.8,
        iy: 128.0,
        irx: 8.9,
        iry: 9.4,
        pts: [
          [123.2, 125.5], [127.2, 120.2], [135.4, 118.2], [143.8, 118.6], [149.4, 123.6],
          [149.4, 128.8], [147.0, 134.2], [140.0, 137.8], [131.4, 137.8], [125.0, 134.2],
        ],
      },
      palette: {
        scleraStops: ['#d6c2bc', '#efe2dc', '#faf2ee', '#fff9f6'],
        rim: '#3f2214',
        irisStops: ['#3c1e0e', '#76421a', '#c4802a', '#f6d57e', '#dfb458'],
        lowerGlow: 'rgba(255, 224, 142, 0.72)',
        pupilOuter: 'rgba(54, 24, 12, 0.90)',
        pupilInner: 'rgba(30, 12, 6, 0.96)',
        upperShadow: 'rgba(64, 30, 16, 0.36)',
        catchlight: 'rgba(255, 252, 244, 0.98)',
      },
    },
    bangs: {
      cropX: 68,
      cropY: 98,
      cropW: 88,
      cropH: 42,
      isHairPixel: (r, g, b, a, x, y) => {
        const inCenter = x >= 97 && x <= 127 && y <= 130;
        const inOuter = (x <= 75 || x >= 149) && y <= 136;
        const isSkin = r > 224 && g > 194 && b > 175;
        return a > 90 && (inCenter || inOuter) && !isSkin && r < 214 && r >= b + 14;
      },
    },
    arm: {
      mode: 'sleeved',
      sleeveStops: ['#1c386e', '#264d92', '#3563b0'],
      sleeveOutline: '#2a1d24',
      trimColor: 'rgba(232, 198, 124, 0.92)',
      buttonColor: '#f7e5b2',
      cuffFill: '#fdf6e8',
      cuffOutline: '#56392c',
      handFill: '#fde9df',
      handOutline: '#4e3026',
      handShade: 'rgba(235, 168, 152, 0.24)',
    },
    tailKind: 'lace_ribbon',
    fx: { rippleColor: '#f5be78', heartEmoji: '💛', dropEmoji: '✨' },
    accentColor: '#8abaff',
    accentSideColor: '#4763a4',
    privacyLabel: '🔒 非礼勿视 · 已隐藏按键',
  },

  nailong: {
    id: 'nailong',
    sprites: {
      idle: hatterIdleUrl,
      blink: hatterBlinkUrl,
      shy: hatterShyUrl,
      happy: hatterHappyUrl,
    },
    anchors: {
      eyeWorld: [0.5, 0.46],
      cheekL: [0.314, 0.524],
      cheekR: [0.686, 0.524],
      shL: [0.362, 0.660],
      shR: [0.638, 0.660],
      privacyEyeL: [0.370, 0.456],
      privacyEyeR: [0.630, 0.456],
      tailRoot: [0.594, 0.784],
    },
    eyes: {
      left: {
        side: -1,
        ix: 82.5,
        iy: 127.6,
        irx: 10.4,
        iry: 11.8,
        pts: [
          [67.6, 127.5], [70.5, 118.2], [79.5, 115.2], [89.0, 116.8], [94.8, 124.2],
          [94.8, 132.8], [89.2, 139.2], [79.8, 140.0], [71.2, 136.5],
        ],
      },
      right: {
        side: 1,
        ix: 141.0,
        iy: 127.6,
        irx: 10.4,
        iry: 11.8,
        pts: [
          [128.8, 124.2], [134.6, 116.8], [144.2, 115.2], [153.2, 118.2], [156.0, 127.5],
          [152.6, 136.5], [144.0, 140.0], [134.4, 139.2], [128.8, 132.8],
        ],
      },
      palette: NAILONG_EMERALD_EYE_PALETTE,
    },
    bangs: null,
    arm: {
      mode: 'sleeved',
      sleeveStops: ['#203556', '#2c4870', '#385987'],
      sleeveOutline: '#2a2224',
      trimColor: '#c45b46',
      buttonColor: '#eac46e',
      cuffFill: '#faf2e0',
      cuffOutline: '#563622',
      handFill: '#f7c946',
      handOutline: '#5a361a',
      handShade: 'rgba(218, 140, 26, 0.28)',
    },
    tailKind: 'dino_plush',
    fx: { rippleColor: '#ffd24a', heartEmoji: '💛', dropEmoji: '⭐' },
    accentColor: '#f5c542',
    accentSideColor: '#9e4138',
    privacyLabel: '🔒 非礼勿视 · 已隐藏按键',
  },

  nailong_classic: {
    id: 'nailong_classic',
    sprites: {
      idle: classicIdleUrl,
      blink: classicBlinkUrl,
      shy: classicShyUrl,
      happy: classicHappyUrl,
    },
    anchors: {
      eyeWorld: [0.5, 0.464],
      cheekL: [0.314, 0.528],
      cheekR: [0.688, 0.528],
      shL: [0.388, 0.666],
      shR: [0.612, 0.666],
      privacyEyeL: [0.365, 0.460],
      privacyEyeR: [0.637, 0.460],
      tailRoot: [0.586, 0.782],
    },
    eyes: {
      left: {
        side: -1,
        ix: 81.8,
        iy: 128.6,
        irx: 10.8,
        iry: 12.2,
        pts: [
          [66.2, 128.5], [69.5, 118.5], [79.0, 115.6], [89.2, 117.4], [95.4, 125.0],
          [95.4, 134.0], [89.4, 140.8], [79.5, 141.6], [69.8, 137.8],
        ],
      },
      right: {
        side: 1,
        ix: 142.4,
        iy: 128.6,
        irx: 10.8,
        iry: 12.2,
        pts: [
          [128.6, 125.0], [134.8, 117.4], [145.0, 115.6], [154.5, 118.5], [157.8, 128.5],
          [154.2, 137.8], [144.6, 141.6], [134.6, 140.8], [128.6, 134.0],
        ],
      },
      palette: NAILONG_EMERALD_EYE_PALETTE,
    },
    bangs: null,
    arm: {
      mode: 'plush_bare',
      sleeveStops: ['#f6c844', '#f4be32', '#eeb226'],
      sleeveOutline: '#5a361a',
      handFill: '#f8cd4c',
      handOutline: '#5a361a',
      handShade: 'rgba(214, 138, 24, 0.28)',
    },
    tailKind: 'dino_plush',
    fx: { rippleColor: '#ffd24a', heartEmoji: '💛', dropEmoji: '⭐' },
    accentColor: '#f5c542',
    accentSideColor: '#c98a14',
    privacyLabel: '🔒 非礼勿视 · 已隐藏按键',
  },

  ...AI_CHIBI_SKINS,
};

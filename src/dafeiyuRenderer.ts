import {
  CHIBI_SKINS,
  drawChibiTail,
  resolveChibiCompanionId,
  type ChibiCompanionId,
  type ChibiSkinProfile,
} from './dafeiyuSkins';

export interface DaFeiYuLayout {
  logicalW: number;
  logicalH?: number;
  kbCenterX: number;
  kbCenterY: number;
  kbWidth: number;
  kbHeight: number;
  kbTiltRad: number;
  keyboardOffsetY?: number;
  keyTravel?: (id: string) => number;
  keyPoint?: (id: string) => {x: number; y: number};
  mouseBtnX: number;
  mouseBtnY: number;
  cursor: { x: number; y: number } | null;
  mouseNX: number;
  mouseLeft: boolean;
  mouseRight: boolean;
  mouseActiveAt: number;
  mouseClickAt: number;
  petEnergy: number;
  privacyMode: boolean;
  privacyTypingAt: number;
  is108: boolean;
  keyboardLayout?: '65' | '98' | '108' | 'macbook';
  keyboardOrientation?: 'cat' | 'viewer';
  peekAmount?: number;
  thinkingAmt?: number;
  thinkingPhase?: number;
  gamepadActive?: boolean;
  gamepadLeftHand?: { x: number; y: number } | null;
  gamepadRightHand?: { x: number; y: number } | null;
  gamepadTailTarget?: { x: number; y: number } | null;
  gamepadTailKey?: string;
  gamepadStickX?: number;
  gamepadStickY?: number;
  gamepadInputLive?: boolean;
  gamepadLastInputAt?: number;
  /** Optional high-priority gaze target in logical canvas pixels (e.g. Pachinko marble tracking). */
  externalGaze?: { x: number; y: number } | null;
}

export interface DaFeiYuFishingPose {
  headTilt?: number;
  eyeLookX?: number;
  eyeLookY?: number;
  happy?: boolean;
  curious?: number;
  cross?: number;
  hopY?: number;
  tailBoost?: number;
}

export interface DaFeiYuFishingMetrics {
  charCenterX: number;
  charBaseY: number;
  headX: number;
  headY: number;
  crownX: number;
  crownY: number;
  headTilt: number;
  leftShoulder: { x: number; y: number };
  rightShoulder: { x: number; y: number };
}

function getChibiCrownNormY(id: ChibiCompanionId, fishing: boolean): number {
  const fishingDelta = fishing ? 0.010 : 0;
  switch (id) {
    case 'nailong':
      return 0.112 + fishingDelta;
    case 'qwen':
      return 0.145 + fishingDelta;
    case 'grok':
    case 'kimi':
    case 'doubao':
      return 0.152 + fishingDelta;
    case 'glm':
      return 0.158 + fishingDelta;
    case 'gpt':
    case 'minimax':
      return 0.162 + fishingDelta;
    case 'rosewatch':
    case 'gemini':
      return 0.166 + fishingDelta;
    case 'gugugaga':
      return 0.184 + fishingDelta;
    case 'nailong_classic':
      return 0.188 + fishingDelta;
    default:
      return 0.165 + fishingDelta;
  }
}

function resolveBigFishLayoutMetrics(layout: DaFeiYuLayout) {
  const id = layout.keyboardLayout ?? (layout.is108 ? '108' : '65');
  if (id === '108') {
    return {
      charX: 268,
      baseCharY: 366,
      drawW: 268,
      mouseShiftTyping: -88,
      mouseShiftIdle: -125,
      typingShiftAmp: 22,
      maxMouseReach: 96,
    };
  }
  if (id === '98') {
    return {
      charX: 232,
      baseCharY: 365,
      drawW: 265,
      mouseShiftTyping: -64,
      mouseShiftIdle: -84,
      typingShiftAmp: 18,
      maxMouseReach: 92,
    };
  }
  return {
    charX: 192,
    baseCharY: 364,
    drawW: 262,
    mouseShiftTyping: -38,
    mouseShiftIdle: -38,
    typingShiftAmp: 13,
    maxMouseReach: 88,
  };
}

interface HandState {
  x: number;
  y: number;
  tx: number;
  ty: number;
  lastAt: number;
  squash: number;
  heldVks: Set<number>;
}

interface WaterRipple {
  x: number;
  y: number;
  r: number;
  life: number;
}

interface FloatingParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  kind: 'heart' | 'drop';
}

/**
 * BigFish (大肥鱼 / 鲸鱼娘) companion renderer for KuroCat.
 * Uses MIT-licensed `PC2005-cloud/dsh-pet` (via `QCYTSN/dsh-dafeiyu`) armless/tailless sprites
 * with Live2D-style eye gaze tracking toward mouse/keyboard, procedural pure-round chibi hands,
 * plump flared maid sleeves, animated ocean-blue whale tail slapping right-edge keys,
 * calm hysteresis-locked typing-speed cheek blush, 3-limb simultaneous mouse+keyboard+tail
 * support, and adorable hands-covering-eyes password privacy mode.
 */
export class DaFeiYuRenderer {
  private variantId: ChibiCompanionId = 'dafeiyu';
  private sprites: Record<'idle' | 'blink' | 'shy' | 'happy', HTMLImageElement> | null = null;
  private hairBangsCanvas: HTMLCanvasElement | null = null;
  private hairBangsAttempted = false;
  private celebrateUntil = -10000;

  private lastKeyAt = -10000;
  private lastKeyGazeAt = -10000;
  private lastKeyPtX = 214;
  private lastKeyPtY = 353;
  private lastMouseClickAt = -10000;
  private keyTimes: number[] = [];
  private typingHeat = 0;
  private blushLevel = 0;
  private moodTier: 0 | 1 | 2 = 0;
  private moodChangedAt = -10000;
  private nextBlinkAt = performance.now() + 3600 + Math.random() * 2600;
  private blinkUntil = 0;

  // Live2D eye gaze offset in native 224x278 sprite pixel coordinates
  private eyeGazeX = 0;
  private eyeGazeY = 0;
  private eyeGazeTargetX = 0;
  private eyeGazeTargetY = 0;

  private bodyShiftX = 0;
  private bodyShiftVel = 0;
  private bodyShiftTarget = 0;
  private bodyTilt = 0;
  private bodyTiltVel = 0;
  private bodyTiltTarget = 0;
  private bodyDiveY = 0;
  private bodyDiveTarget = 0;
  private bodyBob = 0;
  private leftHandTargetX = 155;
  private leftHandTargetY = 312;
  private rightHandTargetX = 235;
  private rightHandTargetY = 312;
  private handsInitialized = false;
  private lastLayoutKey = '';
  private lastIsPeeking = false;
  private lastPrivacyMode = false;
  private lastThinkAmt = 0;
  private gpTailWasActive = false;
  private gpTailLastKey = '';

  private leftHand: HandState = {
    x: 155,
    y: 312,
    tx: 155,
    ty: 312,
    lastAt: -10000,
    squash: 0,
    heldVks: new Set(),
  };
  private rightHand: HandState = {
    x: 235,
    y: 312,
    tx: 235,
    ty: 312,
    lastAt: -10000,
    squash: 0,
    heldVks: new Set(),
  };

  private tail = {
    relX: 84,
    relY: -36,
    activeWag: 0,
    wagPhaseX: 0,
    wagPhaseY: 0,
    slapAt: -10000,
    releaseAt: -10000,
    slapTargetX: 340,
    slapTargetY: 355,
    heldVks: new Set<number>(),
    squash: 0,
    phase: 0,
  };

  private ripples: WaterRipple[] = [];
  private particles: FloatingParticle[] = [];

  constructor(initialVariant: ChibiCompanionId = 'dafeiyu') {
    this.variantId = initialVariant;
    // Sprites are lazy-loaded on first render so default cat skins never decode images into RAM.
  }

  public getVariant(): ChibiCompanionId {
    return this.variantId;
  }

  public getSkin(): ChibiSkinProfile {
    return CHIBI_SKINS[this.variantId];
  }

  public setVariant(id: string): void {
    const next = resolveChibiCompanionId(id);
    if (next === this.variantId) return;
    this.variantId = next;
    this.releaseSprites();
    this.ripples.length = 0;
    this.particles.length = 0;
  }

  public triggerCelebration(durationMs = 2600): void {
    const now = performance.now();
    this.celebrateUntil = Math.max(this.celebrateUntil, now + Math.max(400, durationMs));
    this.bodyBob = Math.min(1.0, this.bodyBob + 0.65);
    this.spawnParticles(this.lastKeyPtX || 192, 128, 4, false);
  }

  private ensureSprites(): Record<'idle' | 'blink' | 'shy' | 'happy', HTMLImageElement> {
    if (!this.sprites) {
      const urls = this.getSkin().sprites;
      const mk = (src: string) => {
        const img = new Image();
        img.decoding = 'async';
        img.src = src;
        return img;
      };
      this.sprites = {
        idle: mk(urls.idle),
        blink: mk(urls.blink),
        shy: mk(urls.shy),
        happy: mk(urls.happy),
      };
    }
    return this.sprites;
  }

  public releaseSprites(): void {
    if (this.sprites) {
      for (const img of Object.values(this.sprites)) {
        img.src = '';
      }
      this.sprites = null;
    }
    if (this.hairBangsCanvas) {
      this.hairBangsCanvas.width = 0;
      this.hairBangsCanvas.height = 0;
      this.hairBangsCanvas = null;
    }
    this.hairBangsAttempted = false;
  }

  public onPrivacyModeChanged(active: boolean): void {
    if (active) {
      this.leftHand.heldVks.clear();
      this.rightHand.heldVks.clear();
      this.tail.heldVks.clear();
      this.ripples.length = 0;
    }
  }

  public onPrivacyTyping(): void {
    this.bodyBob = Math.min(0.65, this.bodyBob + 0.42);
  }

  public resetLeftHandForMouse(): void {
    this.leftHand.lastAt = -10000;
  }

  public onMouseAction(now: number = performance.now()): void {
    this.lastMouseClickAt = now;
  }

  public getHandBusyState(now: number): { leftHeld: number; rightHeld: number; rightBusy: boolean } {
    const leftHeld = this.leftHand.heldVks.size;
    const rightHeld = this.rightHand.heldVks.size;
    const rightBusy = rightHeld > 0 || now - this.rightHand.lastAt < 135;
    return { leftHeld, rightHeld, rightBusy };
  }

  public triggerTailPreview(pt: { x: number; y: number }, layout: DaFeiYuLayout): void {
    if (layout.privacyMode) return;
    const now = performance.now();
    this.lastKeyGazeAt = now;
    this.lastKeyPtX = pt.x;
    this.lastKeyPtY = pt.y;
    this.tail.slapAt = now;
    this.tail.releaseAt = now + 220;
    this.tail.slapTargetX = pt.x;
    this.tail.slapTargetY = pt.y;
    this.tail.squash = 1;
    this.bodyBob = Math.min(1.0, this.bodyBob + 0.55);
    const normX = Math.max(-1, Math.min(1, (pt.x - layout.kbCenterX) / (layout.kbWidth * 0.46)));
    this.bodyTiltTarget = normX * 0.065;
    this.bodyShiftTarget = normX * 8;
    this.ripples.push({ x: pt.x, y: pt.y, r: 6, life: 1 });
    this.ripples.push({ x: pt.x, y: pt.y, r: 2, life: 0.85 });
    this.spawnParticles(pt.x, pt.y - 8, 3, true);
  }

  public onKeyDown(
    vk: number,
    pt: { x: number; y: number },
    layout: DaFeiYuLayout,
    repeat: boolean,
    useTail: boolean,
  ): void {
    if (layout.privacyMode || repeat) return;
    const now = performance.now();
    this.lastKeyAt = now;
    this.lastKeyGazeAt = now;
    this.lastKeyPtX = pt.x;
    this.lastKeyPtY = pt.y;
    this.keyTimes.push(now);
    this.bodyBob = Math.min(1.1, this.bodyBob + 0.72);

    const metrics = resolveBigFishLayoutMetrics(layout);
    const charX = metrics.charX;
    const normX = Math.max(-1, Math.min(1, (pt.x - layout.kbCenterX) / (layout.kbWidth * 0.46)));
    const mouseBusy = layout.mouseLeft || layout.mouseRight || now - layout.mouseActiveAt < 900;
    const isLeftSide = pt.x < layout.kbCenterX - 2;

    if (useTail) {
      // Animated ocean-blue whale tail slap onto any configured/smart key!
      this.tail.slapAt = now;
      this.tail.releaseAt = -10000;
      this.tail.heldVks.add(vk);
      this.tail.slapTargetX = pt.x;
      this.tail.slapTargetY = pt.y;
      this.tail.squash = 1;
      if (!mouseBusy) {
        this.bodyTiltTarget = normX >= 0 ? -0.075 : 0.055;
        this.bodyShiftTarget = normX >= 0 ? -7 : 8;
      }
      this.ripples.push({ x: pt.x, y: pt.y, r: 6, life: 1 });
      this.ripples.push({ x: pt.x, y: pt.y, r: 2, life: 0.85 });
      this.spawnParticles(pt.x, pt.y - 8, 3, true);
    } else if (mouseBusy) {
      // Simultaneous mouse + keyboard: left hand stays glued on mouse, right hand taps main keyboard!
      const shiftBase = metrics.mouseShiftTyping;
      const curCharX = charX + shiftBase;
      const comfortX = Math.max(curCharX - 10, Math.min(curCharX + 92, pt.x));
      const comfortY = Math.min(layout.kbCenterY + 6, pt.y);
      this.rightHand.tx = comfortX;
      this.rightHand.ty = comfortY;
      this.rightHand.lastAt = now;
      this.rightHand.squash = 1;
      this.rightHand.heldVks.add(vk);
    } else {
      // Cozy two-handed typing with gentle micro-sway (±5.5°)
      this.bodyTiltTarget = normX * 0.095;
      this.bodyShiftTarget = normX * metrics.typingShiftAmp;
      const comfortX =
        charX +
        this.bodyShiftTarget +
        Math.max(-76, Math.min(76, (pt.x - charX) * 0.78));
      const comfortY = Math.min(layout.kbCenterY + 10, pt.y);
      if (isLeftSide) {
        this.leftHand.tx = comfortX;
        this.leftHand.ty = comfortY;
        this.leftHand.lastAt = now;
        this.leftHand.squash = 1;
        this.leftHand.heldVks.add(vk);
      } else {
        this.rightHand.tx = comfortX;
        this.rightHand.ty = comfortY;
        this.rightHand.lastAt = now;
        this.rightHand.squash = 1;
        this.rightHand.heldVks.add(vk);
      }
    }
  }

  public onKeyUp(vk: number): void {
    const now = performance.now();
    this.leftHand.heldVks.delete(vk);
    this.rightHand.heldVks.delete(vk);
    if (this.tail.heldVks.has(vk)) {
      this.tail.heldVks.delete(vk);
      if (this.tail.heldVks.size === 0) {
        this.tail.releaseAt = now;
      }
    }
  }

  private spawnParticles(x: number, y: number, count: number, onlyDrop: boolean): void {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * (onlyDrop ? 28 : 48),
        y: y + (Math.random() - 0.5) * 16,
        vx: (Math.random() - 0.5) * (onlyDrop ? 2.2 : 0.8),
        vy: -1.1 - Math.random() * 1.2,
        life: 1,
        kind: onlyDrop ? 'drop' : Math.random() > 0.45 ? 'heart' : 'drop',
      });
    }
  }

  public update(dt: number, now: number, layout: DaFeiYuLayout): void {
    this.bodyBob *= Math.exp(-12 * dt);

    const skin = this.getSkin();
    const isHappy = !layout.privacyMode && (layout.petEnergy > 0.25 || now < this.celebrateUntil);
    const isTyping =
      !layout.privacyMode &&
      !layout.gamepadActive &&
      (now - this.lastKeyAt < 550 ||
        this.tail.heldVks.size > 0 ||
        this.leftHand.heldVks.size > 0 ||
        this.rightHand.heldVks.size > 0);
    const mouseMode =
      !layout.privacyMode &&
      !layout.gamepadActive &&
      !isHappy &&
      (layout.mouseLeft || layout.mouseRight || now - layout.mouseActiveAt < 900);

    // 1) Calm 2.8s typing-speed window + hysteresis-locked blush mood (min 2.2s dwell, zero flicker!)
    while (this.keyTimes.length && now - this.keyTimes[0] > 2800) {
      this.keyTimes.shift();
    }
    const typingCPS = this.keyTimes.length / 2.8;
    const heatTarget = layout.privacyMode
      ? 0
      : Math.min(1, Math.max(0, (typingCPS - 2.4) / 5.4));
    if (heatTarget > this.typingHeat) {
      this.typingHeat += (heatTarget - this.typingHeat) * (1 - Math.exp(-2.2 * dt));
    } else {
      this.typingHeat += (heatTarget - this.typingHeat) * (1 - Math.exp(-0.65 * dt));
    }

    const dwell = now - this.moodChangedAt;
    if (this.moodTier === 0) {
      if (this.typingHeat >= 0.40 && dwell >= 1400) {
        this.moodTier = 1;
        this.moodChangedAt = now;
      }
    } else if (this.moodTier === 1) {
      if (this.typingHeat >= 0.78 && dwell >= 1800) {
        this.moodTier = 2;
        this.moodChangedAt = now;
      } else if (this.typingHeat < 0.22 && dwell >= 2200) {
        this.moodTier = 0;
        this.moodChangedAt = now;
      }
    } else if (this.moodTier === 2) {
      if (this.typingHeat < 0.55 && dwell >= 2200) {
        this.moodTier = 1;
        this.moodChangedAt = now;
      }
    }

    const targetBlush = Math.max(
      this.typingHeat * 0.92,
      isHappy ? 0.45 : 0,
      layout.privacyMode ? 0.46 : 0,
      this.moodTier === 1 ? 0.55 : this.moodTier === 2 ? 0.85 : 0,
    );
    this.blushLevel += (targetBlush - this.blushLevel) * (1 - Math.exp(-3.2 * dt));

    // Natural calm blinking every 4.5 - 7.2s
    if (now >= this.nextBlinkAt) {
      this.blinkUntil = now + 135;
      this.nextBlinkAt = now + 4500 + Math.random() * 2700;
    }

    const metrics = resolveBigFishLayoutMetrics(layout);
    const charX = metrics.charX;
    if (isHappy && Math.random() < 0.06) {
      this.spawnParticles(charX + this.bodyShiftX, 120, 1, false);
    } else if (!layout.privacyMode && this.moodTier === 2 && Math.random() < 0.025) {
      this.spawnParticles(charX + this.bodyShiftX, 124, 1, false);
    }

    const peekAmt = Math.max(0, Math.min(1, layout.peekAmount ?? 0));
    const isPeeking = peekAmt > 0.08;
    const gamepadMode = Boolean(layout.gamepadActive) && !layout.privacyMode && !isHappy && !isPeeking;
    this.lastIsPeeking = isPeeking;
    this.lastPrivacyMode = layout.privacyMode;
    const thinkAmt =
      !layout.privacyMode && !isHappy && !isPeeking && !mouseMode && !isTyping && !gamepadMode
        ? Math.max(0, Math.min(1, layout.thinkingAmt ?? 0))
        : 0;
    const thinkPhase = layout.thinkingPhase ?? 0;
    this.lastThinkAmt = thinkAmt;

    // 2) Body spring physics
    if (isPeeking) {
      // Keep head cleanly anchored on the peek pivot (no off-center mouse-lean shift or typing dive)
      this.bodyShiftTarget = 0;
      this.bodyTiltTarget = Math.sin(now * 0.0026) * 0.025;
      this.bodyDiveTarget = 0;
      this.bodyDiveY *= Math.exp(-10 * dt);
    } else if (layout.privacyMode) {
      this.bodyShiftTarget = 0;
      const shySway =
        Math.sin(now * 0.0042) * 0.032 +
        (now - layout.privacyTypingAt < 240 ? Math.sin(now * 0.04) * 0.024 : 0);
      this.bodyTiltTarget = shySway;
      this.bodyDiveTarget = 0;
      this.bodyDiveY *= Math.exp(-9 * dt);
    } else if (gamepadMode) {
      const gx = Math.max(-1, Math.min(1, layout.gamepadStickX ?? 0));
      this.bodyShiftTarget = gx * 10;
      this.bodyTiltTarget = gx * 0.075;
      this.bodyDiveTarget = 10;
      this.bodyDiveY += (10 - this.bodyDiveY) * (1 - Math.exp(-10 * dt));
    } else if (mouseMode) {
      const baseShift = metrics.mouseShiftIdle;
      this.bodyShiftTarget = baseShift + (layout.mouseNX - 0.5) * 12;
      this.bodyTiltTarget = -0.10;
      this.bodyDiveTarget = 8;
      this.bodyDiveY += (8 - this.bodyDiveY) * (1 - Math.exp(-10 * dt));
    } else if (thinkAmt > 0.005) {
      this.bodyShiftTarget = 0;
      this.bodyTiltTarget = (0.085 + Math.sin(thinkPhase) * 0.026) * thinkAmt;
      this.bodyDiveTarget = 0;
      this.bodyDiveY *= Math.exp(-9 * dt);
    } else if (!isTyping) {
      this.bodyShiftTarget = 0;
      this.bodyTiltTarget = 0;
      this.bodyDiveTarget = 0;
      this.bodyDiveY *= Math.exp(-9 * dt);
    } else {
      this.bodyDiveTarget = 0;
      this.bodyDiveY *= Math.exp(-9 * dt);
    }

    const steps = Math.max(1, Math.ceil(dt * 240));
    const h = dt / steps;
    for (let i = 0; i < steps; i++) {
      const shiftAcc = (this.bodyShiftTarget - this.bodyShiftX) * 160 - this.bodyShiftVel * 18;
      this.bodyShiftVel += shiftAcc * h;
      this.bodyShiftX += this.bodyShiftVel * h;

      const tiltAcc = (this.bodyTiltTarget - this.bodyTilt) * 180 - this.bodyTiltVel * 17;
      this.bodyTiltVel += tiltAcc * h;
      this.bodyTilt += this.bodyTiltVel * h;
    }

    const g = this.computeGeom(now, layout);

    // 2a) Follow the pointer between glances at keys and tail slap targets.
    const lastClickTs = Math.max(this.lastMouseClickAt, layout.mouseClickAt || -10000);
    const activeMouseClick =
      !layout.privacyMode &&
      !isHappy &&
      !isPeeking &&
      (layout.mouseLeft || layout.mouseRight || now - lastClickTs < 950);
    const activeKeyGaze =
      !layout.privacyMode &&
      !isHappy &&
      !isPeeking &&
      (now - this.lastKeyGazeAt < 950 ||
        this.leftHand.heldVks.size > 0 ||
        this.rightHand.heldVks.size > 0 ||
        this.tail.heldVks.size > 0);

    let gazeTarget = !layout.privacyMode && !isHappy ? layout.cursor : null;
    if (!layout.privacyMode && !isHappy && !isPeeking && layout.externalGaze) {
      gazeTarget = layout.externalGaze;
    } else if (
      gamepadMode &&
      layout.gamepadLeftHand &&
      layout.gamepadRightHand &&
      (layout.gamepadInputLive || now - (layout.gamepadLastInputAt ?? -10000) < 2500)
    ) {
      const gx = Math.max(-1, Math.min(1, layout.gamepadStickX ?? 0));
      const gy = Math.max(-1, Math.min(1, layout.gamepadStickY ?? 0));
      gazeTarget = {
        x: (layout.gamepadLeftHand.x + layout.gamepadRightHand.x) * 0.5 + gx * 26,
        y: (layout.gamepadLeftHand.y + layout.gamepadRightHand.y) * 0.5 - gy * 14,
      };
    } else if (activeKeyGaze && (!activeMouseClick || this.lastKeyGazeAt > lastClickTs)) {
      gazeTarget = { x: this.lastKeyPtX, y: this.lastKeyPtY };
    } else if (!gazeTarget && !isPeeking && (activeMouseClick || mouseMode)) {
      gazeTarget = { x: layout.mouseBtnX, y: layout.mouseBtnY };
    }

    let gazeTx = 0;
    let gazeTy = 0;
    if (gazeTarget) {
      const eyeWorld = g.spritePointToWorld(skin.anchors.eyeWorld[0], skin.anchors.eyeWorld[1]);
      const wdx = gazeTarget.x - eyeWorld.x;
      const wdy = gazeTarget.y - eyeWorld.y;
      const c = Math.cos(-this.bodyTilt);
      const s = Math.sin(-this.bodyTilt);
      const localDx = wdx * c - wdy * s;
      const localDy = wdx * s + wdy * c;
      gazeTx = Math.max(-4.6, Math.min(4.6, localDx / 21));
      gazeTy = Math.max(-4.3, Math.min(4.3, localDy / 29));
    }
    if (thinkAmt > 0.005) {
      const w = thinkAmt * 0.85;
      const thinkGazeX = -2.2 + Math.sin(thinkPhase * 0.5) * 1.1;
      const thinkGazeY = -2.4;
      gazeTx = gazeTx * (1 - w) + thinkGazeX * w;
      gazeTy = gazeTy * (1 - w) + thinkGazeY * w;
    }
    this.eyeGazeTargetX = gazeTx;
    this.eyeGazeTargetY = gazeTy;

    const gazeRate = gazeTarget || thinkAmt > 0.05 ? 20 : 8.5;
    const gazeLerp = 1 - Math.exp(-gazeRate * dt);
    this.eyeGazeX += (gazeTx - this.eyeGazeX) * gazeLerp;
    this.eyeGazeY += (gazeTy - this.eyeGazeY) * gazeLerp;

    // 2b) Third-hand tail physics (relative to waist anchor so rapid body shifts NEVER detach the tail!)
    const tailRoot = g.spritePointToWorld(skin.anchors.tailRoot[0], skin.anchors.tailRoot[1]);
    const wagSpeed = isHappy
      ? 0.015
      : this.typingHeat > 0.45
        ? 0.014
        : isTyping
          ? 0.0082
          : 0.0042;
    const wagRate = wagSpeed * 1000;
    this.tail.wagPhaseX = (this.tail.wagPhaseX + dt * wagRate) % (Math.PI * 2);
    this.tail.wagPhaseY = (this.tail.wagPhaseY + dt * wagRate * 1.15) % (Math.PI * 2);
    const idleWag = Math.sin(this.tail.wagPhaseX) * (isHappy ? 0.34 : 0.16 + this.typingHeat * 0.16);
    const maxIdleOffX = Math.max(54, Math.min(86, layout.logicalW - 26 - tailRoot.x));
    const idleOffX = maxIdleOffX + Math.sin(this.tail.wagPhaseX) * 9;
    const idleOffY = -36 + Math.cos(this.tail.wagPhaseY) * 7;

    if (gamepadMode && layout.gamepadTailTarget) {
      const tailKey = layout.gamepadTailKey ?? '';
      const switched = !this.gpTailWasActive || tailKey !== this.gpTailLastKey;
      this.tail.slapTargetX = layout.gamepadTailTarget.x;
      this.tail.slapTargetY = layout.gamepadTailTarget.y;
      if (switched) {
        this.tail.slapAt = now;
        this.tail.squash = 0.85;
        this.ripples.push({
          x: layout.gamepadTailTarget.x,
          y: layout.gamepadTailTarget.y + 2,
          r: 4,
          life: 0.72,
        });
        if (this.ripples.length > 8) this.ripples.shift();
      }
      this.tail.releaseAt = now + 80;
      this.gpTailWasActive = true;
      this.gpTailLastKey = tailKey;
    } else if (this.gpTailWasActive) {
      this.gpTailWasActive = false;
      this.gpTailLastKey = '';
      if (this.tail.heldVks.size === 0) {
        this.tail.releaseAt = now;
      }
    }

    const tailAge = Math.max(0, now - this.tail.slapAt);
    const holdingSlap =
      !layout.privacyMode &&
      (this.gpTailWasActive ||
        this.tail.heldVks.size > 0 ||
        (this.tail.slapAt > 0 && tailAge < 260));
    let targetPhase = 0;
    if (holdingSlap) {
      targetPhase = Math.min(1, tailAge / 65);
    } else if (!layout.privacyMode && this.tail.slapAt > 0) {
      const holdEnd = Math.max(this.tail.slapAt + 260, this.tail.releaseAt);
      const retElapsed = Math.max(0, now - holdEnd);
      targetPhase = Math.max(0, 1 - retElapsed / 220);
    }
    this.tail.phase += (targetPhase - this.tail.phase) * (1 - Math.exp(-34 * dt));
    if (this.tail.phase < 0.002 && targetPhase === 0) this.tail.phase = 0;

    const slapOffX = this.tail.slapTargetX - tailRoot.x;
    const slapOffY = this.tail.slapTargetY - tailRoot.y;
    const targetRelX = idleOffX + (slapOffX - idleOffX) * this.tail.phase;
    const targetRelY = idleOffY + (slapOffY - idleOffY) * this.tail.phase;
    const tLerp = 1 - Math.exp(-36 * dt);
    this.tail.relX += (targetRelX - this.tail.relX) * tLerp;
    this.tail.relY += (targetRelY - this.tail.relY) * tLerp;
    this.tail.squash *= Math.exp(-11 * dt);
    this.tail.activeWag = idleWag * (1 - this.tail.phase) + -0.08 * this.tail.phase;

    // 2c) Pure round chibi hand target & exponential smoothing (lives in update() so isAnimating() sees exact hand convergence)
    const shL = g.spritePointToWorld(skin.anchors.shL[0], skin.anchors.shL[1]);
    const shR = g.spritePointToWorld(skin.anchors.shR[0], skin.anchors.shR[1]);
    const { lTargetX, lTargetY, rTargetX, rTargetY } = this.computeHandTargets(
      now,
      layout,
      g,
      shL,
      shR,
      isHappy,
      mouseMode,
    );
    this.leftHandTargetX = lTargetX;
    this.leftHandTargetY = lTargetY;
    this.rightHandTargetX = rTargetX;
    this.rightHandTargetY = rTargetY;

    const layoutKey = layout.keyboardLayout ?? (layout.is108 ? '108' : '65');
    if (!this.handsInitialized || this.lastLayoutKey !== layoutKey) {
      this.handsInitialized = true;
      this.lastLayoutKey = layoutKey;
      this.leftHand.x = lTargetX;
      this.leftHand.y = lTargetY;
      this.rightHand.x = rTargetX;
      this.rightHand.y = rTargetY;
    } else {
      const hLerp = 1 - Math.exp(-26 * dt);
      this.leftHand.x += (lTargetX - this.leftHand.x) * hLerp;
      this.leftHand.y += (lTargetY - this.leftHand.y) * hLerp;
      this.rightHand.x += (rTargetX - this.rightHand.x) * hLerp;
      this.rightHand.y += (rTargetY - this.rightHand.y) * hLerp;
    }
    this.leftHand.squash *= Math.exp(-14 * dt);
    this.rightHand.squash *= Math.exp(-14 * dt);

    // 3) Ripples & particles
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const rp = this.ripples[i];
      rp.r += 58 * dt;
      rp.life -= 2.2 * dt;
      if (rp.life <= 0) this.ripples.splice(i, 1);
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.life -= 0.022 * (dt * 60);
      if (p.life <= 0) this.particles.splice(i, 1);
    }
  }

  public isAnimating(): boolean {
    if (
      Math.abs(this.bodyShiftTarget - this.bodyShiftX) > 0.6 ||
      Math.abs(this.bodyShiftVel) > 2.5
    ) {
      return true;
    }
    if (
      !this.lastIsPeeking &&
      !this.lastPrivacyMode &&
      (Math.abs(this.bodyTiltTarget - this.bodyTilt) > 0.004 ||
        Math.abs(this.bodyTiltVel) > 0.02)
    ) {
      return true;
    }
    if (Math.abs(this.bodyDiveTarget - this.bodyDiveY) > 0.2 || this.bodyBob > 0.02) {
      return true;
    }
    if (
      !this.lastPrivacyMode &&
      this.handsInitialized &&
      (Math.hypot(this.leftHand.x - this.leftHandTargetX, this.leftHand.y - this.leftHandTargetY) > 1.5 ||
        Math.hypot(this.rightHand.x - this.rightHandTargetX, this.rightHand.y - this.rightHandTargetY) > 1.5)
    ) {
      return true;
    }
    if (this.tail.phase > 0.01 || this.ripples.length > 0 || this.particles.length > 0) {
      return true;
    }
    if (this.lastThinkAmt > 0.02) {
      return true;
    }
    if (
      Math.hypot(this.eyeGazeTargetX - this.eyeGazeX, this.eyeGazeTargetY - this.eyeGazeY) > 0.12
    ) {
      return true;
    }
    return false;
  }

  private computeHandTargets(
    now: number,
    layout: DaFeiYuLayout,
    g: ReturnType<DaFeiYuRenderer['computeGeom']>,
    shL: { x: number; y: number },
    shR: { x: number; y: number },
    isHappy: boolean,
    mouseMode: boolean,
  ): { lTargetX: number; lTargetY: number; rTargetX: number; rTargetY: number } {
    const leftTyping =
      !layout.privacyMode &&
      !mouseMode &&
      (now - this.leftHand.lastAt < 380 || this.leftHand.heldVks.size > 0);
    const rightTyping =
      !layout.privacyMode &&
      (now - this.rightHand.lastAt < 380 || this.rightHand.heldVks.size > 0);

    const skin = this.getSkin();
    let lTargetX: number;
    let lTargetY: number;
    let rTargetX: number;
    let rTargetY: number;
    if (layout.privacyMode) {
      const eyeL = g.spritePointToWorld(skin.anchors.privacyEyeL[0], skin.anchors.privacyEyeL[1]);
      const eyeR = g.spritePointToWorld(skin.anchors.privacyEyeR[0], skin.anchors.privacyEyeR[1]);
      const shyBob = Math.sin(now * 0.008) * 1.4;
      lTargetX = eyeL.x;
      lTargetY = eyeL.y + shyBob;
      rTargetX = eyeR.x;
      rTargetY = eyeR.y - shyBob;
    } else if (isHappy) {
      const cheer = Math.sin(now * 0.016) * 5.0;
      lTargetX = shL.x - 14;
      lTargetY = shL.y + 4 + cheer;
      rTargetX = shR.x + 14;
      rTargetY = shR.y + 4 - cheer;
    } else if (layout.gamepadActive && layout.gamepadLeftHand && layout.gamepadRightHand) {
      lTargetX = layout.gamepadLeftHand.x;
      lTargetY = layout.gamepadLeftHand.y;
      rTargetX = layout.gamepadRightHand.x;
      rTargetY = layout.gamepadRightHand.y;
    } else {
      if (mouseMode) {
        const pressOff = layout.mouseLeft || layout.mouseRight ? 2.5 : 0;
        lTargetX = layout.mouseBtnX;
        lTargetY = layout.mouseBtnY + pressOff;
      } else if (leftTyping) {
        lTargetX = this.leftHand.tx;
        lTargetY = this.leftHand.ty;
      } else {
        lTargetX = shL.x - 15;
        lTargetY = shL.y + 34;
      }
      if (rightTyping) {
        rTargetX = this.rightHand.tx;
        rTargetY = this.rightHand.ty;
      } else {
        const restRX = shR.x + 15;
        const restRY = shR.y + 34;
        const anyTypingNow =
          now - this.lastKeyAt < 550 ||
          this.tail.heldVks.size > 0 ||
          this.leftHand.heldVks.size > 0 ||
          this.rightHand.heldVks.size > 0;
        const thinkW =
          !mouseMode && !layout.privacyMode && !isHappy && !anyTypingNow
            ? Math.max(0, Math.min(1, layout.thinkingAmt ?? 0))
            : 0;
        if (thinkW > 0.05) {
          const chinPt = g.spritePointToWorld(
            skin.anchors.cheekR[0] - 0.036,
            skin.anchors.cheekR[1] + 0.048,
          );
          const bob = Math.sin((layout.thinkingPhase ?? 0) * 2.0) * 2.0;
          rTargetX = restRX + (chinPt.x - restRX) * thinkW;
          rTargetY = restRY + (chinPt.y + bob - restRY) * thinkW;
        } else {
          rTargetX = restRX;
          rTargetY = restRY;
        }
      }
    }
    return { lTargetX, lTargetY, rTargetX, rTargetY };
  }

  private computeGeom(now: number, layout: DaFeiYuLayout) {
    const metrics = resolveBigFishLayoutMetrics(layout);
    const charX = metrics.charX;
    const baseCharY = metrics.baseCharY;
    const breath = Math.sin(now * 0.0034) * 2.2 + this.bodyBob * 3.8 + this.bodyDiveY;
    const charCenterX = charX + this.bodyShiftX;
    const charBaseY = baseCharY + breath;
    const drawW = metrics.drawW;
    const drawH = drawW * (278 / 224);
    const pivotOff = 48;
    const pivotY = charBaseY - pivotOff;

    const spritePointToWorld = (normX: number, normY: number) => {
      const lx = (normX - 0.5) * drawW;
      const ly = normY * drawH - drawH + pivotOff;
      const c = Math.cos(this.bodyTilt);
      const s = Math.sin(this.bodyTilt);
      return {
        x: charCenterX + lx * c - ly * s,
        y: pivotY + lx * s + ly * c,
      };
    };

    return {
      charCenterX,
      charBaseY,
      drawW,
      drawH,
      pivotOff,
      pivotY,
      spritePointToWorld,
    };
  }

  private ensureHairBangsCanvas(img: HTMLImageElement): HTMLCanvasElement | null {
    const bangsSpec = this.getSkin().bangs;
    if (!bangsSpec) return null;
    if (this.hairBangsAttempted) return this.hairBangsCanvas;
    if (!img.complete || img.naturalWidth <= 0) return null;
    this.hairBangsAttempted = true;
    try {
      const ss = 2; // 2x HiDPI bangs matte for razor-sharp Retina hair overlap
      const { cropX, cropY, cropW, cropH, isHairPixel } = bangsSpec;
      const srcCanvas = document.createElement('canvas');
      srcCanvas.width = 224 * ss;
      srcCanvas.height = 278 * ss;
      const sctx = srcCanvas.getContext('2d', { willReadFrequently: true });
      if (!sctx) return null;
      sctx.drawImage(img, 0, 0, srcCanvas.width, srcCanvas.height);
      const idata = sctx.getImageData(cropX * ss, cropY * ss, cropW * ss, cropH * ss);
      const d = idata.data;
      const rw = cropW * ss;
      const rh = cropH * ss;
      for (let ly = 0; ly < rh; ly++) {
        const y = cropY + ly / ss;
        for (let lx = 0; lx < rw; lx++) {
          const x = cropX + lx / ss;
          const idx = (ly * rw + lx) * 4;
          if (!isHairPixel(d[idx], d[idx + 1], d[idx + 2], d[idx + 3], x, y)) {
            d[idx + 3] = 0;
          }
        }
      }
      const out = document.createElement('canvas');
      out.width = rw;
      out.height = rh;
      const octx = out.getContext('2d', { willReadFrequently: true }) ?? out.getContext('2d');
      if (!octx) return null;
      octx.putImageData(idata, 0, 0);
      this.hairBangsCanvas = out;
      return out;
    } catch {
      return null;
    }
  }

  private traceClosedSpline(
    ctx: CanvasRenderingContext2D,
    pts: ReadonlyArray<readonly [number, number]>,
  ): void {
    const n = pts.length;
    if (n < 3) return;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n];
      const p1 = pts[i];
      const p2 = pts[(i + 1) % n];
      const p3 = pts[(i + 2) % n];
      const cp1x = p1[0] + (p2[0] - p0[0]) / 6;
      const cp1y = p1[1] + (p2[1] - p0[1]) / 6;
      const cp2x = p2[0] - (p3[0] - p1[0]) / 6;
      const cp2y = p2[1] - (p3[1] - p1[1]) / 6;
      ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, p2[0], p2[1]);
    }
    ctx.closePath();
  }

  /**
   * Draws Live2D-style moving anime eyes in native 224x278 sprite space when looking toward mouse/keyboard.
   * Smoothly crossfades to 100% original untouched sprite pixels when looking straight ahead at rest.
   */
  private renderLiveEyes(
    ctx: CanvasRenderingContext2D,
    gazeX: number,
    gazeY: number,
    idleImg: HTMLImageElement,
  ): void {
    const gazeMag = Math.hypot(gazeX, gazeY);
    const alpha = Math.min(1, gazeMag / 0.55);
    if (alpha <= 0.02) return;

    const skin = this.getSkin();
    const eyes = [skin.eyes.left, skin.eyes.right];

    ctx.save();
    ctx.globalAlpha = alpha;

    for (const e of eyes) {
      const palette = e.side === 1 && skin.eyes.rightPalette ? skin.eyes.rightPalette : skin.eyes.palette;
      ctx.save();
      this.traceClosedSpline(ctx, e.pts);
      ctx.clip();

      // 1) Warm anime sclera + upper-lash cast shadow
      const scleraTop = e.iy - e.iry - 2.5;
      const scleraBot = e.iy + e.iry + 2.5;
      const scleraGrad = ctx.createLinearGradient(0, scleraTop, 0, scleraBot);
      scleraGrad.addColorStop(0.0, palette.scleraStops[0]);
      scleraGrad.addColorStop(0.28, palette.scleraStops[1]);
      scleraGrad.addColorStop(0.58, palette.scleraStops[2]);
      scleraGrad.addColorStop(1.0, palette.scleraStops[3]);
      ctx.fillStyle = scleraGrad;
      ctx.fillRect(e.ix - 20, scleraTop - 3, 40, scleraBot - scleraTop + 6);

      // 2) Moving themed iris matched 1:1 to character's HD sprite
      const icx = e.ix + gazeX;
      const icy = e.iy + gazeY;
      const irx = e.irx;
      const iry = e.iry;

      ctx.fillStyle = palette.rim;
      ctx.beginPath();
      ctx.ellipse(icx, icy, irx, iry, 0, 0, Math.PI * 2);
      ctx.fill();

      const irisGrad = ctx.createLinearGradient(icx, icy - iry * 0.92, icx, icy + iry * 0.92);
      irisGrad.addColorStop(0.0, palette.irisStops[0]);
      irisGrad.addColorStop(0.36, palette.irisStops[1]);
      irisGrad.addColorStop(0.66, palette.irisStops[2]);
      irisGrad.addColorStop(0.88, palette.irisStops[3]);
      irisGrad.addColorStop(1.0, palette.irisStops[4]);
      ctx.fillStyle = irisGrad;
      ctx.beginPath();
      ctx.ellipse(icx, icy, irx * 0.91, iry * 0.91, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = palette.lowerGlow;
      ctx.beginPath();
      ctx.ellipse(icx, icy + iry * 0.44, irx * 0.62, iry * 0.30, 0, 0, Math.PI * 2);
      ctx.fill();

      // Deep central pupil with subtle gaze parallax
      const pcx = icx + gazeX * 0.22;
      const pcy = icy + gazeY * 0.22 - 0.4;
      const prx = irx * 0.42;
      const pry = iry * 0.46;
      ctx.fillStyle = palette.pupilOuter;
      ctx.beginPath();
      ctx.ellipse(pcx, pcy, prx, pry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = palette.pupilInner;
      ctx.beginPath();
      ctx.ellipse(pcx, pcy, prx * 0.52, pry * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();

      // Soft upper-lash shadow across top of iris
      ctx.fillStyle = palette.upperShadow;
      ctx.beginPath();
      ctx.ellipse(icx, icy - iry * 0.72, irx * 0.95, iry * 0.48, 0, 0, Math.PI * 2);
      ctx.fill();

      // Glossy starlight catchlights
      const hlX = icx + (palette.sparkle ? -irx * 0.26 : e.side === -1 ? 0.6 : -0.3);
      const hlY = icy - iry * 0.46;
      ctx.fillStyle = palette.catchlight;
      ctx.beginPath();
      ctx.arc(hlX, hlY, palette.sparkle ? 2.5 : 2.1, 0, Math.PI * 2);
      ctx.fill();

      const hl2X = icx + (e.side === -1 ? -3.4 : 3.4);
      const hl2Y = icy + iry * 0.30;
      ctx.fillStyle = 'rgba(248, 254, 255, 0.80)';
      ctx.beginPath();
      ctx.arc(hl2X, hl2Y, 0.9, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    // Re-composite exact center bangs & outer side hair ON TOP of eye sockets!
    const bangs = this.ensureHairBangsCanvas(idleImg);
    if (bangs && skin.bangs) {
      ctx.drawImage(bangs, skin.bangs.cropX, skin.bangs.cropY, skin.bangs.cropW, skin.bangs.cropH);
    }

    ctx.restore();
  }

  /** Layer 1 (drawn BEFORE keyboard & mouse): waist-anchored third-hand tail + HD chibi sprite + Live2D eyes + blush. */
  public renderBody(
    ctx: CanvasRenderingContext2D,
    now: number,
    layout: DaFeiYuLayout,
    peekAmount = 0,
  ): void {
    const skin = this.getSkin();
    const g = this.computeGeom(now, layout);
    const isHappy = !layout.privacyMode && (layout.petEnergy > 0.25 || now < this.celebrateUntil);
    const isBlinking = now < this.blinkUntil;
    const peekP = Math.max(0, Math.min(1, peekAmount));

    if (peekP <= 0.35) {
      const [trx, try_] = skin.anchors.tailRoot;
      const tailRoot = g.spritePointToWorld(trx, try_);
      const tipX = tailRoot.x + this.tail.relX;
      const tipY = tailRoot.y + this.tail.relY;
      ctx.save();
      if (peekP > 0.05) {
        ctx.globalAlpha *= Math.max(0, 1 - (peekP - 0.05) / 0.30);
      }
      drawChibiTail(
        ctx,
        skin.tailKind,
        tailRoot.x,
        tailRoot.y,
        tipX,
        tipY,
        this.tail.phase,
        this.tail.activeWag,
        this.tail.squash,
        layout.logicalW,
        'back',
      );
      ctx.restore();
    }

    let exprKey: 'idle' | 'blink' | 'shy' | 'happy' = 'idle';
    if (layout.privacyMode) exprKey = 'blink';
    else if (isHappy || this.moodTier === 2) exprKey = 'happy';
    else if (this.moodTier === 1) exprKey = 'shy';
    else if (isBlinking) exprKey = 'blink';

    const sprites = this.ensureSprites();
    const img = sprites[exprKey] || sprites.idle;
    if (img && img.complete && img.naturalWidth > 0) {
      ctx.save();
      if (peekP < 0.05) {
        ctx.beginPath();
        ctx.rect(0, 0, layout.logicalW, layout.kbCenterY - layout.kbHeight * 0.36);
        ctx.clip();
      }
      ctx.translate(g.charCenterX, g.pivotY);
      ctx.rotate(this.bodyTilt);
      ctx.scale(1 + this.bodyBob * 0.022, 1 - this.bodyBob * 0.018);
      ctx.drawImage(img, -g.drawW * 0.5, -g.drawH + g.pivotOff, g.drawW, g.drawH);

      // Live2D eye gaze toward mouse/keyboard when eyes are open
      if (exprKey === 'idle') {
        ctx.save();
        ctx.translate(-g.drawW * 0.5, -g.drawH + g.pivotOff);
        ctx.scale(g.drawW / 224, g.drawH / 278);
        this.renderLiveEyes(ctx, this.eyeGazeX, this.eyeGazeY, sprites.idle);
        ctx.restore();
      }

      // Soft natural watercolor cheek blush strictly BELOW eyes
      if (this.blushLevel > 0.08) {
        const cheeks = [
          { x: (skin.anchors.cheekL[0] - 0.5) * g.drawW, y: skin.anchors.cheekL[1] * g.drawH - g.drawH + g.pivotOff },
          { x: (skin.anchors.cheekR[0] - 0.5) * g.drawW, y: skin.anchors.cheekR[1] * g.drawH - g.drawH + g.pivotOff },
        ];
        for (const ch of cheeks) {
          const rX = 11.5 + this.blushLevel * 4.5;
          const rY = 6.2 + this.blushLevel * 2.2;
          const grad = ctx.createRadialGradient(ch.x, ch.y, 1, ch.x, ch.y, rX);
          grad.addColorStop(0, `rgba(255, 110, 148, ${(this.blushLevel * 0.46).toFixed(3)})`);
          grad.addColorStop(0.55, `rgba(255, 138, 170, ${(this.blushLevel * 0.22).toFixed(3)})`);
          grad.addColorStop(1, 'rgba(255, 140, 170, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.ellipse(ch.x, ch.y, rX, rY, 0, 0, Math.PI * 2);
          ctx.fill();

          if (this.blushLevel > 0.52) {
            const lineA = Math.min(1, (this.blushLevel - 0.52) / 0.40) * 0.36;
            ctx.strokeStyle = `rgba(235, 88, 132, ${lineA.toFixed(3)})`;
            ctx.lineWidth = 1.05;
            ctx.lineCap = 'round';
            ctx.beginPath();
            for (const ox of [-3.4, 0, 3.4]) {
              ctx.moveTo(ch.x + ox - 0.9, ch.y + 1.8);
              ctx.lineTo(ch.x + ox + 1.0, ch.y - 1.5);
            }
            ctx.stroke();
          }
        }
      }
      ctx.restore();
    }
  }

  /** Layer 2 (drawn AFTER keyboard & mouse): themed slap ripples, foreground tail, plump chibi hands, particles. */
  public renderForeground(
    ctx: CanvasRenderingContext2D,
    _dt: number,
    now: number,
    layout: DaFeiYuLayout,
  ): void {
    const skin = this.getSkin();
    const g = this.computeGeom(now, layout);
    const shL = g.spritePointToWorld(skin.anchors.shL[0], skin.anchors.shL[1]);
    const shR = g.spritePointToWorld(skin.anchors.shR[0], skin.anchors.shR[1]);
    const tailRoot = g.spritePointToWorld(skin.anchors.tailRoot[0], skin.anchors.tailRoot[1]);

    const isHappy = !layout.privacyMode && (layout.petEnergy > 0.25 || now < this.celebrateUntil);
    const gamepadMode = Boolean(layout.gamepadActive) && !layout.privacyMode && !isHappy;
    const mouseMode =
      !layout.privacyMode &&
      !layout.gamepadActive &&
      !isHappy &&
      (layout.mouseLeft || layout.mouseRight || now - layout.mouseActiveAt < 900);

    // 1) Themed slap ripples on keyboard
    for (const rp of this.ripples) {
      ctx.save();
      ctx.globalAlpha = rp.life * 0.82;
      ctx.strokeStyle = skin.fx.rippleColor;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.ellipse(rp.x, rp.y, rp.r, rp.r * 0.55, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 2) Draw arching front half & tip of third-hand tail in foreground while slapping a key
    if (this.tail.phase > 0.12) {
      const tipX = tailRoot.x + this.tail.relX;
      const tipY = tailRoot.y + this.tail.relY;
      drawChibiTail(
        ctx,
        skin.tailKind,
        tailRoot.x,
        tailRoot.y,
        tipX,
        tipY,
        this.tail.phase,
        this.tail.activeWag,
        this.tail.squash,
        layout.logicalW,
        'front',
      );
    }

    // 3) Pure round chibi hands (positions updated in update(); guard first frame / layout switch before update)
    const layoutKey = layout.keyboardLayout ?? (layout.is108 ? '108' : '65');
    if (!this.handsInitialized || this.lastLayoutKey !== layoutKey) {
      const { lTargetX, lTargetY, rTargetX, rTargetY } = this.computeHandTargets(
        now,
        layout,
        g,
        shL,
        shR,
        isHappy,
        mouseMode,
      );
      this.handsInitialized = true;
      this.lastLayoutKey = layoutKey;
      this.leftHand.x = lTargetX;
      this.leftHand.y = lTargetY;
      this.rightHand.x = rTargetX;
      this.rightHand.y = rTargetY;
      this.leftHandTargetX = lTargetX;
      this.leftHandTargetY = lTargetY;
      this.rightHandTargetX = rTargetX;
      this.rightHandTargetY = rTargetY;
    }

    const maxMouseReach = resolveBigFishLayoutMetrics(layout).maxMouseReach;
    this.drawChubbyArm(
      ctx,
      shL.x,
      shL.y,
      this.leftHand.x,
      this.leftHand.y,
      'left',
      this.leftHand.squash,
      gamepadMode ? 118 : mouseMode ? maxMouseReach : 72,
    );
    this.drawChubbyArm(
      ctx,
      shR.x,
      shR.y,
      this.rightHand.x,
      this.rightHand.y,
      'right',
      this.rightHand.squash,
      gamepadMode ? 118 : mouseMode ? 86 : 72,
    );

    // 4) Themed floating particles
    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life);
      ctx.font = '14px sans-serif';
      ctx.fillText(p.kind === 'heart' ? skin.fx.heartEmoji : skin.fx.dropEmoji, p.x, p.y);
      ctx.restore();
    }
  }

  private drawChubbyArm(
    ctx: CanvasRenderingContext2D,
    sx: number,
    sy: number,
    targetX: number,
    targetY: number,
    side: 'left' | 'right',
    squash: number,
    maxLen: number,
  ): void {
    const arm = this.getSkin().arm;
    const dx = targetX - sx;
    const dy = targetY - sy;
    const rawLen = Math.max(1, Math.hypot(dx, dy));
    const len = Math.min(rawLen, maxLen);
    const ux = dx / rawLen;
    const uy = dy / rawLen;
    const px = sx + ux * len;
    const py = sy + uy * len;
    const nx = -uy;
    const ny = ux;
    const ang = Math.atan2(dy, dx);
    const sgn = side === 'left' ? -1 : 1;

    const bare = arm.mode === 'plush_bare';
    const wristDist = Math.max(10, len - (bare ? 4 : 9));
    const wx = sx + ux * wristDist;
    const wy = sy + uy * wristDist;
    const rSh = bare ? 10.6 : 9.2;
    const rCuff = bare ? 8.6 : 12.0;
    const rMid = bare ? 9.8 : 11.0;
    const midX = (sx + wx) * 0.5 + nx * (sgn * 2.5);
    const midY = (sy + wy) * 0.5 + ny * (sgn * 2.5);

    ctx.save();
    const grad = ctx.createLinearGradient(sx, sy, wx, wy);
    grad.addColorStop(0, arm.sleeveStops[0]);
    grad.addColorStop(0.65, arm.sleeveStops[1]);
    grad.addColorStop(1, arm.sleeveStops[2]);

    ctx.beginPath();
    ctx.moveTo(sx + nx * rSh, sy + ny * rSh);
    ctx.quadraticCurveTo(midX + nx * rMid, midY + ny * rMid, wx + nx * rCuff, wy + ny * rCuff);
    ctx.lineTo(wx - nx * rCuff, wy - ny * rCuff);
    ctx.quadraticCurveTo(midX - nx * rMid, midY - ny * rMid, sx - nx * rSh, sy - ny * rSh);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(sx, sy, rSh, 0, Math.PI * 2);
    ctx.fill();

    // For bare plush arms, start the outline slightly past the shoulder cap so the arm merges organically with the torso!
    const lineStartFrac = bare ? 0.16 : 0;
    const lsx = sx + ux * (wristDist * lineStartFrac);
    const lsy = sy + uy * (wristDist * lineStartFrac);
    const lsR = rSh * (1 - lineStartFrac * 0.08);
    ctx.strokeStyle = arm.sleeveOutline;
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(lsx + nx * lsR, lsy + ny * lsR);
    ctx.quadraticCurveTo(midX + nx * rMid, midY + ny * rMid, wx + nx * rCuff, wy + ny * rCuff);
    ctx.moveTo(lsx - nx * lsR, lsy - ny * lsR);
    ctx.quadraticCurveTo(midX - nx * rMid, midY - ny * rMid, wx - nx * rCuff, wy - ny * rCuff);
    ctx.stroke();

    if (!bare) {
      const trimDist = Math.max(8, wristDist - 5.5);
      if (arm.trimColor) {
        ctx.save();
        ctx.translate(sx + ux * trimDist, sy + uy * trimDist);
        ctx.rotate(ang + Math.PI / 2);
        ctx.strokeStyle = arm.trimColor;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-rCuff + 2, 0);
        ctx.lineTo(rCuff - 2, 0);
        ctx.stroke();
        if (arm.buttonColor) {
          ctx.fillStyle = arm.buttonColor;
          ctx.beginPath();
          ctx.arc(0, 0, 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      if (arm.cuffFill && arm.cuffOutline) {
        ctx.save();
        ctx.translate(wx, wy);
        ctx.rotate(ang + Math.PI / 2);
        ctx.fillStyle = arm.cuffFill;
        ctx.strokeStyle = arm.cuffOutline;
        ctx.lineWidth = 1.8;
        for (let i = -2; i <= 2; i++) {
          ctx.beginPath();
          ctx.arc(i * 4.4, 0, 4.7, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.ellipse(0, -0.5, 10.2, 3.6, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // Pure round chibi hand / plush paw
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(ang);
    ctx.fillStyle = arm.handFill;
    ctx.strokeStyle = arm.handOutline;
    ctx.lineWidth = 2.0;
    const rx = (bare ? 9.0 : 8.4) * (1 + squash * 0.14);
    const ry = (bare ? 8.8 : 8.2) * (1 - squash * 0.10);
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.72)';
    ctx.beginPath();
    ctx.arc(-2.2, -2.2, 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.restore();
  }

  /**
   * Draws two adorable chibi hands/paws wrapping flush around the vertical left/right
   * screen edge cleanly above & below the peeking head (midY ± 72) so they never overlap the face.
   */
  public renderEdgePeekHands(
    ctx: CanvasRenderingContext2D,
    edgeX: number,
    midY: number,
    isLeft: boolean,
    peekP: number,
    now: number,
  ): void {
    const alpha = Math.max(0, Math.min(1, (peekP - 0.22) / 0.38));
    if (alpha <= 0.001) return;

    const arm = this.getSkin().arm;
    const bare = arm.mode === 'plush_bare';
    const dir = isLeft ? 1 : -1;
    const slide = (1 - Math.min(1, peekP)) * 24;

    ctx.save();
    ctx.globalAlpha *= alpha;

    for (const side of [-1, 1] as const) {
      const bob = Math.sin(now * 0.0032 + (side < 0 ? 0 : Math.PI)) * 1.4;
      const py = midY + side * 72 + bob;
      const anchorX = edgeX - dir * slide;

      ctx.save();
      ctx.translate(anchorX, py);
      ctx.scale(dir, 1);

      ctx.fillStyle = 'rgba(24, 26, 46, 0.14)';
      ctx.beginPath();
      ctx.ellipse(12.8, 2.2, 10.6, 8.2, 0, 0, Math.PI * 2);
      ctx.fill();

      const sleeveGrad = ctx.createLinearGradient(-18, 0, 5.2, 0);
      sleeveGrad.addColorStop(0, arm.sleeveStops[0]);
      sleeveGrad.addColorStop(0.55, arm.sleeveStops[1]);
      sleeveGrad.addColorStop(1, arm.sleeveStops[2]);

      const endW = bare ? 8.8 : 11.4;
      ctx.fillStyle = sleeveGrad;
      ctx.beginPath();
      ctx.moveTo(-18, -9.4);
      ctx.quadraticCurveTo(-4, -9.8, 5.2, -endW);
      ctx.lineTo(5.2, endW);
      ctx.quadraticCurveTo(-4, 9.8, -18, 9.4);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = arm.sleeveOutline;
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-18, -9.4);
      ctx.quadraticCurveTo(-4, -9.8, 5.2, -endW);
      ctx.moveTo(-18, 9.4);
      ctx.quadraticCurveTo(-4, 9.8, 5.2, endW);
      ctx.stroke();

      if (!bare) {
        if (arm.trimColor) {
          ctx.strokeStyle = arm.trimColor;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(2.0, -9.4);
          ctx.lineTo(2.0, 9.4);
          ctx.stroke();
          if (arm.buttonColor) {
            ctx.fillStyle = arm.buttonColor;
            ctx.beginPath();
            ctx.arc(2.0, 0, 1.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        if (arm.cuffFill && arm.cuffOutline) {
          ctx.fillStyle = arm.cuffFill;
          ctx.strokeStyle = arm.cuffOutline;
          ctx.lineWidth = 1.8;
          for (let i = -2; i <= 2; i++) {
            ctx.beginPath();
            ctx.arc(6.6, i * 4.2, 4.3, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
          ctx.beginPath();
          ctx.ellipse(6.1, 0, 3.2, 9.4, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.fillStyle = arm.handFill;
      ctx.strokeStyle = arm.handOutline;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.ellipse(bare ? 11.8 : 14.0, 0, 8.4, 8.0, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = arm.handShade;
      ctx.beginPath();
      ctx.ellipse(bare ? 12.4 : 14.8, 3.0, 5.2, 2.4, 0.12, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
      ctx.beginPath();
      ctx.arc(bare ? 9.8 : 12.0, -2.3, 2.2, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    ctx.restore();
  }

  /** Returns the world-space crown anchor atop the active chibi's head during normal desk mode (for 1% Golden Crown & Santa Hat). */
  public getDesktopCrownAnchor(
    now: number,
    layout: DaFeiYuLayout,
  ): { x: number; y: number; tilt: number } {
    const g = this.computeGeom(now, layout);
    const pt = g.spritePointToWorld(0.50, getChibiCrownNormY(this.variantId, false));
    return { x: pt.x, y: pt.y, tilt: this.bodyTilt };
  }

  /** Steps the active chibi's blink, Live2D bobber gaze, gentle blush, and signature tail sway during 2D Fishing mode. */
  public stepFishing(
    dt: number,
    now: number,
    pose: DaFeiYuFishingPose | null,
  ): void {
    const safeDt = Math.max(0.001, Math.min(0.05, dt));
    if (now >= this.nextBlinkAt) {
      this.blinkUntil = now + 110 + Math.random() * 65;
      this.nextBlinkAt = now + 3200 + Math.random() * 2800;
    }

    // Return keyboard-mode body shift/slap smoothly to neutral
    this.bodyShiftX *= Math.exp(-12 * safeDt);
    this.bodyShiftVel = 0;
    this.bodyDiveY *= Math.exp(-12 * safeDt);
    this.bodyBob *= Math.exp(-10 * safeDt);
    this.tail.phase *= Math.exp(-14 * safeDt);
    this.tail.squash *= Math.exp(-12 * safeDt);

    const targetTilt = (pose?.headTilt ?? 0) * 0.65;
    this.bodyTilt += (targetTilt - this.bodyTilt) * (1 - Math.exp(-12 * safeDt));

    // Live2D eyes track the bobber/catch smoothly
    const gazeTx = Math.max(-4.2, Math.min(4.2, (pose?.eyeLookX ?? 0.25) * 4.5));
    const gazeTy = Math.max(-3.0, Math.min(4.2, (pose?.eyeLookY ?? 0.5) * 4.4));
    const gLerp = 1 - Math.exp(-14 * safeDt);
    this.eyeGazeX += (gazeTx - this.eyeGazeX) * gLerp;
    this.eyeGazeY += (gazeTy - this.eyeGazeY) * gLerp;

    // Gentle excited blush when catching or fighting a rare catch
    const blushGoal = pose?.happy ? 0.72 : (pose?.curious ?? 0) > 0.4 || (pose?.cross ?? 0) > 0.35 ? 0.46 : 0.12;
    this.blushLevel += (blushGoal - this.blushLevel) * (1 - Math.exp(-8 * safeDt));

    // Incremental phase accumulation for signature third-hand tail wag behind the sailboat deck
    const wagRate = 3.6 + (pose?.tailBoost ?? 0) * 1.45 + (pose?.happy ? 4.8 : 0);
    this.tail.wagPhaseX = (this.tail.wagPhaseX + safeDt * wagRate) % (Math.PI * 200);
    this.tail.wagPhaseY = (this.tail.wagPhaseY + safeDt * wagRate * 1.12) % (Math.PI * 200);
    this.tail.activeWag = Math.sin(this.tail.wagPhaseX) * (pose?.happy ? 0.32 : 0.18);
  }

  /** Computes the active chibi's standing-on-boat geometry for 2D Fishing mode. */
  public computeFishingMetrics(
    now: number,
    _layout: DaFeiYuLayout,
    pose: DaFeiYuFishingPose | null,
    centerX: number,
    pierFootY: number,
  ): DaFeiYuFishingMetrics & {
    drawW: number;
    drawH: number;
    pivotY: number;
    pivotOff: number;
    spritePointToWorld: (nx: number, ny: number) => { x: number; y: number };
  } {
    const skin = this.getSkin();
    const breath = Math.sin(now * 0.0034) * 1.6;
    const hopY = pose?.hopY ?? 0;
    const charCenterX = centerX;
    const charBaseY = pierFootY + breath + hopY;
    // Scale cleanly (~206×256) so every chibi's full outfit + shoes rest squarely on the sailboat cushion
    // with generous headroom above hair/ears/hats for the 2D Straw Hat or 1% Golden Crown.
    const drawW = 206;
    const drawH = drawW * (278 / 224);
    const pivotOff = 38;
    const pivotY = charBaseY - pivotOff;
    const tilt = this.bodyTilt;

    const spritePointToWorld = (normX: number, normY: number) => {
      const lx = (normX - 0.5) * drawW;
      const ly = normY * drawH - drawH + pivotOff;
      const c = Math.cos(tilt);
      const s = Math.sin(tilt);
      return {
        x: charCenterX + lx * c - ly * s,
        y: pivotY + lx * s + ly * c,
      };
    };

    const headPt = spritePointToWorld(skin.anchors.eyeWorld[0], skin.anchors.eyeWorld[1]);
    const crownPt = spritePointToWorld(0.50, getChibiCrownNormY(skin.id, true));
    const leftShoulder = spritePointToWorld(skin.anchors.shL[0], skin.anchors.shL[1]);
    const rightShoulder = spritePointToWorld(skin.anchors.shR[0], skin.anchors.shR[1]);

    return {
      charCenterX,
      charBaseY,
      headX: headPt.x,
      headY: headPt.y,
      crownX: crownPt.x,
      crownY: crownPt.y,
      headTilt: tilt,
      leftShoulder,
      rightShoulder,
      drawW,
      drawH,
      pivotY,
      pivotOff,
      spritePointToWorld,
    };
  }

  /** Renders the active chibi's signature tail + full sprite seated on the sailboat cushion during 2D Fishing mode. */
  public renderFishingBody(
    ctx: CanvasRenderingContext2D,
    now: number,
    layout: DaFeiYuLayout,
    pose: DaFeiYuFishingPose | null,
    centerX: number,
    pierFootY: number,
  ): DaFeiYuFishingMetrics {
    const skin = this.getSkin();
    const g = this.computeFishingMetrics(now, layout, pose, centerX, pierFootY);

    // 1) Character's signature third-hand tail sweeping gently low beside the skirt along the boat edge
    // (positioned clearly below the fishing rod & tip so tail and rod never collide)
    const tailRoot = g.spritePointToWorld(
      skin.anchors.tailRoot[0],
      Math.min(0.84, skin.anchors.tailRoot[1] + 0.045),
    );
    const tailTipX = Math.min(layout.logicalW - 22, tailRoot.x + 74 + Math.sin(this.tail.wagPhaseX) * 8);
    const tailTipY = tailRoot.y + 10 + Math.cos(this.tail.wagPhaseY) * 6;
    drawChibiTail(
      ctx,
      skin.tailKind,
      tailRoot.x,
      tailRoot.y,
      tailTipX,
      tailTipY,
      0,
      this.tail.activeWag,
      0,
      layout.logicalW,
      'back',
    );

    // 2) Full unclipped HD chibi sprite perched cozily on the nautical sailboat cushion
    const isBlinking = now < this.blinkUntil;
    let exprKey: 'idle' | 'blink' | 'shy' | 'happy' = 'idle';
    if (layout.privacyMode) exprKey = 'blink';
    else if (pose?.happy) exprKey = 'happy';
    else if ((pose?.cross ?? 0) > 0.7) exprKey = 'shy';
    else if (isBlinking && !(pose?.curious && pose.curious > 0.5)) exprKey = 'blink';

    const sprites = this.ensureSprites();
    const img = sprites[exprKey] || sprites.idle;
    if (img && img.complete && img.naturalWidth > 0) {
      ctx.save();
      // Cozy sky-blue nautical cushion on the boat deck right under shoes/dress hem
      ctx.fillStyle = 'rgba(20, 12, 6, 0.28)';
      ctx.beginPath();
      ctx.ellipse(g.charCenterX, pierFootY + 2, 48, 9.5, 0, 0, Math.PI * 2);
      ctx.fill();
      const cushGrad = ctx.createLinearGradient(g.charCenterX - 42, pierFootY - 8, g.charCenterX + 42, pierFootY + 6);
      cushGrad.addColorStop(0, '#bae6fd');
      cushGrad.addColorStop(0.5, '#e0f2fe');
      cushGrad.addColorStop(1, '#7dd3fc');
      ctx.fillStyle = cushGrad;
      ctx.strokeStyle = '#1e3a5f';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.ellipse(g.charCenterX, pierFootY - 2, 44, 8.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Subtle contact shadow under shoes
      ctx.fillStyle = 'rgba(28, 16, 40, 0.22)';
      ctx.beginPath();
      ctx.ellipse(g.charCenterX, pierFootY - 3, 28, 5.2, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.translate(g.charCenterX, g.pivotY);
      ctx.rotate(g.headTilt);
      ctx.drawImage(img, -g.drawW * 0.5, -g.drawH + g.pivotOff, g.drawW, g.drawH);

      // Live2D moving eyes gazing toward the bobber when open
      if (exprKey === 'idle') {
        ctx.save();
        ctx.translate(-g.drawW * 0.5, -g.drawH + g.pivotOff);
        ctx.scale(g.drawW / 224, g.drawH / 278);
        this.renderLiveEyes(ctx, this.eyeGazeX, this.eyeGazeY, sprites.idle);
        ctx.restore();
      }

      // Soft watercolor cheek blush strictly at character's calibrated cheek anchors
      if (this.blushLevel > 0.08) {
        const cheeks = [
          { x: (skin.anchors.cheekL[0] - 0.5) * g.drawW, y: skin.anchors.cheekL[1] * g.drawH - g.drawH + g.pivotOff },
          { x: (skin.anchors.cheekR[0] - 0.5) * g.drawW, y: skin.anchors.cheekR[1] * g.drawH - g.drawH + g.pivotOff },
        ];
        for (const ch of cheeks) {
          const rX = 9.5 + this.blushLevel * 3.8;
          const rY = 5.2 + this.blushLevel * 1.8;
          const grad = ctx.createRadialGradient(ch.x, ch.y, 1, ch.x, ch.y, rX);
          grad.addColorStop(0, `rgba(255, 110, 148, ${(this.blushLevel * 0.44).toFixed(3)})`);
          grad.addColorStop(1, 'rgba(255, 140, 170, 0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.ellipse(ch.x, ch.y, rX, rY, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }

    if (layout.privacyMode) {
      const eyeL = g.spritePointToWorld(skin.anchors.privacyEyeL[0], skin.anchors.privacyEyeL[1]);
      const eyeR = g.spritePointToWorld(skin.anchors.privacyEyeR[0], skin.anchors.privacyEyeR[1]);
      const shyBob = Math.sin(now * 0.008) * 1.4;
      this.drawFishingArm(ctx, 'left', g.leftShoulder.x, g.leftShoulder.y, eyeL.x, eyeL.y + shyBob, 0);
      this.drawFishingArm(ctx, 'right', g.rightShoulder.x, g.rightShoulder.y, eyeR.x, eyeR.y - shyBob, 0);
    }

    return g;
  }

  /** Draws the active chibi's authentic sleeve/paw + round chibi hand for 2D Fishing. */
  public drawFishingArm(
    ctx: CanvasRenderingContext2D,
    side: 'left' | 'right',
    sx: number,
    sy: number,
    px: number,
    py: number,
    squash = 0,
  ): void {
    const bare = this.getSkin().arm.mode === 'plush_bare';
    // Soft rim glow behind sleeve/arm so arms stay clearly readable against both dark and light outfits
    ctx.save();
    ctx.strokeStyle = bare ? 'rgba(255, 244, 214, 0.24)' : 'rgba(186, 224, 255, 0.26)';
    ctx.lineWidth = 22;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(px, py);
    ctx.stroke();
    ctx.restore();
    this.drawChubbyArm(ctx, sx, sy, px, py, side, squash, 88);
  }
}

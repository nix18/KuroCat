/** Configuration parameters for user-activity-driven standing character action scheduling. */
export interface StandingActivityConfig {
  /** Delay after first active frame before playing the one-time opening random action (ms). */
  introDelayMs: number;
  /** Minimum weighted user activity points required to trigger a post-pause random action. */
  activityThreshold: number;
  /** Quiet pause duration after recent user input before triggering a random action (ms). */
  pauseAfterActivityMs: number;
  /** Maximum age of the latest user input eligible to trigger a celebration (prevents delayed phantom triggers). */
  activityRecencyWindowMs: number;
  /** Stale timeout after which partial below-threshold activity counts decay back to zero (ms). */
  staleActivityResetMs: number;
  /** Minimum cooldown after any action finishes before activity can trigger another random action (ms). */
  cooldownMinMs: number;
  /** Additional randomized cooldown jitter added on top of `cooldownMinMs` (ms). */
  cooldownJitterMs: number;
  /** Shorter cooldown allowed for post-drag-drop landing reactions (ms). */
  dragDropCooldownMs: number;
  /** Delay after drag release before triggering a landing reaction (ms). */
  dragDropDelayMs: number;
}

export const DEFAULT_STANDING_ACTIVITY_CONFIG: StandingActivityConfig = {
  introDelayMs: 1200,
  activityThreshold: 8,
  pauseAfterActivityMs: 1800,
  activityRecencyWindowMs: 8000,
  staleActivityResetMs: 45000,
  cooldownMinMs: 18000,
  cooldownJitterMs: 10000,
  dragDropCooldownMs: 8000,
  dragDropDelayMs: 750,
};

/**
 * Pure state machine governing standing-character (`rosewatch`, `nailong`, `nailong_classic`)
 * random action scheduling: plays ONE welcoming random action on first open / breed switch,
 * disables perpetual unattended idle looping, and subsequently triggers random actions only
 * in response to meaningful user activity (keyboard/mouse bursts after a short pause, petting,
 * or drag-drop landing) protected by a cooldown window.
 */
export class StandingActivityScheduler {
  private readonly cfg: StandingActivityConfig;
  private introPending = true;
  private introDueAt: number | null = null;
  private activityPoints = 0;
  private lastActivityAt = -Infinity;
  private lastKeyAt = -Infinity;
  private lastMouseAt = -Infinity;
  private lastPrivacyAt = -Infinity;
  private lastPetAt = -Infinity;
  private dragDropAt: number | null = null;
  private lastActionEndAt = -Infinity;
  private cooldownUntil = 0;

  constructor(overrides: Partial<StandingActivityConfig> = {}) {
    this.cfg = { ...DEFAULT_STANDING_ACTIVITY_CONFIG, ...overrides };
  }

  /** Resets scheduler state (re-arms the single opening random action on breed/variant switch). */
  public reset(): void {
    this.introPending = true;
    this.introDueAt = null;
    this.activityPoints = 0;
    this.lastActivityAt = -Infinity;
    this.lastKeyAt = -Infinity;
    this.lastMouseAt = -Infinity;
    this.lastPrivacyAt = -Infinity;
    this.lastPetAt = -Infinity;
    this.dragDropAt = null;
    this.lastActionEndAt = -Infinity;
    this.cooldownUntil = 0;
  }

  /** Records a keyboard press (ignores rapid key-repeat bursts under 180ms). */
  public recordKey(now: number, repeat: boolean): void {
    if (repeat && now - this.lastKeyAt < 180) return;
    this.lastKeyAt = now;
    this.addActivity(now, 1);
  }

  /** Records mouse activity with 260ms throttling so pointer jiggle never floods the threshold. */
  public recordMouse(now: number): void {
    if (now - this.lastMouseAt < 260) return;
    this.lastMouseAt = now;
    this.addActivity(now, 1);
  }

  /** Records privacy-mode typing with 180ms throttling. */
  public recordPrivacyTyping(now: number): void {
    if (now - this.lastPrivacyAt < 180) return;
    this.lastPrivacyAt = now;
    this.addActivity(now, 1);
  }

  /** Records direct petting on the character (+2 points, throttled every 450ms). */
  public recordPet(now: number): void {
    if (now - this.lastPetAt < 450) return;
    this.lastPetAt = now;
    this.addActivity(now, 2);
  }

  /** Marks a lifted drag-and-drop release for a short post-landing reaction. */
  public recordDragRelease(now: number): void {
    this.dragDropAt = now;
    this.lastActivityAt = now;
  }

  /**
   * Synchronizes scheduler state when any action starts (`play()`), consuming the one-time intro,
   * clearing pending activity counters, and arming the post-action cooldown window.
   */
  public recordActionStarted(actionEndAt: number, rand = Math.random()): void {
    this.introPending = false;
    this.introDueAt = null;
    this.activityPoints = 0;
    this.dragDropAt = null;
    this.lastActionEndAt = Math.max(this.lastActionEndAt, actionEndAt);
    const clampedRand = Math.max(0, Math.min(1, rand));
    this.cooldownUntil = Math.max(
      this.cooldownUntil,
      actionEndAt + this.cfg.cooldownMinMs + clampedRand * this.cfg.cooldownJitterMs,
    );
  }

  /**
   * Synchronizes state when the user directly taps a body zone (`reactToTap()`): consumes the
   * pending intro and applies a moderate cooldown so automatic activity doesn't collide immediately.
   */
  public recordTapReaction(reactionEndAt: number): void {
    this.introPending = false;
    this.introDueAt = null;
    this.activityPoints = 0;
    this.dragDropAt = null;
    this.lastActionEndAt = Math.max(this.lastActionEndAt, reactionEndAt);
    this.cooldownUntil = Math.max(this.cooldownUntil, reactionEndAt + Math.round(this.cfg.cooldownMinMs * 0.75));
  }

  /**
   * Evaluates whether a random standing action should start on this frame.
   *
   * @param now Current monotonic timestamp in ms.
   * @param occupied True while typing, mousing, dragging, petting, reacting, sleeping, or in privacy mode.
   * @param hasActiveAction True while an action is currently playing.
   * @return True when the caller should invoke its random action queue (`playIdle`).
   */
  public shouldTrigger(now: number, occupied: boolean, hasActiveAction: boolean): boolean {
    if (occupied || hasActiveAction) {
      if (this.introPending && this.introDueAt !== null) {
        this.introDueAt = Math.max(this.introDueAt, now + 900);
      }
      return false;
    }

    // 1. One-time opening random action shortly after first display / breed switch
    if (this.introPending) {
      if (this.introDueAt === null) {
        this.introDueAt = now + this.cfg.introDelayMs;
        return false;
      }
      if (now >= this.introDueAt) {
        this.introPending = false;
        this.introDueAt = null;
        return true;
      }
      return false;
    }

    // 2. Post-drag-drop landing reaction (within 4s window, respects dragDropCooldownMs)
    if (this.dragDropAt !== null) {
      const dropAge = now - this.dragDropAt;
      if (dropAge > 4000) {
        this.dragDropAt = null;
      } else if (dropAge >= this.cfg.dragDropDelayMs) {
        this.dragDropAt = null;
        if (now >= this.lastActionEndAt + this.cfg.dragDropCooldownMs) {
          this.activityPoints = 0;
          return true;
        }
      }
    }

    // 3. Meaningful user keyboard/mouse/pet activity after a natural short pause
    if (this.activityPoints > 0) {
      const quietMs = now - this.lastActivityAt;
      if (this.activityPoints >= this.cfg.activityThreshold) {
        if (quietMs > this.cfg.activityRecencyWindowMs) {
          // Expired during cooldown or distraction; discard instead of firing a delayed phantom dance
          this.activityPoints = 0;
        } else if (quietMs >= this.cfg.pauseAfterActivityMs && now >= this.cooldownUntil) {
          this.activityPoints = 0;
          return true;
        }
      } else if (quietMs > this.cfg.staleActivityResetMs) {
        this.activityPoints = 0;
      }
    }

    return false;
  }

  private addActivity(now: number, points: number): void {
    if (now - this.lastActivityAt > this.cfg.staleActivityResetMs) {
      this.activityPoints = 0;
    }
    this.activityPoints = Math.min(this.cfg.activityThreshold * 2, this.activityPoints + points);
    this.lastActivityAt = now;
  }
}

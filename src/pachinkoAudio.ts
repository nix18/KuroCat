// Pentatonic C-major scale (C5 -> G6): guarantees every chain bounce sounds musical and soothing.
const PENTATONIC_HZ = [
  523.25, 587.33, 659.25, 783.99, 880.0,
  1046.5, 1174.66, 1318.51, 1567.98, 1760.0,
];

export class PachinkoAudio {
  private ctx: AudioContext | null = null;
  private lastPingMs = 0;

  constructor(
    private readonly isMuted: () => boolean,
    private readonly getVolume: () => number,
  ) {}

  private ensureContext(): AudioContext | null {
    if (this.isMuted()) return null;
    const vol = this.getVolume();
    if (!Number.isFinite(vol) || vol <= 0.005) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const Ctor =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctor) {
        try {
          this.ctx = new Ctor();
        } catch {
          return null;
        }
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private gainLevel(scale: number): number {
    return Math.max(0.01, Math.min(0.32, this.getVolume() * 0.24 * scale));
  }

  playLaunch(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(620, now + 0.09);
    gain.gain.setValueAtTime(this.gainLevel(0.65), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.12);
  }

  playPegHit(combo: number, isGold = false): void {
    const nowMs = performance.now();
    if (nowMs - this.lastPingMs < 24) return;
    this.lastPingMs = nowMs;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const idx = Math.max(0, Math.min(PENTATONIC_HZ.length - 1, combo % PENTATONIC_HZ.length));
    const freq = PENTATONIC_HZ[idx];

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isGold ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(this.gainLevel(isGold ? 0.95 : 0.6), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isGold ? 0.26 : 0.14));
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + (isGold ? 0.28 : 0.15));

    if (isGold) {
      const over = ctx.createOscillator();
      const og = ctx.createGain();
      over.type = 'sine';
      over.frequency.setValueAtTime(freq * 1.5, now + 0.02);
      og.gain.setValueAtTime(this.gainLevel(0.42), now + 0.02);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      over.connect(og);
      og.connect(ctx.destination);
      over.start(now + 0.02);
      over.stop(now + 0.32);
    }
  }

  playHeadBonk(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(590, now + 0.12);
    osc.frequency.exponentialRampToValueAtTime(440, now + 0.22);
    gain.gain.setValueAtTime(this.gainLevel(1.0), now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  playChimeArpeggio(notes: readonly number[]): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    for (let i = 0; i < notes.length; i++) {
      const t = now + i * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(notes[i], t);
      gain.gain.setValueAtTime(this.gainLevel(0.75), t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.26);
    }
  }

  playCelebration(): void {
    this.playChimeArpeggio([523.25, 659.25, 783.99, 1046.5]);
  }

  playFreeBall(): void {
    this.playChimeArpeggio([659.25, 880.0, 1318.51]);
  }

  dispose(): void {
    if (this.ctx) {
      const ref = this.ctx;
      this.ctx = null;
      void ref.close().catch(() => {});
    }
  }
}

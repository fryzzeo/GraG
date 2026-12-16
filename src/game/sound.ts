export class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private muted = false;
  private lastPlayed: Record<string, number> = {};

  constructor() {
    try {
      const saved = localStorage.getItem("grag_muted_v1");
      if (saved === "1") this.muted = true;
    } catch {
      // Игнорируем недоступность localStorage
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(value: boolean): void {
    this.muted = value;
    try {
      localStorage.setItem("grag_muted_v1", value ? "1" : "0");
    } catch {
      // Игнорируем ошибки записи
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    if (!this.muted) {
      this.unlock();
      this.playClick();
    }
    return this.muted;
  }

  public unlock(): void {
    if (typeof window === "undefined") return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      try {
        this.ctx = new AudioCtx();
        this.noiseBuffer = this.createNoiseBuffer(this.ctx);
      } catch {
        return;
      }
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => undefined);
    }
  }

  private createNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.6);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private ready(key: string, minIntervalMs: number): AudioContext | null {
    if (this.muted || !this.ctx || this.ctx.state !== "running") return null;
    const now = performance.now();
    const prev = this.lastPlayed[key] ?? 0;
    if (now - prev < minIntervalMs) return null;
    this.lastPlayed[key] = now;
    return this.ctx;
  }

  public playClick(): void {
    const ctx = this.ready("click", 40);
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(640, t);
    osc.frequency.exponentialRampToValueAtTime(240, t + 0.045);
    gain.gain.setValueAtTime(0.06, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.055);
  }

  public playGrappleFire(): void {
    const ctx = this.ready("fire", 55);
    if (!ctx || !this.noiseBuffer) return;
    const t = ctx.currentTime;

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(1900, t);
    filter.frequency.exponentialRampToValueAtTime(680, t + 0.09);
    filter.Q.value = 1.8;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.08, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.095);

    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(t);
    src.stop(t + 0.1);
  }

  public playAnchor(): void {
    const ctx = this.ready("anchor", 45);
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(980, t);
    osc.frequency.exponentialRampToValueAtTime(260, t + 0.055);
    gain.gain.setValueAtTime(0.09, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.065);
  }

  public playGrab(): void {
    const ctx = this.ready("grab", 60);
    if (!ctx) return;
    const t = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const gain = ctx.createGain();
    osc1.type = "triangle";
    osc2.type = "sine";
    osc1.frequency.setValueAtTime(320, t);
    osc1.frequency.exponentialRampToValueAtTime(580, t + 0.06);
    osc2.frequency.setValueAtTime(1180, t);
    osc2.frequency.exponentialRampToValueAtTime(420, t + 0.085);

    gain.gain.setValueAtTime(0.11, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.095);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(ctx.destination);
    osc1.start(t);
    osc2.start(t);
    osc1.stop(t + 0.1);
    osc2.stop(t + 0.1);
  }

  public playClash(): void {
    const ctx = this.ready("clash", 80);
    if (!ctx) return;
    const t = ctx.currentTime;
    const freqs = [1420, 2190, 2940];
    for (const f of freqs) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(f, t);
      osc.frequency.exponentialRampToValueAtTime(f * 0.68, t + 0.22);
      gain.gain.setValueAtTime(0.05, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.24);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.25);
    }
  }

  public playThrow(power: number): void {
    const ctx = this.ready("throw", 70);
    if (!ctx || !this.noiseBuffer) return;
    const t = ctx.currentTime;
    const p = Math.max(0.5, Math.min(1.6, power));

    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(420, t);
    filter.frequency.exponentialRampToValueAtTime(1450 * p, t + 0.09);
    filter.frequency.exponentialRampToValueAtTime(320, t + 0.18);
    filter.Q.value = 1.1;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.13 * p, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);

    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(t);
    src.stop(t + 0.21);
  }

  public playSlam(intensity: number, isGravity: boolean): void {
    const ctx = this.ready("slam", 55);
    if (!ctx) return;
    const t = ctx.currentTime;
    const amp = Math.max(0.25, Math.min(1.3, intensity));

    // Глубокий низкочастотный удар о камень/монолит
    const sub = ctx.createOscillator();
    const subGain = ctx.createGain();
    sub.type = "sine";
    sub.frequency.setValueAtTime(isGravity ? 150 : 128, t);
    sub.frequency.exponentialRampToValueAtTime(34, t + (isGravity ? 0.34 : 0.22));
    subGain.gain.setValueAtTime(0.28 * amp, t);
    subGain.gain.exponentialRampToValueAtTime(0.0001, t + (isGravity ? 0.36 : 0.24));
    sub.connect(subGain).connect(ctx.destination);
    sub.start(t);
    sub.stop(t + 0.38);

    // Шумовой щелчок и крошка
    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(1800 * amp, t);
      filter.frequency.exponentialRampToValueAtTime(240, t + 0.18);
      const nGain = ctx.createGain();
      nGain.gain.setValueAtTime(0.16 * amp, t);
      nGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
      src.connect(filter).connect(nGain).connect(ctx.destination);
      src.start(t);
      src.stop(t + 0.21);
    }

    // При сильном ударе — хрупкий кристаллический звон стеклянных осколков
    if (amp > 0.6 || isGravity) {
      const glassFreqs = [2150, 2890, 3620];
      glassFreqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        const delay = idx * 0.018;
        osc.type = "sine";
        osc.frequency.setValueAtTime(f + Math.random() * 240, t + delay);
        osc.frequency.exponentialRampToValueAtTime(f * 0.72, t + delay + 0.14);
        g.gain.setValueAtTime(0.032 * amp, t + delay);
        g.gain.exponentialRampToValueAtTime(0.0001, t + delay + 0.16);
        osc.connect(g).connect(ctx.destination);
        osc.start(t + delay);
        osc.stop(t + delay + 0.17);
      });
    }
  }

  public playBounce(): void {
    const ctx = this.ready("bounce", 65);
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(190, t);
    osc.frequency.exponentialRampToValueAtTime(620, t + 0.11);
    osc.frequency.exponentialRampToValueAtTime(340, t + 0.18);
    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.21);
  }

  public playBoost(): void {
    const ctx = this.ready("boost", 220);
    if (!ctx || !this.noiseBuffer) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(520, t);
    filter.frequency.exponentialRampToValueAtTime(1600, t + 0.16);
    filter.Q.value = 2.2;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.055, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(t);
    src.stop(t + 0.19);
  }

  public playRoundEnd(isKo: boolean): void {
    const ctx = this.ready("roundEnd", 250);
    if (!ctx) return;
    const t = ctx.currentTime;
    const base = isKo ? 110 : 165;
    const notes = isKo ? [base, base * 1.5, base * 2] : [base, base * 1.25];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = t + i * 0.04;
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.94, start + 0.55);
      gain.gain.setValueAtTime(0.09, start);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.6);
      osc.connect(gain).connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.62);
    });
  }
}

// The sound system: one AudioContext. Three buses (music; beds: the held engine, screech and wind voices;
// sfx: one-shot effects) -> master -> compressor -> limiter -> speakers.
// Browsers block sound until someone clicks or presses a key, so the context is only made in
// unlock(), called from the first gesture. Until then ctx is null and every sound is a no-op.

export class AudioEngine {
  ctx: AudioContext | null = null;
  master: GainNode | null = null;
  music: GainNode | null = null;
  sfx: GainNode | null = null;
  beds: GainNode | null = null;
  limiter: DynamicsCompressorNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private mixKey = '';
  onunlock?: () => void;

  /** Call from a click or key press. Safe to call again (resumes a suspended context). */
  unlock() {
    if (typeof AudioContext === 'undefined') return;
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return; }
    const ctx = (this.ctx = new AudioContext({ latencyHint: 'interactive' }));
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
    // A peak tamer after the glue compressor (a fast, steep compressor, not a true brickwall): pile-ups of hits and boosts stay under 0 dB.
    const lim = (this.limiter = ctx.createDynamicsCompressor());
    lim.threshold.value = -4; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.1;
    comp.connect(lim); lim.connect(ctx.destination);
    this.master = ctx.createGain(); this.master.gain.value = 0.9; this.master.connect(comp);
    this.music = ctx.createGain(); this.music.gain.value = 0.55; this.music.connect(this.master);
    this.sfx = ctx.createGain(); this.sfx.gain.value = 0.9; this.sfx.connect(this.master);
    this.beds = ctx.createGain(); this.beds.gain.value = 0; this.beds.connect(this.master);
    this.onunlock?.();
  }

  /** Ease the buses to a mix (see mixLevels); cheap to call every frame. */
  mix(levels: { music: number; beds: number; sfx: number }) {
    if (!this.ctx) return;
    const key = `${levels.music},${levels.beds},${levels.sfx}`;
    if (key === this.mixKey) return; // only when the mix changes, not every frame
    this.mixKey = key;
    const t = this.ctx.currentTime;
    this.music!.gain.setTargetAtTime(levels.music, t, 0.4);
    this.beds!.gain.setTargetAtTime(levels.beds, t, 0.4);
    this.sfx!.gain.setTargetAtTime(levels.sfx, t, 0.4);
  }

  /** Page hidden (switched tab, minimised): pause all sound, so engines don't drone on a frozen race. */
  hidden(on: boolean) {
    if (!this.ctx) return;
    if (on) void this.ctx.suspend(); else void this.ctx.resume();
  }

  get running() { return this.ctx?.state === 'running'; }

  /** One second of white noise, shared by every noisy sound. */
  noise(): AudioBuffer | null {
    if (!this.ctx) return null;
    if (!this.noiseBuf) {
      const b = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = b;
    }
    return this.noiseBuf;
  }
}

/** The TV mix by screen: menus have no engines; on the final lap the music layer comes up over the engines. */
export function mixLevels(phase: 'menu' | 'countdown' | 'racing' | 'done', finalLap: boolean): { music: number; beds: number; sfx: number } {
  if (phase === 'menu') return { music: 0.55, beds: 0, sfx: 0.9 };
  return finalLap ? { music: 0.68, beds: 0.7, sfx: 0.9 } : { music: 0.5, beds: 0.9, sfx: 0.9 };
}

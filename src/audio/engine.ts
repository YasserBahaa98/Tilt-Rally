// The sound system: one AudioContext, master -> (music bus, sfx bus) -> compressor -> speakers.
// Browsers block sound until someone clicks or presses a key, so the context is only made in
// unlock(), called from the first gesture. Until then ctx is null and every sound is a no-op.

export class AudioEngine {
  ctx: AudioContext | null = null;
  master: GainNode | null = null;
  music: GainNode | null = null;
  sfx: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  onunlock?: () => void;

  /** Call from a click or key press. Safe to call again (resumes a suspended context). */
  unlock() {
    if (typeof AudioContext === 'undefined') return;
    if (this.ctx) { if (this.ctx.state === 'suspended') void this.ctx.resume(); return; }
    const ctx = (this.ctx = new AudioContext({ latencyHint: 'interactive' }));
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 10; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
    comp.connect(ctx.destination);
    this.master = ctx.createGain(); this.master.gain.value = 0.9; this.master.connect(comp);
    this.music = ctx.createGain(); this.music.gain.value = 0.55; this.music.connect(this.master);
    this.sfx = ctx.createGain(); this.sfx.gain.value = 0.9; this.sfx.connect(this.master);
    this.onunlock?.();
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

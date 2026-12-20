// Music: the MP3s in public/music/, looped and crossfaded between screens. Any file may be missing
// (the user adds them when they're made): then that track is silence, retried a little later.
import type { Screen } from '../menu.ts';
import type { AudioEngine } from './engine.ts';

const RACE_FILES: Record<string, string> = { coast: 'clockwork-coast', battery: 'battery-boulevard', snowglobe: 'snowglobe-summit', gearworks: 'gearworks-volcano', dragstrip: 'battery-boulevard' };
export const FINAL_LAP_RATE = 1.06;
const FADE = 1.2, RETRY_MS = 30_000;

/** Which music file a screen plays. */
export function musicFor(screen: Screen, trackId: string): string {
  if (screen === 'race') return RACE_FILES[trackId] ?? 'clockwork-coast';
  if (screen === 'results') return 'results';
  return 'title';
}

export class Music {
  private buffers = new Map<string, AudioBuffer | 'loading'>();
  private failedAt = new Map<string, number>();
  private current: { name: string; src: AudioBufferSourceNode | null; gain: GainNode | null } | null = null;
  private duckGain: GainNode | null = null;
  private wanted = '';

  private a: AudioEngine;
  constructor(a: AudioEngine) { this.a = a; }

  /** Switch to a track (crossfade). Same track: keeps playing. Missing file: silence, retried later. */
  play(name: string) {
    this.wanted = name;
    const ctx = this.a.ctx;
    if (!ctx || !this.a.music) return;
    if (this.current?.name === name && this.current.src) return;
    const buf = this.buffers.get(name);
    if (!buf) { void this.load(name); }
    this.fadeOut();
    this.current = { name, src: null, gain: null };
    if (buf && buf !== 'loading') this.start(buf);
  }

  /** Lower the music (e.g. under the countdown). */
  duck(on: boolean) {
    const ctx = this.a.ctx;
    if (!ctx || !this.a.music) return;
    this.bus().gain.setTargetAtTime(on ? 0.35 : 1, ctx.currentTime, 0.15);
  }

  /** Playback speed (6% faster on the final lap). */
  rate(r: number) {
    const src = this.current?.src;
    if (src && this.a.ctx) src.playbackRate.setTargetAtTime(r, this.a.ctx.currentTime, 0.3);
  }

  private bus(): GainNode {
    if (!this.duckGain) { this.duckGain = this.a.ctx!.createGain(); this.duckGain.connect(this.a.music!); }
    return this.duckGain;
  }

  private start(buf: AudioBuffer) {
    const ctx = this.a.ctx!;
    const src = ctx.createBufferSource(), gain = ctx.createGain();
    src.buffer = buf; src.loop = true;
    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(1, ctx.currentTime + FADE);
    src.connect(gain); gain.connect(this.bus());
    src.start();
    this.current = { name: this.current?.name ?? '', src, gain };
  }

  private fadeOut() {
    const c = this.current, ctx = this.a.ctx;
    if (!c?.src || !c.gain || !ctx) return;
    // Drop any fade-in still scheduled, or it would win and swell the old track back up before the cut.
    c.gain.gain.cancelScheduledValues(ctx.currentTime);
    c.gain.gain.setValueAtTime(c.gain.gain.value, ctx.currentTime);
    c.gain.gain.setTargetAtTime(0.0001, ctx.currentTime, FADE / 4);
    c.src.stop(ctx.currentTime + FADE + 0.1);
  }

  private async load(name: string) {
    const failed = this.failedAt.get(name);
    if (failed !== undefined && performance.now() - failed < RETRY_MS) return;
    this.buffers.set(name, 'loading');
    try {
      const res = await fetch(`/music/${name}.mp3`);
      // A dev server answers a missing file with the app page (200, text/html): treat as missing.
      if (!res.ok || (res.headers.get('content-type') ?? '').includes('text/html')) throw new Error('missing');
      const buf = await this.a.ctx!.decodeAudioData(await res.arrayBuffer());
      this.buffers.set(name, buf);
      if (this.wanted === name && this.current?.name === name && !this.current.src) this.start(buf);
    } catch {
      this.buffers.delete(name);
      this.failedAt.set(name, performance.now());
    }
  }
}

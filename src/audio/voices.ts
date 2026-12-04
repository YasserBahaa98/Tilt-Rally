// Engine voices: two detuned oscillators (saw + square) through a low-pass filter, panned.
// Pitch, brightness and loudness follow speed; boost adds a growl.
import type { AudioEngine } from './engine.ts';

/** Pure mapping from kart speed to engine sound (tested). karts: how many engines play at once. */
export function engineParams(speed: number, top: number, boost: boolean, karts: number): { freq: number; cutoff: number; gain: number } {
  const t = Math.min(1, Math.max(0, speed / top));
  const freq = (55 + 135 * t) * (boost ? 1.25 : 1);
  const cutoff = 600 + 2600 * t + (boost ? 900 : 0);
  const gain = (0.05 + 0.07 * t + (boost ? 0.04 : 0)) / Math.sqrt(Math.max(1, karts));
  return { freq, cutoff, gain };
}

export interface EngineVoice { set(p: { freq: number; cutoff: number; gain: number }): void; stop(): void }

export function engineVoice(a: AudioEngine, pan: number): EngineVoice | null {
  const ctx = a.ctx;
  if (!ctx || !a.sfx) return null;
  const o1 = ctx.createOscillator(), o2 = ctx.createOscillator();
  o1.type = 'sawtooth'; o2.type = 'square';
  o2.detune.value = 7;
  const mix2 = ctx.createGain(); mix2.gain.value = 0.35;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 3;
  const g = ctx.createGain(); g.gain.value = 0;
  const p = ctx.createStereoPanner(); p.pan.value = pan;
  o1.connect(lp); o2.connect(mix2); mix2.connect(lp); lp.connect(g); g.connect(p); p.connect(a.sfx);
  o1.start(); o2.start();
  return {
    set({ freq, cutoff, gain }) {
      const t = ctx.currentTime;
      o1.frequency.setTargetAtTime(freq, t, 0.05);
      o2.frequency.setTargetAtTime(freq * 0.5, t, 0.05);
      lp.frequency.setTargetAtTime(cutoff, t, 0.05);
      g.gain.setTargetAtTime(gain, t, 0.08);
    },
    stop() {
      const t = ctx.currentTime;
      g.gain.setTargetAtTime(0, t, 0.05);
      o1.stop(t + 0.3); o2.stop(t + 0.3);
    },
  };
}

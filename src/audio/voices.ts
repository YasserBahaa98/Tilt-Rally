// Engine voices: a soft, low purr. A triangle with a sine an octave under it through a gentle low-pass,
// and a slow pulse in its loudness at a quarter of its pitch (the putt of an engine, not a buzz).
// Pitch, brightness and loudness follow speed, within a narrow, warm range; boost lifts it a little.
import type { AudioEngine } from './engine.ts';

const IDLE_HZ = 48, TOP_HZ = 92, BOOST_LIFT = 1.1; // under an octave of rise: it purrs, it doesn't whine
const CUT_LO = 280, CUT_HI = 900, CUT_BOOST = 200;   // dark: no buzz up where the ear is sensitive
const GAIN_LO = 0.03, GAIN_HI = 0.05, GAIN_BOOST = 0.012;
const PUTT = 0.125, PUTT_DEPTH = 0.15;               // loudness pulse: 6-12 Hz (an engine putt, not a buzz), shallow

/** Pure mapping from kart speed to engine sound (tested). karts: how many engines play at once. */
export function engineParams(speed: number, top: number, boost: boolean, karts: number): { freq: number; cutoff: number; gain: number } {
  const t = Math.min(1, Math.max(0, speed / top));
  const freq = (IDLE_HZ + (TOP_HZ - IDLE_HZ) * t) * (boost ? BOOST_LIFT : 1);
  const cutoff = CUT_LO + (CUT_HI - CUT_LO) * t + (boost ? CUT_BOOST : 0);
  const gain = (GAIN_LO + (GAIN_HI - GAIN_LO) * t + (boost ? GAIN_BOOST : 0)) / Math.sqrt(Math.max(1, karts));
  return { freq, cutoff, gain };
}

export interface EngineVoice { set(p: { freq: number; cutoff: number; gain: number }): void; stop(): void }

export function engineVoice(a: AudioEngine, pan: number): EngineVoice | null {
  const ctx = a.ctx;
  if (!ctx || !a.beds) return null;
  const o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), lfo = ctx.createOscillator();
  o1.type = 'triangle'; o2.type = 'sine';
  const mix2 = ctx.createGain(); mix2.gain.value = 0.6;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.7;
  const putt = ctx.createGain(); putt.gain.value = 1 - PUTT_DEPTH;
  const depth = ctx.createGain(); depth.gain.value = PUTT_DEPTH;
  const g = ctx.createGain(); g.gain.value = 0;
  const p = ctx.createStereoPanner(); p.pan.value = pan;
  o1.connect(lp); o2.connect(mix2); mix2.connect(lp); lp.connect(putt); putt.connect(g); g.connect(p); p.connect(a.beds);
  lfo.connect(depth); depth.connect(putt.gain);
  o1.start(); o2.start(); lfo.start();
  let was = { freq: -1, cutoff: -1, gain: -1 };
  return {
    set(q) {
      const { freq, cutoff, gain } = q;
      if (freq === was.freq && cutoff === was.cutoff && gain === was.gain) return; // unchanged target: skip five automation writes
      was = q;
      const t = ctx.currentTime;
      o1.frequency.setTargetAtTime(freq, t, 0.08);
      o2.frequency.setTargetAtTime(freq * 0.5, t, 0.08);
      lfo.frequency.setTargetAtTime(freq * PUTT, t, 0.08);
      lp.frequency.setTargetAtTime(cutoff, t, 0.08);
      g.gain.setTargetAtTime(gain, t, 0.12);
    },
    stop() {
      const t = ctx.currentTime;
      g.gain.setTargetAtTime(0, t, 0.05);
      o1.stop(t + 0.3); o2.stop(t + 0.3); lfo.stop(t + 0.3);
    },
  };
}

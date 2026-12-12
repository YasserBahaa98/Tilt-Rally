// Every sound effect, synthesised: short recipes of oscillators, noise and envelopes. Each takes
// the AudioEngine and does nothing until sound is unlocked. pan: -1 left .. 1 right.
import type { AudioEngine } from './engine.ts';

type Wave = OscillatorType;
interface Tone { type?: Wave; f: number; f2?: number; dur: number; gain?: number; at?: number; attack?: number; pan?: number; q?: number; cutoff?: number }
interface Noise { dur: number; f: number; f2?: number; q?: number; gain?: number; at?: number; filter?: BiquadFilterType; pan?: number; attack?: number }

/** Where a sound plugs in: the sfx bus (one-shots) or the beds bus (held voices), panned if asked. */
function out(a: AudioEngine, pan = 0, bus: GainNode | null = a.sfx): AudioNode | null {
  if (!a.ctx || !bus) return null;
  if (!pan) return bus;
  const p = a.ctx.createStereoPanner();
  p.pan.value = pan;
  p.connect(bus);
  return p;
}

export function tone(a: AudioEngine, t: Tone) {
  const ctx = a.ctx, dest = out(a, t.pan);
  if (!ctx || !dest) return;
  const at = ctx.currentTime + (t.at ?? 0), g = ctx.createGain(), o = ctx.createOscillator();
  o.type = t.type ?? 'square';
  o.frequency.setValueAtTime(t.f, at);
  if (t.f2) o.frequency.exponentialRampToValueAtTime(t.f2, at + t.dur);
  const peak = t.gain ?? 0.2, atk = t.attack ?? 0.005;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(peak, at + atk);
  g.gain.exponentialRampToValueAtTime(0.0001, at + t.dur);
  let node: AudioNode = o;
  if (t.cutoff) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = t.cutoff; f.Q.value = t.q ?? 1; o.connect(f); node = f; }
  node.connect(g); g.connect(dest);
  o.start(at); o.stop(at + t.dur + 0.05);
}

export function noise(a: AudioEngine, n: Noise) {
  const ctx = a.ctx, dest = out(a, n.pan), buf = a.noise();
  if (!ctx || !dest || !buf) return;
  const at = ctx.currentTime + (n.at ?? 0), src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = buf; src.loop = true;
  f.type = n.filter ?? 'bandpass'; f.Q.value = n.q ?? 1;
  f.frequency.setValueAtTime(n.f, at);
  if (n.f2) f.frequency.exponentialRampToValueAtTime(n.f2, at + n.dur);
  const peak = n.gain ?? 0.3;
  g.gain.setValueAtTime(0.0001, at);
  g.gain.exponentialRampToValueAtTime(peak, at + (n.attack ?? 0.01));
  g.gain.exponentialRampToValueAtTime(0.0001, at + n.dur);
  src.connect(f); f.connect(g); g.connect(dest);
  src.start(at, Math.random() * 0.5); src.stop(at + n.dur + 0.05);
}

const notes = (a: AudioEngine, seq: [f: number, at: number, dur: number][], type: Wave = 'square', gain = 0.14) =>
  seq.forEach(([f, at, dur]) => tone(a, { type, f, at, dur, gain, cutoff: 4000 }));

export const SFX = {
  countBeep: (a: AudioEngine) => tone(a, { type: 'square', f: 440, dur: 0.22, gain: 0.18, cutoff: 3000 }),
  go: (a: AudioEngine) => { notes(a, [[880, 0, 0.5], [1108.7, 0, 0.5], [1318.5, 0, 0.5]], 'square', 0.12); noise(a, { dur: 0.45, f: 600, f2: 3000, q: 1.5, gain: 0.22, attack: 0.02 }); }, // chord plus a launch whoosh
  pickup: (a: AudioEngine, pan = 0) => { tone(a, { type: 'triangle', f: 1046, dur: 0.12, gain: 0.25, pan }); tone(a, { type: 'triangle', f: 1568, at: 0.07, dur: 0.22, gain: 0.22, pan }); },
  rouletteTick: (a: AudioEngine, pan = 0) => tone(a, { type: 'square', f: 1400, dur: 0.03, gain: 0.05, pan, cutoff: 5000 }),
  itemReady: (a: AudioEngine, pan = 0) => tone(a, { type: 'triangle', f: 1318, f2: 1760, dur: 0.15, gain: 0.2, pan }),
  nitro: (a: AudioEngine, pan = 0) => noise(a, { dur: 0.7, f: 400, f2: 3500, q: 2, gain: 0.35, pan, attack: 0.05 }),
  orb: (a: AudioEngine, pan = 0) => { tone(a, { type: 'sine', f: 300, f2: 1400, dur: 0.25, gain: 0.25, pan }); tone(a, { type: 'square', f: 600, f2: 2400, dur: 0.18, gain: 0.07, pan, cutoff: 3000 }); },
  mine: (a: AudioEngine, pan = 0) => { tone(a, { type: 'sine', f: 140, f2: 60, dur: 0.25, gain: 0.4, pan }); noise(a, { dur: 0.08, f: 900, q: 1, gain: 0.2, pan }); },
  drone: (a: AudioEngine, pan = 0) => { tone(a, { type: 'sawtooth', f: 220, f2: 660, dur: 0.5, gain: 0.08, pan, cutoff: 2000 }); noise(a, { dur: 0.4, f: 1800, q: 6, gain: 0.08, pan }); },
  shield: (a: AudioEngine, pan = 0) => { for (let i = 0; i < 4; i++) tone(a, { type: 'sine', f: 880 * 2 ** (i / 4), at: i * 0.05, dur: 0.35, gain: 0.1, pan }); },
  comet: (a: AudioEngine, pan = 0) => { noise(a, { dur: 1.4, f: 300, f2: 2400, q: 0.8, gain: 0.4, pan, filter: 'lowpass' }); tone(a, { type: 'sawtooth', f: 70, f2: 220, dur: 1.2, gain: 0.12, pan, cutoff: 900 }); },
  surge: (a: AudioEngine) => { noise(a, { dur: 0.9, f: 5000, f2: 200, q: 0.7, gain: 0.45, filter: 'lowpass' }); tone(a, { type: 'square', f: 1200, f2: 80, dur: 0.7, gain: 0.12, cutoff: 3000 }); },
  zapped: (a: AudioEngine, pan = 0) => { for (let i = 0; i < 5; i++) tone(a, { type: 'square', f: 300 + ((i * 7) % 5) * 180, at: i * 0.05, dur: 0.04, gain: 0.07, pan, cutoff: 2500 }); },
  hit: (a: AudioEngine, pan = 0) => {
    noise(a, { dur: 0.45, f: 1800, f2: 300, q: 0.8, gain: 0.5, pan, filter: 'lowpass' });
    tone(a, { type: 'sine', f: 120, f2: 45, dur: 0.3, gain: 0.45, pan });
    for (let i = 0; i < 4; i++) tone(a, { type: 'triangle', f: 900 - i * 120, f2: 700 - i * 120, at: 0.15 + i * 0.12, dur: 0.12, gain: 0.08, pan }); // spin warble
  },
  tierPing: (a: AudioEngine, tier: number, pan = 0) => tone(a, { type: 'triangle', f: [660, 880, 1175][Math.max(0, Math.min(2, tier - 1))], dur: 0.18, gain: 0.18, pan }),
  boost: (a: AudioEngine, pan = 0) => noise(a, { dur: 0.5, f: 600, f2: 2600, q: 1.5, gain: 0.3, pan, attack: 0.02 }),
  /** A kart flashing past close by. */
  whoosh: (a: AudioEngine, pan = 0) => noise(a, { dur: 0.35, f: 500, f2: 1800, q: 1.2, gain: 0.18, pan, attack: 0.06 }),
  thud: (a: AudioEngine, pan = 0) => { tone(a, { type: 'sine', f: 110, f2: 55, dur: 0.18, gain: 0.35, pan }); noise(a, { dur: 0.08, f: 500, q: 1, gain: 0.15, pan, filter: 'lowpass' }); },
  boing: (a: AudioEngine, pan = 0) => tone(a, { type: 'sine', f: 180, f2: 520, dur: 0.22, gain: 0.2, pan }),
  land: (a: AudioEngine, pan = 0) => { tone(a, { type: 'sine', f: 90, f2: 45, dur: 0.16, gain: 0.35, pan }); noise(a, { dur: 0.12, f: 700, q: 0.7, gain: 0.15, pan, filter: 'lowpass' }); },
  lap: (a: AudioEngine) => notes(a, [[988, 0, 0.12], [1319, 0.1, 0.3]], 'triangle', 0.18),
  finalLap: (a: AudioEngine) => notes(a, [[784, 0, 0.12], [988, 0.12, 0.12], [1175, 0.24, 0.12], [1568, 0.36, 0.45]], 'square', 0.1),
  trick: (a: AudioEngine) => notes(a, [[880, 0, 0.07], [1175, 0.06, 0.07], [1568, 0.12, 0.16]], 'triangle', 0.12),
  perfectStart: (a: AudioEngine) => notes(a, [[1047, 0, 0.08], [1568, 0.07, 0.22]], 'square', 0.1),
  nearMiss: (a: AudioEngine, pan = 0) => noise(a, { dur: 0.25, f: 2400, f2: 600, q: 2, gain: 0.25, pan, filter: 'bandpass' }),
  finish: (a: AudioEngine) => notes(a, [[523, 0, 0.15], [659, 0.15, 0.15], [784, 0.3, 0.15], [1047, 0.45, 0.6], [784, 0.45, 0.6], [659, 0.45, 0.6]], 'square', 0.1),
  // Menus (Stage B screens use these too).
  move: (a: AudioEngine) => tone(a, { type: 'triangle', f: 700, dur: 0.05, gain: 0.12 }),
  confirm: (a: AudioEngine) => notes(a, [[784, 0, 0.08], [1175, 0.07, 0.18]], 'triangle', 0.18),
  back: (a: AudioEngine) => notes(a, [[600, 0, 0.08], [400, 0.07, 0.15]], 'triangle', 0.16),
};

/** A held drift screech per kart: band-passed noise, faded in and out. */
export function screechVoice(a: AudioEngine, pan: number): { set(on: boolean, tier: number): void; stop(): void } | null {
  const ctx = a.ctx, dest = out(a, pan, a.beds), buf = a.noise();
  if (!ctx || !dest || !buf) return null;
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = buf; src.loop = true;
  f.type = 'bandpass'; f.frequency.value = 2200; f.Q.value = 4;
  g.gain.value = 0;
  src.connect(f); f.connect(g); g.connect(dest);
  src.start();
  let was = NaN; // the last (on ? tier : -1); NaN: nothing set yet
  return {
    set(on, tier) {
      const key = on ? tier : -1; // same target as last frame: a fresh setTargetAtTime would trace the same curve, so skip it
      if (key === was) return;
      was = key;
      const t = ctx.currentTime;
      g.gain.setTargetAtTime(on ? 0.06 : 0, t, on ? 0.03 : 0.08);
      f.frequency.setTargetAtTime(2000 + tier * 350, t, 0.05);
    },
    stop() { g.gain.setTargetAtTime(0, ctx.currentTime, 0.05); src.stop(ctx.currentTime + 0.3); },
  };
}

/**
 * Wind past a kart from its speed (share of top, up to 1.3 on a boost): a soft low rush. Low-passed under 900 Hz:
 * a mid-band hiss (it was 350-1450 Hz) sounded like tyres on sand. Shared out across karts like the engines.
 */
export function windParams(speed01: number, karts: number): { gain: number; freq: number } {
  const x = Math.min(1.3, Math.max(0, speed01 - 0.35) / 0.65); // silent at low speed, rising past a third of top
  return { gain: Math.min(0.06, 0.045 * x * x) / Math.sqrt(Math.max(1, karts)), freq: Math.min(900, 250 + 500 * x) };
}

/** Wind past the karts: low-passed noise (windParams). One per kart, panned. */
export function windVoice(a: AudioEngine, pan: number): { set(speed01: number, karts: number): void; stop(): void } | null {
  const ctx = a.ctx, dest = out(a, pan, a.beds), buf = a.noise();
  if (!ctx || !dest || !buf) return null;
  const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
  src.buffer = buf; src.loop = true;
  f.type = 'lowpass'; f.Q.value = 0.5; f.frequency.value = 250;
  g.gain.value = 0;
  src.connect(f); f.connect(g); g.connect(dest);
  src.start();
  let wasGain = -1, wasFreq = -1;
  return {
    set(v, karts) {
      const t = ctx.currentTime, p = windParams(v, karts);
      if (p.gain === wasGain && p.freq === wasFreq) return; // unchanged target (a parked or slow kart): skip the automation write
      wasGain = p.gain; wasFreq = p.freq;
      g.gain.setTargetAtTime(p.gain, t, 0.15);
      f.frequency.setTargetAtTime(p.freq, t, 0.15);
    },
    stop() { g.gain.setTargetAtTime(0, ctx.currentTime, 0.05); src.stop(ctx.currentTime + 0.3); },
  };
}

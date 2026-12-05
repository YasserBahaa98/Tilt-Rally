// Tilt Rally's own phone controller: the button layout every phone gets on joining, and each
// player's personal sound cues, played on their own phone (the TV keeps the music and the main mix).
import type { Layout } from 'remote-three';
import { driftTier } from './sim/kart.ts';
import type { Race, RaceEvent } from './sim/race.ts';
import { VEHICLES } from './sim/vehicles.ts';

// Positions are % of the sideways phone screen. Left thumb: Drift with Item above it. Right thumb:
// Gas with Brake/Reverse right under it, so the thumb rolls between them. Small ones in the middle.
export const LAYOUT: Layout = {
  buttons: [
    { b: 'item', label: 'Item', x: 2, y: 4, w: 30, h: 34, color: '#7a4fd6' },
    { b: 'drift', label: 'Drift', x: 2, y: 42, w: 30, h: 54, color: '#3a5f8a' },
    { b: 'gas', label: 'Gas', x: 68, y: 4, w: 30, h: 60 },
    { b: 'brake', label: 'Brake', x: 68, y: 68, w: 30, h: 28, color: '#5a3a3a' },
    { b: 'action', label: 'Look back', x: 37, y: 44, w: 26, h: 16, color: '#555555' },
    { b: 'recenter', label: 'Recenter', x: 37, y: 64, w: 12.5, h: 16, color: '#444444' },
    { b: 'camera', label: 'Camera', x: 50.5, y: 64, w: 12.5, h: 16, color: '#444444' },
  ],
  sounds: {
    go: [{ wave: 'square', f0: 880, f1: 880, ms: 260, gain: 0.25 }],
    pickup: [{ wave: 'sine', f0: 660, f1: 1320, ms: 90, gain: 0.3 }, { wave: 'sine', f0: 990, f1: 1980, ms: 110, gain: 0.25, delay: 70 }],
    fire: [{ wave: 'square', f0: 300, f1: 900, ms: 120, gain: 0.25 }, { wave: 'noise', f0: 2400, f1: 700, ms: 160, gain: 0.3 }],
    hit: [{ wave: 'noise', f0: 900, f1: 150, ms: 380, gain: 0.7 }, { wave: 'square', f0: 220, f1: 60, ms: 320, gain: 0.3 }],
    spark1: [{ wave: 'triangle', f0: 1400, f1: 1800, ms: 70, gain: 0.25 }],
    spark2: [{ wave: 'triangle', f0: 1800, f1: 2400, ms: 70, gain: 0.28 }, { wave: 'triangle', f0: 1800, f1: 2400, ms: 70, gain: 0.22, delay: 80 }],
    spark3: [{ wave: 'sawtooth', f0: 2200, f1: 3200, ms: 90, gain: 0.22 }, { wave: 'sawtooth', f0: 2200, f1: 3200, ms: 90, gain: 0.2, delay: 90 }, { wave: 'sine', f0: 3200, f1: 4200, ms: 160, gain: 0.2, delay: 180 }],
    boost: [{ wave: 'noise', f0: 300, f1: 3000, ms: 480, gain: 0.45 }, { wave: 'sawtooth', f0: 110, f1: 330, ms: 420, gain: 0.18 }],
    wall: [{ wave: 'noise', f0: 400, f1: 120, ms: 140, gain: 0.5 }],
    lap: [{ wave: 'sine', f0: 880, f1: 880, ms: 120, gain: 0.3 }, { wave: 'sine', f0: 1320, f1: 1320, ms: 180, gain: 0.3, delay: 130 }],
    final: [{ wave: 'square', f0: 660, f1: 660, ms: 110, gain: 0.2 }, { wave: 'square', f0: 880, f1: 880, ms: 110, gain: 0.2, delay: 120 }, { wave: 'square', f0: 1320, f1: 1320, ms: 260, gain: 0.22, delay: 240 }],
    finish: [523, 659, 784, 1047].map((f, i) => ({ wave: 'triangle' as const, f0: f, f1: f, ms: i === 3 ? 500 : 140, gain: 0.3, delay: i * 140 })),
    trick: [880, 1175, 1568].map((f, i) => ({ wave: 'triangle' as const, f0: f, f1: f * 1.05, ms: i === 2 ? 180 : 70, gain: 0.28, delay: i * 65 })),
    start: [{ wave: 'square', f0: 1047, f1: 1047, ms: 80, gain: 0.22 }, { wave: 'square', f0: 1568, f1: 1568, ms: 220, gain: 0.22, delay: 75 }],
    near: [{ wave: 'noise', f0: 2600, f1: 500, ms: 240, gain: 0.45 }],
  },
};

export type PhoneOut = { sfx(slot: number, name: string): void; hum(slot: number, f: number, g: number): void };

/** The sound cue (if any) a race event plays on the phone of the player it happened to. */
export function cueFor(e: RaceEvent, laps: number): { seat: number; name: string } | null {
  switch (e.t) {
    case 'pickup': return { seat: e.seat, name: 'pickup' };
    case 'fire': return { seat: e.seat, name: 'fire' };
    case 'hit': case 'zap': return { seat: e.seat, name: 'hit' };
    case 'boost': return e.tier > 0 ? { seat: e.seat, name: 'boost' } : null;
    case 'wall': return { seat: e.seat, name: 'wall' };
    case 'lap': return { seat: e.seat, name: e.lap === laps - 1 ? 'final' : 'lap' };
    case 'finish': return { seat: e.seat, name: 'finish' };
    case 'trick': return { seat: e.seat, name: 'trick' };
    case 'start': return { seat: e.seat, name: 'start' };
    case 'near': return { seat: e.seat, name: 'near' };
    default: return null;
  }
}

const HUM_MS = 250; // engine tone updates: 4 a second is plenty (it glides)

/** Per-player phone audio. `on(slot)`: that player has phone sound turned on (Settings). */
export function makePhoneAudio(out: PhoneOut, on: (slot: number) => boolean) {
  const tiers = new Map<number, number>();
  let humAt = 0;
  const phone = (seat: number) => seat >= 1 && seat <= 6 && on(seat);
  return {
    update(race: Race, events: RaceEvent[], now: number) {
      for (const e of events) {
        if (e.t === 'go') { for (const r of race.racers) if (phone(r.seat)) out.sfx(r.seat, 'go'); continue; }
        const c = cueFor(e, race.laps);
        if (c && phone(c.seat)) out.sfx(c.seat, c.name);
      }
      for (const r of race.racers) {
        if (!phone(r.seat)) continue;
        // Drift sparks: a ping on the phone each time the spark colour steps up.
        const t = r.k.driftDir !== 0 ? driftTier(r.k.driftCharge) : 0, was = tiers.get(r.seat) ?? 0;
        if (t > was) out.sfx(r.seat, `spark${t}`);
        tiers.set(r.seat, t);
      }
      if (now - humAt < HUM_MS) return;
      humAt = now;
      for (const r of race.racers) {
        if (!phone(r.seat)) continue;
        const v = Math.min(1.3, Math.abs(r.k.speed) / VEHICLES[r.vehicle].top);
        out.hum(r.seat, 55 + 110 * v, r.finish !== null ? 0 : 0.035 + 0.02 * v); // a quiet engine under your thumbs
      }
    },
    /** Silence every phone (race over, or sound turned off). */
    stop() { for (let s = 1; s <= 6; s++) out.hum(s, 0, 0); tiers.clear(); },
  };
}

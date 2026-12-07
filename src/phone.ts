// Tilt Rally's own phone controller: the button layout every phone gets on joining, and each
// player's personal sound cues and engine hum, played on their own phone (the TV keeps the music,
// the countdown and what everyone shares: the phone is your car, the TV is the race).
import type { Layout, Synth } from 'remote-three';
import { DRAFT_ON, driftTier, type KartState } from './sim/kart.ts';
import type { Race, RaceEvent } from './sim/race.ts';
import { VEHICLES, type VehicleId } from './sim/vehicles.ts';

/** A bell-ish note for small speakers: a sine and a triangle about 7 cents apart (two of a sound's four parts). */
const bell = (f: number, ms: number, gain: number, delay = 0): Synth[] => [
  { wave: 'sine', f0: f, f1: f, ms, gain: gain * 0.6, delay }, { wave: 'triangle', f0: f * 1.004, f1: f * 1.004, ms, gain: gain * 0.4, delay },
];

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
  // Voiced for phone speakers: everything between 300 Hz and 5 kHz (they roll off below), and never more than 0.8 at
  // once (nothing on the phone limits the sum, so more would clip). 23 of the 24 sounds a layout may carry.
  sounds: {
    go: bell(1047, 300, 0.5),
    pickup: [{ wave: 'sine', f0: 660, f1: 1320, ms: 90, gain: 0.3 }, { wave: 'sine', f0: 990, f1: 1980, ms: 110, gain: 0.25, delay: 70 }],
    fire: [{ wave: 'triangle', f0: 400, f1: 1200, ms: 120, gain: 0.25 }, { wave: 'noise', f0: 2400, f1: 700, ms: 160, gain: 0.3 }],
    hit: [{ wave: 'noise', f0: 2000, f1: 500, ms: 250, gain: 0.4 }, { wave: 'triangle', f0: 700, f1: 320, ms: 260, gain: 0.3 }],
    spark1: [{ wave: 'triangle', f0: 1400, f1: 1800, ms: 70, gain: 0.25 }],
    spark2: [{ wave: 'triangle', f0: 1800, f1: 2400, ms: 70, gain: 0.28 }, { wave: 'triangle', f0: 1800, f1: 2400, ms: 70, gain: 0.22, delay: 80 }],
    spark3: [{ wave: 'triangle', f0: 2200, f1: 3200, ms: 90, gain: 0.25 }, { wave: 'triangle', f0: 2200, f1: 3200, ms: 90, gain: 0.2, delay: 90 }, { wave: 'sine', f0: 3200, f1: 4200, ms: 160, gain: 0.2, delay: 180 }],
    boost: [{ wave: 'noise', f0: 400, f1: 3000, ms: 480, gain: 0.4 }, { wave: 'triangle', f0: 330, f1: 990, ms: 420, gain: 0.2 }],
    wall: [{ wave: 'noise', f0: 1200, f1: 400, ms: 140, gain: 0.45 }, { wave: 'triangle', f0: 500, f1: 300, ms: 100, gain: 0.25 }],
    lap: [{ wave: 'sine', f0: 880, f1: 880, ms: 120, gain: 0.3 }, { wave: 'sine', f0: 1320, f1: 1320, ms: 180, gain: 0.3, delay: 130 }],
    final: [{ wave: 'triangle', f0: 660, f1: 660, ms: 110, gain: 0.25 }, { wave: 'triangle', f0: 880, f1: 880, ms: 110, gain: 0.25, delay: 120 }, ...bell(1320, 260, 0.4, 240)],
    finish: [523, 659, 784, 1047].map((f, i) => ({ wave: 'triangle' as const, f0: f, f1: f, ms: i === 3 ? 500 : 140, gain: 0.3, delay: i * 140 })),
    trick: [880, 1175, 1568].map((f, i) => ({ wave: 'triangle' as const, f0: f, f1: f * 1.05, ms: i === 2 ? 180 : 70, gain: 0.28, delay: i * 65 })),
    start: [{ wave: 'triangle', f0: 1047, f1: 1047, ms: 80, gain: 0.25 }, { wave: 'triangle', f0: 1568, f1: 1568, ms: 220, gain: 0.25, delay: 75 }],
    near: [{ wave: 'noise', f0: 2600, f1: 500, ms: 240, gain: 0.45 }],
    // v2.1: sounds of their own for what used to share one, or had none.
    ready: [{ wave: 'sine', f0: 1320, f1: 1320, ms: 140, gain: 0.3 }, { wave: 'sine', f0: 1760, f1: 1760, ms: 220, gain: 0.3, delay: 110 }],
    check: [{ wave: 'sine', f0: 784, f1: 784, ms: 300, gain: 0.3 }, { wave: 'sine', f0: 1175, f1: 1175, ms: 400, gain: 0.3, delay: 150 }],
    warn: [0, 150, 300].map((delay) => ({ wave: 'triangle' as const, f0: 1200, f1: 900, ms: 110, gain: 0.3, delay })),
    zap: [{ wave: 'noise', f0: 3000, f1: 800, ms: 300, gain: 0.3 }, { wave: 'triangle', f0: 900, f1: 400, ms: 300, gain: 0.25 }],
    draft: [{ wave: 'noise', f0: 600, f1: 2400, ms: 400, gain: 0.35 }],
    block: [{ wave: 'triangle', f0: 2600, f1: 2000, ms: 200, gain: 0.25 }, { wave: 'triangle', f0: 3100, f1: 2400, ms: 250, gain: 0.2, delay: 30 }, { wave: 'noise', f0: 4000, f1: 2000, ms: 200, gain: 0.2 }],
    confirm: [{ wave: 'triangle', f0: 990, f1: 990, ms: 80, gain: 0.3 }, { wave: 'triangle', f0: 1480, f1: 1480, ms: 160, gain: 0.3, delay: 70 }],
    pass: [{ wave: 'sine', f0: 880, f1: 1320, ms: 140, gain: 0.3 }],
  },
};

export type PhoneOut = { sfx(slot: number, name: string): void; hum(slot: number, f: number, g: number): void };

/** The sound cue (if any) a race event plays on the phone of the player it happened to. */
export function cueFor(e: RaceEvent, laps: number): { seat: number; name: string } | null {
  switch (e.t) {
    case 'pickup': return { seat: e.seat, name: 'pickup' };
    case 'fire': return { seat: e.seat, name: 'fire' };
    case 'hit': return { seat: e.seat, name: 'hit' };
    case 'zap': return { seat: e.seat, name: 'zap' };
    case 'block': return { seat: e.seat, name: 'block' };
    case 'boost': return e.tier > 0 ? { seat: e.seat, name: 'boost' } : null;
    case 'wall': return { seat: e.seat, name: 'wall' };
    case 'lap': return { seat: e.seat, name: e.lap === laps - 1 ? 'final' : 'lap' };
    case 'finish': return { seat: e.seat, name: 'finish' };
    case 'trick': return { seat: e.seat, name: 'trick' };
    case 'start': return { seat: e.seat, name: 'start' };
    case 'near': return { seat: e.seat, name: 'near' };
    case 'draft': return { seat: e.seat, name: 'draft' };
    default: return null;
  }
}

const HUM_MS = 250; // engine tone updates: 4 a second at most (it glides)
/** Each kart's engine note on the phone (Hz at standstill): low and heavy to high and whiny, all above a phone speaker's roll-off. */
const HUM_BASE: Record<VehicleId, number> = { brick: 110, hotrod: 117, buggy: 123, moto: 139, zip: 147, hover: 156 };
const HUM_GAIN = [0.1, 0.2], HUM_BOOST = [1.25, 0.04], HUM_AIR = 1.15, HUM_DRAFT = [1.05, 0.02];

/** The phone hum for one kart: [Hz, gain]. Rises an octave with speed; boost, air and a slipstream are heard through it. */
export function humFor(k: Pick<KartState, 'speed' | 'boost' | 'air' | 'draft'>, vehicle: VehicleId, finished: boolean): [number, number] {
  if (finished) return [0, 0];
  const v = Math.min(1.3, Math.abs(k.speed) / VEHICLES[vehicle].top);
  let f = HUM_BASE[vehicle] * (1 + v), g = HUM_GAIN[0] + (HUM_GAIN[1] - HUM_GAIN[0]) * Math.min(1, v);
  if (k.boost > 0) { f *= HUM_BOOST[0]; g += HUM_BOOST[1]; }
  if (k.draft >= DRAFT_ON) { f *= HUM_DRAFT[0]; g += HUM_DRAFT[1]; }
  if (k.air) f *= HUM_AIR;
  return [f, Math.min(0.5, g)];
}

/**
 * Per-player phone audio: everything that is only about you plays on your own phone (the TV skips it, see tvSkips).
 * `on(slot)`: that player's phone can play it (sound on in Settings, and connected).
 */
export function makePhoneAudio(out: PhoneOut, on: (slot: number) => boolean) {
  const tiers = new Map<number, number>(), hums = new Map<number, [number, number]>();
  const rolling = new Map<number, number>(), places = new Map<number, number>(), locked = new Map<number, boolean>();
  const passAt = new Map<number, number>();
  let humAt = -Infinity;
  const phone = (seat: number) => seat >= 1 && seat <= 6 && on(seat);
  return {
    update(race: Race, events: RaceEvent[], now: number) {
      for (const e of events) {
        if (e.t === 'go') { for (const r of race.racers) if (phone(r.seat)) out.sfx(r.seat, 'go'); continue; }
        const c = cueFor(e, race.laps);
        if (c && phone(c.seat)) out.sfx(c.seat, c.name);
        // The attacker hears it land (or a shield take it).
        if ((e.t === 'hit' || e.t === 'block') && e.by !== e.seat && phone(e.by)) out.sfx(e.by, 'confirm');
      }
      race.racers.forEach((r, i) => {
        if (!phone(r.seat)) { for (const m of [hums, tiers, rolling, places, locked]) m.delete(r.seat); return; } // back on later: start afresh (no stale chimes)
        // Drift sparks: a ping each time the spark colour steps up.
        const t = r.k.driftDir !== 0 ? driftTier(r.k.driftCharge) : 0;
        if (t > (tiers.get(r.seat) ?? 0)) out.sfx(r.seat, `spark${t}`);
        tiers.set(r.seat, t);
        // The roulette lands: your item is ready.
        if ((rolling.get(r.seat) ?? 0) > 0 && r.itemIn === 0 && r.item) out.sfx(r.seat, 'ready');
        rolling.set(r.seat, r.itemIn);
        // A homing drone locks on to you.
        const lock = race.shots.some((s) => s.kind === 'drone' && s.target === i);
        if (lock && !locked.get(r.seat)) out.sfx(r.seat, 'warn');
        locked.set(r.seat, lock);
        // An overtake (one a second at most).
        const was = places.get(r.seat);
        if (was !== undefined && r.place < was && r.finish === null && now - (passAt.get(r.seat) ?? -Infinity) > 1000) { out.sfx(r.seat, 'pass'); passAt.set(r.seat, now); }
        places.set(r.seat, r.place);
      });
      if (now - humAt < HUM_MS) return;
      humAt = now;
      for (const r of race.racers) {
        if (!phone(r.seat)) continue;
        const [f, g] = humFor(r.k, r.vehicle, r.finish !== null), last = hums.get(r.seat);
        if (last && Math.abs(last[0] - f) < 2 && Math.abs(last[1] - g) < 0.005) continue; // unchanged: don't send it again
        hums.set(r.seat, [f, g]);
        out.hum(r.seat, f, g);
      }
    },
    /** Silence every phone (race over, or sound turned off). */
    stop() { for (let s = 1; s <= 6; s++) out.hum(s, 0, 0); tiers.clear(); hums.clear(); },
  };
}

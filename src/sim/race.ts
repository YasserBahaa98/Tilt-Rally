// One race: countdown, laps, places, item cubes, shots and kart-to-kart bumps.
// Plain data in, plain data out, one fixed tick per step(), seeded randomness only.
import { autopilot } from './input.ts';
import { BOX_RESPAWN, fire, placeBoxes, rollItem, stepShots, type Box, type ItemKind, type Shot } from './items.ts';
import { NEUTRAL, driftTier, spawnKart, stepKart, type Input, type KartState } from './kart.ts';
import { makeRng } from './rng.ts';
import type { Track } from './track.ts';
import { VEHICLES, type VehicleId } from './vehicles.ts';

export interface Entry { seat: number; vehicle: VehicleId }
export type Phase = 'countdown' | 'racing' | 'done';
export interface Racer {
  seat: number;
  vehicle: VehicleId;
  k: KartState;
  lap: number; // -1 on the grid (behind the line); the race is won at lap === laps
  place: number;
  finish: number | null; // tick
  item: { kind: ItemKind; uses: number } | null;
  itemHeld: boolean;
  itemIn: number; // ticks until a fresh item can be used (the HUD roulette spins meanwhile)
}
export type RaceEvent =
  | { t: 'go' }
  | { t: 'lap'; seat: number; lap: number }
  | { t: 'finish'; seat: number; place: number }
  | { t: 'pickup'; seat: number }
  | { t: 'fire'; seat: number; kind: ItemKind }
  | { t: 'hit'; seat: number; by: number }
  | { t: 'boost'; seat: number; tier: number }
  | { t: 'wall'; seat: number };

export const COUNTDOWN = 180; // ticks
export const FINISH_GRACE = 30 * 60; // ticks after the first finisher
export const ROULETTE = 60; // ticks a fresh item spins before it can be used
const KART_GAP = 1.8;

export class Race {
  readonly track: Track;
  readonly laps: number;
  tick = 0;
  phase: Phase = 'countdown';
  racers: Racer[];
  shots: Shot[] = [];
  boxes: Box[];
  events: RaceEvent[] = [];
  private rng: () => number;
  private firstFinish: number | null = null;
  private finished = 0;

  constructor(track: Track, entries: Entry[], seed: number, laps = track.def.laps) {
    this.track = track;
    this.laps = laps;
    this.rng = makeRng(seed);
    this.boxes = placeBoxes(track);
    // Grid: two columns 3 m apart, rows 6 m apart, behind the line.
    this.racers = entries.map((e, n) => {
      const s = track.length - 4 - Math.floor(n / 2) * 6;
      const k = spawnKart(track, s, n % 2 ? 1.5 : -1.5);
      return { seat: e.seat, vehicle: e.vehicle, k, lap: -1, place: n + 1, finish: null, item: null, itemHeld: false, itemIn: 0 };
    });
  }

  step(inputs: (Input | undefined)[]): void {
    this.events = [];
    this.tick++;
    if (this.phase === 'done') return;
    if (this.phase === 'countdown') {
      if (this.tick >= COUNTDOWN) { this.phase = 'racing'; this.events.push({ t: 'go' }); }
      return;
    }
    const L = this.track.length;

    this.racers.forEach((r, n) => {
      const k = r.k;
      // Finished karts take a lap of honour on autopilot.
      const input = r.finish !== null ? autopilot(k, this.track) : inputs[n] ?? NEUTRAL;

      if (r.itemIn > 0) r.itemIn--;
      if (input.item && !r.itemHeld && r.item && r.itemIn === 0) {
        const shot = fire(r.item.kind, k, n, input.back, this.track);
        if (shot) this.shots.push(shot);
        this.events.push({ t: 'fire', seat: r.seat, kind: r.item.kind });
        r.item = --r.item.uses > 0 ? r.item : null;
      }
      r.itemHeld = input.item;

      const prevS = k.s, prevSpeed = k.speed, prevCharge = k.driftCharge, wasDrifting = k.driftDir !== 0, prevBoost = k.boost;
      stepKart(k, input, VEHICLES[r.vehicle], this.track);
      if (wasDrifting && k.driftDir === 0 && k.boost > prevBoost) this.events.push({ t: 'boost', seat: r.seat, tier: driftTier(prevCharge) });
      if (Math.abs(k.lateral) >= this.track.wall - 1e-9 && prevSpeed - k.speed > 2) this.events.push({ t: 'wall', seat: r.seat });

      // Laps from the wrapped distance moved this tick: a jump of more than half a lap means we
      // crossed the line (forward: +1, backward or respawned behind it: -1). Respawns are always
      // to a recent spot, so they never cover half a lap.
      const moved = k.s - prevS;
      if (moved < -L / 2) {
        r.lap++;
        if (r.lap > 0) this.events.push({ t: 'lap', seat: r.seat, lap: r.lap });
        if (r.lap === this.laps && r.finish === null) {
          r.finish = this.tick;
          this.firstFinish ??= this.tick;
          this.events.push({ t: 'finish', seat: r.seat, place: ++this.finished });
        }
      } else if (moved > L / 2) r.lap--;
    });

    this.bump();
    this.standings().forEach((r, i) => (r.place = i + 1));

    // Item cubes break on contact; you only get an item if your slot is empty.
    for (const b of this.boxes) {
      if (b.hidden > 0) { b.hidden--; continue; }
      const r = this.racers.find((x) => (x.k.x - b.x) ** 2 + (x.k.z - b.z) ** 2 < 4 && Math.abs(x.k.y + 1 - b.y) < 2.5);
      if (!r) continue;
      b.hidden = BOX_RESPAWN;
      if (!r.item && r.finish === null) {
        r.item = rollItem(r.place, this.racers.length, this.rng);
        r.itemIn = ROULETTE;
        this.events.push({ t: 'pickup', seat: r.seat });
      }
    }

    for (const h of stepShots(this.shots, this.racers.map((r) => r.k), this.track))
      this.events.push({ t: 'hit', seat: this.racers[h.hit].seat, by: this.racers[h.by]?.seat ?? -1 });

    const allIn = this.racers.every((r) => r.finish !== null);
    if (allIn || (this.firstFinish !== null && this.tick - this.firstFinish >= FINISH_GRACE)) this.phase = 'done';
  }

  /** Finished racers by finish time, then everyone else by distance covered. */
  standings(): Racer[] {
    const L = this.track.length;
    return [...this.racers].sort((a, b) =>
      a.finish !== null || b.finish !== null
        ? (a.finish ?? Infinity) - (b.finish ?? Infinity)
        : b.lap * L + b.k.s - (a.lap * L + a.k.s));
  }

  /** Karts closer than KART_GAP are pushed apart; the lighter one moves more. */
  private bump() {
    const rs = this.racers;
    for (let i = 0; i < rs.length; i++)
      for (let j = i + 1; j < rs.length; j++) {
        const a = rs[i].k, b = rs[j].k;
        let dx = b.x - a.x, dz = b.z - a.z;
        const d = Math.hypot(dx, dz);
        if (d >= KART_GAP || Math.abs(a.y - b.y) > 2) continue;
        if (d < 1e-6) { dx = -Math.cos(a.heading); dz = Math.sin(a.heading); } else { dx /= d; dz /= d; } // same spot: push b to a's right
        const wa = VEHICLES[rs[i].vehicle].weight, wb = VEHICLES[rs[j].vehicle].weight, over = KART_GAP - d;
        a.x -= dx * over * (wb / (wa + wb)); a.z -= dz * over * (wb / (wa + wb));
        b.x += dx * over * (wa / (wa + wb)); b.z += dz * over * (wa / (wa + wb));
      }
  }
}

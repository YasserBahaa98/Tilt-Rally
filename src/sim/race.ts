// One race: countdown, laps, places, item cubes, shots and kart-to-kart bumps.
// Plain data in, plain data out, one fixed tick per step(), seeded randomness only.
import { autopilot, branchPick } from './input.ts';
import { BOX_RESPAWN, COMET_CAP, COMET_CONTEND, COMET_FASTEST, COMET_GUARD, COMET_MAX, COMET_PAST, COMET_SPEED, SURGE, bucket, cometPlace, cometWeight, fire, hitKart, placeBoxes, rollItem, stepShots, type Box, type ItemKind, type Shot } from './items.ts';
import { DRAFT_ON, DT, LOST, NEUTRAL, chainBoost, driftTier, rideComet, spawnKart, stepKart, type Input, type KartState } from './kart.ts';
import { DROP_EVERY, DROP_FLY, DROP_KEEP, DROP_STAGGER, dropSpot, underDrop, type Drop } from './drops.ts';
import { makeRng } from './rng.ts';
import { hazardAt, type Track } from './track.ts';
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
  wallAt: number; // tick of the last wall event (they're spaced out, not one per tick of grinding)
  hazardAt: number; // tick of the last knock from a moving hazard
  rev: number; // countdown: the engine's rev, 0-1 (Gas raises it, letting go lets it fall); in REV_GREEN at GO = a start boost
  nearAt: number; // tick of the last near-miss bonus
  trickHeld: boolean; // the trick input last tick (a trick needs a fresh press)
  draftAt: number; // tick of the last slipstream callout
  slingAt: number; // tick of the last slingshot (pulling out of a slipstream)
  tow: number; // index of the kart whose slipstream we were in last tick (-1: none)
}
export type RaceEvent =
  | { t: 'go' }
  | { t: 'lap'; seat: number; lap: number }
  | { t: 'finish'; seat: number; place: number }
  | { t: 'pickup'; seat: number }
  | { t: 'fire'; seat: number; kind: ItemKind }
  | { t: 'hit'; seat: number; by: number }
  | { t: 'block'; seat: number; by: number } // a shield soaked a hit (by -1: a hazard)
  | { t: 'zap'; seat: number; by: number; kind: 'surge' } // Power Surge shrink (a shield soaks it: a block event)
  | { t: 'boost'; seat: number; tier: number }
  | { t: 'wall'; seat: number }
  | { t: 'start'; seat: number; perfect?: boolean } // a start boost (perfect: in the sweet spot)
  | { t: 'draft'; seat: number } // caught a slipstream
  | { t: 'trick'; seat: number } // landed a jump trick
  | { t: 'near'; seat: number } // a near miss (a shot or a hazard, just missed)
  | { t: 'drop'; x: number; y: number; z: number }; // a sky drop landed here (final lap)

/** The start (owner, 2026-12-11): six seconds from the moment the race loads, the camera's intro swoop running inside them. */
export const INTRO = 120; // ticks: the swoop in behind the kart
export const START_COUNT = 360; // ticks: six seconds from load to GO
export const COUNTDOWN = START_COUNT; // ticks, GO at the end
/** Ticks the race runs on after the last kart crosses the line, before the results. */
export const FINISH_HOLD = 120;
export const FINISH_GRACE = 30 * 60; // ticks after the first finisher
export const ROULETTE = 60; // ticks a fresh item spins before it can be used
const KART_GAP = 1.8;
const BUMP_CLOSE = 3, BUMP_LOSS = 0.08, BUMP_MAX = 0.15; // m/s closing speed for a knock; speed lost per unit of weight ratio over 1; cap
/** Start boost: rev the engine into the green and hold it there at GO. Held flat out it climbs past the green (too much);
 *  so feather Gas. REV_UP/REV_DOWN: share of the dial per second. */
export const REV_UP = 0.8, REV_DOWN = 0.9, REV_GREEN: readonly [number, number] = [0.6, 0.8];
/** The rev after one countdown tick with Gas held or not. */
export const revStep = (rev: number, gas: boolean) => Math.min(1, Math.max(0, rev + (gas ? REV_UP : -REV_DOWN) / 60));
/** The big number on screen: 3, 2, 1 over the last three seconds before GO, else 0. */
export const countDigit = (tick: number) => (tick < COUNTDOWN && tick >= COUNTDOWN - 180 ? 3 - Math.floor((tick - (COUNTDOWN - 180)) / 60) : 0);
/** Whether a rev at GO earns the start boost. */
export const revGreen = (rev: number) => rev >= REV_GREEN[0] && rev <= REV_GREEN[1];
/** The sweet spot in the middle of the green: a perfect start, a longer boost (owner, 2026-12-11). */
export const REV_PERFECT: readonly [number, number] = [0.66, 0.74];
export const revPerfect = (rev: number) => rev >= REV_PERFECT[0] && rev <= REV_PERFECT[1];
export const START_BOOST = 1.2, PERFECT_BOOST = 2.0; // seconds: the green, the sweet spot
export const NEAR_BOOST = 0.4, NEAR_MISS = 3.5; // seconds of boost; metres
export const PHOTO_TICKS = 45; // first two over the line within this: a photo finish (replayed)
const DRAFT_MIN = 3, DRAFT_MAX = 16, DRAFT_SIDE = 1.6, DRAFT_SPEED = 15; // metres behind, metres across, m/s
/** Pulling out of a full slipstream slings you past: seconds of boost, at most once per SLING_GAP ticks. */
const SLING_BOOST = 0.5, SLING_GAP = 180;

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
  /** Sky drops on the final lap (see drops.ts): falling, and landed ones kept a moment for their splash. */
  drops: Drop[] = [];
  private dropRng: () => number;
  private dropId = 0;
  private firstFinish: number | null = null;
  /** The first two finishers crossed within PHOTO_TICKS: their seats and finish ticks. */
  photo: { seats: [number, number]; ticks: [number, number] } | null = null;
  private finished = 0;
  private touching = new Set<number>(); // pairs (i * 64 + j) in contact last tick: a knock costs speed once per contact

  constructor(track: Track, entries: Entry[], seed: number, laps = track.def.laps) {
    this.track = track;
    this.laps = laps;
    this.rng = makeRng(seed);
    this.dropRng = makeRng((seed ^ 0x5eed) >>> 0); // its own stream: item rolls stay as they were
    this.boxes = placeBoxes(track);
    // Grid: two columns 3 m apart, rows 6 m apart, behind the line.
    this.racers = entries.map((e, n) => {
      const s = track.length - 4 - Math.floor(n / 2) * 6;
      const k = spawnKart(track, s, n % 2 ? 1.5 : -1.5);
      return { seat: e.seat, vehicle: e.vehicle, k, lap: -1, place: n + 1, finish: null, item: null, itemHeld: false, itemIn: 0, wallAt: -100, hazardAt: -100, rev: 0, nearAt: -100, trickHeld: false, draftAt: -1000, slingAt: -1000, tow: -1 };
    });
  }

  step(inputs: (Input | undefined)[]): void {
    this.events = [];
    this.tick++;
    if (this.phase === 'done') return;
    if (this.phase === 'countdown') {
      // Start boost: the rev meter (see REV_GREEN).
      this.racers.forEach((r, n) => { r.rev = revStep(r.rev, !!inputs[n]?.gas); });
      if (this.tick >= COUNTDOWN) {
        this.phase = 'racing';
        this.events.push({ t: 'go' });
        for (const r of this.racers) if (revGreen(r.rev)) {
          const perfect = revPerfect(r.rev);
          r.k.boost = perfect ? PERFECT_BOOST : START_BOOST;
          this.events.push({ t: 'start', seat: r.seat, perfect });
        }
      }
      return;
    }
    const L = this.track.length;

    this.racers.forEach((r, n) => {
      const k = r.k;
      // Finished karts take a lap of honour on autopilot.
      const input = r.finish !== null ? autopilot(k, this.track, VEHICLES[r.vehicle], branchPick(r.seat, r.lap)) : k.comet > 0 ? NEUTRAL : inputs[n] ?? LOST;

      if (r.itemIn > 0) r.itemIn--;
      const press = !!input.trick && !r.trickHeld; // held keys don't trick on every jump
      r.trickHeld = !!input.trick;
      const item = input.item || (press && !k.air); // a flick on the ground still fires the item
      if (item && !r.itemHeld && r.item && r.itemIn === 0) {
        this.use(n, r.item.kind, input.back);
        this.events.push({ t: 'fire', seat: r.seat, kind: r.item.kind });
        r.item = --r.item.uses > 0 ? r.item : null;
      }
      r.itemHeld = item;

      const prevS = k.s, prevSpeed = k.speed, prevCharge = k.driftCharge, wasDrifting = k.driftDir !== 0, prevBoost = k.boost;
      if (k.comet > 0) this.comet(n);
      else stepKart(k, input.trick === press ? input : { ...input, trick: press }, VEHICLES[r.vehicle], this.track);
      if (wasDrifting && k.driftDir === 0 && k.boost > 0 && k.boost >= prevBoost) // >=: a release at the 2.5 s chain cap still counts this.events.push({ t: 'boost', seat: r.seat, tier: driftTier(prevCharge) });
      if (k.trickLanded) this.events.push({ t: 'trick', seat: r.seat });
      if (k.walled && prevSpeed - k.speed > 2 && this.tick - r.wallAt > 20) { r.wallAt = this.tick; this.events.push({ t: 'wall', seat: r.seat }); }

      // Laps from the wrapped distance moved this tick: a jump of more than half a lap means we
      // crossed the line (forward: +1, backward or respawned behind it: -1). Respawns are always
      // to a recent spot, so they never cover half a lap.
      const moved = k.s - prevS;
      if (moved < -L / 2) {
        r.lap++;
        if (r.lap > 0) this.events.push({ t: 'lap', seat: r.seat, lap: r.lap });
        if (r.lap === this.laps && r.finish === null) {
          r.finish = this.tick;
          if (this.finished === 1 && this.firstFinish !== null && this.tick - this.firstFinish <= PHOTO_TICKS) {
            const first = this.racers.find((x) => x.finish === this.firstFinish && x !== r)!;
            this.photo = { seats: [first.seat, r.seat], ticks: [this.firstFinish, this.tick] };
          }
          this.firstFinish ??= this.tick;
          this.events.push({ t: 'finish', seat: r.seat, place: ++this.finished });
        }
      } else if (moved > L / 2) r.lap--;
    });

    this.slipstreams();
    this.bump();
    this.standings().forEach((r, i) => (r.place = i + 1));

    // Item cubes break on contact; you only get an item if your slot is empty.
    for (const b of this.boxes) {
      if (b.hidden > 0) { b.hidden--; continue; }
      const r = this.racers.find((x) => x.finish === null && (x.k.x - b.x) ** 2 + (x.k.z - b.z) ** 2 < 4 && Math.abs(x.k.y + 1 - b.y) < 2.5);
      if (!r) continue;
      b.hidden = BOX_RESPAWN;
      if (!r.item && r.finish === null) {
        const gap = this.gapToLeader(r);
        r.item = rollItem(r.place, this.racers.length, this.rng, cometWeight(r.place, this.racers.length, gap / VEHICLES[r.vehicle].top, gap / L));
        r.itemIn = ROULETTE;
        this.events.push({ t: 'pickup', seat: r.seat });
      }
    }

    for (const h of stepShots(this.shots, this.racers.map((r) => r.k), this.track))
      this.events.push({ t: h.block ? 'block' : 'hit', seat: this.racers[h.hit].seat, by: this.racers[h.by]?.seat ?? -1 });
    // Near misses: a shot that came close and is now going away without hitting you.
    for (const s of this.shots) this.racers.forEach((r, j) => {
      const k = r.k;
      if (j === s.owner || r.finish !== null || this.tick - r.nearAt < 60 || k.spin > 0) return;
      const dx = s.x - k.x, dz = s.z - k.z, d2 = dx * dx + dz * dz;
      if (d2 > NEAR_MISS ** 2 || d2 < 2.2 ** 2 || Math.abs(s.y - k.y) > 2.5) return;
      const vx = s.dx - Math.sin(k.heading) * k.speed, vz = s.dz - Math.cos(k.heading) * k.speed;
      if (dx * vx + dz * vz <= 0) return; // still closing in
      this.near(r);
    });

    // Moving hazards: drive into one and you spin out (a shield takes it instead).
    for (const hz of this.track.def.hazards ?? []) {
      const h = hazardAt(this.track, hz, this.tick * DT);
      for (const r of this.racers) {
        const k = r.k, ds = Math.abs(((k.s - h.s + L * 1.5) % L) - L / 2);
        if (this.tick - r.hazardAt < 60 || k.guard > 0 || k.comet > 0 || k.route !== 0 || ds > hz.wid + 0.9 || Math.abs(k.lateral - h.lateral) > hz.len + 0.9 || Math.abs(k.y - h.y) > 3) continue;
        r.hazardAt = this.tick; // one knock per pass (a shield soaks it, then you're through)
        const shielded = k.shield > 0;
        if (hitKart(k)) this.events.push({ t: 'hit', seat: r.seat, by: -1 });
        else if (k.spin === 0 && k.immune === 0) { k.speed *= 0.5; if (shielded) this.events.push({ t: 'block', seat: r.seat, by: -1 }); } // a shield took it
      }
      // Near miss: just past it (within a few metres), at speed, untouched on this pass.
      for (const r of this.racers) {
        const k = r.k, past = (((k.s - h.s) % L) + L) % L;
        if (r.finish !== null || k.route !== 0 || k.speed < 15 || this.tick - r.hazardAt < 60 || this.tick - r.nearAt < 60) continue;
        if (Math.abs(h.lateral) > this.track.halfWidthAt(h.s)) continue; // parked off the road: nothing to dodge
        if (past > 0 && past < hz.wid + 2 && Math.abs(k.lateral - h.lateral) < hz.len + 2.5 && Math.abs(k.lateral - h.lateral) > hz.len + 0.9) this.near(r);
      }
    }

    this.skyDrops();

    // Everyone in: run on a moment (karts on autopilot) so the last over the line sees their place.
    const allIn = this.racers.every((r) => r.finish !== null && this.tick - r.finish >= FINISH_HOLD);
    if (allIn || (this.firstFinish !== null && this.tick - this.firstFinish >= FINISH_GRACE)) this.phase = 'done';
  }

  /** The final lap is on once the leader starts it (never in a one-lap race). */
  get finalLap(): boolean { return this.laps > 1 && this.phase === 'racing' && this.racers.some((r) => r.lap >= this.laps - 1); }

  /** Final lap: drop things onto the road ahead of each kart still racing; a kart on the mark when one lands spins out. */
  private skyDrops() {
    const t = this.tick;
    for (const d of this.drops) {
      if (d.land !== t) continue;
      this.events.push({ t: 'drop', x: d.x, y: d.y, z: d.z });
      for (const r of this.racers) {
        const k = r.k;
        if (r.finish !== null || k.comet > 0 || !underDrop(d, k)) continue;
        const shielded = k.shield > 0;
        if (hitKart(k)) this.events.push({ t: 'hit', seat: r.seat, by: -1 });
        else if (shielded && k.shield === 0) this.events.push({ t: 'block', seat: r.seat, by: -1 }); // a shield took it
      }
    }
    this.drops = this.drops.filter((d) => t - d.land < DROP_KEEP);
    if (!this.finalLap) return;
    this.racers.forEach((r, i) => {
      if (r.finish !== null || r.k.comet > 0 || (t + i * DROP_STAGGER) % DROP_EVERY !== 0) return;
      const u = this.dropRng(), v = this.dropRng(), spot = dropSpot(this.track, r.k, u, v);
      if (spot) this.drops.push({ id: this.dropId++, ...spot, spawn: t, land: t + DROP_FLY });
    });
  }

  private near(r: Racer) {
    r.nearAt = this.tick;
    chainBoost(r.k, NEAR_BOOST);
    this.events.push({ t: 'near', seat: r.seat });
  }

  /** Slipstream: tucked in close behind another kart at speed charges k.draft; out of it, it drains fast. */
  private slipstreams() {
    for (const r of this.racers) {
      const k = r.k, fx = Math.sin(k.heading), fz = Math.cos(k.heading), was = k.draft;
      const rel = (o: Racer) => { const dx = o.k.x - k.x, dz = o.k.z - k.z; return { along: dx * fx + dz * fz, across: Math.abs(dx * fz - dz * fx) }; };
      const tow = k.speed > DRAFT_SPEED && !k.air ? this.racers.findIndex((o) => {
        if (o === r || o.finish !== null) return false; // a kart on its lap of honour tows nobody
        const { along, across } = rel(o);
        return along > DRAFT_MIN && along < DRAFT_MAX && across < DRAFT_SIDE && Math.abs(o.k.y - k.y) < 2;
      }) : -1;
      const tucked = tow >= 0;
      // Slingshot: only for steering out beside the kart you were towed by (not taking off, spinning, or it finishing or falling away).
      const from = this.racers[r.tow];
      if (!tucked && from && was >= DRAFT_ON && !k.air && k.spin === 0 && k.speed > DRAFT_SPEED && from.finish === null && !from.k.air
        && rel(from).across >= DRAFT_SIDE && rel(from).along > -DRAFT_MIN && this.tick - r.slingAt > SLING_GAP) { r.slingAt = this.tick; k.boost = Math.max(k.boost, SLING_BOOST); }
      r.tow = tow;
      k.draft = tucked ? Math.min(1.5, k.draft + DT) : Math.max(0, k.draft - 2 * DT);
      if (was < DRAFT_ON && k.draft >= DRAFT_ON && this.tick - r.draftAt > 180) { r.draftAt = this.tick; this.events.push({ t: 'draft', seat: r.seat }); } // one callout, not one per wobble
    }
  }

  /** Use an item: shots and self-effects via fire(); Power Surge and Comet Ride act here. */
  private use(n: number, kind: ItemKind, back: boolean) {
    const me = this.racers[n], k = me.k;
    if (kind === 'surge') {
      this.racers.forEach((o, j) => {
        if (j === n || o.finish !== null) return;
        if (o.k.guard > 0 || o.k.comet > 0 || o.k.spin > 0 || o.k.immune > 0) return; // back from the lava, on a comet, or spinning out: untouchable
        if (o.k.shield > 0) { o.k.shield = 0; this.events.push({ t: 'block', seat: o.seat, by: me.seat }); return; }
        o.k.shrink = SURGE; // set, not add: no stacking
        this.events.push({ t: 'zap', seat: o.seat, by: me.seat, kind });
      });
      return;
    }
    if (kind === 'comet') { k.comet = COMET_MAX; return; }
    // A drone from the back third hunts the leader (a comeback tool); from anywhere else, the kart just ahead.
    const lead = kind === 'drone' && bucket(me.place, this.racers.length) === 'back' ? this.leader() : -1;
    const ahead = lead >= 0 && lead !== n ? lead : this.ahead(me); // never itself (everyone ahead finished)
    const shot = fire(kind, k, n, back, this.track, ahead);
    if (shot) this.shots.push(shot);
  }

  /** Metres of track from r round to the leader still racing (0 for the leader, or with nobody else racing). */
  private gapToLeader(r: Racer): number {
    const lead = this.racers[this.leader()];
    if (!lead || lead === r) return 0;
    const L = this.track.length;
    return Math.max(0, lead.lap * L + lead.k.s - (r.lap * L + r.k.s));
  }

  /** Comet Ride, one tick: carried along the road back into contention, COMET_CONTEND s behind the leader (so the place it
   *  leaves you in depends on the gaps), or past the kart in cometPlace if that is further on; never closer than COMET_CAP m
   *  to the leader, fast enough to get there before it runs out. Karts it passes spin out. It never ends over a pit or lava
   *  (it carries on past them); then a short guard. */
  private comet(n: number) {
    const r = this.racers[n], k = r.k, L = this.track.length, top = VEHICLES[r.vehicle].top;
    const at = (o: Racer) => o.lap * L + o.k.s, me = at(r);
    const others = this.standings().filter((o) => o !== r), lead = others.find((o) => o.finish === null);
    const target = others[cometPlace(this.racers.length) - 1];
    let goal = lead ? at(lead) - top * COMET_CONTEND : -Infinity;
    if (target && target.finish === null) goal = Math.max(goal, at(target) + COMET_PAST);
    if (lead) goal = Math.min(goal, at(lead) - COMET_CAP);
    const speed = Math.min(top * COMET_FASTEST, Math.max(top * COMET_SPEED, (goal - me) / Math.max(k.comet, DT)));
    const s0 = k.s;
    rideComet(k, speed, this.track);
    const moved = (((k.s - s0) % L) + L) % L;
    this.racers.forEach((o, j) => { // anyone on the stretch it just covered, or touching it
      const ahead = (((o.k.s - s0) % L) + L) % L;
      if (j === n || o.finish !== null || o.k.route !== 0 || ahead > moved + 1.5 || Math.abs(o.k.lateral - k.lateral) > 2.4 || Math.abs(o.k.y - k.y) > 2.5) return;
      const shielded = o.k.shield > 0;
      if (hitKart(o.k) || shielded) this.events.push({ t: shielded ? 'block' : 'hit', seat: o.seat, by: r.seat });
    });
    const done = k.comet === 0 || at(r) >= goal || r.finish !== null;
    if (done && !this.track.gapAt(k.s) && this.track.zoneAt(k.s, k.lateral) !== 'lava') { k.comet = 0; k.guard = Math.max(k.guard, COMET_GUARD); k.speed = Math.min(k.speed, top); } // out at normal top speed: it doesn't fling you past them
    else if (done) k.comet = DT; // over a pit or lava: keep riding
  }

  /** The best-placed kart still racing (index), or -1. */
  private leader(): number {
    let best = -1;
    this.racers.forEach((o, j) => { if (o.finish === null && (best < 0 || o.place < this.racers[best].place)) best = j; });
    return best;
  }

  /** The nearest kart ahead of me that's still racing (index), or -1. Finished karts on their lap of honour don't count. */
  private ahead(me: Racer): number {
    let best = -1;
    this.racers.forEach((o, j) => { if (o.finish === null && o.place < me.place && (best < 0 || o.place > this.racers[best].place)) best = j; });
    return best;
  }

  /** Finished racers by finish time, then everyone else by distance covered. */
  standings(): Racer[] {
    const L = this.track.length;
    return [...this.racers].sort((a, b) =>
      a.finish !== null || b.finish !== null
        ? (a.finish ?? Infinity) - (b.finish ?? Infinity) || b.lap * L + b.k.s - (a.lap * L + a.k.s) // same tick: further over the line first
        : b.lap * L + b.k.s - (a.lap * L + a.k.s));
  }

  /** Karts closer than KART_GAP are pushed apart; the lighter one moves more. */
  private bump() {
    const rs = this.racers, was = this.touching;
    this.touching = new Set();
    for (let i = 0; i < rs.length; i++)
      for (let j = i + 1; j < rs.length; j++) {
        if (rs[i].finish !== null || rs[j].finish !== null) continue; // a lap of honour shoves nobody
        const a = rs[i].k, b = rs[j].k;
        if (a.guard > 0 || b.guard > 0 || a.comet > 0 || b.comet > 0) continue; // a guarded kart passes through (and can't be shoved); a comet spins karts itself
        let dx = b.x - a.x, dz = b.z - a.z;
        const d = Math.hypot(dx, dz);
        if (d >= KART_GAP || Math.abs(a.y - b.y) > 2) continue;
        const pair = i * 64 + j, fresh = !was.has(pair);
        this.touching.add(pair);
        if (d < 1e-6) { dx = -Math.cos(a.heading); dz = Math.sin(a.heading); } else { dx /= d; dz /= d; } // same spot: push b to a's right
        const wa = VEHICLES[rs[i].vehicle].weight, wb = VEHICLES[rs[j].vehicle].weight, over = KART_GAP - d;
        a.x -= dx * over * (wb / (wa + wb)); a.z -= dz * over * (wb / (wa + wb));
        b.x += dx * over * (wa / (wa + wb)); b.z += dz * over * (wa / (wa + wb));
        // A real knock (the first tick of a contact, closing faster than BUMP_CLOSE): the lighter kart loses speed by the
        // weight ratio, the heavier none. Not when the lighter one is in front, shunted from behind: that pushes it on.
        if (!fresh || wa === wb) continue;
        const vel = (k: KartState) => [Math.sin(k.heading) * k.speed - Math.cos(k.heading) * k.slip, Math.cos(k.heading) * k.speed + Math.sin(k.heading) * k.slip];
        const [ax, az] = vel(a), [bx, bz] = vel(b);
        const light = wa < wb ? a : b, away = light === b ? 1 : -1; // d points from a to b: from the heavy kart to the light one is d * away
        const inFront = (Math.sin(light.heading) * dx + Math.cos(light.heading) * dz) * away > 0.7;
        if ((ax - bx) * dx + (az - bz) * dz > BUMP_CLOSE && !inFront) {
          light.speed *= 1 - Math.min(BUMP_MAX, BUMP_LOSS * (Math.max(wa, wb) / Math.min(wa, wb) - 1));
        }
      }
  }
}

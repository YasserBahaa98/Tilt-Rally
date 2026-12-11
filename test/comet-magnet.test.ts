// Quick spec design/quick-specs/items-comet-magnet-emp-2026-12-11.md: Comet Ride, a Magnet that follows the road.
import assert from 'node:assert/strict';
import test from 'node:test';
import { COMET_CAP, COMET_GUARD, COMET_MAX, COMET_MIN, COMET_SPEED, cometTime, cometWeight, hitKart, rollItem, type ItemKind } from '../src/sim/items.ts';
import { DT, NEUTRAL, spawnKart, type Input } from '../src/sim/kart.ts';
import { autopilot } from '../src/sim/input.ts';
import { COUNTDOWN, Race } from '../src/sim/race.ts';
import { buildTrack } from '../src/sim/track.ts';
import { VEHICLES } from '../src/sim/vehicles.ts';
import { gearworks } from '../src/tracks/gearworks.ts';
import { circleTrack } from './helpers.ts';

const give = (r: Race, i: number, kind: ItemKind) => { r.racers[i].item = { kind, uses: 1 }; r.racers[i].itemIn = 0; r.racers[i].itemHeld = false; };
const top = VEHICLES.buggy.top;

test('Comet Ride lasts 0.4 s per second behind the leader, 3 to 7 s', () => {
  assert.equal(cometTime(15), 6);
  assert.equal(cometTime(2), COMET_MIN);
  assert.equal(cometTime(40), COMET_MAX);
});

test('only last place or a kart about to be lapped can roll a Comet Ride, more likely the further behind; never alone', () => {
  assert.equal(cometWeight(3, 4, 20, 0.3), 0, 'third of four, not about to be lapped');
  assert.equal(cometWeight(4, 4, 8, 0.3), 1, 'last, 8 s behind');
  assert.equal(cometWeight(4, 4, 60, 0.9), 2, 'capped');
  assert.ok(cometWeight(2, 4, 30, 0.8) > 0, 'about to be lapped');
  assert.equal(cometWeight(1, 1, 0, 0), 0, 'a solo race');
  assert.equal(rollItem(4, 4, () => 0.999, 100).kind, 'comet', 'in the draw when weighted');
  for (let n = 0; n < 200; n++) assert.notEqual(rollItem(4, 4, () => n / 200).kind, 'comet', 'not without its weight');
});

/** Gearworks, two buggies: a parked leader 600 m on, the rider 100 m short of the lava pit, with a Comet Ride. */
function ride(lead = 600) {
  const t = buildTrack(gearworks), L = t.length;
  const r = new Race(t, [{ seat: 1, vehicle: 'buggy' }, { seat: 2, vehicle: 'buggy' }], 3);
  for (let i = 0; i < COUNTDOWN; i++) r.step([]);
  const s = gearworks.gaps![0].from * L - 100, ls = s + lead;
  Object.assign(r.racers[0].k, spawnKart(t, s, 4)); r.racers[0].lap = 1;
  Object.assign(r.racers[1].k, spawnKart(t, ls % L, 0)); r.racers[1].lap = ls >= L ? 2 : 1;
  r.step([NEUTRAL, NEUTRAL]);
  give(r, 0, 'comet');
  return { r, t, L };
}

test('Comet Ride: carried at 1.5x top across the lava pit without falling, for 0.4 s per second behind, then a short guard', () => {
  const { r, t, L } = ride();
  const k = r.racers[0].k, gapSecs = (r.racers[1].lap * L + r.racers[1].k.s - (r.racers[0].lap * L + k.s)) / top;
  r.step([{ ...NEUTRAL, item: true }, NEUTRAL]);
  assert.ok(Math.abs(k.comet - cometTime(gapSecs)) < 2 * DT, `ride ${k.comet} for a gap of ${gapSecs} s`);
  let ticks = 0, prev = r.racers[0].lap * L + k.s, prevY = k.y;
  while (k.comet > 0 && ticks < 1000) {
    r.step([{ ...NEUTRAL, steer: 1, brake: true }, NEUTRAL]); // no control while riding
    ticks++;
    const at = r.racers[0].lap * L + k.s;
    assert.ok(at > prev, 'always forward (never put back)');
    assert.ok(Math.abs(at - prev - top * COMET_SPEED * DT) < 0.5, `at 1.5x top: ${(at - prev) / DT} m/s`);
    const g = gearworks.gaps![0], low = Math.min(t.at(g.from * L - 1).y, t.at(g.to * L + 1).y);
    assert.ok(t.gapAt(k.s) ? k.y >= low + 0.5 : k.y >= t.at(k.s).y + 0.5, `above the road, lip to lip over the pit: ${k.y}`);
    assert.ok(Math.abs(k.y - prevY) < 1, `no jump in height: ${prevY} -> ${k.y}`);
    prevY = k.y;
    if (k.comet > 0) assert.equal(k.guard, 0, 'no lava fall');
    prev = at;
  }
  assert.ok(Math.abs(ticks * DT - cometTime(gapSecs)) < 0.1, `rode ${ticks * DT} s`);
  assert.ok(k.s > gearworks.gaps![0].to * L, 'past the pit');
  assert.equal(k.guard, COMET_GUARD);
});

test('Comet Ride stops 20 m short of the leader: it never carries you past them', () => {
  const { r, L } = ride(120);
  r.step([{ ...NEUTRAL, item: true }, NEUTRAL]);
  for (let n = 0; n < 600 && r.racers[0].k.comet > 0; n++) r.step([NEUTRAL, NEUTRAL]);
  const gap = r.racers[1].lap * L + r.racers[1].k.s - (r.racers[0].lap * L + r.racers[0].k.s);
  assert.equal(r.racers[0].k.comet, 0);
  assert.ok(gap > 0 && gap <= COMET_CAP + 1, `stopped ${gap} m behind`);
});

test('Comet Ride: karts it reaches spin out; the rider cannot be hit', () => {
  const t = circleTrack(), r = new Race(t, [1, 2, 3].map((seat) => ({ seat, vehicle: 'buggy' as const })), 3);
  for (let i = 0; i < COUNTDOWN; i++) r.step([]);
  [0, 30, 200].forEach((s, j) => { Object.assign(r.racers[j].k, spawnKart(t, s, 0)); r.racers[j].lap = 1; });
  r.step([NEUTRAL, NEUTRAL, NEUTRAL]);
  give(r, 0, 'comet');
  r.step([{ ...NEUTRAL, item: true }, NEUTRAL, NEUTRAL]);
  const hit: number[] = [];
  for (let n = 0; n < 120; n++) { r.step([NEUTRAL, NEUTRAL, NEUTRAL]); for (const e of r.events) if (e.t === 'hit') hit.push(e.seat); }
  assert.deepEqual(hit, [2], 'the kart in the way, once');
  const k = spawnKart(r.track, 300, 0);
  k.comet = 2;
  assert.equal(hitKart(k), false);
  assert.equal(k.spin, 0);
});

test('Magnet follows the road: round every corner of Gearworks, a kart steering a little short never hits the wall', () => {
  // The old Magnet aimed straight at the kart 70 m ahead: through the inside wall once it had turned (73 wall ticks here).
  const t = buildTrack(gearworks), L = t.length;
  let walls = 0;
  for (let s0 = 0; s0 < L; s0 += 25) {
    const r = new Race(t, [{ seat: 1, vehicle: 'buggy' }, { seat: 2, vehicle: 'buggy' }], 3);
    for (let i = 0; i < COUNTDOWN; i++) r.step([]);
    Object.assign(r.racers[0].k, spawnKart(t, s0, 0)); Object.assign(r.racers[1].k, spawnKart(t, (s0 + 70) % L, 0));
    r.racers[0].lap = 1; r.racers[1].lap = s0 + 70 >= L ? 2 : 1;
    r.racers.forEach((x) => (x.k.speed = 30));
    give(r, 0, 'magnet');
    for (let n = 0; n < 120; n++) {
      const a: Input = autopilot(r.racers[0].k, t, VEHICLES.buggy);
      r.step([{ ...a, steer: a.steer * 0.6, item: n === 0 }, autopilot(r.racers[1].k, t, VEHICLES.buggy)]);
      if (r.racers[0].k.walled) walls++;
    }
  }
  assert.equal(walls, 0);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { HIT_SPIN, fire } from '../src/sim/items.ts';
import { SteerFilter } from '../src/sim/input.ts';
import { NEUTRAL, spawnKart, stepKart } from '../src/sim/kart.ts';
import { COUNTDOWN, Race } from '../src/sim/race.ts';
import { VEHICLES } from '../src/sim/vehicles.ts';
import { straightTrack } from './helpers.ts';

const v = VEHICLES.buggy;

test('off-road, holding gas never slows you faster than coasting', () => {
  const run = (gas: boolean) => {
    const t = straightTrack(), k = spawnKart(t, 200, t.halfWidth + 3);
    k.speed = 28;
    for (let i = 0; i < 30; i++) stepKart(k, { ...NEUTRAL, gas }, v, t);
    return k.speed;
  };
  assert.ok(run(true) >= run(false));
});

test('a spin-out ends facing (almost) the way you were going', () => {
  const t = straightTrack(), k = spawnKart(t, 300, 0), h0 = k.heading;
  k.speed = 5; k.spin = HIT_SPIN;
  for (let i = 0; i < 80; i++) stepKart(k, NEUTRAL, v, t);
  const d = Math.atan2(Math.sin(k.heading - h0), Math.cos(k.heading - h0));
  assert.ok(Math.abs(d) < 0.1, `off by ${(d * 180 / Math.PI).toFixed(0)}°`);
});

function twoOnStraight() {
  const r = new Race(straightTrack(), [{ seat: 1, vehicle: 'buggy' }, { seat: 2, vehicle: 'buggy' }], 2);
  for (let i = 0; i < COUNTDOWN; i++) r.step([]);
  return r;
}

test('a kart on its lap of honour breaks no capsules and shoves nobody', () => {
  const r = twoOnStraight(), [a, b] = r.racers;
  a.finish = 1;
  Object.assign(a.k, spawnKart(r.track, 300, 0)); Object.assign(b.k, spawnKart(r.track, 500, 0));
  r.boxes = [{ x: a.k.x, z: a.k.z, y: a.k.y + 1, hidden: 0 }];
  r.step([NEUTRAL, NEUTRAL]);
  assert.equal(r.boxes[0].hidden, 0, 'capsule left for the racers');
  Object.assign(b.k, spawnKart(r.track, 300, 0.5));
  const b0 = { x: b.k.x, z: b.k.z };
  r.boxes = [];
  r.step([NEUTRAL, NEUTRAL]);
  assert.ok(Math.hypot(b.k.x - b0.x, b.k.z - b0.z) < 0.2, 'not shoved');
});

test('two karts crossing the line on the same tick: the one further over it is ahead', () => {
  const r = twoOnStraight(), [a, b] = r.racers;
  a.finish = b.finish = 900; a.lap = b.lap = 3; a.k.s = 2; b.k.s = 5;
  assert.deepEqual(r.standings().map((x) => x.seat), [2, 1]);
});

test('grinding along a wall makes one wall event, not one per tick', () => {
  const r = twoOnStraight(), k = r.racers[0].k;
  Object.assign(k, spawnKart(r.track, 300, r.track.wall - 0.2));
  let walls = 0;
  for (let i = 0; i < 40; i++) {
    k.speed = 25; k.heading = Math.atan2(-1, 0.3); // driving into the right wall
    r.step([{ ...NEUTRAL, gas: true, steer: 1 }, NEUTRAL]);
    walls += r.events.filter((e) => e.t === 'wall').length;
  }
  assert.ok(walls >= 1 && walls <= 2, `${walls} wall events`);
});

test('a mine dropped while facing a wall lands on the track side', () => {
  const t = straightTrack(), k = spawnKart(t, 300, t.wall - 0.3);
  k.heading = Math.atan2(1, 0); // facing straight across, left: behind is outside the right wall
  const s = fire('mine', k, 0, false, t)!;
  assert.ok(Math.abs(t.project(s.x, s.z).lateral) <= t.wall + 1e-6);
});

test('a NaN from the phone does not poison steering', () => {
  const f = new SteerFilter();
  assert.ok(Number.isFinite(f.next(Number.NaN)));
  let x = 0;
  for (let i = 0; i < 30; i++) x = f.next(0.5);
  assert.ok(x > 0.4);
});

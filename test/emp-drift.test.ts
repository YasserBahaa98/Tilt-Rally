// Quick spec design/quick-specs/emp-and-drift-control-tweak-2026-12-09.md: a wider, visible EMP and a steadier drift.
import assert from 'node:assert/strict';
import test from 'node:test';
import { EMP_RADIUS, EMP_SLOW } from '../src/sim/items.ts';
import { DT, NEUTRAL, spawnKart, stepKart, type Input } from '../src/sim/kart.ts';
import { COUNTDOWN, Race } from '../src/sim/race.ts';
import { VEHICLES } from '../src/sim/vehicles.ts';
import { straightTrack } from './helpers.ts';

/** Buggies on the straight at the given distances, countdown done; seat 1 holds an EMP and fires it. */
function empAt(...s: number[]) {
  const r = new Race(straightTrack(), s.map((_, i) => ({ seat: i + 1, vehicle: 'buggy' as const })), 3);
  for (let i = 0; i < COUNTDOWN; i++) r.step([]);
  s.forEach((d, i) => Object.assign(r.racers[i].k, spawnKart(r.track, d, 0)));
  r.racers[0].item = { kind: 'emp', uses: 1 }; r.racers[0].itemIn = 0; r.racers[0].itemHeld = false;
  return r;
}
const fire = (r: Race) => r.step(r.racers.map((_, j) => (j === 0 ? { ...NEUTRAL, item: true } : NEUTRAL)));

test('EMP: a rival at 25 m is slowed 2.5 s and loses its boost; one at 35 m is untouched', () => {
  const r = empAt(300, 325, 335);
  r.racers[1].k.boost = 1; r.racers[2].k.boost = 1;
  fire(r);
  const [, near, far] = r.racers.map((x) => x.k);
  assert.equal(EMP_RADIUS, 30);
  assert.ok(near.slow > EMP_SLOW - 2 * DT && near.slow <= EMP_SLOW, `slow ${near.slow}`);
  assert.equal(near.boost, 0);
  assert.equal(far.slow, 0);
  assert.ok(far.boost > 0, 'boost kept');
});

test('EMP: with nobody in reach, the emp event is still emitted', () => {
  const r = empAt(300, 400);
  fire(r);
  assert.deepEqual(r.events.filter((e) => e.t === 'emp'), [{ t: 'emp', seat: 1 }]);
  assert.equal(r.racers[1].k.slow, 0);
});

const v = VEHICLES.buggy;
/** Yaw rate (rad/s) of one tick of a drift at top speed, full ease, with the given steer (+ = into the drift). One tick: steering out hard soon ends a drift (counter-steer exit). */
function yawRate(steer: number, veh = v) {
  const t = straightTrack(), k = spawnKart(t, 300, 0);
  k.driftDir = 1; k.driftCharge = 1; k.speed = veh.top;
  const h = k.heading;
  stepKart(k, { ...NEUTRAL, gas: true, drift: true, steer }, veh, t);
  return Math.abs(k.heading - h) / DT;
}

// Quick spec design/quick-specs/steering-led-drift-2026-12-11.md: Moto's drift is no sharper than the others.
test('Moto: a full-in drift turns within 10% of the Buggy', () => {
  const moto = yawRate(1, VEHICLES.moto), buggy = yawRate(1);
  assert.ok(Math.abs(moto / buggy - 1) <= 0.1, `moto ${moto.toFixed(2)} vs buggy ${buggy.toFixed(2)}`);
});

test('drift at top speed: level turns gently (0.25-0.35 of full-in: steering sets the angle), steering out opens it (<= 0.15; <= 0.1 at the deepest tilt that keeps the drift)', () => {
  const full = yawRate(1);
  assert.ok(yawRate(0) >= 0.25 * full && yawRate(0) <= 0.35 * full, `level ${yawRate(0).toFixed(2)} vs in ${full.toFixed(2)}`);
  assert.ok(yawRate(-1) <= 0.15 * full, `out ${yawRate(-1).toFixed(2)} vs in ${full.toFixed(2)}`);
  assert.ok(yawRate(-0.6) <= 0.1 * full, `out 0.6 ${yawRate(-0.6).toFixed(2)} vs in ${full.toFixed(2)}`);
});

test('drift at top speed: the sideways slide settles at no more than 5% of speed', () => {
  const t = straightTrack(), k = spawnKart(t, 300, 0);
  k.driftDir = 1; k.driftCharge = 1;
  for (let i = 0; i < 150; i++) { k.speed = v.top; stepKart(k, { ...NEUTRAL, gas: true, drift: true, steer: 0 }, v, t); k.heading = 0; }
  assert.ok(Math.abs(k.slip) <= 0.05 * v.top + 1e-6, `slip ${k.slip.toFixed(2)} of ${v.top}`);
  assert.ok(Math.abs(k.slip) > 0.01 * v.top, 'still slides');
});

test('drift: steering into the drift tucks the slide in tighter than level', () => {
  const settle = (steer: number) => {
    const t = straightTrack(), k = spawnKart(t, 300, 0);
    k.driftDir = 1; k.driftCharge = 1;
    for (let i = 0; i < 150; i++) { k.speed = v.top; k.counter = 0; stepKart(k, { ...NEUTRAL, gas: true, drift: true, steer }, v, t); k.heading = 0; }
    return Math.abs(k.slip);
  };
  assert.ok(settle(1) < settle(0), `in ${settle(1).toFixed(2)} vs level ${settle(0).toFixed(2)}`);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { CUP_POINTS, addRace, cupOrder } from '../src/cup.ts';
import { applyAssist, autopilot } from '../src/sim/input.ts';
import { NEUTRAL, spawnKart, stepKart } from '../src/sim/kart.ts';
import { buildTrack } from '../src/sim/track.ts';
import { VEHICLES } from '../src/sim/vehicles.ts';
import { coast } from '../src/tracks/coast.ts';
import { straightTrack } from './helpers.ts';

test('cup points: 10, 8, 6, 4, 2, 1 by finishing place, summed over races', () => {
  assert.deepEqual(CUP_POINTS, [10, 8, 6, 4, 2, 1]);
  let t = addRace({}, [3, 1, 2]);
  t = addRace(t, [1, 2, 3]);
  assert.deepEqual(t, { 1: 18, 2: 14, 3: 16 });
});

test('cup order: most points first; a tie goes to the better last race', () => {
  assert.deepEqual(cupOrder({ 1: 18, 2: 14, 3: 16 }, [1, 2, 3]), [1, 3, 2]);
  assert.deepEqual(cupOrder({ 1: 16, 2: 16 }, [2, 1]), [2, 1]);
});

test('assist steers you back off a wall you are heading into', () => {
  const t = straightTrack(), v = VEHICLES.buggy;
  const k = spawnKart(t, 300, 4.5); // well right of centre
  k.speed = 20;
  k.heading -= 0.3; // turning further right, toward the wall
  const out = applyAssist({ ...NEUTRAL, gas: true, steer: 0 }, k, t, v);
  assert.ok(out.steer < -0.2, `steer ${out.steer}`);
});

test('assist never fights a player steering away from the wall', () => {
  const t = straightTrack(), v = VEHICLES.buggy;
  const k = spawnKart(t, 300, 4.5);
  k.speed = 20;
  assert.equal(applyAssist({ ...NEUTRAL, gas: true, steer: -1 }, k, t, v).steer, -1);
});

test('assist cannot win on pace: an assisted autopilot lap is slower', () => {
  const t = buildTrack(coast), v = VEHICLES.buggy;
  const lap = (assisted: boolean) => {
    const k = spawnKart(t, 0, 0);
    let dist = 0, prev = k.s;
    for (let i = 0; i < 60 * 200; i++) {
      const raw = autopilot(k, t);
      stepKart(k, assisted ? applyAssist(raw, k, t, v) : raw, v, t);
      let d = k.s - prev;
      if (d < -t.length / 2) d += t.length;
      dist += d; prev = k.s;
      if (dist >= t.length) return i;
    }
    return Infinity;
  };
  assert.ok(lap(true) > lap(false));
});

test('assist never takes away a boost (nitro, mini-turbo, pads still work)', () => {
  const t = straightTrack(), v = VEHICLES.buggy;
  const run = (boost: boolean) => {
    const k = spawnKart(t, 200, 0);
    k.speed = v.top; if (boost) k.boost = 1.2;
    for (let i = 0; i < 72; i++) stepKart(k, applyAssist({ ...NEUTRAL, gas: true }, k, t, v), v, t);
    return k.s;
  };
  assert.ok(run(true) > run(false) + 2);
});

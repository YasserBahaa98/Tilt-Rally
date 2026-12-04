import { test } from 'node:test';
import assert from 'node:assert/strict';
import { autopilot, NEUTRAL, type Input } from '../src/sim/input.ts';
import { spawnKart } from '../src/sim/kart.ts';
import { COUNTDOWN, Race, type RaceEvent } from '../src/sim/race.ts';
import { circleTrack } from './helpers.ts';

const two = () => [{ seat: 1, vehicle: 'buggy' as const }, { seat: 2, vehicle: 'hotrod' as const }];
const auto = (r: Race): Input[] => r.racers.map((x) => autopilot(x.k, r.track));
const toGo = (r: Race) => { for (let i = 0; i < COUNTDOWN; i++) r.step([]); };

test('countdown: nobody moves, then GO fires exactly once', () => {
  const r = new Race(circleTrack(), two(), 1);
  const start = r.racers.map((x) => [x.k.x, x.k.z]);
  let gos = 0;
  for (let i = 0; i < COUNTDOWN + 10; i++) {
    r.step(r.racers.map(() => ({ ...NEUTRAL, gas: true })));
    gos += r.events.filter((e) => e.t === 'go').length;
    if (r.tick < COUNTDOWN) assert.deepEqual(r.racers.map((x) => [x.k.x, x.k.z]), start);
  }
  assert.equal(gos, 1);
  assert.equal(r.tick, COUNTDOWN + 10);
  assert.ok(r.racers[0].k.speed > 0);
});

test('autopilot racers finish 3 laps and finish events come in place order', () => {
  const r = new Race(circleTrack(), two(), 2);
  const finishes: RaceEvent[] = [];
  for (let i = 0; i < 60 * 120 && r.phase !== 'done'; i++) {
    r.step(auto(r));
    finishes.push(...r.events.filter((e) => e.t === 'finish'));
  }
  assert.equal(r.phase, 'done');
  assert.deepEqual(finishes.map((e) => (e as { place: number }).place), [1, 2]);
  assert.ok(r.racers.every((x) => x.lap === 3 && x.finish !== null));
  assert.deepEqual(r.standings().map((x) => x.place), [1, 2]);
});

test('reversing over the start line and driving forward again is no free lap', () => {
  const r = new Race(circleTrack(), two(), 3);
  toGo(r);
  const me = r.racers[0];
  Object.assign(me.k, spawnKart(r.track, 4, 0));
  me.lap = 0;
  me.lapMax = 4;
  for (let i = 0; i < 90; i++) r.step([{ ...NEUTRAL, brake: true }]); // reverse back over the line
  assert.ok(me.k.s > r.track.length * 0.9, `reversed to ${me.k.s}`);
  for (let i = 0; i < 150; i++) r.step([{ ...NEUTRAL, gas: true, steer: 0 }]);
  assert.ok(me.k.s > 2 && me.k.s < r.track.length * 0.5, `forward to ${me.k.s}`);
  assert.equal(me.lap, 0);
});

test('a dropped phone (undefined input) never breaks the race; that kart coasts', () => {
  const r = new Race(circleTrack(), two(), 4);
  let prev = Infinity;
  for (let i = 0; i < 600; i++) {
    r.step([autopilot(r.racers[0].k, r.track), undefined]);
    if (r.tick > COUNTDOWN) { assert.ok(r.racers[1].k.speed <= prev + 1e-9); prev = r.racers[1].k.speed; }
  }
});

test('bumps: karts never overlap, the heavier one moves less', () => {
  const r = new Race(circleTrack(), two(), 5);
  toGo(r);
  const [a, b] = r.racers; // buggy (1.0) and hot rod (1.1)
  Object.assign(a.k, spawnKart(r.track, 100, 0));
  Object.assign(b.k, spawnKart(r.track, 100, 0.2));
  const a0 = { x: a.k.x, z: a.k.z }, b0 = { x: b.k.x, z: b.k.z };
  r.step([NEUTRAL, NEUTRAL]);
  assert.ok(Math.hypot(a.k.x - b.k.x, a.k.z - b.k.z) >= 1.79);
  assert.ok(Math.hypot(b.k.x - b0.x, b.k.z - b0.z) < Math.hypot(a.k.x - a0.x, a.k.z - a0.z));
});

test('same seed + same inputs = same race (needed for online play and tests)', () => {
  const run = () => {
    const r = new Race(circleTrack(), two(), 42);
    for (let i = 0; i < 1200; i++) {
      const inp = auto(r);
      inp[0] = { ...inp[0], item: i % 40 < 2 }; // fire items now and then
      r.step(inp);
    }
    return JSON.stringify(r.racers);
  };
  assert.equal(run(), run());
});

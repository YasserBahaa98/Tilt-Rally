import { test } from 'node:test';
import assert from 'node:assert/strict';
import { autopilot, NEUTRAL, type Input } from '../src/sim/input.ts';
import { spawnKart } from '../src/sim/kart.ts';
import { COUNTDOWN, ROULETTE, Race, type RaceEvent } from '../src/sim/race.ts';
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

test('a respawn after driving the shoulder over the line gives no free lap', async () => {
  const { buildTrack } = await import('../src/sim/track.ts');
  const { coast } = await import('../src/tracks/coast.ts');
  const t = buildTrack(coast);
  const r = new Race(t, [{ seat: 1, vehicle: 'buggy' }], 6);
  toGo(r);
  const me = r.racers[0];
  Object.assign(me.k, spawnKart(t, t.length * 0.8, t.halfWidth + 3), { speed: 25 }); // on the shoulder
  me.lap = 0;
  let guard = 0;
  while (me.k.s > t.length * 0.5 || me.k.s < 0.15 * t.length) { // over the line to 0.15L, staying on the shoulder
    if (guard++ > 4000) break;
    const p = t.at(me.k.s + 10), l = t.halfWidth + 3;
    const want = Math.atan2(p.x - p.tz * l - me.k.x, p.z + p.tx * l - me.k.z);
    const diff = Math.atan2(Math.sin(want - me.k.heading), Math.cos(want - me.k.heading));
    r.step([{ ...NEUTRAL, gas: true, steer: Math.max(-1, Math.min(1, -diff * 2)) }]);
  }
  assert.equal(me.lap, 1, 'one real lap');
  me.k.x = 1e4; // force a respawn
  r.step([NEUTRAL]);
  // Drive on until we're past 0.3L again, crossing the line if the respawn put us behind it.
  let prevS = me.k.s, crossed = me.k.s < 0.3 * t.length;
  for (let i = 0; i < 60 * 60 && !(crossed && me.k.s >= 0.3 * t.length); i++) {
    r.step([autopilot(me.k, t)]);
    if (me.k.s < prevS - t.length / 2) crossed = true;
    prevS = me.k.s;
  }
  assert.ok(crossed && me.k.s >= 0.3 * t.length, `ended at ${me.k.s}`);
  assert.equal(me.lap, 1, 'no free lap after the respawn');
});

test('a phone dropping mid-drift: that kart never speeds up afterwards', () => {
  const r = new Race(circleTrack(), two(), 8);
  toGo(r);
  for (let i = 0; i < 120; i++) r.step(auto(r));
  for (let i = 0; i < 90; i++) { const a = auto(r); r.step([a[0], { ...a[1], drift: true, steer: a[1].steer || 0.5 }]); }
  const s0 = r.racers[1].k.speed;
  let max = 0;
  for (let i = 0; i < 120; i++) { r.step([auto(r)[0], undefined]); max = Math.max(max, r.racers[1].k.speed); }
  assert.ok(max <= s0 + 1e-9, `surged ${s0} -> ${max}`);
});

test('item roulette: a fresh item spins for 1 s; pressing Item meanwhile does nothing and keeps it', () => {
  const r = new Race(circleTrack(), two(), 9);
  toGo(r);
  const k = r.racers[0].k;
  r.boxes = [{ x: k.x, z: k.z, y: k.y + 1, hidden: 0 }];
  r.step([NEUTRAL, NEUTRAL]);
  assert.ok(r.events.some((e) => e.t === 'pickup'));
  assert.equal(r.racers[0].itemIn, ROULETTE);
  const held = r.racers[0].item;
  const press = { ...NEUTRAL, item: true };
  for (let i = 0; i < 20; i++) { r.step([i === 10 ? press : NEUTRAL, NEUTRAL]); assert.ok(!r.events.some((e) => e.t === 'fire')); }
  assert.deepEqual(r.racers[0].item, held, 'still holding it');
  for (let i = 0; i < ROULETTE; i++) r.step([NEUTRAL, NEUTRAL]);
  assert.equal(r.racers[0].itemIn, 0);
  r.step([press, NEUTRAL]);
  assert.ok(r.events.some((e) => e.t === 'fire' && e.seat === 1));
});

test('a race can be set to 1 lap: everyone finishes after one lap', () => {
  const r = new Race(circleTrack(), two(), 4, 1);
  assert.equal(r.laps, 1);
  for (let i = 0; i < 60 * 60 && r.phase !== 'done'; i++) r.step(auto(r));
  assert.equal(r.phase, 'done');
  assert.ok(r.racers.every((x) => x.lap === 1 && x.finish !== null));
});

test('a Brick shoves a Zip: in a bump the Zip moves further', () => {
  const r = new Race(circleTrack(), [{ seat: 1, vehicle: 'brick' }, { seat: 2, vehicle: 'zip' }], 5);
  const [a, b] = r.racers.map((x) => x.k);
  b.x = a.x + 0.5; b.z = a.z; b.lateral = a.lateral;
  const a0 = { x: a.x, z: a.z }, b0 = { x: b.x, z: b.z };
  toGo(r);
  (r as unknown as { bump(): void }).bump();
  assert.ok(Math.hypot(b.x - b0.x, b.z - b0.z) > 1.5 * Math.hypot(a.x - a0.x, a.z - a0.z));
});

test('a drift release announces its boost tier (sound, phone ping, flame, drift award)', () => {
  const r = new Race(circleTrack(), two(), 1);
  toGo(r);
  const k = r.racers[0].k;
  k.speed = 25; k.driftDir = 1; k.driftCharge = 99; // tier 3 charged
  r.step(r.racers.map(() => ({ ...NEUTRAL, gas: true }))); // drift not held: released
  const b = r.events.find((e) => e.t === 'boost');
  assert.ok(b && b.t === 'boost' && b.seat === 1 && b.tier === 3, JSON.stringify(r.events));
});

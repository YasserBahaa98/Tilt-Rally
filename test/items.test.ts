import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HIT_SPIN, ODDS, bucket, fire, placeBoxes, rollItem, stepShots, type Shot } from '../src/sim/items.ts';
import { spawnKart } from '../src/sim/kart.ts';
import { makeRng } from '../src/sim/rng.ts';
import { buildTrack } from '../src/sim/track.ts';
import { coast } from '../src/tracks/coast.ts';
import { straightTrack } from './helpers.ts';

test('bucket: leader is front, last third is back, solo is mid', () => {
  assert.equal(bucket(1, 6), 'front');
  assert.equal(bucket(6, 6), 'back');
  assert.equal(bucket(5, 6), 'back');
  assert.equal(bucket(3, 6), 'mid');
  assert.equal(bucket(1, 1), 'mid');
});

test('rollItem follows the odds for the back of the pack, and is seeded', () => {
  const rng = makeRng(7);
  let nitro = 0;
  for (let i = 0; i < 10_000; i++) if (rollItem(6, 6, rng).kind === 'nitro') nitro++;
  const want = (ODDS.back.nitro ?? 0) / Object.values(ODDS.back).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(nitro / 10_000 - want) < 0.03, `nitro share ${nitro / 10_000}, want ${want}`);
  const a = makeRng(9), b = makeRng(9);
  for (let i = 0; i < 20; i++) assert.deepEqual(rollItem(3, 6, a), rollItem(3, 6, b));
});

test('last place gets nitro x3', () => {
  const rng = makeRng(1);
  for (let i = 0; i < 200; i++) {
    const it = rollItem(6, 6, rng);
    if (it.kind === 'nitro') return assert.equal(it.uses, 3);
  }
  assert.fail('no nitro rolled');
});

test('Sunset has 3 rows of 5 item cubes', () => {
  assert.equal(placeBoxes(buildTrack(coast)).length, 15);
});

test('an orb hits the kart ahead within 1 s', () => {
  const t = straightTrack();
  const me = spawnKart(t, 200, 0), them = spawnKart(t, 210, 0);
  them.speed = 10;
  const shots: Shot[] = [];
  const s = fire('orb', me, 0, false, t);
  assert.ok(s);
  shots.push(s);
  let hit: ReturnType<typeof stepShots> = [];
  for (let i = 0; i < 60 && !hit.length; i++) hit = stepShots(shots, [me, them], t);
  assert.deepEqual(hit, [{ hit: 1, by: 0, kind: 'orb', block: false }]);
  assert.equal(them.spin, HIT_SPIN);
  assert.ok(them.speed < 10 * 0.5);
  assert.equal(shots.length, 0);
});

test('an orb fired at a wall bounces and stays on the track', () => {
  const t = straightTrack();
  const me = spawnKart(t, 300, 0);
  me.heading -= Math.PI / 2; // facing the right-hand wall
  const shots = [fire('orb', me, 0, false, t)!];
  for (let i = 0; i < 60; i++) stepShots(shots, [], t); // no karts: a bounced orb would rightly hit its owner
  assert.equal(shots.length, 1);
  const p = t.project(shots[0].x, shots[0].z);
  assert.ok(Math.abs(p.lateral) <= t.wall, `lateral ${p.lateral}`);
});

test('a mine is harmless for 30 ticks, then hits anyone (owner too)', () => {
  const t = straightTrack();
  const me = spawnKart(t, 300, 0);
  const shots = [fire('mine', me, 0, false, t)!];
  me.x = shots[0].x; me.z = shots[0].z; // sit right on it
  for (let i = 0; i < 29; i++) assert.deepEqual(stepShots(shots, [me], t), []);
  let hit: ReturnType<typeof stepShots> = [];
  for (let i = 0; i < 3 && !hit.length; i++) hit = stepShots(shots, [me], t);
  assert.deepEqual(hit, [{ hit: 0, by: 0, kind: 'mine', block: false }]);
});

test('nitro boosts and leaves nothing on the track', () => {
  const t = straightTrack();
  const me = spawnKart(t, 300, 0);
  assert.equal(fire('nitro', me, 0, false, t), null);
  assert.ok(me.boost >= 1.2);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { NEUTRAL, spawnKart, stepKart, type Input } from '../src/sim/kart.ts';
import { VEHICLES } from '../src/sim/vehicles.ts';
import { straightTrack } from './helpers.ts';

const v = VEHICLES.buggy;
const gas: Input = { ...NEUTRAL, gas: true };
/** A straight track with one zone from s0 to s1 metres. */
function withZone(kind: 'boost' | 'ice' | 'belt' | 'lava', s0: number, s1: number, lat?: [number, number]) {
  const t = straightTrack();
  t.def.zones = [{ kind, from: s0 / t.length, to: s1 / t.length, lat }];
  return t;
}

test('zoneAt finds a zone by distance and lateral position', () => {
  const t = withZone('ice', 200, 300, [-3, 3]);
  assert.equal(t.zoneAt(250, 0), 'ice');
  assert.equal(t.zoneAt(250, 5), null);
  assert.equal(t.zoneAt(350, 0), null);
});

test('a boost pad gives a boost when you drive over it', () => {
  const t = withZone('boost', 150, 154);
  const k = spawnKart(t, 140, 0);
  k.speed = 20;
  let boosted = false;
  for (let i = 0; i < 60; i++) { stepKart(k, gas, v, t); boosted ||= k.boost > 0.5; }
  assert.ok(boosted);
});

test('ice: the same full-lock turn changes heading much less', () => {
  const turn = (iced: boolean) => {
    const t = iced ? withZone('ice', 100, 900) : straightTrack();
    const k = spawnKart(t, 300, 0);
    k.speed = 20;
    const h0 = k.heading;
    for (let i = 0; i < 20; i++) stepKart(k, { ...gas, steer: 1 }, v, t);
    return Math.abs(k.heading - h0);
  };
  assert.ok(turn(true) < turn(false) * 0.6);
});

test('a conveyor belt pushes you along: coasting on it you speed up', () => {
  const t = withZone('belt', 200, 400);
  const k = spawnKart(t, 210, 0);
  k.speed = 10;
  for (let i = 0; i < 60; i++) stepKart(k, NEUTRAL, v, t);
  assert.ok(k.speed > 10);
});

test('landing in lava respawns you before it, never on it', () => {
  const t = withZone('lava', 300, 320);
  const k = spawnKart(t, 250, 0);
  k.speed = 25;
  let respawned = false, last = k.s;
  for (let i = 0; i < 180; i++) {
    stepKart(k, gas, v, t);
    assert.notEqual(t.zoneAt(k.safeS, 0), 'lava', 'safeS never on lava');
    if (k.s < last - 5) respawned = true;
    last = k.s;
  }
  assert.ok(respawned);
});

test('flying over lava is fine: no respawn while airborne', () => {
  const t = withZone('lava', 300, 320);
  const k = spawnKart(t, 305, 0);
  k.air = true; k.y = 5; k.vy = 3; k.speed = 25;
  stepKart(k, gas, v, t);
  assert.ok(k.s > 305);
});

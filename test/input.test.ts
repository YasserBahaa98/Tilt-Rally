import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Player } from 'remote-three';
import { NEUTRAL, SteerFilter, autopilot, fromKeys, fromPlayer } from '../src/sim/input.ts';
import { spawnKart, stepKart } from '../src/sim/kart.ts';
import { VEHICLES } from '../src/sim/vehicles.ts';
import { circleTrack } from './helpers.ts';

const player = (o: Partial<Player>): Player => ({
  slot: 1, id: 'abcdefgh', connected: true, steer: 0, gas: false, brake: false, action: false, drift: false, item: false, camera: false, flick: false,
  quaternion: [0, 0, 0, 1], path: 'direct', rtt: 5, ...o,
});

test('no player, or a disconnected one, gives hands-off input marked lost (the kart coasts; a drift fizzles)', () => {
  assert.deepEqual(fromPlayer(undefined), { ...NEUTRAL, lost: true });
  assert.deepEqual(fromPlayer(player({ connected: false, gas: true, steer: 1 })), { ...NEUTRAL, lost: true });
});

test('phone: Item no longer counts as gas (Gas has its own thumb); Look back is the Action button', () => {
  const i = fromPlayer(player({ item: true, action: true, drift: true, steer: -0.4 }));
  assert.deepEqual(i, { steer: -0.4, gas: false, brake: false, drift: true, item: true, back: true, trick: false });
});

test('phone: a flick is a trick input (the Race turns it into Item on the ground)', () => {
  assert.equal(fromPlayer(player({ flick: true })).trick, true);
  assert.equal(fromPlayer(player({ flick: true })).item, false);
  assert.equal(fromPlayer(player({})).trick, false);
});

test('SteerFilter: small tilts are dead, a full turn arrives within a few ticks', () => {
  assert.equal(new SteerFilter().next(0.03), 0);
  const f = new SteerFilter();
  let v = 0;
  for (let i = 0; i < 3; i++) v = f.next(1);
  assert.ok(v >= 0.6, `3 ticks: ${v}`);
  for (let i = 3; i < 15; i++) v = f.next(1);
  assert.ok(v >= 0.98, `15 ticks: ${v}`);
});

test('SteerFilter: a half tilt steers a little more than half, full tilt never past full lock', () => {
  const f = new SteerFilter(), g = new SteerFilter();
  let h = 0, m = 0;
  for (let i = 0; i < 60; i++) { h = f.next(0.5); m = g.next(1); }
  assert.ok(h > 0.55 && h < 0.57, `half: ${h}`);
  assert.ok(m <= 1 && m > 0.999, `full: ${m}`);
});

test('keyboard sets', () => {
  assert.deepEqual(fromKeys(new Set(['ArrowLeft', 'ArrowUp']), 0), { ...NEUTRAL, steer: -1, gas: true });
  assert.deepEqual(fromKeys(new Set(['KeyD', 'KeyQ', 'KeyE']), 1), { ...NEUTRAL, steer: 1, gas: true, drift: true, item: true }); // Item counts as gas, as on the phone
});

test('autopilot keeps a kart between the walls', () => {
  const t = circleTrack(), k = spawnKart(t, 0, 0);
  for (let i = 0; i < 20 * 60; i++) {
    stepKart(k, autopilot(k, t), VEHICLES.buggy, t);
    assert.ok(Math.abs(k.lateral) < t.wall, `tick ${i}: lateral ${k.lateral}`);
  }
  assert.ok(k.speed > 10, `speed ${k.speed}`);
});

test('autopilot never parks: a stopped kart facing well off the line gets going again', () => {
  const t = circleTrack(), k = spawnKart(t, 50, 0);
  k.heading += 1.5;
  for (let i = 0; i < 5 * 60; i++) stepKart(k, autopilot(k, t), VEHICLES.buggy, t);
  assert.ok(k.speed > 8, `speed ${k.speed}`);
});

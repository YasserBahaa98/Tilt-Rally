import assert from 'node:assert/strict';
import test from 'node:test';
import { FACE_CELL, faceFor } from '../src/render/face.ts';
import { spawnKart, type KartState } from '../src/sim/kart.ts';
import { circleTrack } from './helpers.ts';

const kart = (o: Partial<KartState> = {}): KartState => ({ ...spawnKart(circleTrack(), 0, 0), ...o });

test('a spinning robot is dizzy, even while boosting', () => {
  assert.equal(faceFor(kart({ spin: 0.5, boost: 1 }), false, 1), 'dizzy');
});

test('finishers cheer on the podium, smile otherwise', () => {
  assert.equal(faceFor(kart(), true, 2), 'cheer');
  assert.equal(faceFor(kart(), true, 5), 'happy');
});

test('boost, drift, speed and standing faces', () => {
  assert.equal(faceFor(kart({ boost: 0.5, speed: 25 }), false, 1), 'boost');
  assert.equal(faceFor(kart({ driftDir: 1, speed: 20 }), false, 1), 'smirk');
  assert.equal(faceFor(kart({ speed: 22 }), false, 1), 'focus');
  assert.equal(faceFor(kart({ speed: 0 }), false, 1), 'happy');
});

test('face cells are unique and inside the 4x2 sheet', () => {
  const cells = Object.values(FACE_CELL).map(([c, r]) => `${c},${r}`);
  assert.equal(new Set(cells).size, cells.length);
  for (const [c, r] of Object.values(FACE_CELL)) assert.ok(c >= 0 && c < 4 && r >= 0 && r < 2);
});

test('Power Surge shows static on the screen; a Comet Ride looks boosted; spinning still wins', () => {
  assert.equal(faceFor(kart({ shrink: 2, speed: 20 }), false, 3), 'static');
  assert.equal(faceFor(kart({ comet: 1 }), false, 3), 'boost');
  assert.equal(faceFor(kart({ spin: 0.5, shrink: 2 }), false, 3), 'dizzy');
});

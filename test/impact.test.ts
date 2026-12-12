// v2.1 PR 4: a shield that soaks a hit says so (a `block`), so the game can show it break and the attacker can see it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnKart } from '../src/sim/kart.ts';
import { fire, stepShots } from '../src/sim/items.ts';
import { straightTrack } from './helpers.ts';

test('a shot into a shield is reported as a block, and the shot is used up', () => {
  const t = straightTrack(), a = spawnKart(t, 300, 0), b = spawnKart(t, 330, 0);
  b.shield = 5;
  const mine = fire('mine', a, 0, false, t)!;
  Object.assign(mine, { age: 99, x: b.x, z: b.z, y: b.y });
  const shots = [mine];
  const hits = stepShots(shots, [a, b], t);
  assert.deepEqual(hits, [{ hit: 1, by: 0, kind: 'mine', block: true }]);
  assert.equal(shots.length, 0);
  assert.equal(b.shield, 0);
  assert.equal(b.spin, 0);
});

test('a shot into an unshielded kart is a plain hit', () => {
  const t = straightTrack(), a = spawnKart(t, 300, 0), b = spawnKart(t, 330, 0);
  const mine = fire('mine', a, 0, false, t)!;
  Object.assign(mine, { age: 99, x: b.x, z: b.z, y: b.y });
  assert.deepEqual(stepShots([mine], [a, b], t), [{ hit: 1, by: 0, kind: 'mine', block: false }]);
});

test('a shot passes a shielded kart that cannot be hit anyway (just spun, or back from the lava): no false shield break', () => {
  for (const state of [{ immune: 0.5 }, { guard: 2 }, { spin: 0.4 }]) {
    const t = straightTrack(), a = spawnKart(t, 300, 0), b = spawnKart(t, 330, 0);
    Object.assign(b, { shield: 5 }, state);
    const mine = fire('mine', a, 0, false, t)!;
    Object.assign(mine, { age: 99, x: b.x, z: b.z, y: b.y });
    const shots = [mine];
    assert.deepEqual(stepShots(shots, [a, b], t), [], JSON.stringify(state));
    assert.equal(b.shield, 5);
    assert.equal(shots.length, 1);
  }
});

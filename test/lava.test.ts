import assert from 'node:assert/strict';
import test from 'node:test';
import { hitKart } from '../src/sim/items.ts';
import { GUARD, NEUTRAL, spawnKart, stepKart } from '../src/sim/kart.ts';
import { Race } from '../src/sim/race.ts';
import { buildTrack } from '../src/sim/track.ts';
import { VEHICLES } from '../src/sim/vehicles.ts';
import { gearworks } from '../src/tracks/gearworks.ts';
import { straightTrack } from './helpers.ts';

const v = VEHICLES.buggy, t = buildTrack(gearworks), g = gearworks.gaps![0];

test('fall into the Gearworks pit: back on the far side of it, from a stop, guarded', () => {
  const k = spawnKart(t, g.from * t.length - 12, 0); // past the run-up pad
  k.speed = 15; // far too slow to clear it
  for (let i = 0; i < 400 && k.guard === 0; i++) stepKart(k, NEUTRAL, v, t);
  assert.equal(k.guard, GUARD, 'guarded after the fall');
  assert.ok(k.s > g.to * t.length && k.s < g.to * t.length + 20, `put down past the pit (s ${k.s.toFixed(1)})`);
  assert.equal(k.speed, 0);
  assert.equal(k.route, 0);
});

test('while guarded: half the acceleration', () => {
  const run = (guard: number) => { const tr = straightTrack(), k = spawnKart(tr, 300, 0); k.guard = guard; for (let i = 0; i < 60; i++) stepKart(k, { ...NEUTRAL, gas: true }, v, tr); return k.speed; };
  const slow = run(GUARD), normal = run(0);
  assert.ok(slow < normal * 0.65 && slow > normal * 0.35, `${slow.toFixed(1)} vs ${normal.toFixed(1)} m/s`);
});

test('while guarded: shots, Power Surge and hazards do nothing (and a shield is kept)', () => {
  const k = spawnKart(straightTrack(), 300, 0);
  k.guard = GUARD; k.shield = 5;
  assert.equal(hitKart(k), false);
  assert.equal(k.spin, 0);
  assert.equal(k.shield, 5, 'shield not used up');
  const race = new Race(straightTrack(), [{ seat: 1, vehicle: 'buggy' }, { seat: 2, vehicle: 'buggy' }], 3);
  race.phase = 'racing';
  race.racers[1].k.guard = GUARD;
  race.racers[0].item = { kind: 'surge', uses: 1 };
  race.step([{ ...NEUTRAL, item: true }, NEUTRAL]);
  assert.equal(race.racers[1].k.shrink, 0, 'Surge missed the guarded kart');
});

test('the guard wears off after 3 s', () => {
  const tr = straightTrack(), k = spawnKart(tr, 300, 0);
  k.guard = GUARD;
  for (let i = 0; i < 181; i++) stepKart(k, NEUTRAL, v, tr);
  assert.equal(k.guard, 0);
});

test('while guarded: shots and mines pass through, still there for everyone else', async () => {
  const { stepShots } = await import('../src/sim/items.ts');
  const tr = straightTrack(), k = spawnKart(tr, 300, 0);
  k.guard = GUARD;
  const shots = [{ kind: 'mine' as const, owner: 5, x: k.x, z: k.z, y: k.y, dx: 0, dz: 0, age: 100, i: k.i, target: -1, route: 0 }];
  stepShots(shots, [k], tr);
  assert.equal(shots.length, 1, 'mine still on the road');
});

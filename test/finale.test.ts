// Owner pick 2026-12-11: the final-lap finale (spec finale-awards-phone-engine-2026-12-11.md). Render only.
import assert from 'node:assert/strict';
import test from 'node:test';
import { bombSpot, finaleOn } from '../src/render/world/finale.ts';
import { Race } from '../src/sim/race.ts';
import { buildTrack } from '../src/sim/track.ts';
import { gearworks } from '../src/tracks/gearworks.ts';

test('lava bombs always land past the wall, never on the road', () => {
  const t = buildTrack(gearworks);
  for (let s = 0; s < t.length; s += 3) for (const side of [-1, 1]) for (const [u, v] of [[0, 0], [1, 1], [0.5, 0.3]]) {
    const b = bombSpot(t, s, 30, side, u, v);
    assert.ok(Math.abs(b.lateral) >= t.wallAt(b.s) + 1.5 - 1e-9, `s ${s}`);
  }
});

test('the finale starts when the leader starts the final lap, not before, and never in a 1-lap race', () => {
  const race = new Race(buildTrack(gearworks), [{ seat: 1, vehicle: 'buggy' }, { seat: 2, vehicle: 'buggy' }], 3, 3);
  assert.equal(finaleOn(race), false);
  race.phase = 'racing';
  race.racers[0].lap = 1;
  assert.equal(finaleOn(race), false);
  race.racers[1].lap = 2;
  assert.equal(finaleOn(race), true);
  assert.equal(finaleOn(null), false);
  const one = new Race(buildTrack(gearworks), [{ seat: 1, vehicle: 'buggy' }], 3, 1);
  one.phase = 'racing';
  assert.equal(finaleOn(one), false);
});

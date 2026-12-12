// Owner, 2026-12-11 (quick spec items-comet-magnet-emp-2026-12-11.md, revision 3): a boost drives you on without Gas.
import assert from 'node:assert/strict';
import test from 'node:test';
import { DT, NEUTRAL, spawnKart, stepKart } from '../src/sim/kart.ts';
import { VEHICLES } from '../src/sim/vehicles.ts';
import { straightTrack } from './helpers.ts';

const v = VEHICLES.buggy;
const run = (input: typeof NEUTRAL, boost: number) => {
  const t = straightTrack(), k = spawnKart(t, 300, 0);
  k.speed = 20; k.boost = boost;
  for (let i = 0; i < Math.round(1 / DT); i++) stepKart(k, input, v, t);
  return k.speed;
};

test('a boost speeds you up with Gas let go', () => {
  assert.ok(run(NEUTRAL, 1.2) > 30, 'boosting, hands off');
  assert.ok(run(NEUTRAL, 0) < 20, 'no boost, hands off: coasting');
});

test('braking still stops a boost driving you on', () => {
  assert.ok(run({ ...NEUTRAL, brake: true }, 1.2) < 20);
});

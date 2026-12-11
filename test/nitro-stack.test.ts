// Owner, 2026-12-11 (quick spec items-comet-magnet-emp-2026-12-11.md, revision 4): Nitros stack, each extra one adds less.
import assert from 'node:assert/strict';
import test from 'node:test';
import { BOOST_CHAIN_MAX, spawnKart } from '../src/sim/kart.ts';
import { fire } from '../src/sim/items.ts';
import { straightTrack } from './helpers.ts';

const kart = (boost: number) => { const t = straightTrack(), k = spawnKart(t, 300, 0); k.boost = boost; return { t, k }; };

test('first Nitro gives the full 1.2 s', () => {
  const { t, k } = kart(0);
  fire('nitro', k, 0, false, t);
  assert.equal(k.boost, 1.2);
});

test('a Nitro fired while boosting adds 60% of one', () => {
  const { t, k } = kart(0.5);
  fire('nitro', k, 0, false, t);
  assert.ok(Math.abs(k.boost - (0.5 + 0.72)) < 1e-9);
});

test('three at once cap at 2.5 s, not 3.6', () => {
  const { t, k } = kart(0);
  for (let i = 0; i < 3; i++) fire('nitro', k, 0, false, t);
  assert.equal(k.boost, BOOST_CHAIN_MAX);
});

test('a Nitro never shortens a longer boost', () => {
  const { t, k } = kart(3);
  fire('nitro', k, 0, false, t);
  assert.equal(k.boost, 3);
});

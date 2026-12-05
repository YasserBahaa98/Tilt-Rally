import assert from 'node:assert/strict';
import test from 'node:test';
import { VEHICLES, statBars } from '../src/sim/vehicles.ts';

test('garage bars spread across the roster: each stat runs from short to full, and no kart is full on everything', () => {
  const all = Object.values(VEHICLES).map(statBars);
  for (const key of ['speed', 'accel', 'handling', 'weight'] as const) {
    const vals = all.map((b) => b[key]);
    assert.ok(Math.max(...vals) > 0.95 && Math.min(...vals) < 0.4, `${key}: ${vals.map((x) => x.toFixed(2))}`);
    for (const x of vals) assert.ok(x > 0 && x <= 1);
  }
  for (const b of all) assert.ok(Object.values(b).filter((x) => x > 0.85).length <= 2, JSON.stringify(b));
});

test('the karts really differ: top speed, acceleration and turning each spread by a clear margin', () => {
  const v = Object.values(VEHICLES), spread = (f: (x: typeof v[0]) => number) => Math.max(...v.map(f)) / Math.min(...v.map(f));
  assert.ok(spread((x) => x.top) >= 1.12, 'top speed');
  assert.ok(spread((x) => x.accel) >= 2, 'acceleration');
  assert.ok(spread((x) => x.turn) >= 1.5, 'turning');
});

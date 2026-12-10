import assert from 'node:assert/strict';
import test from 'node:test';
import { autopilot } from '../src/sim/input.ts';
import { DT, spawnKart, stepKart } from '../src/sim/kart.ts';
import { updateGates } from '../src/sim/race.ts';
import { buildTrack } from '../src/sim/track.ts';
import { COURSES } from '../src/tracks/index.ts';
import { VEHICLES } from '../src/sim/vehicles.ts';

// v2.3 boost gates, on the Battery Service alley (branch 0): design/quick-specs/charge-lane-boost-gate-2026-12-10.md
const v = VEHICLES.buggy, def = COURSES.find((c) => c.id === 'battery')!.def!;
const run = (boost: boolean) => {
  const t = buildTrack(def), [m0] = t.mouth(0), k = spawnKart(t, m0 - 40, 0);
  k.speed = 28;
  let route = 0, back = 0;
  for (let i = 0; i < 60 * 8; i++) {
    if (boost && Math.abs(k.s - (m0 - 20)) < 0.6) k.boost = 1;
    const s0 = k.s;
    updateGates(t, [k], DT);
    stepKart(k, autopilot(k, t, v, 1), v, t);
    if (k.s < s0 - 5) back++;
    route = Math.max(route, k.route);
  }
  return { route, back, t };
};

test('gates: without a boost the shutter stays shut, you stay on the main road, never sent back', () => {
  const r = run(false);
  assert.equal(r.route, 0);
  assert.equal(r.back, 0);
});

test('gates: even steering hard at a shut one, you are held on the main road at its edge', () => {
  const t = buildTrack(def), [m0, m1] = t.mouth(0), k = spawnKart(t, (m0 + m1) / 2, 0);
  k.speed = 25; k.heading -= 0.5; // towards the alley (it is on the left)
  for (let i = 0; i < 90; i++) { const s0 = k.s; stepKart(k, { steer: -1, gas: true, brake: false, drift: false, item: false, back: false, trick: false }, v, t); assert.ok(k.s >= s0 - 5); }
  assert.equal(k.route, 0);
});

test('gates: a boost carried into the mouth opens it and you take the alley', () => {
  const r = run(true);
  assert.equal(r.route, 1);
  assert.equal(r.back, 0);
});

test('gates: opened, it stays open for exactly its time (for the kart behind), then shuts', () => {
  const t = buildTrack(def), [m0] = t.mouth(0), k = spawnKart(t, m0 + 2, 0), open = def.branches![0].gate!.open;
  k.boost = 1;
  updateGates(t, [k], DT);
  assert.equal(t.gates[0], open);
  k.boost = 0;
  let ticks = 0;
  while (t.gates[0] > 0) { updateGates(t, [k], DT); ticks++; }
  assert.ok(Math.abs(ticks - open / DT) <= 1, `${ticks} ticks`);
});

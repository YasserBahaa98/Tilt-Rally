import assert from 'node:assert/strict';
import test from 'node:test';
import { kerbRuns, runsIn } from '../src/render/world/ground.ts';

// A lap is never a whole number of metres: the run that reaches the end of the lap must still be drawn.
test('kerbs: an unbroken side is one run over the whole lap', () => {
  assert.deepEqual(kerbRuns(1180.4, () => false), [[0, 1180.4]]);
});

test('kerbs: a side broken by a branch mouth keeps the run after it, to the end of the lap', () => {
  const runs = kerbRuns(1008.7, (s) => s >= 300 && s < 340);
  assert.deepEqual(runs, [[0, 300], [340, 1008.7]]);
});

test('kerbs: runsIn keeps both ends of a range and drops short runs', () => {
  assert.deepEqual(runsIn([10.5, 60.5], (s) => s < 20 || s > 40), [[10.5, 19.5], [40.5, 60.5]]);
  assert.deepEqual(runsIn([0, 50], (s) => s > 20 && s < 23), []);
});

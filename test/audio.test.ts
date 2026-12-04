import assert from 'node:assert/strict';
import test from 'node:test';
import { AudioEngine } from '../src/audio/engine.ts';
import { makeRaceAudio } from '../src/audio/race-audio.ts';
import { engineParams } from '../src/audio/voices.ts';
import { Race } from '../src/sim/race.ts';
import { circleTrack } from './helpers.ts';

test('engine pitch: 55 Hz idle, 190 Hz at top speed, 25% higher on boost, rising with speed', () => {
  assert.equal(engineParams(0, 28, false, 1).freq, 55);
  assert.equal(engineParams(28, 28, false, 1).freq, 190);
  assert.ok(Math.abs(engineParams(28, 28, true, 1).freq - 190 * 1.25) < 1e-9);
  let last = 0;
  for (let v = 0; v <= 28; v += 1) { const p = engineParams(v, 28, false, 1); assert.ok(p.freq >= last && p.cutoff > 0); last = p.freq; }
});

test('six engines are each quieter than one, so they do not turn to mud', () => {
  assert.ok(engineParams(20, 28, false, 6).gain < engineParams(20, 28, false, 1).gain);
});

test('before the first click there is no audio context and race audio is a silent no-op', () => {
  const a = new AudioEngine();
  assert.equal(a.ctx, null);
  const race = new Race(circleTrack(), [{ seat: 1, vehicle: 'buggy' }], 1);
  const ra = makeRaceAudio(a, 1, () => 0);
  race.step([]);
  assert.doesNotThrow(() => ra.update(race, [{ t: 'go' }, { t: 'pickup', seat: 1 }], 1 / 60));
  assert.doesNotThrow(() => ra.stop());
});

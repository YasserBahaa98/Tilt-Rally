import assert from 'node:assert/strict';
import test from 'node:test';
import { AudioEngine } from '../src/audio/engine.ts';
import { makeRaceAudio } from '../src/audio/race-audio.ts';
import { engineParams } from '../src/audio/voices.ts';
import { Race } from '../src/sim/race.ts';
import { circleTrack } from './helpers.ts';

test('engine is a soft, low purr: under an octave of rise, a small boost lift, a dark filter, quiet', () => {
  const idle = engineParams(0, 28, false, 1), top = engineParams(28, 28, false, 1), boost = engineParams(28, 28, true, 1);
  assert.ok(idle.freq >= 40 && top.freq / idle.freq <= 2, `${idle.freq} -> ${top.freq}`);
  assert.ok(boost.freq / top.freq <= 1.15 && boost.freq > top.freq);
  assert.ok(boost.cutoff <= 1200 && boost.gain <= 0.07, `${boost.cutoff} ${boost.gain}`);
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

test('wind: a soft low rush, not a sandy hiss, and shared out across karts like the engines', async () => {
  const { windParams } = await import('../src/audio/sfx.ts');
  assert.equal(windParams(0.3, 1).gain, 0, 'silent at low speed');
  const one = windParams(1, 1), six = windParams(1, 6);
  assert.ok(one.freq <= 900, `low-passed under 900 Hz at top speed, got ${one.freq}`);
  assert.ok(windParams(1.3, 1).freq <= 900, 'still low on a boost');
  assert.ok(Math.abs(six.gain - one.gain / Math.sqrt(6)) < 1e-9, 'six karts together are no louder than the engines allow');
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { spawnKart } from '../src/sim/kart.ts';
import { PHOTO_AFTER, PHOTO_BEFORE, REPLAY_SPEED, Recorder, replayAt } from '../src/replay.ts';
import { straightTrack } from './helpers.ts';

test('the recorder keeps only the last ticks, and copies the states (later changes do not leak in)', () => {
  const t = straightTrack(), r = new Recorder(10), k = spawnKart(t, 100, 0);
  for (let tick = 1; tick <= 25; tick++) { k.x = tick; r.push(tick, [k]); }
  const all = r.clip(0, 100);
  assert.equal(all.length, 10);
  assert.deepEqual(all.map((f) => f[0].x), [16, 17, 18, 19, 20, 21, 22, 23, 24, 25]);
  k.x = 999;
  assert.equal(r.clip(25, 25)[0][0].x, 25);
  assert.deepEqual(r.clip(20, 22).map((f) => f[0].x), [20, 21, 22]);
});

test('a photo-finish clip fits in the default record, and the replay plays it slowly then ends', () => {
  assert.ok(new Recorder() && PHOTO_BEFORE + 45 + PHOTO_AFTER <= 300);
  const frames = 150, secs = (frames - 1) / 60 / REPLAY_SPEED;
  assert.deepEqual(replayAt(frames, 0), { i: 0, alpha: 0 });
  assert.ok(replayAt(frames, secs - 0.05));
  assert.equal(replayAt(frames, secs + 0.01), null);
  assert.equal(replayAt(1, 0), null);
});

test('a clip taken from the recorder stays as it was while the recorder keeps recording (it reuses its own objects)', () => {
  const t = straightTrack(), r = new Recorder(5), k = spawnKart(t, 100, 0);
  for (let tick = 1; tick <= 5; tick++) { k.x = tick; r.push(tick, [k]); }
  const clip = r.clip(1, 5);
  for (let tick = 6; tick <= 20; tick++) { k.x = tick; r.push(tick, [k]); }
  assert.deepEqual(clip.map((f) => f[0].x), [1, 2, 3, 4, 5]);
  assert.deepEqual(r.clip(0, 100).map((f) => f[0].x), [16, 17, 18, 19, 20]);
});

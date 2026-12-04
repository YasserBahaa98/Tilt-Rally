import assert from 'node:assert/strict';
import test from 'node:test';
import { AudioEngine } from '../src/audio/engine.ts';
import { Music, musicFor } from '../src/audio/music.ts';

test('which track plays where', () => {
  for (const s of ['title', 'garage', 'tracks'] as const) assert.equal(musicFor(s, 'coast'), 'title');
  assert.equal(musicFor('race', 'coast'), 'clockwork-coast');
  assert.equal(musicFor('race', 'battery'), 'battery-boulevard');
  assert.equal(musicFor('results', 'coast'), 'results');
});

test('music before sound is unlocked is a silent no-op', () => {
  const m = new Music(new AudioEngine());
  assert.doesNotThrow(() => { m.play('title'); m.duck(true); m.rate(1.06); });
});

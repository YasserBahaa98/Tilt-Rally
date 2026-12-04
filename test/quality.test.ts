import assert from 'node:assert/strict';
import test from 'node:test';
import { Governor, STEPS } from '../src/render/quality.ts';

const feed = (g: Governor, ms: number, n: number) => { const steps: number[] = []; for (let i = 0; i < n; i++) { const s = g.frame(ms); if (s !== null) steps.push(s); } return steps; };

test('steps run from High at full scale down to the cheapest Low', () => {
  assert.deepEqual(STEPS[0], { quality: 'high', scale: 1, cut: 0 });
  assert.equal(STEPS[STEPS.length - 1].quality, 'low');
  assert.equal(Math.min(...STEPS.map((s) => s.scale)), 0.75);
});

test('a steady 60 fps never steps down', () => {
  assert.deepEqual(feed(new Governor(0, false), 16.7, 2000), []);
  assert.deepEqual(feed(new Governor(0, false), 10, 2000), []);
});

test('slow frames step down once per 3 s window, to the last step, then stop', () => {
  const g = new Governor(0, false);
  const steps = feed(g, 25, 180 * (STEPS.length + 3));
  assert.deepEqual(steps, STEPS.slice(1).map((_, i) => i + 1));
});

test('occasional hitches below 15% of frames are tolerated', () => {
  const g = new Governor(0, false);
  let out: number[] = [];
  for (let i = 0; i < 1800; i++) { const s = g.frame(i % 10 === 0 ? 34 : 16.7); if (s !== null) out.push(s); }
  assert.deepEqual(out, []);
});

test('a forced quality never changes', () => {
  assert.deepEqual(feed(new Governor(1, true), 40, 2000), []);
});

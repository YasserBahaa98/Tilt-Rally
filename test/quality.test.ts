import assert from 'node:assert/strict';
import test from 'node:test';
import { Governor, STEPS, pixelRatio, PIXEL_BUDGET, renderScale } from '../src/render/quality.ts';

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

test('a 30 Hz or 50 Hz screen at full speed is not mistaken for a slow GPU', () => {
  const g30 = new Governor(0, false); g30.setInterval(1000 / 30);
  assert.deepEqual(feed(g30, 1000 / 30, 2000), []);
  const g50 = new Governor(0, false); g50.setInterval(20);
  assert.deepEqual(feed(g50, 20, 2000), []);
  assert.ok(feed(g50, 40, 400).length > 0, 'but dropping to 25 fps on it still steps down');
});

test('a 144 Hz screen still judges against 60 fps (the game aims for 60)', () => {
  const g = new Governor(0, false); g.setInterval(1000 / 144);
  assert.deepEqual(feed(g, 15, 2000), []);
});

test('settle: judges a part window early (the countdown), so a step-down lands before GO', () => {
  const slow = new Governor(0, false);
  feed(slow, 25, 90);
  assert.equal(slow.settle(), 1);
  const fine = new Governor(0, false);
  feed(fine, 12, 90);
  assert.equal(fine.settle(), null);
  const few = new Governor(0, false);
  feed(few, 25, 20);
  assert.equal(few.settle(), null, 'too few frames to judge');
});

test('reset: a new race judges only its own frames', () => {
  const g = new Governor(0, false);
  feed(g, 10, 170); // the last race: fast
  g.reset();
  feed(g, 25, 70); // this countdown: slow
  assert.equal(g.settle(), 1);
});

test('quality: draws at the screen pixel density, up to 2x and the pixel budget, never under 1x', () => {
  assert.equal(pixelRatio(1, 1920, 1080), 1); // a plain 1080p screen: as before
  assert.equal(pixelRatio(1.25, 1536, 864), 1.25); // a laptop at 125%: its real 1080p, not upscaled
  assert.equal(pixelRatio(3, 400, 300), 2); // capped at 2x
  const r = pixelRatio(2, 1920, 1080); // a 4K screen at 200%: held to the budget
  assert.ok(r > 1 && r < 2 && Math.abs(1920 * 1080 * r * r - PIXEL_BUDGET) < 1);
  assert.equal(pixelRatio(1, 3840, 2160), 1); // a big 1x screen is never drawn under 1x
  assert.equal(pixelRatio(0.8, 1920, 1080), 0.8); // zoomed out: never sharper than the screen
});

// Perf profile 2026-12-10: the density boost only where the machine can afford it (design/quick-specs/sharpness-at-high-only-2026-12-10.md).
test('quality: the off-screen image takes the screen density at High only; Low and ?scale= draw at CSS pixels', () => {
  assert.equal(renderScale(STEPS[0], 1.29, null), 1.29); // High: sharp on a high-DPI screen
  for (const st of STEPS.slice(1)) assert.equal(renderScale(st, 1.29, null), st.scale); // Low: as v2.2
  assert.equal(renderScale(STEPS[7], 1.29, 0.6), 0.6); // the dev override is a share of CSS pixels
  for (const st of STEPS) assert.equal(renderScale(st, 1, null), st.scale); // a 1x screen: unchanged
});

test('sharpen: gentle at full size, stronger when the image is drawn smaller and stretched, capped', async () => {
  const { sharpness } = await import('../src/render/quality.ts');
  assert.equal(sharpness(1), 0.3);
  assert.equal(sharpness(1.5), 0.3);
  assert.ok(sharpness(0.75) > sharpness(0.9) && sharpness(0.9) > sharpness(1));
  assert.equal(sharpness(0.5), 0.6);
});

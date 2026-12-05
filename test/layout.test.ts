import { test } from 'node:test';
import assert from 'node:assert/strict';
import { layout } from '../src/render/layout.ts';
import { ticksToRun } from '../src/sim/loop.ts';

test('layout: 1 full, 2 stacked, 3-4 in a 2x2, 5-6 in a 3x2', () => {
  assert.deepEqual(layout(1, 1920, 1080), [{ x: 0, y: 0, w: 1920, h: 1080 }]);
  assert.deepEqual(layout(2, 1920, 1080), [{ x: 0, y: 0, w: 1920, h: 540 }, { x: 0, y: 540, w: 1920, h: 540 }]);
  const three = layout(3, 1920, 1080);
  assert.equal(three.length, 3);
  assert.deepEqual(three[2], { x: 0, y: 540, w: 960, h: 540 });
  const six = layout(6, 1920, 1080);
  assert.equal(six.length, 6);
  for (const r of six) assert.deepEqual([r.w, r.h], [640, 540]);
  assert.deepEqual(six[4], { x: 640, y: 540, w: 640, h: 540 });
  for (let n = 1; n <= 6; n++) {
    const area = layout(n, 1366, 768).reduce((a, r) => a + r.w * r.h, 0);
    assert.ok(area <= 1366 * 768, `n=${n}`);
  }
});

test('ticksToRun: one tick per 1/60 s, at most 5 after a stall', () => {
  assert.deepEqual(ticksToRun(16.7).ticks, 1);
  assert.equal(ticksToRun(10).ticks, 0);
  const stall = ticksToRun(10_000);
  assert.equal(stall.ticks, 5);
  assert.ok(stall.accMs < 1000 / 60 && stall.accMs >= 0);
  const r = ticksToRun(40);
  assert.equal(r.ticks, 2);
  assert.ok(Math.abs(r.accMs - (40 - 2000 / 60)) < 1e-9);
});

test('course drawings: jumps found on the track match each course card, and the drawing marks the start and each jump', async () => {
  const { COURSES } = await import('../src/tracks/index.ts');
  const { buildTrack } = await import('../src/sim/track.ts');
  const { jumpsOf, courseSvg } = await import('../src/render/minimap.ts');
  for (const c of COURSES) {
    const t = buildTrack(c.def!);
    assert.equal(jumpsOf(t).length, c.jumps, c.name);
    const svg = courseSvg(t, 200);
    assert.ok(svg.startsWith('<svg') && svg.includes('class="start"'));
    assert.equal((svg.match(/class="jump"/g) ?? []).length, c.jumps);
  }
});

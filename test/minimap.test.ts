import assert from 'node:assert/strict';
import test from 'node:test';
import { minimapPath } from '../src/render/minimap.ts';
import { buildTrack } from '../src/sim/track.ts';
import { coast } from '../src/tracks/coast.ts';

test('the minimap fits the whole track inside the frame, keeping its shape', () => {
  const t = buildTrack(coast), size = 200, pad = 12;
  const m = minimapPath(t, size, pad);
  for (const s of t.samples) {
    const [x, y] = m.project(s.x, s.z);
    assert.ok(x >= pad - 1e-6 && x <= size - pad + 1e-6 && y >= pad - 1e-6 && y <= size - pad + 1e-6, `${x},${y}`);
  }
  const a = m.project(t.at(0).x, t.at(0).z), b = m.project(t.at(t.length / 2).x, t.at(t.length / 2).z);
  assert.ok(Math.hypot(a[0] - b[0], a[1] - b[1]) > 20);
  assert.match(m.d, /^M[\d.]+ [\d.]+( L[\d.]+ [\d.]+)+ Z$/);
});

test('the minimap and course drawing show each branch, inside the frame', async () => {
  const { buildTrack } = await import('../src/sim/track.ts');
  const { COURSES } = await import('../src/tracks/index.ts');
  const { courseSvg } = await import('../src/render/minimap.ts');
  for (const c of COURSES) {
    const t = buildTrack(c.def!), m = minimapPath(t, 100, 6);
    const nums = (m.routes.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
    assert.equal(m.routes.split('M').length - 1, c.def!.branches?.length ?? 0);
    assert.ok(nums.every((n) => n >= 0 && n <= 100), c.id);
    if (c.def!.branches?.length) assert.ok(courseSvg(t, 200).includes('road alt'), c.id);
  }
});

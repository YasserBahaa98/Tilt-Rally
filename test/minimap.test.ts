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

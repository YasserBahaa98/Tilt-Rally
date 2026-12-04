import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeRng } from '../src/sim/rng.ts';
import { buildTrack } from '../src/sim/track.ts';
import { sunset } from '../src/tracks/sunset.ts';
import { circleTrack } from './helpers.ts';

const near = (a: number, b: number, tol: number) => assert.ok(Math.abs(a - b) <= tol, `${a} not within ${tol} of ${b}`);

test('makeRng is deterministic and in [0, 1)', () => {
  const a = makeRng(1), b = makeRng(1);
  const xs = [a(), a(), a()];
  assert.deepEqual(xs, [b(), b(), b()]);
  for (const x of xs) assert.ok(x >= 0 && x < 1);
});

test('track length matches the curve', () => {
  near(circleTrack().length, 2 * Math.PI * 50, 2 * Math.PI * 50 * 0.01);
});

test('project: on the centre line, lateral is ~0', () => {
  const t = circleTrack();
  const p = t.at(37);
  near(t.project(p.x, p.z).lateral, 0, 0.1);
  near(t.project(p.x, p.z).s, 37, 0.5);
});

test('project: lateral is + to the right of travel (here, outside the circle)', () => {
  const t = circleTrack();
  const p = t.at(100);
  const r = Math.hypot(p.x, p.z);
  const out = t.project((p.x / r) * (r + 3), (p.z / r) * (r + 3));
  near(out.lateral, 3, 0.2);
  const inn = t.project((p.x / r) * (r - 3), (p.z / r) * (r - 3));
  near(inn.lateral, -3, 0.2);
});

test('project with a hint finds the same sample as a full search', () => {
  const t = circleTrack();
  const p = t.at(200);
  const full = t.project(p.x + 1, p.z);
  assert.equal(t.project(p.x + 1, p.z, full.i + 5).i, full.i);
  assert.equal(t.project(p.x + 1, p.z, (full.i + t.samples.length - 3) % t.samples.length).i, full.i);
});

test('at() wraps around the lap', () => {
  const t = circleTrack();
  near(t.at(t.length + 5).s, 5, 1e-6);
  near(t.at(-5).s, t.length - 5, 1e-6);
});

test('Sunset Coast builds, ~1.1 km', () => {
  const t = buildTrack(sunset);
  assert.ok(t.length > 900 && t.length < 1400, `length ${t.length}`);
  assert.equal(t.halfWidth, 7);
  assert.equal(t.wall, 13);
});

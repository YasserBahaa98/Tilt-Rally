import { test } from 'node:test';
import assert from 'node:assert/strict';
import { conj, fromEuler, mul, relative, sidewaysRot, steerOf, toScreen, type Quat, type Vec3 } from 'remote-core';
import { LEVEL_OK_DEG, RecenterWatch, asAutoLevel, autoLevelSteer, levelOf, twistDeg, verdictText } from '../src/level.ts';
import { fromPlayer } from '../src/sim/input.ts';
import type { Player } from 'remote-three';

// The phone side, as the Wii-Phone controller computes it: q since the zero pose, and world up in the zero pose's screen axes.
const axis = (x: number, y: number, z: number, deg: number): Quat => { const s = Math.sin((deg * Math.PI) / 360); return [x * s, y * s, z * s, Math.cos((deg * Math.PI) / 360)]; };
const upIn = (z: Quat, r: number): Vec3 => { const v = toScreen(mul(mul(conj(z), [0, 0, 1, 0]), z), r); const n = Math.hypot(v[0], v[1], v[2]); return [v[0] / n, v[1] / n, v[2] / n]; };
/** Upright, sideways, screen facing you; `back` degrees tilted back; turned `cw` degrees clockwise. */
const pose = (cw: number, back = 20): Quat => mul(mul(fromEuler(0, 90 - back, 0), axis(0, 0, 1, 90)), axis(0, 0, 1, -cw));
function phone(zeroCw: number, nowCw: number, back = 20) {
  const zero = pose(zeroCw, back), now = pose(nowCw, back), rot = sidewaysRot(now, 90);
  return { q: toScreen(relative(zero, now), rot), up: upIn(zero, rot) };
}

test('level: a recenter held level reads level, and the wheel angle matches the steering', () => {
  const p = phone(0, 15);
  const l = levelOf(p.q, p.up);
  assert.equal(l.verdict, 'level');
  assert.ok(Math.abs(l.zero) < 0.5);
  assert.ok(Math.abs(l.now - 15) < 0.5);
  assert.ok(Math.abs(twistDeg(p.q) - steerOf(p.q) * 45) < 0.5); // same sign and scale as the package's steering
});

test('level: a recenter held tilted reads tilted, on the right side, and "now" is true level', () => {
  const p = phone(12, 0);
  const l = levelOf(p.q, p.up);
  assert.equal(l.verdict, 'tilted');
  assert.ok(Math.abs(l.zero - 12) < 0.5, `zero ${l.zero}`);
  assert.ok(Math.abs(l.now) < 0.5, `now ${l.now}`); // held level now, though the kart steers left
  assert.ok(steerOf(p.q) < 0);
  assert.match(verdictText(l).big, /12° RIGHT/);
  assert.match(verdictText(levelOf(phone(-9, 0).q, phone(-9, 0).up)).big, /9° LEFT/);
  assert.equal(levelOf(phone(LEVEL_OK_DEG - 1, 0).q, phone(LEVEL_OK_DEG - 1, 0).up).verdict, 'level');
});

test('level: a phone lying near flat reads flat; no world up reads unknown', () => {
  const p = phone(0, 0, 75);
  assert.equal(levelOf(p.q, p.up).verdict, 'flat');
  assert.equal(levelOf(p.q, undefined).verdict, 'unknown');
  assert.ok(Number.isNaN(levelOf(p.q, undefined).now));
});

test('recenter watch: fires on joining and on each re-zero, not while steering', () => {
  const w = new RecenterWatch();
  let p = phone(10, 10);
  assert.equal(w.feed(p.q, p.up), true); // first zero on joining
  for (const cw of [15, 30, -20]) { p = phone(10, cw); assert.equal(w.feed(p.q, p.up), false); }
  p = phone(-20, -20); // tapped Recenter while turned left
  assert.equal(w.feed(p.q, p.up), true);
  assert.equal(w.feed(p.q, p.up), false); // once only
});

test('recenter watch: a sideways flip changes world up but is not a recenter', () => {
  const w = new RecenterWatch();
  const zero = pose(0), now = pose(25);
  w.feed(toScreen(relative(zero, now), 90), upIn(zero, 90));
  assert.equal(w.feed(toScreen(relative(zero, now), -90), upIn(zero, -90)), false);
});

test('recenter watch: an older controller (no world up) is caught by the snap back to zero', () => {
  const w = new RecenterWatch();
  assert.equal(w.feed(phone(0, 20).q, undefined), false);
  assert.equal(w.feed(phone(20, 20).q, undefined), true);
  assert.equal(w.feed(phone(20, 20).q, undefined), false);
});

test('auto-level steering: held level drives straight whatever pose Recenter was tapped in; off by default', () => {
  const p = phone(15, 0); // recentered tilted 15 right, now held level
  assert.ok(steerOf(p.q) < -0.3); // classic: the kart pulls left
  assert.ok(Math.abs(autoLevelSteer(p.q, p.up, steerOf(p.q))) < 0.02);
  const r = phone(15, 22.5); // turned to 22.5 right of level: half lock
  assert.ok(Math.abs(autoLevelSteer(r.q, r.up, 0) - 0.5) < 0.02);
  const pl = { connected: true, steer: steerOf(p.q), quaternion: p.q, up: p.up, gas: false, brake: false, drift: false, item: false, action: false, flick: false } as unknown as Player;
  assert.equal(fromPlayer(pl).steer, pl.steer); // default stays classic
  assert.ok(Math.abs(fromPlayer(pl, true).steer) < 0.02);
});

test('auto-level steering falls back to classic when level cannot be read; gauge shows a tilted tap as fine', () => {
  const f = phone(0, 10, 75);
  assert.equal(autoLevelSteer(f.q, f.up, 0.3), 0.3); // near flat
  assert.equal(autoLevelSteer(f.q, undefined, -0.2), -0.2); // older controller
  const t = phone(12, 0);
  const a = asAutoLevel(levelOf(t.q, t.up));
  assert.equal(a.verdict, 'level');
  assert.equal(a.zero, 0);
});

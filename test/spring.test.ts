import assert from 'node:assert/strict';
import test from 'node:test';
import { spring, type Spring } from '../src/render/spring.ts';

test('a body spring overshoots its target once (it wobbles), then settles on it', () => {
  const s: Spring = { x: 0, v: 0 };
  let peak = 0;
  for (let i = 0; i < 120; i++) { spring(s, 1, 1 / 60); peak = Math.max(peak, s.x); }
  assert.ok(peak > 1.03 && peak < 1.4, `peak ${peak}`);
  assert.ok(Math.abs(s.x - 1) < 0.01 && Math.abs(s.v) < 0.1, `settled at ${s.x}`);
});

test('the spring is stable at a long frame (a hitch does not blow it up)', () => {
  const s: Spring = { x: 0, v: 0 };
  for (let i = 0; i < 10; i++) spring(s, 1, 0.2);
  assert.ok(Number.isFinite(s.x) && Math.abs(s.x - 1) < 0.5, `${s.x}`);
});

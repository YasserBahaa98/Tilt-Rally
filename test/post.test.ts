import assert from 'node:assert/strict';
import test from 'node:test';
import { speedAmount } from '../src/render/speed.ts';

test('no speed effect below 55% of top speed', () => {
  assert.equal(speedAmount(10, 28, false), 0);
  assert.equal(speedAmount(0.55 * 28, 28, false), 0);
});

test('about 0.7 at top speed, 1 when boosting', () => {
  assert.ok(Math.abs(speedAmount(28, 28, false) - 0.7) < 1e-9);
  assert.equal(speedAmount(5, 28, true), 1);
});

test('rises with speed and stays in 0..1', () => {
  let last = -1;
  for (let v = -5; v <= 40; v += 0.5) {
    const a = speedAmount(v, 28, false);
    assert.ok(a >= last && a >= 0 && a <= 1);
    last = a;
  }
});

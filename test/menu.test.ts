import assert from 'node:assert/strict';
import test from 'node:test';
import { LAP_CHOICES, chooser, menuReduce } from '../src/menu.ts';
import type { Seat } from '../src/lobby.ts';

const seat = (slot: number, connected = true): Seat => ({ slot, vehicle: 'buggy', ready: true, connected, assist: false });

test('the lowest connected seat picks the course; nobody when no one is connected', () => {
  assert.equal(chooser([seat(3), seat(1, false), seat(2)]), 2);
  assert.equal(chooser([seat(101), seat(4)]), 4);
  assert.equal(chooser([seat(1, false)]), null);
});

test('browsing courses wraps and skips ones that are not open yet', () => {
  const open = [true, false, true, false];
  let m = { track: 0, laps: 3 };
  m = menuReduce(m, { t: 'next' }, open); assert.equal(m.track, 2);
  m = menuReduce(m, { t: 'next' }, open); assert.equal(m.track, 0);
  m = menuReduce(m, { t: 'prev' }, open); assert.equal(m.track, 2);
  assert.equal(menuReduce({ track: 0, laps: 3 }, { t: 'next' }, [true]).track, 0);
});

test('laps cycle through 1, 2, 3, 5', () => {
  let m = { track: 0, laps: 3 };
  const seen = [];
  for (let i = 0; i < 5; i++) { m = menuReduce(m, { t: 'laps' }, [true]); seen.push(m.laps); }
  assert.deepEqual(seen, [5, 1, 2, 3, 5]);
  assert.deepEqual(LAP_CHOICES, [1, 2, 3, 5]);
});

test('clicking picks an open course and a lap count directly; closed courses and odd lap counts are ignored', () => {
  const open = [true, false, true];
  const m = { track: 0, laps: 3 };
  assert.equal(menuReduce(m, { t: 'pick', i: 2 }, open).track, 2);
  assert.equal(menuReduce(m, { t: 'pick', i: 1 }, open), m);
  assert.equal(menuReduce(m, { t: 'pick', i: 9 }, open), m);
  assert.equal(menuReduce(m, { t: 'setLaps', n: 5 }, open).laps, 5);
  assert.equal(menuReduce(m, { t: 'setLaps', n: 4 }, open), m);
});

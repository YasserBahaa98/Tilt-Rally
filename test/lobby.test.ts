import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lobbyReduce, type Lobby, type LobbyAction } from '../src/lobby.ts';

const empty: Lobby = { seats: [], startAt: null };
const play = (...as: LobbyAction[]) => as.reduce(lobbyReduce, empty);

test('lobby churn: start only when everyone connected is ready; seats survive a drop', () => {
  let l = play({ t: 'join', slot: 1 }, { t: 'join', slot: 2 }, { t: 'ready', slot: 1 }, { t: 'tick', now: 0 });
  assert.equal(l.startAt, null);
  l = lobbyReduce(lobbyReduce(l, { t: 'ready', slot: 2 }), { t: 'tick', now: 0 });
  assert.equal(l.startAt, 3000);
  l = lobbyReduce(l, { t: 'next', slot: 2 });
  l = lobbyReduce(l, { t: 'leave', slot: 2 });
  assert.equal(l.startAt, null);
  assert.deepEqual(l.seats.find((s) => s.slot === 2), { slot: 2, vehicle: 'hotrod', ready: false, connected: false });
  l = lobbyReduce(l, { t: 'tick', now: 100 });
  assert.equal(l.startAt, 3100, 'the only connected seat is ready');
  l = lobbyReduce(l, { t: 'join', slot: 2 });
  assert.deepEqual(l.seats.find((s) => s.slot === 2), { slot: 2, vehicle: 'hotrod', ready: false, connected: true });
  assert.equal(l.startAt, null);
});

test('seats stay sorted by slot', () => {
  assert.deepEqual(play({ t: 'join', slot: 3 }, { t: 'join', slot: 1 }, { t: 'join', slot: 102 }).seats.map((s) => s.slot), [1, 3, 102]);
});

test('next/prev cycle vehicles and clear ready', () => {
  let l = play({ t: 'join', slot: 1 }, { t: 'ready', slot: 1 });
  assert.equal(l.seats[0].vehicle, 'buggy');
  l = lobbyReduce(l, { t: 'next', slot: 1 });
  assert.deepEqual([l.seats[0].vehicle, l.seats[0].ready], ['hotrod', false]);
  assert.equal(lobbyReduce(l, { t: 'next', slot: 1 }).seats[0].vehicle, 'buggy');
  assert.equal(lobbyReduce(l, { t: 'prev', slot: 1 }).seats[0].vehicle, 'buggy');
});

test('a solo player can start; nobody joined never starts', () => {
  assert.equal(play({ t: 'join', slot: 1 }, { t: 'ready', slot: 1 }, { t: 'tick', now: 10 }).startAt, 3010);
  assert.equal(play({ t: 'tick', now: 10 }).startAt, null);
  assert.equal(play({ t: 'join', slot: 1 }, { t: 'leave', slot: 1 }, { t: 'tick', now: 10 }).startAt, null);
});

test('ready toggles, and actions for unknown seats change nothing', () => {
  const l = play({ t: 'join', slot: 1 }, { t: 'ready', slot: 1 }, { t: 'ready', slot: 1 });
  assert.equal(l.seats[0].ready, false);
  assert.deepEqual(lobbyReduce(l, { t: 'next', slot: 5 }), l);
});

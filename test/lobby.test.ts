import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lobbyAfterRace, lobbyReduce, lobbySync, type Lobby, type LobbyAction } from '../src/lobby.ts';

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
  assert.deepEqual(l.seats.find((s) => s.slot === 2), { slot: 2, vehicle: 'hotrod', ready: false, connected: false, assist: false });
  l = lobbyReduce(l, { t: 'tick', now: 100 });
  assert.equal(l.startAt, 3100, 'the only connected seat is ready');
  l = lobbyReduce(l, { t: 'join', slot: 2 });
  assert.deepEqual(l.seats.find((s) => s.slot === 2), { slot: 2, vehicle: 'hotrod', ready: false, connected: true, assist: false });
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
  assert.equal(lobbyReduce(l, { t: 'next', slot: 1 }).seats[0].vehicle, 'zip');
  assert.equal(lobbyReduce(l, { t: 'prev', slot: 1 }).seats[0].vehicle, 'buggy');
  assert.equal(lobbyReduce(play({ t: 'join', slot: 1 }), { t: 'prev', slot: 1 }).seats[0].vehicle, 'moto', 'wraps round');
});

test('a solo player can start; nobody joined never starts', () => {
  assert.equal(play({ t: 'join', slot: 1 }, { t: 'ready', slot: 1 }, { t: 'tick', now: 10 }).startAt, 3010);
  assert.equal(play({ t: 'tick', now: 10 }).startAt, null);
  assert.equal(play({ t: 'join', slot: 1 }, { t: 'leave', slot: 1 }, { t: 'tick', now: 10 }).startAt, null);
});

test('pressing Gas again keeps you ready (no accidental un-ready); Brake un-readies', () => {
  let l = play({ t: 'join', slot: 1 }, { t: 'join', slot: 2 }, { t: 'ready', slot: 1 }, { t: 'ready', slot: 2 }, { t: 'tick', now: 0 });
  assert.equal(l.startAt, 3000);
  l = lobbyReduce(lobbyReduce(l, { t: 'ready', slot: 1 }), { t: 'tick', now: 500 });
  assert.deepEqual([l.seats[0].ready, l.startAt], [true, 3000], 'second Gas press changes nothing');
  l = lobbyReduce(l, { t: 'unready', slot: 1 });
  assert.deepEqual([l.seats[0].ready, l.startAt], [false, null]);
  assert.deepEqual(lobbyReduce(l, { t: 'next', slot: 5 }), l, 'unknown seat: no change');
});

test('lobbySync seats latecomers and returning phones, and marks gone ones away', () => {
  // P1 and P2 were seated; P2 dropped during the race and came back; P3 joined mid-race; P1 left.
  let l = play({ t: 'join', slot: 1 }, { t: 'join', slot: 2 }, { t: 'leave', slot: 2 }, { t: 'join', slot: 101 });
  l = lobbySync(l, [{ slot: 1, connected: false }, { slot: 2, connected: true }, { slot: 3, connected: true }]);
  assert.deepEqual(l.seats.map((s) => `${s.slot}:${s.connected}`), ['1:false', '2:true', '3:true', '101:true']);
  assert.deepEqual(lobbySync(l, [{ slot: 1, connected: false }, { slot: 2, connected: true }, { slot: 3, connected: true }]), l, 'already in sync: same object');
});

test('tick returns the same object when nothing changed (so screens can skip re-rendering)', () => {
  const l = play({ t: 'join', slot: 1 }, { t: 'tick', now: 5 });
  assert.equal(lobbyReduce(l, { t: 'tick', now: 6 }), l);
});

test('Drift toggles a seat\'s assist; it stays through a race and a rejoin', () => {
  let l = play({ t: 'join', slot: 1 });
  assert.equal(l.seats[0].assist, false);
  l = lobbyReduce(l, { t: 'assist', slot: 1 });
  assert.equal(l.seats[0].assist, true);
  l = lobbyAfterRace(lobbyReduce(lobbyReduce(l, { t: 'leave', slot: 1 }), { t: 'join', slot: 1 }));
  assert.equal(l.seats[0].assist, true);
  assert.equal(lobbyReduce(l, { t: 'assist', slot: 1 }).seats[0].assist, false);
});

test('drop takes a seat out for good (a CPU removed), unlike leave', () => {
  const l = play({ t: 'join', slot: 1 }, { t: 'join', slot: 201 }, { t: 'ready', slot: 201 });
  assert.deepEqual(lobbyReduce(l, { t: 'drop', slot: 201 }).seats.map((s) => s.slot), [1]);
  assert.equal(lobbyReduce(l, { t: 'leave', slot: 201 }).seats.length, 2);
});

import assert from 'node:assert/strict';
import test from 'node:test';
import { ODDS, type ItemKind } from '../src/sim/items.ts';
import { NEUTRAL, spawnKart, type Input } from '../src/sim/kart.ts';
import { COUNTDOWN, Race } from '../src/sim/race.ts';
import { straightTrack } from './helpers.ts';

const go: Input = { ...NEUTRAL, gas: true };
/** Three buggies on the long straight at the given distances; countdown done. */
function line(...s: number[]) {
  const r = new Race(straightTrack(), s.map((_, i) => ({ seat: i + 1, vehicle: 'buggy' as const })), 3);
  for (let i = 0; i < COUNTDOWN; i++) r.step([]);
  s.forEach((d, i) => Object.assign(r.racers[i].k, spawnKart(r.track, d, 0)));
  return r;
}
const give = (r: Race, i: number, kind: ItemKind) => { r.racers[i].item = { kind, uses: 1 }; r.racers[i].itemIn = 0; r.racers[i].itemHeld = false; };
const use = (r: Race, i: number, others: Input = NEUTRAL) => r.step(r.racers.map((_, j) => (j === i ? { ...NEUTRAL, item: true } : others)));
const hits = (r: Race, n: number, others: Input = NEUTRAL) => { const seats: number[] = []; for (let t = 0; t < n; t++) { r.step(r.racers.map(() => others)); for (const e of r.events) if (e.t === 'hit') seats.push(e.seat); } return seats; };

test('odds: Power Surge only for the back, Shield mostly for the leader, every row has items', () => {
  assert.equal(ODDS.front.surge ?? 0, 0);
  assert.equal(ODDS.mid.surge ?? 0, 0);
  assert.ok((ODDS.back.surge ?? 0) > 0);
  assert.ok((ODDS.front.shield ?? 0) > (ODDS.back.shield ?? 0));
  for (const row of Object.values(ODDS)) assert.ok(Object.values(row).reduce((a, b) => a + b, 0) > 0);
});

test('a shield blocks one hit, then it is gone', () => {
  const r = line(300, 330);
  give(r, 1, 'shield'); use(r, 1);
  assert.ok(r.racers[1].k.shield > 0);
  give(r, 0, 'orb'); use(r, 0);
  assert.deepEqual(hits(r, 90), [], 'blocked');
  assert.equal(r.racers[1].k.shield, 0);
  assert.equal(r.racers[1].k.spin, 0);
});

test('a homing drone chases down the kart just ahead (not the leader further up)', () => {
  const r = line(300, 340, 420);
  r.racers.forEach((x) => (x.k.speed = 0));
  give(r, 0, 'drone'); use(r, 0);
  const seats = hits(r, 240);
  assert.deepEqual(seats, [2]);
});

test('EMP slows karts near you, not ones far away, not you', () => {
  const r = line(300, 308, 360);
  give(r, 0, 'emp'); use(r, 0);
  const [a, b, c] = r.racers.map((x) => x.k);
  assert.equal(a.slow, 0);
  assert.ok(b.slow > 0);
  assert.equal(c.slow, 0);
});

test('a magnet pulls you up to the kart ahead faster than driving alone', () => {
  const gain = (magnet: boolean) => {
    const r = line(300, 340);
    r.racers.forEach((x) => (x.k.speed = 15));
    if (magnet) { give(r, 0, 'magnet'); use(r, 0, go); }
    for (let t = 0; t < 90; t++) r.step([go, NEUTRAL]);
    return r.racers[0].k.s;
  };
  assert.ok(gain(true) > gain(false) + 3);
});

test('Power Surge shrinks every other kart for a while, never the user, and does not stack', () => {
  const r = line(300, 340, 380);
  give(r, 2, 'surge'); use(r, 2);
  const [a, b, c] = r.racers.map((x) => x.k);
  assert.ok(a.shrink > 3 && b.shrink > 3);
  assert.equal(c.shrink, 0);
  give(r, 2, 'surge'); use(r, 2);
  assert.ok(a.shrink <= 4);
});

test('a shrunk kart is slower at top speed', () => {
  const top = (shrunk: boolean) => {
    const r = line(150);
    for (let t = 0; t < 600; t++) { if (shrunk) r.racers[0].k.shrink = 1; r.step([go]); }
    return r.racers[0].k.speed;
  };
  assert.ok(top(true) < top(false) * 0.9);
});

test('same seed + same inputs = same race, with every item in play', () => {
  const kinds: ItemKind[] = ['nitro', 'orb', 'mine', 'drone', 'shield', 'emp', 'magnet', 'surge'];
  const run = () => {
    const r = line(300, 330, 360);
    for (let t = 0; t < 900; t++) {
      if (t % 60 === 0) give(r, (t / 60) % 3, kinds[(t / 60) % kinds.length]);
      r.step(r.racers.map((_, j) => ({ ...go, item: t % 60 === 1 && j === (Math.floor(t / 60) % 3) })));
    }
    return JSON.stringify([r.racers, r.shots]);
  };
  assert.equal(run(), run());
});

test('a magnet still pulls you up when both karts are at top speed', () => {
  const gain = (magnet: boolean) => {
    const r = line(300, 330);
    r.racers.forEach((x) => (x.k.speed = 28.5));
    if (magnet) { give(r, 0, 'magnet'); use(r, 0, go); }
    for (let t = 0; t < 120; t++) r.step([go, go]);
    return r.racers[0].k.s - r.racers[1].k.s;
  };
  assert.ok(gain(true) > gain(false) + 3);
});

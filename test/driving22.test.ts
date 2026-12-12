import assert from 'node:assert/strict';
import test from 'node:test';
import { DRAFT_ON, NEUTRAL, TIER_BOOST, spawnKart, stepKart } from '../src/sim/kart.ts';
import { ODDS, SHIELD } from '../src/sim/items.ts';
import { Race } from '../src/sim/race.ts';
import { VEHICLES } from '../src/sim/vehicles.ts';
import { straightTrack } from './helpers.ts';

const v = VEHICLES.buggy;
/** Two buggies on a straight: 0 leads by `gap` m, 1 follows in its wake. */
function pair(gap = 8) {
  const t = straightTrack();
  const race = new Race(t, [{ seat: 1, vehicle: 'buggy' }, { seat: 2, vehicle: 'buggy' }], 1);
  race.phase = 'racing';
  Object.assign(race.racers[0].k, spawnKart(t, 200 + gap, 0), { speed: 25 });
  Object.assign(race.racers[1].k, spawnKart(t, 200, 0), { speed: 25 });
  return { t, race, lead: race.racers[0].k, tail: race.racers[1].k };
}
const hold = (k: { speed: number }, s: number) => { k.speed = s; };

test('slipstream slingshot: tucked in, then pulling out, gives a short boost (once per 3 s)', () => {
  const { race, lead, tail } = pair();
  for (let i = 0; i < 60; i++) { hold(lead, 25); hold(tail, 25); race.step([NEUTRAL, NEUTRAL]); }
  assert.ok(tail.draft >= DRAFT_ON, `tucked: ${tail.draft}`);
  tail.x += 4; // pull out to the side
  race.step([NEUTRAL, NEUTRAL]);
  assert.ok(tail.boost >= 0.45, `slingshot boost ${tail.boost}`);
  // Back in and straight out again at once: no second slingshot within 3 s.
  tail.boost = 0; tail.x -= 4;
  for (let i = 0; i < 60; i++) { hold(lead, 25); hold(tail, 25); race.step([NEUTRAL, NEUTRAL]); }
  tail.x += 4;
  race.step([NEUTRAL, NEUTRAL]);
  assert.ok(tail.boost < 0.1, 'cooldown');
});

test('a finished kart gives no slipstream', () => {
  const { race, tail } = pair();
  race.racers[0].finish = 1000;
  for (let i = 0; i < 60; i++) { hold(tail, 25); race.step([NEUTRAL, NEUTRAL]); }
  assert.equal(tail.draft, 0);
});

test('boosts chain: a drift release during a pad boost adds to it (capped at 2.5 s)', () => {
  const t = straightTrack();
  const k = spawnKart(t, 100, 0);
  k.speed = 25; k.boost = 0.8; k.driftDir = 1; k.driftCharge = 99; // tier 3 charged
  stepKart(k, { ...NEUTRAL, gas: true }, v, t); // releases the drift (drift not held)
  assert.ok(Math.abs(k.boost - 2.5) < 0.05, `capped: ${k.boost}`);
  const k2 = spawnKart(t, 100, 0);
  k2.speed = 25; k2.boost = 0.8; k2.driftDir = 1; k2.driftCharge = 99;
  k2.driftCharge = 0; // tier 0: nothing to add
  const t2 = TIER_BOOST[2];
  assert.ok(t2 > 0.8 && 0.8 + t2 < 2.5, 'tier 2 sits under the cap');
});

test('front runners: fewer, shorter shields', () => {
  assert.ok((ODDS.front.shield ?? 0) <= 2, `front shield weight ${ODDS.front.shield}`);
  assert.equal(SHIELD, 5);
});

test('a drone fired from the back third hunts the leader, not the kart just ahead', () => {
  const t = straightTrack();
  const race = new Race(t, [1, 2, 3, 4, 5, 6].map((seat) => ({ seat, vehicle: 'buggy' as const })), 1);
  race.phase = 'racing';
  race.racers.forEach((r, n) => Object.assign(r.k, spawnKart(t, 600 - n * 40, 0))); // seat 1 leads, seat 6 last
  race.step(race.racers.map(() => NEUTRAL)); // places
  race.racers[5].item = { kind: 'drone', uses: 1 };
  race.step(race.racers.map((_, n) => (n === 5 ? { ...NEUTRAL, item: true } : NEUTRAL)));
  const drone = race.shots.find((s) => s.kind === 'drone')!;
  assert.equal(drone.target, 0);
  // From mid-pack it still takes the kart just ahead.
  race.racers[2].item = { kind: 'drone', uses: 1 };
  race.step(race.racers.map((_, n) => (n === 2 ? { ...NEUTRAL, item: true } : NEUTRAL)));
  const d2 = race.shots.filter((s) => s.kind === 'drone').find((s) => s.owner === 2)!;
  assert.equal(d2.target, 1);
});

test('a drone from the back never targets its own shooter (everyone ahead has finished)', () => {
  const t = straightTrack();
  const race = new Race(t, [{ seat: 1, vehicle: 'buggy' }, { seat: 2, vehicle: 'buggy' }], 1);
  race.phase = 'racing';
  Object.assign(race.racers[0].k, spawnKart(t, 600, 0));
  Object.assign(race.racers[1].k, spawnKart(t, 300, 0));
  race.step([NEUTRAL, NEUTRAL]);
  race.racers[0].finish = race.tick;
  race.racers[1].item = { kind: 'drone', uses: 1 };
  race.step([NEUTRAL, { ...NEUTRAL, item: true }]);
  const d = race.shots.find((s) => s.kind === 'drone')!;
  assert.notEqual(d.target, 1);
});

test('no slingshot for leaving a slipstream by taking off, or because the kart ahead finished', () => {
  const air = pair();
  for (let i = 0; i < 60; i++) { hold(air.lead, 25); hold(air.tail, 25); air.race.step([NEUTRAL, NEUTRAL]); }
  air.tail.air = true; air.tail.y += 2; air.tail.vy = 5;
  air.race.step([NEUTRAL, NEUTRAL]);
  assert.ok(air.tail.boost < 0.1, `airborne: ${air.tail.boost}`);
  const fin = pair();
  for (let i = 0; i < 60; i++) { hold(fin.lead, 25); hold(fin.tail, 25); fin.race.step([NEUTRAL, NEUTRAL]); }
  fin.race.racers[0].finish = fin.race.tick;
  fin.race.step([NEUTRAL, NEUTRAL]);
  assert.ok(fin.tail.boost < 0.1, `leader finished: ${fin.tail.boost}`);
});

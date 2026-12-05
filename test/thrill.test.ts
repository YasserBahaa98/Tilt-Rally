import assert from 'node:assert/strict';
import test from 'node:test';
import { DRAFT_ON, DRAFT_TOP, DT, NEUTRAL, TIER_BOOST, TRICK_BOOST, spawnKart, stepKart, type Input } from '../src/sim/kart.ts';
import { COUNTDOWN, NEAR_BOOST, PHOTO_TICKS, Race, START_BOOST, START_WINDOW } from '../src/sim/race.ts';
import { VEHICLES } from '../src/sim/vehicles.ts';
import { straightTrack } from './helpers.ts';

const v = VEHICLES.buggy, gas: Input = { ...NEUTRAL, gas: true };
const twoKarts = () => new Race(straightTrack(), [{ seat: 1, vehicle: 'buggy' }, { seat: 2, vehicle: 'buggy' }], 7);
/** Run the countdown with seat 1 pressing Gas from tick `from` on (null: never). */
function countdown(from: number | null) {
  const race = twoKarts();
  while (race.phase === 'countdown') race.step([from !== null && race.tick + 1 >= from ? gas : NEUTRAL, NEUTRAL]);
  return race;
}

test('start boost: Gas pressed just before GO and held gives a boost; held from early, or not at all, gives nothing', () => {
  const good = countdown(COUNTDOWN - START_WINDOW + 5);
  assert.equal(good.racers[0].k.boost, START_BOOST);
  assert.ok(good.events.some((e) => e.t === 'start' && e.seat === 1));
  assert.equal(countdown(COUNTDOWN - 120).racers[0].k.boost, 0, 'too early');
  assert.equal(countdown(null).racers[0].k.boost, 0);
});

test('jump trick: flick in the air, land it, get a boost (once per jump); a flick on the ground fires the item instead', () => {
  const t = straightTrack(), k = spawnKart(t, 300, 0);
  k.air = true; k.y = 4; k.vy = 2; k.speed = 25;
  stepKart(k, { ...gas, trick: true }, v, t);
  assert.ok(k.tricked && k.trick > 0);
  let landed = false;
  for (let i = 0; i < 120 && !landed; i++) { stepKart(k, { ...gas, trick: true }, v, t); landed = k.trickLanded; }
  assert.ok(landed && k.boost >= TRICK_BOOST - DT);
  // On the ground: an item fires.
  const race = twoKarts();
  race.phase = 'racing';
  race.racers[0].item = { kind: 'nitro', uses: 1 };
  race.step([{ ...gas, trick: true }, NEUTRAL]);
  assert.equal(race.racers[0].item, null);
  assert.ok(race.events.some((e) => e.t === 'fire'));
});

test('a flick in the air is a trick, not an item', () => {
  const race = twoKarts();
  race.phase = 'racing';
  const k = race.racers[0].k;
  k.air = true; k.y += 4; k.vy = 3;
  race.racers[0].item = { kind: 'nitro', uses: 1 };
  race.step([{ ...gas, trick: true }, NEUTRAL]);
  assert.ok(race.racers[0].item, 'item kept');
  assert.ok(k.tricked);
});

test('slipstream: tucked in behind another kart at speed charges it, then lifts top speed', () => {
  const race = twoKarts();
  race.phase = 'racing';
  const [a, b] = race.racers;
  Object.assign(a.k, spawnKart(race.track, 300, 0), { speed: v.top });
  Object.assign(b.k, spawnKart(race.track, 308, 0), { speed: v.top });
  let drafted = false;
  for (let i = 0; i < 100; i++) { race.step([gas, gas]); drafted ||= race.events.some((e) => e.t === 'draft' && e.seat === 1); }
  assert.ok(drafted && a.k.draft >= DRAFT_ON);
  assert.ok(b.k.draft < DRAFT_ON, 'the leader gets no tow');
  assert.ok(a.k.speed > v.top + 1 && a.k.speed <= v.top * DRAFT_TOP, `speed ${a.k.speed}`); // pulling past top speed, up to the slipstream's ceiling
});

test('slipstream: off to the side, nothing', () => {
  const race = twoKarts();
  race.phase = 'racing';
  const [a, b] = race.racers;
  Object.assign(a.k, spawnKart(race.track, 300, -4), { speed: v.top });
  Object.assign(b.k, spawnKart(race.track, 308, 4), { speed: v.top });
  for (let i = 0; i < 60; i++) race.step([gas, gas]);
  assert.equal(a.k.draft, 0);
});

test('near miss: an orb that passes close without hitting gives a small boost', () => {
  const race = twoKarts();
  race.phase = 'racing';
  const [a, b] = race.racers;
  Object.assign(a.k, spawnKart(race.track, 300, 0), { speed: 0 });
  Object.assign(b.k, spawnKart(race.track, 312, 3), { speed: 0 }); // up ahead, 3 m to the right of the orb's line
  a.item = { kind: 'orb', uses: 1 };
  let near = false;
  race.step([{ ...NEUTRAL, item: true }, NEUTRAL]);
  for (let i = 0; i < 40; i++) { race.step([NEUTRAL, NEUTRAL]); near ||= race.events.some((e) => e.t === 'near' && e.seat === 2); }
  assert.ok(near, 'seat 2 got a near miss');
  assert.ok(b.k.boost > 0 && b.k.boost <= NEAR_BOOST);
  assert.equal(b.k.spin, 0);
});

test('the top drift spark tier pays out much more than the one below', () => {
  assert.ok(TIER_BOOST[3] >= TIER_BOOST[2] * 2);
});

test('photo finish: the first two over the line within PHOTO_TICKS are recorded; a clear win is not', () => {
  const run = (gap: number) => {
    const race = new Race(straightTrack(), [{ seat: 1, vehicle: 'buggy' }, { seat: 2, vehicle: 'buggy' }], 7, 1);
    race.phase = 'racing';
    const [a, b] = race.racers;
    const L = race.track.length;
    Object.assign(a.k, spawnKart(race.track, L - 5, 0), { speed: 20 }); a.lap = 0;
    Object.assign(b.k, spawnKart(race.track, L - 5 - gap, 3), { speed: 20 }); b.lap = 0;
    for (let i = 0; i < 300 && (race.phase as string) !== 'done'; i++) race.step([gas, gas]);
    return race.photo;
  };
  const close = run(4);
  assert.ok(close && close.seats[0] === 1 && close.seats[1] === 2 && close.ticks[1] - close.ticks[0] <= PHOTO_TICKS);
  assert.equal(run(40), null);
});

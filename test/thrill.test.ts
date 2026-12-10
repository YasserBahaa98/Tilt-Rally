import assert from 'node:assert/strict';
import test from 'node:test';
import { DRAFT_ON, DRAFT_TOP, DT, NEUTRAL, TIER_BOOST, TRICK_BOOST, spawnKart, stepKart, type Input } from '../src/sim/kart.ts';
import { COUNTDOWN, INTRO, NEAR_BOOST, PERFECT_BOOST, PHOTO_TICKS, Race, REV_GREEN, REV_PERFECT, START_BOOST, START_COUNT, countDigit, revGreen, revPerfect, revStep } from '../src/sim/race.ts';
import { VEHICLES } from '../src/sim/vehicles.ts';
import { hazardAt } from '../src/sim/track.ts';
import { straightTrack } from './helpers.ts';

const v = VEHICLES.buggy, gas: Input = { ...NEUTRAL, gas: true };
const twoKarts = () => new Race(straightTrack(), [{ seat: 1, vehicle: 'buggy' }, { seat: 2, vehicle: 'buggy' }], 7);
/** Run the countdown with seat 1 pressing Gas from tick `from` on (null: never). */
function countdown(from: number | null) {
  const race = twoKarts();
  while (race.phase === 'countdown') race.step([from !== null && race.tick + 1 >= from ? gas : NEUTRAL, NEUTRAL]);
  return race;
}

test('start: six seconds from the moment the race loads, the intro swoop inside them; 3, 2, 1 over the last three', () => {
  assert.equal(START_COUNT, 6 * 60);
  assert.equal(COUNTDOWN, START_COUNT, 'the timer does not wait for the swoop');
  assert.ok(INTRO < COUNTDOWN - 180, 'the swoop is over before the 3');
  assert.equal(countDigit(INTRO), 0, 'no number yet: the rev meter and its hint');
  assert.equal(countDigit(COUNTDOWN - 180), 3);
  assert.equal(countDigit(COUNTDOWN - 1), 1);
  assert.equal(countDigit(COUNTDOWN), 0);
});

test('start boost: the sweet spot at GO is a perfect start (2 s), the rest of the green 1.2 s; flat out from early (too high), or never, gives nothing', () => {
  assert.ok(REV_PERFECT[0] > REV_GREEN[0] && REV_PERFECT[1] < REV_GREEN[1], 'the sweet spot is inside the green');
  const ticksTo = (rev: number) => Math.ceil(rev * 60 / 0.8); // Gas held from rest
  const perfect = countdown(COUNTDOWN - ticksTo(0.7) + 1);
  assert.ok(revPerfect(perfect.racers[0].rev), `rev ${perfect.racers[0].rev.toFixed(2)}`);
  assert.equal(perfect.racers[0].k.boost, PERFECT_BOOST);
  assert.ok(PERFECT_BOOST > START_BOOST);
  assert.ok(perfect.events.some((e) => e.t === 'start' && e.seat === 1 && e.perfect));
  const good = countdown(COUNTDOWN - ticksTo(0.62) + 1);
  assert.ok(revGreen(good.racers[0].rev) && !revPerfect(good.racers[0].rev), `rev ${good.racers[0].rev.toFixed(2)}`);
  assert.equal(good.racers[0].k.boost, START_BOOST);
  assert.ok(good.events.some((e) => e.t === 'start' && e.seat === 1 && !e.perfect));
  assert.equal(countdown(COUNTDOWN - 300).racers[0].k.boost, 0, 'held flat out: past the green');
  assert.equal(countdown(null).racers[0].k.boost, 0);
});

test('start boost: feathering Gas holds the needle in the green for as long as you like', () => {
  let rev = 0, t = 0;
  while (rev < REV_GREEN[0] + 0.05) { rev = revStep(rev, true); t++; }
  for (let i = 0; i < 300; i++) { rev = revStep(rev, rev < (REV_GREEN[0] + REV_GREEN[1]) / 2); assert.ok(revGreen(rev), `out of the green at ${i}`); }
  assert.ok(t < 60, 'and it takes under a second to get there');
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

test('a held trick input does not trick on its own: it has to be pressed in the air', () => {
  const race = twoKarts();
  race.phase = 'racing';
  const k = race.racers[0].k;
  race.step([{ ...gas, trick: true }, NEUTRAL]); // held on the ground
  k.air = true; k.y += 4; k.vy = 3;
  race.step([{ ...gas, trick: true }, NEUTRAL]); // still held at take-off
  assert.ok(!k.tricked, 'no trick from a held key');
  race.step([gas, NEUTRAL]);
  race.step([{ ...gas, trick: true }, NEUTRAL]); // pressed again in the air
  assert.ok(k.tricked);
});

test('slipstream: weaving at the edge of it does not repeat the callout', () => {
  const race = twoKarts();
  race.phase = 'racing';
  const [a, b] = race.racers;
  Object.assign(a.k, spawnKart(race.track, 300, 0), { speed: v.top });
  Object.assign(b.k, spawnKart(race.track, 308, 0), { speed: v.top });
  let n = 0;
  for (let i = 0; i < 150; i++) {
    if (i > 50 && i % 3 === 0) a.k.draft = DRAFT_ON - 0.01; // dips just under, then refills
    race.step([gas, gas]);
    n += race.events.filter((e) => e.t === 'draft' && e.seat === 1).length;
  }
  assert.equal(n, 1);
});

test('near miss: not from a hazard parked off the road', () => {
  const t = straightTrack();
  (t.def as { hazards?: unknown }).hazards = [{ kind: 'tram', at: 0.1, period: 10, len: 6, wid: 1.4 }];
  const race = new Race(t, [{ seat: 1, vehicle: 'buggy' }], 7);
  race.phase = 'racing';
  race.tick = 149; // a quarter period: parked off the right of the road
  const s = 0.1 * t.length, h = hazardAt(t, t.def.hazards![0], 150 * DT);
  Object.assign(race.racers[0].k, spawnKart(t, s + 0.5, h.lateral - 7.5), { speed: 25 });
  race.step([gas]);
  assert.ok(!race.events.some((e) => e.t === 'near'));
});

// Owner pick 2026-12-11: every player gets an award card at the end of a cup (spec finale-awards-phone-engine-2026-12-11.md).
import assert from 'node:assert/strict';
import test from 'node:test';
import { GOOD_SPORT, giveAwards, makeTally, type Tally } from '../src/awards.ts';

const racer = (seat: number, place: number, finish: number | null = null) => ({ seat, place, finish }) as any;

test('the tally counts hits both ways, drift boosts, tricks and walls; hazards hit nobody back', () => {
  const tally: Tally = new Map(), t = makeTally(tally);
  t.frame([{ t: 'hit', seat: 2, by: 1 }, { t: 'hit', seat: 3, by: -1 }, { t: 'boost', seat: 1, tier: 2 }, { t: 'boost', seat: 1, tier: 0 },
    { t: 'trick', seat: 3 }, { t: 'wall', seat: 2 }], [], true);
  assert.deepEqual(tally.get(1), { hits: 1, taken: 0, drifts: 1, tricks: 0, walls: 0, climb: 0 });
  assert.deepEqual(tally.get(2), { hits: 0, taken: 1, drifts: 0, tricks: 0, walls: 1, climb: 0 });
  assert.equal(tally.get(3)!.taken, 1);
});

test('the climb is from the worst place in that race to where you finished, the best race kept', () => {
  const tally: Tally = new Map();
  let t = makeTally(tally);
  t.frame([], [racer(1, 6), racer(2, 1)], true);
  t.frame([], [racer(1, 2), racer(2, 1)], true);
  t.end([2, 1]); // seat 1 went 6th -> 2nd
  assert.equal(tally.get(1)!.climb, 4);
  t = makeTally(tally);
  t.frame([], [racer(1, 3)], false); // the countdown grid does not count
  t.end([1]);
  assert.equal(tally.get(1)!.climb, 4, 'a smaller climb later does not replace it');
});

test('one award per seat, never two, the rest are Good Sports; a count of 0 wins nothing', () => {
  const c = (o: object) => ({ hits: 0, taken: 0, drifts: 0, tricks: 0, walls: 0, climb: 0, ...o });
  const tally: Tally = new Map([[1, c({ climb: 3, hits: 9 })], [2, c({ hits: 4 })], [3, c({})], [4, c({ walls: 2 })]]);
  const a = giveAwards(tally, [1, 2, 3, 4]);
  assert.equal(a.get(1)!.title, 'Comeback Kid');
  assert.equal(a.get(2)!.title, 'Sharpshooter', 'seat 1 already has one, so the runner-up gets it');
  assert.equal(a.get(2)!.line, '4 hits landed');
  assert.equal(a.get(4)!.title, 'Bumper Car');
  assert.equal(a.get(3), GOOD_SPORT);
  const titles = [...a.values()].map((x) => x.title).filter((t) => t !== GOOD_SPORT.title);
  assert.equal(new Set(titles).size, titles.length);
});

test('each seat gets what it stands out at, not just the first award it could take', () => {
  const c = (o: object) => ({ hits: 0, taken: 0, drifts: 0, tricks: 0, walls: 0, climb: 0, ...o });
  const tally: Tally = new Map([[1, c({ hits: 7 })], [2, c({ climb: 4, taken: 9 })], [4, c({ walls: 11, taken: 3 })]]);
  assert.equal(giveAwards(tally, [1, 2, 4]).get(4)!.title, 'Bumper Car', '11 walls (the most) beats 3 hits taken (a third of the most)');
});

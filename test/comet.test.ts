// Quick spec design/quick-specs/items-comet-magnet-emp-2026-12-11.md (revisions 1-2): the Comet Ride carries you back into
// contention, 2.5 s behind the leader (the place depends on the gaps), even from a lap down; last place rolls it often.
import assert from 'node:assert/strict';
import test from 'node:test';
import { COMET_CAP, COMET_CONTEND, COMET_GUARD, COMET_MAX, cometPlace, cometWeight, hitKart, rollItem, type ItemKind } from '../src/sim/items.ts';
import { DT, NEUTRAL, spawnKart } from '../src/sim/kart.ts';
import { COUNTDOWN, Race } from '../src/sim/race.ts';
import { buildTrack } from '../src/sim/track.ts';
import { VEHICLES } from '../src/sim/vehicles.ts';
import { gearworks } from '../src/tracks/gearworks.ts';

const give = (r: Race, i: number, kind: ItemKind) => { r.racers[i].item = { kind, uses: 1 }; r.racers[i].itemIn = 0; r.racers[i].itemHeld = false; };

test('in a bunched field the Comet Ride still takes you to two thirds of the way up, never better than 2nd', () => {
  assert.deepEqual([6, 5, 4, 3, 2].map(cometPlace), [4, 4, 3, 2, 2]);
});

test('only last place or a kart about to be lapped can roll a Comet Ride, and often; never alone', () => {
  assert.equal(cometWeight(3, 4, 20, 0.3), 0, 'third of four, not about to be lapped');
  assert.equal(cometWeight(4, 4, 2, 0), 0, 'last but within 2.5 s of the leader: already in contention');
  assert.equal(cometWeight(4, 4, 2.6, 0), 3 + 2.6 / 8, 'last, just over 2.5 s behind');
  assert.equal(cometWeight(4, 4, 16, 0.5), 5, 'last, 16 s behind');
  assert.equal(cometWeight(4, 4, 60, 1), 6, 'capped');
  assert.ok(cometWeight(2, 4, 30, 0.8) > 0, 'about to be lapped');
  assert.equal(cometWeight(1, 1, 0, 0), 0, 'a solo race');
  assert.equal(rollItem(4, 4, () => 0.999, 6).kind, 'comet', 'in the draw when weighted');
  for (let n = 0; n < 200; n++) assert.notEqual(rollItem(4, 4, () => n / 200).kind, 'comet', 'not without its weight');
});

/** Gearworks: the rider (seat 1) 100 m short of the lava pit on lap 1, the others parked a lap ahead at the given offsets. */
function field(...ahead: number[]) {
  const t = buildTrack(gearworks), L = t.length, s0 = gearworks.gaps![0].from * L - 100;
  const r = new Race(t, [0, ...ahead].map((_, i) => ({ seat: i + 1, vehicle: 'buggy' as const })), 3, 9); // 9 laps: nobody finishes here
  for (let i = 0; i < COUNTDOWN; i++) r.step([]);
  Object.assign(r.racers[0].k, spawnKart(t, s0, 3)); r.racers[0].lap = 1;
  ahead.forEach((d, j) => { const s = s0 + L + d; Object.assign(r.racers[j + 1].k, spawnKart(t, s % L, 0)); r.racers[j + 1].lap = Math.floor(s / L) + 1; });
  const idle = () => r.racers.map(() => NEUTRAL);
  r.step(idle());
  give(r, 0, 'comet');
  return { r, t, L, idle, at: (j: number) => r.racers[j].lap * L + r.racers[j].k.s };
}

test('6 players spread out, a lap down in last: the Comet Ride ends 2.5 s behind the leader (2nd here) inside 8 s, over the lava pit, spinning out those it passes', () => {
  const { r, t, L, idle, at } = field(50, 150, 250, 350, 450);
  assert.equal(r.racers[0].place, 6);
  r.step([{ ...NEUTRAL, item: true }, ...idle().slice(1)]);
  const k = r.racers[0].k, g = gearworks.gaps![0], low = Math.min(t.at(g.from * L - 1).y, t.at(g.to * L + 1).y);
  const hit = new Set<number>();
  let ticks = 0, prev = at(0), prevY = k.y;
  while (k.comet > 0 && ticks < 2000) {
    r.step([{ ...NEUTRAL, steer: 1, brake: true }, ...idle().slice(1)]); // no control while riding
    ticks++;
    for (const e of r.events) if (e.t === 'hit') hit.add(e.seat);
    assert.ok(at(0) > prev, 'always forward (never put back)');
    const nearPit = k.s > g.from * L - 1.5 && k.s < g.to * L + 1.5;
    assert.ok(nearPit ? k.y >= low + 0.5 : k.y >= t.at(k.s).y + 0.5, `above the road, lip to lip over the pit: ${k.y}`);
    assert.ok(Math.abs(k.y - prevY) < 1, `no jump in height: ${prevY} -> ${k.y}`);
    if (k.comet > 0) assert.equal(k.guard, 0, 'no lava fall');
    prev = at(0); prevY = k.y;
  }
  assert.ok(ticks * DT <= COMET_MAX + 0.5, `rode ${ticks * DT} s`);
  assert.equal(r.racers[0].place, 2);
  assert.deepEqual([...hit].sort(), [2, 3, 4, 5, 6], 'everyone on the road it covered (the leader too: a lap down, it drives past their spot)');
  assert.ok(Math.abs(at(5) - at(0) - VEHICLES.buggy.top * COMET_CONTEND) < 3, `${at(5) - at(0)} m behind the leader`);
  assert.equal(k.guard, COMET_GUARD);
});

test('the place depends on the gaps: 6 bunched -> 4th, 4 spread -> 2nd, 4 bunched -> 3rd (always right on the leaders)', () => {
  const ride = (...ahead: number[]) => {
    const { r, idle, at } = field(...ahead);
    r.step([{ ...NEUTRAL, item: true }, ...idle().slice(1)]);
    for (let n = 0; n < 2000 && r.racers[0].k.comet > 0; n++) r.step(idle());
    return { place: r.racers[0].place, behind: Math.max(...r.racers.map((_, j) => at(j))) - at(0) };
  };
  const a = ride(400, 420, 440, 460, 480), b = ride(100, 300, 600), c = ride(500, 520, 540);
  assert.equal(a.place, 4); assert.equal(b.place, 2); assert.equal(c.place, 3);
  for (const x of [a, b, c]) assert.ok(x.behind <= VEHICLES.buggy.top * COMET_CONTEND + 3, `${x.behind} m behind the leader`);
});

test('2 players: the Comet Ride closes to 2.5 s behind the leader and never passes them', () => {
  const { r, idle, at } = field(300);
  r.step([{ ...NEUTRAL, item: true }, NEUTRAL]);
  for (let n = 0; n < 2000 && r.racers[0].k.comet > 0; n++) r.step(idle());
  const gap = at(1) - at(0);
  assert.equal(r.racers[0].place, 2);
  assert.ok(gap >= COMET_CAP && Math.abs(gap - VEHICLES.buggy.top * COMET_CONTEND) < 3, `stopped ${gap} m behind`);
});

test('the Comet rider cannot be hit', () => {
  const k = spawnKart(buildTrack(gearworks), 300, 0);
  k.comet = 2;
  assert.equal(hitKart(k), false);
  assert.equal(k.spin, 0);
});

test('a ride ends at normal top speed: it never flings you past the leader afterwards', () => {
  const { r, at } = field(300);
  r.step([{ ...NEUTRAL, item: true }, NEUTRAL]);
  for (let n = 0; n < 2000 && r.racers[0].k.comet > 0; n++) r.step([NEUTRAL, NEUTRAL]);
  assert.ok(r.racers[0].k.speed <= VEHICLES.buggy.top + 1e-6, `left at ${r.racers[0].k.speed} m/s`);
  for (let n = 0; n < 120; n++) r.step([NEUTRAL, NEUTRAL]);
  assert.ok(at(1) > at(0), 'still behind the leader 2 s later');
});

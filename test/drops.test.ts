// Owner, 2026-12-11: final-lap sky drops hit karts (spec finale-awards-phone-engine-2026-12-11.md, revision 1).
import assert from 'node:assert/strict';
import test from 'node:test';
import { DROP_EVERY, DROP_FLY, DROP_SPREAD, dropSpot, underDrop } from '../src/sim/drops.ts';
import { Race } from '../src/sim/race.ts';
import { buildTrack } from '../src/sim/track.ts';
import { COURSES } from '../src/tracks/index.ts';
import { gearworks } from '../src/tracks/gearworks.ts';

const field = (n = 2, laps = 3) => {
  const r = new Race(buildTrack(gearworks), Array.from({ length: n }, (_, i) => ({ seat: i + 1, vehicle: 'buggy' as const })), 7, laps);
  r.phase = 'racing';
  return r;
};
const run = (r: Race, ticks: number) => { for (let i = 0; i < ticks; i++) r.step([]); };

test('no drops before the final lap, or in a one-lap race', () => {
  const r = field(); run(r, DROP_EVERY * 2);
  assert.equal(r.drops.length, 0);
  const one = field(2, 1); one.racers[0].lap = 0; run(one, DROP_EVERY * 2);
  assert.equal(one.drops.length, 0);
});

test('on the final lap every kart gets one about every 2.5 s, landing ahead of it on the road', () => {
  const r = field(3); r.racers[0].lap = r.laps - 1;
  run(r, DROP_EVERY);
  const ids = new Set(r.drops.map((d) => d.id));
  assert.ok(ids.size >= 3, `${ids.size} drops`);
  for (const d of r.drops) assert.ok(Math.abs(d.lateral) <= r.track.halfWidthAt(d.s) - 1 + 1e-9);
});

test('every course: drops always land on the road, never over a pit', () => {
  for (const c of COURSES) {
    if (!c.def) continue;
    const t = buildTrack(c.def);
    for (let s = 0; s < t.length; s += 5) for (const [u, v] of [[0, 0], [1, 1], [0.5, 0.5]]) {
      const k = { s, speed: 30, lateral: 99, route: 0 } as any;
      const p = dropSpot(t, k, u, v);
      if (!p) { continue; }
      assert.ok(!t.gapAt(p.s) && Math.abs(p.lateral) <= t.halfWidthAt(p.s) - 1 + 1e-9, `${c.def.id} s ${s}`);
    }
  }
});

test('a kart on the mark when it lands spins out; a shield takes it instead; one off the mark is fine', () => {
  for (const [shield, spins, blocked] of [[0, true, false], [5, false, true]] as const) {
    const r = field(2); r.racers[1].lap = r.laps - 1; // the other kart is on its final lap
    const k = r.racers[0].k; k.shield = shield; k.guard = 0; k.immune = 0;
    r.drops.push({ id: 99, x: k.x, y: k.y, z: k.z, s: k.s, lateral: k.lateral, spawn: r.tick, land: r.tick + 1 });
    const far = r.racers[1].k; far.x += 10; assert.ok(!underDrop(r.drops[0], far));
    r.step([]);
    assert.equal(k.spin > 0, spins);
    assert.equal(r.events.some((e) => e.t === 'block' && e.seat === 1), blocked);
    assert.ok(r.events.some((e) => e.t === 'drop'));
    assert.equal(r.racers[1].k.spin, 0);
  }
});

test('drops leave the item rolls alone: same seed, same boxes and items with or without a final lap', () => {
  const a = field(2), b = field(2); b.racers[1].lap = b.laps - 1;
  for (let i = 0; i < DROP_FLY * 3; i++) { a.step([]); b.step([]); }
  assert.ok(b.drops.length > 0);
  assert.deepEqual(a.racers.map((x) => x.item), b.racers.map((x) => x.item));
});

test('drops land around where the kart will be at landing, so one held straight can be hit (owner, 2026-12-12)', () => {
  const t = buildTrack(gearworks), speed = 30;
  for (const s0 of [50, 300, 700]) {
    const k = { s: s0, speed, lateral: 1, route: 0 } as any;
    const mid = dropSpot(t, k, 0.5, 0.5)!, near = dropSpot(t, k, 0, 0)!, far = dropSpot(t, k, 1, 1)!;
    assert.ok(Math.abs(mid.s - (s0 + speed * DROP_FLY / 60)) < 1e-6 && Math.abs(mid.lateral - 1) < 1e-9);
    assert.ok(far.s - near.s <= 2 * DROP_SPREAD + 1e-6 && near.s > s0, `spread ${near.s}-${far.s}`);
  }
});

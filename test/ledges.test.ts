import assert from 'node:assert/strict';
import test from 'node:test';
import { NEUTRAL, spawnKart, stepKart } from '../src/sim/kart.ts';
import { buildTrack, LEDGE_MIN, ledgeFloor, type Track, type TrackDef } from '../src/sim/track.ts';
import { COURSES } from '../src/tracks/index.ts';
import { VEHICLES } from '../src/sim/vehicles.ts';

// Owner playtest 2026-12-10: "some of the green have no colliders so I just fall through". A no-walls branch
// (a ledge) was a drop along its whole length, even where it sits on the grass, and off a high one you sank
// 7 m through the grass under it before you were put back.
const v = VEHICLES.buggy;

/** The straight test loop with one no-walls branch on the right from s 200 to 600, rising 4 m. */
function ledge(): Track {
  const points: TrackDef['points'] = [];
  for (let z = 0; z <= 1000; z += 100) points.push([0, 0, z]);
  points.push([164, 0, 1100], [328, 0, 1000], [328, 0, 900], [328, 0, 600], [328, 0, 300], [328, 0, 0], [164, 0, -100]);
  const base = { id: 's', name: 's', laps: 3, points, width: 14, shoulder: 6, itemRows: [], props: [] };
  const L = buildTrack(base).length;
  return buildTrack({ ...base, branches: [{ name: 'B', from: 200 / L, to: 600 / L, offset: 30, width: 6, ramp: 0.3, rise: 4, edge: 'drop' }] });
}

/** Drive off the branch's right edge at s; the lowest the kart got under the ground drawn there, and whether it was put back. */
function offEdge(t: Track, s: number) {
  const at = t.branchAt(0, s);
  const k = spawnKart(t, s, at.o);
  k.route = 1; k.y = t.at(s).y + at.dy; k.speed = 15; k.heading -= 0.8;
  let under = 0, back = false, air = false;
  for (let i = 0; i < 120 && !back; i++) {
    const s0 = k.s;
    stepKart(k, { ...NEUTRAL, gas: true }, v, t);
    if (k.s < s0 - 5) { back = true; break; }
    air ||= k.air;
    const floor = t.at(k.s).y + ledgeFloor(t.branchAt(0, k.s).dy);
    under = Math.max(under, floor - k.y);
  }
  return { under, back, air };
}

test('ledges: a no-walls branch low on the grass holds you at its edge (no drop to fall through)', () => {
  const t = ledge();
  const s = [...Array(400).keys()].map((i) => 200 + i).find((d) => { const at = t.branchAt(0, d); return at.dy > 0.2 && at.dy < LEDGE_MIN - 0.3 && t.lanes(d)[0].hi < t.lanes(d)[1].lo; })!;
  assert.ok(s, 'a low stretch clear of the main road');
  const r = offEdge(t, s);
  assert.ok(!r.air && !r.back, `held at the edge (air ${r.air}, put back ${r.back})`);
});

test('ledges: off a high one you fall onto the ground drawn under it and are put back, never through it', () => {
  const r = offEdge(ledge(), 400);
  assert.ok(r.air && r.back, 'fell and was put back');
  assert.ok(r.under < 0.15, `sank ${r.under.toFixed(2)} m into the ground`);
});

test('ledges: on every course, a no-walls branch is only a drop where it stands at least LEDGE_MIN up, and never on its way back down', () => {
  for (const c of COURSES) {
    const t = buildTrack(c.def!);
    (c.def!.branches ?? []).forEach((b, bi) => {
      if (b.edge !== 'drop') return;
      for (let s = b.from * t.length + 0.5; s < b.to * t.length; s += 1) {
        const lane = t.lanes(s).find((l) => l.route === bi + 1);
        const dy = t.branchAt(bi, s).dy, down = s > (b.from + b.to) / 2 * t.length && dy < (b.rise ?? 0) - 0.01;
        if (lane) assert.equal(lane.drop, dy >= LEDGE_MIN && !down, `${c.id} ${b.name} at ${s.toFixed(0)} m`);
      }
    });
  }
});

test('ledges: off a high one where it comes down, you keep falling (never snapped back up onto it as it drops below LEDGE_MIN)', () => {
  const t = buildTrack(COURSES.find((c) => c.id === 'coast')!.def!), b = t.def.branches![0]; // the Cliff path, where it was seen
  let tried = 0;
  for (let s = (b.from + b.to) / 2 * t.length; s < b.to * t.length; s += 2) {
    const at = t.branchAt(0, s);
    if (at.dy < 2 || at.dy > 4) continue;
    tried++;
    for (const turn of [0.9, 1.3]) for (const side of [-1, 1]) {
      const k = spawnKart(t, s, at.o);
      k.route = 1; k.y = t.at(s).y + at.dy; k.speed = 22; k.heading += side * turn;
      let lat = k.lateral;
      for (let i = 0; i < 90; i++) {
        const s0 = k.s;
        stepKart(k, { ...NEUTRAL, gas: true }, v, t);
        if (k.s < s0 - 5) break; // put back
        assert.ok(Math.abs(k.lateral - lat) < 1, `snapped ${(k.lateral - lat).toFixed(1)} m sideways at ${k.s.toFixed(0)} m (off at ${s} m)`);
        lat = k.lateral;
      }
    }
  }
  assert.ok(tried > 0, 'found the stretch where it comes down');
});

test('ledges (v2.3): cutting across from the top of the Coast cliff path\'s descent to the main road never drops you on the grass', () => {
  const c = COURSES.find((x) => x.id === 'coast')!, t = buildTrack(c.def!), L = t.length, b = c.def!.branches![0];
  const s = b.from * L + 0.6 * (b.to - b.from) * L; // the top of the way back down
  for (const speed of [20, 35]) for (const turn of [0.15, 0.3, 0.5]) {
    const at = t.branchAt(0, s), k = spawnKart(t, s, at.o);
    k.route = 1; k.y = t.at(s).y + at.dy; k.speed = speed; k.heading -= turn; // toward the main road
    for (let i = 0; i < 400; i++) {
      const s0 = k.s;
      stepKart(k, { ...NEUTRAL, gas: true }, v, t);
      assert.ok(k.s >= s0 - 5, `sent back at ${s0.toFixed(0)} m (speed ${speed}, turn ${turn})`);
    }
    assert.equal(k.route, 0, 'carried on along the main road');
  }
});

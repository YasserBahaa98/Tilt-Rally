import assert from 'node:assert/strict';
import test from 'node:test';
import { autopilot } from '../src/sim/input.ts';
import { fire, placeBoxes, stepShots } from '../src/sim/items.ts';
import { DT, NEUTRAL, spawnKart, stepKart, type KartState } from '../src/sim/kart.ts';
import { Race, updateGates } from '../src/sim/race.ts';
import { buildTrack, hazardAt, type Track, type TrackDef } from '../src/sim/track.ts';
import { COURSES } from '../src/tracks/index.ts';
import { VEHICLES } from '../src/sim/vehicles.ts';

const v = VEHICLES.buggy;
const courses = COURSES.map((c) => ({ id: c.id, def: c.def!, t: buildTrack(c.def!) }));
const ALL = 0xff;

/** The straight test loop with one branch on the right from s 200 to 600. */
function branched(b: Partial<TrackDef['branches'] extends (infer B)[] | undefined ? B : never> = {}): Track {
  const points: TrackDef['points'] = [];
  for (let z = 0; z <= 1000; z += 100) points.push([0, 0, z]);
  points.push([164, 0, 1100], [328, 0, 1000], [328, 0, 900], [328, 0, 600], [328, 0, 300], [328, 0, 0], [164, 0, -100]);
  const L = buildTrack({ id: 's', name: 's', laps: 3, points, width: 14, shoulder: 6, itemRows: [], props: [] }).length;
  return buildTrack({ id: 's', name: 's', laps: 3, points, width: 14, shoulder: 6, itemRows: [], props: [],
    branches: [{ name: 'B', from: 200 / L, to: 600 / L, offset: 30, width: 6, ramp: 0.3, ...b }] });
}
/** Lateral of branch 0's centre at s. */
const mid = (t: Track, s: number) => t.branchAt(0, s).o;

test('every branch: its centre line projects back onto the main road at the same lap distance', () => {
  for (const { id, def, t } of courses) (def.branches ?? []).forEach((b, bi) => {
    for (let s = b.from * t.length + 1; s < b.to * t.length - 1; s += 2) {
      const p = t.at(s), o = t.branchAt(bi, s).o, q = t.project(p.x - p.tz * o, p.z + p.tx * o);
      assert.ok(Math.abs(q.s - s) < 1.5 && Math.abs(q.lateral - o) < 0.5, `${id} ${b.name} at ${s.toFixed(0)}`);
    }
  });
});

/** Seconds per lap for an autopilot that takes exactly the branches in `pick` (bit b = branch b), from a flying start. */
function lapTime(t: Track, pick: number) {
  const k = spawnKart(t, 0, 0);
  let ticks = 0, laps = 0, prev = 0, on = 0, back = 0, start = 0;
  t.gates.fill(0);
  // A gated branch (v2.3) is timed with a boost carried into its mouth; the main-road lap gets the same boost at the same place.
  const boostAt = (t.def.branches ?? []).flatMap((b, bi) => (b.gate ? [t.mouth(bi)[0] - 25] : []));
  for (; ticks < 60 * 200 && laps < 3; ticks++) {
    updateGates(t, [k], DT);
    stepKart(k, autopilot(k, t, v, pick), v, t);
    for (const s of boostAt) if (prev < s && k.s >= s) k.boost = 1;
    if (k.route > 0) on++;
    if (k.s - prev < -t.length / 2) { laps++; if (laps === 1) { start = ticks; on = 0; } } else if (k.s - prev < -5 && laps > 0) back++;
    prev = k.s;
  }
  return { secs: (ticks - start) / 60 / 2, on, back };
}

test('every route: the autopilot takes it cleanly, and it saves 0.5-1.3 s a lap over the main road (worth the risk, not a must)', () => {
  for (const { id, def, t } of courses) {
    const main = lapTime(t, 0);
    assert.equal(main.on, 0, `${id}: main never on a branch`);
    (def.branches ?? []).forEach((b, bi) => {
      const alt = lapTime(t, 1 << bi), gain = main.secs - alt.secs;
      assert.ok(alt.on > 150, `${id} ${b.name}: took it (${alt.on} ticks)`);
      assert.equal(alt.back, 0, `${id} ${b.name}: no respawns`);
      assert.ok(gain >= 0.5 && gain <= 1.3, `${id} ${b.name}: saves ${gain.toFixed(2)} s`);
    });
  }
});

test('route rules: no fork before 0.15 of the lap (the start bunch spreads first), no two overlap, item rows kept or mirrored', () => {
  for (const { id, def } of courses) {
    const bs = [...(def.branches ?? [])].sort((p, q) => p.from - q.from);
    bs.forEach((b, i) => {
      assert.ok(b.from >= 0.15, `${id} ${b.name} forks at ${b.from}`);
      if (i > 0) assert.ok(b.from >= bs[i - 1].to, `${id}: ${b.name} overlaps ${bs[i - 1].name}`);
      if (def.itemRows.some((r) => r > b.from && r < b.to)) assert.ok((b.items ?? []).length > 0, `${id} ${b.name} skips an item row`);
    });
  }
});

test('a branch is level with the main road where they meet, and only rises once clear of it', () => {
  const t = branched({ rise: 5 });
  for (let s = 150; s < 650; s += 1) {
    const [main, br] = t.lanes(s);
    if (br && br.lo <= main.hi) assert.equal(br.dy, 0, `overlap at ${s}`);
  }
  assert.ok(t.lanes(400)[1].dy > 4.9);
});

test('branch walls hold you on the branch; you cannot drive through the divider', () => {
  const t = branched();
  const k = spawnKart(t, 400, mid(t, 400));
  k.route = 1; k.speed = 25; k.heading += 0.6; // aimed at the divider (left)
  for (let i = 0; i < 60; i++) {
    stepKart(k, { ...NEUTRAL, gas: true }, v, t);
    const lane = t.lanes(k.s)[1];
    assert.ok(k.route === 1 && k.lateral >= lane.lo - 1e-6, `tick ${i}: lateral ${k.lateral.toFixed(2)}`);
  }
});

test('a no-walls branch: drive off the edge and you fall, then go back to the main road behind', () => {
  const t = branched({ edge: 'drop', rise: 4 });
  const k = spawnKart(t, 400, mid(t, 400));
  k.route = 1; k.y = t.at(400).y + 4; k.speed = 20; k.heading -= 0.8; // off the right edge
  let fell = false, back: KartState | null = null;
  for (let i = 0; i < 120 && !back; i++) {
    const s0 = k.s;
    stepKart(k, { ...NEUTRAL, gas: true }, v, t);
    fell ||= k.air;
    if (k.s < s0 - 5) back = { ...k };
  }
  assert.ok(fell && back, 'fell and was put back');
  assert.equal(back!.route, 0);
  assert.ok(Math.abs(back!.lateral) < 1);
});

test('a no-walls branch over lava: falling off is a lava respawn (on the main road, from a stop, guarded)', () => {
  const t = branched({ edge: 'drop', rise: 3, lava: true });
  const k = spawnKart(t, 400, mid(t, 400));
  k.route = 1; k.y = t.at(400).y + 3; k.speed = 20; k.heading -= 0.8;
  for (let i = 0; i < 120; i++) { const s0 = k.s; stepKart(k, { ...NEUTRAL, gas: true }, v, t); if (k.s < s0 - 5) break; }
  assert.equal(k.route, 0);
  assert.ok(k.speed < 1, `from a stop (${k.speed.toFixed(1)})`);
  assert.ok(k.guard > 2.9);
});

test('lap distance on a branch is the main road\'s: it keeps climbing through the branch', () => {
  const t = branched();
  const k = spawnKart(t, 150, 0);
  k.speed = v.top;
  let last = k.s, on = 0;
  for (let i = 0; i < 60 * 14 && k.s < 650; i++) {
    stepKart(k, autopilot(k, t, v, ALL), v, t);
    if (k.route) on++;
    assert.ok(k.s >= last - 0.5, `went back at ${k.s}`);
    last = k.s;
  }
  assert.ok(on > 200 && k.s >= 650);
});

test('race places count karts on a branch by lap distance like everyone else', () => {
  const t = branched();
  const race = new Race(t, [{ seat: 1, vehicle: 'buggy' }, { seat: 2, vehicle: 'buggy' }], 1);
  race.phase = 'racing';
  const [a, b] = race.racers;
  Object.assign(a.k, spawnKart(t, 420, mid(t, 420)), { route: 1 }); a.lap = 0;
  Object.assign(b.k, spawnKart(t, 400, 0)); b.lap = 0;
  race.step([NEUTRAL, NEUTRAL]);
  assert.equal(a.place, 1);
});

test('branch item rows sit across the branch road, at its height', () => {
  const t = buildTrack(COURSES.find((c) => c.id === 'battery')!.def!);
  const b = t.def.branches![0], boxes = placeBoxes(t).slice(t.def.itemRows.length * 5);
  assert.equal(boxes.length, 3 * b.items!.length);
  for (const box of boxes) {
    const p = t.project(box.x, box.z), lane = t.laneAt(p.s, p.lateral, 1)!;
    assert.equal(lane.route, 1);
    assert.ok(Math.abs(p.lateral - lane.centre) <= b.width / 2);
  }
});

test('an orb fired down a branch bounces off its walls and stays on it', () => {
  const t = branched();
  const k = spawnKart(t, 380, mid(t, 380));
  k.route = 1; k.speed = 20; k.heading -= 0.5;
  const shots = [fire('orb', k, 0, false, t)!];
  for (let i = 0; i < 90 && shots.length; i++) {
    stepShots(shots, [], t);
    const p = t.project(shots[0].x, shots[0].z), lanes = t.lanes(p.s);
    if (p.s > 560) break;
    const lane = lanes.find((l) => l.route === shots[0].route)!;
    assert.ok(p.lateral >= lane.lo - 0.01 && p.lateral <= lane.hi + 0.01, `tick ${i}`);
  }
});

test('narrow stretches: the road and the walls close in, and back out after', () => {
  for (const { id, def, t } of courses) {
    const nr = def.narrows![0], s = ((nr.from + nr.to) / 2) * t.length;
    assert.ok(t.halfWidthAt(s) <= nr.width / 2 + 1e-6 && t.wallAt(s) < t.wall - 4, id);
    assert.equal(t.halfWidthAt(nr.from * t.length - 30), t.halfWidth, id);
  }
});

test('every course has a drift corner: flat out on grip scrapes the wall, the drift line is clean and faster', () => {
  for (const { id, def, t } of courses) {
    const nr = def.narrows![0];
    const run = (drift: boolean) => {
      const k = spawnKart(t, nr.from * t.length - 90, 0);
      k.speed = v.top;
      let ticks = 0, walls = 0;
      for (; ticks < 1200 && k.s < nr.to * t.length + 20; ticks++) {
        const a = autopilot(k, t, v);
        stepKart(k, { ...a, gas: true, brake: false, drift: drift && (Math.abs(a.steer) > 0.35 || (k.driftDir !== 0 && Math.abs(a.steer) > 0.1)) }, v, t);
        if (k.walled) walls++;
      }
      return { ticks, walls };
    };
    const grip = run(false), drift = run(true);
    assert.ok(grip.walls > 0, `${id}: grip line touched the wall`);
    assert.equal(drift.walls, 0, `${id}: drift line clean`);
    assert.ok(drift.ticks < grip.ticks - 20, `${id}: drift ${drift.ticks} vs grip ${grip.ticks}`);
  }
});

test('moving hazards: each course has one; it crosses the road, and driving into it spins you out once per pass', () => {
  for (const { id, def, t } of courses) {
    const h = def.hazards![0], lats = [0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => hazardAt(t, h, (i / 8) * h.period).lateral);
    assert.ok(Math.min(...lats) < -t.wall && Math.max(...lats) > t.wall, `${id}: crosses wall to wall`);
  }
  const { t, def } = courses[0], h = def.hazards![0];
  const race = new Race(t, [{ seat: 1, vehicle: 'buggy' }], 1);
  race.phase = 'racing';
  // Park on its path at the moment it's mid-road.
  race.tick = Math.round((h.period / 2) * 60) - 1;
  const at = hazardAt(t, h, (race.tick + 1) / 60);
  Object.assign(race.racers[0].k, spawnKart(t, at.s, at.lateral));
  race.step([NEUTRAL]);
  assert.ok(race.racers[0].k.spin > 0);
  assert.ok(race.events.some((e) => e.t === 'hit'));
  race.racers[0].k.spin = 0;
  race.step([NEUTRAL]);
  assert.equal(race.racers[0].k.spin, 0, 'one knock per pass');
});

test('no branch runs over a pit', () => {
  for (const { id, def, t } of courses) for (const b of def.branches ?? []) for (let s = b.from * t.length; s < b.to * t.length; s += 1) assert.ok(!t.gapAt(s), id);
});

test('leaving a branch at its exit onto the main road puts you back on the main road (its zones and hazards apply again)', () => {
  const t = branched();
  const s = 595; // near the end the branch's road lies across the main road's
  assert.equal(t.laneAt(s, t.branchAt(0, s).o, 1)?.route, 0);
  assert.equal(t.laneAt(400, t.branchAt(0, 400).o, 1)?.route, 1, 'still on it where it is its own road');
});

/** Drive straight along branch 0 from s0 at a held speed; returns where the kart ended and whether it went back to the main road. */
function runBranch(t: Track, s0: number, speed: number, ticks = 90) {
  const k = spawnKart(t, s0, mid(t, s0));
  k.route = 1; k.speed = speed;
  let fell = false;
  for (let i = 0; i < ticks; i++) {
    k.speed = Math.max(k.speed, k.air ? 0 : speed); // hold the speed on the ground (gas alone would not)
    const before = k.route;
    stepKart(k, { ...NEUTRAL, gas: true }, v, t);
    if (before === 1 && k.route === 0 && k.s < s0 + 20) fell = true;
  }
  return { k, fell };
}

test('a gap on a branch: fast enough and you fly it, too slow and you drop in and go back to the main road', () => {
  const t = branched({ gaps: [{ from: 0.5, to: 0.5 + 7 / 400 }] }); // 7 m, mid-branch (the branch is 400 m)
  assert.ok(t.branchGapAt(0, 400 + 2) && !t.branchGapAt(0, 390) && !t.branchGapAt(0, 410));
  const fast = runBranch(t, 360, 34, 150);
  assert.ok(!fast.fell && fast.k.route === 1 && fast.k.s > 420, `fast: route ${fast.k.route} s ${fast.k.s.toFixed(0)}`);
  const slow = runBranch(t, 380, 16);
  assert.ok(slow.fell, 'slow drops in');
});


test('a mine dropped over a branch gap falls into it (no mine hanging in the air)', () => {
  const t = branched({ gaps: [{ from: 0.5, to: 0.5 + 7 / 400 }] });
  const k = spawnKart(t, 406, mid(t, 406)); // the mine lands 3 m behind: s 403, inside the gap
  k.route = 1;
  assert.equal(fire('mine', k, 1, false, t), null);
  const k2 = spawnKart(t, 380, mid(t, 380)); k2.route = 1;
  assert.ok(fire('mine', k2, 1, false, t), 'clear of the gap it is dropped as usual');
});

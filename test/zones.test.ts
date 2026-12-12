import assert from 'node:assert/strict';
import test from 'node:test';
import { NEUTRAL, spawnKart, stepKart, type Input } from '../src/sim/kart.ts';
import { VEHICLES } from '../src/sim/vehicles.ts';
import { straightTrack } from './helpers.ts';

const v = VEHICLES.buggy;
const gas: Input = { ...NEUTRAL, gas: true };
/** A straight track with one zone from s0 to s1 metres. */
function withZone(kind: 'boost' | 'ice' | 'belt' | 'lava', s0: number, s1: number, lat?: [number, number]) {
  const t = straightTrack();
  t.def.zones = [{ kind, from: s0 / t.length, to: s1 / t.length, lat }];
  return t;
}

test('zoneAt finds a zone by distance and lateral position', () => {
  const t = withZone('ice', 200, 300, [-3, 3]);
  assert.equal(t.zoneAt(250, 0), 'ice');
  assert.equal(t.zoneAt(250, 5), null);
  assert.equal(t.zoneAt(350, 0), null);
});

test('a boost pad gives a boost when you drive over it', () => {
  const t = withZone('boost', 150, 154);
  const k = spawnKart(t, 140, 0);
  k.speed = 20;
  let boosted = false;
  for (let i = 0; i < 60; i++) { stepKart(k, gas, v, t); boosted ||= k.boost > 0.5; }
  assert.ok(boosted);
});

test('ice: the same full-lock turn changes heading much less', () => {
  const turn = (iced: boolean) => {
    const t = iced ? withZone('ice', 100, 900) : straightTrack();
    const k = spawnKart(t, 300, 0);
    k.speed = 20;
    const h0 = k.heading;
    for (let i = 0; i < 20; i++) stepKart(k, { ...gas, steer: 1 }, v, t);
    return Math.abs(k.heading - h0);
  };
  assert.ok(turn(true) < turn(false) * 0.6);
});

test('a conveyor belt pushes you along: coasting on it you speed up', () => {
  const t = withZone('belt', 200, 400);
  const k = spawnKart(t, 210, 0);
  k.speed = 10;
  for (let i = 0; i < 60; i++) stepKart(k, NEUTRAL, v, t);
  assert.ok(k.speed > 10);
});

test('landing in lava respawns you before it, never on it', () => {
  const t = withZone('lava', 300, 320);
  const k = spawnKart(t, 250, 0);
  k.speed = 25;
  let respawned = false, last = k.s;
  for (let i = 0; i < 180; i++) {
    stepKart(k, gas, v, t);
    assert.notEqual(t.zoneAt(k.safeS, 0), 'lava', 'safeS never on lava');
    if (k.s < last - 5) respawned = true;
    last = k.s;
  }
  assert.ok(respawned);
});

test('flying over lava is fine: no respawn while airborne', () => {
  const t = withZone('lava', 300, 320);
  const k = spawnKart(t, 305, 0);
  k.air = true; k.y = 5; k.vy = 3; k.speed = 25;
  stepKart(k, gas, v, t);
  assert.ok(k.s > 305);
});

test('falling in the Gearworks lava never traps you: you come back fast enough to clear the jump (every vehicle, even shrunk)', async () => {
  const { buildTrack } = await import('../src/sim/track.ts');
  const { gearworks } = await import('../src/tracks/gearworks.ts');
  const { autopilot } = await import('../src/sim/input.ts');
  const t = buildTrack(gearworks);
  const lavaEnd = gearworks.gaps![0].to * t.length;
  for (const id of Object.keys(VEHICLES) as (keyof typeof VEHICLES)[]) {
    const k = spawnKart(t, lavaEnd - 60, 0);
    k.speed = 12; k.shrink = 10; // crawling up to the jump in low-power mode: it will fall in
    let past = false;
    for (let i = 0; i < 60 * 20 && !past; i++) {
      stepKart(k, autopilot(k, t), VEHICLES[id], t);
      past = k.s > lavaEnd + 5 && k.s < lavaEnd + 100;
    }
    assert.ok(past, `${id} stuck at the lava`);
  }
});

test('a conveyor belt speeds you up even at top speed', () => {
  const run = (belt: boolean) => {
    const t = belt ? withZone('belt', 100, 900) : straightTrack();
    const k = spawnKart(t, 150, 0);
    k.speed = v.top;
    for (let i = 0; i < 120; i++) stepKart(k, gas, v, t);
    return k.speed;
  };
  assert.ok(run(true) > run(false) + 2);
});

/** Drive at the Gearworks pit from 120 m out at a top-speed factor: past it without a respawn? */
async function jump(id: keyof typeof VEHICLES, mul: number, pad: boolean) {
  const { buildTrack } = await import('../src/sim/track.ts');
  const { gearworks } = await import('../src/tracks/gearworks.ts');
  const { autopilot } = await import('../src/sim/input.ts');
  const g = gearworks.gaps![0];
  const t = buildTrack({ ...gearworks, zones: pad ? gearworks.zones : gearworks.zones!.filter((z) => z.kind !== 'boost') });
  const veh = { ...VEHICLES[id], top: VEHICLES[id].top * mul };
  const k = spawnKart(t, g.from * t.length - 120, 0);
  k.speed = veh.top;
  for (let i = 0; i < 60 * 8; i++) {
    const before = k.s;
    stepKart(k, autopilot(k, t), veh, t);
    if (k.s < before - 10 || k.guard > 0) return false; // respawned: fell in
    if (k.s > g.to * t.length + 20 && !k.air) return true;
  }
  return false;
}

test('the Gearworks pit is a real hole: the road inside drops well below the lip, lava wall to wall', async () => {
  const { buildTrack } = await import('../src/sim/track.ts');
  const { gearworks } = await import('../src/tracks/gearworks.ts');
  const t = buildTrack(gearworks), g = gearworks.gaps![0], mid = ((g.from + g.to) / 2) * t.length;
  assert.ok(t.at(g.from * t.length - 2).y - t.at(mid).y > 6);
  assert.ok(t.gapAt(mid) && !t.gapAt(g.from * t.length - 3));
  assert.equal(t.zoneAt(mid, t.wall), 'lava');
});

test('Gearworks pit: every vehicle clears it at full speed, with the run-up pad and (only just) without', async () => {
  for (const id of Object.keys(VEHICLES) as (keyof typeof VEHICLES)[]) {
    assert.ok(await jump(id, 1, true), `${id} fell in with the pad`);
    assert.ok(await jump(id, 1, false), `${id} fell in at full speed`);
  }
});

test('Gearworks pit: at 70% of top speed without the pad, you fall in', async () => {
  // 70%: the Hot Rod's 75% (30.4 m/s) just carries it onto the far lip. Before v2.1 a landing that close to the edge
  // flung the kart skywards (the slope was sampled across the pit), which this test used to count as a fall.
  for (const id of Object.keys(VEHICLES) as (keyof typeof VEHICLES)[]) assert.ok(!(await jump(id, 0.7, false)), `${id} cleared it at 70%`);
});

test('coming up short of a pit puts you back before it, never up onto the far lip', async () => {
  const { buildTrack } = await import('../src/sim/track.ts');
  const t0 = straightTrack();
  const t = buildTrack({ ...t0.def, gaps: [{ from: 300 / t0.length, to: 330 / t0.length, depth: 7 }] });
  const k = spawnKart(t, 290, 0);
  k.speed = 12;
  let back = false;
  for (let i = 0; i < 240 && !back; i++) { stepKart(k, gas, v, t); back = k.s < 290; assert.ok(!(k.s > 330 && k.s < 340 && !k.air), 'climbed onto the far lip'); }
  assert.ok(back);
});

test('a pit can wrap past the start line, like a zone', async () => {
  const { buildTrack } = await import('../src/sim/track.ts');
  const t0 = straightTrack();
  const t = buildTrack({ ...t0.def, gaps: [{ from: 0.99, to: 0.01, depth: 5 }] });
  assert.ok(t.gapAt(0) && t.gapAt(t.length * 0.995) && !t.gapAt(t.length * 0.5));
});

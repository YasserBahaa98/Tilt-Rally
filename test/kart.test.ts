import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DT, NEUTRAL, TIER_BOOST, driftTier, spawnKart, stepKart, type Input } from '../src/sim/kart.ts';
import { VEHICLES } from '../src/sim/vehicles.ts';
import { straightTrack } from './helpers.ts';

const v = VEHICLES.buggy;
const ticks = (sec: number) => Math.round(sec / DT);
const drive = (inp: Partial<Input>): Input => ({ ...NEUTRAL, ...inp });

test('gas reaches top speed and never overshoots it', () => {
  const t = straightTrack(), k = spawnKart(t, 150, 0);
  let max = 0;
  for (let i = 0; i < ticks(10); i++) { stepKart(k, drive({ gas: true }), v, t); max = Math.max(max, k.speed); }
  assert.ok(k.speed > v.top * 0.97, `speed ${k.speed}`);
  assert.ok(max <= v.top * 1.01, `max ${max}`);
});

test('brake stops the kart within 2 s, then reverses slowly', () => {
  const t = straightTrack(), k = spawnKart(t, 150, 0);
  for (let i = 0; i < ticks(6); i++) stepKart(k, drive({ gas: true }), v, t);
  for (let i = 0; i < ticks(2); i++) stepKart(k, drive({ brake: true }), v, t);
  assert.ok(k.speed <= 0, `speed ${k.speed}`);
  for (let i = 0; i < ticks(5); i++) stepKart(k, drive({ brake: true }), v, t);
  assert.ok(k.speed >= -8 - 1e-9 && k.speed < -5, `reverse ${k.speed}`);
});

test('steering right lowers the heading (three.js: +y rotation turns left), left raises it', () => {
  const t = straightTrack(40);
  for (const [steer, sign] of [[1, -1], [-1, 1]] as const) {
    const k = spawnKart(t, 150, 0);
    for (let i = 0; i < ticks(3); i++) stepKart(k, drive({ gas: true }), v, t);
    const h0 = k.heading;
    for (let i = 0; i < 20; i++) stepKart(k, drive({ gas: true, steer }), v, t);
    assert.ok(Math.sign(k.heading - h0) === sign, `steer ${steer}: ${k.heading - h0}`);
  }
});

test('a long drift releases a tier-3 mini-turbo; a short one gives nothing', () => {
  const t = straightTrack(120);
  const run = (holdSec: number) => {
    const k = spawnKart(t, 200, 0);
    for (let i = 0; i < ticks(3); i++) stepKart(k, drive({ gas: true }), v, t);
    for (let i = 0; i < ticks(holdSec); i++) stepKart(k, drive({ gas: true, drift: true, steer: 1 }), v, t);
    stepKart(k, drive({ gas: true }), v, t);
    return k.boost;
  };
  assert.ok(run(2.5) >= TIER_BOOST[3] - DT, `long ${run(2.5)}`);
  assert.equal(run(0.3), 0);
});

test('driftTier thresholds', () => {
  assert.equal(driftTier(0.59), 0);
  assert.equal(driftTier(0.6), 1);
  assert.equal(driftTier(1.3), 2);
  assert.equal(driftTier(2.2), 3);
});

test('off-road top speed is under half of top', () => {
  const t = straightTrack(), k = spawnKart(t, 150, t.halfWidth + 3);
  for (let i = 0; i < ticks(10); i++) stepKart(k, drive({ gas: true }), v, t);
  assert.ok(k.offroad, 'still off-road');
  assert.ok(k.speed < v.top * 0.5, `speed ${k.speed}`);
});

test('the wall holds: driving into it never ends a tick past it', () => {
  const t = straightTrack(), k = spawnKart(t, 150, 0);
  k.heading -= 0.6; // angled to the right, into the right-hand wall
  let worst = 0;
  for (let i = 0; i < ticks(5); i++) { stepKart(k, drive({ gas: true }), v, t); worst = Math.max(worst, Math.abs(k.lateral)); }
  assert.ok(worst <= t.wall + 0.01, `worst ${worst}`);
});

test('a kart flung far off the track, or with NaN state, is put back on the road', () => {
  const t = straightTrack();
  const far = spawnKart(t, 180, 0);
  far.x = 1e4;
  const nan = spawnKart(t, 180, 0);
  nan.speed = NaN;
  for (const k of [far, nan]) {
    stepKart(k, drive({ gas: true }), v, t);
    assert.ok(Math.abs(k.lateral) <= t.halfWidth, `lateral ${k.lateral}`);
    for (const val of Object.values(k)) if (typeof val === 'number') assert.ok(Number.isFinite(val), JSON.stringify(k));
  }
});

test("flat out over Sunset Coast's crest, the kart leaves the ground and lands again", async () => {
  const { buildTrack } = await import('../src/sim/track.ts');
  const { coast } = await import('../src/tracks/coast.ts');
  const { autopilot } = await import('../src/sim/input.ts');
  const t = buildTrack(coast), k = spawnKart(t, 0, 0);
  let air = 0, flights = 0, wasAir = false;
  for (let i = 0; i < ticks(34); i++) { // one lap at milestone-2 speeds
    stepKart(k, autopilot(k, t, v), v, t);
    if (k.air) air++;
    if (k.air && !wasAir) flights++;
    wasAir = k.air;
  }
  assert.ok(air >= 10, `air ticks ${air}`);
  assert.ok(!k.air, 'landed');
  assert.equal(flights, 1, 'one clean jump, no bouncing after the landing');
});

test('a 2° graze along the wall at top speed keeps most of the speed (walls are not glue)', () => {
  const t = straightTrack(14, 0), k = spawnKart(t, 150, t.wall - 0.5); // no shoulder: road right up to the wall
  for (let i = 0; i < ticks(6); i++) stepKart(k, drive({ gas: true }), v, t); // up to speed, straight along the wall
  const before = k.speed;
  k.heading -= (2 * Math.PI) / 180; // 2° into the right-hand wall
  let touched = false;
  for (let i = 0; i < ticks(1.5); i++) { stepKart(k, drive({ gas: true }), v, t); touched ||= Math.abs(k.lateral) >= t.wall - 1e-6; }
  assert.ok(touched, 'reached the wall');
  assert.ok(k.speed > before * 0.8, `${k.speed.toFixed(1)} of ${before.toFixed(1)}`);
});

test('a head-on hit still costs real speed', () => {
  const t = straightTrack(), k = spawnKart(t, 150, 0);
  for (let i = 0; i < ticks(6); i++) stepKart(k, drive({ gas: true }), v, t);
  k.heading -= Math.PI / 3; // 60° at the wall
  let min = k.speed;
  for (let i = 0; i < ticks(1); i++) { stepKart(k, drive({ gas: true }), v, t); min = Math.min(min, k.speed); }
  assert.ok(min < v.top * 0.7, `min ${min}`);
});

test('releasing a drift off the gas still fires the mini-turbo (the charge you saw is the boost you get)', () => {
  const t = straightTrack(120), k = spawnKart(t, 200, 0);
  for (let i = 0; i < ticks(3); i++) stepKart(k, drive({ gas: true }), v, t);
  for (let i = 0; i < ticks(2.5); i++) stepKart(k, drive({ gas: true, drift: true, steer: 1 }), v, t);
  assert.ok(driftTier(k.driftCharge) >= 2, 'charged');
  const s0 = k.speed;
  stepKart(k, NEUTRAL, v, t); // let go of Drift and Gas together
  assert.ok(k.boost > 0, 'boost');
  assert.ok(k.speed > s0, `kicked from ${s0} to ${k.speed}`);
});

test('Buggy and Hot Rod lap Sunset Coast within 5% of each other (wide turns cost the Hot Rod)', async () => {
  const { buildTrack } = await import('../src/sim/track.ts');
  const { coast } = await import('../src/tracks/coast.ts');
  const { autopilot } = await import('../src/sim/input.ts');
  const t = buildTrack(coast);
  const lap = (id: 'buggy' | 'hotrod') => {
    const k = spawnKart(t, 0, 0);
    let dist = 0, prev = k.s;
    for (let i = 0; i < ticks(200); i++) {
      stepKart(k, autopilot(k, t, VEHICLES[id]), VEHICLES[id], t);
      let d = k.s - prev;
      if (d < -t.length / 2) d += t.length;
      dist += d; prev = k.s;
      if (dist >= t.length * 2) return i / 60; // two laps from a standing start
    }
    return Infinity;
  };
  const b = lap('buggy'), h = lap('hotrod');
  assert.ok(Math.abs(b - h) / Math.min(b, h) < 0.05, `buggy ${b.toFixed(1)} s, hot rod ${h.toFixed(1)} s`);
});

test('all six vehicles lap Clockwork Coast within 7% of the Buggy (each trade-off, none strictly better)', async () => {
  const { buildTrack } = await import('../src/sim/track.ts');
  const { coast } = await import('../src/tracks/coast.ts');
  const { autopilot } = await import('../src/sim/input.ts');
  const t = buildTrack(coast);
  const lap = (id: keyof typeof VEHICLES) => {
    const k = spawnKart(t, 0, 0);
    let dist = 0, prev = k.s;
    for (let i = 0; i < ticks(200); i++) {
      stepKart(k, autopilot(k, t, VEHICLES[id]), VEHICLES[id], t);
      let d = k.s - prev;
      if (d < -t.length / 2) d += t.length;
      dist += d; prev = k.s;
      if (dist >= t.length * 2) return i / 60;
    }
    return Infinity;
  };
  const ids = ['buggy', 'hotrod', 'zip', 'hover', 'brick', 'moto'] as const;
  const times = Object.fromEntries(ids.map((id) => [id, lap(id)]));
  for (const id of ids) assert.ok(Math.abs(times[id] - times.buggy) / times.buggy < 0.07, JSON.stringify(times));
});

test('a held drift is the fastest way round a tight bend: flat out where grip alone must lift', async () => {
  const { buildTrack } = await import('../src/sim/track.ts');
  const { autopilot } = await import('../src/sim/input.ts');
  const points: [number, number, number][] = [];
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; points.push([25 * Math.cos(a), 0, -25 * Math.sin(a)]); }
  const t = buildTrack({ id: 'tight', name: 'Tight', laps: 3, points, width: 14, shoulder: 6, itemRows: [0.5], props: [] });
  const lap = (drift: boolean) => {
    const k = spawnKart(t, 0, 0);
    k.speed = v.top;
    let dist = 0, prev = k.s, slowest = Infinity;
    for (let i = 0; i < ticks(30); i++) {
      const a = autopilot(k, t, v);
      stepKart(k, drift ? { ...a, drift: true, gas: true, brake: false } : { ...a, drift: false }, v, t);
      let d = k.s - prev; if (d < -t.length / 2) d += t.length;
      dist += d; prev = k.s;
      if (i > 60) slowest = Math.min(slowest, k.speed);
      if (dist >= t.length * 2) return { time: i / 60, slowest };
    }
    return { time: Infinity, slowest };
  };
  const held = lap(true), grip = lap(false);
  assert.ok(held.time < grip.time * 0.95, `drift ${held.time.toFixed(2)} s vs grip ${grip.time.toFixed(2)} s`);
  assert.ok(held.slowest > v.top * 0.85, `drift kept its speed (${held.slowest.toFixed(1)})`);
  assert.ok(grip.slowest < v.top * 0.9, `grip had to lift (${grip.slowest.toFixed(1)})`);
});

test('at top speed a kart turns about half as tightly as it did in milestone 1', () => {
  const k = spawnKart(straightTrack(), 300, 0);
  k.speed = v.top;
  const h0 = k.heading;
  for (let i = 0; i < 30; i++) { stepKart(k, { ...NEUTRAL, gas: true, steer: 1 }, v, straightTrack()); k.speed = v.top; }
  const radius = v.top / (Math.abs(k.heading - h0) / 0.5);
  const oldRadius = 28.5 / (2.3 * (1 - 0.35)); // milestone 1 buggy at its top speed: about 19 m
  assert.ok(radius > oldRadius * 1.7 && radius < oldRadius * 2.4, `radius ${radius.toFixed(1)} m vs ${oldRadius.toFixed(1)} m`);
});

test('starting a drift with a light steer eases in: no sharper than full normal steering at first (no dive into the wall)', () => {
  const t = straightTrack();
  const turn = (input: Input) => {
    const k = spawnKart(t, 300, 0);
    k.speed = v.top;
    const h0 = k.heading;
    for (let i = 0; i < 18; i++) { stepKart(k, input, v, t); k.speed = v.top; }
    return Math.abs(k.heading - h0);
  };
  const fullGrip = turn({ ...NEUTRAL, gas: true, steer: 1 });
  const lightDrift = turn({ ...NEUTRAL, gas: true, steer: 0.3, drift: true });
  assert.ok(lightDrift < fullGrip * 0.9, `light drift ${lightDrift.toFixed(3)} vs full grip ${fullGrip.toFixed(3)} rad`);
});

test('a lost controller mid-drift (phone dropped out) ends the drift with no boost', async () => {
  const { fromPlayer } = await import('../src/sim/input.ts');
  const t = straightTrack(120), k = spawnKart(t, 200, 0);
  for (let i = 0; i < ticks(3); i++) stepKart(k, drive({ gas: true }), v, t);
  for (let i = 0; i < ticks(2.5); i++) stepKart(k, drive({ gas: true, drift: true, steer: 1 }), v, t);
  const s0 = k.speed;
  stepKart(k, fromPlayer(undefined), v, t);
  assert.equal(k.driftDir, 0);
  assert.equal(k.boost, 0);
  assert.ok(k.speed <= s0, 'no kick');
});

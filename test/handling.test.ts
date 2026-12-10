// v2.1 driving mechanics: wall scrapes, drift side grace, counter-steer exit, air control and landing, hit floor,
// post-spin immunity, drift kick, a pad clearing an EMP. Numbers from production/audits/v2/ideas-handling.md and ideas-driving.md.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DT, NEUTRAL, spawnKart, stepKart, type Input, type KartState } from '../src/sim/kart.ts';
import { hitKart } from '../src/sim/items.ts';
import { VEHICLES } from '../src/sim/vehicles.ts';
import { straightTrack } from './helpers.ts';

const v = VEHICLES.buggy;
const ticks = (sec: number) => Math.round(sec / DT);
const drive = (inp: Partial<Input>): Input => ({ ...NEUTRAL, ...inp });

/** A kart at speed on the straight (+z), pointed `deg` degrees towards the right wall and a metre from it. */
function intoWall(deg: number, speed: number, width = 14) {
  const t = straightTrack(width, 0), half = t.halfWidthAt(300); // no shoulder: straight from road to wall
  const k = spawnKart(t, 300, half - 0.3);
  k.heading = -deg * Math.PI / 180; // right steer lowers heading: negative = towards the right wall
  k.speed = speed;
  return { t, k };
}
function hitWall(deg: number, drifting = false) {
  const { t, k } = intoWall(deg, 30);
  if (drifting) { k.driftDir = 1; k.driftCharge = 1; }
  for (let i = 0; i < 90 && !k.walled; i++) stepKart(k, drive({ gas: true, drift: drifting, steer: drifting ? 0.5 : 0 }), v, t);
  return k;
}

test('a glancing wall hit keeps most of the speed; head-on still hurts', () => {
  const k30 = hitWall(30), k90 = hitWall(90);
  assert.ok(k30.walled && k90.walled);
  assert.ok(k30.speed >= 30 * 0.8, `30° kept ${k30.speed}`);
  assert.ok(k90.speed <= 30 * 0.45, `90° kept ${k90.speed}`);
});

test('a scrape under 30° keeps the drift; a harder hit ends it', () => {
  assert.equal(hitWall(15, true).driftDir, 1);
  assert.equal(hitWall(50, true).driftDir, 0);
});

test('the drift side can still flip in its first 0.15 s, then it is locked', () => {
  const t = straightTrack(120), k = spawnKart(t, 150, 0);
  for (let i = 0; i < ticks(3); i++) stepKart(k, drive({ gas: true }), v, t);
  stepKart(k, drive({ gas: true, drift: true, steer: 0.3 }), v, t);
  assert.equal(k.driftDir, 1);
  for (let i = 0; i < ticks(0.06); i++) stepKart(k, drive({ gas: true, drift: true, steer: 0.3 }), v, t);
  for (let i = 0; i < ticks(0.1); i++) stepKart(k, drive({ gas: true, drift: true, steer: -0.8 }), v, t);
  assert.equal(k.driftDir, -1, 'flipped inside the window');
  for (let i = 0; i < ticks(0.3); i++) stepKart(k, drive({ gas: true, drift: true, steer: -0.5 }), v, t);
  for (let i = 0; i < 4; i++) stepKart(k, drive({ gas: true, drift: true, steer: 0.5 }), v, t);
  assert.equal(k.driftDir, -1, 'locked after the window');
});

test('steering hard out of a drift for 0.15 s ends it and fires the boost', () => {
  const t = straightTrack(200), k = spawnKart(t, 150, 0);
  for (let i = 0; i < ticks(3); i++) stepKart(k, drive({ gas: true }), v, t);
  for (let i = 0; i < ticks(1.4); i++) stepKart(k, drive({ gas: true, drift: true, steer: 0.6 }), v, t);
  assert.equal(k.driftDir, 1);
  for (let i = 0; i < ticks(0.2); i++) stepKart(k, drive({ gas: true, drift: true, steer: -1 }), v, t);
  assert.ok(k.boost >= 0.7, `boost ${k.boost}`);
});

test('a brief counter-steer does not end the drift', () => {
  const t = straightTrack(200), k = spawnKart(t, 150, 0);
  for (let i = 0; i < ticks(3); i++) stepKart(k, drive({ gas: true }), v, t);
  for (let i = 0; i < ticks(0.6); i++) stepKart(k, drive({ gas: true, drift: true, steer: 0.6 }), v, t);
  for (let i = 0; i < ticks(0.08); i++) stepKart(k, drive({ gas: true, drift: true, steer: -1 }), v, t);
  assert.equal(k.driftDir, 1);
});

test('steering works a little in the air, and a crooked landing is pulled towards the road', () => {
  const t = straightTrack(40);
  const fly = (steer: number) => {
    const k = spawnKart(t, 300, 0);
    k.speed = 30; k.air = true; k.y = 6; k.vy = 0; k.heading = 0;
    for (let i = 0; i < 20 && k.air; i++) stepKart(k, drive({ gas: true, steer }), v, t);
    return k;
  };
  assert.ok(fly(1).heading < -0.05, 'turned right in the air');
  const k = spawnKart(t, 300, 0);
  k.speed = 30; k.air = true; k.y = 0.3; k.vy = 0; k.heading = 0.3; // 17° off the road
  for (let i = 0; i < 10 && k.air; i++) stepKart(k, drive({ gas: true }), v, t);
  assert.equal(k.air, false);
  assert.ok(Math.abs(k.heading) <= 0.3 * 0.55, `landed at ${k.heading}`);
});

function spunOut(): KartState {
  const t = straightTrack(), k = spawnKart(t, 300, 0);
  k.speed = 35;
  assert.equal(hitKart(k), true);
  for (let i = 0; i < ticks(1); i++) stepKart(k, NEUTRAL, v, t);
  return k;
}

test('a spin-out slows you but does not stop you', () => {
  const k = spunOut();
  assert.ok(k.speed >= 35 * 0.3 * 0.95, `after spin ${k.speed}`);
});

test('a kart cannot be hit again while spinning or for 1 s after', () => {
  const t = straightTrack(), k = spawnKart(t, 300, 0);
  k.speed = 30;
  assert.equal(hitKart(k), true);
  for (let i = 0; i < 10; i++) stepKart(k, NEUTRAL, v, t);
  assert.equal(hitKart(k), false, 'during the spin');
  while (k.spin > 0) stepKart(k, NEUTRAL, v, t);
  for (let i = 0; i < ticks(0.9); i++) stepKart(k, NEUTRAL, v, t);
  assert.equal(hitKart(k), false, '0.9 s after');
  for (let i = 0; i < ticks(0.2); i++) stepKart(k, NEUTRAL, v, t);
  assert.equal(hitKart(k), true, '1.1 s after');
});

test('every drift tier gives an instant kick on release', () => {
  const t = straightTrack(200);
  const kicked = (hold: number) => {
    const k = spawnKart(t, 150, 0);
    for (let i = 0; i < ticks(4); i++) stepKart(k, drive({ gas: true }), v, t);
    for (let i = 0; i < ticks(hold); i++) stepKart(k, drive({ gas: true, drift: true, steer: 0.6 }), v, t);
    stepKart(k, drive({ gas: true }), v, t);
    return k.speed;
  };
  assert.ok(kicked(0.8) >= v.top * 1.03, 'tier 1');
  assert.ok(kicked(1.5) >= v.top * 1.07, 'tier 2');
  assert.ok(kicked(2.4) >= v.top * 1.11, 'tier 3');
});

test('a boost pad shakes off an EMP', () => {
  const t = straightTrack(), k = spawnKart(t, 300, 0);
  k.slow = 2;
  t.zoneAt = () => 'boost';
  stepKart(k, drive({ gas: true }), v, t);
  assert.equal(k.slow, 0);
});

test('weight matters in a bump: a Brick slamming into a Moto slows the Moto (at most 15%), not itself', async () => {
  const { Race, COUNTDOWN } = await import('../src/sim/race.ts');
  const { circleTrack } = await import('./helpers.ts');
  const r = new Race(circleTrack(), [{ seat: 1, vehicle: 'brick' }, { seat: 2, vehicle: 'moto' }], 1);
  for (let i = 0; i < COUNTDOWN; i++) r.step([]);
  const [b, m] = r.racers.map((x) => x.k);
  Object.assign(m, { x: b.x, z: b.z, heading: b.heading, speed: 30 }); // side by side, the Brick sliding in at 6 m/s
  const rx = -Math.cos(b.heading), rz = Math.sin(b.heading); // b's right
  m.x += rx * 1.2; m.z += rz * 1.2;
  Object.assign(b, { speed: 30, slip: 6 });
  b.immune = m.immune = 0;
  r.step([{ ...NEUTRAL, gas: true }, { ...NEUTRAL, gas: true }]);
  assert.ok(m.speed < 30 * 0.97 && m.speed >= 30 * 0.85 - 0.5, `moto ${m.speed}`);
  assert.ok(b.speed >= 30 - 0.5, `brick ${b.speed}`);
});

test('a drifting kart swings tail-out: none at the press, 17° neutral and 26° steering in once eased in', async () => {
  const { driftYaw } = await import('../src/render/karts.ts');
  const deg = (r: number) => Math.abs(r) * 180 / Math.PI;
  assert.equal(Math.abs(driftYaw(1, 0, 0)), 0);
  assert.equal(driftYaw(0, 2, 1), 0);
  assert.ok(deg(Math.abs(driftYaw(1, 0.4, 0))) < 10, 'pressing Drift with the steering level is a small angle');
  assert.ok(deg(Math.abs(driftYaw(-1, 1, -1))) > 40, 'steering fully in takes it to the full angle');
  assert.ok(deg(Math.abs(driftYaw(1, 1, -1))) < 4, 'steering out of the drift straightens the kart');
  assert.ok(driftYaw(1, 1, 0) < 0 && driftYaw(-1, 1, 0) > 0, 'a right drift turns the nose right (heading down)');
});

// Review fixes (PR #16).
test('holding Drift and wiggling the phone does not farm boosts on a straight', () => {
  const t = straightTrack(40), k = spawnKart(t, 150, 0);
  for (let i = 0; i < ticks(3); i++) stepKart(k, drive({ gas: true }), v, t);
  let boosted = 0;
  const n = ticks(8), flip = ticks(0.55);
  for (let i = 0; i < n; i++) {
    const steer = Math.floor(i / flip) % 2 ? -0.75 : 0.75;
    stepKart(k, drive({ gas: true, drift: true, steer }), v, t);
    k.lateral = 0; k.x = 0; // stay on the road: this is about the drift, not the walls
    if (k.boost > 0) boosted++;
  }
  assert.ok(boosted / n < 0.2, `boost uptime ${(100 * boosted / n).toFixed(0)}%`);
});

test('after a counter-steer exit, letting go of Drift and pressing it again starts a new drift', () => {
  const t = straightTrack(200), k = spawnKart(t, 150, 0);
  for (let i = 0; i < ticks(3); i++) stepKart(k, drive({ gas: true }), v, t);
  for (let i = 0; i < ticks(1); i++) stepKart(k, drive({ gas: true, drift: true, steer: 0.6 }), v, t);
  for (let i = 0; i < ticks(0.2); i++) stepKart(k, drive({ gas: true, drift: true, steer: -1 }), v, t);
  assert.equal(k.driftDir, 0);
  stepKart(k, drive({ gas: true, steer: -1 }), v, t);
  stepKart(k, drive({ gas: true, drift: true, steer: -1 }), v, t);
  assert.equal(k.driftDir, -1);
});

test('the drift kick respects an EMP: it never lifts you past the slowed top speed', () => {
  const t = straightTrack(200), k = spawnKart(t, 150, 0);
  for (let i = 0; i < ticks(4); i++) stepKart(k, drive({ gas: true }), v, t);
  k.slow = 3;
  for (let i = 0; i < ticks(2.4); i++) stepKart(k, drive({ gas: true, drift: true, steer: 0.6 }), v, t);
  stepKart(k, drive({ gas: true }), v, t);
  assert.ok(k.speed <= v.top * 0.6 * 1.13 + 0.5, `speed ${k.speed}`);
});

async function sideBySide(light: 'zip' | 'moto', heavy: 'brick' | 'buggy') {
  const { Race, COUNTDOWN } = await import('../src/sim/race.ts');
  const { circleTrack } = await import('./helpers.ts');
  const r = new Race(circleTrack(), [{ seat: 1, vehicle: heavy }, { seat: 2, vehicle: light }], 1);
  for (let i = 0; i < COUNTDOWN; i++) r.step([]);
  const [h, l] = r.racers.map((x) => x.k);
  for (const k of [h, l]) k.immune = 0;
  return { r, h, l };
}

test('a light kart steering into a heavy one loses speed once per contact, not every tick', async () => {
  const { r, h, l } = await sideBySide('zip', 'brick');
  const rx = -Math.cos(h.heading), rz = Math.sin(h.heading);
  Object.assign(l, { x: h.x + rx * 1.2, z: h.z + rz * 1.2, heading: h.heading + 0.17, speed: 30 }); // 10° in, towards the Brick
  h.speed = 30;
  for (let i = 0; i < ticks(0.1); i++) r.step([{ ...NEUTRAL, gas: true }, { ...NEUTRAL, gas: true, steer: -0.3 }]);
  assert.ok(l.speed >= 30 * 0.85 - 0.5, `zip ${l.speed}`);
});

test('a heavy kart rear-ending a light one does not slow the one in front', async () => {
  const { r, h, l } = await sideBySide('moto', 'brick');
  const fx = Math.sin(h.heading), fz = Math.cos(h.heading);
  Object.assign(l, { x: h.x + fx * 1.4, z: h.z + fz * 1.4, heading: h.heading, speed: 25 });
  h.speed = 32;
  r.step([{ ...NEUTRAL, gas: true }, { ...NEUTRAL, gas: true }]);
  assert.ok(l.speed >= 25 - 0.5, `moto ${l.speed}`);
});

test('a shot passes through a spinning kart instead of being used up', async () => {
  const { fire, stepShots } = await import('../src/sim/items.ts');
  const t = straightTrack(), a = spawnKart(t, 300, 0), b = spawnKart(t, 330, 0);
  b.spin = 0.5;
  const mine = fire('mine', b, 1, false, t)!;
  Object.assign(mine, { age: 99, x: b.x, z: b.z, y: b.y });
  const shots = [mine];
  stepShots(shots, [a, b], t);
  assert.equal(shots.length, 1);
});

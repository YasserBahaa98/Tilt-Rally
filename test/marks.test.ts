import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { buildFx } from '../src/render/fx.ts';
import { Race } from '../src/sim/race.ts';
import { circleTrack } from './helpers.ts';

// The sprite atlas draws on a canvas: a do-nothing 2D context is enough here.
const noop: unknown = new Proxy(function () {}, { get: () => noop, apply: () => noop, set: () => true });
(globalThis as { document?: unknown }).document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => noop }) };

const RED = 0xe63946;
function drifting() {
  const race = new Race(circleTrack(), [{ seat: 1, vehicle: 'buggy' }], 3, 1);
  race.phase = 'racing';
  const scene = new THREE.Group(), fx = buildFx(scene, 1, [RED]);
  const k = race.racers[0].k;
  const step = (n: number) => { for (let t = 0; t < n; t++) { race.tick++; k.x += 0.3; fx.update(race, [{ ...k }], 1, 1 / 60, race.tick / 60, []); } };
  return { race, scene, k, step, fx };
}

test('drift marks: drifting lays tyre marks on the road, tinted with the player colour', () => {
  const { scene, k, step } = drifting();
  const marks = scene.getObjectByName('drift-marks') as THREE.InstancedMesh;
  step(5);
  assert.equal(marks.count, 0, 'none before a drift');
  Object.assign(k, { driftDir: 1, air: false });
  step(10);
  assert.ok(marks.count > 0, 'laid while drifting');
  const c = new THREE.Color();
  marks.getColorAt(marks.count - 1, c);
  const red = new THREE.Color(RED);
  assert.ok(c.r > c.g && c.r > c.b && Math.abs(c.r - red.r) < 0.6, 'the player colour');
});

test('drift marks: a jump or the end of a drift breaks the line (no mark across the gap)', () => {
  const { scene, k, step } = drifting();
  const marks = scene.getObjectByName('drift-marks') as THREE.InstancedMesh;
  Object.assign(k, { driftDir: 1, air: false });
  step(4);
  const before = marks.count;
  k.driftDir = 0; step(3); k.x += 20; k.driftDir = 1; step(1);
  assert.equal(marks.count, before, 'the first tick of a new drift only starts a line');
});

test('drift marks: on a slope each strip sits between its two ends, not at the kart height', () => {
  const { scene, k, step } = drifting();
  const marks = scene.getObjectByName('drift-marks') as THREE.InstancedMesh;
  Object.assign(k, { driftDir: 1, air: false, y: 0 });
  step(2); // the first update only notes the tick; the second starts the line at y 0
  k.y = 1; step(4);
  const m = new THREE.Matrix4(), p = new THREE.Vector3();
  marks.getMatrixAt(0, m); p.setFromMatrixPosition(m);
  assert.ok(p.y > 0.2 && p.y < 0.9, `mid-height, got ${p.y}`);
});

test('boost flames: a one-pipe vehicle leaves no lit flame parked at the world origin (playtest: a glow on the start straight)', () => {
  const race = new Race(circleTrack(), [{ seat: 1, vehicle: 'moto' }], 3, 1);
  race.phase = 'racing';
  const scene = new THREE.Group(), fx = buildFx(scene, 1, [RED]);
  race.racers[0].k.boost = 1;
  for (let n = 0; n < 3; n++) { race.tick++; fx.update(race, [{ ...race.racers[0].k }], 1, 1 / 60, race.tick / 60, []); }
  const flames = scene.getObjectByName('boost-flames') as THREE.InstancedMesh, m = new THREE.Matrix4(), s = new THREE.Vector3();
  flames.getMatrixAt(1, m); s.setFromMatrixScale(m);
  assert.equal(s.length(), 0, 'the spare slot is hidden');
  flames.getMatrixAt(0, m); s.setFromMatrixScale(m);
  assert.ok(s.length() > 0, 'the real pipe still flames');
});

test('EMP ring (v2.3 rev 2): its centre follows the user\'s kart for the whole blast, flat on the ground', () => {
  const { race, scene, k, fx } = drifting();
  const ringOf = () => scene.children.find((c) => c instanceof THREE.Mesh && c.geometry instanceof THREE.RingGeometry && c.visible) as THREE.Mesh | undefined;
  assert.equal(ringOf(), undefined, 'no ring before an EMP');
  fx.update(race, [{ ...k }], 1, 1 / 60, 0, [{ t: 'emp', seat: 1 } as never]);
  const ring = ringOf();
  assert.ok(ring, 'a ring appears when an EMP is fired');
  const x0 = k.x;
  let worst = 0;
  for (let n = 0; n < 30; n++) { // 0.5 s at 60 m/s, the kart drawn between its last two ticks
    race.tick++;
    const prev = { ...k }; k.x += 1;
    fx.update(race, [prev], 0.5, 1 / 60, 0, []);
    worst = Math.max(worst, Math.hypot(ring.position.x - (prev.x + 0.5), ring.position.z - k.z));
  }
  assert.ok(worst < 1e-6, `the centre stays on the kart, off by ${worst} m`);
  assert.ok(ring.position.x - x0 > 25, 'and the kart really did move');
  assert.ok(Math.abs(ring.position.y - (k.y + 0.15)) < 1e-6, 'flat on the ground at the kart');
  for (let n = 0; n < 10; n++) fx.update(race, [{ ...k }], 1, 1 / 60, 0, []);
  assert.equal(ringOf(), undefined, 'gone after EMP_RING (0.6 s)');
});

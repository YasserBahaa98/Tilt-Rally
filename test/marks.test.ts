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
  assert.equal(flames.count, 1, 'only the real pipe is drawn (no spare slot)');
  flames.getMatrixAt(0, m); s.setFromMatrixScale(m);
  assert.ok(s.length() > 0, 'the real pipe still flames');
  race.racers[0].k.boost = 0; race.tick++; fx.update(race, [{ ...race.racers[0].k }], 1, 1 / 60, race.tick / 60, []);
  assert.equal(flames.count, 0, 'no boost: no flames drawn');
  assert.equal(flames.visible, false, 'and the empty mesh is skipped entirely');
});


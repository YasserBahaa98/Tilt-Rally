import assert from 'node:assert/strict';
import test from 'node:test';
import { autopilot } from '../src/sim/input.ts';
import { placeBoxes } from '../src/sim/items.ts';
import { COUNTDOWN, Race } from '../src/sim/race.ts';
import { buildTrack } from '../src/sim/track.ts';
import { VEHICLES, type VehicleId } from '../src/sim/vehicles.ts';
import { dragstrip } from '../src/tracks/dragstrip.ts';
import { COURSES, CUP_COURSES } from '../src/tracks/index.ts';

const t = buildTrack(dragstrip);
const fin = dragstrip.finish! * t.length;

test('Drag Strip: dead straight from behind the grid to past the finish line', () => {
  for (const p of t.samples) if (p.s < fin + 60 || p.s > t.length - 40) assert.ok(Math.abs(p.x) < 0.01 && Math.abs(p.tx) < 0.001, `bends at s=${p.s.toFixed(0)}`);
  assert.ok(Math.abs(t.at(fin).z - 1200) < 1, `finish at z=${t.at(fin).z.toFixed(1)}, not 1200 m`);
});

test('Drag Strip: item rows along the strip, none past the finish', () => {
  const boxes = placeBoxes(t);
  assert.ok(boxes.length >= 4, 'has item cubes');
  for (const b of boxes) assert.ok(t.project(b.x, b.z).s < fin, 'a cube past the finish');
});

test('Drag Strip: a one-run sprint whatever laps the menu says, won at the finish line', () => {
  const race = new Race(t, [{ seat: 1, vehicle: 'buggy' }, { seat: 2, vehicle: 'zip' }], 3, 5);
  assert.equal(race.laps, 1);
  let ticks = 0;
  while (race.racers.some((r) => r.finish === null) && ticks++ < 60 * 90) {
    race.step(race.racers.map((r) => (race.tick < COUNTDOWN ? undefined : autopilot(r.k, t, VEHICLES[r.vehicle]))));
    for (const e of race.events) assert.notEqual(e.t, 'lap', 'a sprint calls no laps');
  }
  for (const r of race.racers) {
    assert.notEqual(r.finish, null, 'finished');
    assert.ok(r.k.s >= fin - 1 && r.k.s < fin + 60, `finished at s=${r.k.s.toFixed(0)}, the line is at ${fin.toFixed(0)}`);
  }
});

test('Drag Strip: every vehicle reaches the finish on autopilot in under a minute', () => {
  for (const id of Object.keys(VEHICLES) as VehicleId[]) {
    const race = new Race(t, [{ seat: 1, vehicle: id }], 1);
    race.phase = 'racing';
    let i = 0;
    for (; i < 60 * 60 && race.racers[0].finish === null; i++) race.step([autopilot(race.racers[0].k, t, VEHICLES[id])]);
    assert.notEqual(race.racers[0].finish, null, `${id} never finished`);
  }
});

test('the Grand Cup is the four lap courses, not the sprint', () => {
  assert.deepEqual(CUP_COURSES.map((i) => COURSES[i].id), ['coast', 'battery', 'snowglobe', 'gearworks']);
});

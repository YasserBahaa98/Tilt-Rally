import assert from 'node:assert/strict';
import test from 'node:test';
import { engineSpeed } from '../src/audio/race-audio.ts';
import { swingPose } from '../src/render/camera.ts';
import { NEUTRAL, spawnKart } from '../src/sim/kart.ts';
import { COUNTDOWN, FINISH_HOLD, Race } from '../src/sim/race.ts';
import { VEHICLES } from '../src/sim/vehicles.ts';
import { circleTrack, straightTrack } from './helpers.ts';

test('start swoop: the camera begins well out and swung round, and is home before GO', () => {
  const out = swingPose(0, -1);
  assert.ok(out.turn > 2 && out.dist > 5 && out.rise > 4, 'starts out wide');
  const home = swingPose(COUNTDOWN * 0.8, -1);
  assert.deepEqual(home, { turn: 0, dist: 0, rise: 0 });
  assert.deepEqual(swingPose(COUNTDOWN + 600, -1), { turn: 0, dist: 0, rise: 0 }, 'racing: no swing');
});

test('finish swing: the camera comes round to the front of the kart after crossing the line', () => {
  assert.equal(swingPose(COUNTDOWN + 600, 0).turn, 0, 'starts behind');
  const later = swingPose(COUNTDOWN + 600, 3);
  assert.ok(later.turn > 2.6 && later.turn < 3.6, 'about facing the kart');
  assert.ok(swingPose(COUNTDOWN + 600, 1).turn < later.turn, 'swings, not cuts');
});

test('countdown rev: the engine sound follows the rev meter, racing follows speed', () => {
  const race = new Race(circleTrack(), [{ seat: 1, vehicle: 'buggy' }], 1, 1);
  const r = race.racers[0];
  assert.equal(engineSpeed(r, 10), 0);
  r.rev = 0.7;
  assert.ok(engineSpeed(r, 10) > VEHICLES.buggy.top * 0.4, 'revs');
  r.rev = 1;
  assert.ok(engineSpeed(r, 10) > VEHICLES.buggy.top * 0.8, 'louder flat out');
  r.k.speed = 20;
  assert.equal(engineSpeed(r, COUNTDOWN + 1), 20);
});

test('the race runs on a moment after the last kart crosses, so they see their place before the results', () => {
  const race = new Race(straightTrack(), [{ seat: 1, vehicle: 'buggy' }], 7, 1);
  race.phase = 'racing';
  const r = race.racers[0], L = race.track.length;
  Object.assign(r.k, spawnKart(race.track, L - 5, 0), { speed: 20 }); r.lap = 0;
  const gas = { ...NEUTRAL, gas: true };
  while (r.finish === null) race.step([gas]);
  race.step([gas]);
  assert.equal(race.phase, 'racing', 'still going just after the line');
  for (let i = 0; i < FINISH_HOLD; i++) race.step([gas]);
  assert.equal(race.phase, 'done');
});

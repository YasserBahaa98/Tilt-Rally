import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ChaseCam } from '../src/render/camera.ts';
import { spawnKart } from '../src/sim/kart.ts';
import { circleTrack } from './helpers.ts';

const hfov = (c: ChaseCam) => (2 * Math.atan(Math.tan((c.camera.fov * Math.PI) / 360) * c.camera.aspect) * 180) / Math.PI;

test('wide 2-player views keep the horizontal view under ~100° (no fish-eye stretch), even when boosting', () => {
  const t = circleTrack(), k = spawnKart(t, 10, 0);
  const cam = new ChaseCam();
  cam.setAspect(1920 / 540);
  k.speed = 30; k.boost = 1;
  for (let i = 0; i < 120; i++) cam.update(k, k, false, 1 / 60);
  assert.ok(hfov(cam) <= 101, `hfov ${hfov(cam).toFixed(0)}°`);
  const square = new ChaseCam();
  square.setAspect(640 / 540);
  square.update(k, k, false, 1 / 60);
  assert.ok(square.camera.fov >= 63, 'normal views keep their vertical FOV (64° at rest)');
});

test('letting go of Look back puts the camera straight back behind the kart (no swoop through it)', () => {
  const t = circleTrack(), k = spawnKart(t, 10, 0);
  const cam = new ChaseCam();
  cam.setAspect(16 / 9);
  for (let i = 0; i < 30; i++) cam.update(k, k, false, 1 / 60);
  const behind = cam.camera.position.clone();
  for (let i = 0; i < 30; i++) cam.update(k, k, true, 1 / 60);
  cam.update(k, k, false, 1 / 60);
  assert.ok(cam.camera.position.distanceTo(behind) < 0.3, `${cam.camera.position.distanceTo(behind).toFixed(2)} m off`);
});

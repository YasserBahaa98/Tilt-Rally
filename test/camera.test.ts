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

test('v2.3: the whole kart stays in frame in every view shape, wide split-screen included', async () => {
  const THREE = await import('three');
  const t = circleTrack(), k = spawnKart(t, 10, 0);
  for (const [w, h] of [[1920, 540], [1920, 1080], [960, 540], [640, 540]]) for (const p of [0, 1, 2]) for (const speed of [0, 30]) {
    const cam = new ChaseCam();
    cam.preset = (await import('../src/render/camera.ts')).CAM_PRESETS[p];
    cam.setAspect(w / h); k.speed = speed;
    for (let i = 0; i < 120; i++) cam.update(k, k, false, 1 / 60);
    cam.camera.updateMatrixWorld();
    for (const [dx, dy] of [[0, 0], [0, 1.8]]) { // the wheels on the road, the top of the helmet
      const ndc = new THREE.Vector3(k.x, k.y + dy, k.z).project(cam.camera);
      assert.ok(ndc.y > -0.92 && ndc.y < 0.92, `${w}x${h} preset ${p} speed ${speed}: y ${ndc.y.toFixed(2)} at +${dx},${dy}`);
    }
  }
});

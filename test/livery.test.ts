import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { ROUNDEL, TREAD, TYRE_WALL, skin, skinTyre } from '../src/render/models/livery.ts';
import { raceNumber } from '../src/render/karts.ts';

const inRegion = (g: THREE.BufferGeometry, [x0, y0, x1, y1]: readonly number[]) => {
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    const x = uv.getX(i) * 512, y = (1 - uv.getY(i)) * 512;
    if (x < x0 - 1e-6 || x > x1 + 1e-6 || y < y0 - 1e-6 || y > y1 + 1e-6) return false;
  }
  return true;
};

test('race numbers: phones keep their slot, keyboards are K1/K2, dev dummies start at 7', () => {
  assert.equal(raceNumber(3), '3');
  assert.equal(raceNumber(101), 'K1');
  assert.equal(raceNumber(201), '7');
});

test('skin squeezes every uv into its atlas region; parts with no region sample one white texel', () => {
  assert.ok(inRegion(skin(new THREE.BoxGeometry(1, 1, 1), ROUNDEL), ROUNDEL));
  const plain = skin(new THREE.SphereGeometry(1, 8, 6)), uv = plain.attributes.uv;
  for (let i = 1; i < uv.count; i++) assert.ok(uv.getX(i) === uv.getX(0) && uv.getY(i) === uv.getY(0));
});

test('tyre uvs: sidewalls read the lettering strip, the tread reads the tread pattern', () => {
  const g = skinTyre(new THREE.CylinderGeometry(0.3, 0.3, 0.2, 20).rotateZ(Math.PI / 2), 0.3, 0.2);
  const uv = g.attributes.uv, p = g.attributes.position;
  for (let i = 0; i < uv.count; i++) {
    const y = (1 - uv.getY(i)) * 512, rad = Math.hypot(p.getY(i), p.getZ(i));
    const [, y0, , y1] = Math.abs(p.getX(i)) > 0.08 && rad < 0.26 ? TYRE_WALL : TREAD;
    assert.ok(y >= y0 - 1e-6 && y <= y1 + 1e-6, `vertex ${i} at y ${y}`);
  }
});

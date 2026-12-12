import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { castsShadow, SHADOW, shadowSquare, snapCentre } from '../src/render/world/shadows.ts';

test('shadow centre snaps to whole texels: stays within a texel, and snapping again changes nothing', () => {
  const texel = SHADOW.area / SHADOW.map;
  for (const [x, z] of [[0, 0], [12.345, -98.7], [-401.2, 233.9]]) {
    const c = new THREE.Vector3(x, 0, z), s = snapCentre(c, texel);
    assert.ok(s.distanceTo(c) <= texel * Math.SQRT2 + 1e-9);
    assert.ok(snapCentre(s, texel).distanceTo(s) < 1e-6);
  }
});

test('one shadow square per frame covers the biggest bunch of views, and never grows past the max', () => {
  const one = shadowSquare([{ x: 10, z: 20 }]);
  assert.deepEqual([one.x, one.z, one.side], [10, 20, SHADOW.area]);
  const pack = shadowSquare([{ x: 0, z: 0 }, { x: 60, z: 10 }, { x: 30, z: -20 }]);
  assert.equal(pack.side, 110); // 60 m spread + 50 m margin
  const split = shadowSquare([{ x: 0, z: 0 }, { x: 20, z: 0 }, { x: 500, z: 0 }]);
  assert.equal(split.x, 10); // the pair, not the straggler
  const wide = shadowSquare([{ x: 0, z: 0 }, { x: 110, z: 0 }]);
  assert.ok(wide.side <= SHADOW.max);
});

test('outline hulls, glows, decals and short scenery never cast; tall solid toon meshes and kart parts do', () => {
  const tall = new THREE.BoxGeometry(1, 3, 1), short = new THREE.BoxGeometry(1, 0.5, 1);
  assert.equal(castsShadow(new THREE.Mesh(tall, new THREE.MeshToonMaterial())), true);
  assert.equal(castsShadow(new THREE.Mesh(short, new THREE.MeshToonMaterial())), false);
  assert.equal(castsShadow(new THREE.Mesh(short, new THREE.MeshToonMaterial()), 0), true);
  const hull = new THREE.Mesh(tall, new THREE.MeshToonMaterial()); hull.name = 'outline';
  assert.equal(castsShadow(hull), false);
  assert.equal(castsShadow(new THREE.Mesh(tall, new THREE.MeshBasicMaterial())), false);
  assert.equal(castsShadow(new THREE.Mesh(tall, new THREE.MeshToonMaterial({ blending: THREE.AdditiveBlending }))), false);
  assert.equal(castsShadow(new THREE.Group()), false);
});

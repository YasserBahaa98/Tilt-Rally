import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as THREE from 'three';
import { AO, aoFactor, bakeGeometry } from '../src/render/world/ao.ts';

test('corner darkening: darkest at the ground, gone by its reach, a little darker facing down', () => {
  assert.ok(Math.abs(aoFactor(0, 1, 1) - (1 - AO.strength)) < 1e-9);
  assert.equal(aoFactor(1, 1, 1), 1);
  assert.equal(aoFactor(5, 1, 1), 1);
  assert.ok(aoFactor(0.5, 1, 1) > aoFactor(0.1, 1, 1));
  assert.ok(aoFactor(5, -1, 1) < aoFactor(5, 1, 1));
});

test('a geometry is baked once into its vertex colours, even when shared by two meshes', () => {
  const g = new THREE.BoxGeometry(1, 2, 1).translate(0, 1, 0);
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(1), 3));
  bakeGeometry(g, () => 0, 1);
  const once = Array.from(g.attributes.color.array);
  bakeGeometry(g, () => 0, 1);
  assert.deepEqual(Array.from(g.attributes.color.array), once);
  const ys = g.attributes.position, c = g.attributes.color;
  for (let i = 0; i < ys.count; i++) if (ys.getY(i) === 0 && g.attributes.normal.getY(i) === 0) assert.ok(c.getX(i) < 0.6);
  for (let i = 0; i < ys.count; i++) if (ys.getY(i) === 2 && g.attributes.normal.getY(i) === 1) assert.equal(c.getX(i), 1);
});

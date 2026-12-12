import assert from 'node:assert/strict';
import test from 'node:test';
import { blocksView } from '../src/render/world/hazards.ts';

// Camera 8 m behind and 3 m above a kart at the origin, looking along +z.
const eye = { x: 0, y: 3, z: -8 }, kart = { x: 0, y: 1, z: 0 };

test('hazard fade (D1): a hazard on the line between the camera and the kart is in the way', () => {
  assert.equal(blocksView({ x: 0, y: 2, z: -4 }, eye, kart), true, 'right between them');
  assert.equal(blocksView({ x: 2.5, y: 2, z: -4 }, eye, kart), true, 'just off the line');
});

test('hazard fade (D1): one beside the line, past the kart, or behind the camera is not', () => {
  assert.equal(blocksView({ x: 6, y: 2, z: -4 }, eye, kart), false, 'well to the side');
  assert.equal(blocksView({ x: 0, y: 2, z: 6 }, eye, kart), false, 'ahead of the kart: you should see it coming');
  assert.equal(blocksView({ x: 0, y: 3, z: -12 }, eye, kart), false, 'behind the camera');
});

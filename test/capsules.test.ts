import assert from 'node:assert/strict';
import test from 'node:test';
import { BOX_RESPAWN } from '../src/sim/items.ts';
import { capsuleScale } from '../src/render/world/capsules.ts';

test('a capsule is full size when shown, pops on pickup, is gone while respawning, grows back', () => {
  assert.equal(capsuleScale(0), 1);
  assert.ok(capsuleScale(BOX_RESPAWN) > 1, 'swells the instant it is picked up');
  assert.equal(capsuleScale(BOX_RESPAWN / 2), 0);
  assert.ok(capsuleScale(5) > 0 && capsuleScale(5) < 1, 'grows back just before it returns');
  assert.ok(capsuleScale(2) > capsuleScale(10), 'growing, not shrinking');
});

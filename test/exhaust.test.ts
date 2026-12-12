// The boost flames come out of the pipes the model draws (Moto: its one pipe is on its left side).
import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { exhaustsFor, kartOffset } from '../src/render/models/kart.ts';

test('a flame sits on its pipe at any heading (the model turns by rotation.y = heading)', () => {
  for (const h of [0, 0.7, Math.PI / 2, 2.5, -1.2]) {
    const o = new THREE.Object3D(); o.rotation.y = h; o.updateMatrixWorld();
    for (const e of exhaustsFor('moto')) {
      const w = o.localToWorld(e.clone()), [dx, dz] = kartOffset(e, h);
      assert.ok(Math.abs(w.x - dx) < 1e-9 && Math.abs(w.z - dz) < 1e-9, `heading ${h}: model ${w.x.toFixed(2)},${w.z.toFixed(2)} vs flame ${dx.toFixed(2)},${dz.toFixed(2)}`);
    }
  }
});

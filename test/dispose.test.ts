import assert from 'node:assert/strict';
import test from 'node:test';
import * as THREE from 'three';
import { disposeTree, shared } from '../src/render/dispose.ts';
import { AudioEngine } from '../src/audio/engine.ts';

const watch = (o: { addEventListener: (t: 'dispose', f: () => void) => void }) => { const c = { n: 0 }; o.addEventListener('dispose', () => c.n++); return c; };

test('a finished race releases its own geometries, materials and textures, but not shared ones', () => {
  const root = new THREE.Group();
  const ownTex = new THREE.Texture(), sharedTex = shared(new THREE.Texture());
  const own = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial({ map: ownTex }));
  const keepMat = shared(new THREE.MeshBasicMaterial({ map: sharedTex }));
  const keepGeo = shared(new THREE.BoxGeometry());
  root.add(own, new THREE.Mesh(keepGeo, keepMat));
  const w = [watch(own.geometry), watch(own.material), watch(ownTex), watch(keepMat), watch(keepGeo), watch(sharedTex)];
  disposeTree(root);
  assert.deepEqual(w.map((c) => c.n), [1, 1, 1, 0, 0, 0]);
});

test('hiding the tab suspends sound; showing it resumes', () => {
  const calls: string[] = [];
  const a = new AudioEngine();
  a.ctx = { state: 'running', suspend: async () => { calls.push('suspend'); }, resume: async () => { calls.push('resume'); } } as unknown as AudioContext;
  a.hidden(true); a.hidden(false);
  assert.deepEqual(calls, ['suspend', 'resume']);
});

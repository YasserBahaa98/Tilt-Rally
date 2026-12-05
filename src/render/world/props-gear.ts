// Gearworks Volcano's props: giant brass gears turning beside the road, smokestacks puffing,
// copper pipes, rock spires, and the volcano itself glowing on the horizon.
import * as THREE from 'three';
import type { Track } from '../../sim/track.ts';
import { merge, paint, rbox } from '../geo.ts';
import { TOON, outlineProp } from '../style.ts';
import type { Ground } from './ground.ts';
import { paintBy, propKit, rockGeo } from './props.ts';

const BRASS = 0xd9a423, STEEL = 0x8e93a6, COPPER = 0xc8693a;

function gearGeo(r: number, teeth: number, color: number): THREE.BufferGeometry {
  const parts = [
    paint(new THREE.CylinderGeometry(r, r, 1.2, 32).rotateX(Math.PI / 2), color),
    paint(new THREE.CylinderGeometry(r * 0.3, r * 0.3, 1.6, 16).rotateX(Math.PI / 2), 0x3a3550),
  ];
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2;
    parts.push(paint(rbox(r * 0.22, r * 0.2, 1.2, 0.08).translate(0, r + r * 0.08, 0).rotateZ(a), color));
  }
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; parts.push(paint(new THREE.CylinderGeometry(r * 0.12, r * 0.12, 1.3, 10).rotateX(Math.PI / 2).translate(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, 0), 0x2a2b36)); }
  return merge(parts);
}

export function buildGearProps(track: Track, ground: Ground, quality: 'low' | 'high') {
  const group = new THREE.Group();
  const k = propKit(track, ground, quality, group);
  k.fences(0xffc61a, 0x1d1b2e, 0x3a3550);
  k.arch({ pillar: 0x5a5370, trim: 0xffc61a, beam: '#1d1b2e', text: '#ffc61a' });

  // Giant gears standing beside the road, turning (meshing pairs turn opposite ways).
  const gears: { m: THREE.Mesh; speed: number }[] = [];
  for (let i = 0; i < 8; i++) {
    const side = i % 2 ? 1 : -1, r = 5 + (i % 3) * 2.5, p = k.spot(((i + 0.25) / 8) * k.L, side * (k.wall + r + 3));
    if (!k.clear(p.x, p.z, r)) continue;
    const m = new THREE.Mesh(gearGeo(r, 10 + (i % 3) * 4, i % 2 ? BRASS : STEEL), TOON.solid);
    m.position.set(p.x, p.y + r - 1, p.z);
    m.rotation.y = Math.atan2(p.p.tx, p.p.tz) + Math.PI / 2; // face the road
    outlineProp(m, 0.08);
    group.add(m);
    gears.push({ m, speed: (i % 2 ? 1 : -1) * (0.6 / r) * 3 });
  }

  // Smokestacks with puffs of smoke rising.
  const stacks: THREE.Vector3[] = [];
  const stackGeo = merge([
    paintBy(new THREE.CylinderGeometry(2.2, 2.8, 26, 14).translate(0, 13, 0), (_x, y) => (y > 22 && y < 24 ? 0x1d1b2e : 0xa0442c)),
    paint(new THREE.TorusGeometry(2.3, 0.4, 8, 16).rotateX(Math.PI / 2).translate(0, 26, 0), 0x3a3550),
  ]);
  const stackMs: THREE.Matrix4[] = [];
  for (let i = 0; i < 6; i++) {
    const p = k.spot(((i + 0.6) / 6) * k.L, (i % 2 ? -1 : 1) * (k.wall + 26 + (i % 3) * 8));
    if (!k.clear(p.x, p.z, 10)) continue;
    stackMs.push(k.mat(p.x, p.y - 0.5, p.z, 0, 1));
    stacks.push(new THREE.Vector3(p.x, p.y + 26, p.z));
  }
  k.instanced(stackGeo, TOON.solid, stackMs, undefined, 0.1);
  const PUFFS = 8;
  const smoke = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(2, 1), new THREE.MeshToonMaterial({ color: 0x4a3a40, transparent: true, opacity: 0.8 }), Math.max(1, stacks.length * PUFFS));
  smoke.count = stacks.length * PUFFS;
  smoke.frustumCulled = false;
  group.add(smoke);

  // Rock spires and copper pipes along the verges.
  const spires: THREE.Matrix4[] = [], pipes: THREE.Matrix4[] = [];
  for (let s = 0; s < k.L; s += 8 / k.dense) for (const side of [-1, 1]) {
    const p = k.spot(s + k.rnd() * 5, side * (k.wall + 4 + k.rnd() * 26));
    if (!k.clear(p.x, p.z, 2)) continue;
    if (k.rnd() < 0.6) spires.push(k.mat(p.x, p.y - 0.4, p.z, k.rnd() * 6, new THREE.Vector3(1 + k.rnd(), 1.5 + k.rnd() * 2.5, 1 + k.rnd())));
    else if (k.rnd() < 0.5) pipes.push(k.mat(p.x, p.y, p.z, Math.atan2(p.p.tx, p.p.tz), 1));
  }
  k.instanced(paint(rockGeo(), 0x5a464c), TOON.solid, spires, undefined, 0.06);
  k.instanced(merge([
    paint(new THREE.CylinderGeometry(0.5, 0.5, 8, 12).rotateX(Math.PI / 2).translate(0, 1.2, 0), COPPER),
    paint(new THREE.CylinderGeometry(0.7, 0.7, 0.4, 12).rotateX(Math.PI / 2).translate(0, 1.2, 3), 0x3a3550),
    paint(new THREE.CylinderGeometry(0.7, 0.7, 0.4, 12).rotateX(Math.PI / 2).translate(0, 1.2, -3), 0x3a3550),
    paint(rbox(0.5, 1.2, 0.5, 0.1).translate(0, 0.5, 2), 0x3a3550),
    paint(rbox(0.5, 1.2, 0.5, 0.1).translate(0, 0.5, -2), 0x3a3550),
  ]), TOON.solid, pipes, undefined, 0.05);
  k.blocks([0x4a3a3e, 0x56454a, 0x3d3034], [0xa0442c, 0x5a5370, 0xd9a423], (x) => x > -10, quality === 'high' ? 36 : 20, 1.2);

  // The volcano on the horizon, its crater glowing.
  const box = new THREE.Box3().setFromPoints(track.samples.map((s) => new THREE.Vector3(s.x, 0, s.z)));
  const c = box.getCenter(new THREE.Vector3());
  const volcano = new THREE.Mesh(merge([
    paintBy(new THREE.CylinderGeometry(60, 260, 230, 24, 4).translate(0, 115, 0), (_x, y) => (y > 200 ? 0xff7a1a : 0x3d3034)),
  ]), TOON.solid);
  volcano.position.set(c.x + 520, -20, c.z - 120);
  group.add(volcano);
  const crater = new THREE.Mesh(new THREE.CylinderGeometry(58, 58, 2, 24), new THREE.MeshBasicMaterial({ color: 0xffa040, fog: false }));
  crater.position.set(c.x + 520, 211, c.z - 120);
  group.add(crater);

  const tmp = new THREE.Object3D();
  return {
    group,
    update(t: number) {
      for (const g of gears) g.m.rotation.z = t * g.speed;
      stacks.forEach((top, i) => {
        for (let n = 0; n < PUFFS; n++) {
          const a = ((t * 0.25 + n / PUFFS + i * 0.37) % 1);
          tmp.position.set(top.x + Math.sin(a * 6 + i) * 3 * a, top.y + a * 30, top.z + a * 8);
          tmp.scale.setScalar(0.6 + a * 2.2);
          tmp.rotation.set(a * 3, a * 2, 0);
          tmp.updateMatrix();
          smoke.setMatrixAt(i * PUFFS + n, tmp.matrix);
        }
      });
      smoke.instanceMatrix.needsUpdate = true;
    },
  };
}

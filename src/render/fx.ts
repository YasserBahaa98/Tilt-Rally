// Effects: drift sparks (colour = mini-turbo tier), tyre smoke and off-road dust, boost flames,
// and the item shots on the track. All instanced: a handful of draw calls however busy it gets.
import * as THREE from 'three';
import { driftTier, type KartState } from '../sim/kart.ts';
import type { Race } from '../sim/race.ts';

export const TIER_COLORS = [0xdddddd, 0x4cc9f0, 0xff9f1c, 0xc77dff];
const MAX_PARTS = 600;

interface Part { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; size: number; color: number }

export function buildFx(scene: THREE.Object3D, kartCount: number) {
  // A fixed pool reused round-robin: no allocations per spark, so no garbage-collection hitches.
  const parts: Part[] = Array.from({ length: MAX_PARTS }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, size: 1, color: 0 }));
  let next = 0;
  const sparkMesh = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.12, 0), new THREE.MeshBasicMaterial({ toneMapped: false }), MAX_PARTS);
  sparkMesh.frustumCulled = false;
  sparkMesh.count = 0;
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const flameGeo = new THREE.ConeGeometry(0.22, 1.2, 8);
  flameGeo.rotateX(-Math.PI / 2);
  flameGeo.translate(0, 0, -0.6);
  const flames = new THREE.InstancedMesh(flameGeo, flameMat, kartCount * 2);
  flames.frustumCulled = false;
  const orbs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.55, 1), new THREE.MeshBasicMaterial({ color: 0x7df9ff, toneMapped: false }), 32);
  const mines = new THREE.InstancedMesh(new THREE.SphereGeometry(0.6, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x30323d, emissive: 0x000000 }), 32);
  const mineLights = new THREE.InstancedMesh(new THREE.SphereGeometry(0.16, 6, 4), new THREE.MeshBasicMaterial({ toneMapped: false }), 32);
  for (const m of [orbs, mines, mineLights]) { m.frustumCulled = false; m.count = 0; }
  scene.add(sparkMesh, flames, orbs, mines, mineLights);

  const tmp = new THREE.Object3D(), col = new THREE.Color(), red = new THREE.Color(0xff2a2a), dim = new THREE.Color(0x551111);

  function emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, color: number, life: number, size: number) {
    const q = parts[next];
    next = (next + 1) % MAX_PARTS;
    q.x = x; q.y = y; q.z = z; q.vx = vx; q.vy = vy; q.vz = vz; q.life = life; q.max = life; q.size = size; q.color = color;
  }

  return {
    update(race: Race, prev: KartState[], alpha: number, dt: number, time: number) {
      race.racers.forEach((r, i) => {
        const k = r.k, p = prev[i] ?? k;
        const x = p.x + (k.x - p.x) * alpha, y = p.y + (k.y - p.y) * alpha, z = p.z + (k.z - p.z) * alpha;
        const fx = Math.sin(k.heading), fz = Math.cos(k.heading), rx = -fz, rz = fx;
        // Drift sparks from both rear wheels, flying outwards.
        if (k.driftDir !== 0 && !k.air) {
          const tier = driftTier(k.driftCharge);
          for (const side of [-1, 1]) {
            const wx = x - fx * 0.8 + rx * side * 0.65, wz = z - fz * 0.8 + rz * side * 0.65;
            const out = -k.driftDir;
            emit(wx, y + 0.15, wz, rx * out * 3 + (Math.random() - 0.5) * 2 - fx * 2, 2 + Math.random() * 2, rz * out * 3 + (Math.random() - 0.5) * 2 - fz * 2,
              TIER_COLORS[tier], 0.25 + Math.random() * 0.15, tier ? 1 : 1.8);
          }
        }
        // Dust when off-road at speed.
        if (k.offroad && !k.air && Math.abs(k.speed) > 6 && Math.random() < 0.6)
          emit(x - fx, y + 0.2, z - fz, (Math.random() - 0.5) * 2, 1 + Math.random(), (Math.random() - 0.5) * 2, 0xd9b77e, 0.6, 2.5);
        // Boost flames out of the back.
        for (const side of [-1, 1]) {
          tmp.position.set(x - fx * 1.05 + rx * side * 0.3, y + 0.5, z - fz * 1.05 + rz * side * 0.3);
          tmp.rotation.set(0, k.heading, 0);
          tmp.scale.setScalar(k.boost > 0 ? 0.8 + Math.random() * 0.6 : 0);
          tmp.updateMatrix();
          flames.setMatrixAt(i * 2 + (side > 0 ? 1 : 0), tmp.matrix);
        }
      });
      flames.instanceMatrix.needsUpdate = true;

      // Particles: simple ballistic motion, shrink as they die.
      let n = 0;
      for (let j = 0; j < MAX_PARTS; j++) {
        const q = parts[j];
        if (q.life <= 0) continue;
        q.life -= dt;
        if (q.life <= 0) continue;
        q.vy -= 9 * dt;
        q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
        tmp.position.set(q.x, q.y, q.z);
        tmp.rotation.set(q.life * 9, q.life * 7, 0);
        tmp.scale.setScalar(q.size * (q.life / q.max));
        tmp.updateMatrix();
        sparkMesh.setMatrixAt(n, tmp.matrix);
        sparkMesh.setColorAt(n, col.setHex(q.color));
        n++;
      }
      sparkMesh.count = n;
      sparkMesh.instanceMatrix.needsUpdate = true;
      if (sparkMesh.instanceColor) sparkMesh.instanceColor.needsUpdate = true;

      // Shots.
      let o = 0, m = 0;
      for (const s of race.shots) {
        tmp.rotation.set(time * 4, time * 3, 0);
        tmp.scale.setScalar(1);
        if (s.kind === 'orb' && o < 32) {
          tmp.position.set(s.x, s.y + 0.1, s.z);
          tmp.updateMatrix();
          orbs.setMatrixAt(o++, tmp.matrix);
        } else if (s.kind === 'mine' && m < 32) {
          tmp.rotation.set(0, 0, 0);
          tmp.position.set(s.x, s.y - 0.5, s.z);
          tmp.updateMatrix();
          mines.setMatrixAt(m, tmp.matrix);
          tmp.position.y += 0.55;
          tmp.updateMatrix();
          mineLights.setMatrixAt(m, tmp.matrix);
          const armed = s.age >= 30;
          mineLights.setColorAt(m, armed && Math.floor(time * 4) % 2 ? red : armed ? dim : col.setHex(0x888888));
          m++;
        }
      }
      orbs.count = o; mines.count = m; mineLights.count = m;
      orbs.instanceMatrix.needsUpdate = mines.instanceMatrix.needsUpdate = mineLights.instanceMatrix.needsUpdate = true;
      if (mineLights.instanceColor) mineLights.instanceColor.needsUpdate = true;
    },
  };
}

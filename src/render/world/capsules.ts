// Item capsules: a glassy rounded shell with a glowing core and the bolt icon, spinning and
// bobbing. They pop when picked up and grow back when they respawn (all from the sim's Box.hidden).
import * as THREE from 'three';
import { BOX_RESPAWN } from '../../sim/items.ts';
import type { Race } from '../../sim/race.ts';
import { TEX } from '../textures.ts';

const MAX = 64, POP = 12, GROW = 18;

/** Scale of a capsule from its respawn counter: 1 shown, a quick swell-and-vanish on pickup, a grow back in. */
export function capsuleScale(hidden: number): number {
  if (hidden === 0) return 1;
  const since = BOX_RESPAWN - hidden; // ticks since pickup
  if (since < POP) return 1.5 * (1 - since / POP);
  if (hidden <= GROW) return 1 - hidden / GROW;
  return 0;
}

export function buildCapsules(scene: THREE.Object3D) {
  const shellGeo = new THREE.CapsuleGeometry(0.62, 0.5, 6, 16);
  const shell = new THREE.InstancedMesh(shellGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthWrite: false, toneMapped: false }), MAX);
  const rim = new THREE.InstancedMesh(shellGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.BackSide, transparent: true, opacity: 0.9, toneMapped: false }), MAX);
  const iconGeo = new THREE.PlaneGeometry(0.95, 0.95);
  const icon = new THREE.InstancedMesh(iconGeo, new THREE.MeshBasicMaterial({ map: TEX.capsule(), transparent: true, alphaTest: 0.4, side: THREE.DoubleSide, forceSinglePass: true, toneMapped: false }), MAX);
  const core = new THREE.InstancedMesh(new THREE.SphereGeometry(0.42, 12, 8), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), MAX);
  for (const m of [shell, rim, icon, core]) { m.frustumCulled = false; m.count = 0; scene.add(m); }
  const tmp = new THREE.Object3D();
  // One look for every capsule (what's inside is only decided on pickup, so they shouldn't look different).
  for (const m of [shell, rim]) (m.material as THREE.MeshBasicMaterial).color.setHex(0x37c8ff);
  (core.material as THREE.MeshBasicMaterial).color.setHex(0x9fe8ff);

  return {
    update(race: Race | null, time: number) {
      const boxes = race?.boxes ?? [];
      const n = Math.min(MAX, boxes.length);
      for (let i = 0; i < n; i++) {
        const b = boxes[i], s = capsuleScale(b.hidden);
        tmp.position.set(b.x, b.y + 0.35 + Math.sin(time * 2.2 + i) * 0.18, b.z);
        tmp.rotation.set(0.35, time * 1.6 + i, 0.2);
        tmp.scale.setScalar(s);
        tmp.updateMatrix();
        shell.setMatrixAt(i, tmp.matrix);
        core.setMatrixAt(i, tmp.matrix);
        tmp.scale.setScalar(s * 1.07);
        tmp.updateMatrix();
        rim.setMatrixAt(i, tmp.matrix);
        tmp.rotation.set(0, time * 1.6 + i, 0);
        tmp.scale.setScalar(s);
        tmp.updateMatrix();
        icon.setMatrixAt(i, tmp.matrix);
      }
      for (const m of [shell, rim, icon, core]) {
        m.count = n;
        m.instanceMatrix.needsUpdate = true;
      }
    },
  };
}

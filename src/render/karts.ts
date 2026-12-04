// Placeholder karts until the Blender models land: one merged mesh per kart (body, wheels,
// robot driver), a glowing screen face, and a soft blob shadow. Interpolated between sim ticks.
import * as THREE from 'three';
import type { KartState } from '../sim/kart.ts';
import type { Race } from '../sim/race.ts';
import type { VehicleId } from '../sim/vehicles.ts';
import { MAT, at, merge, paint } from './paint.ts';

function kartGeometry(vehicle: VehicleId, color: string): THREE.BufferGeometry {
  const dark = 0x22232b, metal = 0xb8bcc8;
  const wheel = (x: number, z: number, r: number) => paint(at(new THREE.CylinderGeometry(r, r, 0.32, 10), x, r, z, 0, 0, Math.PI / 2), dark);
  const robot = [
    paint(at(new THREE.BoxGeometry(0.55, 0.55, 0.4), 0, 0.85, -0.25), metal), // torso
    paint(at(new THREE.BoxGeometry(0.62, 0.48, 0.5), 0, 1.38, -0.2), 0xdfe3ec), // head
    paint(at(new THREE.BoxGeometry(0.9, 0.1, 0.1), 0, 0.95, 0.35), dark), // wheel bar
  ];
  if (vehicle === 'hotrod') {
    return merge([
      paint(at(new THREE.BoxGeometry(1.05, 0.38, 2.3), 0, 0.45, 0), color),
      paint(at(new THREE.BoxGeometry(0.7, 0.35, 0.8), 0, 0.75, 0.6), color), // engine
      paint(at(new THREE.CylinderGeometry(0.09, 0.09, 0.7, 6), 0.42, 0.7, 0.55, 0, Math.PI / 2), metal), // pipes
      paint(at(new THREE.CylinderGeometry(0.09, 0.09, 0.7, 6), -0.42, 0.7, 0.55, 0, Math.PI / 2), metal),
      wheel(0.62, 0.8, 0.3), wheel(-0.62, 0.8, 0.3), wheel(0.66, -0.8, 0.42), wheel(-0.66, -0.8, 0.42),
      ...robot,
    ]);
  }
  return merge([
    paint(at(new THREE.BoxGeometry(1.15, 0.45, 1.9), 0, 0.5, 0), color),
    paint(at(new THREE.BoxGeometry(1.0, 0.08, 0.08), 0, 1.55, -0.55), dark), // roll bar
    paint(at(new THREE.BoxGeometry(0.08, 0.9, 0.08), 0.48, 1.1, -0.55), dark),
    paint(at(new THREE.BoxGeometry(0.08, 0.9, 0.08), -0.48, 1.1, -0.55), dark),
    wheel(0.68, 0.7, 0.36), wheel(-0.68, 0.7, 0.36), wheel(0.68, -0.7, 0.36), wheel(-0.68, -0.7, 0.36),
    ...robot,
  ]);
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpAngle = (a: number, b: number, t: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * t;

export function buildKarts(race: Race, scene: THREE.Object3D, colors: string[]) {
  const shadowMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false });
  const shadowGeo = at(new THREE.CircleGeometry(1.2, 16), 0, 0.04, 0, 0, -Math.PI / 2);
  const faceGeo = at(new THREE.PlaneGeometry(0.46, 0.3), 0, 1.4, 0.06);

  const karts = race.racers.map((r, i) => {
    const root = new THREE.Group();
    const tilt = new THREE.Group();
    const face = new THREE.MeshBasicMaterial({ color: 0x5ff2ff, toneMapped: false });
    tilt.add(new THREE.Mesh(kartGeometry(r.vehicle, colors[i]), MAT.faceted), new THREE.Mesh(faceGeo, face));
    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    root.add(tilt, shadow);
    scene.add(root);
    return { root, tilt, shadow, face };
  });

  return {
    /** Draw each kart between its previous tick (prev) and the current one. */
    update(race: Race, prev: KartState[], alpha: number) {
      race.racers.forEach((r, i) => {
        const k = r.k, p = prev[i] ?? k, v = karts[i];
        v.root.position.set(lerp(p.x, k.x, alpha), lerp(p.y, k.y, alpha), lerp(p.z, k.z, alpha));
        v.root.rotation.y = lerpAngle(p.heading, k.heading, alpha);
        v.tilt.rotation.z = THREE.MathUtils.clamp(k.slip * 0.03, -0.25, 0.25) + k.driftDir * 0.1; // lean out of drifts
        v.tilt.rotation.x = k.air ? THREE.MathUtils.clamp(-k.vy * 0.03, -0.35, 0.35) : 0;
        const drop = k.air ? Math.max(0, v.root.position.y - race.track.at(k.s).y) : 0; // shadow stays on the road
        v.shadow.position.y = -drop;
        v.shadow.scale.setScalar(1 / (1 + drop * 0.15));
        v.face.color.setHex(k.spin > 0 ? 0xff4d4d : k.driftDir !== 0 ? 0xffd84d : k.boost > 0 ? 0xc77dff : 0x5ff2ff);
      });
    },
  };
}

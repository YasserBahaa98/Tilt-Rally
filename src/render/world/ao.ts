// Corner darkening worked out once when a course is built (baked ambient occlusion): every prop vertex near the ground,
// or facing down, is darkened in its vertex colour, and the ground under big props gets a soft dark patch. Nothing runs
// per frame, so it is on at both qualities. The toon ramp still bands the light on top of it.
import * as THREE from 'three';

/** strength: how dark a vertex at ground level gets; reach: height (m) the darkening fades out by (at most 40 % of the
 *  prop's height); under: extra dark on faces pointing down; patch: how dark the ground under a big prop gets. */
export const AO = { strength: 0.42, reach: 1.4, under: 0.22, patch: 0.38, bigProp: 2.5 };

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Light kept at a vertex h metres above the ground whose normal has a y of ny. Pure. */
export function aoFactor(h: number, ny: number, reach: number): number {
  return (1 - AO.strength * (1 - smooth(0, Math.max(0.05, reach), h))) * (1 - AO.under * Math.max(0, -ny));
}

/** Darken a geometry's vertex colours once (shared geometries are baked only once). base: ground height under a vertex. */
export function bakeGeometry(g: THREE.BufferGeometry, base: (x: number, y: number, z: number) => number, reach: number, toWorld?: THREE.Matrix4) {
  const col = g.attributes.color as THREE.BufferAttribute | undefined, pos = g.attributes.position, nrm = g.attributes.normal;
  if (!col || g.userData.ao) return;
  g.userData.ao = true;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    if (toWorld) v.applyMatrix4(toWorld);
    const k = aoFactor(v.y - base(v.x, v.y, v.z), nrm ? nrm.getY(i) : 0, reach);
    col.setXYZ(i, col.getX(i) * k, col.getY(i) * k, col.getZ(i) * k);
  }
  col.needsUpdate = true;
}

/** Bake every vertex-coloured prop under root. surface: the ground height at (x, z). patch(x, z, r): darken the ground
 *  in a circle under a big prop. Returns how many geometries were baked. */
export function bakeWorld(root: THREE.Object3D, surface: (x: number, z: number) => number, patch: (x: number, z: number, r: number) => void): number {
  let n = 0;
  const box = new THREE.Box3(), m = new THREE.Matrix4(), p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
  root.updateWorldMatrix(true, true);
  // The ground height is a search along the track: look it up once per half-metre cell.
  const memo = new Map<number, number>();
  const ground = (x: number, z: number) => { const k = Math.round(x * 2) * 1e6 + Math.round(z * 2); let y = memo.get(k); if (y === undefined) memo.set(k, (y = surface(x, z))); return y; };
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || o.name === 'outline' || !(mesh.material as THREE.Material & { vertexColors?: boolean }).vertexColors) return;
    const g = mesh.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    box.copy(g.boundingBox!);
    const tall = box.max.y - box.min.y;
    const inst = o as THREE.InstancedMesh;
    if (inst.isInstancedMesh) {
      // Local space: every instance stands on the ground at the geometry's lowest point.
      if (!g.userData.ao) { bakeGeometry(g, () => box.min.y, Math.min(AO.reach, tall * 0.4)); n++; }
      if (tall >= AO.bigProp) for (let i = 0; i < inst.count; i++) {
        inst.getMatrixAt(i, m);
        m.premultiply(o.matrixWorld).decompose(p, q, s);
        patch(p.x, p.z, Math.max(box.max.x - box.min.x, box.max.z - box.min.z) * Math.max(s.x, s.z) * 0.65);
      }
    } else if (!g.userData.ao) {
      bakeGeometry(g, (x, _y, z) => ground(x, z), AO.reach, o.matrixWorld);
      n++;
    }
  });
  return n;
}

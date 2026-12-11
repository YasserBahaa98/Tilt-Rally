// Final-lap sky drops on screen (the race decides where they land and who they hit: src/sim/drops.ts).
// Each course has its own: Gearworks lava bombs, Coast cannonballs from a ship offshore, Snowglobe giant snowballs,
// Battery power sparks. A red ring shows exactly where one will hit, filling in as it falls, then a splash. Owner, 2026-12-11.
// Spec: design/quick-specs/finale-awards-phone-engine-2026-12-11.md (revision 1).
import * as THREE from 'three';
import { DROP_FLY, DROP_KEEP, DROP_R } from '../../sim/drops.ts';
import type { Race } from '../../sim/race.ts';
import type { Track } from '../../sim/track.ts';
import { toon } from '../style.ts';

/** How each course's drop looks: head and trail colours, splash colour, size, whether it glows (no fog), where from. */
interface Style { head: number; trail: number; splash: number; size: number; glow: boolean; from: 'sky' | 'ship' }
const STYLES: Record<string, Style> = {
  gearworks: { head: 0xffb347, trail: 0xe8441a, splash: 0xff7a1a, size: 2, glow: true, from: 'sky' },
  coast: { head: 0x23232b, trail: 0xb9bec6, splash: 0xffb060, size: 1.4, glow: false, from: 'ship' },
  snowglobe: { head: 0xffffff, trail: 0xe4f1ff, splash: 0xbfe6ff, size: 2.2, glow: false, from: 'sky' },
  battery: { head: 0xfff6a0, trail: 0x2ad8ff, splash: 0x2ad8ff, size: 1.3, glow: true, from: 'sky' },
};
const TRAIL = 4, MAX = 12, FALL = 32, AHEAD = 45; // blobs per drop, drops drawn at once, metres up and ahead it comes from

/** A stable 0-1 number per drop id and salt (which way it comes in from). */
const hash = (id: number, salt: number) => { const x = Math.sin(id * 12.9898 + salt * 78.233) * 43758.5453; return x - Math.floor(x); };

/** A little cartoon ship anchored offshore, for the Coast's cannonballs. */
function ship(at: THREE.Vector3): THREE.Group {
  const g = new THREE.Group();
  const part = (geo: THREE.BufferGeometry, color: number, x: number, y: number, z: number) => { const m = new THREE.Mesh(geo, toon({ color })); m.position.set(x, y, z); g.add(m); };
  part(new THREE.BoxGeometry(16, 4, 5), 0x8a5a36, 0, 1.5, 0); // hull
  part(new THREE.BoxGeometry(14, 0.6, 4.4), 0xc89a5e, 0, 3.8, 0); // deck
  part(new THREE.CylinderGeometry(0.3, 0.35, 14, 8), 0x6a4428, 0, 10, 0); // mast
  part(new THREE.BoxGeometry(0.3, 7, 9), 0xf4efe2, 0, 10.5, 0); // sail
  part(new THREE.BoxGeometry(0.15, 1.4, 2.4), 0xd8342c, 0, 17.5, 1.2); // flag
  part(new THREE.CylinderGeometry(0.6, 0.7, 3, 10).rotateZ(Math.PI / 2), 0x2a2a30, 0, 4.6, 0); // cannon
  g.position.copy(at);
  return g;
}

export function buildFinale(track: Track, root: THREE.Group, id: string, quality: 'low' | 'high', seaY: number) {
  const st = STYLES[id] ?? STYLES.gearworks;
  const n = quality === 'high' ? MAX : 8;
  const blobs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(st.size, 1), new THREE.MeshBasicMaterial({ fog: !st.glow, toneMapped: !st.glow }), n * TRAIL);
  blobs.setColorAt(0, new THREE.Color());
  const disc = new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2);
  // The warning: a red ring the size of the hit, and a red disc filling it as the drop comes down.
  const warn = { color: 0xff3326, transparent: true, depthWrite: false, toneMapped: false, fog: false };
  const rings = new THREE.InstancedMesh(new THREE.RingGeometry(0.86, 1, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ ...warn, opacity: 0.95 }), n);
  const marks = new THREE.InstancedMesh(disc, new THREE.MeshBasicMaterial({ ...warn, opacity: 0.4 }), n);
  const splashes = new THREE.InstancedMesh(disc, new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), n);
  splashes.setColorAt(0, new THREE.Color());
  for (const m of [blobs, rings, marks, splashes]) { m.count = 0; m.frustumCulled = false; root.add(m); }

  // Coast: the ship sits out at sea, off the side of the course away from the land.
  let from: THREE.Vector3 | null = null;
  if (st.from === 'ship') {
    const box = new THREE.Box3().setFromPoints(track.samples.map((p) => new THREE.Vector3(p.x, 0, p.z)));
    const boat = ship(new THREE.Vector3(box.min.x - 70, seaY, box.getCenter(new THREE.Vector3()).z));
    root.add(boat);
    from = boat.position.clone().add(new THREE.Vector3(0, 6, 0));
  }
  const tmp = new THREE.Object3D(), col = new THREE.Color(), HEAD = new THREE.Color(st.head), TAIL = new THREE.Color(st.trail), SPLASH = new THREE.Color(st.splash);

  return {
    update(race: Race | null) {
      let b = 0, m = 0, k = 0;
      for (const d of race?.drops ?? []) {
        const u = (race!.tick - d.spawn) / DROP_FLY;
        if (u < 1) {
          if (m >= n) continue;
          // From the sky ahead (so it falls into view, a little to one side), or from the ship in an arc.
          const p = track.at(d.s), side = (hash(d.id, 1) - 0.5) * 50;
          const ox = from ? from.x : d.x + p.tx * AHEAD - p.tz * side, oz = from ? from.z : d.z + p.tz * AHEAD + p.tx * side;
          for (let j = 0; j < TRAIL; j++) {
            const w = Math.max(0, u - j * 0.06);
            const y = from ? from.y + (d.y - from.y) * w + 120 * w * (1 - w) : d.y + FALL * (1 - w * w);
            tmp.position.set(ox + (d.x - ox) * w, y, oz + (d.z - oz) * w);
            tmp.scale.setScalar(1 - j * 0.22); tmp.updateMatrix();
            blobs.setMatrixAt(b, tmp.matrix); blobs.setColorAt(b++, j ? TAIL : HEAD);
          }
          tmp.position.set(d.x, d.y + 0.16, d.z); tmp.scale.setScalar(DROP_R); tmp.updateMatrix();
          rings.setMatrixAt(m, tmp.matrix);
          tmp.position.y = d.y + 0.14; tmp.scale.setScalar(Math.max(0.05, DROP_R * u)); tmp.updateMatrix();
          marks.setMatrixAt(m++, tmp.matrix);
        } else if (k < n) {
          const g = (race!.tick - d.land) / DROP_KEEP;
          tmp.position.set(d.x, d.y + 0.18, d.z); tmp.scale.setScalar(3 + 3.5 * g); tmp.updateMatrix();
          splashes.setMatrixAt(k, tmp.matrix); splashes.setColorAt(k++, col.copy(SPLASH).multiplyScalar(1 - g));
        }
      }
      blobs.count = b; rings.count = m; marks.count = m; splashes.count = k;
      for (const x of [blobs, rings, marks, splashes]) x.instanceMatrix.needsUpdate = true;
      for (const x of [blobs, splashes]) if (x.instanceColor) x.instanceColor.needsUpdate = true;
    },
  };
}

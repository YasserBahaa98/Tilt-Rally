// v2.3 boost gates: a roller shutter across each gated route, just past its mouth. It rolls up while the
// route is open (track.gates) and its light bar turns from red to green. While shut, a low lit barrier along the main
// road's edge across the mouth shows where you're held; it sinks into the road when the gate opens.
import * as THREE from 'three';
import type { Track } from '../../sim/track.ts';
import { at, merge, paint, rbox } from '../geo.ts';
import { TOON, outlineProp } from '../style.ts';

const RAIL_H = 0.8, RAIL_STEP = 2; // m
const DOOR_H = 3.4, HEAD_H = 4.2, ROLL_RATE = 8; // m, m, 1/s: how fast it chases open or shut
const SHUT = new THREE.Color(0xff4d3d), OPEN = new THREE.Color(0x7dff8a);

/** Builds the shutters into `group`; update() each frame rolls them to the state in track.gates. */
export function buildGates(track: Track, group: THREE.Group) {
  const doors: { door: THREE.Mesh; rail: THREE.Group; light: THREE.MeshBasicMaterial; bi: number; up: number }[] = [];
  (track.def.branches ?? []).forEach((b, bi) => {
    if (!b.gate) return;
    const s = track.mouth(bi)[1], p = track.at(s), o = track.branchAt(bi, s).o, w = b.width + 2.4;
    const frame = new THREE.Mesh(merge([
      paint(at(rbox(0.5, HEAD_H, 0.6, 0.1), -w / 2 - 0.25, HEAD_H / 2, 0), 0x2c2a40),
      paint(at(rbox(0.5, HEAD_H, 0.6, 0.1), w / 2 + 0.25, HEAD_H / 2, 0), 0x2c2a40),
      paint(at(rbox(w + 1, 0.7, 0.8, 0.1), 0, HEAD_H + 0.35, 0), 0x2c2a40),
    ]), TOON.solid);
    const light = new THREE.MeshBasicMaterial({ color: SHUT });
    const bar = new THREE.Mesh(at(new THREE.BoxGeometry(w * 0.8, 0.22, 0.1), 0, HEAD_H + 0.35, -0.42), light);
    const slats = Array.from({ length: 6 }, (_, i) => paint(at(rbox(w, DOOR_H / 6 - 0.06, 0.25, 0.05), 0, (i + 0.5) * (DOOR_H / 6), 0), i % 2 ? 0x9aa3b5 : 0xb8c0cf));
    const door = new THREE.Mesh(merge(slats), TOON.solid);
    outlineProp(frame, 0.05);
    const g = new THREE.Group();
    g.position.set(p.x - p.tz * o, p.y + track.branchAt(bi, s).dy, p.z + p.tx * o);
    g.rotation.y = Math.atan2(p.tx, p.tz);
    g.add(frame, bar, door);
    group.add(g);
    // The barrier: short boxes along the main road's wall line, across the mouth (two meshes: body and light strip).
    const [m0, m1] = track.mouth(bi), side = Math.sign(b.offset), body: THREE.BufferGeometry[] = [], strip: THREE.BufferGeometry[] = [];
    for (let d = m0; d < m1; d += RAIL_STEP) {
      const q = track.at(d + RAIL_STEP / 2), l = side * (track.wallAt(d) + 0.3), ry = Math.atan2(q.tx, q.tz);
      const x = q.x - q.tz * l, z = q.z + q.tx * l;
      body.push(paint(at(new THREE.BoxGeometry(0.3, RAIL_H, RAIL_STEP + 0.05), x, q.y + RAIL_H / 2, z, ry), 0x2c2a40));
      strip.push(at(new THREE.BoxGeometry(0.34, 0.14, RAIL_STEP + 0.05), x, q.y + RAIL_H - 0.12, z, ry));
    }
    const rail = new THREE.Group();
    rail.add(new THREE.Mesh(merge(body), TOON.solid), new THREE.Mesh(merge(strip), light));
    group.add(rail);
    doors.push({ door, rail, light, bi, up: 0 });
  });
  return {
    update(dt: number) {
      for (const d of doors) {
        const want = track.gates[d.bi] > 0 ? 1 : 0;
        d.up += (want - d.up) * (1 - Math.exp(-dt * ROLL_RATE));
        d.door.position.y = d.up * (HEAD_H - 0.4);
        d.door.scale.y = 1 - d.up * 0.85; // rolls up into the head
        d.rail.position.y = -d.up * (RAIL_H + 0.1);
        d.light.color.copy(want ? OPEN : SHUT);
      }
    },
  };
}

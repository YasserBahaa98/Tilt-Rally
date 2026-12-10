// Moving hazards, drawn where the sim has them (hazardAt): a jeep, a tram, a snow groomer, a rolling gear.
// Each faces the way it's crossing; the gear rolls.
import * as THREE from 'three';
import { DT } from '../../sim/kart.ts';
import type { Race } from '../../sim/race.ts';
import { hazardAt, type HazardDef, type Track } from '../../sim/track.ts';
import { at, merge, paint, rbox } from '../geo.ts';
import { TOON, outlineProp, toon } from '../style.ts';
import { groomerGeo } from './props-snow.ts';

const DARK = 0x23262d;
/** Warning beacons: red while the hazard is on the road, a slow amber pulse while it waits off to the side. */
const BEACON_ON = new THREE.Color(0xff3b2e), BEACON_IDLE = new THREE.Color(0xffb020), BEACON_OFF = new THREE.Color(0x3a2a10);

/** Yellow and black hatching for the crossing strip (shared by every hazard). */
function hatch(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256; c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffc61a'; g.fillRect(0, 0, 256, 64);
  g.fillStyle = '#1d1b2e';
  for (let x = -64; x < 256; x += 40) { g.beginPath(); g.moveTo(x, 64); g.lineTo(x + 20, 64); g.lineTo(x + 84, 0); g.lineTo(x + 64, 0); g.fill(); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping;
  return t;
}

function wheels(x: number, z: number[], r: number) {
  return z.flatMap((zz) => [-1, 1].map((s) => paint(at(new THREE.CylinderGeometry(r, r, 0.35, 12), s * x, r, zz, 0, 0, Math.PI / 2), DARK)));
}

/** Each model faces +z, the way it moves. */
/** Hazard fade (backlog D1): a hazard between a view's camera and its kart drops to HAZARD_FADE opacity, easing at FADE_RATE /s. */
const HAZARD_FADE = 0.3, FADE_RATE = 10, HAZARD_RADIUS = 3.2, HAZARD_MID = 2; // m: how near the camera-kart line counts as in the way; height of its middle

/** True when a hazard centred at c is in the way: within HAZARD_RADIUS of the segment eye -> kart, nearer the eye than the kart is. */
export function blocksView(c: { x: number; y: number; z: number }, eye: { x: number; y: number; z: number }, kart: { x: number; y: number; z: number }): boolean {
  const dx = kart.x - eye.x, dy = kart.y - eye.y, dz = kart.z - eye.z, len2 = dx * dx + dy * dy + dz * dz;
  if (len2 < 1e-6) return false;
  const t = ((c.x - eye.x) * dx + (c.y - eye.y) * dy + (c.z - eye.z) * dz) / len2;
  if (t <= 0 || t >= 1) return false; // behind the camera, or past the kart
  const px = eye.x + dx * t - c.x, py = eye.y + dy * t - c.y, pz = eye.z + dz * t - c.z;
  return px * px + py * py + pz * pz < HAZARD_RADIUS * HAZARD_RADIUS;
}

function model(kind: HazardDef['kind']): THREE.BufferGeometry {
  if (kind === 'jeep') return merge([
    paint(rbox(2.0, 0.9, 4.0, 0.25).translate(0, 1.05, 0), 0xd9a423),
    paint(rbox(1.9, 0.75, 2.0, 0.15).translate(0, 1.85, -0.4), 0xd9a423),
    paint(rbox(1.95, 0.5, 1.6, 0.08, 1).translate(0, 1.95, -0.2), 0x1c2a38),
    paint(rbox(2.1, 0.3, 0.3, 0.1, 1).translate(0, 0.9, 2.05), DARK), // bumper
    paint(new THREE.CylinderGeometry(0.15, 0.15, 0.3, 8).translate(0, 2.35, -0.4), 0xe53b2c), // light bar
    ...wheels(0.95, [-1.3, 1.3], 0.45),
  ]);
  if (kind === 'tram') return merge([
    paint(rbox(2.6, 2.8, 12, 0.5).translate(0, 1.9, 0), 0xe6e1d6),
    paint(rbox(2.65, 0.9, 11.4, 0.1, 1).translate(0, 2.4, 0), 0x1c2a38), // windows
    paint(rbox(2.66, 0.35, 12.05, 0.1, 1).translate(0, 1.2, 0), 0x2ad8ff), // neon stripe
    paint(rbox(0.8, 0.12, 2.0, 0.05, 1).translate(0, 3.5, 0), DARK), // pantograph base
    paint(new THREE.CylinderGeometry(0.05, 0.05, 2.4, 5).rotateX(0.9).translate(0, 4.4, 0.4), DARK),
    ...wheels(1.05, [-4, -2.8, 2.8, 4], 0.4),
  ]);
  if (kind === 'groomer') return groomerGeo();
  // A gear standing on edge (axle across, so it rolls along z), with teeth.
  const parts = [paint(new THREE.CylinderGeometry(2.6, 2.6, 1.1, 24).rotateZ(Math.PI / 2), 0xa0442c), paint(new THREE.CylinderGeometry(0.7, 0.7, 1.4, 12).rotateZ(Math.PI / 2), DARK)];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    parts.push(paint(rbox(0.9, 0.7, 0.7, 0.1, 1).rotateX(a).translate(0, Math.cos(a) * 2.85, Math.sin(a) * 2.85), 0x7a3220));
  }
  return merge(parts); // centred on the axle: raised by the mesh, so it rolls in place
}

export function buildHazards(track: Track, group: THREE.Group) {
  const items = (track.def.hazards ?? []).map((h) => {
    // Its own material (always transparent, opaque at 1), so each view can fade it on its own.
    const mat = toon({ vertexColors: true });
    mat.transparent = true;
    const root = new THREE.Group(), mesh = new THREE.Mesh(model(h.kind), mat);
    outlineProp(mesh, 0.05);
    root.add(mesh);
    group.add(root);
    // Where it crosses: a hatched strip across the road, and a beacon post on each side.
    const s = h.at * track.length, p = track.at(s), heading = Math.atan2(p.tx, p.tz), hw = track.halfWidthAt(s), wall = track.wallAt(s);
    const stripe = hatch(); // its own: the stripe count follows this crossing's width
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(hw * 2, h.wid * 2 + 1.5), new THREE.MeshBasicMaterial({ map: stripe, transparent: true, opacity: 0.85, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }));
    stripe.repeat.set(hw / 4, 1);
    strip.rotation.order = 'YXZ'; // turn to the road, then lay it flat
    strip.rotation.set(-Math.PI / 2, heading, 0);
    strip.position.set(p.x, p.y + 0.04, p.z);
    strip.renderOrder = 1;
    group.add(strip);
    const lamp = new THREE.MeshBasicMaterial({ color: BEACON_IDLE });
    const post = merge([paint(new THREE.CylinderGeometry(0.12, 0.15, 3, 6).translate(0, 1.5, 0), DARK), paint(rbox(0.5, 0.3, 0.5, 0.08).translate(0, 3.05, 0), DARK)]);
    // Just before the crossing on each side, clear of the hazard's sweep (it slides across at exactly s, wid either way).
    const q = track.at(s - h.wid - 2.5);
    for (const side of [-1, 1]) {
      const l = side * (track.wallAt(q.s) + 0.8), x = q.x - q.tz * l, z = q.z + q.tx * l;
      const pm = new THREE.Mesh(post, TOON.solid);
      pm.position.set(x, q.y, z);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), lamp);
      bulb.position.set(x, q.y + 3.45, z);
      group.add(pm, bulb);
    }
    return { h, root, mesh, mat, facing: 0, roll: 0, last: 0, lamp, hw, fades: [] as number[] };
  });
  const mid = new THREE.Vector3();
  return {
    /** Before drawing view v: fade the hazards between its camera (eye) and its kart, easing per view. */
    fade(eye: THREE.Vector3, kart: { x: number; y: number; z: number }, v: number, dt: number) {
      const ease = 1 - Math.exp(-dt * FADE_RATE), aim = { x: kart.x, y: kart.y + 1, z: kart.z };
      for (const it of items) {
        mid.copy(it.root.position); mid.y += HAZARD_MID;
        const want = blocksView(mid, eye, aim) ? HAZARD_FADE : 1;
        const o = (it.fades[v] ?? 1) + (want - (it.fades[v] ?? 1)) * ease;
        it.fades[v] = o;
        it.mat.opacity = o;
        it.mat.depthWrite = o > 0.99;
        for (const c of it.mesh.children) c.visible = o > 0.99; // the ink outline only on a solid hazard
      }
    },
    update(race: Race | null, time: number) {
      const t = race ? race.tick * DT : time;
      for (const it of items) {
        const p = hazardAt(track, it.h, t);
        it.root.position.set(p.x, p.y, p.z);
        if (p.dir !== 0) it.facing = p.heading + (p.dir < 0 ? Math.PI : 0);
        it.root.rotation.y = it.facing;
        if (it.h.kind === 'gear') {
          // Roll: angle from distance moved across the road.
          it.roll += Math.abs(p.lateral - it.last) / 2.6; // it turns to face its way, so it always rolls forward
          it.mesh.rotation.x = it.roll;
          it.mesh.position.y = 3.2;
        }
        it.last = p.lateral;
        // On the road (or about to be): steady red. Off to the side: a slow amber pulse.
        if (Math.abs(p.lateral) < it.hw + 3) it.lamp.color.copy(BEACON_ON);
        else it.lamp.color.copy(BEACON_IDLE).lerp(BEACON_OFF, 0.5 + 0.5 * Math.sin(t * 5));
      }
    },
  };
}

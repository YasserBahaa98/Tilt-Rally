// Kart bodies made from rounded parts. Each vehicle is one merged body mesh (with an outline),
// plus wheels and a steering wheel that animate. Forward is +z, the ground is y = 0.
import * as THREE from 'three';
import type { VehicleId } from '../../sim/vehicles.ts';
import { at, merge, paint, rbox as rbox2, shade, tyre } from '../geo.ts';
import { shared } from '../dispose.ts';
import { outline, setGloss, toon } from '../style.ts';
import { BRUSHED, CARBON, LIVERY, ROUNDEL, decal, liveryTexture, skin, skinTyre } from './livery.ts';

// Rounder than the world's boxes: karts are seen up close.
const rbox = (w: number, h: number, d: number, r: number) => rbox2(w, h, d, r, 4);
const done = <T extends THREE.BufferGeometry>(g: T) => { g.userData.skinned = true; return g; };
/** Carbon-fibre and brushed-metal parts sample their patch of the kart's atlas (painted white so it shows true). */
const carbon = (g: THREE.BufferGeometry) => done(paint(skin(g, CARBON), 0xffffff));
const metal = (g: THREE.BufferGeometry) => done(paint(skin(g, BRUSHED), 0xffffff));
type V3 = [number, number, number];

export interface KartModel {
  root: THREE.Group;
  body: THREE.Group;            // leans and squashes; holds everything but the shadow
  wheels: THREE.Object3D[];     // spin around x: [front left, front right, rear axle]
  frontPivots: THREE.Object3D[]; // turn around y with the steering
  seat: THREE.Object3D;         // where the driver sits
  exhausts: THREE.Vector3[];    // pipe ends, in kart space, for boost flames
}

const WHITE = 0xf4f1ea, DARK = 0x2a2b36, CHROME = 0xc9d0dc, TYRE = 0x26252e;

interface Spec {
  front: { r: number; w: number; x: number; z: number };
  rear: { r: number; w: number; x: number; z: number };
  parts(color: THREE.Color): THREE.BufferGeometry[];
  steer: [y: number, z: number];
  seat: [y: number, z: number];
  exhausts: THREE.Vector3[];
  pads?: boolean; // Hover: glowing pads instead of tyres
  /** Livery panels lying on top surfaces: [x, y, z, width, length]. */
  decks: [number, number, number, number, number][];
  /** Number roundels on the right flank (mirrored to the left): [x, y, z, size]. */
  roundels: [number, number, number, number][];
  /** Head and tail lights (x mirrored when non-zero). */
  heads: V3[]; tails: V3[];
}

const pipe = (x: number, y: number, z: number, len: number, r: number) => [
  paint(at(new THREE.CylinderGeometry(r, r * 1.15, len, 12), x, y, z, 0, Math.PI / 2), CHROME),
  paint(at(new THREE.TorusGeometry(r * 1.05, r * 0.3, 6, 12), x, y, z - len / 2), DARK),
];

const SPECS: Record<VehicleId, Spec> = {
  // Buggy: a short rounded tub, chunky bumpers, side pods, roll hoop and a little wing. Nimble.
  buggy: {
    front: { r: 0.36, w: 0.32, x: 0.74, z: 0.74 },
    rear: { r: 0.42, w: 0.4, x: 0.78, z: -0.72 },
    steer: [0.98, 0.22], seat: [0.55, -0.28],
    decks: [[0, 0.673, 0.95, 0.82, 0.5]], roundels: [[0.852, 0.48, 0.1, 0.26]],
    heads: [[0.3, 0.56, 1.26]], tails: [[0.5, 0.42, -1.26]],
    exhausts: [new THREE.Vector3(0.32, 0.55, -1.2), new THREE.Vector3(-0.32, 0.55, -1.2)],
    parts: (c) => [
      paint(at(rbox(1.25, 0.42, 1.85, 0.2), 0, 0.55, 0), c),                    // tub
      paint(at(rbox(0.95, 0.3, 0.6, 0.14), 0, 0.52, 0.95), shade(c, 0.06)),       // nose
      paint(at(rbox(0.3, 0.3, 1.0, 0.13), 0.7, 0.48, 0.0), shade(c, -0.12)),      // side pods
      paint(at(rbox(0.3, 0.3, 1.0, 0.13), -0.7, 0.48, 0.0), shade(c, -0.12)),
      paint(at(rbox(1.55, 0.22, 0.26, 0.1), 0, 0.36, 1.22), WHITE),               // bumpers
      paint(at(rbox(1.45, 0.22, 0.26, 0.1), 0, 0.36, -1.12), WHITE),
      paint(at(rbox(0.46, 0.22, 0.05, 0.04), 0, 0.58, 1.26), WHITE),             // number plate
      carbon(at(rbox(0.75, 0.62, 0.2, 0.09), 0, 0.92, -0.55)),              // seat back
      paint(at(new THREE.TorusGeometry(0.5, 0.06, 8, 18, Math.PI), 0, 0.82, -0.7), DARK), // roll hoop
      metal(at(rbox(0.6, 0.34, 0.42, 0.12), 0, 0.84, -0.92)),             // engine
      paint(at(rbox(1.5, 0.07, 0.36, 0.035), 0, 1.28, -1.02), shade(c, -0.05)),   // wing
      paint(at(rbox(0.06, 0.4, 0.14, 0.03), 0.42, 1.08, -1.0), DARK),
      paint(at(rbox(0.06, 0.4, 0.14, 0.03), -0.42, 1.08, -1.0), DARK),
      paint(at(new THREE.CylinderGeometry(0.035, 0.035, 0.5, 6), 0, 0.82, 0.4, 0, -0.9), DARK), // steering column
      ...pipe(0.32, 0.55, -1.0, 0.45, 0.08), ...pipe(-0.32, 0.55, -1.0, 0.45, 0.08),
    ],
  },
  // Hot Rod: long and low, a chrome engine and blower out front, fat rear tyres. Fast, wide turns.
  hotrod: {
    front: { r: 0.32, w: 0.26, x: 0.7, z: 1.05 },
    rear: { r: 0.5, w: 0.5, x: 0.82, z: -0.8 },
    steer: [0.95, 0.05], seat: [0.5, -0.45],
    decks: [[0, 0.682, -1.0, 1.0, 0.4]], roundels: [[0.578, 0.52, -0.6, 0.3]],
    heads: [[0.38, 0.62, 1.29]], tails: [[0.5, 0.42, -1.38]],
    exhausts: [new THREE.Vector3(0.62, 0.5, -0.2), new THREE.Vector3(-0.62, 0.5, -0.2)],
    parts: (c) => [
      paint(at(rbox(1.15, 0.36, 2.5, 0.17), 0, 0.5, 0.05), c),                    // long body
      paint(at(rbox(0.9, 0.32, 1.05, 0.15), 0, 0.72, 0.75), shade(c, 0.05)),      // bonnet
      metal(at(rbox(0.6, 0.34, 0.5, 0.1), 0, 0.98, 0.78)),                // engine
      metal(at(rbox(0.42, 0.22, 0.32, 0.08), 0, 1.22, 0.78)), // blower
      paint(at(rbox(0.5, 0.06, 0.4, 0.03), 0, 1.36, 0.78), DARK),                // intake
      paint(at(rbox(1.0, 0.22, 0.22, 0.1), 0, 0.42, 1.4), CHROME),               // grille bumper
      paint(at(rbox(1.3, 0.2, 0.24, 0.1), 0, 0.38, -1.25), WHITE),               // rear bumper
      carbon(at(rbox(0.9, 0.55, 0.2, 0.09), 0, 0.88, -0.75)),              // seat back
      paint(at(rbox(0.3, 0.2, 0.9, 0.09), 0.62, 0.45, 0.3), shade(c, -0.15)),    // running boards
      paint(at(rbox(0.3, 0.2, 0.9, 0.09), -0.62, 0.45, 0.3), shade(c, -0.15)),
      paint(at(new THREE.CylinderGeometry(0.035, 0.035, 0.5, 6), 0, 0.8, 0.25, 0, -1.0), DARK),
      ...pipe(0.62, 0.5, 0.05, 0.55, 0.07), ...pipe(-0.62, 0.5, 0.05, 0.55, 0.07), // side pipes
    ],
  },
  // Zip: a tiny bubble car on big wheels, round headlights, no wing. Quick off the line.
  zip: {
    front: { r: 0.38, w: 0.3, x: 0.7, z: 0.58 },
    rear: { r: 0.4, w: 0.32, x: 0.7, z: -0.55 },
    steer: [0.95, 0.28], seat: [0.5, -0.18],
    decks: [[0, 0.772, 0.75, 0.9, 0.36]], roundels: [[0.602, 0.6, 0.05, 0.38]],
    heads: [], tails: [[0.42, 0.5, -0.97]],
    exhausts: [new THREE.Vector3(0, 0.4, -0.95)],
    parts: (c) => [
      paint(at(rbox(1.2, 0.55, 1.55, 0.27), 0, 0.6, 0), c),
      paint(at(rbox(1.05, 0.3, 0.45, 0.14), 0, 0.62, 0.75), shade(c, 0.08)),
      paint(at(new THREE.SphereGeometry(0.14, 12, 8), 0.34, 0.68, 0.98), 0xfff6c8),
      paint(at(new THREE.SphereGeometry(0.14, 12, 8), -0.34, 0.68, 0.98), 0xfff6c8),
      paint(at(rbox(1.3, 0.2, 0.22, 0.1), 0, 0.36, 0.92), WHITE),
      paint(at(rbox(1.25, 0.2, 0.22, 0.1), 0, 0.36, -0.85), WHITE),
      carbon(at(rbox(0.75, 0.55, 0.18, 0.09), 0, 0.98, -0.5)),
      paint(at(new THREE.CylinderGeometry(0.035, 0.035, 0.45, 6), 0, 0.85, 0.42, 0, -0.9), DARK),
      ...pipe(0, 0.4, -0.8, 0.3, 0.07),
    ],
  },
  // Hover: a sleek hull floating on four glowing pads, a fan at the back. Long smooth drifts.
  hover: {
    front: { r: 0.2, w: 0.2, x: 0.72, z: 0.75 },
    rear: { r: 0.2, w: 0.2, x: 0.72, z: -0.75 },
    steer: [1.0, 0.25], seat: [0.62, -0.3], pads: true,
    decks: [[0, 0.787, 0.95, 0.86, 0.62]], roundels: [[0.907, 0.72, -0.35, 0.36]],
    heads: [[0.3, 0.67, 1.36]], tails: [[0.5, 0.7, -1.11]],
    exhausts: [new THREE.Vector3(0, 0.75, -1.35)],
    parts: (c) => [
      paint(at(rbox(1.4, 0.38, 2.2, 0.18), 0, 0.62, 0), c),
      paint(at(rbox(1.0, 0.25, 0.8, 0.12), 0, 0.66, 0.95), shade(c, 0.1)),
      paint(at(rbox(0.25, 0.5, 0.9, 0.1), 0.78, 0.7, -0.35), shade(c, -0.12)),
      paint(at(rbox(0.25, 0.5, 0.9, 0.1), -0.78, 0.7, -0.35), shade(c, -0.12)),
      paint(at(new THREE.TorusGeometry(0.42, 0.1, 8, 20), 0, 0.85, -1.15), DARK),
      paint(at(new THREE.CylinderGeometry(0.36, 0.36, 0.12, 16), 0, 0.85, -1.15, 0, Math.PI / 2), CHROME),
      carbon(at(rbox(0.8, 0.6, 0.18, 0.09), 0, 1.0, -0.62)),
      paint(at(new THREE.CylinderGeometry(0.035, 0.035, 0.5, 6), 0, 0.88, 0.45, 0, -0.9), DARK),
    ],
  },
  // Brick: a little tow truck, boxy bonnet, bull bar and twin exhaust stacks. Shoves others aside.
  brick: {
    front: { r: 0.44, w: 0.4, x: 0.8, z: 0.85 },
    rear: { r: 0.46, w: 0.46, x: 0.82, z: -0.8 },
    steer: [1.05, 0.25], seat: [0.62, -0.15],
    decks: [[0, 0.932, 0.2, 1.2, 0.55]], roundels: [[0.752, 0.7, 0.15, 0.4]],
    heads: [[0.5, 1.15, 1.29]], tails: [[0.6, 0.9, -1.33]],
    exhausts: [new THREE.Vector3(0.62, 1.85, -0.55), new THREE.Vector3(-0.62, 1.85, -0.55)],
    parts: (c) => [
      paint(at(rbox(1.5, 0.5, 2.6, 0.14), 0, 0.68, 0), c),
      paint(at(rbox(1.35, 0.55, 0.85, 0.14), 0, 1.15, 0.85), shade(c, 0.05)),
      paint(at(rbox(1.1, 0.12, 0.6, 0.05), 0, 1.45, 0.85), shade(c, -0.15)),
      paint(at(rbox(1.5, 0.5, 0.14, 0.05), 0, 1.0, -1.25), shade(c, -0.12)),
      paint(at(rbox(0.14, 0.5, 1.2, 0.05), 0.72, 1.0, -0.7), shade(c, -0.12)),
      paint(at(rbox(0.14, 0.5, 1.2, 0.05), -0.72, 1.0, -0.7), shade(c, -0.12)),
      paint(at(new THREE.TorusGeometry(0.6, 0.07, 8, 18, Math.PI), 0, 0.55, 1.4, 0, 0, 0), CHROME),
      paint(at(rbox(1.6, 0.22, 0.2, 0.08), 0, 0.5, 1.42), CHROME),
      paint(at(new THREE.CylinderGeometry(0.08, 0.09, 1.2, 10), 0.62, 1.25, -0.55), CHROME),
      paint(at(new THREE.CylinderGeometry(0.08, 0.09, 1.2, 10), -0.62, 1.25, -0.55), CHROME),
      carbon(at(rbox(0.9, 0.55, 0.2, 0.09), 0, 1.0, -0.42)),
      paint(at(new THREE.CylinderGeometry(0.035, 0.035, 0.5, 6), 0, 0.9, 0.42, 0, -0.9), DARK),
    ],
  },
  // Moto: a chunky little bike, the driver astride it, one pipe. Sharp but light.
  moto: {
    front: { r: 0.42, w: 0.2, x: 0, z: 0.82 },
    rear: { r: 0.44, w: 0.24, x: 0, z: -0.78 },
    steer: [1.05, 0.45], seat: [0.62, -0.25],
    decks: [[0, 1.157, 0.35, 0.4, 0.5]], roundels: [[0.252, 0.98, 0.35, 0.26]],
    heads: [], tails: [[0, 0.95, -0.76]],
    exhausts: [new THREE.Vector3(0.28, 0.45, -1.0)],
    parts: (c) => [
      paint(at(rbox(0.42, 0.45, 1.5, 0.18), 0, 0.68, 0), c),
      paint(at(rbox(0.5, 0.35, 0.6, 0.17), 0, 0.98, 0.35), shade(c, 0.08)),
      paint(at(rbox(0.46, 0.14, 0.7, 0.07), 0, 0.92, -0.35), DARK),
      paint(at(rbox(0.3, 0.5, 0.12, 0.05), 0, 1.0, 0.85, 0, -0.3), shade(c, -0.1)),
      paint(at(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 6), 0, 1.15, 0.62, 0, 0, Math.PI / 2), CHROME),
      paint(at(new THREE.SphereGeometry(0.1, 10, 8), 0, 1.0, 0.95), 0xfff6c8),
      paint(at(new THREE.CylinderGeometry(0.04, 0.04, 0.7, 6), 0.16, 0.6, 0.55, 0, 0.5), CHROME),
      paint(at(new THREE.CylinderGeometry(0.04, 0.04, 0.7, 6), -0.16, 0.6, 0.55, 0, 0.5), CHROME),
      ...pipe(0.28, 0.45, -0.75, 0.5, 0.07),
    ],
  },
};

const tyreGeos = new Map<string, THREE.BufferGeometry>();

/** One wheel (tyre, rim, hub) at the origin, axle along x. side flips the hub to the outside. */
/** Where each wheel (or Hover pad) meets the ground, [x, z] in model space: for the contact shadow. One per side, or one on the centreline (Moto). */
export function wheelContacts(id: VehicleId): [number, number][] {
  const out: [number, number][] = [];
  for (const w of [SPECS[id].front, SPECS[id].rear]) for (const x of w.x ? [w.x, -w.x] : [0]) out.push([x, w.z]);
  return out;
}

function wheelGeo(r: number, w: number, color: THREE.Color, side: number, pads = false): THREE.BufferGeometry {
  if (pads) return merge([ // a glowing hover pad: bright core in a dark ring (bright enough to bloom)
    skin(paint(at(new THREE.CylinderGeometry(r * 1.6, r * 1.8, r * 0.6, 14), 0, 0, 0), DARK)),
    skin(paint(at(new THREE.SphereGeometry(r * 1.2, 12, 8).scale(1, 0.5, 1), 0, -r * 0.2, 0), 0x7df9ff)),
  ]);
  return merge([
    skinTyre(paint(tyre(r, w, 20), 0xffffff), r, w), // lettered sidewalls and a chevron tread, from the atlas
    paint(skin(at(new THREE.CylinderGeometry(r * 0.6, r * 0.6, w * 0.9, 18), 0, 0, 0, 0, 0, Math.PI / 2), BRUSHED), 0xffffff),
    skin(paint(at(new THREE.CylinderGeometry(r * 0.28, r * 0.32, 0.06, 12), side * w * 0.47, 0, 0, 0, 0, Math.PI / 2), color)),
  ]);
}

/** Head and tail lights glow (unlit, bright enough to bloom). Shared by every kart. */
const lightMat = shared(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }));
lightMat.color.setScalar(2.2);

/** extra: parts in seat space (the driver's body), merged into the kart's shell to save draw calls.
 *  label: the race number painted on it. */
export function buildKartModel(vehicle: VehicleId, color: string, extra: THREE.BufferGeometry[] = [], label = ''): KartModel {
  const spec = SPECS[vehicle], c = new THREE.Color(color);
  const root = new THREE.Group(), body = new THREE.Group();
  root.add(body);
  // This kart's paint job: one atlas, one material for its shell and wheels (freed with the race).
  const mat = toon({ map: liveryTexture(color, label), vertexColors: true, rim: true, gloss: true });
  // The steering wheel is part of the shell too: tilted on its column.
  const wheel = merge([skin(paint(new THREE.TorusGeometry(0.17, 0.035, 6, 16), DARK)), skin(paint(rbox(0.3, 0.05, 0.04, 0.02), DARK))]).rotateX(-0.9).translate(0, spec.steer[0], spec.steer[1]);
  const decals: THREE.BufferGeometry[] = [];
  for (const [x, y, z, w, l] of spec.decks) decals.push(done(paint(decal(w, l, LIVERY).translate(x, y, z), 0xffffff)));
  for (const [x, y, z, size] of spec.roundels) for (const side of [-1, 1]) {
    // A disc on the flank, facing out.
    const g = skin(new THREE.CircleGeometry(size / 2, 20), ROUNDEL).rotateY(side * Math.PI / 2).translate(side * x, y, z);
    decals.push(done(paint(g, 0xffffff)));
  }
  const paintwork = [...spec.parts(c), ...decals].map((g) => (g.userData.skinned ? g : skin(g)));
  const rider = extra.map((g) => g.translate(0, spec.seat[0], spec.seat[1])).map((g) => (g.userData.skinned ? g : skin(g)));
  const shiny = paintwork.reduce((n, g) => n + g.attributes.position.count, 0); // merge keeps vertex order: paintwork first
  const shell = new THREE.Mesh(setGloss(merge([...paintwork, ...rider, wheel]), 1, shiny), mat);
  outline(shell, 0.035);
  body.add(shell);
  const lamps: THREE.BufferGeometry[] = [];
  const lamp = (p: V3, col: number, sx: number) => lamps.push(paint(new THREE.SphereGeometry(0.075, 10, 6).scale(1.3, 0.8, 0.5).translate(sx * p[0], p[1], p[2]), col));
  for (const p of spec.heads) for (const sx of p[0] ? [-1, 1] : [1]) lamp(p, 0xfff4d6, sx);
  for (const p of spec.tails) for (const sx of p[0] ? [-1, 1] : [1]) lamp(p, 0xff3030, sx);
  if (lamps.length) body.add(new THREE.Mesh(merge(lamps), lightMat));

  const key = `${vehicle}:${color}`;
  const make = (side: number, f: Spec['front']) => {
    const k = `${key}:${f.r}:${side}`;
    let g = tyreGeos.get(k);
    if (!g) tyreGeos.set(k, (g = shared(setGloss(wheelGeo(f.r, f.w, c, side, spec.pads), 0))));
    return new THREE.Mesh(g, mat);
  };
  const frontPivots: THREE.Object3D[] = [], wheels: THREE.Object3D[] = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * spec.front.x, spec.front.r, spec.front.z);
    const w = make(side, spec.front);
    pivot.add(w);
    body.add(pivot);
    frontPivots.push(pivot);
    wheels.push(w);
  }
  // Rear axle: both rear wheels in one mesh, spun together.
  const rl = wheelGeo(spec.rear.r, spec.rear.w, c, -1, spec.pads).translate(-spec.rear.x, 0, 0);
  const rr = wheelGeo(spec.rear.r, spec.rear.w, c, 1, spec.pads).translate(spec.rear.x, 0, 0);
  const rear = new THREE.Mesh(setGloss(merge([rl, rr]), 0), mat);
  rear.position.set(0, spec.rear.r, spec.rear.z);
  body.add(rear);
  wheels.push(rear);

  const seat = new THREE.Object3D();
  seat.position.set(0, spec.seat[0], spec.seat[1]);
  body.add(seat);
  return { root, body, wheels: spec.pads ? [] : wheels, frontPivots, seat, exhausts: spec.exhausts }; // hover pads don't roll
}


/** Exhaust pipe ends in kart space (forward +z), for boost flames. */
export const exhaustsFor = (vehicle: VehicleId) => SPECS[vehicle].exhausts;
/** A kart-space point's world offset [dx, dz] at this heading (the model turns by rotation.y = heading, so kart +x is the kart's left). */
export const kartOffset = (e: { x: number; z: number }, heading: number): [number, number] => {
  const s = Math.sin(heading), c = Math.cos(heading);
  return [s * e.z + c * e.x, c * e.z - s * e.x];
};

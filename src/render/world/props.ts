// Clockwork Coast's props. Repeated things are instanced (palms, bushes, rocks, fence posts,
// toy-block hills); one-offs are merged meshes. Everything is seeded, so all views match.
import * as THREE from 'three';
import { makeRng } from '../../sim/rng.ts';
import type { Sample, Track } from '../../sim/track.ts';
import { at, merge, paint, rbox, shade } from '../geo.ts';
import { TOON, outlineProp, toon } from '../style.ts';
import { SEA_Y, type Ground } from './ground.ts';

type Q = 'low' | 'high';
const BRASS = 0xe0a92a, WOOD = 0xa0703f, WHITE = 0xf6f2e8, RED = 0xe53b2c, INKC = 0x1d1b2e;

/** Paint each vertex by a function of its position (for stripes). */
export function paintBy(g: THREE.BufferGeometry, color: (x: number, y: number, z: number) => number): THREE.BufferGeometry {
  const ng = g.index ? g.toNonIndexed() : g;
  const p = ng.attributes.position, arr = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) { c.setHex(color(p.getX(i), p.getY(i), p.getZ(i))); arr.set([c.r, c.g, c.b], i * 3); }
  ng.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return ng;
}

function palmGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  // Trunk: stacked, slightly bent segments with darker rings.
  for (let i = 0; i < 7; i++) {
    const y = i * 0.95, bend = (i / 7) ** 2 * 0.9;
    parts.push(paint(at(new THREE.CylinderGeometry(0.24 - i * 0.012, 0.3 - i * 0.012, 1.0, 7, 1, true), bend, y + 0.5, 0, 0, 0, -0.06 * i), i % 2 ? 0x9a6b45 : 0x87583a));
  }
  const top = new THREE.Vector3(0.9, 6.8, 0);
  // Fronds: tapered strips drooping outward.
  for (let k = 0; k < 7; k++) {
    const leaf = new THREE.PlaneGeometry(1.0, 3.6, 1, 5);
    const p = leaf.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const t = (p.getY(i) + 1.8) / 3.6; // 0 at the trunk, 1 at the tip
      p.setX(i, p.getX(i) * Math.sin(Math.PI * Math.min(1, t * 1.1 + 0.08)) ** 0.7);
      p.setY(i, t * 3.6);
      p.setZ(i, -0.9 * t * t * 3.6 * 0.45);
    }
    leaf.rotateX(-Math.PI / 2 + 0.25);
    leaf.rotateY((k / 7) * Math.PI * 2 + (k % 2) * 0.2);
    leaf.computeVertexNormals();
    parts.push(paint(at(leaf, top.x, top.y, top.z), k % 2 ? 0x37a845 : 0x4cc35a));
  }
  for (let c = 0; c < 3; c++) parts.push(paint(at(new THREE.SphereGeometry(0.22, 6, 4), top.x + Math.cos(c * 2.1) * 0.25, top.y - 0.25, Math.sin(c * 2.1) * 0.25), 0x6b4a2b));
  return merge(parts);
}

export function bushGeo(): THREE.BufferGeometry {
  return merge([
    paint(at(new THREE.IcosahedronGeometry(1.0, 1), 0, 0.7, 0), 0x3f9e3a),
    paint(at(new THREE.IcosahedronGeometry(0.75, 1), 0.85, 0.5, 0.2), 0x4fb546),
    paint(at(new THREE.IcosahedronGeometry(0.7, 1), -0.8, 0.45, -0.15), 0x48aa40),
    paint(at(new THREE.IcosahedronGeometry(0.55, 1), 0.1, 1.35, 0.1), 0x5cc451),
  ]);
}

export function rockGeo(): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * 0.65 + 0.35);
  g.computeVertexNormals();
  return paint(g, 0x9a95a8);
}

/** A swaying palm material: tips move more than the trunk; phase from each instance's position. */
function palmMaterial(time: { value: number }) {
  const m = toon({ vertexColors: true });
  m.side = THREE.DoubleSide;
  m.onBeforeCompile = (s) => {
    s.uniforms.time = time;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float time;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float h = max(position.y - 2.5, 0.0);
        vec3 ip = vec3(instanceMatrix[3][0], 0.0, instanceMatrix[3][2]);
        transformed.x += sin(time * 1.2 + ip.x * 0.11 + ip.z * 0.07) * 0.012 * h * h;
        transformed.z += cos(time * 0.9 + ip.z * 0.13) * 0.008 * h * h;`);
  };
  m.customProgramCacheKey = () => 'palm';
  return m;
}

function crabGeo(color: number): THREE.BufferGeometry {
  const parts = [
    paint(at(new THREE.SphereGeometry(1, 18, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1.3, 0.75, 1.0), 0, 0.55, 0), color),
    paint(at(new THREE.CylinderGeometry(1.3, 1.25, 0.25, 18).scale(1, 1, 0.77), 0, 0.5, 0), shade(color, -0.12)),
  ];
  for (const s of [-1, 1]) {
    parts.push(paint(at(new THREE.CylinderGeometry(0.07, 0.07, 0.6, 6), s * 0.35, 1.35, 0.55), shade(color, -0.1))); // eye stalks
    parts.push(paint(at(new THREE.SphereGeometry(0.2, 10, 8), s * 0.35, 1.7, 0.55), WHITE));
    parts.push(paint(at(new THREE.SphereGeometry(0.09, 8, 6), s * 0.35, 1.72, 0.72), INKC));
    parts.push(paint(at(new THREE.CapsuleGeometry(0.16, 0.6, 4, 8), s * 1.4, 0.7, 0.9, 0, 0, s * 1.0), color)); // arm
    parts.push(paint(at(new THREE.SphereGeometry(0.45, 12, 8).scale(1, 0.8, 1.2), s * 1.85, 1.0, 1.5), shade(color, 0.05))); // claw
    parts.push(paint(at(new THREE.ConeGeometry(0.15, 0.55, 8), s * 1.7, 1.15, 2.05, 0, Math.PI / 2 + 0.3), shade(color, 0.05)));
    for (let l = 0; l < 3; l++) parts.push(paint(at(new THREE.CapsuleGeometry(0.09, 0.9, 3, 6), s * 1.45, 0.35, -0.4 + l * 0.45, 0, 0, s * 0.9), shade(color, -0.08)));
  }
  return merge(parts);
}


function lighthouseGeo(): THREE.BufferGeometry {
  const prof = [[3.2, 0], [2.6, 3], [2.2, 10], [2.0, 16], [0, 16]].map(([x, y]) => new THREE.Vector2(x, y));
  const tower = paintBy(new THREE.LatheGeometry(prof, 20), (_x, y) => (Math.floor(y / 3) % 2 ? RED : WHITE));
  return merge([
    paint(at(rbox(9, 2.5, 9, 1), 0, 0.3, 0), 0x8e8a9c),
    tower,
    paint(at(new THREE.CylinderGeometry(3.0, 3.0, 0.4, 20), 0, 16.2, 0), INKC),           // gallery
    paint(at(new THREE.CylinderGeometry(1.5, 1.5, 2.4, 16), 0, 17.6, 0), 0xfff1a8),       // lamp room
    paint(at(new THREE.SphereGeometry(1.8, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0, 18.8, 0), RED), // dome
    paint(at(new THREE.SphereGeometry(0.3, 8, 6), 0, 20.8, 0), BRASS),
  ]);
}

function pierGeo(len: number): THREE.BufferGeometry {
  const parts = [paint(at(rbox(4, 0.4, len, 0.15), 0, 0, len / 2), WOOD)];
  for (let z = 1; z < len; z += 2.2) parts.push(paint(at(rbox(4.1, 0.08, 0.25, 0.03), 0, 0.22, z), shade(WOOD, -0.08)));
  for (let z = 2; z < len; z += 6) for (const x of [-1.8, 1.8]) parts.push(paint(at(new THREE.CylinderGeometry(0.22, 0.22, 4, 8), x, -1.9, z), shade(WOOD, -0.15)));
  return merge(parts);
}

function boatGeo(): THREE.BufferGeometry {
  const sail = new THREE.BufferGeometry();
  sail.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.9, 0, 0, 6, 0, 0, 0.9, 3.2, 0, 0.9, 0, 0, 0.9, 3.2, 0, 6, 0], 3));
  sail.computeVertexNormals();
  return merge([
    paint(at(rbox(2.2, 1.0, 5, 0.45), 0, 0.2, 0), RED),
    paint(at(rbox(2.0, 0.2, 4.6, 0.1), 0, 0.72, 0), WHITE),
    paint(at(new THREE.CylinderGeometry(0.08, 0.08, 5.6, 6), 0, 3.4, -0.2), WOOD),
    paintBy(sail.translate(0, 0, -0.1), (_x, y) => (y > 3.5 ? 0x2a9df4 : WHITE)),
  ]);
}

function kiteGeo(color: number): THREE.BufferGeometry {
  const k = new THREE.BufferGeometry();
  k.setAttribute('position', new THREE.Float32BufferAttribute([0, 1.6, 0, -1, 0, 0, 0, -2, 0, 0, 1.6, 0, 0, -2, 0, 1, 0, 0], 3));
  k.computeVertexNormals();
  const parts = [paintBy(k, (x) => (x < 0 ? color : 0xffe14d))];
  for (let i = 0; i < 5; i++) parts.push(paint(at(new THREE.OctahedronGeometry(0.25, 0), Math.sin(i) * 0.3, -2.6 - i * 0.9, 0), i % 2 ? RED : 0x2a9df4));
  return merge(parts);
}

export interface ArchColors { pillar: number; trim: number; beam: string; text: string }
const COAST_ARCH: ArchColors = { pillar: 0x2a9df4, trim: 0xffc61a, beam: '#e53b2c', text: '#ffe14d' };

function archGeo(span: number, c: ArchColors): THREE.BufferGeometry {
  return merge([
    paint(at(rbox(1.8, 9, 1.8, 0.6), -span / 2, 4.5, 0), c.pillar),
    paint(at(rbox(1.8, 9, 1.8, 0.6), span / 2, 4.5, 0), c.pillar),
    paint(at(rbox(2.4, 0.8, 2.4, 0.3), -span / 2, 0.4, 0), c.trim),
    paint(at(rbox(2.4, 0.8, 2.4, 0.3), span / 2, 0.4, 0), c.trim),
    paint(at(rbox(span + 2.6, 2.6, 1.4, 0.6), 0, 9.2, 0), c.beam),
    paint(at(new THREE.SphereGeometry(0.7, 12, 8), -span / 2, 11, 0), c.trim),
    paint(at(new THREE.SphereGeometry(0.7, 12, 8), span / 2, 11, 0), c.trim),
  ]);
}

function signTexture(colors: ArchColors): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = colors.beam; g.fillRect(0, 0, 1024, 128);
  for (let i = 0; i < 32; i++) for (let r = 0; r < 2; r++) { g.fillStyle = (i + r) % 2 ? '#1d1b2e' : '#ffffff'; g.fillRect(i * 32, r * 16 + 96, 32, 16); }
  g.font = 'italic 900 78px system-ui, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 12; g.strokeStyle = '#1d1b2e'; g.lineJoin = 'round';
  g.strokeText('TILT RALLY', 512, 52);
  g.fillStyle = colors.text; g.fillText('TILT RALLY', 512, 52);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export interface Scenery { lighthouse: [number, number]; pier: [number, number]; crabs: number[]; kites: number[]; seaX: number }

/** Shared prop helpers for every course: placement along the track, instancing, fences, the start arch, toy-block hills. */
export function propKit(track: Track, ground: Ground, quality: Q, group: THREE.Group) {
  const rnd = makeRng(track.length | 0);
  const L = track.length, wall = track.wall;
  const tmp = new THREE.Object3D();
  const spot = (s: number, l: number) => {
    const p = track.at(s), x = p.x - p.tz * l, z = p.z + p.tx * l;
    return { x, z, y: ground.surface(x, z), p };
  };
  // Clear of every bit of road (the lap loops back near itself in places).
  const clear = (x: number, z: number, margin: number) => Math.abs(track.project(x, z).lateral) > wall + margin;
  const dense = quality === 'high' ? 1 : 0.5;
  function instanced(geo: THREE.BufferGeometry, mat: THREE.Material, mats: THREE.Matrix4[], colors?: THREE.Color[], ink = 0.05) {
    const m = new THREE.InstancedMesh(geo, mat, Math.max(1, mats.length));
    m.count = mats.length;
    mats.forEach((mm, i) => m.setMatrixAt(i, mm));
    colors?.forEach((c, i) => m.setColorAt(i, c));
    m.computeBoundingSphere();
    group.add(m);
    if (ink > 0) outlineProp(m, ink);
    return m;
  }
  const mat = (x: number, y: number, z: number, ry: number, s: number | THREE.Vector3) => {
    tmp.position.set(x, y, z);
    tmp.rotation.set(0, ry, 0);
    if (typeof s === 'number') tmp.scale.setScalar(s); else tmp.scale.copy(s);
    tmp.updateMatrix();
    return tmp.matrix.clone();
  };
  /** Rounded posts with two rails, just outside both walls. */
  function fences(top: number, low: number, post = WHITE) {
    const posts: THREE.Matrix4[] = [];
    for (let s = 6; s < L - 6; s += quality === 'high' ? 4 : 8) for (const side of [-1, 1]) {
      const f = spot(s, side * (wall + 0.9));
      if (clear(f.x, f.z, 0.5) && !track.gapAt(s - 1.5) && !track.gapAt(s + 1.5)) posts.push(mat(f.x, f.p.y - 0.05, f.z, Math.atan2(f.p.tx, f.p.tz), 1));
    }
    instanced(merge([paint(at(new THREE.CylinderGeometry(0.16, 0.18, 1.1, 6, 1, true), 0, 0.55, 0), post), paint(at(new THREE.SphereGeometry(0.2, 6, 4), 0, 1.15, 0), top)]), TOON.solid, posts, undefined, 0);
    // Rails: one closed loop, or open runs that stop at each pit's edges.
    const every = track.samples.filter((_, i) => i % 3 === 0), solid = (p: Sample) => !track.gapAt(p.s - 1.5) && !track.gapAt(p.s + 1.5);
    const runs: Sample[][] = [];
    if (every.every(solid)) runs.push(every);
    else {
      const start = every.findIndex((p, i) => solid(p) && !solid(every[(i - 1 + every.length) % every.length]));
      let run: Sample[] = [];
      for (let k = 0; k < every.length; k++) {
        const p = every[(start + k) % every.length];
        if (solid(p)) run.push(p); else if (run.length) { runs.push(run); run = []; }
      }
      if (run.length) runs.push(run);
    }
    const rails: THREE.BufferGeometry[] = [];
    for (const side of [-1, 1]) for (const [h, color] of [[0.95, top], [0.5, low]] as const) for (const run of runs) {
      if (run.length < 2) continue;
      const pts = run.map((p) => new THREE.Vector3(p.x - p.tz * side * (wall + 0.9), p.y + h, p.z + p.tx * side * (wall + 0.9)));
      rails.push(paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, runs.length === 1 && run === every), pts.length, 0.09, 6, true), color));
    }
    group.add(new THREE.Mesh(merge(rails), TOON.solid));
  }
  /** Start / finish arch over the line, with the TILT RALLY sign on both faces. */
  function arch(c: ArchColors) {
    const st = track.at(1.5), span = 2 * (wall + 1.6);
    const a = new THREE.Mesh(archGeo(span, c), TOON.solid);
    outlineProp(a, 0.08);
    a.position.set(st.x, st.y, st.z);
    a.rotation.y = Math.atan2(st.tx, st.tz);
    const signMat = new THREE.MeshBasicMaterial({ map: signTexture(c) });
    for (const side of [-1, 1]) {
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(span * 0.85, span * 0.85 / 8), signMat);
      sign.position.set(0, 9.2, side * 0.72);
      if (side < 0) sign.rotation.y = Math.PI;
      a.add(sign);
    }
    group.add(a);
  }
  /** Rounded toy blocks out in the distance, some stacked (base colours, then top colours). */
  function blocks(base: number[], tops: number[], keep: (x: number, z: number) => boolean, count: number, size = 1, mat2?: THREE.Material) {
    const c = new THREE.Vector3(), box = new THREE.Box3().setFromPoints(track.samples.map((p) => new THREE.Vector3(p.x, 0, p.z)));
    box.getCenter(c);
    const ms: THREE.Matrix4[] = [], cs: THREE.Color[] = [];
    for (let i = 0; i < count; i++) {
      const a = rnd() * Math.PI * 2, r = 160 + rnd() * 260;
      const x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r * 1.3;
      if (!keep(x, z) || !clear(x, z, 40)) continue;
      const y = ground.height(x, z), w = (18 + rnd() * 30) * size, h = (10 + rnd() * 26) * size;
      ms.push(mat(x, y + h / 2 - 2, z, rnd() * 3, new THREE.Vector3(w, h, w * (0.7 + rnd() * 0.6))));
      cs.push(new THREE.Color(base[(rnd() * base.length) | 0]));
      if (rnd() < 0.55) {
        const w2 = w * (0.45 + rnd() * 0.25), h2 = h * (0.35 + rnd() * 0.3);
        ms.push(mat(x + (rnd() - 0.5) * w * 0.3, y + h - 2 + h2 / 2, z + (rnd() - 0.5) * w * 0.3, rnd() * 3, new THREE.Vector3(w2, h2, w2)));
        cs.push(new THREE.Color(tops[(rnd() * tops.length) | 0]));
      }
    }
    return instanced(rbox(1, 1, 1, 0.22, 3), mat2 ?? toon({ color: 0xffffff }), ms, cs, 0.012);
  }
  return { rnd, L, wall, spot, clear, dense, instanced, mat, fences, arch, blocks };
}

export function buildProps(track: Track, ground: Ground, sc: Scenery, quality: Q) {
  const group = new THREE.Group();
  const { rnd, L, wall, spot, clear, dense, instanced, mat, fences, arch, blocks } = propKit(track, ground, quality, group);
  const time = { value: 0 };

  // Palms and bushes, dense by the road, thinning out with distance.
  const palms: THREE.Matrix4[] = [], bushes: THREE.Matrix4[] = [], bushCol: THREE.Color[] = [], rocks: THREE.Matrix4[] = [];
  for (let s = 0; s < L; s += 7 / dense) for (const side of [-1, 1]) {
    const near = spot(s + rnd() * 5, side * (wall + 3 + rnd() * 6));
    if (clear(near.x, near.z, 2) && Math.abs(near.p.s - 0) > 12) {
      if (rnd() < 0.55) { bushes.push(mat(near.x, near.y - 0.2, near.z, rnd() * 6, 0.8 + rnd() * 0.7)); bushCol.push(new THREE.Color().setHSL(0.27 + rnd() * 0.08, 0.5, 0.5 + rnd() * 0.15)); }
      else if (rnd() < 0.15) rocks.push(mat(near.x, near.y - 0.2, near.z, rnd() * 6, 0.8 + rnd() * 1.0));
    }
    if (rnd() < 0.45) {
      const far = spot(s + rnd() * 5, side * (wall + 9 + rnd() * 30));
      if (clear(far.x, far.z, 6) && far.y > SEA_Y + 0.2) palms.push(mat(far.x, far.y - 0.1, far.z, rnd() * 6, 0.9 + rnd() * 0.5));
    }
  }
  instanced(palmGeo(), palmMaterial(time), palms, undefined, 0);
  instanced(bushGeo(), TOON.solid, bushes, bushCol, 0.06);
  instanced(rockGeo(), TOON.solid, rocks, undefined, 0.07);

  fences(RED, WHITE);

  // Toy-block hills inland, stacked in bright colours.
  blocks([0x6cc24a, 0x5db33d, 0x7dd158, 0x6cc24a], [0xffc61a, 0x2a9df4, 0xe53b2c, 0x9b5de5], (x) => x >= sc.seaX + 90, quality === 'high' ? 46 : 26);

  // One-offs.
  const lh = spot(sc.lighthouse[0] * L, sc.lighthouse[1]);
  const lighthouse = new THREE.Mesh(lighthouseGeo().translate(lh.x, lh.y - 0.5, lh.z), TOON.solid);
  outlineProp(lighthouse, 0.12);
  group.add(lighthouse);

  const pr = spot(sc.pier[0] * L, sc.pier[1]);
  const out = new THREE.Vector3(-pr.p.tz, 0, pr.p.tx).multiplyScalar(Math.sign(sc.pier[1]));
  const pier = new THREE.Mesh(pierGeo(46), TOON.solid);
  pier.position.set(pr.x, SEA_Y + 1.4, pr.z);
  pier.rotation.y = Math.atan2(out.x, out.z);
  outlineProp(pier, 0.06);
  group.add(pier);
  const boat = new THREE.Mesh(boatGeo(), TOON.solid);
  outlineProp(boat, 0.06);
  const boatAt = new THREE.Vector3(pr.x, SEA_Y, pr.z).addScaledVector(out, 40).add(new THREE.Vector3(out.z, 0, -out.x).multiplyScalar(5));
  boat.position.copy(boatAt);
  group.add(boat);

  // Giant crabs on the sand, scuttling sideways along the beach.
  const crabBody = crabGeo(0xff6a3d);
  const crabs = sc.crabs.map((f, i) => {
    const c = spot(f * L, (sc.pier[1] > 0 ? 1 : -1) * (wall + 9 + i * 2));
    const g = new THREE.Group();
    const body = new THREE.Mesh(crabBody, TOON.solid);
    outlineProp(body, 0.05);
    g.add(body);
    g.scale.setScalar(1.8);
    g.rotation.y = Math.atan2(-c.p.tz, c.p.tx) + Math.PI / 2; // facing the road, so they scuttle along it
    group.add(g);
    return { g, home: new THREE.Vector3(c.x, c.y, c.z), dir: new THREE.Vector3(c.p.tx, 0, c.p.tz), phase: i * 2.1 };
  });

  // Kites over the beach.
  const kites = sc.kites.map((f, i) => {
    const k = spot(f * L, (sc.pier[1] > 0 ? 1 : -1) * (wall + 25 + i * 6));
    const m = new THREE.Mesh(kiteGeo([0x9b5de5, 0xff5fa2, 0x2bb673][i % 3]), toon({ vertexColors: true }));
    (m.material as THREE.MeshToonMaterial).side = THREE.DoubleSide;
    m.position.set(k.x, 26 + i * 5, k.z);
    m.scale.setScalar(1.6);
    group.add(m);
    return { m, y: m.position.y, phase: i * 1.7 };
  });

  arch(COAST_ARCH);

  return {
    group,
    update(t: number) {
      time.value = t;
      boat.position.y = boatAt.y + Math.sin(t * 1.3) * 0.25;
      boat.rotation.set(Math.sin(t * 1.1) * 0.06, pier.rotation.y + 0.4, Math.sin(t * 0.9) * 0.08);
      for (const c of crabs) {
        const w = Math.sin(t * 0.6 + c.phase);
        c.g.position.copy(c.home).addScaledVector(c.dir, w * 9);
        c.g.position.y += Math.abs(Math.sin(t * 9 + c.phase)) * 0.15; // little hops as the legs go
        c.g.rotation.z = Math.sin(t * 9 + c.phase) * 0.06;

      }
      for (const k of kites) {
        k.m.position.y = k.y + Math.sin(t * 0.8 + k.phase) * 1.5;
        k.m.rotation.set(Math.sin(t * 1.3 + k.phase) * 0.2, t * 0.1 + k.phase, Math.sin(t * 1.7 + k.phase) * 0.35);
      }
    },
  };
}

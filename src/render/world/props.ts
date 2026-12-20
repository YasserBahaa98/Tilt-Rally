// Clockwork Coast's props. Repeated things are instanced (palms, bushes, rocks, fence posts,
// distant hills); one-offs are merged meshes. Everything is seeded, so all views match.
import * as THREE from 'three';
import { makeRng } from '../../sim/rng.ts';
import { branchMouth, type Track } from '../../sim/track.ts';
import { at, merge, paint, rbox, shade } from '../geo.ts';
import { TOON, WORLD_TIME, outlineProp, toon, instancedMaterial } from '../style.ts';
import { SEA_Y, type Ground } from './ground.ts';

type Q = 'low' | 'high';
const BRASS = 0xe0a92a, WOOD = 0xa0703f, WHITE = 0xf6f2e8, RED = 0xc23a2a, INKC = 0x1d1b2e;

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

const NAVY = 0x1f3550, TEAL = 0x1f6f78, STRAW = 0xc4a15e;

/** A beach bar: a thatched hut on a deck, counter and stools facing +z (the road), two parasols. */
function beachBarGeo(): THREE.BufferGeometry {
  const roof = new THREE.ConeGeometry(4.4, 1.8, 4, 1).rotateY(Math.PI / 4).scale(1.25, 1, 0.9);
  const parasol = (x: number, z: number) => [
    paint(at(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 6), x, 1.6, z), shade(WOOD, -0.2)),
    paintBy(at(new THREE.ConeGeometry(1.5, 0.6, 8, 1, true), x, 2.9, z), (px, _y, pz) => (Math.floor((Math.atan2(pz - z, px - x) + Math.PI) / (Math.PI / 4)) % 2 ? NAVY : WHITE)),
  ];
  return merge([
    paint(at(rbox(8, 0.3, 6, 0.08), 0, 0.15, 0), shade(WOOD, -0.12)), // deck
    paint(at(rbox(5.4, 2.6, 1.6, 0.12), 0, 1.6, -1.6), 0xd9cfbc), // back room
    paint(at(rbox(5.0, 1.1, 0.8, 0.08), 0, 0.85, 1.2), WOOD), // counter
    paint(at(rbox(5.3, 0.12, 1.0, 0.04), 0, 1.46, 1.2), shade(WOOD, 0.15)),
    ...[-2.4, 2.4].flatMap((x) => [-2.2, 2.0].map((z) => paint(at(new THREE.CylinderGeometry(0.1, 0.12, 3.2, 6), x, 1.9, z), shade(WOOD, -0.2)))),
    paint(at(roof, 0, 4.3, 0), STRAW),
    paint(at(rbox(3.2, 0.6, 0.1, 0.05), 0, 3.25, 2.1), TEAL), // the sign
    ...[-1.6, 0, 1.6].flatMap((x) => [
      paint(at(new THREE.CylinderGeometry(0.25, 0.25, 0.1, 10), x, 1.0, 2.2), NAVY),
      paint(at(new THREE.CylinderGeometry(0.05, 0.05, 0.85, 5), x, 0.55, 2.2), INKC),
    ]),
    ...parasol(-5.2, 1.2), ...parasol(5.2, 0.4),
  ]);
}

/** A speedboat pointing +z: white hull with a navy stripe, tinted screen, outboard, and its wake. */
function speedboatGeo(): THREE.BufferGeometry {
  const wake = new THREE.BufferGeometry();
  wake.setAttribute('position', new THREE.Float32BufferAttribute([0, -0.3, -3.2, 2.6, -0.3, -12, -2.6, -0.3, -12], 3));
  wake.computeVertexNormals();
  return merge([
    paint(at(rbox(2.3, 0.9, 5.4, 0.35), 0, 0.2, -0.4), WHITE),
    paint(at(rbox(2.0, 0.9, 2.0, 0.3).rotateY(Math.PI / 4).scale(0.8, 1, 1), 0, 0.2, 2.3), WHITE), // pointed bow
    paint(at(rbox(2.35, 0.16, 5.5, 0.06), 0, 0.05, -0.4), NAVY), // stripe
    paint(at(rbox(2.0, 0.55, 0.1, 0.04), 0, 0.95, 1.2, 0, -0.5), 0x223448), // screen
    paint(at(rbox(1.6, 0.4, 1.4, 0.15), 0, 0.75, -0.8), 0xc9b79a), // seats
    paint(at(rbox(0.5, 1.0, 0.5, 0.12), 0, 0.5, -3.3), INKC), // outboard
    paintBy(wake, () => 0xe8f4f8),
  ]);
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
    paint(at(rbox(2.2, 1.0, 5, 0.45), 0, 0.2, 0), NAVY),
    paint(at(rbox(2.0, 0.2, 4.6, 0.1), 0, 0.72, 0), WHITE),
    paint(at(new THREE.CylinderGeometry(0.08, 0.08, 5.6, 6), 0, 3.4, -0.2), WOOD),
    paintBy(sail.translate(0, 0, -0.1), (_x, y) => (y > 3.5 && y < 4.1 ? TEAL : WHITE)),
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
const COAST_ARCH: ArchColors = { pillar: NAVY, trim: 0xd9a423, beam: '#a8322a', text: '#f3e2b0' };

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

/** The fork board: no words, just arrows. A plain one straight on, a bold one in the trim colour curving
 *  off to the route's side (left: the board is drawn as the approaching driver sees it). */
function forkTexture(colors: ArchColors, left: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512; c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = colors.beam; g.fillRect(0, 0, 512, 128);
  for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#1d1b2e' : '#ffffff'; g.fillRect(i * 32, 112, 32, 16); }
  const trim = '#' + colors.trim.toString(16).padStart(6, '0');
  g.lineJoin = 'round'; g.lineCap = 'round';
  const arrow = (draw: () => void, color: string, w: number) => {
    g.strokeStyle = '#1d1b2e'; g.lineWidth = w + 12; g.beginPath(); draw(); g.stroke();
    g.strokeStyle = color; g.lineWidth = w; g.beginPath(); draw(); g.stroke();
  };
  const side = left ? 1 : -1, bx = left ? 150 : 362, mx = left ? 380 : 132; // route arrow, main arrow
  // Straight on: thin, in the text colour.
  arrow(() => { g.moveTo(mx, 100); g.lineTo(mx, 22); g.moveTo(mx - 22, 44); g.lineTo(mx, 20); g.lineTo(mx + 22, 44); }, colors.text, 12);
  // The route: thick, curving off to its side, in the trim colour.
  arrow(() => { g.moveTo(bx + side * 40, 100); g.quadraticCurveTo(bx + side * 40, 40, bx - side * 50, 30); g.moveTo(bx - side * 22, 8); g.lineTo(bx - side * 54, 30); g.lineTo(bx - side * 26, 56); }, trim, 22);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
/** A red chevron board for the outside of a tight corner (points left; mirrored for right-hand corners). */
function chevronTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128; c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#e53b2c'; g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#ffffff';
  g.beginPath(); g.moveTo(84, 14); g.lineTo(108, 14); g.lineTo(58, 64); g.lineTo(108, 114); g.lineTo(84, 114); g.lineTo(34, 64); g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
/** Chevron boards along a narrow corner's outside wall: spacing (m), and how far before the narrow they start. */
const CHEVRON_GAP = 12, CHEVRON_LEAD = 30;

/** Fork boards stand this far before each route's mouth (m): about 2.5 s at racing speed. */
const FORK_LEAD = 65;

/** Prop chunk size (m): instanced scenery is split into squares this big, each culled per view on its own. */
const CHUNK = 200;
/** Rhythm gantries (backlog D3, courses F4): one light overhead frame every RHYTHM_GAP m along straight, single-lane road,
 *  RHYTHM_CLEAR m clear of the line, forks, narrows, crossings, gaps and jumps. Straight: the road turns less than
 *  RHYTHM_BEND rad over RHYTHM_LOOK m either side, and climbs less than RHYTHM_CLIMB m over 10 m. */
const RHYTHM_GAP = 45, RHYTHM_CLEAR = 30, RHYTHM_BEND = 0.2, RHYTHM_LOOK = 20, RHYTHM_CLIMB = 1.2, RHYTHM_H = 7.5;

export interface Scenery { lighthouse: [number, number]; pier: [number, number]; bars: number[]; kites: number[]; seaX: number }

/** Shared prop helpers for every course: placement along the track, instancing, fences, the start arch, distant hills. */
export function propKit(track: Track, ground: Ground, quality: Q, group: THREE.Group) {
  const rnd = makeRng(track.length | 0);
  const L = track.length, wall = track.wall;
  const tmp = new THREE.Object3D();
  const spot = (s: number, l: number) => {
    const p = track.at(s), x = p.x - p.tz * l, z = p.z + p.tx * l;
    return { x, z, y: ground.surface(x, z), p };
  };
  // Clear of every bit of road, branches included (the lap loops back near itself in places), and on dry land (not in the sea or lava).
  const clear = (x: number, z: number, margin: number) => track.clear(x, z, margin) && ground.height(x, z) > SEA_Y + 0.1;
  const dense = quality === 'high' ? 1 : 0.5;
  /** One prop type, instanced, in square chunks of the course (CHUNK m) so each view draws only the chunks it can see.
   *  Returns the first chunk (they all share the material). */
  function instanced(geo: THREE.BufferGeometry, mat: THREE.Material, mats: THREE.Matrix4[], colors?: THREE.Color[], ink = 0.05) {
    const cells = new Map<string, number[]>();
    mats.forEach((mm, i) => {
      const key = `${Math.floor(mm.elements[12] / CHUNK)},${Math.floor(mm.elements[14] / CHUNK)}`;
      (cells.get(key) ?? cells.set(key, []).get(key)!).push(i);
    });
    if (cells.size === 0) cells.set('', []);
    let first: THREE.InstancedMesh | null = null;
    for (const ids of cells.values()) {
      const m = new THREE.InstancedMesh(geo, instancedMaterial(mat, !!colors), Math.max(1, ids.length));
      m.count = ids.length;
      ids.forEach((id, n) => { m.setMatrixAt(n, mats[id]); if (colors) m.setColorAt(n, colors[id]); });
      m.computeBoundingSphere();
      group.add(m);
      if (ink > 0) outlineProp(m, ink);
      first ??= m;
    }
    return first!;
  }
  const mat = (x: number, y: number, z: number, ry: number, s: number | THREE.Vector3) => {
    tmp.position.set(x, y, z);
    tmp.rotation.set(0, ry, 0);
    if (typeof s === 'number') tmp.scale.setScalar(s); else tmp.scale.copy(s);
    tmp.updateMatrix();
    return tmp.matrix.clone();
  };
  /** Rounded posts with two rails just outside every wall: both sides of the main road (in where it narrows,
   *  open at a branch's mouth and across pits) and both sides of every walled branch. */
  function fences(top: number, low: number, post = WHITE) {
    // Each wall line: lateral and height along s, and where it stands.
    type Line = { lat: (s: number) => number; dy: (s: number) => number; stands: (s: number) => boolean; s0: number; s1: number; loop: boolean };
    const lines: Line[] = [];
    const open = (s: number, side: number) => branchMouth(track, s, side);
    // A gap where a moving hazard crosses.
    const crossing = (s: number) => (track.def.hazards ?? []).some((h) => Math.abs(((s - h.at * L + L * 1.5) % L) - L / 2) < h.wid + 3);
    for (const side of [-1, 1]) lines.push({ lat: (s) => side * (track.wallAt(s) + 0.9), dy: () => 0, stands: (s) => !track.gapAt(s - 1.5) && !track.gapAt(s + 1.5) && !open(s, side) && !crossing(s), s0: 0, s1: L, loop: true });
    (track.def.branches ?? []).forEach((b, bi) => {
      if (b.edge === 'drop') return;
      for (const side of [-1, 1]) lines.push({
        lat: (s) => track.branchAt(bi, s).o + side * (b.width / 2 + 1.2 + 0.9), dy: (s) => track.branchAt(bi, s).dy,
        // Only out past the main road's walls; the inner side only once the divider has started (no wall across the mouth).
        stands: (s) => {
          const lane = track.lanes(s).find((l) => l.route === bi + 1), w = track.wallAt(s);
          if (!lane || Math.abs(lane.centre + side * (lane.half + 2.1)) <= w + 0.5) return false;
          return Math.sign(b.offset) === side || (b.offset > 0 ? lane.lo > w : lane.hi < -w);
        },
        s0: b.from * L, s1: b.to * L, loop: false,
      });
    });
    const posts: THREE.Matrix4[] = [], rails: THREE.BufferGeometry[] = [];
    for (const ln of lines) {
      for (let s = ln.s0 + 6; s < ln.s1 - 6; s += quality === 'high' ? 4 : 8) {
        if (!ln.stands(s)) continue;
        const f = spot(s, ln.lat(s));
        posts.push(mat(f.x, f.p.y + ln.dy(s) - 0.05, f.z, Math.atan2(f.p.tx, f.p.tz), 1));
      }
      // Rails: runs of standing points, every 3 m (one closed loop if it stands all the way round).
      const runs: THREE.Vector3[][] = [];
      let run: THREE.Vector3[] = [], all = true;
      for (let s = ln.s0; s <= ln.s1 - (ln.loop ? 3 : 0); s += 3) {
        if (ln.stands(s)) { const p = track.at(s), l = ln.lat(s); run.push(new THREE.Vector3(p.x - p.tz * l, p.y + ln.dy(s), p.z + p.tx * l)); }
        else { all = false; if (run.length) { runs.push(run); run = []; } }
      }
      if (run.length) {
        if (ln.loop && !all && runs.length && ln.stands(ln.s0)) runs[0] = [...run, ...runs[0]]; // join across the start line
        else runs.push(run);
      }
      for (const pts of runs) for (const [h, color] of [[0.95, top], [0.5, low]] as const) {
        if (pts.length < 2) continue;
        const up = pts.map((p) => p.clone().setY(p.y + h));
        rails.push(paint(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(up, ln.loop && all), up.length, 0.09, 6, ln.loop && all), color));
      }
    }
    instanced(merge([paint(at(new THREE.CylinderGeometry(0.16, 0.18, 1.1, 6, 1, true), 0, 0.55, 0), post), paint(at(new THREE.SphereGeometry(0.2, 6, 4), 0, 1.15, 0), top)]), TOON.solid, posts, undefined, 0);
    group.add(new THREE.Mesh(merge(rails), TOON.solid));
  }
  /** A wordless arrow gantry before each route's mouth, in the course's arch colours (one per route). */
  function forkSigns(c: ArchColors) {
    (track.def.branches ?? []).forEach((b) => {
      const s = ((b.from * L - FORK_LEAD) % L + L) % L, st = track.at(s), span = 2 * (track.wallAt(s) + 1.6); // narrows too
      const a = new THREE.Mesh(archGeo(span, c), TOON.solid);
      outlineProp(a, 0.08);
      a.position.set(st.x, st.y, st.z);
      a.rotation.y = Math.atan2(st.tx, st.tz);
      const board = new THREE.Mesh(new THREE.PlaneGeometry(span * 0.5, span * 0.5 / 4), new THREE.MeshBasicMaterial({ map: forkTexture(c, b.offset < 0) }));
      board.position.set(0, 9.2, -0.72);
      board.rotation.y = Math.PI; // faces the karts coming up to it
      a.add(board);
      group.add(a);
    });
  }
  /** Chevron boards on the outside of every narrow corner, pointing the way it turns (one draw per course). */
  function narrowSigns() {
    const ms: THREE.Matrix4[] = [];
    for (const n of track.def.narrows ?? []) {
      const s0 = n.from * L - CHEVRON_LEAD, s1 = n.to * L, a = track.at(n.from * L), b = track.at(s1);
      const left = a.tx * b.tz - a.tz * b.tx < 0; // turning left (the tangent swings toward -right): the outside is on the right
      const side = left ? 1 : -1;
      // Boards stand 2 m up so they clear the fence's top rail.
      for (let s = s0; s <= s1; s += CHEVRON_GAP) {
        const w = ((s % L) + L) % L, p = track.at(w), l = side * (track.wallAt(w) + 0.5);
        const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(p.tx, p.tz) + Math.PI);
        ms.push(new THREE.Matrix4().compose(new THREE.Vector3(p.x - p.tz * l, ground.surface(p.x - p.tz * l, p.z + p.tx * l) + 2.0, p.z + p.tx * l), q, new THREE.Vector3(left ? 1 : -1, 1, 1))); // the board points left; mirrored for a right-hander
      }
    }
    if (!ms.length) return;
    const board = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.6, 1.6), new THREE.MeshBasicMaterial({ map: chevronTexture(), side: THREE.DoubleSide }), ms.length);
    ms.forEach((m, i) => board.setMatrixAt(i, m));
    board.computeBoundingSphere();
    group.add(board);
  }
  /** Where a rhythm gantry may stand: a straight, level, single-lane stretch away from every feature that needs the sky or the eye. */
  function rhythmSpot(s: number): boolean {
    if (s < RHYTHM_CLEAR || s > L - RHYTHM_CLEAR) return false;
    const a = track.at(s - RHYTHM_LOOK), b = track.at(s + RHYTHM_LOOK);
    if (Math.abs(Math.atan2(a.tx * b.tz - a.tz * b.tx, a.tx * b.tx + a.tz * b.tz)) > RHYTHM_BEND) return false;
    if (Math.abs(track.at(s + 5).y - track.at(s - 5).y) > RHYTHM_CLIMB) return false;
    const near = (x: number) => Math.abs(((s - x + L * 1.5) % L) - L / 2) < RHYTHM_CLEAR;
    for (let d = -RHYTHM_CLEAR; d <= RHYTHM_CLEAR; d += 5) if (track.lanes(((s + d) % L + L) % L).length > 1 || track.gapAt(s + d)) return false;
    return !(track.def.branches ?? []).some((br) => near(br.from * L - FORK_LEAD) || near(br.from * L) || near(br.to * L))
      && !(track.def.narrows ?? []).some((n) => near(n.from * L) || near(n.to * L))
      && !(track.def.hazards ?? []).some((h) => near(h.at * L));
  }
  /** Rhythm gantries: two posts and a beam in the course's arch colours, instanced (posts, beams: two draws per chunk). */
  function rhythm(c: ArchColors) {
    const posts: THREE.Matrix4[] = [], beams: THREE.Matrix4[] = [];
    let last = -Infinity;
    for (let s = RHYTHM_CLEAR; s < L - RHYTHM_CLEAR; s += 5) {
      if (s - last < RHYTHM_GAP || !rhythmSpot(s)) continue;
      last = s;
      const p = track.at(s), ry = Math.atan2(p.tx, p.tz), half = track.wallAt(s) + 1.6;
      for (const side of [-1, 1]) posts.push(mat(p.x - p.tz * side * half, p.y, p.z + p.tx * side * half, ry, 1));
      beams.push(mat(p.x, p.y + RHYTHM_H, p.z, ry, new THREE.Vector3(half * 2 + 1, 1, 1)));
    }
    if (!beams.length) return;
    instanced(merge([paint(at(rbox(0.8, RHYTHM_H, 0.8, 0.3), 0, RHYTHM_H / 2, 0), c.pillar), paint(at(rbox(1.3, 0.6, 1.3, 0.2), 0, 0.3, 0), c.trim)]), TOON.solid, posts, undefined, 0.06);
    instanced(paint(rbox(1, 0.9, 0.9, 0.2), c.beam), TOON.solid, beams, undefined, 0.06);
  }
  /** Start / finish arch over the line, with the TILT RALLY sign on both faces; also the fork gantries, corner chevrons and rhythm gantries. */
  function arch(c: ArchColors) {
    forkSigns(c);
    narrowSigns();
    rhythm(c);
    const span = 2 * (wall + 1.6), signMat = new THREE.MeshBasicMaterial({ map: signTexture(c) });
    // Over the start line, and over a sprint's finish line too.
    for (const s of track.def.finish !== undefined ? [1.5, track.def.finish * L + 1.5] : [1.5]) {
      const st = track.at(s);
      const a = new THREE.Mesh(archGeo(span, c), TOON.solid);
      outlineProp(a, 0.08);
      a.position.set(st.x, st.y, st.z);
      a.rotation.y = Math.atan2(st.tx, st.tz);
      for (const side of [-1, 1]) {
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(span * 0.85, span * 0.85 / 8), signMat);
        sign.position.set(0, 9.2, side * 0.72);
        if (side < 0) sign.rotation.y = Math.PI;
        a.add(sign);
      }
      group.add(a);
    }
  }
  /** Rounded hill blocks out in the distance, some stacked (base colours, then top colours). */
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
  const time = WORLD_TIME;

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

  // Grassy hills inland with sandstone outcrops on top.
  blocks([0x5d7f45, 0x6a8a4e, 0x52713d], [0xb39566, 0x9c8a74, 0xa8885a], (x) => x >= sc.seaX + 90, quality === 'high' ? 46 : 26);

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

  // Beach bars on the sand beside the road, facing it.
  const side = sc.pier[1] > 0 ? 1 : -1, bars: THREE.Matrix4[] = [];
  for (const [i, f] of sc.bars.entries()) {
    const c = spot(f * L, side * (wall + 10 + i * 2));
    if (clear(c.x, c.z, 6)) bars.push(mat(c.x, c.y - 0.1, c.z, Math.atan2(-side * c.p.tz, side * c.p.tx) + Math.PI, 1));
  }
  instanced(beachBarGeo(), TOON.solid, bars, undefined, 0.05);

  // Speedboats running up and down the coast offshore.
  const zs = track.samples.map((p) => p.z), z0 = Math.min(...zs) - 150, span = Math.max(...zs) + 150 - z0;
  const boatGeoS = speedboatGeo();
  const boats = [0, 1, 2].map((i) => {
    const m = new THREE.Mesh(boatGeoS, TOON.solid);
    outlineProp(m, 0.05);
    group.add(m);
    return { m, x: sc.seaX - 70 - i * 45, dir: i % 2 ? -1 : 1, speed: 13 + i * 3, phase: i * 0.37 };
  });

  // Kites over the beach.
  const kites = sc.kites.map((f, i) => {
    const k = spot(f * L, (sc.pier[1] > 0 ? 1 : -1) * (wall + 25 + i * 6));
    const m = new THREE.Mesh(kiteGeo([TEAL, 0xc9562f, 0x3a4f7a][i % 3]), toon({ vertexColors: true }));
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
      boat.position.y = boatAt.y + Math.sin(t * 1.3) * 0.25;
      boat.rotation.set(Math.sin(t * 1.1) * 0.06, pier.rotation.y + 0.4, Math.sin(t * 0.9) * 0.08);
      for (const b of boats) {
        const u = (((t * b.speed) / span + b.phase) % 1 + 1) % 1;
        b.m.scale.setScalar(Math.min(1, Math.min(u, 1 - u) / 0.04)); // shrink away at the ends of the run, so the wrap never shows
        b.m.position.set(b.x, SEA_Y + 0.15 + Math.sin(t * 2.3 + b.phase * 9) * 0.12, z0 + (b.dir > 0 ? u : 1 - u) * span);
        b.m.rotation.set(-0.06, b.dir > 0 ? 0 : Math.PI, Math.sin(t * 1.7 + b.phase * 5) * 0.05);
      }
      for (const k of kites) {
        k.m.position.y = k.y + Math.sin(t * 0.8 + k.phase) * 1.5;
        k.m.rotation.set(Math.sin(t * 1.3 + k.phase) * 0.2, t * 0.1 + k.phase, Math.sin(t * 1.7 + k.phase) * 0.35);
      }
    },
  };
}

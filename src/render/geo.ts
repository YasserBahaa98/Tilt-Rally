// Geometry helpers for models made in code: paint a part one colour (vertex colours), place it,
// and merge many parts into one geometry, so an object costs one draw call.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/** Paint a geometry one colour (adds a vertex colour attribute). Keeps its index: shared vertices are shaded once. */
export function paint(g: THREE.BufferGeometry, color: THREE.ColorRepresentation): THREE.BufferGeometry {
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return g;
}

/** Merge painted parts into one geometry (one draw call). Keeps position, normal, colour (and uv if all have it). */
export function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const keepUv = parts.every((p) => p.attributes.uv);
  for (const p of parts) {
    for (const k of Object.keys(p.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'color' && !(keepUv && k === 'uv')) p.deleteAttribute(k);
    if (!p.index) p.setIndex(Array.from({ length: p.attributes.position.count }, (_, i) => i)); // merge needs all-or-none indexed
  }
  const g = mergeGeometries(parts, false)!;
  for (const p of parts) p.dispose();
  return g;
}

export function at<T extends THREE.BufferGeometry>(g: T, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0): T {
  if (rx) g.rotateX(rx);
  if (rz) g.rotateZ(rz);
  if (ry) g.rotateY(ry);
  g.translate(x, y, z);
  return g;
}

export const rbox = (w: number, h: number, d: number, r: number, seg = 2) => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2, h / 2, d / 2) * 0.999);

/** Shade a colour lighter (+) or darker (-) in HSL lightness. */
export const shade = (c: THREE.ColorRepresentation, dl: number, ds = 0) => new THREE.Color(c).offsetHSL(0, ds, dl);

/** A chunky tyre around the x axis: rounded shoulders and circumferential tread grooves. */
export function tyre(r: number, w: number, seg = 14): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [], h = w / 2, grooves = 3;
  pts.push(new THREE.Vector2(r * 0.55, -h));
  for (let i = 0; i <= 4; i++) { const a = (i / 4) * (Math.PI / 2); pts.push(new THREE.Vector2(r - 0.06 + Math.sin(a) * 0.06, -h + 0.06 - Math.cos(a) * 0.06)); }
  for (let g = 1; g <= grooves; g++) {
    const y = -h + 0.06 + ((w - 0.12) * g) / (grooves + 1);
    pts.push(new THREE.Vector2(r, y - 0.025), new THREE.Vector2(r - 0.035, y - 0.012), new THREE.Vector2(r - 0.035, y + 0.012), new THREE.Vector2(r, y + 0.025));
  }
  for (let i = 0; i <= 4; i++) { const a = (i / 4) * (Math.PI / 2); pts.push(new THREE.Vector2(r - 0.06 + Math.cos(a) * 0.06, h - 0.06 + Math.sin(a) * 0.06)); }
  pts.push(new THREE.Vector2(r * 0.55, h));
  const g = new THREE.LatheGeometry(pts, seg);
  g.rotateZ(Math.PI / 2);
  return g;
}

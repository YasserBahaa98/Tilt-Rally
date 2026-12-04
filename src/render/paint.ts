// Shared look: a handful of materials for the whole world, colours baked into vertices.
// Few materials = few shader programs and state changes, which is what integrated GPUs choke on.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const MAT = {
  /** Everything solid: road, walls, cliffs, props, karts. Colours come from vertices. */
  solid: new THREE.MeshLambertMaterial({ vertexColors: true }),
  /** Flat-shaded solid for rocks and karts, so low-poly reads as faceted. */
  faceted: new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }),
  /** Unlit glowing bits: robot faces, item cubes' cores, sparks. */
  glow: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
};

/** Paint a geometry one colour (adds a vertex colour attribute). Returns it, non-indexed. */
export function paint(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) arr.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  if (geo !== g) geo.dispose();
  return g;
}

/** Merge painted parts into one geometry (one draw call). */
export function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  for (const p of parts) for (const k of Object.keys(p.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'color') p.deleteAttribute(k);
  const g = mergeGeometries(parts, false);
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

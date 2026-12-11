// The cartoon look: toon materials on one shared light ramp, and dark outlines made from
// back-face hulls (the mesh again, pushed out along its normals and drawn inside-out).
import * as THREE from 'three';
import { shared } from './dispose.ts';
import { knob } from './knobs.ts';

let ramp: THREE.DataTexture | null = null;

/** A soft 4-band light ramp for MeshToonMaterial (shadow, mid, lit, highlight). */
export function toonRamp(): THREE.DataTexture {
  if (ramp) return ramp;
  const bands = [105, 165, 225, 255];
  const data = new Uint8Array(bands.length * 4);
  bands.forEach((v, i) => data.set([v, v, v, 255], i * 4));
  ramp = new THREE.DataTexture(data, bands.length, 1, THREE.RGBAFormat);
  ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
  ramp.generateMipmaps = false;
  ramp.needsUpdate = true;
  return ramp;
}

/** Rim light for karts and drivers (rim: true): a stepped pale edge where the surface turns away from the camera,
 *  so a kart separates from the road and its player colour reads on every course. One program for all of them. */
const RIM = 0.3;
function addRim(m: THREE.MeshToonMaterial) {
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>',
      `outgoingLight += diffuseColor.rgb * ${RIM.toFixed(2)} * smoothstep(0.55, 0.7, 1.0 - max(dot(normal, normalize(vViewPosition)), 0.0));\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'toonRim';
}

export function toon(opts: { color?: THREE.ColorRepresentation; map?: THREE.Texture; vertexColors?: boolean; emissive?: THREE.ColorRepresentation; rim?: boolean }): THREE.MeshToonMaterial {
  const m = new THREE.MeshToonMaterial({
    color: opts.color ?? 0xffffff, map: opts.map ?? null, vertexColors: !!opts.vertexColors,
    gradientMap: toonRamp(), emissive: opts.emissive ?? 0x000000,
  });
  if (opts.rim) addRim(m);
  return m;
}

/** Shared materials: colour lives in vertices, so most of the world draws with solid; drivers with actor (rim lit). */
export const TOON = { solid: shared(toon({ vertexColors: true })), actor: shared(toon({ vertexColors: true, rim: true })) };

export const INK = 0x1d1b2e;

/** Low quality keeps outlines on karts and drivers only. The world builder sets this before building props. */
/** Live cuts from the quality governor: particle density, and a flat sea. */
export const LOOK = { propOutlines: true, particles: 1, flatSea: false };

/** outline() for scenery: skipped on Low. */
export function outlineProp<T extends THREE.Mesh | THREE.InstancedMesh>(target: T, thickness = 0.04): void {
  if (LOOK.propOutlines) outline(target, thickness);
}
const hulls = new Map<string, THREE.MeshBasicMaterial>();
/** Scales every outline's width (1 = as built); a ?tune=1 knob. */
const OUTLINE_K = { value: 1 };
knob('Look', 'outline width', OUTLINE_K, 'value', 0, 3);

function hullMaterial(thickness: number, color: number, instanced: boolean): THREE.MeshBasicMaterial {
  const key = `${thickness}:${color}${instanced ? ':i' : ''}`;
  let m = hulls.get(key);
  if (m) return m;
  m = shared(new THREE.MeshBasicMaterial({ color, side: THREE.BackSide }));
  m.onBeforeCompile = (s) => {
    s.uniforms.outlineK = OUTLINE_K;
    s.vertexShader = 'uniform float outlineK;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\ntransformed += normalize(normal) * ${thickness.toFixed(4)} * outlineK;`);
  };
  m.customProgramCacheKey = () => `hull${key}`;
  hulls.set(key, m);
  return m;
}

const instancedCopies = [new WeakMap<THREE.Material, THREE.Material>(), new WeakMap<THREE.Material, THREE.Material>()];
/** The copy of a material that instanced meshes use. three.js keeps one shader per material and rebuilds its parameters
 *  every time a material switches between instanced and plain meshes (or instances with and without their own colours):
 *  a stream of garbage, then a long GC pause mid-race. colored: the meshes set per-instance colours. */
export function instancedMaterial<M extends THREE.Material>(m: M, colored = false): M {
  const copies = instancedCopies[colored ? 1 : 0];
  let c = copies.get(m) as M | undefined;
  if (!c) {
    c = m.clone() as M; // userData (the shared flag) comes along; the shader hooks don't, so copy them
    c.onBeforeCompile = m.onBeforeCompile;
    c.customProgramCacheKey = m.customProgramCacheKey;
    copies.set(m, c);
  }
  return c;
}

/**
 * Give a mesh a dark outline: a child hull sharing its geometry (and instance matrices), pushed
 * out by `thickness` metres in object space and drawn back faces only. Returns the hull.
 */
export function outline<T extends THREE.Mesh | THREE.InstancedMesh>(target: T, thickness = 0.04, color = INK): T {
  const mat = hullMaterial(thickness, color, !!(target as THREE.InstancedMesh).isInstancedMesh);
  let hull: THREE.Mesh | THREE.InstancedMesh;
  if ((target as THREE.InstancedMesh).isInstancedMesh) {
    const src = target as THREE.InstancedMesh;
    const h = new THREE.InstancedMesh(src.geometry, mat, src.instanceMatrix.count);
    h.instanceMatrix = src.instanceMatrix;
    h.count = src.count;
    h.frustumCulled = src.frustumCulled;
    h.onBeforeRender = () => { h.count = src.count; };
    hull = h;
  } else hull = new THREE.Mesh(target.geometry, mat);
  hull.name = 'outline';
  target.add(hull);
  return hull as T;
}

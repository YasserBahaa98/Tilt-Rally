// Sun shadows (High only): one shadow map along SUN_DIR, drawn once per frame for all the views. Its square covers the
// biggest bunch of views looking at about the same place (stretched up to SHADOW.max to fit them), so a pack shares one
// pass; a view far from the bunch draws without sun shadows that frame. Hard-edged (one sample) and only partly dark (the
// theme's strength), so shadowed ground keeps the sky's colour, like the toon shading. Karts and big props cast.
import * as THREE from 'three';
import { knob } from '../knobs.ts';
import { SUN_DIR } from './sky.ts';

/** Shadow map size (texels); square covered (m), from area up to max to fit a bunch of views; how far ahead of a camera
 *  it looks (m); how far apart two views' look points can be to share it (m); shortest caster that casts (m). */
export const SHADOW = { map: 2048, area: 90, max: 150, ahead: 40, bunch: 110, minCaster: 2 };

// The shadow camera's fixed axes: z toward the sun, x and y across the map.
const Z = SUN_DIR.clone(), X = new THREE.Vector3(0, 1, 0).cross(Z).normalize(), Y = Z.clone().cross(X);

/** Centre snapped to whole shadow-map texels in the light's view, so edges don't crawl as the area follows the camera. Pure. */
export function snapCentre(c: THREE.Vector3, texel: number, out = new THREE.Vector3()): THREE.Vector3 {
  const u = Math.round(c.dot(X) / texel) * texel, v = Math.round(c.dot(Y) / texel) * texel, w = c.dot(Z);
  return out.copy(X).multiplyScalar(u).addScaledVector(Y, v).addScaledVector(Z, w);
}

const fwd = new THREE.Vector3();

/** Where a camera looks: a point on the ground SHADOW.ahead metres in front of it. */
function lookPoint(camera: THREE.Camera, out: THREE.Vector3): THREE.Vector3 {
  camera.getWorldDirection(fwd);
  fwd.y = 0;
  if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1);
  out.copy(camera.position).addScaledVector(fwd.normalize(), SHADOW.ahead);
  out.y = 0;
  return out;
}

/** The square to shade for some look points: around the biggest bunch (points within SHADOW.bunch of one of them),
 *  its side rounded up to 10 m steps between SHADOW.area and SHADOW.max. Pure. */
export function shadowSquare(pts: { x: number; z: number }[]): { x: number; z: number; side: number } {
  let best = 0, bestN = -1;
  pts.forEach((p, i) => {
    const n = pts.filter((q) => Math.hypot(q.x - p.x, q.z - p.z) <= SHADOW.bunch).length;
    if (n > bestN) { best = i; bestN = n; }
  });
  const near = pts.filter((q) => Math.hypot(q.x - pts[best].x, q.z - pts[best].z) <= SHADOW.bunch);
  const x0 = Math.min(...near.map((p) => p.x)), x1 = Math.max(...near.map((p) => p.x));
  const z0 = Math.min(...near.map((p) => p.z)), z1 = Math.max(...near.map((p) => p.z));
  const side = Math.min(SHADOW.max, Math.max(SHADOW.area, Math.ceil((Math.max(x1 - x0, z1 - z0) + 50) / 10) * 10));
  return { x: (x0 + x1) / 2, z: (z0 + z1) / 2, side };
}

/** Set the sun up to cast, and return the once-a-frame aim. intensity: how dark a shadow is (0..1). */
export function sunShadows(sun: THREE.DirectionalLight, root: THREE.Object3D, intensity: number) {
  sun.castShadow = true;
  const s = sun.shadow, cam = s.camera;
  s.mapSize.set(SHADOW.map, SHADOW.map);
  cam.near = 40; cam.far = 360;
  s.bias = -0.0004; s.normalBias = 0.04;
  s.intensity = intensity;
  s.autoUpdate = false;
  root.add(sun.target);
  knob('Shadows', 'strength', s, 'intensity', 0, 1);
  const centre = new THREE.Vector3(), pts: THREE.Vector3[] = [];
  let side = 0;
  return {
    /** Once per frame, before the views: redraw the shadow map over the biggest bunch of these cameras' look points. */
    frame(cameras: THREE.Camera[]) {
      if (!cameras.length) return;
      while (pts.length < cameras.length) pts.push(new THREE.Vector3());
      const sq = shadowSquare(cameras.map((c, i) => lookPoint(c, pts[i])));
      if (sq.side !== side) {
        side = sq.side;
        cam.left = cam.bottom = -side / 2; cam.right = cam.top = side / 2;
        cam.updateProjectionMatrix();
      }
      snapCentre(centre.set(sq.x, 0, sq.z), side / SHADOW.map, centre);
      sun.target.position.copy(centre);
      sun.position.copy(centre).addScaledVector(Z, 200);
      s.needsUpdate = true;
    },
  };
}

/** three's shadow pass hands the one shared depth material each caster's texture, and builds a textured variant of its
 *  shader whenever it happens to re-check it on a textured caster (mid-race, a 200 ms freeze). Shadows never need the
 *  texture (nothing here is cut out), so drop it just before each shadow draw. */
const noMap: THREE.Object3D['onBeforeShadow'] = (_r, _o, _c, _sc, _g, depth) => { (depth as THREE.MeshDepthMaterial).map = null; };

/** Make a mesh cast sun shadows (with its texture kept out of the shadow pass). */
export function makeCaster(o: THREE.Object3D) { o.castShadow = true; o.onBeforeShadow = noMap; }

/** Whether a mesh should cast: solid lit meshes at least SHADOW.minCaster tall (no outline hulls, glows, decals,
 *  smoke, particles, fences or kerb studs). */
export function castsShadow(o: THREE.Object3D, minHeight = SHADOW.minCaster): boolean {
  const m = o as THREE.Mesh;
  if (!m.isMesh || o.name === 'outline') return false;
  const mats = Array.isArray(m.material) ? m.material : [m.material];
  if (!mats.every((x) => !(x as THREE.MeshBasicMaterial).isMeshBasicMaterial && !(x as THREE.ShaderMaterial).isShaderMaterial && x.blending === THREE.NormalBlending)) return false;
  if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
  const b = m.geometry.boundingBox!;
  return b.max.y - b.min.y >= minHeight;
}

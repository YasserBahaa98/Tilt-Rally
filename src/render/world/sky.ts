// The sky: a gradient dome with a sun, puffy instanced clouds drifting slowly (a few with
// faces), and floating islands far out on the horizon.
import * as THREE from 'three';
import { makeRng } from '../../sim/rng.ts';
import { at, merge, paint, shade } from '../geo.ts';
import { TOON, outlineProp, toon } from '../style.ts';
import { drawFace } from '../textures.ts';
import type { SkyTheme } from './theme.ts';

export const SUN_DIR = new THREE.Vector3(-0.45, 0.62, -0.64).normalize();
export const HORIZON = 0xd2efff;

function dome(t: SkyTheme): THREE.Mesh {
  const c = (n: number) => new THREE.Color(n);
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { sun: { value: SUN_DIR }, top: { value: c(t.top) }, mid: { value: c(t.mid) }, low: { value: c(t.low) }, sunCol: { value: c(t.sun) }, glow: { value: t.glow }, stars: { value: t.stars ? 1 : 0 } },
    vertexShader: 'varying vec3 vDir; void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w; }',
    fragmentShader: `
      uniform vec3 sun; uniform vec3 top; uniform vec3 mid; uniform vec3 low; uniform vec3 sunCol; uniform float glow; uniform float stars; varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;
        vec3 col = h > 0.0 ? mix(low, mid, smoothstep(0.0, 0.18, h)) : low;
        col = mix(col, top, smoothstep(0.18, 0.75, h));
        float s = max(dot(d, sun), 0.0);
        col += sunCol * glow * (pow(s, 12.0) * 0.25 + pow(s, 90.0) * 0.6);
        col = mix(col, sunCol * 1.1, smoothstep(0.9975, 0.9985, s));
        if (stars > 0.5) { vec3 q = floor(d * 140.0); float r = fract(sin(dot(q, vec3(12.9898, 78.233, 37.719))) * 43758.5453); col += vec3(step(0.9965, r)) * smoothstep(0.05, 0.3, h) * 0.9; }
        gl_FragColor = vec4(col, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(1000, 32, 16), mat);
  m.frustumCulled = false;
  m.renderOrder = -10;
  return m;
}

/** One puffy cloud: a cluster of smooth blobs, flat-ish bottom, shaded light grey-blue below. */
function cloudGeo(rnd: () => number): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const n = 5 + ((rnd() * 4) | 0);
  for (let i = 0; i < n; i++) {
    const r = 0.55 + rnd() * 0.5, x = (i / (n - 1) - 0.5) * 3.2, y = rnd() * 0.5 + (1 - Math.abs(x) / 1.6) * 0.5;
    const g = new THREE.IcosahedronGeometry(r, 1);
    g.scale(1, 0.8, 0.9);
    parts.push(paint(at(g, x, y, (rnd() - 0.5) * 0.8), i % 2 ? 0xffffff : 0xf4f8ff));
  }
  return merge(parts);
}

export function buildSky(center: THREE.Vector3, quality: 'low' | 'high', theme: SkyTheme, islandsOn: boolean) {
  const group = new THREE.Group();
  group.add(dome(theme));
  const rnd = makeRng(77);

  // Clouds: one geometry, instanced in a ring, drifting around it.
  const geo = cloudGeo(rnd);
  const count = Math.max(1, Math.round((quality === 'high' ? 40 : 24) * theme.clouds));
  const clouds = new THREE.InstancedMesh(geo, toon({ vertexColors: true, emissive: theme.cloudTint }), count);
  const ring = Array.from({ length: count }, () => ({ a: rnd() * Math.PI * 2, r: 320 + rnd() * 380, y: 70 + rnd() * 110, s: 9 + rnd() * 12, spin: rnd() * Math.PI }));
  clouds.frustumCulled = false;
  group.add(clouds);
  const tmp = new THREE.Object3D();
  const place = (time: number) => {
    ring.forEach((c, i) => {
      const a = c.a + time * 0.004;
      tmp.position.set(center.x + Math.cos(a) * c.r, c.y, center.z + Math.sin(a) * c.r);
      tmp.rotation.set(0, -a + Math.PI / 2 + c.spin * 0.2, 0);
      tmp.scale.set(c.s, c.s * 0.8, c.s);
      tmp.updateMatrix();
      clouds.setMatrixAt(i, tmp.matrix);
    });
    clouds.instanceMatrix.needsUpdate = true;
  };
  place(0);

  // Three clouds have a sleepy smile, facing the track.
  const faceCanvas = document.createElement('canvas');
  faceCanvas.width = faceCanvas.height = 128;
  const g = faceCanvas.getContext('2d')!;
  drawFace(g, 0, 0, 'happy');
  const img = g.getImageData(0, 0, 128, 128);
  for (let i = 0; i < img.data.length; i += 4) { const lit = img.data[i + 1] > 120; img.data.set(lit ? [60, 70, 110, 255] : [0, 0, 0, 0], i); }
  g.putImageData(img, 0, 0);
  const faceTex = new THREE.CanvasTexture(faceCanvas);
  faceTex.colorSpace = THREE.SRGBColorSpace;
  const faceMat = new THREE.MeshBasicMaterial({ map: faceTex, transparent: true, depthWrite: false, fog: false });
  const faces = (theme.faces ? [0, 13, 27] : []).map(() => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6), faceMat); group.add(m); return m; });
  const toCenter = new THREE.Vector3(), up = new THREE.Vector3();

  // Floating islands on the horizon: rock underside, grass top, a palm.
  const isl: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + rnd() * 0.5, r = 620 + rnd() * 120, y = 40 + rnd() * 60, s = 18 + rnd() * 16;
    const x = center.x + Math.cos(a) * r, z = center.z + Math.sin(a) * r;
    const rock = new THREE.ConeGeometry(1, 1.6, 9, 2);
    rock.rotateX(Math.PI);
    isl.push(paint(at(rock.scale(s, s, s), x, y - s * 0.8, z), 0x9c7356));
    isl.push(paint(at(new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2).scale(s * 1.05, s * 0.35, s * 1.05), x, y, z), 0x6cc24a));
    isl.push(paint(at(new THREE.CylinderGeometry(0.06, 0.1, 1.2, 6).scale(s, s, s), x + s * 0.2, y + s * 0.85, z), 0x9a6b45));
    isl.push(paint(at(new THREE.IcosahedronGeometry(0.45, 1).scale(s, s * 0.45, s), x + s * 0.2, y + s * 1.45, z), shade(0x3fae49, 0)));
  }
  const islands = new THREE.Mesh(merge(isl), TOON.solid);
  outlineProp(islands, 0.6);
  if (islandsOn) group.add(islands);

  return {
    group,
    update(time: number) {
      place(time);
      faces.forEach((f, n) => {
        const i = [0, 13, 27][n] % count;
        clouds.getMatrixAt(i, tmp.matrix);
        tmp.matrix.decompose(tmp.position, tmp.quaternion, tmp.scale);
        toCenter.set(center.x - tmp.position.x, 0, center.z - tmp.position.z).normalize();
        f.position.copy(tmp.position).addScaledVector(toCenter, tmp.scale.x * 0.75).add(up.set(0, tmp.scale.y * 0.4, 0));
        f.scale.setScalar(tmp.scale.x);
        f.lookAt(center.x, f.position.y, center.z);
      });
    },
  };
}

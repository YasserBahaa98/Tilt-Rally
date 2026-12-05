// Snowglobe Summit's props: snowy pines, cabins, snowman robots with wind-up keys, falling snow,
// and the giant glass globe the whole course sits inside.
import * as THREE from 'three';
import type { Track } from '../../sim/track.ts';
import { at, merge, paint, rbox } from '../geo.ts';
import { TOON, outlineProp } from '../style.ts';
import type { Ground } from './ground.ts';
import { keyGeo, paintBy, propKit, rockGeo } from './props.ts';

function pineGeo(): THREE.BufferGeometry {
  const parts = [paint(new THREE.CylinderGeometry(0.25, 0.35, 1.6, 7).translate(0, 0.8, 0), 0x7a5232)];
  for (let i = 0; i < 3; i++) {
    const r = 2.2 - i * 0.55, y = 1.4 + i * 1.5;
    const cone = new THREE.ConeGeometry(r, 2.4, 9).translate(0, y + 1.2, 0);
    parts.push(paintBy(cone, (_x, yy) => (yy > y + 1.3 ? 0xf4f8ff : 0x2f7a52))); // snow-capped tiers
  }
  return merge(parts);
}

function snowmanGeo(): THREE.BufferGeometry {
  return merge([
    paint(new THREE.SphereGeometry(1.4, 16, 12).translate(0, 1.2, 0), 0xf4f8ff),
    paint(new THREE.SphereGeometry(1.0, 16, 12).translate(0, 3.1, 0), 0xf4f8ff),
    paint(rbox(1.3, 1.0, 1.1, 0.3).translate(0, 4.5, 0), 0xf4f8ff),
    paint(rbox(1.0, 0.7, 0.1, 0.1).translate(0, 4.5, 0.55), 0x12202f), // the screen face
    paint(new THREE.SphereGeometry(0.12, 8, 6).translate(-0.22, 4.6, 0.62), 0x5ff2ff),
    paint(new THREE.SphereGeometry(0.12, 8, 6).translate(0.22, 4.6, 0.62), 0x5ff2ff),
    paint(new THREE.TorusGeometry(0.75, 0.16, 8, 20).rotateX(Math.PI / 2).translate(0, 3.6, 0), 0xe53b2c), // scarf
    paint(at(keyGeo(), 0, 2.6, -1.0, 0, -Math.PI / 2), 0xe0a92a),
  ]);
}

function cabinGeo(): THREE.BufferGeometry {
  const roof = new THREE.CylinderGeometry(0, 4.2, 2.6, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 1.3).translate(0, 4.6, 0);
  return merge([
    paint(rbox(5, 3.4, 6.5, 0.3).translate(0, 1.7, 0), 0x9a5b34),
    paintBy(roof, (_x, y) => (y > 4.4 ? 0xf4f8ff : 0xb23a2c)),
    paint(rbox(1.0, 1.0, 0.15, 0.08).translate(1.3, 2.0, 3.28), 0xffd84d),
    paint(rbox(1.0, 1.0, 0.15, 0.08).translate(-1.3, 2.0, 3.28), 0xffd84d),
    paint(rbox(0.8, 2.2, 0.8, 0.1).translate(1.5, 5.5, -1.5), 0x8e8a9c),
  ]);
}

export function buildSnowProps(track: Track, ground: Ground, quality: 'low' | 'high') {
  const group = new THREE.Group();
  const k = propKit(track, ground, quality, group);
  k.fences(0xe53b2c, 0xffffff);
  k.arch({ pillar: 0x2a9df4, trim: 0xffffff, beam: '#e53b2c', text: '#ffffff' });

  // Pines, thick near the road and thinning out; snowy rocks between.
  const pines: THREE.Matrix4[] = [], rocks: THREE.Matrix4[] = [];
  for (let s = 0; s < k.L; s += 6 / k.dense) for (const side of [-1, 1]) {
    const p = k.spot(s + k.rnd() * 4, side * (k.wall + 3 + k.rnd() * 30));
    if (!k.clear(p.x, p.z, 2)) continue;
    if (k.rnd() < 0.8) pines.push(k.mat(p.x, p.y - 0.2, p.z, k.rnd() * 6, 0.8 + k.rnd() * 0.8));
    else rocks.push(k.mat(p.x, p.y - 0.3, p.z, k.rnd() * 6, 0.8 + k.rnd() * 1.2));
  }
  k.instanced(pineGeo(), TOON.solid, pines, undefined, 0.05);
  const snowRocks = rockGeo();
  k.instanced(snowRocks, TOON.solid, rocks, undefined, 0.06);

  // Snowman robots and cabins at a few spots.
  const snowmen: THREE.Matrix4[] = [], cabins: THREE.Matrix4[] = [];
  for (let i = 0; i < 10; i++) {
    const side = i % 2 ? 1 : -1, p = k.spot(((i + 0.3) / 10) * k.L, side * (k.wall + (i % 3 === 0 ? 16 : 6)));
    if (!k.clear(p.x, p.z, 3)) continue;
    const face = Math.atan2(-side * p.p.tz, side * p.p.tx) + Math.PI; // facing the road
    (i % 3 === 0 ? cabins : snowmen).push(k.mat(p.x, p.y - 0.2, p.z, face, i % 3 === 0 ? 1 : 0.9));
  }
  k.instanced(snowmanGeo(), TOON.solid, snowmen, undefined, 0.05);
  k.instanced(cabinGeo(), TOON.solid, cabins, undefined, 0.06);
  k.blocks([0xe8eef6, 0xdfe7f2, 0xf4f8ff], [0xffffff, 0xe8eef6], () => true, quality === 'high' ? 40 : 22, 1.2);

  // The globe: a huge glass dome over everything, bright only where you see it edge-on.
  const box = new THREE.Box3().setFromPoints(track.samples.map((s) => new THREE.Vector3(s.x, 0, s.z)));
  const c = box.getCenter(new THREE.Vector3());
  const glass = new THREE.Mesh(new THREE.SphereGeometry(520, 48, 24), new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec3 vN; varying vec3 vV; void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'varying vec3 vN; varying vec3 vV; void main() { float f = pow(1.0 - abs(dot(vN, vV)), 3.0); gl_FragColor = vec4(vec3(0.75, 0.88, 1.0) * f * 0.55, 1.0); }',
  }));
  glass.position.set(c.x, -40, c.z);
  glass.renderOrder = 3;
  group.add(glass);
  const rim = new THREE.Mesh(paint(new THREE.TorusGeometry(518, 6, 8, 96).rotateX(Math.PI / 2), 0xb08a52), TOON.solid);
  rim.position.set(c.x, 0, c.z);
  outlineProp(rim, 0.6);
  group.add(rim);

  // Snow falling everywhere: points that drift down and wrap round (all in the vertex shader).
  const N = quality === 'high' ? 5000 : 2500, pos = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) pos.set([c.x + (k.rnd() - 0.5) * 500, k.rnd() * 120, c.z + (k.rnd() - 0.5) * 500], i * 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const time = { value: 0 };
  const snow = new THREE.Points(g, new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { time: { value: 0 } }]),
    vertexShader: `
      #include <fog_pars_vertex>
      uniform float time;
      void main() {
        vec3 p = position;
        p.y = mod(p.y - time * 3.0, 120.0) - 5.0;
        p.x += sin(time * 0.7 + position.z * 0.05) * 2.0;
        vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        gl_PointSize = clamp(260.0 / -mvPosition.z, 1.5, 9.0);
        #include <fog_vertex>
      }`,
    fragmentShader: `
      #include <common>
      #include <fog_pars_fragment>
      void main() {
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        gl_FragColor = vec4(1.0, 1.0, 1.0, smoothstep(0.5, 0.15, d) * 0.9);
        #include <fog_fragment>
      }`,
  }));
  (snow.material as THREE.ShaderMaterial).uniforms.time = time;
  snow.frustumCulled = false;
  group.add(snow);

  return { group, update(t: number) { time.value = t; } };
}

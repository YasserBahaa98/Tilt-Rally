// Snowglobe Summit's props: snowy pines, cabins, snow groomers, a cable car over the road, falling snow,
// and the giant glass globe the whole course sits inside.
import * as THREE from 'three';
import type { Track } from '../../sim/track.ts';
import { at, merge, paint, rbox } from '../geo.ts';
import { TOON, outlineProp } from '../style.ts';
import type { Ground } from './ground.ts';
import { paintBy, propKit, rockGeo } from './props.ts';

function pineGeo(): THREE.BufferGeometry {
  const parts = [paint(new THREE.CylinderGeometry(0.25, 0.35, 1.6, 7).translate(0, 0.8, 0), 0x7a5232)];
  for (let i = 0; i < 3; i++) {
    const r = 2.2 - i * 0.55, y = 1.4 + i * 1.5;
    const cone = new THREE.ConeGeometry(r, 2.4, 9).translate(0, y + 1.2, 0);
    parts.push(paintBy(cone, (_x, yy) => (yy > y + 1.3 ? 0xf4f8ff : 0x2f7a52))); // snow-capped tiers
  }
  return merge(parts);
}

const GROOMER_RED = 0xc23a2a, STEEL = 0x8c96a3, DARK = 0x23262d;

/** A snow groomer facing +z: tracked body, glazed cab, front blade and the tiller behind. */
export function groomerGeo(): THREE.BufferGeometry {
  const parts = [
    paint(rbox(2.6, 1.3, 4.2, 0.25).translate(0, 1.55, 0), GROOMER_RED),
    paint(rbox(2.2, 1.3, 2.0, 0.2).translate(0, 2.85, 0.3), GROOMER_RED), // cab
    paint(rbox(2.25, 0.8, 1.6, 0.1, 1).translate(0, 2.95, 0.45), 0x1c2a38), // glass all round
    paint(rbox(2.3, 0.12, 2.1, 0.05, 1).translate(0, 3.55, 0.3), 0xf4f8ff), // snow on the roof
    paint(rbox(4.6, 1.1, 0.3, 0.1, 1).rotateX(-0.25).translate(0, 0.8, 3.0), STEEL), // front blade
    paint(rbox(0.3, 0.3, 1.2, 0.08, 1).translate(-1.0, 1.0, 2.3), DARK), paint(rbox(0.3, 0.3, 1.2, 0.08, 1).translate(1.0, 1.0, 2.3), DARK),
    paint(rbox(3.2, 0.7, 1.0, 0.25).translate(0, 0.55, -3.0), STEEL), // tiller
    paint(rbox(0.5, 0.5, 0.2, 0.05, 1).translate(-0.7, 2.2, 2.12), 0xffe9a8), paint(rbox(0.5, 0.5, 0.2, 0.05, 1).translate(0.7, 2.2, 2.12), 0xffe9a8), // lamps
    paint(new THREE.CylinderGeometry(0.12, 0.12, 0.25, 8).translate(0, 3.75, 0.3), 0xffa21a), // beacon
  ];
  for (const s of [-1, 1]) parts.push(paint(rbox(1.1, 1.0, 4.6, 0.45).translate(s * 1.45, 0.5, 0), DARK)); // tracks
  return merge(parts);
}

/** A cable-car cabin, hanging from a hook at the origin. */
function gondolaGeo(): THREE.BufferGeometry {
  return merge([
    paint(new THREE.CylinderGeometry(0.06, 0.06, 2.2, 6).translate(0, -1.1, 0), STEEL),
    paint(rbox(1.4, 0.3, 0.6, 0.1).translate(0, -0.05, 0), DARK),
    paint(rbox(2.2, 2.0, 2.2, 0.35).translate(0, -3.2, 0), GROOMER_RED),
    paint(rbox(2.26, 0.9, 1.9, 0.1).translate(0, -2.9, 0), 0x1c2a38),
    paint(rbox(1.9, 0.9, 2.26, 0.1).translate(0, -2.9, 0), 0x1c2a38),
  ]);
}

/** A lattice-ish pylon, h tall, with a crossbar carrying both cables. */
function pylonGeo(h: number): THREE.BufferGeometry {
  return merge([
    paint(new THREE.CylinderGeometry(0.35, 0.7, h, 6).translate(0, h / 2, 0), STEEL),
    paint(rbox(5.4, 0.5, 0.6, 0.1).translate(0, h, 0), DARK),
    paint(rbox(2.0, 0.4, 2.0, 0.1).translate(0, 0.2, 0), 0x5b6470),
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

  // Snow groomers and cabins at a few spots.
  const groomers: THREE.Matrix4[] = [], cabins: THREE.Matrix4[] = [];
  for (let i = 0; i < 10; i++) {
    const side = i % 2 ? 1 : -1, p = k.spot(((i + 0.3) / 10) * k.L, side * (k.wall + (i % 3 === 0 ? 16 : 6)));
    if (!k.clear(p.x, p.z, 3)) continue;
    const face = Math.atan2(-side * p.p.tz, side * p.p.tx) + Math.PI; // facing the road
    if (i % 3 === 0) cabins.push(k.mat(p.x, p.y - 0.2, p.z, face, 1));
    else groomers.push(k.mat(p.x, p.y - 0.1, p.z, face + (i % 2 ? 0.6 : -0.6), 1)); // parked at an angle
  }
  k.instanced(groomerGeo(), TOON.solid, groomers, undefined, 0.05);
  const lift = cableCar(k, group);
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

  return { group, update(t: number) { time.value = t; lift?.update(t); } };
}

/** A cable car strung across the course on two pylons, cabins going both ways. Null if nowhere is clear. */
function cableCar(k: ReturnType<typeof propKit>, group: THREE.Group) {
  const near = k.wall + 22, far = k.wall + 115;
  for (const f of [0.3, 0.45, 0.7, 0.15, 0.85, 0.55]) {
    const ends = [-far, -near, near, far].map((l) => k.spot(f * k.L, l));
    if (!ends.every((p, i) => k.clear(p.x, p.z, i % 3 ? 4 : 8))) continue;
    const tan = new THREE.Vector3(ends[0].p.tx, 0, ends[0].p.tz);
    const tops = ends.map((p, i) => new THREE.Vector3(p.x, p.y + (i % 3 ? 22 : 9), p.z));
    const parts: THREE.BufferGeometry[] = [];
    ends.forEach((p, i) => {
      const ry = Math.atan2(tan.x, tan.z) + Math.PI / 2;
      if (i % 3) parts.push(pylonGeo(22).rotateY(ry).translate(p.x, p.y - 0.3, p.z));
      else parts.push(merge([
        paint(rbox(8, 8, 9, 0.4).translate(0, 4, 0), 0x6b7380),
        paint(rbox(9, 0.8, 10, 0.3).translate(0, 8.4, 0), 0xf4f8ff),
        paint(rbox(8.1, 2.2, 6, 0.1).translate(0, 5.6, 0), 0x1c2a38),
      ]).rotateY(ry).translate(p.x, p.y - 0.3, p.z));
    });
    // Two cables, one each way, offset along the road.
    const lanes = [-2.4, 2.4].map((o) => tops.map((v) => v.clone().addScaledVector(tan, o)));
    for (const lane of lanes) for (let i = 0; i < 3; i++) {
      const a = lane[i], b = lane[i + 1], d = new THREE.Vector3().subVectors(b, a), len = d.length();
      const c = new THREE.CylinderGeometry(0.07, 0.07, len, 4);
      c.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
      parts.push(paint(c.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), DARK));
    }
    const fixed = new THREE.Mesh(merge(parts), TOON.solid);
    outlineProp(fixed, 0.06);
    group.add(fixed);
    // Cabins: evenly spaced by length along each lane, opposite directions.
    const lens = [0, 1, 2].map((i) => lanes[0][i].distanceTo(lanes[0][i + 1])), total = lens[0] + lens[1] + lens[2];
    const pointAt = (lane: THREE.Vector3[], u: number, out: THREE.Vector3) => {
      let d = u * total, i = 0;
      while (i < 2 && d > lens[i]) d -= lens[i++];
      return out.lerpVectors(lane[i], lane[i + 1], Math.min(1, d / lens[i]));
    };
    const geo = gondolaGeo(), cabins = [0, 1, 2, 3, 4, 5].map((i) => {
      const m = new THREE.Mesh(geo, TOON.solid);
      m.rotation.y = Math.atan2(tan.x, tan.z);
      outlineProp(m, 0.04);
      group.add(m);
      return { m, lane: lanes[i % 2], phase: Math.floor(i / 2) / 3 + (i % 2) / 6 };
    });
    return {
      update(t: number) {
        for (const c of cabins) {
          const u = (t * 4 / total + c.phase) % 1;
          pointAt(c.lane, c.lane === lanes[0] ? u : 1 - u, c.m.position);
          c.m.rotation.z = Math.sin(t * 1.3 + c.phase * 20) * 0.04;
        }
      },
    };
  }
  return null;
}

// Battery Boulevard's props: a neon city at night. Dark towers with lit windows and neon trim line
// the road, giant batteries glow between them, street lamps light the kerbs.
import * as THREE from 'three';
import type { Track } from '../../sim/track.ts';
import { merge, paint, rbox } from '../geo.ts';
import { TOON, WORLD_TIME, toon } from '../style.ts';
import { TEX } from '../textures.ts';
import type { Ground } from './ground.ts';
import { bushGeo, propKit } from './props.ts';

const FACADE = [0x2b3045, 0x343a52, 0x3b3650, 0x262b3d, 0x403a58, 0x2f3a4a];
const NEON = [0xff2f8f, 0x2ad8ff, 0xb46bff, 0xffd23f, 0x3dffa8];

export function buildCityProps(track: Track, ground: Ground, quality: 'low' | 'high') {
  const group = new THREE.Group();
  const k = propKit(track, ground, quality, group);
  k.fences(0x2ad8ff, 0x1d1b2e, 0x3a3550);
  k.arch({ pillar: 0x9b5de5, trim: 0x2ad8ff, beam: '#1d1b2e', text: '#ffe14d' });

  // Buildings: dark towers of all sizes, windows lit from inside, a neon band round the roof.
  const lit = toon({ color: 0xffffff });
  lit.emissive.set(0xffffff);
  lit.emissiveMap = TEX.windows();
  // High: each window slowly brightens and dims on its own (some go dark for a while), so the city looks lived in.
  if (quality === 'high') {
    lit.onBeforeCompile = (s) => {
      s.uniforms.time = WORLD_TIME;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTower;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
          vTower = instanceMatrix[3].xyz;
        #else
          vTower = modelMatrix[3].xyz;
        #endif`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float time; varying vec3 vTower;')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        float wid = dot(floor(vEmissiveMapUv * vec2(4.0, 8.0)), vec2(1.0, 7.0)) + dot(vTower, vec3(0.37, 0.0, 0.71));
        float ph = fract(sin(wid * 12.9898) * 43758.5453);
        totalEmissiveRadiance *= (0.8 + 0.2 * sin(time * (0.4 + ph) + ph * 40.0)) * (1.0 - 0.85 * step(0.93, fract(ph * 7.0 + time * 0.015)));`);
    };
    lit.customProgramCacheKey = () => 'cityWindows';
  }
  const blocks: THREE.Matrix4[] = [], colors: THREE.Color[] = [], bands: THREE.Matrix4[] = [], bandCol: THREE.Color[] = [];
  for (let s = 0; s < k.L; s += 13 / k.dense) for (const side of [-1, 1]) {
    if (k.rnd() < 0.2) continue;
    const l = side * (k.wall + 10 + k.rnd() * 24), p = k.spot(s + k.rnd() * 6, l);
    if (!k.clear(p.x, p.z, 8)) continue;
    const w = 8 + k.rnd() * 10, h = 10 + k.rnd() * 34;
    const ry = Math.atan2(p.p.tx, p.p.tz), d = w * (0.8 + k.rnd() * 0.4);
    blocks.push(k.mat(p.x, p.y + h / 2 - 0.5, p.z, ry, new THREE.Vector3(w, h, d)));
    colors.push(new THREE.Color(FACADE[(k.rnd() * FACADE.length) | 0]));
    const neon = new THREE.Color(NEON[(k.rnd() * NEON.length) | 0]);
    bands.push(k.mat(p.x, p.y + h - 1.6, p.z, ry, new THREE.Vector3(w + 0.3, 0.5, d + 0.3)));
    bandCol.push(neon);
    if (k.rnd() < 0.5) { bands.push(k.mat(p.x, p.y + h * 0.4, p.z, ry, new THREE.Vector3(w + 0.3, 0.35, d + 0.3))); bandCol.push(neon); }
  }
  k.instanced(rbox(1, 1, 1, 0.12, 2), lit, blocks, colors, 0.02);
  k.instanced(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }), bands, bandCol, 0); // neon blooms
  k.blocks(FACADE, FACADE, () => true, quality === 'high' ? 40 : 22, 1.4, lit);

  // Giant batteries: a coloured can, a silver top, and a glowing charge band.
  const can = merge([
    paint(new THREE.CylinderGeometry(3, 3, 16, 20).translate(0, 8, 0), 0x2a2b36),
    paint(new THREE.CylinderGeometry(3.05, 3.05, 5, 20).translate(0, 13, 0), 0xffc61a),
    paint(new THREE.CylinderGeometry(1.2, 1.2, 1.4, 16).translate(0, 16.7, 0), 0xc9d0dc),
  ]);
  const band = new THREE.CylinderGeometry(3.12, 3.12, 1.6, 20).translate(0, 6, 0);
  const batteries: THREE.Matrix4[] = [];
  for (let i = 0; i < 9; i++) {
    const p = k.spot(((i + 0.5) / 9) * k.L, (i % 2 ? 1 : -1) * (k.wall + 7));
    if (k.clear(p.x, p.z, 3)) batteries.push(k.mat(p.x, p.y - 0.3, p.z, 0, 1 + (i % 3) * 0.25));
  }
  k.instanced(can, TOON.solid, batteries, undefined, 0.06);
  const glow = k.instanced(band, new THREE.MeshBasicMaterial({ color: 0x7dff8a }), batteries, undefined, 0);

  // Street lamps along both kerbs, warm bulbs (they bloom).
  const posts: THREE.Matrix4[] = [];
  for (let s = 8; s < k.L; s += 22) for (const side of [-1, 1]) {
    const p = k.spot(s, side * (k.wall + 1.8));
    if (k.clear(p.x, p.z, 1)) posts.push(k.mat(p.x, p.p.y, p.z, Math.atan2(p.p.tx, p.p.tz) + (side > 0 ? Math.PI / 2 : -Math.PI / 2), 1));
  }
  k.instanced(merge([
    paint(new THREE.CylinderGeometry(0.12, 0.16, 6, 8).translate(0, 3, 0), 0x2a2b36),
    paint(new THREE.CylinderGeometry(0.06, 0.06, 1.6, 6).rotateZ(Math.PI / 2).translate(0.8, 6, 0), 0x2a2b36),
  ]), TOON.solid, posts, undefined, 0);
  k.instanced(new THREE.SphereGeometry(0.38, 10, 8).translate(1.55, 5.85, 0), new THREE.MeshBasicMaterial({ color: 0xffe9a8 }), posts, undefined, 0);

  // Little parks: round bushes between the blocks.
  const bushes: THREE.Matrix4[] = [];
  for (let s = 4; s < k.L; s += 9 / k.dense) for (const side of [-1, 1]) {
    const p = k.spot(s + k.rnd() * 4, side * (k.wall + 3.5 + k.rnd() * 4));
    if (k.clear(p.x, p.z, 2) && ground.sand(p.x, p.z) > 0.4) bushes.push(k.mat(p.x, p.y - 0.2, p.z, k.rnd() * 6, 0.7 + k.rnd() * 0.5));
  }
  k.instanced(bushGeo(), TOON.solid, bushes, undefined, 0.05);

  const glowMat = glow.material as THREE.MeshBasicMaterial;
  return {
    group,
    update(t: number) { glowMat.color.setHSL(0.36, 1, 0.55 + Math.sin(t * 2) * 0.12); },
  };
}


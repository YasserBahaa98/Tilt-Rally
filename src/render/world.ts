// The track as geometry: road with kerbs and a start line, low walls, a plateau with cliff edges
// where the road climbs, sand and sea, a sunset sky, instanced props and item cubes.
import * as THREE from 'three';
import type { Race } from '../sim/race.ts';
import { makeRng } from '../sim/rng.ts';
import type { Track } from '../sim/track.ts';
import { MAT, at, merge, paint } from './paint.ts';

const GROUND_Y = -1.5;
const PLATEAU = 24; // lateral distance where the raised ground ends in a cliff
const C = {
  asphalt: 0x3a3d4a, asphalt2: 0x343744, line: 0xf2efe6, kerbA: 0xe94f37, kerbB: 0xf6f2e8,
  shoulder: 0xd9b77e, plateau: 0x8fbf5a, wallA: 0xffffff, wallB: 0x2a9df4, cliff: 0x9c6b4e,
  sand: 0xe8c98e, sea: 0x1aa6b7, checkA: 0x111111, checkB: 0xffffff,
};

type Strip = { from: number; to: number; dy: number; color: (i: number, col: number) => number; cols?: number };

/** One quad per sample per strip, coloured per quad (non-indexed, so stripes stay crisp). */
function ribbon(track: Track, strips: Strip[]): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [];
  const s = track.samples, n = s.length, c = new THREE.Color();
  const v = (i: number, l: number, dy: number) => [s[i].x - s[i].tz * l, s[i].y + dy, s[i].z + s[i].tx * l];
  for (const st of strips) {
    const cols = st.cols ?? 1, w = (st.to - st.from) / cols;
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      for (let k = 0; k < cols; k++) {
        const l0 = st.from + w * k, l1 = l0 + w;
        const a = v(i, l0, st.dy), b = v(i, l1, st.dy), cc = v(j, l1, st.dy), d = v(j, l0, st.dy);
        pos.push(...a, ...cc, ...b, ...a, ...d, ...cc);
        c.setHex(st.color(i, k));
        for (let q = 0; q < 6; q++) col.push(c.r, c.g, c.b);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** Vertical faces at a lateral offset, from the road height (+top) down to bottom (absolute y, or relative if rel). */
function curtain(track: Track, lateral: number, top: number, bottom: number | null, color: (i: number) => number): THREE.BufferGeometry {
  const pos: number[] = [], col: number[] = [];
  const s = track.samples, n = s.length, c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const p = (k: number, y: number) => [s[k].x - s[k].tz * lateral, y, s[k].z + s[k].tx * lateral];
    const yb = (k: number) => (bottom === null ? s[k].y : bottom);
    const a = p(i, s[i].y + top), b = p(j, s[j].y + top), cc = p(j, yb(j)), d = p(i, yb(i));
    pos.push(...a, ...b, ...cc, ...a, ...cc, ...d);
    c.setHex(color(i));
    for (let q = 0; q < 6; q++) col.push(c.r, c.g, c.b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

function sky(): THREE.Mesh {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { sun: { value: new THREE.Vector3(-0.55, 0.12, -0.83).normalize() } },
    vertexShader: 'varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `
      uniform vec3 sun; varying vec3 vDir;
      void main() {
        vec3 dir = normalize(vDir);
        float h = dir.y;
        vec3 top = vec3(0.16, 0.18, 0.45), mid = vec3(0.98, 0.55, 0.38), low = vec3(1.0, 0.8, 0.55);
        vec3 col = h > 0.0 ? mix(mid, top, smoothstep(0.0, 0.55, h)) : mix(mid, low, smoothstep(0.0, -0.2, h));
        float d = max(dot(dir, sun), 0.0);
        col += vec3(1.0, 0.75, 0.4) * (pow(d, 400.0) * 3.0 + pow(d, 12.0) * 0.35);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const m = new THREE.Mesh(new THREE.SphereGeometry(900, 24, 16), mat);
  m.frustumCulled = false;
  return m;
}

function palmGeometry(): THREE.BufferGeometry {
  const parts = [paint(at(new THREE.CylinderGeometry(0.18, 0.32, 6, 6), 0, 3, 0, 0, 0, 0.08), 0x8a5a3b)];
  for (let k = 0; k < 6; k++) {
    const a = (k / 6) * Math.PI * 2;
    const leaf = new THREE.BoxGeometry(0.9, 0.12, 3.2);
    leaf.translate(0, 0, 1.6);
    leaf.rotateX(0.35);
    leaf.rotateY(a);
    leaf.translate(0.25, 6, 0);
    parts.push(paint(leaf, k % 2 ? 0x2f9e44 : 0x40b85a));
  }
  return merge(parts);
}

export function buildWorld(track: Track, scene: THREE.Scene) {
  const hw = track.halfWidth, wall = track.wall, L = track.length;
  MAT.solid.side = THREE.DoubleSide;
  scene.background = new THREE.Color(0xf7a56a);
  scene.fog = new THREE.FogExp2(0xf4a66e, 0.0026);
  scene.add(new THREE.HemisphereLight(0xffd2a8, 0x5a4a7a, 1.6));
  const sunLight = new THREE.DirectionalLight(0xffe2b8, 2.2);
  sunLight.position.set(-55, 12, -83);
  scene.add(sunLight, sky());

  const startCols = 8;
  const isStart = (i: number) => track.samples[i].s < 3;
  const road = ribbon(track, [
    { from: -hw, to: hw, dy: 0, cols: startCols, color: (i, k) => (isStart(i) ? ((Math.floor(track.samples[i].s) + k) % 2 ? C.checkA : C.checkB) : Math.floor(i / 9) % 2 ? C.asphalt : C.asphalt2) },
    { from: -0.15, to: 0.15, dy: 0.02, color: (i) => (i % 8 < 4 && !isStart(i) ? C.line : C.asphalt) },
    { from: -hw - 1.2, to: -hw, dy: 0.01, color: (i) => (Math.floor(i / 3) % 2 ? C.kerbA : C.kerbB) },
    { from: hw, to: hw + 1.2, dy: 0.01, color: (i) => (Math.floor(i / 3) % 2 ? C.kerbA : C.kerbB) },
    { from: -wall, to: -hw - 1.2, dy: -0.02, color: () => C.shoulder },
    { from: hw + 1.2, to: wall, dy: -0.02, color: () => C.shoulder },
    { from: -PLATEAU, to: -wall, dy: -0.05, color: () => C.plateau },
    { from: wall, to: PLATEAU, dy: -0.05, color: () => C.plateau },
  ]);
  const walls = merge([
    curtain(track, -wall, 1, null, (i) => (Math.floor(i / 4) % 2 ? C.wallA : C.wallB)),
    curtain(track, wall, 1, null, (i) => (Math.floor(i / 4) % 2 ? C.wallA : C.wallB)),
    curtain(track, -PLATEAU, -0.05, GROUND_Y, () => C.cliff),
    curtain(track, PLATEAU, -0.05, GROUND_Y, () => C.cliff),
  ]);
  scene.add(new THREE.Mesh(merge([road, walls]), MAT.solid));

  const ground = paint(at(new THREE.PlaneGeometry(3000, 3000), 0, GROUND_Y, 0, 0, -Math.PI / 2), C.sand);
  const sea = paint(at(new THREE.PlaneGeometry(1400, 3000), -700 - 32, GROUND_Y + 0.3, 0, 0, -Math.PI / 2), C.sea);
  scene.add(new THREE.Mesh(merge([ground, sea]), MAT.solid));

  // Props, instanced along both sides. Seeded, so every player sees the same world.
  const rng = makeRng(L | 0);
  const kinds = { palm: palmGeometry(), rock: paint(new THREE.IcosahedronGeometry(1.4, 0), 0x8d8a99), hut: paint(new THREE.BoxGeometry(4, 3, 4), 0xc98b5a) };
  for (const def of track.def.props) {
    const spots: THREE.Matrix4[] = [];
    for (let s = def.every / 2; s < L; s += def.every)
      for (const side of [-1, 1]) {
        const p = track.at(s + rng() * def.every * 0.4), l = side * (def.offset + rng() * 2);
        const m = new THREE.Matrix4().compose(
          new THREE.Vector3(p.x - p.tz * l, p.y - 0.05, p.z + p.tx * l),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rng() * Math.PI * 2, 0)),
          new THREE.Vector3().setScalar(0.8 + rng() * 0.5),
        );
        spots.push(m);
      }
    const mesh = new THREE.InstancedMesh(kinds[def.kind], def.kind === 'rock' ? MAT.faceted : MAT.solid, spots.length);
    spots.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.computeBoundingSphere();
    scene.add(mesh);
  }

  // Item cubes: one instanced mesh, spinning, hidden while respawning.
  const boxMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, toneMapped: false });
  const boxes = new THREE.InstancedMesh(new THREE.BoxGeometry(1.3, 1.3, 1.3), boxMat, 64);
  boxes.frustumCulled = false;
  boxes.count = 0; // nothing until a race places them (else 64 cubes sit at the origin, on the start straight)
  scene.add(boxes);
  const tmp = new THREE.Object3D(), col = new THREE.Color();

  return {
    update(race: Race, time: number) {
      boxes.count = race.boxes.length;
      race.boxes.forEach((b, i) => {
        const shown = b.hidden === 0 ? 1 : 0;
        tmp.position.set(b.x, b.y + 0.3 + Math.sin(time * 2 + i) * 0.15, b.z);
        tmp.rotation.set(time * 0.9 + i, time * 1.3 + i, 0);
        tmp.scale.setScalar(shown);
        tmp.updateMatrix();
        boxes.setMatrixAt(i, tmp.matrix);
        boxes.setColorAt(i, col.setHSL((time * 0.15 + i * 0.07) % 1, 0.9, 0.6));
      });
      boxes.instanceMatrix.needsUpdate = true;
      if (boxes.instanceColor) boxes.instanceColor.needsUpdate = true;
    },
  };
}

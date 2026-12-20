// The ground: textured road, kerbs, a verge of sand or grass out past the walls, rolling terrain
// (sand by the sea, grass and hills inland, sea bed under the water) and the animated sea.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { branchMouth, LEDGE_DROP, LEDGE_MIN, type Track } from '../../sim/track.ts';
import { LOOK, TOON, WORLD_TIME, toon } from '../style.ts';
import { TEX, kerbOf } from '../textures.ts';
import type { GroundTheme } from './theme.ts';

export const SEA_Y = -1.2;
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export interface Ground { group: THREE.Group; height(x: number, z: number): number; surface(x: number, z: number): number; sand(x: number, z: number): number; update(time: number): void; shadeUnder(x: number, z: number, r: number, k: number): void }

const BRANCH_FLAT = 6; // v2.3: the ground stays flat this much further out beside a branch (a bank right at its edge read as a dune over the road)
const HUG_FAR = 120; // branches stay within ~40 m of the main road; past this the ground only follows the main road
/** Extra centre-line points the ground hugs (branches): pad shrinks or grows the hugging distance, y is where it sits. */
type Hug = { x: number; z: number; y: number; pad: number };

/** Distance to the nearest centre line and the road height there, from every 2nd sample (good to ~1 m). */
function nearest(track: Track, x: number, z: number, hugs: Hug[] = []): { d: number; y: number } {
  let best = Infinity, y = 0;
  const s = track.samples;
  for (let i = 0; i < s.length; i += 2) {
    const d = (s[i].x - x) ** 2 + (s[i].z - z) ** 2;
    if (d < best) { best = d; y = s[i].y; }
  }
  let d = Math.sqrt(best);
  if (d > HUG_FAR) return { d, y }; // shortcut: no branch is ever this far from the main road
  for (const h of hugs) {
    const e = Math.hypot(h.x - x, h.z - z) + h.pad;
    if (e < d) { d = e; y = h.y; }
  }
  return { d, y };
}

/** Terrain material: toon shading, sand and grass mixed by a per-vertex weight, world-space tiling, wet sand and foam at the waterline. */
function terrainMaterial(theme: GroundTheme): THREE.MeshToonMaterial & { userData: { time: { value: number } } } {
  const m = toon({ color: 0xffffff }) as THREE.MeshToonMaterial & { userData: { time: { value: number } } };
  const time = WORLD_TIME;
  m.userData.time = time;
  m.onBeforeCompile = (s) => {
    s.uniforms.sandMap = { value: theme.a() };
    s.uniforms.grassMap = { value: theme.b() };
    s.uniforms.time = time;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float blend; attribute float aoDark; varying float vBlend; varying float vAo; varying vec3 vW;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvBlend = blend; vAo = aoDark; vW = (modelMatrix * vec4(position, 1.0)).xyz;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D sandMap; uniform sampler2D grassMap; uniform float time; varying float vBlend; varying float vAo; varying vec3 vW;')
      .replace('#include <map_fragment>', `
        vec3 sa = texture2D(sandMap, vW.xz / 7.0).rgb;
        vec3 gr = texture2D(grassMap, vW.xz / 6.0).rgb;
        vec3 c = mix(sa, gr, vBlend);
${theme.liquid === 'sea' ? `
        float wet = smoothstep(${(SEA_Y + 0.9).toFixed(2)}, ${(SEA_Y + 0.1).toFixed(2)}, vW.y);
        c *= mix(1.0, 0.82, wet);
        c = mix(c, vec3(0.1, 0.45, 0.52), smoothstep(${(SEA_Y - 0.1).toFixed(2)}, ${(SEA_Y - 2.5).toFixed(2)}, vW.y) * 0.8);
        float line = ${SEA_Y.toFixed(2)} + 0.1 + 0.12 * sin(time * 1.4 + vW.x * 0.13 + vW.z * 0.07);
        float foam = smoothstep(0.22, 0.02, abs(vW.y - line)) * (0.7 + 0.3 * sin(vW.z * 0.9 + time * 2.0));
        c = mix(c, vec3(1.0), clamp(foam, 0.0, 1.0) * 0.9);` : theme.liquid === 'lava' ? `
        float hot = smoothstep(${(SEA_Y + 1.6).toFixed(2)}, ${(SEA_Y + 0.05).toFixed(2)}, vW.y);
        c = mix(c, vec3(0.25, 0.12, 0.1), hot * 0.6);
        totalEmissiveRadiance += vec3(1.0, 0.35, 0.05) * hot * hot * (0.6 + 0.4 * sin(time * 2.0 + vW.x * 0.2));` : ''}
        diffuseColor.rgb *= c * (1.0 - vAo); // vAo: the baked dark patch under big props (0 where there is none)`);
  };
  m.customProgramCacheKey = () => `terrain-${theme.liquid}`;
  return m;
}

/** Lava (cartoon): saturated molten orange with yellow flow streaks, and crisp dark crust plates with glowing rims drifting on it. */
export function lavaMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { time: { value: 0 } }]),
    vertexShader: `
      #include <fog_pars_vertex>
      varying vec3 vW;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz;
        vec4 mvPosition = viewMatrix * w;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      #include <common>
      #include <fog_pars_fragment>
      uniform float time; varying vec3 vW;
      vec2 h2(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
      // Nearest drifting cell point: (distance to it, its random id).
      vec2 cell(vec2 x) {
        vec2 n = floor(x), f = fract(x); float d = 8.0, id = 0.0;
        for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
          vec2 g = vec2(float(i), float(j)), h = h2(n + g);
          vec2 r = g + 0.5 + 0.35 * sin(time * 0.3 + 6.2831 * h) - f;
          float e = dot(r, r);
          if (e < d) { d = e; id = h.x; }
        }
        return vec2(sqrt(d), id);
      }
      void main() {
        vec2 q = vW.xz * 0.28;
        q += 0.3 * vec2(sin(q.y * 1.7 + time * 0.35), sin(q.x * 1.3 - time * 0.3)); // slow churn
        vec2 c = cell(q);
        float r = 0.16 + 0.12 * c.y; // each plate its own size: about a quarter of the surface is crust
        float plate = 1.0 - smoothstep(r - 0.015, r + 0.015, c.x);
        float rim = smoothstep(r - 0.1, r - 0.02, c.x) * plate;
        float flow = sin(q.x * 5.0 + q.y * 3.5 - time * 1.4 + sin(q.y * 2.0) * 1.5);
        float streak = smoothstep(0.72, 0.8, flow); // toon-hard yellow streaks
        float pulse = 0.85 + 0.15 * sin(time * 2.2 + c.y * 6.2831);
        // Authored in display (sRGB) colour, converted to linear for the renderer.
        vec3 molten = mix(vec3(0.97, 0.33, 0.04), vec3(1.0, 0.8, 0.25), streak) * pulse;
        vec3 crust = mix(vec3(0.32, 0.11, 0.07), vec3(0.42, 0.15, 0.08), c.y);
        vec3 col = mix(molten, crust, plate);
        col = mix(col, vec3(1.0, 0.42, 0.06), rim * 0.85);
        gl_FragColor = vec4(pow(col, vec3(2.2)), 1.0);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

function seaMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    fog: true, transparent: true, depthWrite: false,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { time: { value: 0 }, flatSea: { value: 0 } }]),
    vertexShader: `
      #include <fog_pars_vertex>
      varying vec3 vW;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz;
        vec4 mvPosition = viewMatrix * w;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      #include <common>
      #include <fog_pars_fragment>
      uniform float time; uniform float flatSea; varying vec3 vW;
      void main() {
        vec2 p = vW.xz;
        float w1 = sin(p.x * 0.09 + p.y * 0.04 + time * 1.1) + sin(p.x * 0.05 - p.y * 0.08 - time * 0.8);
        float band = smoothstep(1.25, 1.45, w1);
        float glint = step(0.985, fract(sin(dot(floor(p * 0.5), vec2(12.9898, 78.233))) * 43758.5453)) * (0.5 + 0.5 * sin(time * 3.0 + p.x));
        vec3 deep = vec3(0.03, 0.27, 0.45), light = vec3(0.12, 0.52, 0.62);
        vec3 col = mix(deep, light, 0.35 + 0.25 * sin(p.x * 0.02 + p.y * 0.015));
        col = mix(col, vec3(0.78, 0.9, 0.95), (band * 0.35 + glint * 0.5) * (1.0 - flatSea));
        gl_FragColor = vec4(col, 0.82);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`,
  });
}

/** A lateral offset or height: fixed, or varying with lap distance s. */
type Lat = number | ((s: number) => number);
const val = (l: Lat, s: number) => (typeof l === 'number' ? l : l(s));
/** range: only between these lap distances (a branch); otherwise the whole closed loop. */
type Strip = { from: Lat; to: Lat; dy0: Lat; dy1?: Lat; uvScale?: number; uMetres?: boolean; range?: [number, number] };

/** A ribbon along the track between two lateral offsets. u runs across (0..1), v along (metres / uvScale). */
function ribbon(track: Track, st: Strip, extra?: (x: number, z: number) => number): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], bl: number[] = [], idx: number[] = [];
  const vScale = st.uvScale ?? 8;
  const at: number[] = [];
  if (st.range) { for (let d = st.range[0]; d < st.range[1]; d += 1) at.push(d); at.push(st.range[1]); }
  else { for (const p of track.samples) at.push(p.s); at.push(track.length); }
  for (const d of at) {
    const p = track.at(d), v = d / vScale, l0 = val(st.from, d), l1 = val(st.to, d);
    for (const [l, dy, u] of [[l0, val(st.dy0, d), 0], [l1, val(st.dy1 ?? st.dy0, d), st.uMetres ? (l1 - l0) / vScale : 1]]) {
      const x = p.x - p.tz * l, z = p.z + p.tx * l;
      pos.push(x, p.y + dy, z); uv.push(u, v);
      if (extra) bl.push(extra(x, z));
    }
  }
  for (let i = 0; i < at.length - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (extra) g.setAttribute('blend', new THREE.Float32BufferAttribute(bl, 1));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** The terrain grid is drawn as TILES x TILES tiles, each culled per view on its own. */
const TILES = 4;

/** The stretches of a lap (length m, rarely a whole number) where open(s) is false, sampled every metre; runs of 1 m or less are dropped. */
export function kerbRuns(length: number, open: (s: number) => boolean): [number, number][] {
  const runs: [number, number][] = [];
  let a = -1;
  for (let s = 0; ; s += 1) {
    const end = s >= length, o = !end && open(s);
    if (!o && !end && a < 0) a = s;
    if ((o || end) && a >= 0) { if (Math.min(s, length) - a > 1) runs.push([a, Math.min(s, length)]); a = -1; }
    if (end) return runs;
  }
}

/** The stretches of [from, to], sampled every metre, where ok(s) holds; runs of 2 m or less are dropped. */
export function runsIn([from, to]: [number, number], ok: (s: number) => boolean): [number, number][] {
  const runs: [number, number][] = [];
  let a = -1;
  for (let s = from; ; s = Math.min(to, s + 1)) {
    const o = ok(s);
    if (o && a < 0) a = s;
    if ((!o || s >= to) && a >= 0) { const z = o ? s : s - 1; if (z - a > 2) runs.push([a, z]); a = -1; }
    if (s >= to) return runs;
  }
}

export function buildGround(track: Track, theme: GroundTheme, kerb: [string, string]): Ground {
  const seaX = theme.liquid ? theme.liquidX : -1e6;
  const group = new THREE.Group();
  // Static strips (verges, kerbs, branch roads, rock faces): gathered per material and merged into one mesh each at the
  // end (one draw per material instead of one per run; they run the whole lap, so they were never culled apart anyway).
  const strips = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const addStrip = (g: THREE.BufferGeometry, m: THREE.Material) => { (strips.get(m) ?? strips.set(m, []).get(m)!).push(g); };
  const hw = track.halfWidth, wall = track.wall, hwAt = (s: number) => track.halfWidthAt(s);
  const VERGE = wall + 3, SKIRT = wall + 6;

  // The ground hugs walled branches at road height; under a no-walls branch it falls away (it's up on a ledge),
  // and over a lava lake it isn't there at all.
  const hugs: Hug[] = [];
  (track.def.branches ?? []).forEach((b, bi) => {
    if (b.lava) return;
    for (let s = b.from * track.length; s <= b.to * track.length; s += 2) {
      const p = track.at(s), at = track.branchAt(bi, s);
      hugs.push({ x: p.x - p.tz * at.o, z: p.z + p.tx * at.o, y: p.y + (b.edge === 'drop' ? Math.max(0, at.dy - LEDGE_DROP) : at.dy), pad: wall - (b.width / 2 + 1.2) - BRANCH_FLAT });
    }
  });

  // Sand by the sea, grass inland.
  const sand = theme.blend;
  function base(x: number, z: number, d: number): number {
    const sx = x - seaX;
    if (sx < 0) return SEA_Y - 0.6 - Math.min(5, -sx * 0.12);           // sea bed
    if (sx < 40) return SEA_Y - 0.6 + sx * 0.05;                         // beach
    const hills = theme.hills * (Math.sin(x * 0.045) * Math.cos(z * 0.038) + 0.6 * Math.sin(x * 0.11 + z * 0.07)) + theme.hills;
    return 0.2 + smooth(40, 70, sx) * hills + Math.min(28, Math.max(0, d - 70) * 0.14); // inland: rolling, rising away from the road
  }
  function height(x: number, z: number): number {
    const { d, y } = nearest(track, x, z, hugs);
    return y - 0.5 + (base(x, z, d) - (y - 0.5)) * smooth(wall + 4, wall + 34, d);
  }
  /** The ground you see: the verge by the road (the terrain sits a little lower, hidden under it), the terrain further out. */
  function surface(x: number, z: number): number {
    const { d, y } = nearest(track, x, z, hugs);
    if (d < VERGE) return y - 0.03;
    const skirt = y - 0.03 - 1.27 * Math.min(1, (d - VERGE) / (SKIRT - VERGE));
    return Math.max(skirt, height(x, z));
  }

  // Terrain grid out to ~400 m beyond the track: 5 m spacing near the track, 20 m further out.
  const box = new THREE.Box3().setFromPoints(track.samples.map((p) => new THREE.Vector3(p.x, 0, p.z)));
  const lines = (lo: number, hi: number) => {
    const v: number[] = [];
    for (let x = lo - 400; x < lo - 60; x += 20) v.push(x);
    for (let x = lo - 60; x < hi + 60; x += 5) v.push(x);
    for (let x = hi + 60; x <= hi + 400; x += 20) v.push(x);
    return v;
  };
  const xs = lines(box.min.x, box.max.x), zs = lines(box.min.z, box.max.z);
  const nx = xs.length - 1, nz = zs.length - 1;
  const pos = new Float32Array((nx + 1) * (nz + 1) * 3), blend = new Float32Array((nx + 1) * (nz + 1));
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const k = j * (nx + 1) + i, x = xs[i], z = zs[j];
    pos.set([x, height(x, z), z], k * 3);
    blend[k] = sand(x, z);
  }
  const idx: number[] = [];
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const tg = new THREE.BufferGeometry();
  tg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  tg.setAttribute('blend', new THREE.BufferAttribute(blend, 1));
  const aoDark = new THREE.BufferAttribute(new Float32Array((nx + 1) * (nz + 1)), 1); // baked dark patches (ao.ts), 0 = none
  tg.setAttribute('aoDark', aoDark);
  tg.setIndex(idx);
  tg.computeVertexNormals(); // on the whole grid, so the tiles meet without seams
  const terrainMat = terrainMaterial(theme);
  // Tiles of the one grid (shared vertex buffers, an index and bounds each), so each view draws only the ground it can see.
  const tile = (n: number) => Array.from({ length: TILES }, (_, t) => [Math.round((t * n) / TILES), Math.round(((t + 1) * n) / TILES)]);
  for (const [j0, j1] of tile(nz)) for (const [i0, i1] of tile(nx)) {
    const ti: number[] = [], box = new THREE.Box3();
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
      const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1;
      ti.push(a, c, b, b, c, d);
      for (const k of [a, d]) box.expandByPoint(new THREE.Vector3(pos[k * 3], pos[k * 3 + 1], pos[k * 3 + 2]));
    }
    const g = new THREE.BufferGeometry();
    for (const name of ['position', 'blend', 'aoDark', 'normal']) g.setAttribute(name, tg.getAttribute(name));
    g.setIndex(ti);
    g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    group.add(new THREE.Mesh(g, terrainMat));
  }

  // Verge and skirt: hug the road out past the walls, then slope down into the terrain.
  for (const side of [-1, 1]) {
    const from = (s: number) => side * (hwAt(s) + 1.1);
    addStrip(ribbon(track, side < 0 ? { from: -VERGE, to: from, dy0: -0.03 } : { from, to: VERGE, dy0: -0.03 }, sand), terrainMat);
    addStrip(ribbon(track, side < 0 ? { from: -SKIRT, to: -VERGE, dy0: -1.3, dy1: -0.03 } : { from: VERGE, to: SKIRT, dy0: -0.03, dy1: -1.3 }, sand), terrainMat);
  }

  // Road: tiled asphalt. Kerbs: red and white, with a raised outer lip.
  const roadMat = toon({ map: TEX.asphalt() });
  group.add(new THREE.Mesh(ribbon(track, { from: (s) => -hwAt(s), to: hwAt, dy0: 0, uvScale: 7, uMetres: true }), roadMat));
  const kerbTex = kerbOf(kerb[0], kerb[1]);
  const kerbMat = toon({ map: kerbTex });
  /** Kerbs both sides of a road whose edges are at centre(s) ± half(s). */
  const kerbs = (centre: Lat, half: Lat, dy: Lat = 0, range?: [number, number], sides = [-1, 1]) => {
    for (const side of sides) {
      const e = (s: number) => val(centre, s) + side * val(half, s), o = (s: number) => e(s) + side * 1.2, h = (k: number) => (s: number) => val(dy, s) + k;
      const g = ribbon(track, side < 0 ? { from: o, to: e, dy0: h(0.07), dy1: h(0.01), uvScale: 4, range } : { from: e, to: o, dy0: h(0.01), dy1: h(0.07), uvScale: 4, range });
      // The kerb texture's stripes run along u: swap so they run across the kerb, repeating along the track.
      const uv = g.attributes.uv as THREE.BufferAttribute;
      for (let i = 0; i < uv.count; i++) { const u = uv.getX(i), v = uv.getY(i); uv.setXY(i, v, side < 0 ? u : 1 - u); }
      addStrip(g, kerbMat);
    }
  };
  // Where a branch's road has spread out over this side's kerb line (in its mouth): no kerb, edge line or studs across it.
  const paved = (s: number, side: number) => branchMouth(track, s, side) && (track.def.branches ?? []).some((b, bi) => {
    const at = track.branchAt(bi, s);
    return Math.sign(b.offset) === side && at.on && Math.abs(at.o) + b.width / 2 > hwAt(s) + 1.2 && Math.abs(at.o) - b.width / 2 < hwAt(s) + 1.2; // its road reaches the kerb line (not grass between)
  });
  // The main road's kerbs, broken there.
  for (const side of [-1, 1]) for (const run of kerbRuns(track.length, (s) => paved(s, side))) kerbs(0, hwAt, 0, run, [side]);

  // Road paint: dashed centre line and a checkered start line (vertex colours, one mesh).
  const paintPos: number[] = [], paintCol: number[] = [], c = new THREE.Color();
  const quad = (s0: number, s1: number, l0: number, l1: number, color: number) => {
    const a = track.at(s0), b = track.at(s1);
    const P = (p: typeof a, l: number) => [p.x - p.tz * l, p.y + 0.025, p.z + p.tx * l];
    paintPos.push(...P(a, l0), ...P(a, l1), ...P(b, l0), ...P(a, l1), ...P(b, l1), ...P(b, l0));
    c.setHex(color);
    for (let q = 0; q < 6; q++) paintCol.push(c.r, c.g, c.b);
  };
  // Centre dashes every 6 m and solid edge lines: they stream past and sell the speed.
  for (let s = 6; s < track.length - 4; s += 6) if (!track.gapAt(s - 2) && !track.gapAt(s + 5)) quad(s, s + 3, -0.16, 0.16, 0xf7f3e8);
  for (let s = 3; s < track.length - 1; s += 1) if (!track.gapAt(s) && !track.gapAt(s + 1)) for (const side of [-1, 1]) if (!paved(s, side) && !paved(s + 1, side)) { const l = side < 0 ? -hwAt(s) + 0.35 : hwAt(s) - 0.55; quad(s, s + 1, l, l + 0.2, 0xe9e4d6); }
  // Hazard stripes along both lips of each pit.
  for (const gp of track.def.gaps ?? []) for (const s0 of [gp.from * track.length - 1.8, gp.to * track.length + 0.3]) {
    for (let k = 0; k < 10; k++) quad(s0, s0 + 1.5, -hw + k * (2 * hw / 10), -hw + (k + 1) * (2 * hw / 10), k % 2 ? 0x1d1b2e : 0xffc61a);
  }
  const cols = 10, cw = (2 * hw) / cols;
  for (let r = 0; r < 3; r++) for (let k = 0; k < cols; k++) quad(r * 1.0, r * 1.0 + 1.0, -hw + k * cw, -hw + (k + 1) * cw, (r + k) % 2 ? 0x1d1b2e : 0xffffff);
  // A sprint's finish line: the same checkers where the run ends.
  const fin = track.def.finish !== undefined ? track.def.finish * track.length : null;
  if (fin !== null) for (let r = 0; r < 3; r++) for (let k = 0; k < cols; k++) quad(fin + r, fin + r + 1, -hw + k * cw, -hw + (k + 1) * cw, (r + k) % 2 ? 0x1d1b2e : 0xffffff);
  const pg = new THREE.BufferGeometry();
  pg.setAttribute('position', new THREE.Float32BufferAttribute(paintPos, 3));
  pg.setAttribute('color', new THREE.Float32BufferAttribute(paintCol, 3));
  pg.computeVertexNormals();
  const paintMesh = new THREE.Mesh(pg, TOON.solid);
  paintMesh.renderOrder = 1;
  group.add(paintMesh);

  // Road studs every 4 m along both edges (amber right, white left): bright dots that rush at you at speed.
  const studAt: [number, number, number, number][] = [];
  for (let s = 2; s < track.length - 2; s += 4) if (!track.gapAt(s)) for (const side of [-1, 1]) if (!paved(s, side)) {
    const p = track.at(s), l = side * (hwAt(s) - 0.12);
    studAt.push([p.x - p.tz * l, p.y + 0.04, p.z + p.tx * l, side]);
  }
  const studs = new THREE.InstancedMesh(new THREE.BoxGeometry(0.22, 0.07, 0.32), new THREE.MeshBasicMaterial(), studAt.length);
  const sm = new THREE.Matrix4(), amber = new THREE.Color(0xffb22e), white = new THREE.Color(0xf4f6ff);
  studAt.forEach(([x, y, z, side], i) => { studs.setMatrixAt(i, sm.makeTranslation(x, y, z)); studs.setColorAt(i, side > 0 ? amber : white); });
  group.add(studs);

  // The liquid: a big plane to the horizon on its side (sea, or a lava lake).
  const sea = seaMaterial(), lava = lavaMaterial();
  sea.uniforms.time = lava.uniforms.time = WORLD_TIME;
  if (theme.liquid) {
    const liquid = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000).rotateX(-Math.PI / 2), theme.liquid === 'sea' ? sea : lava);
    liquid.position.set(seaX + 20 - 3000, SEA_Y, (box.min.z + box.max.z) / 2);
    liquid.renderOrder = 2;
    group.add(liquid);
  }
  if (theme.liquid === 'sea') {
    // The far shallows under the transparent sea: a flat sea floor beyond the terrain grid.
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x0b3f5e }));
    floor.position.set(seaX - 2950 - 200, SEA_Y - 6, (box.min.z + box.max.z) / 2);
    group.add(floor);
  }

  // Zones you can see: glowing boost chevrons, glazed ice, moving conveyor belts, lava across the road.
  const beltTex = TEX.belt().clone();
  beltTex.userData = {};
  const zoneMats = {
    boost: new THREE.MeshBasicMaterial({ map: TEX.chevron(), color: 0xffffff, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), // drawn over the road at any distance
    ice: new THREE.MeshBasicMaterial({ color: 0xbfe8ff, transparent: true, opacity: 0.6, depthWrite: false }),
    belt: new THREE.MeshBasicMaterial({ map: beltTex, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }),
    lava,
  };
  for (const z of track.def.zones ?? []) {
    const [l0, l1] = z.lat ?? (z.kind === 'lava' ? [-track.wall - 1, track.wall + 1] : [-hw, hw]);
    const s0 = z.from * track.length, s1 = (z.to >= z.from ? z.to : z.to + 1) * track.length;
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    const steps = Math.max(1, Math.ceil((s1 - s0) / 1));
    for (let k = 0; k <= steps; k++) {
      const p = track.at(s0 + ((s1 - s0) * k) / steps), v = ((s1 - s0) * k) / steps / (z.kind === 'boost' ? 3 : 2.5);
      for (const [l, u] of [[l0, 0], [l1, (l1 - l0) / 3]]) { pos.push(p.x - p.tz * l, p.y + (z.kind === 'lava' ? 0.02 : 0.035), p.z + p.tx * l); uv.push(u, v); }
    }
    for (let k = 0; k < steps; k++) { const a = k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    const mesh = new THREE.Mesh(g, zoneMats[z.kind]);
    mesh.renderOrder = 1;
    group.add(mesh);
  }

  // Branches: their own road (asphalt, sheet ice on a lake, steel grating over lava), kerbs where they have
  // walls, rock faces under a no-walls ledge, legs under a catwalk, and their pads and ice.
  const branchMat = (m: THREE.Material) => { m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -2; return m; }; // level with the main road at the mouth: draw on top
  const asphalt = branchMat(toon({ map: TEX.asphalt() })), iceRoad = branchMat(toon({ color: 0xcfe6f5 })), grating = branchMat(toon({ color: 0x4d535e }));
  const cliffMat = toon({ color: 0x9c8466 }), capMat = Object.assign(toon({ color: 0x8a7458 }), { side: THREE.DoubleSide }), legs: THREE.Matrix4[] = [];
  (track.def.branches ?? []).forEach((b, bi) => {
    const s0 = b.from * track.length, s1 = b.to * track.length, range: [number, number] = [s0 + 0.01, s1 - 0.01], hb = b.width / 2;
    // The road in pieces around any gaps (holes to jump): the road and its rock faces stop at each lip.
    const pieces: [number, number][] = [];
    let at0 = range[0];
    for (const g of [...(b.gaps ?? [])].sort((p, q) => p.from - q.from)) { pieces.push([at0, s0 + (s1 - s0) * g.from]); at0 = s0 + (s1 - s0) * g.to; }
    pieces.push([at0, range[1]]);
    const o = (s: number) => track.branchAt(bi, s).o, dy = (s: number) => track.branchAt(bi, s).dy;
    const icy = (b.zones ?? []).some((z) => z.kind === 'ice' && z.to - z.from > 0.3);
    // Its road, clipped to outside the main road's (at the mouth they share the main road's surface).
    const lo = (s: number) => (b.offset > 0 ? Math.max(o(s) - hb, hwAt(s)) : o(s) - hb), hi = (s: number) => (b.offset > 0 ? o(s) + hb : Math.min(o(s) + hb, -hwAt(s)));
    for (const range of pieces) addStrip(ribbon(track, { from: lo, to: (s) => Math.max(lo(s), hi(s)), dy0: dy, uvScale: 7, uMetres: true, range }), b.lava ? grating : icy ? iceRoad : asphalt);
    for (const side of [-1, 1]) {
      // Each edge only where it's out past the main road's (the inner one once the divider has started).
      const out = (s: number) => {
        const w = track.wallAt(s), e = o(s) + side * hb;
        if (Math.sign(b.offset) !== side) return Math.sign(b.offset) * (o(s) - Math.sign(b.offset) * (hb + 1.2)) > w;
        return Math.abs(e) > hwAt(s) + 1.2;
      };
      const e = (s: number) => o(s) + side * hb, sh = (s: number) => e(s) + side * 1.2; // road edge; outer edge of its shoulder
      const down = (k: number) => (s: number) => dy(s) - k;
      const strip = (a: (s: number) => number, c: (s: number) => number, top: (s: number) => number, bot: (s: number) => number, ok: (s: number) => boolean, m: THREE.Material) => {
        for (const p of pieces) for (const r of runsIn(p, ok)) addStrip(ribbon(track, side < 0 ? { from: c, to: a, dy0: bot, dy1: top, range: r } : { from: a, to: c, dy0: top, dy1: bot, range: r }), m);
      };
      if (b.edge !== 'drop') { for (const r of runsIn(range, out)) kerbs(o, hb, dy, r, [side]); continue; }
      if (b.lava) { strip(e, (s) => e(s) + side * 0.3, down(0), down(0.6), () => true, toon({ color: 0xffc61a })); continue; }
      // A rock ledge: kerbs where it is low on the grass and its edge holds (the sim's LEDGE_MIN), a rock shoulder where
      // it is a drop, and a rock face under it wherever it stands up off the grass, out past the main road (no slivers at the mouth).
      for (const p of pieces) for (const r of runsIn(p, (s) => out(s) && dy(s) < LEDGE_MIN)) kerbs(o, hb, dy, r, [side]);
      strip(e, sh, down(0), down(0), (s) => out(s) && dy(s) >= LEDGE_MIN, cliffMat);
      strip(sh, (s) => sh(s) + side * 2.5, down(0), down(9), (s) => out(s) && dy(s) > 0.3, cliffMat);
    }
    // Both lips of each hole in a rock ledge: a solid end of rock, so the break reads as a break (not a paper road and loose faces).
    if (b.edge === 'drop' && !b.lava) for (const g of b.gaps ?? []) for (const u of [g.from, g.to]) {
      const s = s0 + (s1 - s0) * u, p = track.at(s), at = track.branchAt(bi, s);
      const v = (l: number, h: number) => [p.x - p.tz * l, p.y + at.dy + h, p.z + p.tx * l];
      const cap = new THREE.BufferGeometry();
      const w = hb + 1.2; // the shoulder too: the faces hang from its outer edge
      cap.setAttribute('position', new THREE.Float32BufferAttribute([...v(at.o - w - 2.5, -9), ...v(at.o - w, 0), ...v(at.o + w, 0), ...v(at.o - w - 2.5, -9), ...v(at.o + w, 0), ...v(at.o + w + 2.5, -9)], 3));
      cap.computeVertexNormals();
      group.add(new THREE.Mesh(cap, capMat));
    }
    if (b.lava) for (let s = s0 + 8; s < s1 - 8; s += 10) {
      const at = track.branchAt(bi, s), p = track.at(s), h = p.y + at.dy - SEA_Y;
      if (at.dy < 0.5 || track.branchGapAt(bi, s)) continue; // no legs standing in a hole
      for (const side of [-1, 1]) {
        const l = at.o + side * (hb - 0.4);
        legs.push(new THREE.Matrix4().compose(new THREE.Vector3(p.x - p.tz * l, SEA_Y + h / 2 - 0.3, p.z + p.tx * l), new THREE.Quaternion(), new THREE.Vector3(1, h, 1)));
      }
    }
    for (const z of b.zones ?? []) {
      if (z.kind === 'ice' && icy) continue; // the whole lake is ice already
      const zr: [number, number] = [s0 + (s1 - s0) * z.from, s0 + (s1 - s0) * z.to];
      const m = new THREE.Mesh(ribbon(track, { from: (s) => o(s) - hb, to: (s) => o(s) + hb, dy0: (s) => dy(s) + 0.035, uvScale: z.kind === 'boost' ? 3 : 2.5, uMetres: true, range: zr }), zoneMats[z.kind]);
      m.renderOrder = 1;
      group.add(m);
    }
  });
  if (legs.length) {
    const im = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.22, 0.28, 1, 6), toon({ color: 0x2f333b }), legs.length);
    legs.forEach((m, i) => im.setMatrixAt(i, m));
    group.add(im);
  }

  // Pits: a pool of lava down in the hole (the road and verges drop into it on their own), with bubbles swelling and popping,
  // a curtain of heat glow rising out of it (so you see it coming over the crest) and embers drifting up.
  const bubbleSpots: THREE.Vector3[] = [], bubbleSize: number[] = [], glowTime = { value: 0 };
  const glowMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, forceSinglePass: true, fog: false,
    uniforms: { time: glowTime },
    vertexShader: 'varying vec2 vUv; varying float vDist; void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vDist = -mv.z; gl_Position = projectionMatrix * mv; }',
    fragmentShader: `uniform float time; varying vec2 vUv; varying float vDist;
      void main() {
        float edge = smoothstep(0.0, 0.12, vUv.x) * smoothstep(1.0, 0.88, vUv.x);
        float flick = 0.75 + 0.25 * sin(time * 3.0 + vUv.x * 18.0) * sin(time * 1.7 - vUv.x * 7.0);
        // Fades out as the camera reaches it: driving through a full-screen additive sheet whited out the view mid-jump.
        float a = pow(1.0 - vUv.y, 1.6) * edge * flick * smoothstep(6.0, 22.0, vDist);
        vec3 c = mix(vec3(1.0, 0.35, 0.05), vec3(1.0, 0.85, 0.45), pow(1.0 - vUv.y, 5.0));
        gl_FragColor = vec4(c * a * 1.2, 1.0);
      }`,
  });
  const emberPos: number[] = [], emberPhase: number[] = [];
  for (const gp of track.def.gaps ?? []) {
    const s0 = gp.from * track.length - 1, s1 = gp.to * track.length + 1, w = wall + 14;
    const floor = track.at((s0 + s1) / 2).y, pos: number[] = [], idx: number[] = [];
    const steps = Math.ceil(s1 - s0);
    for (let k = 0; k <= steps; k++) {
      const p = track.at(s0 + ((s1 - s0) * k) / steps);
      for (const l of [-w, w]) pos.push(p.x - p.tz * l, floor + 2, p.z + p.tx * l);
    }
    for (let k = 0; k < steps; k++) { const a = k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    group.add(new THREE.Mesh(g, lava));
    for (let b = 0; b < 10; b++) {
      const p = track.at(s0 + 2 + ((b * 7.3) % (s1 - s0 - 4))), l = ((b * 5.7) % (2 * wall)) - wall;
      bubbleSpots.push(new THREE.Vector3(p.x - p.tz * l, floor + 2, p.z + p.tx * l)); bubbleSize.push(1);
    }
    for (const f of [0.5]) { // one sheet: three stacked up to a whiteout
      const p = track.at(s0 + (s1 - s0) * f), lipY = track.at(s0 - 2).y;
      const curtain = new THREE.Mesh(new THREE.PlaneGeometry(2 * (wall + 4), lipY - floor + 9), glowMat);
      curtain.position.set(p.x, (floor + 2 + lipY + 9) / 2, p.z);
      curtain.rotation.y = Math.atan2(p.tx, p.tz);
      curtain.renderOrder = 4;
      group.add(curtain);
    }
    for (let e = 0; e < 80; e++) {
      const p = track.at(s0 + ((e * 0.618) % 1) * (s1 - s0)), l = (((e * 0.377) % 1) * 2 - 1) * (wall + 2);
      emberPos.push(p.x - p.tz * l, floor + 2, p.z + p.tx * l);
      emberPhase.push(((e * 0.731) % 1) * 18);
    }
  }
  // Lava beside the road gets the pit's life too (owner, 2026-12-11): bubbles, embers and a low heat glow along the strip.
  for (const z of track.def.zones ?? []) {
    if (z.kind !== 'lava') continue;
    const [l0, l1] = z.lat ?? [-wall - 1, wall + 1];
    const s0 = z.from * track.length, s1 = (z.to >= z.from ? z.to : z.to + 1) * track.length, len = s1 - s0;
    const lm = (l0 + l1) / 2, half = Math.max(0.5, (l1 - l0) / 2 - 1.2);
    const spot = (f: number, u: number) => { const p = track.at(s0 + f * len), l = lm + u * half; return [p.x - p.tz * l, p.y + 0.02, p.z + p.tx * l] as const; };
    for (let b = 0, n = Math.max(2, Math.round(len / 7)); b < n; b++) { bubbleSpots.push(new THREE.Vector3(...spot((b + 0.5) / n, ((b * 0.618) % 1) * 2 - 1))); bubbleSize.push(0.45); } // a narrow strip: smaller bubbles
    for (let e = 0, n = Math.round(len * (l1 - l0) * 0.16); e < n; e++) {
      emberPos.push(...spot((e * 0.618) % 1, ((e * 0.377) % 1) * 2 - 1));
      emberPhase.push(((e * 0.731) % 1) * 18);
    }
    const pos: number[] = [], uv: number[] = [], idx: number[] = [], steps = Math.max(1, Math.ceil(len / 2)), H = 5;
    for (let k = 0; k <= steps; k++) {
      const p = track.at(s0 + (len * k) / steps);
      for (const [y, v] of [[0, 0], [H, 1]]) { pos.push(p.x - p.tz * lm, p.y + y, p.z + p.tx * lm); uv.push(k / steps, v); }
    }
    for (let k = 0; k < steps; k++) { const a = k * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    const sheet = new THREE.Mesh(g, glowMat);
    sheet.renderOrder = 4;
    group.add(sheet);
  }
  if (emberPos.length) {
    const eg = new THREE.BufferGeometry();
    eg.setAttribute('position', new THREE.Float32BufferAttribute(emberPos, 3));
    eg.setAttribute('phase', new THREE.Float32BufferAttribute(emberPhase, 1));
    const embers = new THREE.Points(eg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, uniforms: { time: glowTime },
      vertexShader: `uniform float time; attribute float phase; varying float vA;
        void main() {
          vec3 p = position; float h = mod(phase + time * 2.2, 18.0); // rise from the lava and start again
          p.y += h; p.x += sin(time + position.z) * 0.6; vA = 1.0 - h / 18.0;
          vec4 mv = modelViewMatrix * vec4(p, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = clamp(120.0 / -mv.z, 1.5, 6.0);
        }`,
      fragmentShader: 'varying float vA; void main() { float d = length(gl_PointCoord - 0.5); if (d > 0.5) discard; gl_FragColor = vec4(vec3(1.0, 0.6, 0.2) * vA * 1.4, 1.0); }',
    }));
    embers.frustumCulled = false;
    group.add(embers);
  }
  const bubbles = bubbleSpots.length ? new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffb347 }), bubbleSpots.length) : null;
  if (bubbles) { bubbles.frustumCulled = false; group.add(bubbles); }
  const bm = new THREE.Object3D();
  for (const [m, gs] of strips) { group.add(new THREE.Mesh(gs.length > 1 ? mergeGeometries(gs) : gs[0], m)); if (gs.length > 1) for (const g of gs) g.dispose(); }

  return {
    group, height, surface, sand,
    /** Darken the terrain in a soft circle (radius r, m) under a big prop, by up to k: the baked ground patch (ao.ts). */
    shadeUnder(x: number, z: number, r: number, k: number) {
      const a = aoDark.array as Float32Array;
      for (let j = 0; j <= nz; j++) {
        if (Math.abs(zs[j] - z) > r) continue;
        for (let i = 0; i <= nx; i++) {
          const d = Math.hypot(xs[i] - x, zs[j] - z);
          if (d >= r) continue;
          const t = Math.min(1, Math.max(0, (r - d) / (r * 0.6)));
          a[j * (nx + 1) + i] = Math.max(a[j * (nx + 1) + i], k * t * t * (3 - 2 * t));
        }
      }
      aoDark.needsUpdate = true;
    },
    update(time: number) {
      glowTime.value = time;
      bubbleSpots.forEach((sp, i) => {
        const a = (time * 0.6 + i * 0.37) % 1; // each swells for a while, then pops and starts again
        bm.position.copy(sp);
        const r = (0.2 + a * 1.4) * bubbleSize[i];
        bm.scale.set(r, r * (a > 0.92 ? 0.2 : 0.8), r);
        bm.updateMatrix();
        bubbles!.setMatrixAt(i, bm.matrix);
      });
      if (bubbles) bubbles.instanceMatrix.needsUpdate = true;
      sea.uniforms.flatSea.value = LOOK.flatSea ? 1 : 0;
      beltTex.offset.y = -time * 1.6; // belts run along the track
    },
  };
}

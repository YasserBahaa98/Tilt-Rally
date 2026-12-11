// The final-lap finale: each course changes once when the leader starts the last lap (owner pick, 2026-12-11).
// Render only: nothing here touches the race. Coast: a storm. Battery: a blackout (neon stays lit).
// Snowglobe: shaken into a blizzard. Gearworks: the volcano erupts, lava bombs land just off the road.
// Spec: design/quick-specs/finale-awards-phone-engine-2026-12-11.md.
import * as THREE from 'three';
import { makeRng } from '../../sim/rng.ts';
import type { Race } from '../../sim/race.ts';
import type { Track } from '../../sim/track.ts';

/** How each course looks at full finale: multipliers on its lights and fog, and colours to ease to. */
interface Look { fog?: number; fogK: number; hemiK: number; sunK: number; sky?: [number, number, number]; hemiSky?: number; windowsK?: number }
const LOOKS: Record<string, Look> = {
  coast: { fog: 0x56616e, fogK: 2.4, hemiK: 0.45, sunK: 0.2, sky: [0x1e2631, 0x434c58, 0x6b7581] },
  battery: { fog: 0x120c26, fogK: 1.2, hemiK: 0.35, sunK: 0.3, windowsK: 0.08 }, // the windows go out, the neon stays
  snowglobe: { fog: 0xdfe6ef, fogK: 1.9, hemiK: 0.9, sunK: 0.6, sky: [0x9fb4cc, 0xd4dde8, 0xdfe6ef] },
  gearworks: { fog: 0x8a2a18, fogK: 1.2, hemiK: 1, sunK: 1.1, sky: [0x3a0a10, 0xa02a18, 0xff7030], hemiSky: 0xff9a70 },
};
const EASE_S = 2; // seconds to come in
/** Lava bombs: one every BOMB_EVERY s, flying BOMB_FLY s, landing 1.5-5.5 m past the wall, 15-35 m past where a kart will be. */
const BOMB_EVERY = 0.45, BOMB_FLY = 1.4, BOMB_GLOW = 0.9, TRAIL = 4;

/** True from the moment the leader starts the final lap until the race is put away. */
export const finaleOn = (race: Race | null) => !!race && race.laps > 1 && race.phase !== 'countdown' && race.racers.some((r) => r.lap >= race.laps - 1);

/** Lava bombs off the road edge: where one lands for a kart at s going `speed` m/s (side ±1, u and v in 0-1 from the rng):
 *  15-35 m past where the kart will be when it lands, so it lands in view. */
export function bombSpot(track: Track, s: number, speed: number, side: number, u: number, v: number) {
  const at = s + Math.max(0, speed) * BOMB_FLY + 15 + u * 20;
  const p = track.at(((at % track.length) + track.length) % track.length);
  const lat = side * (track.wallAt(p.s) + 1.5 + v * 4);
  return { x: p.x - p.tz * lat, y: p.y, z: p.z + p.tx * lat, lateral: lat, s: p.s };
}

export function buildFinale(track: Track, root: THREE.Group, scene: THREE.Scene, id: string, quality: 'low' | 'high',
  lights: { hemi: THREE.HemisphereLight; sun: THREE.DirectionalLight }, dome: THREE.ShaderMaterial | null, windows: THREE.MeshToonMaterial | null = null) {
  const look = LOOKS[id];
  if (!look) return { update() {} };
  const fog = scene.fog as THREE.FogExp2;
  const base = {
    fog: fog.color.clone(), density: fog.density, bg: (scene.background as THREE.Color).clone(),
    windows: windows?.emissiveIntensity ?? 1, hemi: lights.hemi.intensity, hemiSky: lights.hemi.color.clone(), sun: lights.sun.intensity,
    sky: dome ? (['top', 'mid', 'low'] as const).map((k) => (dome.uniforms[k].value as THREE.Color).clone()) : null,
  };
  const to = {
    fog: new THREE.Color(look.fog ?? base.fog), sky: look.sky?.map((c) => new THREE.Color(c)) ?? null,
    hemiSky: new THREE.Color(look.hemiSky ?? base.hemiSky),
  };
  let f = 0, last = -1;
  const apply = () => {
    fog.color.copy(base.fog).lerp(to.fog, f);
    fog.density = base.density * (1 + (look.fogK - 1) * f);
    (scene.background as THREE.Color).copy(base.bg).lerp(to.fog, f);
    lights.hemi.intensity = base.hemi * (1 + (look.hemiK - 1) * f);
    lights.hemi.color.copy(base.hemiSky).lerp(to.hemiSky, f);
    lights.sun.intensity = base.sun * (1 + (look.sunK - 1) * f);
    if (windows && look.windowsK !== undefined) windows.emissiveIntensity = base.windows * (1 + (look.windowsK - 1) * f);
    if (dome && base.sky && to.sky) (['top', 'mid', 'low'] as const).forEach((k, i) => (dome.uniforms[k].value as THREE.Color).copy(base.sky![i]).lerp(to.sky![i], f));
  };

  // Snowglobe: a second, faster snowfall near the road, fading in.
  let blizzard: THREE.ShaderMaterial | null = null;
  if (id === 'snowglobe') {
    const rnd = makeRng(91), N = quality === 'high' ? 4000 : 1500, pos = new Float32Array(N * 3);
    const box = new THREE.Box3().setFromPoints(track.samples.map((p) => new THREE.Vector3(p.x, 0, p.z)));
    const c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    for (let i = 0; i < N; i++) pos.set([c.x + (rnd() - 0.5) * (size.x + 60), rnd() * 60, c.z + (rnd() - 0.5) * (size.z + 60)], i * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    blizzard = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: true,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { time: { value: 0 }, amount: { value: 0 } }]),
      vertexShader: `
        #include <fog_pars_vertex>
        uniform float time;
        void main() {
          vec3 p = position;
          p.y = mod(p.y - time * 9.0, 60.0) - 3.0;
          p.x += sin(time * 1.9 + position.z * 0.07) * 4.0 + time * 6.0 - 60.0 * floor((time * 6.0) / 60.0);
          vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          gl_PointSize = clamp(300.0 / -mvPosition.z, 1.5, 10.0);
          #include <fog_vertex>
        }`,
      fragmentShader: `
        #include <common>
        #include <fog_pars_fragment>
        uniform float amount;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          if (d > 0.5 || amount <= 0.0) discard;
          gl_FragColor = vec4(1.0, 1.0, 1.0, smoothstep(0.5, 0.15, d) * 0.85 * amount);
          #include <fog_fragment>
        }`,
    });
    const pts = new THREE.Points(g, blizzard);
    pts.frustumCulled = false;
    root.add(pts);
  }

  // Gearworks: lava bombs from the sky, each with a dark mark that grows where it will land, then a glow.
  let bombs: { mesh: THREE.InstancedMesh; marks: THREE.InstancedMesh; glows: THREE.InstancedMesh; live: { x: number; y: number; z: number; t0: number; sx: number; sz: number }[]; next: number; who: number } | null = null;
  const rnd = makeRng(53);
  if (id === 'gearworks') {
    const n = quality === 'high' ? 10 : 6;
    const mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(2, 1), new THREE.MeshBasicMaterial({ fog: false, toneMapped: false }), n * TRAIL);
    mesh.setColorAt(0, new THREE.Color()); // per blob: a hot head, cooler trail
    const disc = new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2);
    const marks = new THREE.InstancedMesh(disc, new THREE.MeshBasicMaterial({ color: 0x1a0d0a, transparent: true, opacity: 0.6, depthWrite: false }), n);
    const glows = new THREE.InstancedMesh(disc, new THREE.MeshBasicMaterial({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), n);
    glows.setColorAt(0, new THREE.Color()); // makes the colour buffer (it fades to black: nothing, added)
    for (const m of [mesh, marks, glows]) { m.count = 0; m.frustumCulled = false; root.add(m); }
    bombs = { mesh, marks, glows, live: [], next: 0, who: 0 };
  }
  const tmp = new THREE.Object3D(), col = new THREE.Color(), GLOW = new THREE.Color(0xff7a1a), HOT = new THREE.Color(0xffb347), EMBER = new THREE.Color(0xe8441a);

  return {
    update(race: Race | null, time: number) {
      const dt = last < 0 ? 0 : Math.min(0.1, Math.max(0, time - last));
      last = time;
      const on = finaleOn(race);
      const nf = on ? Math.min(1, f + dt / EASE_S) : 0; // off: back at once (a new race, a menu)
      if (nf !== f) { f = nf; apply(); }
      if (blizzard) { blizzard.uniforms.time.value = time; blizzard.uniforms.amount.value = f; }
      if (!bombs) return;
      const b = bombs;
      if (on && race && f > 0.5 && time >= b.next) {
        b.next = time + BOMB_EVERY;
        const r = race.racers[b.who++ % race.racers.length];
        const spot = bombSpot(track, r.k.s, r.k.speed, rnd() < 0.5 ? -1 : 1, rnd(), rnd());
        if (b.live.length * TRAIL >= b.mesh.instanceMatrix.count) b.live.shift();
        b.live.push({ x: spot.x, y: spot.y, z: spot.z, t0: time, sx: (rnd() - 0.5) * 90, sz: (rnd() - 0.5) * 90 });
      }
      if (!on) b.live.length = 0;
      b.live = b.live.filter((x) => time - x.t0 < BOMB_FLY + BOMB_GLOW);
      let n = 0, m = 0, k = 0;
      for (const x of b.live) {
        const u = (time - x.t0) / BOMB_FLY;
        if (u < 1) {
          for (let j = 0; j < TRAIL; j++) { // the head, then smaller, redder blobs behind it
            const w = Math.max(0, u - j * 0.06);
            tmp.position.set(x.x + x.sx * (1 - w), x.y + 45 * (1 - w * w), x.z + x.sz * (1 - w));
            tmp.scale.setScalar(1 - j * 0.22); tmp.updateMatrix(); b.mesh.setMatrixAt(n, tmp.matrix);
            b.mesh.setColorAt(n++, col.copy(j ? EMBER : HOT));
          }
          tmp.position.set(x.x, x.y + 0.15, x.z); tmp.scale.setScalar(0.6 + 2.6 * u); tmp.updateMatrix();
          b.marks.setMatrixAt(m++, tmp.matrix);
        } else {
          const g = (u - 1) * BOMB_FLY / BOMB_GLOW;
          tmp.position.set(x.x, x.y + 0.18, x.z); tmp.scale.setScalar(3.2 + 3 * g); tmp.updateMatrix();
          b.glows.setMatrixAt(k, tmp.matrix); b.glows.setColorAt(k++, col.copy(GLOW).multiplyScalar(1 - g));
        }
      }
      b.mesh.count = n; b.marks.count = m; b.glows.count = k;
      for (const x of [b.mesh, b.marks, b.glows]) x.instanceMatrix.needsUpdate = true;
      for (const x of [b.mesh, b.glows]) if (x.instanceColor) x.instanceColor.needsUpdate = true;
    },
  };
}

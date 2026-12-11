// Effects: star-shaped drift sparks (colour = mini-turbo tier), boost flames with a glow, dust
// off-road, puffs on landing, stars circling a hit driver, confetti at the finish, and the item
// shots on the track. Particles are camera-facing sprites in two fixed pools (glowing and plain),
// emitted once per sim tick so the amount doesn't depend on the screen's refresh rate.
import * as THREE from 'three';
import { DRAFT_ON, DT, driftTier, type KartState } from '../sim/kart.ts';
import { EMP_RADIUS } from '../sim/items.ts';
import type { Race, RaceEvent } from '../sim/race.ts';
import { exhaustsFor, kartOffset } from './models/kart.ts';
import { LOOK, TOON, instancedMaterial } from './style.ts';
import { merge, paint } from './geo.ts';
import { shared } from './dispose.ts';

export const TIER_COLORS = [0xfff6d8, 0x4cc9f0, 0xff9f1c, 0xd77dff];
/** Scraping a wall at speed: orange sparks off the side touching it (per tick), and the pickup pop's colour. */
const SCRAPE_SPEED = 10, SCRAPE_SPARKS = 2, PICKUP_POP = 0x5ff2ff;
/** Drift sparks escalate by tier: per side per tick, and size. */
const SPARKS = [1, 1, 2, 3], SPARK_SIZE = [0.35, 0.5, 0.65, 0.8];
const FLAME = 0xffb347, ORB = 0xff3db8, ORB_GLOW = 0xff5fd0; // flames from starts, tricks, pads and Nitro; a Bounce Orb is hostile pink, unlike the cyan capsules
const SHAPE = { soft: 0, star: 1, square: 2 } as const;
const SMOKE = 0x8a8796, DUST = 0xdedbe6, SAND = 0xe8cf98, HOT = 0xfff3c4, EMBER = 0xff7a1a;
/** Lava embers: chance per kart per tick to try a spot 4-34 m ahead, kept if that spot is lava. */
const EMBER_TRY = 0.5;
type Shape = (typeof SHAPE)[keyof typeof SHAPE];

/** Sprite atlas: soft blob, five-point star, square (for confetti), 64 px each. */
function atlas(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 192; c.height = 64;
  const g = c.getContext('2d')!;
  const soft = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  soft.addColorStop(0, '#ffffffff'); soft.addColorStop(0.5, '#ffffff99'); soft.addColorStop(1, '#ffffff00');
  g.fillStyle = soft; g.fillRect(0, 0, 64, 64);
  const glow = g.createRadialGradient(96, 32, 0, 96, 32, 32);
  glow.addColorStop(0, '#ffffff88'); glow.addColorStop(1, '#ffffff00');
  g.fillStyle = glow; g.fillRect(64, 0, 64, 64);
  g.beginPath();
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 9 : 26; g.lineTo(96 + Math.cos(a) * r, 32 + Math.sin(a) * r); }
  g.closePath(); g.fillStyle = '#ffffff'; g.fill();
  g.fillRect(128 + 14, 14, 36, 36);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return shared(t);
}
let atlasTex: THREE.CanvasTexture | null = null;

/** A pool of camera-facing sprites drawn in one call. */
class Sprites {
  readonly mesh: THREE.Mesh;
  private n = 0;
  private max: number;
  private pos: Float32Array; private col: Float32Array; private data: Float32Array; // data: size, rotation, shape, alpha
  private aPos: THREE.InstancedBufferAttribute; private aCol: THREE.InstancedBufferAttribute; private aData: THREE.InstancedBufferAttribute;

  constructor(max: number, tex: THREE.Texture, additive: boolean) {
    this.max = max;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.pos = new Float32Array(max * 3); this.col = new Float32Array(max * 3); this.data = new Float32Array(max * 4);
    this.aPos = new THREE.InstancedBufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.InstancedBufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage);
    this.aData = new THREE.InstancedBufferAttribute(this.data, 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('offset', this.aPos); g.setAttribute('tint', this.aCol); g.setAttribute('data', this.aData);
    g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, fog: true,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { map: { value: null } }]),
      vertexShader: `
        #include <fog_pars_vertex>
        attribute vec3 offset; attribute vec3 tint; attribute vec4 data;
        varying vec3 vTint; varying vec2 vUv; varying float vAlpha;
        void main() {
          float c = cos(data.y), s = sin(data.y);
          vec2 p = mat2(c, s, -s, c) * position.xy * data.x;
          vec4 mvPosition = viewMatrix * vec4(offset, 1.0);
          mvPosition.xy += p;
          gl_Position = projectionMatrix * mvPosition;
          vUv = vec2((position.x + 0.5 + data.z) / 3.0, position.y + 0.5);
          vTint = tint; vAlpha = data.w;
          #include <fog_vertex>
        }`,
      fragmentShader: `
        #include <common>
        #include <fog_pars_fragment>
        uniform sampler2D map; varying vec3 vTint; varying vec2 vUv; varying float vAlpha;
        void main() {
          vec4 t = texture2D(map, vUv);
          gl_FragColor = vec4(vTint * t.rgb, t.a * vAlpha);
          if (gl_FragColor.a < 0.01) discard;
          #include <colorspace_fragment>
          #include <fog_fragment>
        }`,
    });
    m.uniforms.map.value = tex;
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
  }

  begin() { this.n = 0; }
  add(x: number, y: number, z: number, size: number, rot: number, shape: Shape, color: THREE.Color, alpha: number) {
    if (this.n >= this.max) return;
    const i = this.n++;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.col[i * 3] = color.r; this.col[i * 3 + 1] = color.g; this.col[i * 3 + 2] = color.b;
    this.data[i * 4] = size; this.data[i * 4 + 1] = rot; this.data[i * 4 + 2] = shape; this.data[i * 4 + 3] = alpha;
  }
  end() {
    (this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = this.n;
    for (const a of [this.aPos, this.aCol, this.aData]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; }
  }
}

interface Part { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; size: number; grow: number; color: number; shape: Shape; glow: boolean; spin: number; drag: number; grav: number }
const MAX_PARTS = 900;
// Signature looks (J8): tyre marks while drifting and a boost trail, both in the player's colour.
const MARKS_PER_KART = 240, MARK_STEP = 0.8, MARK_WIDTH = 0.28, MARK_TINT = 0.35; // segments; m between them; m; share of road grey mixed in
const EMP_RING = 0.6, EMP_RINGS = 4, EMP_COLOR = 0xc77dff; // seconds the blast ring takes to reach EMP_RADIUS; pool size
const HIDDEN = new THREE.Matrix4().makeScale(0, 0, 0);
const ROAD_GREY = 0x2a2838, TRAIL_LIFE = 0.3, TRAIL_SIZE = 0.45; // v2.3: a thin streak, not a glow column filling the chase view

/** colors: each kart's player colour (drift marks, boost trail). */
export function buildFx(scene: THREE.Object3D, kartCount: number, colors: number[] = []) {
  const tex = (atlasTex ??= atlas()); // made once, reused by every race
  const glow = new Sprites(MAX_PARTS + 64, tex, true), plain = new Sprites(MAX_PARTS, tex, false);
  scene.add(glow.mesh, plain.mesh);

  // A fixed pool reused round-robin: no allocations per particle, so no garbage-collection hitches.
  const parts: Part[] = Array.from({ length: MAX_PARTS }, () => ({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, size: 1, grow: 0, color: 0, shape: 0, glow: false, spin: 0, drag: 0, grav: 0 }));
  let next = 0;
  function emit(x: number, y: number, z: number, vx: number, vy: number, vz: number, o: { color: number; life: number; size: number; shape: Shape; glow: boolean; grow?: number; drag?: number; grav?: number }) {
    if (LOOK.particles < 1 && Math.random() > LOOK.particles) return; // the governor's first cut
    const q = parts[next];
    next = (next + 1) % MAX_PARTS;
    q.x = x; q.y = y; q.z = z; q.vx = vx; q.vy = vy; q.vz = vz; q.life = q.max = o.life; q.size = o.size; q.color = o.color;
    q.shape = o.shape; q.glow = o.glow; q.grow = o.grow ?? 0; q.drag = o.drag ?? 0; q.grav = o.grav ?? 9; q.spin = (Math.random() - 0.5) * 12;
  }

  // Boost flames: a cone of hot colour per exhaust with a paler core (instanced), plus glow sprites.
  const flameGeo = new THREE.ConeGeometry(0.2, 1.1, 10, 1, true).rotateX(-Math.PI / 2).translate(0, 0, -0.55);
  const flames = new THREE.InstancedMesh(flameGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }), kartCount * 2);
  const cores = new THREE.InstancedMesh(flameGeo, new THREE.MeshBasicMaterial({ color: 0xfff3c4, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false }), kartCount * 2);
  // Shots: glowing orbs, and toon mines with a blinking light.
  const orbs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.55, 2), new THREE.MeshBasicMaterial({ color: ORB }), 32);
  // A mine: a wider dome with a beacon pole, so it reads from about 40 m (the light sits on top of the pole).
  const MINE_POLE = 1.4;
  const mines = new THREE.InstancedMesh(merge([
    paint(new THREE.SphereGeometry(0.85, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), 0x3a3550),
    paint(new THREE.CylinderGeometry(0.06, 0.08, MINE_POLE, 6).translate(0, MINE_POLE / 2, 0), 0x2a2b36),
  ]), instancedMaterial(TOON.solid), 32);
  const mineLights = new THREE.InstancedMesh(new THREE.SphereGeometry(0.17, 8, 6), new THREE.MeshBasicMaterial(), 32);
  mineLights.setColorAt(0, new THREE.Color(0x888888)); // the colour buffer from the start: added later it is a new shader, compiled mid-race
  // Homing drone: a little orange propeller bot with a screen face.
  const droneGeo = merge([
    paint(new THREE.CapsuleGeometry(0.32, 0.35, 4, 10).rotateZ(Math.PI / 2), 0xff9f1c),
    paint(new THREE.CylinderGeometry(0.06, 0.06, 0.4, 6).translate(0, 0.35, 0), 0x2a2b36),
    paint(new THREE.CylinderGeometry(0.55, 0.55, 0.04, 16).translate(0, 0.56, 0), 0xe6ecf5),
    paint(new THREE.BoxGeometry(0.4, 0.18, 0.05).translate(0, 0.02, 0.31), 0x12202f),
  ]);
  const drones = new THREE.InstancedMesh(droneGeo, instancedMaterial(TOON.solid), 16);
  // Slipstream: thin white wind lines streaming past a kart that's tucked in behind another.
  const WIND = 8;
  const winds = new THREE.InstancedMesh(new THREE.BoxGeometry(0.035, 0.035, 1.6), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false }), kartCount * WIND);
  flames.name = 'boost-flames';
  for (const m of [flames, cores, orbs, mines, mineLights, drones, winds]) { m.frustumCulled = false; m.count = 0; }
  scene.add(flames, cores, orbs, mines, mineLights, drones, winds);

  // Drift marks: one ring of flat strips shared by every kart (one draw call); the oldest is reused first.
  const markGeo = new THREE.PlaneGeometry(MARK_WIDTH, 1).rotateX(-Math.PI / 2);
  const marks = new THREE.InstancedMesh(markGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), MARKS_PER_KART * kartCount);
  marks.name = 'drift-marks';
  marks.frustumCulled = false; marks.count = 0;
  for (let n = 0; n < marks.instanceMatrix.count; n++) marks.setColorAt(n, new THREE.Color(0xffffff)); // the colour buffer from the start (no new shader mid-race)
  scene.add(marks);

  // EMP blast: a flat purple ring on the ground that grows from 1 m to EMP_RADIUS and fades, centred on the user's kart all the way (v2.3). A small pool, reused (no per-use allocation).
  const ringGeo = new THREE.RingGeometry(0.75, 1, 64).rotateX(-Math.PI / 2);
  const rings = Array.from({ length: EMP_RINGS }, () => {
    const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: EMP_COLOR, transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true }));
    m.visible = false;
    scene.add(m);
    return { m, age: EMP_RING, i: 0 }; // i: the racer it follows
  });
  let nextRing = 0;
  const markColor = Array.from({ length: kartCount }, (_, i) => new THREE.Color(colors[i] ?? 0xffffff).lerp(new THREE.Color(ROAD_GREY), MARK_TINT));
  const anchor: ({ x: number; y: number; z: number }[] | null)[] = []; // per kart: each rear wheel's last mark end, null when the line is broken
  let markNext = 0;
  function layMarks(i: number, k: KartState, fx: number, fz: number, rx: number, rz: number) {
    const wheels = [-1, 1].map((side) => ({ x: k.x - fx * 0.8 + rx * side * 0.7, y: k.y, z: k.z - fz * 0.8 + rz * side * 0.7 }));
    const last = anchor[i];
    if (!last) { anchor[i] = wheels; return; } // a new line starts here
    if (Math.hypot(wheels[0].x - last[0].x, wheels[0].z - last[0].z) < MARK_STEP) return;
    wheels.forEach((w, n) => {
      const a = last[n], dx = w.x - a.x, dy = w.y - a.y, dz = w.z - a.z, flat = Math.hypot(dx, dz);
      // Between its two ends and pitched with the road, so it lies on a slope instead of cutting through it.
      tmp.position.set((w.x + a.x) / 2, (w.y + a.y) / 2 + 0.05, (w.z + a.z) / 2);
      tmp.rotation.set(-Math.atan2(dy, flat), Math.atan2(dx, dz), 0, 'YXZ');
      tmp.scale.set(1, 1, Math.hypot(flat, dy));
      tmp.updateMatrix();
      const at = markNext++ % marks.instanceMatrix.count;
      marks.setMatrixAt(at, tmp.matrix);
      marks.setColorAt(at, markColor[i]);
    });
    tmp.rotation.order = 'XYZ'; // tmp is shared: leave it as the other effects expect
    marks.count = Math.min(markNext, marks.instanceMatrix.count);
    marks.instanceMatrix.needsUpdate = true; marks.instanceColor!.needsUpdate = true;
    anchor[i] = wheels;
  }

  // Flames take the colour of what fired them (a drift tier's, else orange); set from the start so it isn't a new shader mid-race.
  const flameColor: number[] = Array.from({ length: kartCount }, () => FLAME);
  for (let n = 0; n < kartCount * 2; n++) flames.setColorAt(n, new THREE.Color(FLAME));
  const lastTier: number[] = [];
  const tmp = new THREE.Object3D(), col = new THREE.Color(), red = new THREE.Color(0xff2a2a), dim = new THREE.Color(0x551111), grey = new THREE.Color(0x888888);
  const CONFETTI = [0xe63946, 0x2a9df4, 0x2bb673, 0xf4b400, 0x9b5de5, 0xff5fa2, 0xffffff];
  let lastTick = -1;
  const wasAir: boolean[] = [];

  /** Particles for one sim tick of one kart. */
  function emitKart(race: Race, i: number) {
    const r = race.racers[i], k = r.k;
    const fx = Math.sin(k.heading), fz = Math.cos(k.heading), rx = -fz, rz = fx;
    if (k.walled && Math.abs(k.speed) > SCRAPE_SPEED) {
      // lateral + is right of travel, so the wall is on the side the kart has been pushed to.
      const c = race.track.lanes(k.s).find((l) => l.route === k.route)?.centre ?? 0;
      const side = Math.sign(k.lateral - c) || 1, wx = k.x + rx * side * 0.9, wz = k.z + rz * side * 0.9;
      for (let n = 0; n < SCRAPE_SPARKS; n++)
        emit(wx, k.y + 0.4, wz, -fx * k.speed * 0.25 + rx * side * 2 + (Math.random() - 0.5) * 3, 2 + Math.random() * 3, -fz * k.speed * 0.25 + rz * side * 2 + (Math.random() - 0.5) * 3,
          { color: Math.random() < 0.5 ? 0xffb347 : 0xfff3c4, life: 0.35, size: 0.22, shape: SHAPE.star, glow: true, grav: 14, drag: 1 });
    }
    if (k.driftDir !== 0 && !k.air) {
      const tier = driftTier(k.driftCharge);
      for (const side of [-1, 1]) {
        const wx = k.x - fx * 0.8 + rx * side * 0.7, wz = k.z - fz * 0.8 + rz * side * 0.7, out = -k.driftDir;
        for (let n = 0; n < SPARKS[tier]; n++)
          emit(wx, k.y + 0.15, wz, rx * out * 3 + (Math.random() - 0.5) * 2 - fx * 3, 2 + Math.random() * 2.5, rz * out * 3 + (Math.random() - 0.5) * 2 - fz * 3,
            { color: TIER_COLORS[tier], life: 0.25 + Math.random() * 0.2, size: SPARK_SIZE[tier], shape: SHAPE.star, glow: true, grav: 12 });
        if (tier > 0) // a white-hot core flicking out fast, and (tier 2+) a tiny ember that drops and bounces off
          emit(wx, k.y + 0.12, wz, rx * out * 5 - fx * 5 + (Math.random() - 0.5) * 2, 1.5 + Math.random() * 2, rz * out * 5 - fz * 5 + (Math.random() - 0.5) * 2, { color: 0xffffff, life: 0.14, size: 0.3, shape: SHAPE.star, glow: true, grav: 10 });
        if (tier > 1 && Math.random() < 0.5)
          emit(wx, k.y + 0.2, wz, rx * out * 2 + (Math.random() - 0.5) * 3, 3 + Math.random() * 2, rz * out * 2 + (Math.random() - 0.5) * 3, { color: TIER_COLORS[tier], life: 0.6, size: 0.14, shape: SHAPE.square, glow: true, grav: 16, drag: 0.5 });
        if (tier > 0 && Math.random() < 0.35) // tyre smoke once the drift is charging
          emit(wx, k.y + 0.3, wz, -fx * 2 + (Math.random() - 0.5), 0.6, -fz * 2 + (Math.random() - 0.5), { color: 0xdedbe6, life: 0.5, size: 0.6, grow: 1.5, shape: SHAPE.soft, glow: false, drag: 3, grav: -0.5 });
      }
      layMarks(i, k, fx, fz, rx, rz);
      // A tier reached: a ring of stars in its colour.
      if (tier > (lastTier[i] ?? 0)) burst(k.x, k.y + 0.6, k.z, 12, TIER_COLORS[tier], 5);
      lastTier[i] = tier;
    } else { lastTier[i] = 0; anchor[i] = null; }
    if (k.air) anchor[i] = null;
    if (k.offroad && !k.air && Math.abs(k.speed) > 6 && Math.random() < 0.3)
      emit(k.x - fx * 1.1 + (Math.random() - 0.5), k.y + 0.3, k.z - fz * 1.1 + (Math.random() - 0.5), (Math.random() - 0.5) * 2 - fx * 2, 0.8 + Math.random(), (Math.random() - 0.5) * 2 - fz * 2,
        { color: 0xe8cf98, life: 0.6, size: 0.7, grow: 1.2, shape: SHAPE.soft, glow: false, drag: 2, grav: -0.5 });
    if (wasAir[i] && !k.air) {
      const dust = k.offroad ? SAND : DUST;
      for (let n = 0; n < 10; n++) {
        const a = (n / 10) * Math.PI * 2 + Math.random() * 0.3, v = 3.5 + Math.random() * 1.5;
        emit(k.x + Math.cos(a) * 0.8, k.y + 0.2, k.z + Math.sin(a) * 0.8, Math.cos(a) * v, 0.5 + Math.random() * 0.6, Math.sin(a) * v, { color: dust, life: 0.5 + Math.random() * 0.2, size: 0.75, grow: 1.4, shape: SHAPE.soft, glow: false, drag: 4, grav: 0 });
      }
      for (let n = 0; n < 4; n++)
        emit(k.x, k.y + 0.2, k.z, (Math.random() - 0.5) * 5, 3 + Math.random() * 2, (Math.random() - 0.5) * 5, { color: dust, life: 0.5, size: 0.16, shape: SHAPE.square, glow: false, grav: 18 });
    }
    wasAir[i] = k.air;
    if (Math.random() < EMBER_TRY) {
      const s = k.s + 4 + Math.random() * 30, l = (Math.random() - 0.5) * 2 * (race.track.wall + 4);
      if (race.track.zoneAt(s, l) === 'lava') {
        const p = race.track.at(s);
        emit(p.x - p.tz * l, p.y + 0.2, p.z + p.tx * l, (Math.random() - 0.5) * 0.8, 1.2 + Math.random() * 1.5, (Math.random() - 0.5) * 0.8, { color: Math.random() < 0.6 ? EMBER : 0xffd23f, life: 1.2 + Math.random() * 0.8, size: 0.22, grow: -0.1, shape: SHAPE.soft, glow: true, grav: -0.6, drag: 0.4 });
      }
    }
    // The boost trail: soft glows in the player's colour, left hanging behind the kart.
    if (k.boost > 0 && race.tick % 2 === 0) emit(k.x - fx * 1.4, k.y + 0.45, k.z - fz * 1.4, -fx * 1.5, 0.2, -fz * 1.5, { color: colors[i] ?? FLAME, life: TRAIL_LIFE, size: TRAIL_SIZE, grow: -0.8, shape: SHAPE.soft, glow: true, grav: 0 });
    if (k.boost > 0)
      for (const e of exhaustsFor(r.vehicle)) {
        const [ox, oz] = kartOffset(e, k.heading), ex = k.x + ox, ez = k.z + oz;
        emit(ex - fx * 0.6, k.y + e.y, ez - fz * 0.6, -fx * 6 + (Math.random() - 0.5), 0.5, -fz * 6 + (Math.random() - 0.5), { color: flameColor[i], life: 0.18, size: 0.9, grow: -2, shape: SHAPE.soft, glow: true, grav: 0 });
        if (race.tick % 3 === 0)
          emit(ex - fx * 1.4, k.y + e.y + 0.1, ez - fz * 1.4, -fx * 2 + (Math.random() - 0.5), 1, -fz * 2 + (Math.random() - 0.5), { color: SMOKE, life: 0.55, size: 0.45, grow: 2, shape: SHAPE.soft, glow: false, drag: 2, grav: -1 });
        if (Math.random() < 0.25)
          emit(ex - fx * 0.8, k.y + e.y, ez - fz * 0.8, -fx * 8 + (Math.random() - 0.5) * 3, 1 + Math.random() * 2, -fz * 8 + (Math.random() - 0.5) * 3, { color: flameColor[i], life: 0.3, size: 0.18, shape: SHAPE.star, glow: true, grav: 6 });
      }
  }

  /** A ring of n stars flying out from a point. */
  function burst(x: number, y: number, z: number, n: number, color: number, speed: number) {
    for (let j = 0; j < n; j++) { const a = (j / n) * Math.PI * 2; emit(x, y, z, Math.cos(a) * speed, 2 + Math.random() * 2, Math.sin(a) * speed, { color, life: 0.45, size: 0.6, shape: SHAPE.star, glow: true, grav: 4, drag: 2 }); }
  }

  return {
    update(race: Race, prev: KartState[], alpha: number, dt: number, time: number, events: RaceEvent[] = race.events) {
      // New ticks since the last frame (capped, so a stalled tab doesn't release a burst).
      if (lastTick < 0) lastTick = race.tick;
      const ticks = Math.min(5, race.tick - lastTick);
      lastTick = race.tick;
      if (race.phase !== 'done') for (let t = 0; t < ticks; t++) for (let i = 0; i < race.racers.length; i++) emitKart(race, i);
      // An EMP fired (hit or not): the ring starts at the user's kart and follows it.
      for (const e of events) if (e.t === 'emp') {
        const i = race.racers.findIndex((r) => r.seat === e.seat), g = rings[nextRing];
        if (i < 0) continue;
        nextRing = (nextRing + 1) % EMP_RINGS;
        g.age = 0; g.i = i; g.m.visible = true;
      }
      for (const g of rings) if (g.m.visible) {
        g.age += dt;
        const f = g.age / EMP_RING;
        if (f >= 1) { g.m.visible = false; continue; }
        const k = race.racers[g.i].k, p = prev[g.i] ?? k; // the kart as drawn this frame (same blend as the flames)
        g.m.position.set(p.x + (k.x - p.x) * alpha, p.y + (k.y - p.y) * alpha + 0.15, p.z + (k.z - p.z) * alpha);
        g.m.scale.setScalar(1 + (EMP_RADIUS - 1) * f);
        (g.m.material as THREE.MeshBasicMaterial).opacity = 1 - f * f; // stays bright, then fades
      }
      // A zap lands: a burst of stars (yellow for Power Surge, purple for EMP).
      for (const e of events) if (e.t === 'zap') {
        const k = race.racers.find((r) => r.seat === e.seat)?.k;
        if (k) for (let n = 0; n < 14; n++) emit(k.x, k.y + 1.6, k.z, (Math.random() - 0.5) * 7, 2 + Math.random() * 4, (Math.random() - 0.5) * 7, { color: e.kind === 'surge' ? 0xffe14d : 0xc77dff, life: 0.5, size: 0.7, shape: SHAPE.star, glow: true, grav: 6 });
      }
      // Landing a trick, a top-tier mini-turbo, a perfect start: a burst of stars in the moment's colour.
      // A mini-turbo release (bigger for tier 3); flames take the tier's colour. Starts and tricks: their own colour, orange flames.
      for (const e of events) if (e.t === 'trick' || e.t === 'start' || (e.t === 'boost' && e.tier > 0)) {
        const i = race.racers.findIndex((r) => r.seat === e.seat), k = race.racers[i]?.k;
        if (!k) continue;
        flameColor[i] = e.t === 'boost' ? TIER_COLORS[e.tier] : FLAME;
        const color = e.t === 'trick' ? 0xffd23f : e.t === 'start' ? 0x7dff8a : TIER_COLORS[e.tier];
        burst(k.x, k.y + 0.8, k.z, e.t === 'boost' && e.tier < 3 ? 8 : 18, color, 6);
      }
      // A hit lands: an impact burst. A shield breaks: glass shards.
      for (const e of events) if (e.t === 'hit' || e.t === 'block') {
        const k = race.racers.find((r) => r.seat === e.seat)?.k;
        if (!k) continue;
        if (e.t === 'hit') {
          burst(k.x, k.y + 1, k.z, 12, HOT, 7);
          emit(k.x, k.y + 1, k.z, 0, 0.5, 0, { color: HOT, life: 0.2, size: 2.4, grow: 5, shape: SHAPE.soft, glow: true, grav: 0 });
          for (let n = 0; n < 8; n++) { const a = (n / 8) * Math.PI * 2; emit(k.x, k.y + 0.8, k.z, Math.cos(a) * 3, 1 + Math.random(), Math.sin(a) * 3, { color: SMOKE, life: 0.7, size: 0.8, grow: 1.5, shape: SHAPE.soft, glow: false, drag: 3, grav: -0.8 }); }
          for (let n = 0; n < 6; n++) emit(k.x, k.y + 1, k.z, (Math.random() - 0.5) * 8, 3 + Math.random() * 3, (Math.random() - 0.5) * 8, { color: EMBER, life: 0.6, size: 0.2, shape: SHAPE.square, glow: true, grav: 14 });
        }
        else for (let n = 0; n < 16; n++) emit(k.x, k.y + 1, k.z, (Math.random() - 0.5) * 9, 2 + Math.random() * 4, (Math.random() - 0.5) * 9, { color: 0xbff4ff, life: 0.6, size: 0.3, shape: SHAPE.square, glow: true, grav: 9, drag: 1 });
      }
      // Grabbing an item: a quick pop of stars where you are.
      for (const e of events) if (e.t === 'pickup') {
        const k = race.racers.find((r) => r.seat === e.seat)?.k;
        if (k) burst(k.x, k.y + 1.2, k.z, 10, PICKUP_POP, 4);
      }
      for (const e of events) if (e.t === 'finish') {
        const k = race.racers.find((r) => r.seat === e.seat)!.k;
        for (let n = 0; n < 70; n++)
          emit(k.x, k.y + 2.2, k.z, (Math.random() - 0.5) * 9, 5 + Math.random() * 6, (Math.random() - 0.5) * 9,
            { color: CONFETTI[n % CONFETTI.length], life: 1.6 + Math.random(), size: 0.32, shape: SHAPE.square, glow: false, drag: 1.5, grav: 6 });
      }

      glow.begin(); plain.begin();
      for (let j = 0; j < MAX_PARTS; j++) {
        const q = parts[j];
        if (q.life <= 0) continue;
        q.life -= dt;
        if (q.life <= 0) continue;
        const d = Math.exp(-q.drag * dt);
        q.vx *= d; q.vy = q.vy * d - q.grav * dt; q.vz *= d;
        q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt;
        const age = 1 - q.life / q.max;
        const size = Math.max(0.01, q.size * (1 + q.grow * age) * (q.shape === SHAPE.star ? 1 - age * 0.6 : 1));
        const a = q.shape === SHAPE.soft ? (1 - age) * (q.glow ? 1 : 0.55) : 1 - age * age;
        (q.glow ? glow : plain).add(q.x, q.y, q.z, size, q.spin * age, q.shape, col.setHex(q.color), a);
      }

      // Per-frame things that follow a kart: flames, wind lines and hit stars.
      let wn = 0;
      race.racers.forEach((r, i) => {
        const k = r.k, p = prev[i] ?? k;
        const x = p.x + (k.x - p.x) * alpha, y = p.y + (k.y - p.y) * alpha, z = p.z + (k.z - p.z) * alpha;
        const fx = Math.sin(k.heading), fz = Math.cos(k.heading), rx = -fz, rz = fx;
        const pipes = exhaustsFor(r.vehicle);
        // A one-pipe bike: hide its spare slot (left at identity, it parked a lit flame at the world origin, on the road).
        for (let n = pipes.length; n < 2; n++) { flames.setMatrixAt(i * 2 + n, HIDDEN); cores.setMatrixAt(i * 2 + n, HIDDEN); }
        pipes.forEach((e, n) => {
          const [ox, oz] = kartOffset(e, k.heading);
          tmp.position.set(x + ox, y + e.y, z + oz);
          tmp.rotation.set(0, k.heading, 0);
          if (k.boost <= 0) flameColor[i] = FLAME; // the next boost may come from a pad
          const s = k.boost > 0 ? 0.9 + Math.random() * 0.5 : 0, len = 0.7 + 0.5 * Math.min(1, k.boost / 2); // longer with more boost left
          tmp.scale.set(s, s, s * len * (1 + Math.random() * 0.4));
          flames.setColorAt(i * 2 + n, col.setHex(flameColor[i]));
          tmp.updateMatrix();
          flames.setMatrixAt(i * 2 + n, tmp.matrix);
          tmp.scale.multiplyScalar(0.55);
          tmp.updateMatrix();
          cores.setMatrixAt(i * 2 + n, tmp.matrix);
        });
        // Slipstream: lines rushing back past the kart, from its nose to well behind it.
        if (k.draft >= DRAFT_ON) for (let n = 0; n < WIND; n++) {
          const side = n % 2 ? 1 : -1, lat = side * (0.9 + (n % 4 > 1 ? 0.5 : 0)), h = 0.35 + ((n * 0.37) % 1) * 1.1;
          const back = 2 - ((time * 22 + n * 1.3) % 9); // streams from 2 m ahead to 7 m behind
          tmp.position.set(x + fx * back + rx * lat, y + h, z + fz * back + rz * lat);
          tmp.rotation.set(0, k.heading, 0);
          tmp.scale.set(1, 1, 0.6 + ((n * 0.61) % 1) * 0.8);
          tmp.updateMatrix();
          winds.setMatrixAt(wn++, tmp.matrix);
        }
        // EMP'd: crackling purple sparks. Magnet: a red-and-white pull trail out in front.
        if (k.slow > 0 && Math.random() < 0.5) glow.add(x + (Math.random() - 0.5) * 1.6, y + 0.5 + Math.random(), z + (Math.random() - 0.5) * 1.6, 0.35, time * 9, SHAPE.star, col.setHex(0xc77dff), 1);
        if (r.magnet > 0) for (let n = 1; n <= 3; n++) { const d = ((time * 3 + n / 3) % 1) * 4; glow.add(x + fx * (1.5 + d), y + 0.7, z + fz * (1.5 + d), 0.45, 0, SHAPE.soft, col.setHex(n % 2 ? 0xff4d3d : 0xffffff), 1 - d / 4); }
        if (k.spin > 0)
          for (let n = 0; n < 3; n++) {
            const a = time * 7 + (n * Math.PI * 2) / 3;
            glow.add(x + Math.cos(a) * 0.8, y + 2.35 + Math.sin(a * 2) * 0.1, z + Math.sin(a) * 0.8, 0.5, time * 4, SHAPE.star, col.setHex(0xffe14d), 1);
          }
      });
      flames.count = cores.count = race.racers.length * 2;
      flames.instanceMatrix.needsUpdate = cores.instanceMatrix.needsUpdate = true;
      flames.instanceColor!.needsUpdate = true;
      winds.count = wn;
      if (wn) winds.instanceMatrix.needsUpdate = true;

      // Shots, drawn between ticks like the karts (back along their velocity), or they hop on fast screens.
      let o = 0, m = 0, dr = 0;
      const back = (1 - alpha) * DT;
      for (const s of race.shots) {
        const sx = s.x - s.dx * back, sz = s.z - s.dz * back;
        if (s.kind === 'orb' && o < 32) {
          tmp.position.set(sx, s.y + 0.1, sz);
          tmp.rotation.set(time * 4, time * 3, 0);
          tmp.scale.setScalar(1 + Math.sin(time * 20) * 0.08);
          tmp.updateMatrix();
          orbs.setMatrixAt(o++, tmp.matrix);
          glow.add(sx, s.y + 0.1, sz, 2.6, 0, SHAPE.soft, col.setHex(ORB_GLOW), 0.6);
          for (let n = 1; n <= 3; n++) glow.add(sx - s.dx * 0.03 * n, s.y + 0.1, sz - s.dz * 0.03 * n, 1.2 - n * 0.25, 0, SHAPE.soft, col.setHex(ORB_GLOW), 0.5 - n * 0.12); // a short trail
        } else if (s.kind === 'drone' && dr < 16) {
          tmp.position.set(sx, s.y + Math.sin(time * 8) * 0.1, sz);
          tmp.rotation.set(0, Math.atan2(s.dx, s.dz), Math.sin(time * 6) * 0.15);
          tmp.scale.setScalar(1);
          tmp.updateMatrix();
          drones.setMatrixAt(dr++, tmp.matrix);
        } else if (s.kind === 'mine' && m < 32) {
          tmp.rotation.set(0, 0, 0);
          tmp.scale.setScalar(1);
          tmp.position.set(s.x, s.y - 0.5, s.z);
          tmp.updateMatrix();
          mines.setMatrixAt(m, tmp.matrix);
          tmp.position.y += MINE_POLE + 0.1;
          tmp.updateMatrix();
          mineLights.setMatrixAt(m, tmp.matrix);
          const armed = s.age >= 30;
          if (armed && Math.floor(time * 4) % 2) glow.add(s.x, tmp.position.y, s.z, 1.6, 0, SHAPE.soft, red, 0.8); // the beacon flashes
          mineLights.setColorAt(m, armed && Math.floor(time * 4) % 2 ? red : armed ? dim : grey);
          m++;
        }
      }
      glow.end(); plain.end();
      orbs.count = o; mines.count = m; mineLights.count = m; drones.count = dr;
      // Upload only what is on the track (most frames there are no shots at all).
      if (dr) drones.instanceMatrix.needsUpdate = true;
      if (o) orbs.instanceMatrix.needsUpdate = true;
      if (m) { mines.instanceMatrix.needsUpdate = mineLights.instanceMatrix.needsUpdate = true; if (mineLights.instanceColor) mineLights.instanceColor.needsUpdate = true; }
    },
  };
}

// Split-screen race: one renderer, one scene, a scissored viewport and chase camera per player,
// the sim on a fixed 60 Hz tick and drawing interpolated between ticks.
// Seats for now: keyboard set 0 (and set 1 with ?keys=2), plus ?dummies=N autopilots. Task 10 adds the lobby and phones.
import * as THREE from 'three';
import { SLOT_COLORS } from 'remote-three';
import { SteerFilter, autopilot, fromKeys, type Input } from './sim/input.ts';
import type { KartState } from './sim/kart.ts';
import { STEP_MS, ticksToRun } from './sim/loop.ts';
import { Race } from './sim/race.ts';
import { buildTrack } from './sim/track.ts';
import { ChaseCam } from './render/camera.ts';
import { buildFx } from './render/fx.ts';
import { buildKarts } from './render/karts.ts';
import { layout } from './render/layout.ts';
import { buildWorld } from './render/world.ts';
import { sunset } from './tracks/sunset.ts';

const params = new URLSearchParams(location.search);
const keySeats = Math.min(2, Math.max(1, Number(params.get('keys') ?? 1)));
const dummies = Math.min(6 - keySeats, Number(params.get('dummies') ?? 0));
const track = buildTrack(sunset);

const renderer = new THREE.WebGLRenderer({ antialias: params.has('aa'), powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1));
renderer.setScissorTest(true);
renderer.info.autoReset = false;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
const world = buildWorld(track, scene);

const keys = new Set<string>();
addEventListener('keydown', (e) => keys.add(e.code));
addEventListener('keyup', (e) => keys.delete(e.code));

const n = keySeats + dummies;
const race = new Race(track, Array.from({ length: n }, (_, i) => ({ seat: i + 1, vehicle: i % 2 ? 'hotrod' : 'buggy' })), Date.now() & 0xffff);
const karts = buildKarts(race, scene, SLOT_COLORS);
const fx = buildFx(scene, n);
const cams = race.racers.map(() => new ChaseCam());
const filters = race.racers.map(() => new SteerFilter());
let inputs: Input[] = race.racers.map((r) => autopilot(r.k, track));

function readInputs(): Input[] {
  return race.racers.map((r, i) => {
    const raw = i < keySeats ? fromKeys(keys, i) : autopilot(r.k, track);
    return { ...raw, steer: filters[i].next(raw.steer) };
  });
}

const snap = (k: KartState) => ({ ...k });
let prev = race.racers.map((r) => snap(r.k));
let acc = 0, last = performance.now(), size = '';

function frame(now: number) {
  const dt = Math.min(now - last, 250) / 1000;
  last = now;
  const run = ticksToRun(acc + dt * 1000);
  acc = run.accMs;
  for (let t = 0; t < run.ticks; t++) {
    prev = race.racers.map((r) => snap(r.k));
    inputs = readInputs();
    race.step(inputs);
  }
  const alpha = acc / STEP_MS, time = now / 1000;
  world.update(race, time);
  karts.update(race, prev, alpha);
  fx.update(race, prev, alpha, dt, time);

  const w = innerWidth, h = innerHeight;
  if (size !== `${w}x${h}`) { renderer.setSize(w, h); size = `${w}x${h}`; }
  renderer.info.reset();
  layout(n, w, h).forEach((r, i) => {
    const k = race.racers[i].k, p = prev[i];
    const at = { x: p.x + (k.x - p.x) * alpha, y: p.y + (k.y - p.y) * alpha, z: p.z + (k.z - p.z) * alpha, heading: p.heading + Math.atan2(Math.sin(k.heading - p.heading), Math.cos(k.heading - p.heading)) * alpha };
    cams[i].setAspect(r.w / r.h);
    cams[i].update(k, at, inputs[i]?.back ?? false, dt);
    renderer.setViewport(r.x, h - r.y - r.h, r.w, r.h);
    renderer.setScissor(r.x, h - r.y - r.h, r.w, r.h);
    renderer.render(scene, cams[i].camera);
  });
}
renderer.setAnimationLoop(frame);
// Dev hook: drive frames from the console/tests even when the tab is in the background.
Object.assign(window, { race, renderer, frame, keys });

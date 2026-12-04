// Temporary Task 8 view: one full-screen chase camera on seat 0 (keyboard set 0), plus ?dummies=N autopilots.
import * as THREE from 'three';
import { SLOT_COLORS } from 'remote-three';
import { autopilot, fromKeys } from './sim/input.ts';
import { DT, type KartState } from './sim/kart.ts';
import { Race } from './sim/race.ts';
import { buildTrack } from './sim/track.ts';
import { buildFx } from './render/fx.ts';
import { buildKarts } from './render/karts.ts';
import { buildWorld } from './render/world.ts';
import { sunset } from './tracks/sunset.ts';

const params = new URLSearchParams(location.search);
const dummies = Math.min(5, Number(params.get('dummies') ?? 0));
const track = buildTrack(sunset);
const race = new Race(track, Array.from({ length: 1 + dummies }, (_, n) => ({ seat: n + 1, vehicle: n % 2 ? 'hotrod' : 'buggy' })), Date.now() & 0xffff);

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1));
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
const world = buildWorld(track, scene);
const karts = buildKarts(race, scene, SLOT_COLORS);
const fx = buildFx(scene, race.racers.length);
const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 1200);

const keys = new Set<string>();
addEventListener('keydown', (e) => keys.add(e.code));
addEventListener('keyup', (e) => keys.delete(e.code));

const snap = (k: KartState) => ({ ...k });
let prev = race.racers.map((r) => snap(r.k));
let acc = 0, last = performance.now();


function frame(now: number) {
  acc = Math.min(acc + (now - last), 100);
  last = now;
  while (acc >= DT * 1000) {
    prev = race.racers.map((r) => snap(r.k));
    race.step(race.racers.map((r, i) => (i === 0 ? fromKeys(keys, 0) : autopilot(r.k, track))));
    acc -= DT * 1000;
  }
  const alpha = acc / (DT * 1000), t = now / 1000;
  world.update(race, t);
  karts.update(race, prev, alpha);
  fx.update(race, prev, alpha, 1 / 60, t);

  const k = race.racers[0].k, p = prev[0];
  const x = p.x + (k.x - p.x) * alpha, y = p.y + (k.y - p.y) * alpha, z = p.z + (k.z - p.z) * alpha;
  const fx2 = Math.sin(k.heading), fz = Math.cos(k.heading);
  camera.position.lerp(new THREE.Vector3(x - fx2 * 6, y + 2.5, z - fz * 6), 0.2);
  camera.lookAt(x + fx2 * 4, y + 1, z + fz * 4);
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.render(scene, camera);
}
renderer.setAnimationLoop(frame);
// Dev hook: drive frames from the console/tests even when the tab is in the background.
Object.assign(window, { race, renderer, frame, keys });

// Tilt Rally: lobby -> race -> results, with phones (via the Wii-Phone package) as the controllers.
// One renderer, one scene; a scissored viewport and chase camera per player; the sim on a fixed
// 60 Hz tick, drawn interpolated between ticks.
// Dev extras: ?keys=1|2 adds keyboard seats, ?dummies=N adds autopilot seats, ?quality=low|high, ?scale=0.5..1 (render scale).
import * as THREE from 'three';
import { SLOT_COLORS, ThreeRemote, type Player } from 'remote-three';
import { lobbyAfterRace, lobbyReduce, lobbySync, type Lobby, type LobbyAction } from './lobby.ts';
import { mountLobby, mountResults, seatColor, seatName } from './screens.ts';
import { NEUTRAL, SteerFilter, autopilot, fromKeys, fromPlayer, KEYSETS, type Input } from './sim/input.ts';
import type { KartState } from './sim/kart.ts';
import { STEP_MS, ticksToRun } from './sim/loop.ts';
import { Race, type RaceEvent } from './sim/race.ts';
import { buildTrack } from './sim/track.ts';
import { ChaseCam } from './render/camera.ts';
import { buildFx } from './render/fx.ts';
import { mountHud, type SeatStatus } from './render/hud.ts';
import { buildKarts } from './render/karts.ts';
import { layout } from './render/layout.ts';
import { Post } from './render/post.ts';
import { Governor, STEPS, type Step } from './render/quality.ts';
import { LOOK } from './render/style.ts';
import { speedAmount } from './render/speed.ts';
import { VEHICLES } from './sim/vehicles.ts';
import { buildWorld } from './render/world/index.ts';
import { coast } from './tracks/coast.ts';
import { makeStats } from './stats.ts';
import { AudioEngine } from './audio/engine.ts';
import { makeRaceAudio } from './audio/race-audio.ts';
import { disposeTree } from './render/dispose.ts';

const params = new URLSearchParams(location.search);
const ui = document.getElementById('ui')!;
const track = buildTrack(coast);

const remote = new ThreeRemote({
  server: import.meta.env.VITE_SERVER ?? 'ws://localhost:8787',
  controller: import.meta.env.VITE_CONTROLLER ?? 'http://localhost:5174/',
});

const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1));
renderer.setScissorTest(true);
renderer.info.autoReset = false;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
// Quality: starts on High and steps down by itself if race frames run slow (?quality=low|high forces it).
const forced = params.get('quality');
const governor = new Governor(forced === 'low' ? 1 : 0, forced === 'low' || forced === 'high');
let step = STEPS[governor.step];
let world = buildWorld(track, scene, step.quality);
const post = new Post(renderer, step.quality);
const scaleParam = params.has('scale') ? Math.min(1, Math.max(0.5, Number(params.get('scale')))) : null;
let raceFrames = 0;
function applyStep(s: Step) {
  step = s;
  post.setQuality(s.quality);
  post.blurOn = s.cut < 2;
  LOOK.particles = s.cut >= 1 ? 0.5 : 1;
  LOOK.flatSea = s.cut >= 3;
  // Dropping to Low swaps in a world with fewer props and no scenery outlines (a one-off hitch).
  if (world.quality !== s.quality) { world.dispose(); world = buildWorld(track, scene, s.quality); }
}
applyStep(step);

// Sound starts on the first click or key press on the laptop (browsers block it until then).
const audio = new AudioEngine();
const soundHint = Object.assign(document.createElement('div'), { className: 'soundhint chunky', textContent: 'Click or press any key for sound' });
ui.append(soundHint);
const unlock = () => { audio.unlock(); if (audio.ctx) soundHint.remove(); };
addEventListener('pointerdown', unlock);
addEventListener('keydown', unlock);
document.addEventListener('visibilitychange', () => audio.hidden(document.hidden)); // no droning engines on a frozen race

const keys = new Set<string>();
addEventListener('keydown', (e) => keys.add(e.code));
addEventListener('keyup', (e) => keys.delete(e.code));

// Seats: phones 1-6, keyboard 101-102, dummies 201+.
const isKeys = (slot: number) => slot >= 101 && slot < 200;
const isDummy = (slot: number) => slot >= 201;
const player = (slot: number): Player | undefined => (slot <= 6 ? remote.players[slot - 1] : undefined);

let lobby: Lobby = { seats: [], startAt: null };
const act = (a: LobbyAction) => (lobby = lobbyReduce(lobby, a));
for (let i = 0; i < Math.min(2, Number(params.get('keys') ?? 0)); i++) act({ t: 'join', slot: 101 + i });
for (let i = 0; i < Math.min(6, Number(params.get('dummies') ?? 0)); i++) { act({ t: 'join', slot: 201 + i }); act({ t: 'ready', slot: 201 + i }); }

type Mode = 'lobby' | 'race' | 'results';
let mode: Mode = 'lobby';
let lobbyView = mountLobby(ui, remote.qr(), SLOT_COLORS, 6);
let resultsView: ReturnType<typeof mountResults> | null = null;
let resultsAt = 0;

// Phones: join/leave updates the lobby seats at any time (a race reads them only at its start).
// Lobby: Gas = ready, Brake = not ready. Results: Gas = back to the lobby.
remote.onjoin = (p) => act({ t: 'join', slot: p.slot });
remote.onleave = (p) => act({ t: 'leave', slot: p.slot });
remote.onpress = (p, b) => {
  if (mode === 'lobby' && b === 'gas') act({ t: 'ready', slot: p.slot });
  else if (mode === 'lobby' && b === 'brake') act({ t: 'unready', slot: p.slot });
  else if (mode === 'results' && b === 'gas' && performance.now() - resultsAt > 3000) toLobby();
};
addEventListener('blur', () => keys.clear()); // no stuck keys after alt-tab
addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.code === 'Escape' && mode !== 'lobby') return toLobby(); // abandon the race (e.g. everyone's phone died)
  KEYSETS.forEach((k, i) => {
    const slot = 101 + i;
    if (!lobby.seats.some((s) => s.slot === slot)) return;
    if (mode === 'lobby') {
      if (e.code === k.gas) act({ t: 'ready', slot });
      if (e.code === k.brake) act({ t: 'unready', slot });
      if (e.code === k.right) act({ t: 'next', slot });
      if (e.code === k.left) act({ t: 'prev', slot });
    } else if (mode === 'results' && e.code === k.gas && performance.now() - resultsAt > 3000) toLobby();
  });
});

// Tilt to browse vehicles: past ±0.5 steps once, then repeats every 350 ms while held.
// Ready players are left alone, so resting the phone at an angle can't un-ready them.
const tiltAt = new Map<number, number>();
function lobbyTilt(now: number) {
  for (const s of lobby.seats) {
    const p = player(s.slot);
    if (!p?.connected || s.ready) continue;
    const dir = p.steer > 0.5 ? 'next' : p.steer < -0.5 ? 'prev' : null;
    if (!dir) { tiltAt.delete(s.slot); continue; }
    if (now >= (tiltAt.get(s.slot) ?? 0)) { act({ t: dir, slot: s.slot }); tiltAt.set(s.slot, now + 350); }
  }
}

// ---- Race state ----
let race: Race | null = null;
let layer: THREE.Group | null = null;
let karts: ReturnType<typeof buildKarts> | null = null;
let fx: ReturnType<typeof buildFx> | null = null;
let raceAudio: ReturnType<typeof makeRaceAudio> | null = null;
let hud: ReturnType<typeof mountHud> | null = null;
let cams: ChaseCam[] = [];
let filters: SteerFilter[] = [];
let inputs: Input[] = [];
let prev: KartState[] = [];
let speedFx: number[] = [];
const frameEvents: RaceEvent[] = []; // every tick's events this frame (a frame can run several ticks)
const snap = (k: KartState) => ({ ...k });

function startRace() {
  const seats = lobby.seats.filter((s) => s.connected);
  race = new Race(track, seats.map((s) => ({ seat: s.slot, vehicle: s.vehicle })), (Math.random() * 2 ** 31) | 0);
  layer = new THREE.Group();
  scene.add(layer);
  const colors = race.racers.map((r) => seatColor(r.seat, SLOT_COLORS));
  karts = buildKarts(race, layer, colors);
  fx = buildFx(layer, race.racers.length);
  cams = race.racers.map(() => new ChaseCam());
  filters = race.racers.map(() => new SteerFilter());
  inputs = race.racers.map(() => NEUTRAL);
  prev = race.racers.map((r) => snap(r.k));
  speedFx = race.racers.map(() => 0);
  raceFrames = 0;
  // Compile every shader now (orbs, mines, flames, sparks...), not mid-race the first time one shows up.
  renderer.compile(scene, cams[0].camera);
  hud = mountHud(ui, track);
  // Each engine is panned by its view's screen column.
  const rects = layout(race.racers.length, innerWidth, innerHeight);
  raceAudio = makeRaceAudio(audio, race.racers.length, (i) => (rects[i] ? ((rects[i].x + rects[i].w / 2) / innerWidth * 2 - 1) * 0.7 : 0));
  lobbyView.destroy();
  mode = 'race';
}

function toResults() {
  hud?.destroy();
  hud = null;
  resultsView = mountResults(ui, SLOT_COLORS);
  resultsAt = performance.now();
  mode = 'results';
}

function toLobby() {
  resultsView?.destroy();
  resultsView = null;
  hud?.destroy();
  hud = null;
  if (layer) {
    scene.remove(layer);
    disposeTree(layer); // geometries, materials, textures made for this race (shared ones are kept)
  }
  raceAudio?.stop();
  race = null; layer = null; karts = null; fx = null; raceAudio = null;
  // Seat whoever's connected now (latecomers, phones that came back); dummies stay ready.
  const phones = remote.players.map((p, i) => ({ slot: i + 1, connected: !!p?.connected }));
  lobby = lobbySync(lobbyAfterRace(lobby), phones);
  for (const s of lobby.seats) if (isDummy(s.slot)) act({ t: 'ready', slot: s.slot });
  lobbyView = mountLobby(ui, remote.qr(), SLOT_COLORS, 6);
  mode = 'lobby';
}

function readInputs(r: Race): Input[] {
  return r.racers.map((x, i) => {
    const raw = isKeys(x.seat) ? fromKeys(keys, x.seat - 101) : isDummy(x.seat) ? autopilot(x.k, r.track) : fromPlayer(player(x.seat));
    return { ...raw, steer: filters[i].next(raw.steer) };
  });
}

function status(r: Race): SeatStatus[] {
  return r.racers.map((x) => {
    const p = player(x.seat);
    const phone = x.seat <= 6;
    return { name: seatName(x.seat), color: seatColor(x.seat, SLOT_COLORS), connected: !phone || !!p?.connected, relay: phone && p?.path === 'relay' };
  });
}

// ---- Frame loop ----
const lobbyCam = new THREE.PerspectiveCamera(55, 1, 0.1, 1200);
// Overhead map camera, framed on the track's bounding box.
const box = new THREE.Box3().setFromPoints(track.samples.map((s) => new THREE.Vector3(s.x, s.y, s.z)));
const mid = box.getCenter(new THREE.Vector3()), dim = box.getSize(new THREE.Vector3());
const mapSize = Math.max(dim.x, dim.z) * 0.55;
const mapCam = new THREE.OrthographicCamera(-mapSize, mapSize, mapSize, -mapSize, 1, 2000);
mapCam.position.set(mid.x, 600, mid.z);
mapCam.up.set(0, 0, -1);
mapCam.lookAt(mid.x, 0, mid.z);
let acc = 0, last = performance.now(), size = '';
const stats = params.has('stats') ? makeStats(ui, renderer) : null;

function frame(now: number) {
  stats?.frame(now - last, now); // reports the previous frame, after its draw calls were counted
  const dt = Math.min(now - last, 250) / 1000;
  last = now;
  const w = innerWidth, h = innerHeight, time = now / 1000;
  if (size !== `${w}x${h}`) { renderer.setSize(w, h); size = `${w}x${h}`; }
  post.setSize(w, h, scaleParam ?? step.scale);
  post.begin();
  renderer.info.reset();

  if (mode === 'lobby') {
    lobbyTilt(now);
    act({ t: 'tick', now });
    lobbyView.render(lobby, now);
    if (lobby.startAt !== null && now >= lobby.startAt) startRace();
  }

  world.update(race, time);
  if (race && karts && fx) {
    // Judge the machine on race frames only, after the countdown (warm-up, and every kart bunched in every view).
    if (mode === 'race' && ++raceFrames > 240) { const s = governor.frame(dt * 1000); if (s !== null) applyStep(STEPS[s]); }
    const run = ticksToRun(acc + dt * 1000);
    acc = run.accMs;
    frameEvents.length = 0;
    for (let t = 0; t < run.ticks; t++) {
      prev = race.racers.map((r) => snap(r.k));
      inputs = readInputs(race);
      race.step(inputs);
      frameEvents.push(...race.events);
      // Camera shake: walls, hits, and hard landings.
      for (const e of race.events) {
        const i = race.racers.findIndex((r) => r.seat === (e as { seat?: number }).seat);
        if (i >= 0 && e.t === 'wall') cams[i].shake(0.2);
        if (i >= 0 && e.t === 'hit') cams[i].shake(0.5);
      }
      race.racers.forEach((r, i) => { if (prev[i].air && !r.k.air && prev[i].vy < -6) cams[i].shake(0.25); });
    }
    if (mode === 'race' && race.phase === 'done') toResults();
    if (mode === 'results') resultsView?.render(race.standings(), now - resultsAt > 3000);
    const alpha = acc / STEP_MS;

    karts.update(race, prev, alpha, dt);
    fx.update(race, prev, alpha, dt, time, frameEvents);
    raceAudio?.update(race, frameEvents, dt);
    const rects = layout(race.racers.length, w, h);
    rects.forEach((r, i) => {
      const k = race!.racers[i].k, p = prev[i];
      const at = { x: p.x + (k.x - p.x) * alpha, y: p.y + (k.y - p.y) * alpha, z: p.z + (k.z - p.z) * alpha, heading: p.heading + Math.atan2(Math.sin(k.heading - p.heading), Math.cos(k.heading - p.heading)) * alpha };
      cams[i].setAspect(r.w / r.h);
      cams[i].update(k, at, mode === 'race' && (inputs[i]?.back ?? false), dt);
      post.view(r.x, r.y, r.w, r.h);
      karts!.lod(cams[i].camera, i);
      renderer.render(scene, cams[i].camera);
      const want = mode === 'race' ? speedAmount(k.speed, VEHICLES[race!.racers[i].vehicle].top, k.boost > 0) : 0;
      speedFx[i] += (want - speedFx[i]) * (1 - Math.exp(-dt * 6));
    });
    if (rects.length === 3) {
      // 3 players leave a spare quarter: show the whole track from above.
      post.view(w / 2, h / 2, w / 2, h / 2);
      mapCam.left = -mapSize * (w / h); mapCam.right = mapSize * (w / h); mapCam.top = mapSize; mapCam.bottom = -mapSize;
      mapCam.updateProjectionMatrix();
      const fog = scene.fog;
      scene.fog = null; // seen from 600 m up, fog would wash the map out
      renderer.render(scene, mapCam);
      scene.fog = fog;
    }
    post.end(rects.map((rect, i) => ({ rect, speed: speedFx[i] ?? 0 })), time);
    hud?.update(race, rects, status(race));
    return;
  }

  // Lobby backdrop: a slow orbit over the start line.
  const p = track.at(0);
  lobbyCam.position.set(p.x + Math.sin(time * 0.15) * 40, p.y + 14, p.z + Math.cos(time * 0.15) * 40);
  lobbyCam.lookAt(p.x, p.y, p.z);
  lobbyCam.aspect = w / h;
  lobbyCam.updateProjectionMatrix();
  post.view(0, 0, w, h);
  renderer.render(scene, lobbyCam);
  post.end([{ rect: { x: 0, y: 0, w, h }, speed: 0 }], time);
}
renderer.setAnimationLoop(frame);
// Dev hook: drive frames from the console/tests even when the tab is in the background.
Object.assign(window, { remote, frame, keys, renderer, scene, audio });
Object.defineProperties(window, { race: { get: () => race }, lobby: { get: () => lobby }, mode: { get: () => mode }, cams: { get: () => cams }, qualityStep: { get: () => governor.step } });

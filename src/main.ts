// Tilt Rally: title -> garage -> course select -> race -> results -> garage, with phones (via the
// Wii-Phone package) as the controllers. One renderer, one scene; a scissored viewport and chase
// camera per player; the sim on a fixed 60 Hz tick, drawn interpolated between ticks.
// Dev extras: ?keys=1|2 adds keyboard seats, ?dummies=N adds autopilot seats (and skips the title),
// ?quality=low|high, ?scale=0.5..1 (render scale), ?stats.
import * as THREE from 'three';
import { SLOT_COLORS, ThreeRemote, type Button, type Player } from 'remote-three';
import { lobbyAfterRace, lobbyReduce, lobbySync, type Lobby, type LobbyAction } from './lobby.ts';
import { chooser, menuReduce, type Menu, type Screen } from './menu.ts';
import { mountGarage, mountResults, mountSettings, mountTitle, mountTracks, seatColor, seatName, type QualityPref } from './screens.ts';
import { Recorder, PHOTO_AFTER, PHOTO_BEFORE, REPLAY_SPEED, replayAt } from './replay.ts';
import { NEUTRAL, SteerFilter, applyAssist, autopilot, branchPick, fromKeys, fromPlayer, KEYSETS, type Input } from './sim/input.ts';
import { giveAwards, makeTally, type Tally } from './awards.ts';
import { addRace, cupOrder, type Totals } from './cup.ts';
import type { KartState } from './sim/kart.ts';
import { STEP_MS, ticksToRun } from './sim/loop.ts';
import { COUNTDOWN, Race, type RaceEvent, type Racer } from './sim/race.ts';
import { buildTrack, type Track } from './sim/track.ts';
import { VEHICLES, type VehicleId } from './sim/vehicles.ts';
import { CAM_PRESETS, ChaseCam, swingPose } from './render/camera.ts';
import { setAnisotropy } from './render/textures.ts';
import { disposeTree } from './render/dispose.ts';
import { buildFx } from './render/fx.ts';
import { mountHud, type SeatStatus } from './render/hud.ts';
import { buildKarts, raceNumber } from './render/karts.ts';
import { layout } from './render/layout.ts';
import { Post, SAT, SAT_FINAL } from './render/post.ts';
import { Governor, pixelRatio, renderScale, STEPS, type Step } from './render/quality.ts';
import { Stage, displayKart, podiumBlocks, turntable, type DisplayKart } from './render/showroom.ts';
import { speedAmount } from './render/speed.ts';
import { LOOK } from './render/style.ts';
import { castsShadow, makeCaster } from './render/world/shadows.ts';
import { buildWorld } from './render/world/index.ts';
import { COURSES, CUP_COURSES, openCourses } from './tracks/index.ts';
import { makeStats } from './stats.ts';
import { AudioEngine, mixLevels } from './audio/engine.ts';
import { FINAL_LAP_RATE, Music, musicFor } from './audio/music.ts';
import { makeRaceAudio } from './audio/race-audio.ts';
import { SFX } from './audio/sfx.ts';
import { LAYOUT, makePhoneAudio } from './phone.ts';
import { RecenterWatch, asAutoLevel, levelOf, verdictText } from './level.ts';

const params = new URLSearchParams(location.search);
const ui = document.getElementById('ui')!;

const remote = new ThreeRemote({
  server: import.meta.env.VITE_SERVER ?? 'ws://localhost:8787',
  controller: import.meta.env.VITE_CONTROLLER ?? 'http://localhost:5174/',
  layout: LAYOUT,
});
// Phone sound, per player (Settings). On unless that player turned it off; kept between visits.
const phoneSound: boolean[] = (() => { try { const v = JSON.parse(localStorage.getItem('tilt.phoneSound') ?? '[]'); return Array.from({ length: 6 }, (_, i) => v[i] !== false); } catch { return Array(6).fill(true); } })();

// No depth buffer on the canvas: every view draws into Post's own target, the canvas only gets the full-screen composite.
const renderer = new THREE.WebGLRenderer({ antialias: false, depth: false, powerPreference: 'high-performance' });
renderer.setScissorTest(true);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.BasicShadowMap; // one sample: a hard cartoon edge, and the cheapest; only High's sun casts (world/shadows.ts); with no casting light, Low's shaders are unchanged
renderer.info.autoReset = false;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();

// ---- Course and world ----
let menu: Menu = { track: 0, laps: 3 };
let course = COURSES[0];
let track: Track = buildTrack(course.def!);

// Quality: set in Settings and held, never changed by itself (owner, 2026-12-11). High unless Low was picked
// (an old saved Auto reads as High). ?quality=low|high overrides it for this visit.
const forced = params.get('quality');
const saved = (() => { try { return localStorage.getItem('tilt.quality'); } catch { return null; } })();
let qualityPref: QualityPref = forced === 'low' || forced === 'high' ? forced : saved === 'low' ? 'low' : 'high';
const makeGovernor = (p: QualityPref) => new Governor(p === 'low' ? 1 : 0, true);
let governor = makeGovernor(qualityPref);
let step = STEPS[governor.step];
let world = buildWorld(track, scene, step.quality);
const post = new Post(renderer, step.quality);
post.grade = world.grade;
const scaleParam = params.has('scale') ? Math.min(1, Math.max(0.5, Number(params.get('scale')))) : null;
let raceFrames = 0, settled = false;
let noteFrame = (_: string) => {}; // ?stats tags the frame with it (set once the overlay exists)
const SKIP = 30; // race frames not judged after a start or a step (compiles, the swap's own hitch)
/** swapWorld false (mid-race): only cheap changes now; a Low world is built at the next screen change (no mid-race hitch). */
function applyStep(s: Step, swapWorld = true) {
  step = s;
  noteFrame(`step ${s.quality}/${s.cut}/${s.scale}${swapWorld ? '' : ' mid-race'}`);
  post.setQuality(s.quality);
  post.blurOn = s.cut < 2;
  LOOK.particles = s.cut >= 1 ? 0.5 : 1;
  LOOK.flatSea = s.cut >= 3;
  // Dropping to Low swaps in a world with fewer props and no scenery outlines (a one-off hitch).
  // Build the new world before freeing the old one (shared shaders stay compiled), and don't judge the hitch frames.
  if (swapWorld) syncWorld();
  raceFrames = 0;
}
/** Build the world for the current quality if it was left behind (stepped down mid-race). */
function syncWorld() {
  // Changing anisotropy re-uploads every painted texture (a long freeze), so it waits for a screen change too.
  setAnisotropy(step.quality === 'high' ? Math.min(16, renderer.capabilities.getMaxAnisotropy()) : 2);
  if (world.quality === step.quality) return;
  const old = world;
  world = buildWorld(track, scene, step.quality);
  post.grade = world.grade;
  old.dispose();
  if (cams[0]) warmUp(scene, cams[0].camera);
}
applyStep(step);

/** Show another (open) course: new track data and a new world. Only between races. */
function setCourse(i: number) {
  if (!COURSES[i]?.def || COURSES[i] === course) return; // the cup card has no course of its own
  course = COURSES[i];
  track = buildTrack(course.def!);
  world.dispose();
  world = buildWorld(track, scene, step.quality);
  post.grade = world.grade;
  frameMap();
}

// ---- Sound ----
// Sound starts on the first click or key press on the laptop (browsers block it until then).
const audio = new AudioEngine();
const music = new Music(audio);
const soundHint = Object.assign(document.createElement('div'), { className: 'soundhint chunky', textContent: 'Click or press any key for sound' });
ui.append(soundHint);
audio.onunlock = () => { soundHint.remove(); music.play(musicFor(mode, course.id)); };
const unlock = () => audio.unlock();
addEventListener('pointerdown', unlock);
addEventListener('keydown', unlock);
document.addEventListener('visibilitychange', () => audio.hidden(document.hidden)); // no droning engines on a frozen race

const keys = new Set<string>();
addEventListener('keydown', (e) => keys.add(e.code));
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => keys.clear()); // no stuck keys after alt-tab

// ---- Seats: phones 1-6, keyboard 101-102, dummies 201+ ----
const isKeys = (slot: number) => slot >= 101 && slot < 200;
const isDummy = (slot: number) => slot >= 201;
const player = (slot: number): Player | undefined => (slot <= 6 ? remote.players[slot - 1] : undefined);
/** This seat's own phone plays its personal sounds (sound on in Settings, and connected); otherwise the TV covers them. */
const phoneOwns = (slot: number) => slot >= 1 && slot <= 6 && phoneSound[slot - 1] && !!player(slot)?.connected;
const tag = (slot: number) => ({ name: seatName(slot), color: seatColor(slot, SLOT_COLORS) });

let lobby: Lobby = { seats: [], startAt: null };
const act = (a: LobbyAction) => (lobby = lobbyReduce(lobby, a));
const keySeats = Math.min(2, Number(params.get('keys') ?? 0));
for (let i = 0; i < keySeats; i++) act({ t: 'join', slot: 101 + i });
const dummies = Math.min(6 - keySeats, Number(params.get('dummies') ?? 0)); // dev seats never make more than 6
for (let i = 0; i < dummies; i++) { act({ t: 'join', slot: 201 + i }); act({ t: 'ready', slot: 201 + i }); }
const joinedAt = new Map<number, number>();
remote.onjoin = (p) => { joinedAt.set(p.slot, performance.now()); act({ t: 'join', slot: p.slot }); };
remote.onleave = (p) => { recenters.delete(p.slot); act({ t: 'leave', slot: p.slot }); };

// ---- Recenter feedback (level.ts): every phone's gauge in the garage, and on each tap of Recenter a chime
// and buzz on the phone when it was held level, a warning when tilted, and a callout in that player's view. ----
const recenters = new Map<number, RecenterWatch>();
/** Steering opt-in (Settings): 'auto' steers from true level, so Recenter doesn't need the phone held level. Off by default. */
let autoLevel = (() => { try { return localStorage.getItem('tilt.steer') === 'auto'; } catch { return false; } })();
function checkRecenters() {
  for (const p of remote.players) {
    if (!p?.connected) continue;
    let w = recenters.get(p.slot);
    const first = !w;
    if (!w) recenters.set(p.slot, (w = new RecenterWatch()));
    const raw = levelOf(p.quaternion, p.up), info = autoLevel ? asAutoLevel(raw) : raw;
    garageView?.level(p.slot, info);
    if (!w.feed(p.quaternion, p.up) || first) continue; // the first zeroing on joining is shown on the gauge only
    garageView?.recentered(p.slot);
    if (phoneOwns(p.slot)) remote.sfx(p.slot, info.verdict === 'tilted' || info.verdict === 'flat' ? 'warn' : 'buzz-center');
    const i = race?.racers.findIndex((r) => r.seat === p.slot) ?? -1;
    if (i >= 0) { const t = verdictText(info); hud?.callout(i, t.big, t.color); if (info.verdict !== 'level') hud?.note(i, t.small, 4000); }
  }
}

// ---- Screens ----
let mode: Screen = 'title';
let titleView: ReturnType<typeof mountTitle> | null = null;
let garageView: ReturnType<typeof mountGarage> | null = null;
let tracksView: ReturnType<typeof mountTracks> | null = null;
let resultsView: ReturnType<typeof mountResults> | null = null;
let enteredAt = 0;
const stage = new Stage();
const showKarts = new Map<number, { vehicle: string; dk: DisplayKart; table: THREE.Mesh; at: number; fit: { w: number; h: number; aim: THREE.Vector3 } }>(); // garage turntables, by seat; at: when this vehicle came up; fit: what must stay in frame
let podium: { blocks: THREE.Mesh; karts: DisplayKart[] } | null = null;
let diorama: DisplayKart[] = [];

function go(next: Screen) {
  document.body.classList.toggle('racing', next === 'race');
  titleView?.destroy(); garageView?.destroy(); tracksView?.destroy(); resultsView?.destroy();
  titleView = garageView = tracksView = resultsView = null;
  for (const d of diorama) d.dispose();
  diorama = [];
  for (const s of showKarts.values()) { s.dk.dispose(); s.table.removeFromParent(); disposeTree(s.table); }
  showKarts.clear();
  if (podium) { for (const k of podium.karts) k.dispose(); podium.blocks.removeFromParent(); disposeTree(podium.blocks); podium = null; }
  mode = next;
  enteredAt = performance.now();
  if (next === 'race') { settingsView?.destroy(); settingsView = null; }
  if (next === 'title') {
    titleView = mountTitle(ui, remote.qr());
    // Three karts and drivers idling on the grid behind the logo.
    diorama = [0, 1, 2].map((i) => {
      const d = displayKart(i === 1 ? 'hotrod' : 'buggy', SLOT_COLORS[i], String([7, 24, 51][i] ?? i + 1));
      const p = track.at(track.length - 6 - (i % 2) * 6), l = (i - 1) * 3.2;
      d.root.position.set(p.x - p.tz * l, p.y, p.z + p.tx * l);
      d.root.rotation.y = Math.atan2(p.tx, p.tz);
      scene.add(d.root);
      return d;
    });
  }
  if (next === 'garage') garageView = mountGarage(ui, remote.qr(), SLOT_COLORS, 6);
  if (next === 'tracks') tracksView = mountTracks(ui);
  music.play(musicFor(next, course.id));
}

function toGarage() {
  endRace();
  // Seat whoever's connected now (latecomers, phones that came back); dummies stay ready.
  const phones = remote.players.map((p, i) => ({ slot: i + 1, connected: !!p?.connected }));
  lobby = lobbySync(lobbyAfterRace(lobby), phones);
  for (const s of lobby.seats) if (isDummy(s.slot)) act({ t: 'ready', slot: s.slot });
  go('garage');
}

/** A menu button from a seat: phone buttons, keyboard keys, and tilt steps (next/prev). */
function press(slot: number, b: Button | 'next' | 'prev') {
  if (b === 'camera') { if (mode === 'race') cycleCam(slot); return; }
  const now = performance.now(), since = now - enteredAt;
  // A press carried over from the last screen, or from a phone that just came back holding Gas, doesn't count.
  if (since < 400 || now - (joinedAt.get(slot) ?? 0) < 400) return;
  if (mode === 'title' && b === 'gas') { SFX.confirm(audio); go('garage'); }
  else if (mode === 'garage') {
    const s = lobby.seats.find((x) => x.slot === slot);
    if (!s) return;
    if (b === 'gas' && !s.ready) { SFX.confirm(audio); act({ t: 'ready', slot }); if (phoneOwns(slot)) remote.sfx(slot, 'check'); } // a sound check: no chime means the silent switch or volume
    else if (b === 'brake' && s.ready) { SFX.back(audio); act({ t: 'unready', slot }); }
    else if ((b === 'next' || b === 'prev') && !s.ready) { SFX.move(audio); act({ t: b, slot }); }
    else if (b === 'drift') { SFX.move(audio); act({ t: 'assist', slot }); }
  } else if (mode === 'tracks' && slot === chooser(lobby.seats)) {
    if (b === 'next' || b === 'prev') { SFX.move(audio); menu = menuReduce(menu, { t: b }, menuOpen()); courseAt = now + 350; } // build the course once browsing pauses
    else if (b === 'item') { SFX.move(audio); menu = menuReduce(menu, { t: 'laps' }, menuOpen()); }
    else if (b === 'gas') { SFX.confirm(audio); startPick(); }
    else if (b === 'brake') { SFX.back(audio); toGarage(); }
  } else if (mode === 'results' && b === 'gas' && since > 3000) {
    SFX.confirm(audio);
    if (cup && cup.course < CUP_COURSES.length - 1 && lobby.seats.some((s) => s.connected)) { cup.course++; setCourse(CUP_COURSES[cup.course]); startRace(); } // on to the next course of the cup
    else { cup = null; toGarage(); }
  }
}
remote.onpress = (p, b) => press(p.slot, b);

// ---- Mouse: every menu button carries data-act ----
let settingsView: ReturnType<typeof mountSettings> | null = null;
function setQuality(p: QualityPref) {
  qualityPref = p;
  try { localStorage.setItem('tilt.quality', p); } catch { /* private mode: just for this visit */ }
  governor = makeGovernor(p);
  applyStep(STEPS[governor.step]);
  settingsView?.render(p, phoneSound, autoLevel);
}
function click(what: string, d: DOMStringMap) {
  const slot = Number(d.slot), picker = chooser(lobby.seats);
  if (what === 'settings') {
    SFX.move(audio);
    if (settingsView) { settingsView.destroy(); settingsView = null; } else { settingsView = mountSettings(ui, SLOT_COLORS); settingsView.render(qualityPref, phoneSound, autoLevel); }
  } else if (what === 'quality') { SFX.confirm(audio); setQuality(d.v as QualityPref); }
  else if (what === 'phonesound' && slot >= 1 && slot <= 6) {
    SFX.move(audio);
    phoneSound[slot - 1] = !phoneSound[slot - 1];
    try { localStorage.setItem('tilt.phoneSound', JSON.stringify(phoneSound)); } catch { /* just for this visit */ }
    if (!phoneSound[slot - 1]) remote.hum(slot, 0, 0);
    settingsView?.render(qualityPref, phoneSound, autoLevel);
  }
  else if (what === 'steer') {
    SFX.move(audio);
    autoLevel = d.v === 'auto';
    try { localStorage.setItem('tilt.steer', autoLevel ? 'auto' : 'classic'); } catch { /* just for this visit */ }
    settingsView?.render(qualityPref, phoneSound, autoLevel);
  }
  else if (what === 'start') press(0, 'gas');
  else if (what === 'joinkeys' && !lobby.seats.some((s) => s.slot === 101)) { SFX.confirm(audio); act({ t: 'join', slot: 101 }); }
  else if (mode === 'garage' && (what === 'prev' || what === 'next')) { press(slot, what); if (isDummy(slot)) act({ t: 'ready', slot }); } // a CPU stays ready
  else if (mode === 'garage' && what === 'assist') press(slot, 'drift');
  else if (mode === 'garage' && what === 'ready') press(slot, 'gas');
  else if (mode === 'garage' && what === 'unready') press(slot, 'brake');
  else if (mode === 'tracks' && picker !== null) {
    if (what === 'pick') { const m = menuReduce(menu, { t: 'pick', i: Number(d.i) }, menuOpen()); if (m !== menu) { SFX.move(audio); menu = m; courseAt = performance.now() + 350; } }
    else if (what === 'laps') { const m = menuReduce(menu, { t: 'setLaps', n: Number(d.n) }, menuOpen()); if (m !== menu) { SFX.move(audio); menu = m; } }
    else if (what === 'race') press(picker, 'gas');
    else if (what === 'back') press(picker, 'brake');
  } else if (mode === 'results' && what === 'continue') press(0, 'gas');
}
ui.addEventListener('click', (e) => {
  const t = (e.target as HTMLElement).closest<HTMLElement>('[data-act]');
  if (t) click(t.dataset.act!, t.dataset);
});
addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.code === 'Escape' && (mode === 'race' || mode === 'results' || mode === 'tracks')) { cup = null; return toGarage(); } // e.g. everyone's phone died
  if (mode === 'title' && (e.code === 'Enter' || e.code === 'Space')) return press(0, 'gas');
  KEYSETS.forEach((k, i) => {
    const slot = 101 + i;
    if (!lobby.seats.some((s) => s.slot === slot)) return;
    const b = e.code === k.camera ? 'camera' : e.code === k.gas ? 'gas' : e.code === k.brake ? 'brake' : e.code === k.item ? 'item' : e.code === k.drift ? 'drift' : e.code === k.right ? 'next' : e.code === k.left ? 'prev' : null;
    if (b) press(slot, b);
  });
});

// Tilt steps for menus: past ±0.5 steps once, then repeats every 350 ms while held. In the garage
// ready players are left alone, so resting the phone at an angle can't un-ready them.
const tiltAt = new Map<number, number>();
function menuTilt(now: number) {
  const who = mode === 'tracks' ? lobby.seats.filter((s) => s.slot === chooser(lobby.seats)) : mode === 'garage' ? lobby.seats.filter((s) => !s.ready) : [];
  for (const s of who) {
    const p = player(s.slot);
    if (!p?.connected) continue;
    const dir = p.steer > 0.5 ? 'next' : p.steer < -0.5 ? 'prev' : null;
    if (!dir) { tiltAt.delete(s.slot); continue; }
    if (now >= (tiltAt.get(s.slot) ?? 0)) { press(s.slot, dir); tiltAt.set(s.slot, now + 350); }
  }
}

// ---- Cup: the four courses in a row, points for each place ----
let cup: { course: number; totals: Totals; last: number[]; vehicles: Map<number, VehicleId>; tally: Tally } | null = null;
/** This cup race's counts for the end-of-cup awards (null outside a cup). */
let cupTally: ReturnType<typeof makeTally> | null = null;
/** Course select: every open course, then the cup card (always open). */
const menuOpen = () => [...openCourses(), true];
function startPick() {
  courseAt = 0;
  setCourse(menu.track);
  if (menu.track === COURSES.length) { cup = { course: 0, totals: {}, last: [], vehicles: new Map(), tally: new Map() }; setCourse(CUP_COURSES[0]); }
  startRace();
}

// ---- Race ----
let race: Race | null = null;
let assisted: boolean[] = [];
let layer: THREE.Group | null = null;
let karts: ReturnType<typeof buildKarts> | null = null;
let fx: ReturnType<typeof buildFx> | null = null;
let raceAudio: ReturnType<typeof makeRaceAudio> | null = null;
let hud: ReturnType<typeof mountHud> | null = null;
let cams: ChaseCam[] = [];
// Each seat's camera placement (Camera button), kept between races and visits.
const camChoice: Record<number, number> = (() => { try { return JSON.parse(localStorage.getItem('tilt.cam') ?? '{}') ?? {}; } catch { return {}; } })();
function cycleCam(seat: number) {
  const i = race?.racers.findIndex((r) => r.seat === seat) ?? -1;
  if (i < 0 || !cams[i]) return;
  const n = ((camChoice[seat] ?? 0) + 1) % CAM_PRESETS.length;
  camChoice[seat] = n;
  cams[i].preset = CAM_PRESETS[n];
  hud?.note(i, `Camera: ${CAM_PRESETS[n].name}`);
  try { localStorage.setItem('tilt.cam', JSON.stringify(camChoice)); } catch { /* just for this visit */ }
}
let filters: SteerFilter[] = [];
let inputs: Input[] = [];
let prev: KartState[] = [];
let speedFx: number[] = [];
let holdUntil: number[] = []; // per view: its camera holds still until then (the hit-stop when you're hit)
let finalStandings: Racer[] = [];
const frameEvents: RaceEvent[] = []; // every tick's events this frame (a frame can run several ticks)
let satNow = SAT; // the grade's saturation, eased toward the final-lap boost
// Photo finish: a rolling record of the race, the clip cut from it, and the replay playing it.
const recorder = new Recorder();
let photoClip: KartState[][] | null = null;
let replay: { clip: KartState[][]; seats: number[]; started: number; banner: HTMLElement } | null = null;
const replayCam = new THREE.PerspectiveCamera(38, 1, 0.1, 1200);
/** Small thrills glow around the player's own view in their colour (no words: text is kept for major moments like HIT!). */
const GLOWS: Partial<Record<RaceEvent['t'], string>> = { start: '#7dff8a', trick: '#ffd23f', near: '#ffffff' };
const BLOCK_GLOW = '#4cc9f0', MISS_GLOW = '#9fb2c8'; // your shield held / your shot was blocked
const HIT_HOLD_MS = 70, HIT_FOV = 4, RESPAWN_JUMP = 15; // victim's view holds; attacker's view widens (deg); a move this far in a tick is a respawn (m)
const snap = (k: KartState) => ({ ...k });
const PODIUM_DOLLY_MS = 1800;
const at = { x: 0, y: 0, z: 0, heading: 0 }; // a view's interpolated kart pose (reused every frame)

function startRace() {
  const seats = lobby.seats.filter((s) => s.connected);
  if (seats.length === 0) return;
  // Auto: 4 players is the target on High; 5-6 race on Low from the start (no mid-race step-down hitch).
  governor.setInterval(menuInterval()); // judge the race against this screen's refresh rate
  go('race');
  recorder.clear(); photoClip = null;
  cupTally = cup ? makeTally(cup.tally) : null;
  race = new Race(track, seats.map((s) => ({ seat: s.slot, vehicle: s.vehicle })), (Math.random() * 2 ** 31) | 0, menu.laps);
  assisted = seats.map((s) => s.assist);
  layer = new THREE.Group();
  scene.add(layer);
  const colors = race.racers.map((r) => seatColor(r.seat, SLOT_COLORS));
  karts = buildKarts(race, layer, colors);
  if (world.quality === 'high') layer.traverse((o) => { if (castsShadow(o, 0)) makeCaster(o); }); // every kart part, however small
  fx = buildFx(layer, race.racers.length, colors.map((c) => new THREE.Color(c).getHex()));
  cams = race.racers.map((r) => { const c = new ChaseCam(); c.preset = CAM_PRESETS[camChoice[r.seat] ?? 0] ?? CAM_PRESETS[0]; return c; });
  filters = race.racers.map(() => new SteerFilter());
  inputs = race.racers.map(() => NEUTRAL);
  prev = race.racers.map((r) => snap(r.k));
  speedFx = race.racers.map(() => 0);
  holdUntil = race.racers.map(() => 0);
  raceFrames = 0; settled = false; governor.reset();
  // Compile every shader now (orbs, mines, flames, sparks...), not mid-race the first time one shows up.
  renderer.compile(scene, cams[0].camera);
  warmUp(scene, cams[0].camera);
  hud = mountHud(ui, track);
  // Each engine is panned by its view's screen column.
  const rects = layout(race.racers.length, innerWidth, innerHeight);
  raceAudio = makeRaceAudio(audio, race.racers.length, (i) => (rects[i] ? ((rects[i].x + rects[i].w / 2) / innerWidth * 2 - 1) * 0.7 : 0), phoneOwns);
  phoneAudio = makePhoneAudio(remote, phoneOwns);
}
let phoneAudio: ReturnType<typeof makePhoneAudio> | null = null;

// Draw everything once, hidden and off-screen things too (shields, drones, sparks, the far side of the course):
// otherwise each uploads and builds its GPU draw state mid-race the first time it shows, a 40-140 ms freeze on the
// UHD 770. Into the real frame target: the driver builds its shader variants per target, so a scrap target missed some.
function warmUp(root: THREE.Object3D, camera: THREE.Camera) {
  const undo: (() => void)[] = [];
  root.traverse((o) => {
    const im = o as THREE.InstancedMesh, g = (o as THREE.Mesh).geometry as THREE.InstancedBufferGeometry | undefined;
    if (!o.visible) { o.visible = true; undo.push(() => (o.visible = false)); }
    if (o.frustumCulled) { o.frustumCulled = false; undo.push(() => (o.frustumCulled = true)); }
    if (im.isInstancedMesh && im.count === 0) { im.count = 1; undo.push(() => (im.count = 0)); }
    if (g?.isInstancedBufferGeometry && g.instanceCount === 0) { g.instanceCount = 1; undo.push(() => (g.instanceCount = 0)); }
  });
  post.begin(); // the next frame clears it again
  // Twice, each with a shadow pass: three keys the shadow-pass shaders on the lights of the draw before, so the first
  // pass after a new world builds them for the old lights and the second for these (else a 200 ms build mid-race).
  for (let i = 0; i < 2; i++) { world.shadowFrame([camera]); renderer.render(scene, camera); }
  renderer.setRenderTarget(null);
  for (const f of undo) f();
}

function endRace() {
  syncWorld(); // a step to Low mid-race: its world now, between screens
  replay?.banner.remove(); replay = null; // Esc during the replay
  satNow = SAT; post.saturation = SAT; // Esc on the final lap
  hud?.destroy();
  hud = null;
  if (layer) { scene.remove(layer); disposeTree(layer); } // geometries, materials, textures made for this race (shared ones are kept)
  raceAudio?.stop();
  phoneAudio?.stop();
  phoneAudio = null;
  music.duck(false); // e.g. Esc during the countdown
  race = null; layer = null; karts = null; fx = null; raceAudio = null;
}

function toResults() {
  finalStandings = race!.standings();
  const vehicles = new Map(finalStandings.map((r) => [r.seat, r.vehicle]));
  let top = finalStandings.slice(0, 3).map((r) => ({ seat: r.seat, vehicle: r.vehicle }));
  let cupView: Parameters<typeof mountResults>[2];
  if (cup) {
    cup.last = finalStandings.map((r) => r.seat);
    for (const r of finalStandings) cup.vehicles.set(r.seat, r.vehicle); // the podium shows what they last raced
    cup.totals = addRace(cup.totals, cup.last);
    cupTally?.end(cup.last); cupTally = null;
    const final = cup.course === CUP_COURSES.length - 1, order = cupOrder(cup.totals, cup.last);
    cupView = { race: cup.course + 1, of: CUP_COURSES.length, totals: cup.totals, order, final, awards: final ? giveAwards(cup.tally, order) : undefined };
    if (final) top = order.slice(0, 3).map((seat) => ({ seat, vehicle: cup!.vehicles.get(seat) ?? vehicles.get(seat) ?? 'buggy' }));
  }
  endRace();
  go('results');
  resultsView = mountResults(ui, SLOT_COLORS, cupView);
  // The podium: top three on their blocks, cheering.
  const blocks = podiumBlocks();
  stage.scene.add(blocks);
  const spots = [[0, 1.6], [-2.75, 1.1], [2.75, 0.75]];
  const podiumKarts = top.map((r, i) => {
    const d = displayKart(r.vehicle, seatColor(r.seat, SLOT_COLORS), raceNumber(r.seat));
    d.root.position.set(spots[i][0], spots[i][1], 0);
    d.root.rotation.y = (spots[i][0] === 0 ? 0 : -Math.sign(spots[i][0]) * 0.35);
    stage.scene.add(d.root);
    return d;
  });
  podium = { blocks, karts: podiumKarts };
}

function readInputs(r: Race): Input[] {
  return r.racers.map((x, i) => {
    const raw = isKeys(x.seat) ? fromKeys(keys, x.seat - 101) : isDummy(x.seat) ? autopilot(x.k, r.track, VEHICLES[x.vehicle], branchPick(x.seat, x.lap)) : fromPlayer(player(x.seat), autoLevel);
    const input = { ...raw, steer: filters[i].next(raw.steer) };
    return assisted[i] ? applyAssist(input, x.k, r.track, VEHICLES[x.vehicle]) : input;
  });
}

function status(r: Race): SeatStatus[] {
  return r.racers.map((x) => {
    const p = player(x.seat);
    const phone = x.seat <= 6;
    return { name: seatName(x.seat), color: seatColor(x.seat, SLOT_COLORS), connected: !phone || !!p?.connected, relay: phone && p?.path === 'relay' };
  });
}

// ---- Cameras ----
const menuCam = new THREE.PerspectiveCamera(55, 1, 0.1, 1200);
let mapSize = 1;
const mapCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 2000);
/** Overhead map camera for the 3-player spare quarter, framed on the track's bounding box. */
function frameMap() {
  const box = new THREE.Box3().setFromPoints(track.samples.map((s) => new THREE.Vector3(s.x, s.y, s.z)));
  const mid = box.getCenter(new THREE.Vector3()), dim = box.getSize(new THREE.Vector3());
  mapSize = Math.max(dim.x, dim.z) * 0.55;
  mapCam.position.set(mid.x, 600, mid.z);
  mapCam.up.set(0, 0, -1);
  mapCam.lookAt(mid.x, 0, mid.z);
}
frameMap();
// Dev: ?course=battery|snowglobe|gearworks starts on that course.
const startCourse = COURSES.findIndex((c) => c.id === params.get('course'));
if (startCourse > 0) { menu = { ...menu, track: startCourse }; setCourse(startCourse); }

/** The camera behind the menus: a drift over the grid (title), an orbit (garage, results), a flyover (course select). */
function placeMenuCam(time: number, aspect: number) {
  if (mode === 'tracks') {
    const s = (time * 22) % track.length, p = track.at(s), q = track.at(s + 30);
    menuCam.position.set(p.x - p.tz * 14, p.y + 16, p.z + p.tx * 14);
    menuCam.lookAt(q.x, q.y, q.z);
  } else if (mode === 'title') {
    const p = track.at(track.length - 10);
    const a = Math.sin(time * 0.12) * 0.5;
    menuCam.position.set(p.x + Math.sin(a + 0.6) * 14, p.y + 3.2, p.z + Math.cos(a + 0.6) * 14 + 6);
    menuCam.lookAt(p.x, p.y + 1.2, p.z - 2);
  } else {
    const p = track.at(0);
    menuCam.position.set(p.x + Math.sin(time * 0.15) * 40, p.y + 14, p.z + Math.cos(time * 0.15) * 40);
    menuCam.lookAt(p.x, p.y, p.z);
  }
  menuCam.aspect = aspect;
  menuCam.updateProjectionMatrix();
}

// ---- Frame loop ----
let acc = 0, last = performance.now(), size = '', autoAt = 0, courseAt = 0;
// The screen's frame interval, from recent menu frames (median, so hitches don't count).
const menuDeltas: number[] = [];
const menuInterval = () => { const s = [...menuDeltas].sort((a, b) => a - b); return s[s.length >> 1] ?? 1000 / 60; };
const stats = params.has('stats') ? makeStats(ui, renderer) : null;
if (stats) noteFrame = stats.note;

function frame(now: number) {
  stats?.frame(now - last, now); // reports the previous frame, after its draw calls were counted
  const dt = Math.max(0, Math.min(now - last, 250)) / 1000;
  last = now;
  const w = innerWidth, h = innerHeight, time = now / 1000;
  // Low: the canvas at 1x CSS pixels and the browser stretches it (owner, 2026-12-12: a 150% laptop, slow on Low).
  const pr = step.quality === 'low' ? Math.min(1, devicePixelRatio) : pixelRatio(devicePixelRatio, w, h);
  if (size !== `${w}x${h}x${pr}`) { renderer.setPixelRatio(pr); renderer.setSize(w, h); size = `${w}x${h}x${pr}`; }
  post.setSize(w, h, renderScale(step, pr, scaleParam)); // sharper on a high-DPI screen at High only
  post.begin();
  renderer.info.reset();
  menuTilt(now);
  if (mode !== 'race') { menuDeltas.push(dt * 1000); if (menuDeltas.length > 120) menuDeltas.shift(); }

  if (mode === 'title') titleView?.render(lobby.seats.filter((s) => s.connected).map((s) => tag(s.slot)));
  if (mode === 'garage') {
    act({ t: 'tick', now });
    garageView?.render(lobby, now);
  }
  checkRecenters();
  if (mode === 'garage') {
    if (lobby.startAt !== null && now >= lobby.startAt) { SFX.confirm(audio); go('tracks'); }
  }
  if (mode === 'tracks') {
    const c = chooser(lobby.seats);
    tracksView?.render(menu, c === null ? null : tag(c));
    if (courseAt && now >= courseAt) { courseAt = 0; setCourse(menu.track); }
    if (c === null) cup = null;
    if (c === null) toGarage();
    // Dev: only autopilot seats -> the course is picked for them.
    else if (isDummy(c)) { autoAt ||= now + 1200; if (now > autoAt) { autoAt = 0; startPick(); } }
  }

  world.update(race, time);
  if (race && karts && fx) {
    // Judge the machine from early in the countdown, and settle it just before GO: a step to Low swaps the world
    // (a hitch of a few hundred ms), so it happens under the countdown. Later step-downs leave the world for the next screen.
    const counting = race.phase === 'countdown';
    if (++raceFrames > SKIP && (!counting || race.tick >= 30)) { const s = governor.frame(dt * 1000); if (s !== null) applyStep(STEPS[s], counting); }
    if (counting && !settled && race.tick >= COUNTDOWN - 20) { settled = true; const s = governor.settle(); if (s !== null) applyStep(STEPS[s]); }
    const run = ticksToRun(acc + dt * 1000);
    acc = run.accMs;
    frameEvents.length = 0;
    for (let t = 0; t < run.ticks; t++) {
      race.racers.forEach((r, i) => { if (prev[i]) Object.assign(prev[i], r.k); else prev[i] = snap(r.k); }); // reused: no garbage per tick
      inputs = readInputs(race);
      race.step(inputs);
      frameEvents.push(...race.events);
      if (stats) for (const e of race.events) if (e.t === 'go') stats.reset(); else stats.note(e.t === 'fire' ? `fire:${e.kind}` : e.t);
      recorder.push(race.tick, race.racers.map((r) => r.k));
      const ph = race.photo;
      if (ph && !photoClip && race.tick >= ph.ticks[1] + PHOTO_AFTER) photoClip = recorder.clip(ph.ticks[0] - PHOTO_BEFORE, ph.ticks[1] + PHOTO_AFTER);
      // Camera shake: walls, hits, and hard landings.
      for (const e of race.events) {
        const i = race.racers.findIndex((r) => r.seat === (e as { seat?: number }).seat);
        if (i >= 0 && e.t === 'wall') cams[i].shake(0.2);
        if (i >= 0 && e.t === 'hit') { cams[i].shake(0.5); holdUntil[i] = now + HIT_HOLD_MS; hud?.flash(i); if (e.by === -1) karts?.hop(i); }
        if (i >= 0 && e.t === 'block') hud?.glow(i, BLOCK_GLOW);
        // The attacker learns it landed (or that a shield took it).
        if (e.t === 'hit' || e.t === 'block') {
          const a = race.racers.findIndex((r) => r.seat === e.by);
          if (a >= 0 && a !== i && e.t === 'hit') { hud?.callout(a, 'HIT!', '#ff5a4d'); cams[a].pulse(HIT_FOV); }
          else if (a >= 0 && a !== i) hud?.glow(a, MISS_GLOW);
        }
        // Small thrills glow around that player's view.
        const glow = GLOWS[e.t];
        if (i >= 0 && glow) hud?.glow(i, glow);
      }
      // A respawn: cut the camera to the kart (no flight across the map) behind a quick flash.
      race.racers.forEach((r, i) => { if (Math.hypot(r.k.x - prev[i].x, r.k.z - prev[i].z) > RESPAWN_JUMP) { cams[i].cut(); hud?.flash(i); } });
      race.racers.forEach((r, i) => { if (prev[i].air && !r.k.air && prev[i].vy < -6) cams[i].shake(0.25); });
    }
    // Music: lower under the countdown, a touch faster once the leader is on the final lap.
    music.duck(race.phase === 'countdown');
    const finalLap = race.racers.some((r) => r.lap >= race!.laps - 1) && race.laps > 1 && race.phase === 'racing';
    music.rate(finalLap ? FINAL_LAP_RATE : 1);
    audio.mix(mixLevels(race.phase, finalLap));
    // Stronger colours on the final lap, eased in.
    satNow += ((finalLap ? SAT_FINAL : SAT) - satNow) * (1 - Math.exp(-dt * 2));
    post.saturation = satNow;
    if (race.phase === 'done' && !replay) {
      satNow = SAT; post.saturation = SAT;
      const ph = race.photo, clip = ph && (photoClip ?? recorder.clip(ph.ticks[0] - PHOTO_BEFORE, ph.ticks[1] + PHOTO_AFTER)); // all in already: cut what there is
      if (ph && clip && clip.length > 1) startReplay(clip, ph.seats, now); // a close finish: watch it again, slowly
      else toResults(); // this frame then draws the results (no blank frame)
    }
  }
  if (race && karts && replay) { drawReplay(replay, now, w, h, time); return; }
  if (race && karts && fx) {
    const alpha = acc / STEP_MS;

    karts.update(race, prev, alpha, dt);
    fx.update(race, prev, alpha, dt, time, frameEvents);
    raceAudio?.update(race, frameEvents, dt);
    phoneAudio?.update(race, frameEvents, now);
    cupTally?.frame(frameEvents, race.racers, race.phase === 'racing');
    const rects = layout(race.racers.length, w, h);
    world.shadowFrame(cams.map((c) => c.camera)); // where the cameras were last frame: one shadow pass for every view
    rects.forEach((r, i) => {
      const k = race!.racers[i].k, p = prev[i];
      at.x = p.x + (k.x - p.x) * alpha; at.y = p.y + (k.y - p.y) * alpha; at.z = p.z + (k.z - p.z) * alpha;
      at.heading = p.heading + Math.atan2(Math.sin(k.heading - p.heading), Math.cos(k.heading - p.heading)) * alpha;
      cams[i].setAspect(r.w / r.h);
      const fin = race!.racers[i].finish;
      cams[i].swing = swingPose(race!.tick + alpha, fin === null ? -1 : (race!.tick - fin) / 60);
      if (now >= (holdUntil[i] ?? 0)) cams[i].update(k, at, inputs[i]?.back ?? false, dt);
      post.view(r.x, r.y, r.w, r.h);
      karts!.lod(cams[i].camera, i);
      world.fadeHazards(cams[i].camera.position, at, i, dt);
      renderer.render(scene, cams[i].camera);
      const want = speedAmount(k.boost);
      speedFx[i] += (want - speedFx[i]) * (1 - Math.exp(-dt * 6));
    });
    if (rects.length === 3) {
      // 3 players leave a spare quarter: show the whole track from above.
      post.view(w / 2, h / 2, w / 2, h / 2);
      mapCam.left = -mapSize * (w / h); mapCam.right = mapSize * (w / h); mapCam.top = mapSize; mapCam.bottom = -mapSize;
      mapCam.updateProjectionMatrix();
      // Seen from 600 m up, fog would wash the map out: thin it to nothing (same shaders, no recompile), and blow the karts up so they show.
      const fog = scene.fog as THREE.FogExp2, d = fog.density;
      fog.density = 0;
      karts.mapMode(true);
      renderer.render(scene, mapCam);
      karts.mapMode(false);
      fog.density = d;
    }
    const views = rects.map((rect, i) => ({ rect, speed: speedFx[i] ?? 0 }));
    if (rects.length === 3) views.push({ rect: { x: w / 2, y: h / 2, w: w / 2, h: h / 2 }, speed: 0 }); // the map gets its own vignette
    post.end(views, time);
    hud?.update(race, rects, status(race));
    return;
  }

  // Menus: the course behind, plus 3D extras drawn into their boxes.
  audio.mix(mixLevels('menu', false));
  placeMenuCam(time, w / h);
  post.view(0, 0, w, h);
  world.shadowFrame([menuCam]);
  renderer.render(scene, menuCam);
  for (const [i, d] of diorama.entries()) d.animate(time + i, i === 1 ? 'smirk' : 'happy');
  if (mode === 'garage' && garageView) drawTurntables(garageView.stages(), time);
  if (mode === 'results' && resultsView && podium) {
    resultsView.render(finalStandings, now - enteredAt > 3000);
    podium.karts.forEach((k, i) => k.animate(time + i, 'cheer'));
    // A dolly in on the podium as the results come up.
    const u = Math.min(1, (now - enteredAt) / PODIUM_DOLLY_MS), e = 1 - (1 - u) ** 3;
    stage.camera.position.set(0, 4.2 + 2.5 * (1 - e), 17 + 10 * (1 - e));
    stage.camera.lookAt(0, 1.7, 0);
    drawInto(resultsView.stage);
  }
  post.end([{ rect: { x: 0, y: 0, w, h }, speed: 0 }], time);
}

/** Photo finish: hide the HUD and play the close finish back slowly, side-on at the line. */
function startReplay(clip: KartState[][], seats: number[], now: number) {
  hud!.hidden = true;
  raceAudio?.stop(); phoneAudio?.stop(); // engines and phone hums: quiet while it plays
  const banner = document.createElement('div');
  banner.className = 'photo chunky';
  banner.innerHTML = 'PHOTO FINISH<small>Replay</small>';
  ui.append(banner);
  replay = { clip, seats, started: now, banner };
}

function drawReplay(r: NonNullable<typeof replay>, now: number, w: number, h: number, time: number) {
  const at = replayAt(r.clip.length, (now - r.started) / 1000);
  if (!at) { r.banner.remove(); replay = null; hud!.hidden = false; toResults(); return; }
  const prevK = r.clip[at.i], next = r.clip[at.i + 1];
  const shown = { ...race!, racers: race!.racers.map((x, j) => ({ ...x, k: next[j] })) } as Race;
  karts!.update(shown, prevK, at.alpha, 1 / 60 * REPLAY_SPEED);
  fx!.update(shown, prevK, at.alpha, 1 / 60 * REPLAY_SPEED, time, []); // flames and wind lines follow the replayed karts
  // Side-on at the line, looking at the middle of the two who were close.
  const idx = r.seats.map((s) => race!.racers.findIndex((x) => x.seat === s)).filter((j) => j >= 0);
  let mx = 0, my = 0, mz = 0;
  for (const j of idx) { const a = prevK[j], b = next[j]; mx += a.x + (b.x - a.x) * at.alpha; my += a.y + (b.y - a.y) * at.alpha; mz += a.z + (b.z - a.z) * at.alpha; }
  mx /= idx.length; my /= idx.length; mz /= idx.length;
  const line = race!.track.at(0), side = race!.track.halfWidthAt(0) + 6;
  replayCam.position.set(line.x - line.tz * side, line.y + 2.2, line.z + line.tx * side);
  replayCam.lookAt(mx, my + 0.6, mz);
  replayCam.aspect = w / h; replayCam.updateProjectionMatrix();
  post.view(0, 0, w, h);
  karts!.lod(replayCam, 0);
  world.shadowFrame([replayCam]);
  renderer.render(scene, replayCam);
  post.end([{ rect: { x: 0, y: 0, w, h }, speed: 0 }], time);
}

/** Draw the stage scene into a DOM box. */
function drawInto(box: HTMLElement, backdrop?: THREE.ColorRepresentation) {
  const r = box.getBoundingClientRect();
  if (r.width < 4 || r.height < 4) return;
  stage.draw(renderer, () => post.view(r.left, r.top, r.width, r.height), r.width / r.height, backdrop);
}

const backdrop = new THREE.Color(), INK_COLOR = new THREE.Color(0x1d1b2e);
const TABLE_POP = 0.35; // s: a new pick's drop onto the turntable
const TABLE_MARGIN = 1.1, TABLE_DISC = 2; // framing room; the disc's outer radius (m)
const TABLE_VIEW = new THREE.Vector3(0, 0.3, 1).normalize();
const fitBox = new THREE.Box3();
/** What must stay in frame as the kart spins: the half-width (the disc, or the kart's widest turn if wider), the half-height
 *  as seen from the camera's slight downward angle (helmet to disc rim), and the point to aim at. */
function turntableFit(dk: DisplayKart): { w: number; h: number; aim: THREE.Vector3 } {
  dk.root.scale.setScalar(1); dk.root.rotation.set(0, 0, 0);
  fitBox.setFromObject(dk.root);
  const w = Math.max(TABLE_DISC, Math.hypot(Math.max(-fitBox.min.x, fitBox.max.x), Math.max(-fitBox.min.z, fitBox.max.z)));
  const top = fitBox.max.y, tilt = Math.asin(TABLE_VIEW.y);
  // From above, the disc's near and far rims show above and below its centre by w·sin(tilt).
  const hi = top * Math.cos(tilt), lo = -w * Math.sin(tilt);
  return { w, h: (hi - lo) / 2 + w * Math.sin(tilt) * 0.5, aim: new THREE.Vector3(0, (top + 0) / 2, 0) };
}
/** Garage: each seat's kart and driver on a turntable, in its card. */
function drawTurntables(boxes: Map<number, HTMLElement>, time: number) {
  for (const s of lobby.seats) {
    const have = showKarts.get(s.slot);
    if (!have || have.vehicle !== s.vehicle) {
      have?.dk.dispose();
      const dk = displayKart(s.vehicle, seatColor(s.slot, SLOT_COLORS), raceNumber(s.slot));
      const table = have?.table ?? turntable(seatColor(s.slot, SLOT_COLORS));
      stage.scene.add(dk.root, table);
      showKarts.set(s.slot, { vehicle: s.vehicle, dk, table, at: time, fit: turntableFit(dk) });
    }
  }
  for (const [slot, { dk, table, at, fit }] of showKarts) {
    const box = boxes.get(slot), seat = lobby.seats.find((x) => x.slot === slot);
    if (!box || !seat) continue;
    // Framed a little from above, as close as the card allows with all of the kart, driver and disc in view, helmet included.
    const r = box.getBoundingClientRect(), tv = Math.tan(THREE.MathUtils.degToRad(stage.camera.fov / 2)), th = tv * (r.width / Math.max(1, r.height));
    const dist = TABLE_MARGIN * Math.max(fit.w / th, fit.h / tv) + fit.w * 0.5; // + the near rim's half-width: it sits closer than the aim
    stage.camera.position.copy(TABLE_VIEW).multiplyScalar(dist).add(fit.aim);
    stage.camera.lookAt(fit.aim);
    for (const o of showKarts.values()) { o.dk.root.visible = o.dk === dk; o.table.visible = o.table === table; }
    const spin = time * 0.7 + slot;
    // A new pick drops onto the disc: a quick overshoot from 70% size.
    const f = Math.min(1, (time - at) / TABLE_POP), pop = 1 - 0.3 * Math.cos(f * Math.PI * 1.5) * (1 - f);
    dk.root.scale.setScalar(pop);
    dk.root.rotation.y = table.rotation.y = spin;
    dk.animate(time + slot, seat.ready ? 'cheer' : 'happy');
    drawInto(box, backdrop.set(seatColor(slot, SLOT_COLORS)).lerp(INK_COLOR, 0.55));
  }
}

go(dummies > 0 ? 'garage' : 'title');
renderer.setAnimationLoop(frame);
// ?tune=1: the look-tuning panel (lil-gui) and frame overlay, a separate download the normal game never fetches.
if (params.has('tune')) void import('./dev/tune.ts').then((m) => m.mountTune(renderer));
// Dev hook: drive frames from the console/tests even when the tab is in the background.
// Dev hooks (dev server, or ?dev / ?stats for measuring a build): drive frames from scripts.
if (import.meta.env.DEV || params.has('dev') || params.has('stats')) {
  Object.assign(window, { remote, frame, keys, renderer, scene, audio, music, act });
  Object.defineProperties(window, { race: { get: () => race }, lobby: { get: () => lobby }, mode: { get: () => mode }, cams: { get: () => cams }, world: { get: () => world }, qualityStep: { get: () => governor.step } });
}

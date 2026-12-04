# Tilt Rally: look and sound, Stage A (look test), implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild the race's look and sound so the user can judge the art direction: Clockwork Coast fully dressed, a polished Buggy with its wind-up robot, cartoon shading with outlines, a post-processing pass with speed effects, the new race HUD and the core race sounds. Deployed for the user's look check.

**Architecture:** The sim stays as it is, apart from a small item roulette delay. Everything visual is replaced under `src/render/`:
- `style.ts` (cartoon materials and outlines)
- `textures.ts` (canvas-made textures)
- `models/` (kart and robot)
- `world/` (track dressing)
- `post.ts` (one full-screen composite)

`src/audio/` is new (Web Audio mixer, engines, effects). Pure helpers (face choice, minimap path, engine mapping, speed-lines amount) are unit tested. Everything visual is verified with screenshots against the spec's quality bar.

**Tech Stack:** TypeScript 7, Vite 8, three 0.187 (`RoundedBoxGeometry`, `mergeGeometries` from `three/examples/jsm`), Web Audio, node test runner.

**Spec:** `docs/superpowers/specs/2026-12-05-look-and-sound-design.md` (builds on `2026-12-04-tilt-rally-design.md`).

## Global Constraints

- No Blender, and no downloaded models, textures or sounds. Everything is made in code. The one exception is the Lilita One font, loaded at runtime from Google Fonts.
- Original theme only (the Wind-Up Isles). Nothing copied from the reference games' themes or characters.
- Performance bar: with 6 views at 1080p on the Intel UHD 770, Low averages ≤ 12 ms per frame. Measure with `?stats` and the Chrome low-power script, scratchpad `perf.mjs`.
- The sim never imports from render or audio. Sim changes need tests first.
- Ponytail: smallest complete change, small tests for non-trivial logic.
- Git: work on `feat/look-and-sound` (stacked on `feat/slice`). Commit and push freely. PR with a short why / what / risks. Don't merge. Ask before deploying.
- Vite's watcher on Windows can miss edits made by shell scripts. Use the Edit tool, or `touch` the file.

## Review Focus

1. **Audio before any click on the laptop.** Browsers block sound until a user gesture. The game must run silently until the first click or key press, then start sound with no errors or stutter. Tested in Task 7 (`AudioEngine` with no context stays a no-op).
2. **Item use during the roulette.** If Item is pressed while the roulette spins, nothing fires and the item isn't lost. It arrives when the roulette ends. Tested in Task 6.
3. **Every view counts: 1–6 views and every layout.** Post effects, speed lines and the HUD must line up with each view's rectangle, including the 3-player map quarter. Checked with screenshots for 1, 2, 4 and 6 views in Task 4 and Task 6.
4. **A tab left in the background for minutes, then brought back.** No burst of queued sounds and no particle explosion. Covered by Task 7's event handling (only the current tick's events play) and the `dt` caps that already exist.
5. **Low-end GPU.** The new shading and post-processing must stay under budget. Measured in Task 8. If it's over, apply the spec's cut order.

---

## File structure

```
index.html                     Lilita One font link; HUD and menu CSS restyled
src/tracks/coast.ts            Clockwork Coast (renamed from sunset.ts, same layout) + scenery data
src/sim/race.ts                item roulette: Racer.itemIn (ticks until usable)
src/render/style.ts            toon gradient ramp, toon materials, outline(mesh) back-face hull
src/render/textures.ts         canvas textures: asphalt, kerb, sand, grass, foam, capsule icon, face sheet
src/render/face.ts             faceFor(k, recent) -> Expression; face sheet layout (pure, tested)
src/render/models/kart.ts      buildKartModel(vehicle, color) -> KartModel (handles for animation)
src/render/models/robot.ts     buildRobot(color) -> Robot (head, face, key, arms)
src/render/karts.ts            uses models; animates wheels, steering, key, lean, face, squash
src/render/world/index.ts      buildWorld(track, scene, quality) -> { update(race, time) }
src/render/world/ground.ts     road, kerbs, shoulders, beach/grass terrain, sea shader
src/render/world/sky.ts        gradient sky, sun, instanced clouds, distant islands
src/render/world/props.ts      palms, bushes, rocks, fences, lighthouse, sailboats, crabs, start arch
src/render/world/capsules.ts   item capsules (instanced, spinning, glowing)
src/render/post.ts             off-screen render target, bloom, grade, vignette, per-view speed lines and blur
src/render/fx.ts               star sparks, boost flames, dust, landing puffs, hit stars, confetti
src/render/camera.ts           + shake(amount), landing and hit kicks
src/render/hud.ts              rewritten HUD: item roulette, lap and timer, place badge, minimap, speedometer, standings, banners
src/render/minimap.ts          minimapPath(track) -> SVG path + project(x, z) (pure, tested)
src/audio/engine.ts            AudioEngine: context, buses, compressor, unlock on gesture
src/audio/voices.ts            engineVoice(), engineParams(speed, top, boost) (pure part tested)
src/audio/sfx.ts               synthesised effects: beep, go, pickup, roulette tick, fire kinds, hit, screech, tier ping, boost, thud, boing, lap, final lap, finish
src/audio/race-audio.ts        maps race state and events to sounds each frame
src/main.ts                    wires post, audio, new HUD
test/face.test.ts, test/minimap.test.ts, test/audio.test.ts, test/race.test.ts (+roulette)
```

---

### Task 1: Style kit, textures, font and the Clockwork Coast rename

**Files:** Create `src/render/style.ts` and `src/render/textures.ts`. Move `src/tracks/sunset.ts` to `src/tracks/coast.ts`. Modify `index.html`, `src/main.ts` and the imports in the tests.

**Interfaces (produces):**
```ts
// style.ts
export function toonRamp(steps?: number): THREE.DataTexture;           // soft 3-4 band gradient map, NearestFilter
export const TOON: { solid: THREE.MeshToonMaterial; faceted: THREE.MeshToonMaterial }; // vertexColors, shared ramp
export function toon(opts: { color?: THREE.ColorRepresentation; map?: THREE.Texture; vertexColors?: boolean }): THREE.MeshToonMaterial;
export function outline(target: THREE.Mesh | THREE.InstancedMesh, thickness?: number, color?: number): THREE.Mesh | THREE.InstancedMesh;
  // back-face hull: same geometry (and instanceMatrix for instanced), MeshBasicMaterial side: BackSide,
  // onBeforeCompile pushes `transformed += normal * thickness` (default 0.04 m, colour 0x1d1b2e); returns the hull, already added as a sibling
// textures.ts — all CanvasTexture, RepeatWrapping, generated once
export const TEX: { asphalt(): THREE.Texture; kerb(): THREE.Texture; sand(): THREE.Texture; grass(): THREE.Texture; foam(): THREE.Texture; capsule(): THREE.Texture; faces(): THREE.Texture };
```
- The track's `id` becomes `'coast'` and its name `'Clockwork Coast'`. The `TrackDef` fields are unchanged. Scenery data gets its own field in Task 3.
- `index.html`:
  - Add `<link>` tags for Google Fonts Lilita One (`display=swap`).
  - Set `font-family: 'Lilita One', system-ui, sans-serif` for `#ui`.
  - Add the chunky text class `.chunky`: `paint-order: stroke fill`, a 0.14em `-webkit-text-stroke` in `#1d1b2e`, and a `text-shadow` of `0 0.08em 0 #1d1b2e`.

- [ ] **Step 1:** `git mv src/tracks/sunset.ts src/tracks/coast.ts`, then rename the export `sunset` to `coast` and update every import (`src/main.ts`, tests). Run `npm test`. Expected: all 52 pass.
- [ ] **Step 2:** Write `style.ts` and `textures.ts`. Textures:
  - **Asphalt:** 256² grey noise with darker speckles.
  - **Kerb:** red/white stripes with a soft edge.
  - **Sand:** warm noise with ripples.
  - **Grass:** two greens of noise with tiny flower dots.
  - **Foam:** white blobs on transparent.
  - **Capsule:** a yellow lightning-bolt icon on a white disc.
  - **Faces:** a 4×2 sheet of 128² cells, defined in Task 2.
- [ ] **Step 3: Scratch check.** In `main.ts` behind `?style`, show a rounded box with `TOON.solid` + `outline()`, and a plane per texture. Screenshot it, then remove the `?style` code. Expected: banded shading, an even dark outline, textures tile without seams.
- [ ] **Step 4:** `npm test && npm run typecheck`. **Commit:** `feat(look): toon style kit, canvas textures, Lilita One, Clockwork Coast rename`

### Task 2: Kart and wind-up robot models, faces and kart animation

**Files:** Create `src/render/face.ts`, `src/render/models/kart.ts` and `src/render/models/robot.ts`. Rewrite `src/render/karts.ts`. Test: `test/face.test.ts`.

**Interfaces:**
```ts
// face.ts (pure)
export type Expression = 'happy' | 'focus' | 'smirk' | 'dizzy' | 'boost' | 'hurt' | 'cheer' | 'static';
export const FACE_CELL: Record<Expression, [col: number, row: number]>; // 4x2 sheet
export function faceFor(k: KartState, finished: boolean, place: number): Expression;
  // priority: spin>0 -> 'dizzy'; finished -> place<=3 ? 'cheer' : 'happy'; boost>0 -> 'boost'; driftDir!==0 -> 'smirk'; speed>18 -> 'focus'; else 'happy'
// models/kart.ts
export interface KartModel { root: THREE.Group; body: THREE.Group; wheels: THREE.Object3D[]; frontPivots: THREE.Object3D[]; steering: THREE.Object3D; seat: THREE.Object3D; exhausts: THREE.Vector3[] }
export function buildKartModel(vehicle: VehicleId, color: string): KartModel;
// models/robot.ts
export interface Robot { root: THREE.Group; head: THREE.Object3D; key: THREE.Object3D; arms: THREE.Object3D[]; setFace(e: Expression): void }
export function buildRobot(color: string): Robot;
// karts.ts (same entry point as today)
export function buildKarts(race: Race, scene: THREE.Object3D, colors: string[]): { update(race: Race, prev: KartState[], alpha: number, dt: number): void };
```
- **Buggy:**
  - Body: a rounded tub in the slot colour, a white bumper front and back, side pods, a small rear spoiler, a front number plate.
  - Wheels: big black tyres (lathe profile with tread grooves) on chrome rims.
  - Hardware: twin exhaust pipes, a roll hoop.
  - Size: about 2.0 m long, 1.4 m wide.
- **Hot Rod:** made in Stage B. For now `buildKartModel('hotrod')` returns the Buggy model with a longer bonnet and bigger rear wheels, so both vehicles still race.
- **Robot:**
  - Torso: a capsule in white with a slot-colour chest panel.
  - Head: oversized, a rounded box about 0.75 m wide, with the face screen (a plane using the face-sheet UV cell), an antenna with a ball, and ear bolts.
  - Wind-up key: brass, on the back.
  - Arms: two capsules reaching the wheel.
- Everything uses `TOON` materials plus `outline()` on the body, the head and the tyres.
- **Animation in `karts.ts`:**
  - Wheels spin with speed. Front pivots and the steering wheel turn with the steer, using the heading change per tick as a proxy.
  - Body lean: roll from slip and drift, pitch from `vy`.
  - Squash on landing: scale y to 0.85 for 120 ms.
  - Key spin rate: `1 + speed/10`, ×4 when boosting, backwards while `spin > 0`.
  - Face expression from `faceFor`. Head bob on bumps.
  - Blob shadow stays as it is now.

- [ ] **Step 1: Write failing `face.test.ts`.**
  - Spin → `'dizzy'` even while boosting.
  - Finished in 2nd → `'cheer'`.
  - Finished in 5th → `'happy'`.
  - Boost → `'boost'`.
  - Drifting → `'smirk'`.
  - At speed → `'focus'`.
  - Standing → `'happy'`.
  - `FACE_CELL` cells are unique and within 4×2.
- [ ] **Step 2:** Run `npm test`. Expected: FAIL (module missing). **Step 3:** Implement `face.ts`. **Step 4:** `npm test`. Expected: PASS.
- [ ] **Step 5:** Write the models and the new `karts.ts`.
- [ ] **Step 6: Screenshots** with `?dummies=1&keys=1`: grid, drifting, boosting, and a close-up from the lobby orbit camera. Expected:
  - The kart and robot read as rounded, chunky and outlined, with no visible box corners.
  - The face changes when drifting and when hit.
  - The key spins.
- [ ] **Step 7:** `npm test && npm run typecheck`. **Commit:** `feat(look): buggy and wind-up robot models with faces and animation`

### Task 3: Dressing Clockwork Coast

**Files:** Create `src/render/world/{index,ground,sky,props,capsules}.ts`. Delete `src/render/world.ts` and `src/render/paint.ts` once nothing imports them. Modify `src/tracks/coast.ts` to add `scenery`.

**Interfaces:**
```ts
// tracks/coast.ts adds (render-only data; the sim ignores it)
export const coastScenery: { seaSide: -1 | 1; palms: number; bushes: number; fences: [from: number, to: number][]; lighthouse: number; pier: number; crabs: number[]; boats: number; islands: number };
// world/index.ts
export function buildWorld(track: Track, scene: THREE.Scene, quality: 'low' | 'high'): { update(race: Race | null, time: number): void };
```
- **Ground:**
  - Road ribbon UV-mapped along `s`, with the asphalt texture repeating every 8 m and a dashed centre line.
  - Kerbs: textured strips; a raised lip of 5 cm on corners.
  - Shoulder: sand on the sea side, grass inland.
  - Terrain mesh out to 120 m beside the road, blending sand into grass with distance from the sea.
  - Sea: a large plane with a shader (two-tone turquoise depth gradient, scrolling wave bands, a foam line where it meets the beach) and fog colour at distance.
- **Sky:**
  - A gradient sky dome: deep blue at the top, pale near the horizon, with a sun disc and glow.
  - About 40 cloud puffs, each 5–8 merged smooth spheres, instanced and drifting slowly. Two to three of them have a simple happy face.
  - Six distant floating islands: rounded rock bottoms, a grass top, a palm.
- **Props** (instanced wherever repeated):
  - palms with gently swaying fronds (vertex shader)
  - rounded bushes
  - rocks
  - white rounded fence posts with a rail, on both sides of the corners
  - a red and white striped lighthouse on the cliff
  - a wooden pier with a toy sailboat
  - 3 giant wind-up crabs that scuttle sideways back and forth near the road (keys spinning)
  - kites over the beach
  - the start/finish arch: rounded pillars, a checkered banner and a "TILT RALLY" sign (canvas text)
  - big rounded "building-block" hills inland, outlined
- **Capsules:** a translucent rounded capsule with a glowing core and the bolt icon facing out. It spins and bobs. On pickup it pops: scale out, then a respawn grow.
- Draw calls per view at High stay ≤ 90. Merge or instance everything else.

- [ ] **Step 1:** Implement ground and sky. Screenshot at the start and on the straight. Expected: textured road, sea with waves and foam, layered sky.
- [ ] **Step 2:** Implement props and capsules. Screenshots at the start, hairpin, lighthouse cliff, kicker crest and pier. Log `renderer.info.render.calls` for one view. Expected: ≤ 90 calls, and dense scenery near the road.
- [ ] **Step 3: Compare with the spec's quality bar** (composition, rounded models, colour and light, textured ground). Write down in the ledger what still falls short, and fix it now if it's cheap.
- [ ] **Step 4:** `npm test && npm run typecheck`. **Commit:** `feat(look): dress Clockwork Coast`

### Task 4: Post-processing and speed

**Files:** Create `src/render/post.ts`. Modify `src/main.ts` and `src/render/camera.ts`. Test: `test/post.test.ts` (pure helper).

**Interfaces:**
```ts
export function speedAmount(speed: number, top: number, boost: boolean): number; // 0..1: 0 below 55% of top, ramps to 0.7 at top, 1 when boosting (pure, tested)
export class Post {
  constructor(renderer: THREE.WebGLRenderer, quality: 'low' | 'high');
  setSize(w: number, h: number, scale: number): void;   // off-screen target = round(w*scale) x round(h*scale); MSAA 4 on high
  begin(): void;                                          // render views into the target
  end(views: { rect: Rect; speed: number }[], time: number): void; // composite to screen
}
// ChaseCam adds:
shake(amount: number): void; // decays over ~0.25 s; landing = 0.25, hit = 0.5, wall = 0.2
```
- **Composite shader:**
  - **Bloom:** a bright pass over luminance 0.8, then two blur passes at half resolution (quarter on Low).
  - **Grade:** saturation ×1.12 and a slight contrast curve.
  - **Vignette.**
  - **Per view** (up to 6 rects and speeds as uniforms):
    - radial blur toward the view's centre, scaled by its speed, sampled 6 times
    - white speed streaks (noise in polar coordinates, scrolling outward), drawn only above `speedAmount` 0.2
- The 3-player map quarter gets speed 0.

- [ ] **Step 1:** Write a failing `test/post.test.ts`:
  - `speedAmount(10, 28, false) === 0`
  - `speedAmount(28, 28, false)` ≈ 0.7
  - `speedAmount(5, 28, true) === 1`
  - the result is monotonic in speed

  Run it (Expected: FAIL), implement, run again (Expected: PASS).
- [ ] **Step 2:** Implement `Post` and wire it into `main.ts`. Lobby and results go through it too, with speed 0. Add camera shake on `wall`, `hit` and landing (`air` true→false with `vy < -6`).
- [ ] **Step 3: Screenshots** for 1, 2, 4 and 6 views while boosting. Expected:
  - streaks and blur sit inside each view and centre on it
  - glow on sparks and capsules
  - no seams between views
- [ ] **Step 4:** `npm test && npm run typecheck`. **Commit:** `feat(look): post-processing, speed lines, radial blur, camera shake`

### Task 5: Effects

**Files:** Modify `src/render/fx.ts`.

**Interfaces:** `buildFx(scene: THREE.Object3D, kartCount: number)` keeps its signature. `update(race, prev, alpha, dt, time)` adds the new effects.

Particles are billboarded quads in the existing fixed pool, emitted per sim tick (not per frame), with a soft round sprite texture from `textures.ts`.
- **Drift sparks:** star-shaped sprites in the tier colour, bright enough to bloom, from both rear wheels. Emission doubles at tier 3.
- **Boost:** a flame cone with a hot core and an additive glow sprite at each exhaust, flickering.
- **Dust:** sand-coloured off-road, grey puffs on landings.
- **Hit:** three small stars orbit the driver's head while `spin > 0`.
- **Confetti:** a burst when the kart finishes.
- **No sparks after the race:** emission stops once `race.phase === 'done'`. This was a deferred minor from checkpoint 2.

- [ ] **Step 1:** Implement. **Step 2:** Screenshots of a tier-3 drift, a boost, off-road dust, hit stars and a finish. **Step 3:** `npm test && npm run typecheck`. **Commit:** `feat(look): star sparks, boost flames, dust, hit stars, confetti`

### Task 6: Item roulette (sim) and the new HUD

**Files:** Modify `src/sim/race.ts`. Rewrite `src/render/hud.ts` and the HUD CSS in `index.html`. Create `src/render/minimap.ts`. Test: `test/race.test.ts` (roulette) and `test/minimap.test.ts`.

**Interfaces:**
```ts
// race.ts
Racer.itemIn: number;          // ticks until the held item can be used; set to ROULETTE on pickup
export const ROULETTE = 60;    // 1 s
// minimap.ts (pure)
export function minimapPath(track: Track, size: number, pad: number): { d: string; project(x: number, z: number): [number, number] };
  // fits the track's x/z bounds into size x size with pad, keeps aspect, north-up (z grows downward on screen)
// hud.ts
export function mountHud(root: HTMLElement, track: Track): { update(race: Race, rects: Rect[], status: SeatStatus[], dt: number): void; destroy(): void };
```
**HUD contents** (per the spec):
- **Item slot:** a rounded panel top-left. While `itemIn > 0` it spins through the item icons, then lands with a pop. The uses badge shows ×3.
- **Lap and timer:** "LAP n/3" in `.chunky` with the race timer `m:ss.cc`, top-right.
- **Place badge:** bottom-right, with the robot face icon (a CSS sprite from the face sheet's data URL). It bounces on change.
- **Minimap:** an SVG path in a rounded frame, coloured dots, your own dot bigger.
- **1–2 views only:** a speedometer arc and the standings strip.
- **Banners and countdown:**
  - "FINAL LAP!" and "FINISH!" banners.
  - The 3-2-1-GO countdown with scale pops.
- **Name tag:** the player's name in their colour.
- **Sizing:** scales from the view height, keeping the write-on-change `put()` helper.

- [ ] **Step 1:** Write failing tests:
  - **Roulette:** a racer picks up a capsule, so `itemIn === ROULETTE`. Item pressed (rising edge) during the roulette → no `fire` event and the item is kept. After 60 ticks a new press fires.
  - **Minimap:** every projected sample lies within `[pad, size - pad]`, and the start sample and the sample at `s = L/2` project to different points.

  Run them. Expected: FAIL.
- [ ] **Step 2:** Implement the roulette in `race.ts` (decrement per tick; block use while > 0) and `minimap.ts`. Run `npm test`. Expected: PASS.
- [ ] **Step 3:** Rewrite `hud.ts` and the CSS. Screenshots for 1, 2, 4 and 6 views mid-race, plus the countdown and the final lap. Expected: readable at 640×540, and nothing overlaps the place badge or the minimap.
- [ ] **Step 4:** `npm test && npm run typecheck`. **Commit:** `feat(look): item roulette and the new race HUD`

### Task 7: Race sound

**Files:** Create `src/audio/{engine,voices,sfx,race-audio}.ts`. Modify `src/main.ts` and `index.html` (the "click for sound" hint). Test: `test/audio.test.ts`.

**Interfaces:**
```ts
// voices.ts (pure part)
export function engineParams(speed: number, top: number, boost: boolean): { freq: number; cutoff: number; gain: number };
  // freq 55 Hz idle -> 190 Hz at top (+25% boost); cutoff 600 -> 3200 Hz; gain 0.05 idle -> 0.12 at top (+0.04 boost), x 1/sqrt(karts)
// engine.ts
export class AudioEngine {
  ctx: AudioContext | null;            // null until unlock()
  music: GainNode | null; sfx: GainNode | null;
  unlock(): void;                       // called from the first click/keydown; creates the context, buses, compressor
}
// race-audio.ts
export function makeRaceAudio(a: AudioEngine, kartCount: number, panFor: (i: number) => number): { update(race: Race, events: RaceEvent[], dt: number): void; stop(): void };
```
- **Effects** (in `sfx.ts`, each a short recipe of oscillators, noise and envelopes):
  - countdown beeps 3× (440 Hz) and GO (880 Hz with a chord)
  - pickup ding and roulette ticks
  - Nitro whoosh (rising noise)
  - orb zap (FM blip)
  - mine thunk
  - hit crash with a spin warble
  - drift-start screech (band-passed noise held while drifting)
  - tier ping, rising (660 / 880 / 1175 Hz)
  - boost burst
  - wall thud
  - landing boing
  - lap ding, final-lap jingle, finish fanfare
  - wind-up ratchet on GO
- **Engines:** each kart has its own engine, panned by view column. Updated every frame from `engineParams`.
- **No backlog:** sounds play only for the current frame's `race.events`. Events from frames that weren't drawn are dropped, so a long stall can't release a burst (Review Focus 4).
- **No sound until a click:** until `unlock()`, `AudioEngine.ctx` is null and every call is a no-op (Review Focus 1). The lobby shows "Click or press any key for sound" until then.

- [ ] **Step 1:** Write failing `test/audio.test.ts`:
  - `engineParams` is monotonic in speed.
  - At speed 0, `freq === 55`. At top speed with no boost, `freq === 190`. With boost, `freq` is 25% higher.
  - Gain with 6 karts is below gain with 1.
  - `new AudioEngine()` has `ctx === null`, and `makeRaceAudio` on it returns an `update` that doesn't throw.

  Run it (Expected: FAIL), implement `voices.ts` and the null-safe parts, run again (Expected: PASS).
- [ ] **Step 2:** Implement the synthesis and wiring. **Manual check** in the pane: click once, race with `?keys=1&dummies=3`, and listen for every effect in the list by triggering it. Record the pass/fail list in the ledger. The audio element and output can't be screenshotted, so inspect `AudioContext.state === 'running'` and node counts.
- [ ] **Step 3:** `npm test && npm run typecheck`. **Commit:** `feat(sound): engines and race sound effects`

### Task 8: Performance, review, deploy for the look check

**Files:** none new. Fixes only.

- [ ] **Step 1: Measure.** Run `perf.mjs` with `?dummies=6&stats&quality=low` and `quality=high`, both at 1080p on the UHD 770.
  - Low must average ≤ 12 ms. High is reported as measured.
  - If Low is over: add the render-scale step-down (≥ 75%), then cut in the spec's order. Re-measure.
  - Note: `?quality` and the auto step-down belong to Stage B. In Stage A, `Post` takes the quality from `?quality` (default `high`), and render scale comes from `?scale` (default 1) for this measurement.
- [ ] **Step 2: One review checkpoint.** A fresh reviewer goes over the Stage A branch range, with this plan's Review Focus. Fix Critical and Important findings test-first. Defer Minors to the ledger.
- [ ] **Step 3:** Push and open a PR into `feat/slice` with screenshots (1, 2, 4 and 6 views, plus close-ups of the kart, the drift and the HUD) and the performance table.
- [ ] **Step 4:** **Ask the user before deploying** the game (`npm run deploy`). Wii-Phone needs no change. After their OK, deploy, and give the URL with a short look-check list:
  - kart and robot
  - world
  - speed feel
  - HUD
  - sounds
  - anything that still looks cheap

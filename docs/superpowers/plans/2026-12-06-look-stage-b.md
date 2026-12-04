# Tilt Rally: look and sound, Stage B (menus, music, quality), implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The rest of the look-and-sound spec: title screen, garage with 3D turntables, track select with laps, results podium, menu sounds, music wiring, and the quality setting with automatic step-down.

**Architecture:** Screens become small modules under `src/screens/`, each a DOM overlay plus, where needed, a 3D layer rendered through `Post.view()` into its own rectangle. Pure logic (menu reducer, music choice, quality governor, laps in `Race`) is unit tested. `main.ts` keeps the state machine: title → garage → track select → race → results → garage.

**Tech Stack:** as Stage A (three 0.187, Vite 8, Web Audio, node test runner).

**Spec:** `docs/superpowers/specs/2026-12-05-look-and-sound-design.md` ("Menus and flow", "Sound", "Quality setting").

## Global Constraints

- Everything made in code; only the Lilita One font is fetched. Music files come from `public/music/*.mp3` and may be missing.
- Performance bar: Low 6 views 1080p UHD 770 avg ≤ 12 ms, p99 ≤ 16.7 ms; High 1–4 views ≤ 16.7 ms.
- The sim never imports render/audio/screens. Sim changes are test-first.
- Ponytail: smallest complete change.
- Phone messages are already validated by `parsePad`/`parseHost`; screens only read `Player` fields.

## Review Focus

1. **Music files missing or added later.** Vite's dev server answers a missing `/music/x.mp3` with `index.html` (200). Decoding must fail quietly, the game stays silent for that track, and a later screen change retries. Tested in Task 3 (`musicFor`, loader treats decode failure as missing).
2. **P1 leaves during track select.** The pick passes to the lowest connected seat; nobody gets stuck. Tested in Task 2 (`menuReduce` chooser).
3. **Quality governor oscillation.** It only ever steps down within a session, and only from race frames. Tested in Task 4.
4. **Seats joining or dropping on any screen** (title, garage, track select, results) keep `lobbySync` behaviour: nobody loses their vehicle.
5. **Repeated loops** (garage → race → results many times): showroom models and race resources are disposed; no growth in `renderer.info.memory`.

---

### Task 1: Laps chosen per race (sim)

**Files:** `src/sim/race.ts`, `test/race.test.ts`.
**Interfaces:** `new Race(track, entries, seed, laps = track.def.laps)`; `Race.laps: number`; finishing uses `this.laps`.
- [ ] Test `a race with laps = 1 finishes after one lap` (autopilot on the circle, assert every racer `lap === 1 && finish !== null`). Run: FAIL. Implement. Run: PASS. Commit `feat(sim): laps per race`.

### Task 2: Menu reducer (title, track select)

**Files:** `src/menu.ts`, `test/menu.test.ts`.
**Interfaces:**
```ts
export type Screen = 'title' | 'garage' | 'tracks' | 'race' | 'results';
export interface Menu { track: number; laps: number }            // index into COURSES; laps in LAP_CHOICES
export const LAP_CHOICES = [1, 2, 3, 5];
export function chooser(seats: Seat[]): number | null;            // lowest connected slot
export function menuReduce(m: Menu, a: { t: 'next' | 'prev' | 'lapsUp' | 'lapsDown' }, open: boolean[]): Menu; // skips courses not open
```
- [ ] Tests: chooser picks the lowest connected seat, `null` when nobody; next/prev wrap and skip closed courses; laps clamp within LAP_CHOICES. FAIL → implement → PASS. Commit.

### Task 3: Music

**Files:** `src/audio/music.ts`, `test/music.test.ts`, `src/main.ts`.
**Interfaces:**
```ts
export function musicFor(screen: Screen, trackId: string): string; // title/garage/tracks -> 'title', race -> track id, results -> 'results'
export const FINAL_LAP_RATE = 1.06;
export class Music { constructor(a: AudioEngine); play(name: string): void; duck(on: boolean): void; rate(r: number): void }
```
- Loads `/music/<name>.mp3` with `fetch` + `decodeAudioData`; any failure = missing, retried after 30 s on the next `play`. Loops, 1.2 s crossfade, duck to 35% under the countdown, playbackRate 1.06 on the final lap.
- [ ] Tests for `musicFor` and that `Music` with no context is a no-op. Wire in main. Verify in pane: no console errors with no files; with a generated test tone file in `public/music/` the context plays (then delete the test file). Commit.

### Task 4: Quality governor

**Files:** `src/render/quality.ts`, `test/quality.test.ts`, `src/main.ts`, `src/render/post.ts`, `src/render/fx.ts`, `src/render/world/ground.ts`.
**Interfaces:**
```ts
export const STEPS: { quality: 'low' | 'high'; scale: number; cut: 0 | 1 | 2 | 3 }[]; // high@1, low@1, low@0.9, low@0.8, low@0.75, +particles half, +no blur, +flat sea
export class Governor { constructor(start: number, forced: boolean); frame(ms: number): number | null } // returns a new step index when it steps down
```
- Steps down when over the last 180 race frames more than 15% are > 20 ms or the average is > 17.5 ms; then waits 180 frames before judging again. Never steps up. Forced (`?quality=`) never changes.
- Switching High→Low rebuilds the world (prop outlines/density) between races only; scale and cuts apply at once.
- [ ] Tests: steady 10 ms never steps; steady 25 ms steps once per 180 frames down to the last step and stops; forced never steps. Commit.

### Task 5: Title screen

**Files:** `src/screens/title.ts`, `src/screens/showroom.ts` (shared kart+robot display models), `index.html` CSS, `src/main.ts`.
- Big chunky animated "TILT RALLY" logo, the course behind with 3 idling karts on the grid and a slow drifting camera, the QR to join, "Press Gas to start" (any seated phone's Gas, or a keyboard seat's gas / Enter), the sound hint until unlocked.
- [ ] Screenshot. Commit.

### Task 6: Garage

**Files:** `src/screens/garage.ts` (replaces `mountLobby`), `src/screens.ts` trimmed.
- One card per seat (6 slots), each with a 3D turntable of that seat's kart and robot in its colour rendered into the card's window, stat bars, `◀ name ▶`, READY state. Tilt to pick, Gas ready, Brake un-ready (existing lobby reducer). Menu move/confirm/back sounds. When all are ready → track select (instead of starting the race).
- [ ] Screenshots with 1 and 6 seats. Commit.

### Task 7: Track select

**Files:** `src/screens/tracks.ts`, `src/tracks/index.ts` (`COURSES: { def, scenery?, blurb, open }[]`).
- Cards: name, one-line description, preview image rendered once from above, length, jumps, trickiness; laps 1/2/3/5. The chooser tilts left/right to browse courses, Item cycles the laps, Gas confirms, Brake goes back to the garage (keyboard: arrows, Enter, up, down). Others see it live. Unopened courses show "Coming soon".
- [ ] Screenshot. Commit.

### Task 8: Results podium

**Files:** `src/screens/results.ts` (replaces `mountResults`).
- 3D podium (1-2-3 blocks) with the top three robots and karts, cheer faces, keys spinning, confetti; the full standings with times; results music; Gas → garage after 3 s.
- [ ] Screenshot. Commit.

### Task 9: Performance, review, PR, merge, deploy

- [ ] Measure Low 6 views (auto) and High 4 views. Fresh review of the Stage B range with this Review Focus; fix Critical/Important test-first. PR, merge, deploy.

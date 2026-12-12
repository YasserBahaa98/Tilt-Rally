# Quick Design Spec: Visual Quality Plan (three.js)

**Type**: Addition (six render upgrades plus dev tools, shipped one at a time)
**System**: Rendering (`src/render/`), Settings quality (High / Low)
**GDD Reference**: `design/game-brief.md` (no rendering GDD at `workflow: minimal`)
**Date**: 2026-12-11
**Prior specs**: `sharpness-at-high-only-2026-12-10.md`, `steer-perf-sharp-2026-12-11.md`, `manual-quality-cpu-colors-2026-12-11.md`. This plan builds on them: every upgrade is on **High** only, Low stays as it is, and quality is still never changed automatically.

## Goal

Make the game look finished, not more expensive: objects that sit on the ground, depth in corners, clean edges, glossy karts, richer effects and a world that moves. Everything stays made in code, $0, cartoon look.

## Ground rules (every step)

- **High only.** Low draws exactly what it draws today.
- **One step per PR.** Branch `v2.3/<step>`, evidence in `production/qa/evidence/<step>/` (before/after screenshot, `stamp.txt`).
- **Perf check after each render step** on the UHD 770 with 6 players (the v2.2 gate setup). No step may add a stutter.
- **Free libraries only**, added only where the step names them. Version support for three 0.187 is checked before installing.
- **Split screen counts.** Up to 6 views are drawn each frame (`MAX_VIEWS` in `post.ts`), so anything drawn once per frame is cheap and anything drawn once per view is expensive.
- **Never touched:** the Wii-Phone package, the assist driving, the pinned handling values.

## Order

| # | Step | Look gained | Cost | New library |
|---|------|-------------|------|-------------|
| 0 | Dev tools | (faster tuning) | none in the shipped game | lil-gui (dev only) |
| 1 | Sun shadows | big | medium | none |
| 2 | Corner darkening, worked out at load | big | none per frame | none |
| 3 | SMAA edge smoothing | medium | small | none (ships with three) |
| 4 | Kart paint shine | medium | small | none |
| 5 | Richer particles | medium | small to medium | three.quarks |
| 6 | Moving details | medium | small | none |

---

## Step 0: Dev tools

- **lil-gui**: sliders for bloom, saturation, fog, outline width, sharpen, shadow tint and each new knob below. Opened with `?tune=1` and loaded with a dynamic `import()`, so it is not in the shipped bundle.
- **`renderer.info`**: a small overlay with draw calls, triangles and frame time, also under `?tune=1`.
- **Spector.js**: a browser extension, not added to the code; used to record one frame when a step costs more than expected.

**Done when:** `?tune=1` shows the panel and overlay, and a normal load downloads neither (checked in the network list).

## Step 1: Sun shadows

- One directional light along the existing sun direction (`SUN_DIR`) casts shadows. Only karts, drivers and large props (buildings, trees, gears, rocks) cast them. The road and ground receive them.
- The shadow area follows the leading view's camera (about 60 m across), snapped to its pixel grid so edges don't crawl.
- **Cartoon style:** a hard edge and one flat tint per course theme (not black), matching the toon shading in `style.ts`.
- **Drawn once per frame, not once per view:** shadow map auto-update is turned off and it is refreshed once each frame before the views are drawn.
- Kart contact blobs (`karts.ts`) stay, they ground the wheels; reduce their opacity if the two together look too dark.
- **Knobs:** shadow map size (default 2048), area size, tint strength.

**Done when:** karts and props cast hard toon shadows on all four courses on High; Low has none; the perf check shows no new stutter; the 6-player frame time grows by no more than ~15 %.

## Step 2: Corner darkening, worked out at load (baked ambient occlusion)

- When a course builds, each prop and track-side mesh gets per-vertex darkening: points close to the ground or to other geometry get darker. It is stored as vertex colours, so the frame cost is zero.
- It is applied in the toon material as a multiplier on the light, so the cartoon banding stays.
- The ground under large props gets a soft dark patch from the same pass.
- It runs on both High and Low because it costs nothing per frame. This is the one exception to "High only", and it is accepted only if course load time grows by less than 0.5 s.

**Done when:** building bases, tree trunks, kerbs and the gear machines show darkening where they meet the ground; load time grows by less than 0.5 s.

## Step 3: SMAA edge smoothing

- On High, replace the FXAA step in `post.ts` with SMAA (three ships the shaders). Low keeps FXAA.
- Then retune sharpen at High (`sharpness()` in `quality.ts`), because SMAA blurs less than FXAA.
- Fallback if SMAA misbehaves with split screen: 4× multisampling on the frame target.

**Done when:** outlines and kart edges show no jaggies and less blur than before (side-by-side crop in the evidence); the 6-player cost grows by less than 1 ms.

## Step 4: Kart paint shine

- A small environment image is generated once at start from the course's sky colours (three's PMREM from a simple gradient scene). Kart body paint reflects it lightly.
- One crisp cartoon highlight stripe on the body (toon specular), not a soft realistic glare.
- Applies to kart bodies only; drivers, tyres and the world stay as they are.

**Done when:** karts read as glossy painted toys in the garage and in a race; seat colours stay as easy to tell apart as now (`seatColor`).

## Step 5: Richer particles (three.quarks)

- Check three.quarks supports three 0.187 first. If it doesn't, build the same effects on the existing sprite atlas in `fx.ts`.
- Upgrade, in this order: drift sparks (colour by drift level), boost flame, landing dust, item hits and explosions, lava embers.
- Low uses fewer particles, as today (`cut: 1` halves them).
- All particle systems are created before GO, so nothing builds its shader mid-race (the once-per-race stutter fixed in PR #46).

**Done when:** each effect is visibly richer in a side-by-side clip; no stall on the first drift, boost or hit of a race (repeat the PR #46 stall test).

## Step 6: Moving details

- Small shaders, no image files: swaying grass and leaves, rippling sea and lava, heat shimmer over the volcano pit, falling snow parallax on Snowglobe, a slow sparkle on the city windows.
- They share one time uniform, updated once per frame.
- On Low these stay still (or use today's look).

**Done when:** each course has at least one moving detail on High; Low is unchanged; the 6-player cost grows by less than 1 ms.

---

## Acceptance (whole plan)

- [ ] Each step shipped in its own PR with before/after screenshots and a stamp.
- [ ] High on the UHD 770 with 6 players: no new stutter, and frame time within the v2.2 gate after all steps.
- [ ] Low looks and performs as it does today (Step 2 aside).
- [ ] Shipped bundle grows by less than 150 KB compressed (three.quarks is the only shipped addition).
- [ ] Owner playtest after Steps 1–3 and again after 4–6.

## Risks

| Risk | Mitigation |
|------|------------|
| Shadows too costly with 6 views | Shadows drawn once per frame; smaller map; only big objects cast |
| three.quarks not compatible with three 0.187 | Build the effects on the existing sprite system instead |
| New shaders built mid-race cause a stall | Warm every new material before GO (`warmUp()` in `main.ts`) |
| Too much detail hides the karts | Tune with lil-gui; karts must stay the brightest, clearest things on screen |

## GDD Update Required?

No. No rendering GDD at `workflow: minimal`.

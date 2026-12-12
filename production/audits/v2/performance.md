# v2 audit: performance (static, from code)

**Scope:** Tilt Rally v1.0 (`v2` branch at 99c9f68), three.js ^0.187, Vite. Read only, no browser runs. Every
millisecond below is an **estimate from code** unless it cites `docs/M2-REPORT.md`. The baseline being captured
separately takes precedence over these figures.
**Budget** (`.claude/docs/technical-preferences.md`, UHD 770): 4p avg ≤ 12 ms, p99 ≤ 16.7 ms; 6p avg ≤ 16.7 ms; no mid-race hitch > 35 ms.

## 1. Where the frame goes today

**Frame shape** (`src/main.ts:491-601`): one scene and one off-screen RT (canvas × render scale). Each view calls
`renderer.render(scene, cam)` once into its scissored rect (`main.ts:579`). Post-processing then runs **once per
frame** for all views together (`post.ts:178-204`): bright pass, 4 blur passes (half-res on High, quarter on Low), and
a full-canvas composite with FXAA on High, radial blur, bloom, grade and per-view vignette. There are no shadow maps
(karts use blob shadows) and no MSAA. Because post runs once for the whole frame, its cost does not grow with views.

**Per view (estimated, Coast):**

| Item | High | Low | Notes |
|---|---|---|---|
| World draw calls | ~55-70 | ~35-45 | sky, clouds, islands, terrain, 4 verge/skirt, road, 2 kerbs, paint, studs, sea + floor, branches/zones, 5-6 instanced prop sets, posts, rails, hill blocks, one-offs (lighthouse, pier, boat, 3 speedboats, 3 kites, arch + 2 signs), 4 capsule sets, hazard. High adds a hull draw to almost every prop |
| Kart draw calls | ~10 per kart in frustum | same | shell + hull, lamps, 2 front wheels, rear axle, blob shadow, helmet + hull, arm (`karts.ts:33-47`, `kart.ts:221-250`, `driver.ts:71-89`). The start bunch shows 5-6 karts in every view, which is why the countdown is the heaviest moment (ruling 19) |
| FX draw calls | 2-8 | 2-8 | flames + cores are **always** drawn, even when nobody is boosting (`fx.ts:258`); the sprite pools and shots draw only when present |
| Triangles | all course-wide geometry | about half the props | terrain grid, road/kerb/verge ribbons, rails, every instanced prop set and the clouds have bounds covering the whole course, so **nothing behind the camera is culled** (issue 2) |
| Fill | sky dome full view first, then the scene; sea is a 6 km transparent plane over two opaque layers; Snowglobe adds a full-view additive glass layer | same | issue 4 |
| CPU (main thread) | ~0.5-1.5 ms | ~0.4-1 ms | three.js redoes `updateMatrixWorld` + project + sort + light setup per `render()` call, plus roughly 5-10 µs per draw for three.js and ANGLE |

**Per frame, once:** 0-5 sim ticks (light: N karts, items, shots; small allocations, issue 7); `karts.update`,
`fx.update` (900-particle pool loop), `world.update` (cloud and capsule matrix uploads); HUD DOM writes (write-on-change);
1 full RT clear, then 6 post passes.

**Multipliers for 4 to 6 views.** Per-view cost (draws, vertices, scene traversal) scales with N. Fill and post stay
about the same in total, because the same pixels are split more ways. Fitting the M2 Low uncapped numbers
(scale 0.9, one run each): Battery 10.0 → 12.9 ms gives about **1.45 ms per extra view** and about 4 ms fixed.
Snowglobe 12.5 → 13.5 gives 0.5 ms per view and about 10 ms fixed. Rough reading: **4p is dominated by fixed
fill and post; going from 4 to 6 views is dominated by per-view geometry and CPU.**
→ *Ask the baseline capture to add* `?dummies=1,2,4,6&quality=low&scale=0.9` on one course. That separates fixed
from per-view cost properly, and it decides which lever below to pull first.

**Headroom today:** none at 4p. On Low, uncapped 4p runs at 10.0-12.5 ms (Snowglobe already over). On High,
Gearworks uncapped is 14.6 ms (M2) and Stage A measured 13.9 ms. **High does not meet 12 ms on the UHD 770.**
It is kept only because the governor judges against 60 fps (ruling 20).

## 2. Ranked issues

| # | Issue | Where | Why it costs | Fix | Gain (est.) | Effort |
|---|---|---|---|---|---|---|
| 1 | **Mid-race GPU reallocation and re-upload: the prime suspect for the 41-49 ms stalls** | `main.ts:524` (applyStep mid-race), `main.ts:497` → `post.ts:131-140` (`rt/a/b.setSize`), `main.ts:80` → `textures.ts:34-38` | Each scale step (0.9 → 0.85 → … 0.75) reallocates the full-screen RT, its depth buffer and both bloom RTs **mid-race**. A High → Low step also sets `needsUpdate` on every canvas texture, so all of them are re-uploaded with new mipmaps. That allocation runs in Chrome's GPU process. This fits M2's "game code ran ~2 ms inside the stall". Not proven: test it first | First correlate: publish `qualityStep` changes with timestamps in `__perf` and check them against the stalls. Fix: allocate the RTs once at scale 1 and render into a sub-viewport, scaling UVs in the bright and composite passes. Leave `setAnisotropy` to the next screen, as the world swap already does | Removes a hitch class (35 ms bar). Also makes dynamic resolution free | M (RT), S (aniso) |
| 1b | **Mid-race shader compile on the first mine** (confirmed from code; also found by the rendering audit) | `fx.ts:133` (`mineLights` built without colours), `fx.ts:291` (first `setColorAt`) | three.js creates `instanceColor` on the first `setColorAt`, and `instanceColor !== null` changes the program variant (`USE_INSTANCING_COLOR`). `warmUp` (`main.ts:369-384`) only sets `count = 1`, so it compiles the variant **without** colour. The first mine dropped mid-race then triggers a compile and a new buffer upload | Call `mineLights.setColorAt(0, grey)` once at build, so `renderer.compile` and `warmUp` compile the variant actually used | Removes a hitch class | S |
| 2 | **Course-wide geometry is never frustum-culled** | `props.ts:213-222` (`computeBoundingSphere` over all instances), `ground.ts:212-231` (terrain grid ±400 m), `ground.ts:236-253` (ribbons), `props.ts:278-279` (rails), `sky.ts:61`, `capsules.ts:26`, `fx.ts:145` (`frustumCulled = false`) | Every view transforms every vertex of the course, including the ~60-70% behind or beside a 64° chase camera. On High the outlined instanced sets are drawn twice. This cost × N views is the 4 → 6 multiplier | Chunk static sets by track distance (8-12 segments, each with its own bounds). For instanced props, `THREE.BatchedMesh` (r187: per-instance frustum culling, one multi-draw call) is the bigger lever; the hulls need a matching batch | Vertex work per view −50-70% on these sets; ~0.5-1.5 ms at 6p | M-L |
| 3 | **Draw calls per view: karts and outlined one-offs** | `karts.ts:33-47`, `kart.ts:221-250`, `driver.ts:71-89`, `props.ts:349-391`, `fx.ts:258` | ~10 draws per kart × up to 6 karts × N views. At the start bunch that is ~360 kart draws per frame at 6p. Each one-off prop costs mesh + hull. Idle flames cost 2 draws per view | One InstancedMesh for all blob shadows (6 → 1). Merge lamps into the shell (emissive vertex colour). Add a far-kart LOD proxy (one merged mesh, no hull) beyond ~45 m, where hulls already drop. Merge static one-offs per chunk. Set `flames.count` to boosting karts only | −100-200 draws per frame at 6p; ~0.7-1.5 ms CPU | M |
| 4 | **Overdraw from full-view layers** | `sky.ts:34` (sky `renderOrder -10`, drawn first), `props-snow.ts:105-112` (glass dome, BackSide, additive), `ground.ts:298-306` (transparent sea over seabed + floor), `post.ts:158-164` + per-view autoClear | The sky is shaded under everything, with no early-z. Snowglobe pays a full-view additive layer whose fresnel term is ≈ 0 on most pixels, because the camera sits near the centre. The sea is 3 layers deep. The RT colour is cleared twice per frame | Draw the sky after the opaques (`renderOrder` high; z = w already passes LEQUAL). Cut the glass to a thin horizon band, or move it into the composite. Make the sea opaque, with a cheap shallow tint by the beach. Skip `post.begin`'s colour clear (the views and sky cover it) | ~0.3-0.6 ms per frame each on Snowglobe/Coast; constant across views | S |
| 5 | **Scene graph redone per view** | `main.ts:579` | `render()` runs `scene.updateMatrixWorld()` over ~400 nodes (karts ~20 nodes each, plus world and fx) for every view, then projects and sorts. Static props still recompose their matrices | `scene.matrixWorldAutoUpdate = false`; one `scene.updateMatrixWorld()` after `karts.update`/`fx.update`; `matrixAutoUpdate = false` on static world nodes. Caveat: `karts.mapMode` (`main.ts:591`) changes scale, so it must update those roots itself | ~0.3-0.8 ms CPU at 6p | S |
| 6 | **One shader program per outline thickness** | `style.ts:43-54` | The thickness is baked into GLSL with a per-thickness `customProgramCacheKey`, giving ~10 hull programs (0.012-0.6). That means more program switches per view and more compiles in `warmUp` and in the Low world swap | Make thickness a uniform (or a vertex attribute, which also enables merged hulls for issue 3) | Small per frame; cuts compile time in the 0.5 s step-to-Low freeze; stops v2 outlines adding programs | S |
| 7 | **Garbage per tick** | `main.ts:530` (`prev = racers.map(snap)`), `replay.ts:14-16` (Recorder clones, deferred minor), `main.ts:433`, `input.ts:88,104` (spreads), `track.ts:163` (`lanes()`, ruling 12), `race.ts:143,254` (`standings()` copy + sort each tick), `main.ts:438-444,570,596` (status, layout and views per frame) | About 3-5 short-lived objects per kart per tick, plus arrays: tens of KB/s. That means minor GCs every few seconds, ~0.3-1 ms each. Visible in p99, **not** a 40 ms cause | Recorder as a ring of preallocated `KartState` objects (`Object.assign` into them); double-buffer `prev`; cache `layout()` per size | Smoother p99; −0.3-1 ms spikes | S |
| 8 | **HUD forced reflow** | `hud.ts:43` (`bump` reads `offsetWidth`), used at `hud.ts:117,126,159,164,166` | Each place change forces a synchronous layout after the frame's style writes. In a 6p bunch this happens several times a second | Restart the animation with `el.animate()` (WAAPI) or `getAnimations()` + `currentTime = 0`, which needs no reflow | ~0.2-1 ms on those frames | S |
| 9 | **Double world rebuild between screens** (deferred minor) | `main.ts:387` (`syncWorld` in `endRace`) then `main.ts:101-107` | A mid-race step-down builds the Low world at `endRace`, then a course change builds another: two hitches of several hundred ms | `setCourse` builds at `step.quality` already, so skip `syncWorld` when a course change is pending (or make `syncWorld` lazy until the next `startRace`) | −1 rebuild (~0.3-0.5 s) | S |
| 10 | **Small per-frame uploads of idle data** | `fx.ts:296-298` (orbs, mines and drones flagged `needsUpdate` at count 0), `capsules.ts:52-55` (4 × 64 matrices), `sky.ts:64-74` (40 cloud matrices for a 0.004 rad/s drift) | Tiny buffers, but they are uploaded every frame for nothing | Flag `needsUpdate` only when the count is above 0; rotate the cloud group (one matrix) instead of re-placing instances | <0.1 ms; hygiene | S |

**Owners:** issues 2, 3 (merging, LOD) and 4 → technical-artist. Issues 1, 5, 6, 7, 8, 9 and 10 → engine-programmer.
Budget questions → technical-director.

## 3. Headroom strategy for v2

**Starting point:** Low has 0-2 ms of headroom at 4p and fails on Snowglobe uncapped. High is ~2-3 ms over 12 ms.
v2 therefore has to **buy back before it spends**.

**Estimated buy-back from §2 (Low, 4p / 6p):** issue 4 ≈ 0.3-0.6 / 0.3-0.6; issues 2 + 3 + 5 ≈ 0.7-1.5 / 1.5-3;
issues 7, 8 and 10 trim p99. Total ≈ **1-2 ms at 4p, 2-3.5 ms at 6p.**

**Proposed spend (for technical-director to rule on; I do not set budgets):**
- **Low (the UHD 770 contract):** after the buy-backs, v2 Low may spend **at most half of what was reclaimed**
  (≈ 0.5-1 ms at 4p). The rest stays as margin, so 4p Low lands at ≤ 11 ms. Any Low feature that is per pixel
  (lighting, grading) costs the same at any view count. Any feature that is per object costs × N, so test it at 6p.
- **High:** today it fails 12 ms on this GPU and survives under ruling 20's 60 fps bar. Options: (a) High may spend
  up to the governor's bar (avg ≤ 16.7 × 1.11 ms, ≤ 10% slow frames) and v2 accepts that the UHD 770 runs Low;
  (b) hold High to 12 ms at 4p, which means High spends nothing new until §2 lands. Recommendation: **(a)**, with the
  gate checking that Auto still reaches Low before GO (no mid-race step), because it keeps the visual upgrade
  meaningful. It does extend ruling 20, though, so the decision is technical-director's.

**Techniques, in order of value:**
1. **Shared work across views.** Anything view-independent runs once per frame, never inside the per-view loop.
   *v2 trap:* if real shadows are added, three.js re-renders the shadow map in **every** `render()` call (N×). Set
   `shadowMap.autoUpdate = false`, flag `needsUpdate` once before view 0, and use one tight shadow camera around the
   pack, or keep blob shadows on Low. Bake env maps and PMREM at world build; no per-frame cube cameras.
2. **Effects at reduced resolution, once over the multi-view RT** (like the current bloom). Any v2 AO, DOF, god rays
   or heat haze goes at ½ res on High and ¼ res or off on Low, inside `Post`, never per view.
3. **Render scale:** with issue 1's fixed-size RT, the scale can move per frame (dynamic resolution) at no cost. High
   could run 0.9 and spend the saving on effects.
4. **Per-view culling** (issue 2): chunks or BatchedMesh, plus per-instance distance culling of hulls and small props
   (bushes and studs beyond ~150 m are sub-pixel through fog: FogExp2 makes things invisible at about `2/density`,
   which is 740-1050 m).
5. **LOD:** a far-kart proxy (issue 3); hulls only within a set distance; on Low, half the instance density (already
   done for props).
6. **Merging:** static one-offs and hulls per chunk; one material where colour can live in vertices (`TOON.solid`
   already does this).
7. **Cap overdraw** for v2 particles and transparents: additive sprites are fill-bound. Keep the `LOOK.particles` cut
   and give each new transparent layer a screen-coverage estimate in its PR.
8. **No MSAA** (M2: it tripled frame time when resolved per view). Edge quality stays in the composite (FXAA).

## 4. Perf gate for each v2 PR

**Rig** (the M2 method): a production build served locally, Chrome `--force_low_power_gpu` on the UHD 770,
1920×1080 fullscreen, `?dummies=N&course=X&stats`, sampling `window.__perf` every 5 s for 45 s starting 0.5 s after
GO. Two modes: **vsync** (what players see; p99 judged here, ruling 21) and **uncapped**
(`--disable-gpu-vsync --disable-frame-rate-limit`; true load, used for avg and regressions).
**Force the quality** (`&quality=low` / `&quality=high`, plus `&scale=` when testing scale). Under Auto the governor
steps down and hides the regression being measured.

**Needed before the gate (small, engine-programmer):** `__perf` has no **max frame** and no **step-change log**.
Add `max` (since GO) and `steps: [{t, step}]` to `stats.ts`. Without `max` the 35 ms rule cannot be gated.

**Cases per PR:** (1) 4p Low on each course the PR touches, plus Snowglobe; (2) 6p Low on the same courses;
(3) 4p High on Gearworks; (4) one Auto run at 4p on the touched course. A full 4 courses × {4p, 6p} matrix runs at
each milestone.
**Noise:** run each case twice and keep the median of the 5-s samples. Calibrate from the baseline: threshold =
max(0.5 ms, 2 × the baseline's run-to-run spread).

| Measure | Pass | Fail |
|---|---|---|
| 4p Low avg (uncapped) | ≤ 12.0 ms **and** ≤ baseline + threshold | either broken |
| 4p Low p99 (vsync) | ≤ 16.7 ms | > 16.7 ms |
| 6p Low avg (uncapped) | ≤ 16.7 ms **and** ≤ baseline + threshold | either broken |
| 4p High avg (uncapped) | ≤ baseline + threshold (or the High bar chosen in §3) | above |
| Max frame after GO (vsync) | ≤ 35 ms | > 35 ms on 2 runs in a row |
| Auto run | settles at a step ≤ baseline's, before GO; no step after GO | later or lower step |
| Draw calls per view (`calls / views`) | ≤ baseline + 10 | more, without a buy-back named in the PR |
| Triangles per view | ≤ baseline + 20% | more, without a buy-back named in the PR |

**PR body block:** the table above with baseline, this PR and delta columns, plus "buy-back used / spent (ms)". This
gives the reviewer the budget ledger, not just pass or fail.

---
*Not checked: the actual draw-call and triangle counts (they wait for the baseline capture), `src/render/world/props-city.ts`,
`props-gear.ts` and `textures.ts` beyond the anisotropy path, and audio CPU. Issue 1's link to the stalls is a hypothesis
until step timestamps are correlated with them.*

# Tilt Rally v2: ranked backlog

Merged from the seven studio audits in this folder (2026-12-07):
[art-direction](art-direction.md), [rendering](rendering.md), [performance](performance.md), [game-feel](game-feel.md), [courses](courses.md), [ux-ui](ux-ui.md), [audio](audio.md).
Each line cites the audit finding (e.g. `art F2`) for details, file:line and reasoning.

**Scores:** Impact 1–5 (player-visible gain). **Cost** = frame time on the Intel UHD 770: `0` none, `-` saves time, `L` low, `M` medium (High quality only), `H` high (High quality and single view only). **Effort:** S (hours), M (a day or two), L (more).

**Constraints kept everywhere:**
- Everything is made in code; keep the cartoon look and the original theme.
- The Wii-Phone package is not changed (the game only picks the cues it sends).
- Assist driving is untouched.
- Each PR passes the perf gate (section G).

## Measured v1.0 baseline (2026-12-07, live v1.0 build, UHD 770 low-power, 1920x1080, Auto quality, 45 s after GO)

| Course | Players | vsync avg / p99 / max ms | uncapped avg / p99 / max ms |
|---|---|---|---|
| Coast | 4 | 11.6 / 14.5 / 20.8 | 10.5 / 26.3 / **240.8** |
| Battery | 4 | (run failed) | 9.8 / 25.9 / 44.7 |
| Snowglobe | 4 | 11.3 / 14.5 / 20.9 | (run failed) |
| Gearworks | 4 | 11.2 / 14.5 / **326.5** | (run failed) |
| Coast | 6 | 11.3 / 34.8 / 35.3 (stayed on High) | 14.5 / 30.5 / 30.8 |
| Battery | 6 | 13.6 / 21.2 / 27.9 | 12.8 / 28.5 / 40.2 |
| Snowglobe | 6 | 13.8 / 21.0 / 21.5 | 13.1 / 28.9 / 31.7 |
| Gearworks | 6 | 13.8 / 21.5 / **138.6** | 13.0 / 28.8 / 94.4 |

- **Averages:** the budget holds everywhere (4p ≤ 12 ms with vsync, 6p ≤ 16.7 ms).
- **Hitches:** the "no mid-race hitch over 35 ms" rule fails. 7 of 13 runs had stalls, up to 327 ms, worse than the M2 report showed. Fixes 0.1 and 0.2 come first for this reason.
- **Odd result:** Coast 6p with vsync stayed on High with p99 34.8 ms. The governor didn't step down, so check it in 0.2.
- **Raw data:** [v1-baseline-perf.txt](v1-baseline-perf.txt). Three runs returned no data (an intermittent harness issue), so rerun those with the gate.

## 0. Fixes first (bugs and hitches)

| # | Item | Source | Impact | Cost | Effort |
|---|---|---|---|---|---|
| 0.1 | The first Sticky Mine compiles a shader mid-race. Fix: give the mine lights their colour buffer when they're built | perf 1b, rendering §3 | 4 | - | S |
| 0.2 | A quality step-down mid-race re-uploads every texture and reallocates the render targets. Fix: defer both to the next screen, like the world rebuild. This is the prime suspect for the 41–49 ms stalls (and the 241 ms one in the v1.0 baseline) | perf 1 | 5 | - | S |
| 0.3 | The Gearworks lava pit whites out the screen mid-jump. Fix: one heat curtain, faded near the camera | art F1, courses F1 | 5 | 0 | S |
| 0.4 | The TV stays silent when everyone starts from their phones, and a "Click for sound" pill sits mid-screen in every race | ux 6 | 4 | 0 | S |
| 0.5 | The TV plays every player's cues: 6 final-lap jingles and 6 fanfares. Fix: route personal cues to phones only; add caps, cooldowns and pitch variation | audio 2 | 5 | - | S |
| 0.6 | Leftover wind-up theme: the ratchet sound at GO | audio 12 | 2 | 0 | S |

## A. Light and colour (the biggest "AAA" jump, almost free)

| # | Item | Source | Impact | Cost | Effort |
|---|---|---|---|---|---|
| A1 | Better colour range in the scene buffer, a filmic tone map, a higher bloom threshold with a soft roll-off, so only emissive things glow. sRGB storage removes Battery's sky banding | art F2, rendering 1, 5 | 5 | 0–L | M |
| A2 | Per-course colour grade (a lookup table built in code) and per-course lighting moods (Coast ≠ Snowglobe) | art F2, rendering 8, courses F11 | 4 | 0 | S |
| A3 | Rebalance key, fill and rim light; kart and driver toon shading gets a rim light and a hard glint, pulled toward neutral so player colours read | art F3, rendering 4 | 5 | 0 | S–M |
| A4 | Karts touch the ground: a kart-shaped shadow, wheel contact blobs, baked darkening at prop bases | art F7, rendering 3, 2, 11 | 4 | 0–L | S–M |
| A5 | Speed blur and lines only on boost, escalating with boost size (saves time while cruising) | art F8, rendering 15 | 4 | - | S |
| A6 | Road and terrain without the polka-dot repeat: large-scale variation, racing line, kerb grime | art F4, F9, rendering 7 | 4 | L | S–M |
| A7 | Fog that takes the sun's colour (depth and scale) | rendering 6 | 3 | 0 | S |

## B. Impact and feel

| # | Item | Source | Impact | Cost | Effort |
|---|---|---|---|---|---|
| B1 | Hits land: a 60–80 ms hold on the victim's view; the attacker gets "HIT!" and a phone cue; a shield break bursts | feel 1 | 5 | 0 | S |
| B2 | Drift tiers escalate: bigger sparks, a burst when a tier is reached, flame colour by tier | feel 3 | 5 | L | S |
| B3 | Kart body spring (pitch, roll, squash) and a visual drift angle that eases in like the real drift | feel 2, 10 | 5 | 0 | M |
| B4 | Items read at a glance: a new Bounce Orb colour (it looks like an item capsule), bigger mines, a warning when a drone targets you | feel 4, ux 9, audio 7 | 4 | 0 | S–M |
| B5 | Respawn: camera cut and fade, the kart drops in; a steady glow instead of a blink during the 3 s guard | feel 5 | 4 | 0 | S |
| B6 | The camera reacts to drifting, boost size, air time and landings | feel 9 | 4 | 0 | S |
| B7 | Wall scrape sparks; different spin-outs for hazards and orbs; slipstream slingshot; item pickup pop | feel 11, 13, 14, 15 | 3 | L | S |

## C. HUD and presentation

| # | Item | Source | Impact | Cost | Effort |
|---|---|---|---|---|---|
| C1 | Big outlined thrill callouts (PERFECT START, TRICK, CLOSE ONE, SLIPSTREAM, overtakes), centred per view | ux 1, feel 8 | 5 | - | S |
| C2 | "Which view is mine": a player-colour frame and name plate per view; colour-blind-safe shapes too | ux 3, a11y | 4 | 0 | S |
| C3 | Drift meter with tier pips, drawn with transforms (no layout per frame); HUD reflow fixes | ux 7, perf 8 | 4 | - | S |
| C4 | Screen wipes and a course title card that also hide loading and shader warm-up | ux 2 | 4 | 0 | M |
| C5 | Start sequence (camera swoop, revving on Gas) and finish (camera swings round, big place stamp, PHOTO FINISH stamp) | feel 6, 7 | 4 | 0 | M |
| C6 | Results reveal, cup points tally, podium staging with a camera dolly | ux 4, feel 12 | 4 | 0 | M |
| C7 | Garage: a hero turntable instead of 80 px karts on empty cards | ux 5, art F14 | 4 | 0 | M |

## D. Courses

| # | Item | Source | Impact | Cost | Effort |
|---|---|---|---|---|---|
| D1 | Hazard warnings: timed beacons, crossing paint, a tram barrier arm; fade a hazard that is between the camera and you | courses F2, art F11 | 5 | L | S–M |
| D2 | Narrow corners signposted: chevrons, countdown boards, bright kerbs, generated from the existing narrows data | courses F3 | 4 | L | S |
| D3 | Speed near the road: gantries, arches, rhythm props; solid objects at the S-bend apexes | courses F4, F5 | 4 | L–M | S–M |
| D4 | Designed backdrops per course instead of rounded cubes and cones (same instance count) | art F5, courses F6, F15 | 4 | 0 | M |
| D5 | Battery as a lit night: light pools on the road, window variety, wet neon (High only) | art F6, courses F11 | 4 | L–M | M |
| D6 | Start lights that follow the countdown, a grandstand crowd, a start feature per course | courses F7 | 3 | L | M |
| D7 | Landmarks: a Gearworks factory hall, the snow globe visible, a real Battery bridge, a Coast lighthouse | courses F8–F10, F15 | 3 | M | M–L |

## E. Audio, phone first (the owner plays sound from the phones; see [ideas-phone-audio](ideas-phone-audio.md))

The principle: your phone is your car; the TV is the race. A sound plays in exactly one place.

| # | Item | Source | Impact | Effort |
|---|---|---|---|---|
| E1 | One owner per cue. Personal cues (sparks, boosts, hits, laps, items, finish) play only on your phone. The TV keeps music, countdown/GO, world sounds and a quieter pack of engines. The TV covers a seat whose phone has sound off or has dropped | phone-audio 1, audio 2 | 5 | S |
| E2 | A hum you can hear: an octave up, 3–4× louder, a pitch per vehicle, boost and draft heard through it, no re-sending unchanged values | phone-audio 2 | 5 | S |
| E3 | Re-voice the 14 phone sounds for small speakers (today `wall` and `hit` sit below what a phone can play, and `hit` can clip); fill the 10 free sound slots | phone-audio 3, 4 | 4 | S |
| E4 | A sound check when you join: a chime, "heard it?" (catches the silent switch, which the game can't detect) | phone-audio | 4 | S |
| E5 | Lock-on warning on your phone when a drone or orb targets you (needs a new sim event) | phone-audio, audio 7 | 4 | M |
| E6 | TV mix: buses plus a limiter, music loop points and loudness, final-lap layers and stingers, hazard and world sounds | audio 1, 4, 5, 7 | 4 | S–M |
| E7 | Later: engine voices per kart on the TV, surface tyre sounds, reverb and ambience | audio 3, 9, 10 | 3 | M |

## F. Performance headroom (pays for A–E)

| # | Item | Source | Gain | Effort |
|---|---|---|---|---|
| F1 | Cull instanced props, terrain and ribbons per view (they're drawn track-wide today) | perf 2, rendering §3 | large at 4–6p | M |
| F2 | Less overdraw: sky drawn last, Snowglobe dome cheaper, sea one layer | perf 4 | M | S |
| F3 | One outline shader program (not ~10); constant-width outlines that fade with distance | perf 6, rendering 10 | S–M | S–M |
| F4 | Less per-tick garbage (snapshots, Recorder, input spreads); skip idle buffer uploads | perf 7, 10 | S | S |
| F5 | Update the scene graph once per frame, not once per view | perf 5 | S–M | S |


## H. Driving and balance (measured; see [ideas-driving](ideas-driving.md))

**Measured:**
- **Solo laps:** the six karts are within 6–8% of each other.
- **Six-kart races (48 autopilot races):** Moto and Zip win almost every time. With items on, Moto wins 22 and Zip 17, while Brick wins 0. Hot Rod, Hover and Brick are the bottom three in 45 of 48 races.
- **Why:**
  - A hit is close to a full stop, costing Zip 2.3 s and Brick 4.2 s.
  - Boosts only raise the speed cap, so slow-accelerating karts gain little from them.
  - Drift tiers 1 and 2 barely pay.
- **EMP and the lava pit:** confirmed that an EMP 30–40 m before the Gearworks pit drops Zip (and Buggy at 40 m) into the lava.

| # | Item | Impact | Effort |
|---|---|---|---|
| H1 | A spin-out slows you to about 35% of top speed instead of stopping you | 5 | S |
| H2 | 1 s of hit immunity after a spin, so nobody gets chain-stunned (your earlier decision 1) | 4 | S |
| H3 | Drift boosts give an instant speed kick of 4%, 8% or 12% by tier, so every tier is felt and every kart gains | 5 | S |
| H4 | Raise acceleration for Hot Rod, Brick and Hover; then trim Moto's grip | 4 | S |
| H5 | Weight matters in bumps: the lighter kart loses up to 15% speed | 4 | S |
| H6 | A boost pad clears an EMP, which closes the lava trap | 4 | S |
| H7 | Slipstream slingshot on pull-out; finished karts stop giving a slipstream | 3 | S |
| H8 | Boosts from drifts, tricks and near misses add up, capped at 2.5 s | 3 | S |
| H9 | Catch-up: leaders get fewer shields and shorter ones; a drone fired from the back hunts the leader | 3 | S |
| H10 | One signature trait per vehicle | 3 | M |

Each change is checked by rerunning the 48-race simulation. Lap-time and race targets are in the report.

## I. Shortcuts and separate paths, redesigned (see [ideas-courses](ideas-courses.md))

**What's wrong today:**
- Every alternate route copies the main road shifted sideways, beside the start straight. It can't be shorter, so the only gain is a boost pad.
- Three routes skip an item row.
- Battery's alley has no risk at all.

**Rules for the redesign:**
- A route saves 0.6–1.2 s when driven clean and costs 2.5–4 s on a fall, so skilled players take it and beginners don't need to.
- No fork before lap fraction 0.15; a sign gantry 2.5 s ahead of each fork.
- 1–2 routes per course plus at most one hidden one.
- The main road keeps the item rows.
- Target: each route is taken on 30–70% of laps.

| Course | Routes | Needs |
|---|---|---|
| Coast | Cliff path moved into the middle of the lap · a tide jump over an inlet · a hidden beach boardwalk | today's route data · gaps on routes |
| Battery | Service alley moved mid-lap · a charge lane straight through the chicane that opens only when you're boosting | today's route data · custom route shape plus a gate |
| Snowglobe | Frozen lake moved to the descent · a cornice jump at the summit · a hidden gap in the pines | today's route data · gaps on routes |
| Gearworks | Catwalk moved over the rolling gear · a pressure gate that a boosting kart bursts open for 4 s (the karts behind get through too). The lava pit and its rules are untouched | today's route data · a gate |

**Build order:**
1. Pin the autopilot to one route in a test harness, so each route can be timed. Assist driving is not touched.
2. Move the forks (data only).
3. Add gaps on routes.
4. Add custom route shapes and gates.
5. Add hazards on routes.

## J. New features, modes and theme (see [ideas-creative](ideas-creative.md))

**Phone limit (checked in the package code):** a game's controller layout is fixed when the phone joins. It allows up to 8 buttons drawn from Gas, Brake, Action, Drift, Item, Camera, flick and Recenter. New modes must reuse tilt plus those buttons with their race labels, as the garage already does. Different labels per mode would need a package change, so that is not planned.

| # | Idea | Pitch | Effort |
|---|---|---|---|
| J1 | **Theme: the Skyward Isles Grand Prix** | Floating islands over a sea of clouds; six island crews (one per kart) with code-drawn emblems racing for the Skyward Cup. Courses renamed to drop the toy names: Surfbreak Coast, Neon Boulevard, Frostcap Summit, Foundry Volcano. A cloud-sea horizon replaces the placeholder backdrops | M |
| J2 | **Sky Crew** | Players who have finished or dropped out steer a blimp with tilt and drop boosts or items on the race. No one sits idle | M |
| J3 | **Team races** (2v2, 3v3, 2v2v2) | Pooled points, no friendly fire, team colours | M |
| J4 | **Wildcard Cup** | Before each race, players tilt-vote on a rule card (e.g. items only, mirror, double boosts) | M |
| J5 | **Cup awards and a stats reel** | "Most hits", "best drift", "photo-finish king"... after a cup | S |
| J6 | **Per-player handicap** | Head start or item odds (separate from assist driving) | S |
| J7 | **Mirror courses; time of day and weather variants** | Cheap new content | M |
| J8 | **Signature looks** | Drift marks in each player's colour, a comic "impact stamp" on big hits, a crew-colour boost trail, a photo-finish postcard on the results screen | S–M |
| J9 | **New courses** | Dynamo Dam (spillway chute, timed turbine tunnel) · Stormvolt Ridge (lightning that reveals a ridge path) · Crane Quay (cranes moving containers open timed windows) · Sunfield Salt Flats (cheapest to render) | L each |
| J10 | Later | Elimination, relay, ghost time trial, weekly challenge seed, cosmetic unlocks; arena or battle mode (listed as later in the brief) | M–L |

## G. Perf gate for every v2 PR (from perf §4)
- **Setup:** UHD 770 (Chrome `--force_low_power_gpu`), 1920×1080, quality forced in the URL (`quality=low` and `quality=high`) plus Auto, 4 and 6 autopilot seats, all four courses, measured both with vsync and uncapped.
- **Fail if any of these happen:**
  - 4p Low average above 12 ms;
  - vsync p99 above 16.7 ms;
  - any frame over 35 ms after GO;
  - a regression beyond the baseline's noise.
- **Prerequisite:** add a max-frame field and a quality-step log to `stats.ts` first.

## Decisions only the owner can make
1. **Driving decisions:**
   - Post-hit immunity: today a spinning kart can be hit again and chain-stunned. Add about 1 s of protection after a spin (H2)?
   - Should boosts stay tied to each kart's acceleration, or flatten with the speed kick (H3)?
   - How much catch-up (H9)?
   - Contact racing by weight (H5)?
5. **Theme (J1):** adopt the Skyward Isles and rename the courses?
2. **Banked corners** (courses F14): needs a sim change and touches handling, which you asked to keep "only a little harder".
3. **Deeper S-bends or moving the forks** (courses F5, F12): these shift lap positions of items, zones and hazards. Gearworks' pit positions stay pinned either way.
4. **High-quality budget:** keep "60 fps on the governor" (today) or hold High to 12 ms?

## Proposed milestones
- **v2.1, "looks, lands, fair":**
  - Fixes: all of 0.
  - Look: A1–A5.
  - Feel: B1, B2, B4, B5.
  - HUD: C1–C3.
  - Phone audio: E1–E4.
  - Driving: H1–H6.
  - Performance: F1, F4.
  - Almost all small. The biggest jump in look, feel and fairness.
- **v2.2, "routes and spectacle":**
  - Shortcuts redesign: I, steps 1–4.
  - Spectacle: B3, B6, B7, C4–C7, D1–D3.
  - Driving and audio: H7–H9, E5, E6.
  - Look: J8, the signature looks.
- **v2.3, "a world and a party":**
  - Theme: J1, with D4–D7 built in that theme.
  - Modes: J2–J6.
  - Remaining: E7, A6, A7, F2, F3, F5.
- **Later:** J7, J9 (new courses), J10.

Every PR goes to the `v2` branch and deploys to a separate `tilt-rally-v2` worker, so v1.0 stays live.

## Not covered by this audit
- The course select, results, photo finish and podium screens were judged from code only. The course-select screenshot captured the garage countdown instead.
- No 2-, 3-, 5- or 6-player screenshots, and no laptop-window screenshots.
- The PLAYTEST-3 results table is empty, so no player feedback is in here yet.

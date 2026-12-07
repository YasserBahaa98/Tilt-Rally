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

## E. Audio

| # | Item | Source | Impact | Cost | Effort |
|---|---|---|---|---|---|
| E1 | A proper mix: buses, a final limiter, ducking on big moments (no more music pumping) | audio 1 | 5 | L | S |
| E2 | Engine sound per kart: gears, gas on and off, idle, pops when lifting off | audio 3 | 5 | L–M | M |
| E3 | Music loop points, per-track loudness, no final-lap pitch slide; final-lap filter or layers and stingers | audio 4, 5 | 4 | L | S–M |
| E4 | Sustained boost, slipstream and air sounds; impacts scaled by force; pass-bys with Doppler | audio 6, 8, 11 | 4 | L | S |
| E5 | Surface tyre sounds (offroad, ice, pads, belts); hazard sounds | audio 9, 7 | 4 | L | M |
| E6 | Per-course reverb, ambience, a light crowd | audio 10 | 3 | M (measure) | M |

## F. Performance headroom (pays for A–E)

| # | Item | Source | Gain | Effort |
|---|---|---|---|---|
| F1 | Cull instanced props, terrain and ribbons per view (they're drawn track-wide today) | perf 2, rendering §3 | large at 4–6p | M |
| F2 | Less overdraw: sky drawn last, Snowglobe dome cheaper, sea one layer | perf 4 | M | S |
| F3 | One outline shader program (not ~10); constant-width outlines that fade with distance | perf 6, rendering 10 | S–M | S–M |
| F4 | Less per-tick garbage (snapshots, Recorder, input spreads); skip idle buffer uploads | perf 7, 10 | S | S |
| F5 | Update the scene graph once per frame, not once per view | perf 5 | S–M | S |

## G. Perf gate for every v2 PR (from perf §4)
- **Setup:** UHD 770 (Chrome `--force_low_power_gpu`), 1920×1080, quality forced in the URL (`quality=low` and `quality=high`) plus Auto, 4 and 6 autopilot seats, all four courses, measured both with vsync and uncapped.
- **Fail if any of these happen:**
  - 4p Low average above 12 ms;
  - vsync p99 above 16.7 ms;
  - any frame over 35 ms after GO;
  - a regression beyond the baseline's noise.
- **Prerequisite:** add a max-frame field and a quality-step log to `stats.ts` first.

## Decisions only the owner can make
1. **Post-hit immunity** (feel balance 1): today a spinning kart can be hit again and chain-stunned. Add about 1–1.5 s of protection?
2. **Banked corners** (courses F14): needs a sim change and touches handling, which you asked to keep "only a little harder".
3. **Deeper S-bends or moving the forks** (courses F5, F12): these shift lap positions of items, zones and hazards. Gearworks' pit positions stay pinned either way.
4. **High-quality budget:** keep "60 fps on the governor" (today) or hold High to 12 ms?

## Proposed milestones
- **v2.1, "looks and lands":**
  - all of 0;
  - A1–A5;
  - B1, B2, B4, B5;
  - C1–C3;
  - E1;
  - F1 and F4 to pay for it.
  - Almost all of this is small and free or cheaper in frame time. This is the single biggest jump.
- **v2.2, "spectacle":** B3, B6, B7, C4–C7, D1–D3, E2–E4.
- **v2.3, "places":** D4–D7, A6, A7, E5, E6, F2, F3, F5.

Every PR goes to the `v2` branch and deploys to a separate `tilt-rally-v2` worker, so v1.0 stays live.

## Not covered by this audit
- The course select, results, photo finish and podium screens were judged from code only. The course-select screenshot captured the garage countdown instead.
- No 2-, 3-, 5- or 6-player screenshots, and no laptop-window screenshots.
- The PLAYTEST-3 results table is empty, so no player feedback is in here yet.

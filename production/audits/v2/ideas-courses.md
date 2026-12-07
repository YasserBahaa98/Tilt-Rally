# v2 ideas: shortcuts, alternate routes and new courses

**Scope:** ideas only, no game files changed. This follows up `courses.md` F5 and F12 and the owner's note: "Shortcuts and separate paths need to be redesigned."
**Sources:** `src/sim/track.ts` (BranchDef, lanes, confine), `src/sim/kart.ts:60-100` (respawns), `src/sim/race.ts:176`, `src/tracks/*.ts`, M2 rulings 10 and 13, `courses.md`.
**Fixed:** the Gearworks pit jump and its rules stay as they are (GUARD 3, GUARD_ACCEL 0.5, LONG_GAP 30, LANDING 8). Assist driving is untouched and nothing here is designed around it. Everything is built in code and original. Perf is costed per viewport, as in `courses.md`.
**Estimates:** lap lengths come from the control points (Coast about 1170 m, Battery about 960 m, Snowglobe about 915 m, Gearworks about 850 m). Time deltas assume a cruise of about 25 m/s. None of the deltas are measured. Section 4 says how to measure them.
**Offset signs:** all four courses run with the infield on the left of travel, so on the main loop's corners, inside means a negative offset. Check each sign with `branchAt` in a unit test before tuning.

## 1. Principles

### What the sim does today (the facts the design rests on)
- A branch is a copy of the main road shifted sideways by `offset × ease(u)`. The `ease` term pulls it in at both ends. It shares the main road's lap distance (`track.ts:25-28`), so progress, places and laps just work.
- A branch can only gain time in two ways:
  1. **Geometry.** Sitting on the inside of a corner shortens it by about offset × turn angle (in radians).
  2. **Surfaces.** Boost pads and belts on the branch.
  - On a straight there is no geometric gain, and the swing out and back makes the branch slightly longer.
- **Falling off a drop edge** puts you on the main road at `safeS − 12 m`, from a stop (`kart.ts:65,87`). `safeS` follows you along the branch, so you lose about 12 m plus a standing start, roughly 2.5–3 s.
- **Falling into lava from a branch** costs the same plus the 3 s guard at half acceleration (`kart.ts:92-100`), roughly 3.5–4 s.
- **Hazards ignore karts on a branch** (`race.ts:176`, `k.route !== 0`). Today this never matters. Once branches move mid-lap, it becomes a hidden reward unless it is shown on screen.
- **Fixed rules:** `from < to` (a branch cannot wrap past the line), and a branch is never over a pit.

### What's wrong with the current four
| Course | Branch (fractions) | Problem |
|---|---|---|
| Coast | Cliff path 0.02–0.225, −25, drop | Runs beside the start straight (0–0.26), so there is no geometric gain. The only reward is one pad, against a fall that costs about 3 s. It also skips the item row at 0.18. Likely result: "never take it" for most players. |
| Battery | Back alley 0.03–0.235, +22, walled | Runs on the outside of a straight. It has its own item row and an exit pad, but the main road has a pad at 0.05 that alley drivers miss. With no risk at all, it is a coin flip rather than a choice. |
| Snowglobe | Frozen lake 0.02–0.23, −25 | It is meant to cut the opening bend, but the opening is a near-straight until about 0.26. Half of it is ice, so likely result: "never take it". It also skips the item row at 0.16. |
| Gearworks | Catwalk 0.02–0.31, +34, lava drop | On the outside, so it is longer. It has 2 pads but skips the belt (×1.15 top speed from 0.02 to 0.15) and the item row at 0.14, against a lava fall that costs about 4 s. The result is unclear, and it could easily be "never take it". |

Problems shared by all four:
- All four fork in the lap-1 start bunch (F12), before anyone is up to speed. On laps 2 and 3 the fork comes about 1 s after the line, with no warning.
- All four are the same shape, a parallel ribbon beside a straight, so no course's route is memorable.
- Three of the four branches skip an item row without saying so.

### Rules for the redesign
1. **Risk vs reward as a break-even rate.** A shortcut that saves G seconds clean and costs L seconds on a fall is worth taking when your success rate p is above L / (G + L).
   - Target G of 0.6–1.2 s and L of 2.5–4 s. That puts break-even at 70–85%.
   - Skilled players clear it more than 90% of the time and take it. Beginners clear it about 50% of the time and are better off on the main road. The group sorts itself, and nobody is told what to do.
2. **No "always take it".** Every positive-delta shortcut has a real cost: a drop or lava edge, narrow width, a gate condition, or a missed item row.
3. **No "never take it".**
   - The clean gain must be at least 0.5 s, enough to feel.
   - A pure *alternate* (delta about 0) must offer something the main road doesn't: items, or a way past a hazard.
4. **The main road is always fine.** It is never punishing, and it keeps the item rows. In a mixed group, the non-gamers' road keeps their catch-up items.
5. **How many:**
   - 1–2 signposted routes per course, plus at most one hidden path.
   - No two branches overlap in lap fraction.
   - At most one route per third of the lap.
6. **Where in the lap:**
   - Not before 0.15, so the lap-1 bunch has spread out.
   - Not inside a narrow, the pit run-up, or within 0.03 of a hazard crossing. A rejoin that lands on a narrow's inside apex is fine.
   - Best spot: the inside of the course's biggest sweeping corner, or a chicane.
7. **Readability (on 6 split views, about 2.5 s ahead, roughly 60–70 m):**
   - A split-sign gantry in the course accent colour, plus road arrows at the mouth.
   - The risk should be visible from the mouth: no walls means a drop. The exit should be visible too, so players can see the payoff.
   - Hidden paths get no signs, only a diegetic clue such as tyre tracks, a broken fence or a lit doorway.
8. **Skill vs item use:**
   - Skill gates: width, drop edges, jumps, and arriving with a drift boost.
   - Item gates must accept *any* boost source (pad, drift tier, Nitro, Power Surge), so the leader isn't locked out and the back of the pack (who get more Nitros) gets an extra way through.
   - A "first one opens it for the next few" gate gives the mixed group a shared moment.
9. **Hazards and branches:** either put the hazard on the branch too (a new feature), or show that the branch avoids it, for example the gear rolling past beneath the catwalk. Never rely on the hidden `route !== 0` rule.

## 2. Per-course redesign

Key: **[B]** works with today's BranchDef (data plus render only). **[N: name]** needs the named new sim feature, listed after this section.

### Clockwork Coast
| | Cliff path (moved) [B] | Tide jump [N: branch gaps] | Boardwalk (hidden) [B] |
|---|---|---|---|
| Where | 0.26–0.37: the left sweep from the straight into the hairpin | 0.84–0.93: the left sweep after the kicker, back to the beach | 0.06–0.17: behind the beach bars, seaward |
| Shape | offset −18, width 6, rise 6, drop edge, ramp 0.35. It rejoins on the hairpin's inside. | offset −14, width 7, walled except for a 10 m gap over a tidal inlet. A pad 15 m before the lip. | offset +16, width 6, walled, a wooden deck, items [0.5] |
| Risk | No rails on a cliff ledge. A fall costs about 3 s. You arrive at the hairpin on its tight inside. | Too slow over the gap means water: drop respawn on the main road, about 3 s. | almost none |
| Reward | about −1.0 s (about 25 m shorter), plus the pad moved to u 0.5 | about −0.8 s and a jump trick | about +0.3 s slower, but a second item row |
| Signs | A sign gantry at 0.23. The ledge is visibly unrailed. The lighthouse beam marks the exit. | Buoys and a wooden ramp with chevrons. The gap is visible from the mouth. | Only tyre tracks in the sand between two bars |

- Item row 0.18 stays on the main road and is now outside every branch.
- Feature note: the cliff path keeps today's drop rules.

### Battery Boulevard
| | Service alley (moved) [B] | Charge lane [N: offset profile + gate] |
|---|---|---|
| Where | 0.43–0.56: through the block on the inside of the big left corner. The tram at 0.37 is before it. | 0.70–0.87: straight through the chicane between the towers |
| Shape | offset −16, width 5.5, walled, items [0.5], an exit pad | A straight chord, about 135 m against about 157 m of road. Width 6, walled. A shutter at the mouth opens only for a kart that is boosting. |
| Risk | Narrow and walled: a bad entry scrapes the walls. | Arrive without a boost and the shutter stays shut, so you have lined up wide and lose about 0.3 s. |
| Reward | about −0.6 s, plus items | about −1.2 s (no lifting through the S) |
| Signs | A neon "SERVICE" arch, and a lit doorway with the exit visible through it | A charge meter over the shutter, lit in the accent colour. It flashes green when the kart in view is boosting. |

- The skill test for the charge lane: carry a drift boost out of the bridge-descent corner (0.66–0.70), or spend a Nitro. It is a skill gate and an item gate in one.

### Snowglobe Summit
| | Frozen lake (moved, F12) [B] | Cornice jump [N: branch gaps] | Pine gap (hidden) [B] |
|---|---|---|---|
| Where | 0.68–0.87: the inside of the icy left descent | 0.49–0.555: the inside of the summit switchback | 0.27–0.36: through the pines on the climb |
| Shape | offset −22, width 12, rise −0.6. Ice from u 0.2 to 0.8, a pad at u 0.85. Snowbank walls. | offset −10, width 6, a 7 m gap over a snow gully, drop edge | offset −9, width 5, walled by trees |
| Risk | Ice: a slide wide costs about 1 s against the bank | A fall costs about 3 s | low |
| Reward | about −0.9 s clean (about 30 m shorter on a 90°+ bend) | about −0.7 s, plus a view out over the valley (pairs with F9) | about −0.3 s |
| Signs | A flag gate at the shore at 0.65, and the pad's glow visible across the ice | Marker poles with orange tops, and a visible ramp lip | A broken ski fence, and ski tracks going in |

- Ice readability (from `courses.md`): the lake surface needs a darker blue-grey with crack lines, or none of this works.

### Gearworks Volcano (the pit jump is unchanged: no branch from 0.60 to 0.70)
| | Catwalk (moved) [B] | Pressure gate [N: gate, shared timer] |
|---|---|---|
| Where | 0.33–0.55: the inside of the long left sweep round the gears, over a slag pool | 0.74–0.88: the inside of the sweep past the lava lake, back towards the line |
| Shape | offset −24, width 6, rise 3, drop edge plus lava, ramp 0.35, pads at u 0.4 and 0.65 | offset −15, width 6, walled. A steel door at the mouth bursts open when a boosting kart hits it, stays open 4 s, then slams shut. |
| Risk | Lava: about 4 s (guard plus half acceleration, kept as is) | Hit it closed without a boost and you are bounced to the main road, about 0.5 s lost |
| Reward | about −1.0 s, and it passes over the rolling gear at 0.45 | about −0.8 s. Whoever opens the door holds it open for the karts behind. |
| Signs | A gantry at 0.30. The gear is seen rolling *under* the catwalk, which shows why it is safe. | A pressure gauge on the door that rises as a boosting kart approaches, and steam at the hinges |

- With the catwalk moved, the belt straight (0.02–0.15) has no branch beside it, and that is fine: the belt is the opening's set piece.
- Perf: Gearworks is the heaviest course (14.6 ms on High), so keep it to 2 branches. Build the door as 1 merged mesh with a hinge transform.

### New sim features, smallest first
1. **Item-row and hazard audit (data):** keep every main-road item row outside branch spans, or mirror it onto the branch with `items`. Sim change: none.
2. **Branch gaps** (`BranchDef.gaps: {from,to}[]`, in branch u):
   - Add a gap test for `route > 0` next to `gapAt`.
   - A fall uses `respawn(DROP_BACK)`, or `lavaRespawn` if `lava`. The main-road pit code is untouched.
   - Items glide over, as they do now (`items.ts:120`).
3. **Offset profile** (`BranchDef.profile: [u, offset][]`, interpolated, replacing `offset × ease` when present):
   - Makes chords through chicanes possible, and offsets that change sign.
   - `sep` (where the divider starts) has to be computed from the profile.
   - Projection works as long as the branch stays within about 30 m of the centre line (`WINDOW = 40`).
4. **Gate** (`BranchDef.gate: { at: u, need: 'boost', open: seconds }`):
   - While the gate is shut, `laneAt` refuses the switch into that route, so the kart stays confined to the main road and touches a wall.
   - "Open" is a per-race timer in `race.ts`, set by any kart with `boost > 0` reaching the mouth.
   - It is deterministic, so autopilot runs repeat exactly.
5. **Route hazards (optional):** `HazardDef.route`, so a hazard can sit on a branch and the hidden immunity in `race.ts:176` becomes a choice. It would allow a timed-window route, for example a steam vent on the catwalk. Not needed for the sets above.

Every branch needs a sign gantry (1 merged mesh per course, 1 draw per viewport). Each extra branch ribbon costs about 1–2 draws per viewport.

## 3. New course concepts
The existing four share a world of machines and energy in real places (coast, city, alpine, volcano). These four extend it with new moods: storm night, dawn, harsh noon and overcast industrial. None uses wind-up or toy themes or pastels.

1. **Dynamo Dam** (dawn, a mountain reservoir).
   - **Hook:** race along the crest of a working hydro dam, then down its face.
   - **Set piece:** a spillway chute. The road drops down a concrete slope beside sheets of white water (a scrolling-UV ribbon), with spray as cheap particles.
   - **Shortcut:** the turbine-hall tunnel through the dam. A gate opens on a cycle when the sluice is up, so it is a timed window [N: gate with a periodic timer]. Inside, the spinning turbines rush past as a tunnel speed cue.
   - **Build:** the dam is extruded boxes plus 1 instanced turbine.

2. **Stormvolt Ridge** (night, a thunderstorm, a wind farm on a ridge).
   - **Hook:** lightning strikes the course, and you can see it coming.
   - **Set piece:** lightning rods along the ridge glow for 1.5 s, then strike, leaving a spin-out patch on the road for 1 s (a hazard on a telegraphed cycle). Turbine blades sweep overhead as a speed cue.
   - **Shortcut:** a drop-edge ridge path across a saddle, open only in the dark. The flash reveals its edges, so the readability *is* the risk.
   - **Build:** a uniform flash, instanced turbines, and an emissive bolt ribbon.

3. **Crane Quay** (overcast, a container port).
   - **Hook:** a maze of stacked containers that the gantry cranes rearrange.
   - **Set piece:** drive through the hold of a moored cargo ship, in one side and out the other, as a tunnel.
   - **Shortcuts:**
     - A container-stack alley whose middle box is lifted out by a crane on a cycle: a moving-hazard window [N: route hazards].
     - A pressure-gate-style crate wall that a boosting kart smashes [N: gate].
   - **Build:** the containers are 1 instanced box mesh with per-instance colour, which is cheap even at 6 views.

4. **Sunfield Salt Flats** (harsh noon, a solar plant on a salt pan).
   - **Hook:** a wide-open course where you can see every route at once.
   - **Set piece:** a central solar tower ringed by mirror fields. The mirrors tilt as you pass (a vertex shader) and flash in your eyes.
   - **Shortcut:** an open-pan alternate on a salt crust that is fast but loose (ice-like grip, white salt with blue cone markers). It offers 2 lines, one inside and one outside the mirror field [B].
   - **Build:** a flat ground plane, instanced mirrors, and the cheapest perf of the eight courses. It suits being the cup opener.

## 4. Suggested order and validation

### Build order
1. **Measure first.**
   - Add a test-only autopilot route pin, in the test harness and not in assist code. If the autopilot in `input.ts:53-59` is shared with assist, the pin goes in the harness.
   - Record clean lap times per route on all four current courses. This sets the baseline, and it will confirm or refute the "never take it" calls in the table above.
2. **Data only [B]:**
   - Move the four existing forks: Coast cliff, Battery alley, Snowglobe lake, Gearworks catwalk.
   - Fix the item-row overlaps.
   - Add the sign gantries.
   - Add the two hidden paths (Coast boardwalk, Snowglobe pine gap).
   - None of this moves any main-road fraction, including the Gearworks pit.
3. **Branch gaps:** Coast tide jump and Snowglobe cornice. Unit tests: a fall in a branch gap respawns on the main road, and the main-road pit respawn is unchanged (the existing tests must still pass).
4. **Offset profile and gate:** Battery charge lane and Gearworks pressure gate.
5. **Route hazards and the new courses**, one at a time, each inside the 12 ms 4-player budget.

### Validation
- **Autopilot (automated):**
  - Clean lap delta per route must fall inside its target band (−0.5 to −1.5 s for shortcuts, ±0.3 s for alternates).
  - Measure the fall cost on each route by forcing a fall at the route's middle.
  - Check break-even L/(G+L) is between 0.65 and 0.85.
  - Gate tests: shut without a boost, open with one, open for exactly N s.
- **Telemetry in playtests:** log the route taken per kart per lap. In a mixed 4-player group, each signposted route should be taken on 30–70% of laps. Any route under 15% or over 85% needs a retune.
- **Playtest questions:**
  1. Did you see the fork in time to choose?
  2. Before you took it, could you tell what could go wrong?
  3. Why did you pick your route?
  4. Did the main road ever feel like the "losers' road"?
  5. Did anyone find a hidden path, and how?
  6. Did the gate feel fair when it shut on you?
  7. Ask the non-gamers specifically: did you ever feel you *had* to take a route you couldn't drive?

---
audit: v2 game feel ("juice") and moment-to-moment racing
build: v1.0 (54351f6), read at branch v2 (99c9f68)
date: 2026-12-07
author: game-designer (autonomous, audit only; no game files changed)
---

# v2 audit: game feel and racing

**Bounds respected:** no handling changes (DRIFT_EASE 0.4 and SPEED_UNDERSTEER 0.62 stay as they are), no assist-driving
proposals, no Wii-Phone package changes. Phone feedback here means **choosing which existing cue the game sends**
(`out.sfx(seat, name)` in `src/phone.ts:70`), never haptics. Every proposal below is render, HUD or audio only unless it
says **sim**. A sim change only adds an event and never changes a number.

**Inputs:** FOUND: `design/game-brief.md`, `docs/M2-REPORT.md`, `docs/PLAYTEST-3.md`, `src/sim/{kart,race,items,vehicles}.ts`,
`src/render/{camera,fx,speed,karts,face,hud}.ts`, `src/render/world/capsules.ts`, `src/replay.ts`, `src/main.ts`, `src/phone.ts`,
`src/audio/race-audio.ts`, 25 baseline screenshots. ABSENT: PLAYTEST-3 results (the table is empty), any `design/gdd/` or
`data/` tuning file, and registry entries (`design/registry/entities.yaml` is empty). So the **impact** scores are a designer's
judgement, not playtest evidence. **Frame cost** is estimated from the code, not profiled; measure each PR against the
4-player 12 ms bar.

**What already works:** speed lines and radial blur (`speed.ts`), FOV kick on boost, rumble near top speed, landing squash,
a barrel roll for tricks, dizzy stars, face moods, capsule pop and regrow, tier-coloured sparks, slipstream wind lines and
the photo-finish replay. v1 has the right pieces. What it lacks is **impact and escalation**: most moments get one fixed
response, whether they are small or big.

## Ranked findings

Each finding lists impact (1–5), fairness risk, frame cost and effort (S/M/L).

### 1. Hits have no impact frame, and the attacker never learns they hit
- **Now:** `hitKart` sets spin 1 s, speed ×0.3 and boost 0 (`items.ts:78-85`). The only visual response is a 0.5 camera shake on
  the **victim's** view (`main.ts:541`) and the circling stars (`fx.ts:252-256`). `fx.ts` draws no burst on `hit`. The phone cue
  goes to the victim only (`phone.ts:46`). `CALLOUTS` has no hit confirm (`main.ts:329`). A blocked shot is completely silent: the shield
  is zeroed with no event (`items.ts:80`, `race.ts:222`).
- **Proposal:** the victim gets a 60–80 ms **render-only hold** of their own view (their controls are already cut by the spin,
  `kart.ts:115-120`, so the hold costs them nothing). Add a one-frame white flash on the kart, a 12-star impact burst and a
  short pitch-up "pop" of the body. The **attacker** gets a "HIT!" callout in their view, a +4° FOV pulse and the existing `hit` phone cue
  (or a `trick` cue as the hit confirm). **Sim:** add a `block` event when a shield soaks a hit, so the game can show a glass-shard burst
  and play a ping.
- **Impact 5** · **Risk:** none. Never pause the sim (shared split screen); only that one view's render holds · **Cost** ~0 ms ·
  **Effort S**

### 2. The kart body barely moves: no pitch, suspension or visual drift angle
- **Now:** the body leans ±0.2 rad from steering and drift (`karts.ts:92`) and pitches only in the air (`karts.ts:94`). Landing
  squash is a fixed 0.14 s sine, the same for a curb hop and a lava-pit jump (`karts.ts:87-91`). Nothing pitches on
  throttle or brake, and nothing shows the drift's slip angle. The drift look comes only from the camera's yaw lag (`camera.ts:38`).
- **Proposal:** a per-kart **spring-damper**, render only, driven by:
  - the change in speed each tick (squat on gas, nose-dive on brake or wall)
  - sideways load from `slip` and steering (roll)
  - landing `vy` (squash scaled by fall speed, capped)

  Add a **visual drift yaw** of 15–25° that eases in with the same `min(1, charge/DRIFT_EASE)` the sim uses (`kart.ts:168`), so
  the look matches the gentle ease-in the owner chose. A spin-out gets a slight bounce at the end.
- **Impact 5** · **Risk:** the visual yaw doesn't move the collision point. Keep it ≤25° so a nose doesn't look like it is in
  the wall · **Cost** <0.05 ms (a few float ops per kart) · **Effort M**

### 3. Drift tiers only change colour, and every boost looks the same
- **Now:** tiers 1–3 share one spark size (0.55) and one count (1 per side). Only tier 3 gets 2 per side (`fx.ts:161-163`).
  When a tier is reached, the TV shows nothing; only the phone pings (`phone.ts:74-76`). Flames are one orange whatever the source
  (`fx.ts:128-129, 231`). Only a tier-3 release gets a burst (`fx.ts:195`).
- **Proposal:** an escalation ladder by tier:
  - sparks per side 1/1/2/3, size 0.35/0.5/0.65/0.8
  - tyre smoke from tier 1
  - when a tier is reached: a ring burst and a rim flash on the kart
  - flames tinted by the tier that fired them (blue, orange, purple); start, trick and nitro keep their own colours
  - flame length scaled by the boost seconds left
  - a smaller release burst for tiers 1–2
- **Impact 5** · **Risk:** none · **Cost:** sprites come from the existing 900-particle pool. Fill rate is the real cost on the
  UHD 770, so put smoke behind `LOOK.particles` (`fx.ts:119`) · **Effort S**

### 4. Items are hard to read: a Bounce Orb looks like an item capsule
- **Now:** orb shots are cyan 0x7df9ff with a cyan glow (`fx.ts:131, 274`). The item capsules are cyan 0x37c8ff (`capsules.ts:29`). In
  `gearworks-4p-auto.jpg` a row of capsules reads exactly like incoming orbs. Mines are a 0.6 m dark dome (`fx.ts:132`). A
  homing drone gives its target no warning, even though `Shot.target` is known (`items.ts:64`).
- **Proposal:**
  - Give orbs a hostile colour (hot magenta or red) and a short trail.
  - Make mines taller: a blinking beacon pole that is visible from about 40 m.
  - Show an incoming-drone arrow on the target's view edge, plus the existing `hit`-family cue on their phone when the drone is about 1 s away.
  - Shield break: glass shards (needs finding 1's `block` event).
- **Impact 4** · **Risk:** low. A drone warning helps the target a little; the drone still homes · **Cost** ~0 · **Effort S–M**

### 5. Respawns teleport, and the camera swoops through the world
- **Now:** a fall or lava respawn copies a new `spawnKart` in place (`kart.ts:86-101`). The camera only snaps on its first frame or
  on a look-back flip (`camera.ts:44`). Otherwise it lerps at 12/s and yaws at 6/s (`camera.ts:38, 45`), so it flies across the map.
  The 3 s guard is a hard on/off blink at 8–16 Hz that hides the kart (`karts.ts:74`), so the player loses sight of their own kart
  exactly when they have to steer from a stop.
- **Proposal:** when the kart moves more than 15 m in one tick, **cut** the camera and fade in from white over 150 ms. Show a visual
  drop-in: the kart appears 2 m up and settles with squash in 0.25 s (render offset only). Replace the blink with a steady hologram
  rim or pulsing glow that never hides your own kart. Keep a faint blink for the other players' views.
- **Impact 4** · **Risk:** none. Control starts on the same tick, and the lava pins (GUARD 3, GUARD_ACCEL 0.5) are untouched
  · **Cost** ~0 · **Effort S**

### 6. The start is three digits over a static camera
- **Now:** the HUD shows "3-2-1-GO!" (`hud.ts:158`). The camera sits behind the kart. Holding Gas shows nothing, and the
  perfect start is a callout plus a star burst (`main.ts:329`, `fx.ts:195`).
- **Proposal:**
  - During "3", each view swoops from a high 3/4 grid shot down into chase. It must settle by tick 150, before the 20-tick start window (`race.ts:49`).
  - Holding Gas makes the kart squat, spin its rear wheels and puff exhaust. Show this the same way all through the countdown, so it doesn't reveal the window.
  - A perfect start adds a short wheelie pitch and a flame burst.
- **Impact 4** · **Risk:** the auto-quality governor judges countdown frames (`main.ts:524-525`). A wide swoop draws more and could push a
  borderline laptop to Low. Keep the swoop inside ticks 0–30 (before judging starts), or keep it tight · **Cost** ~0 after
  settling · **Effort M**

### 7. The finish gets the same chase camera, a small banner and some confetti
- **Now:** a 70-piece confetti burst at the kart (`fx.ts:200-205`) and a "FINISH!" banner (`hud.ts:169`). The camera keeps chasing
  a kart now driven by autopilot (`race.ts:102`). The photo-finish replay waits until the whole race is done, up to 30 s later (ruling 18).
- **Proposal:** when you finish, your view's camera swings to a front 3/4 orbit and then pulls back slowly. The banner becomes your
  place, large, in its place colour ("1ST!"). The winner gets a gold flash and streamers from the gantry. On a photo-finish
  crossing, both views show a "PHOTO FINISH!" stamp straight away, so the end-of-race replay feels connected. Racers still
  driving are not affected.
- **Impact 4** · **Risk:** none · **Cost** ~0 · **Effort M**

### 8. Overtakes and thrill callouts are nearly invisible
- **Now:** a place change only bumps the place badge (`hud.ts:126`). There is no sound and no phone cue. Callouts are small, letter-spaced
  text under the lap counter ("SLIPSTREAM" in `gearworks-4p-auto.jpg`, `hud.ts:177`), easy to miss in a quarter-screen on a TV.
- **Proposal:** on a place gain, show a green "+1" pop by the badge and play a pan-matched whoosh. On a place loss, flash the badge red. Rate-limit
  both to one per second so a pack doesn't spam them. Send the gain to the phone using an existing cue name. Make callouts a
  centre-low stamp with a scale pop and the moment's colour (start green, trick gold, near-miss white, slipstream cyan). On the final lap, a
  lead change gets a sting.
- **Impact 4** · **Risk:** none · **Cost** ~0 (DOM) · **Effort S**

### 9. The camera never reacts to drifting, boost size or air time
- **Now:** a fixed 6/s yaw follow, no roll and a constant +12° FOV for any boost (`camera.ts:15, 35-46, 65`). Landing is shake only
  (`main.ts:546`).
- **Proposal (Standard, Far and Close presets; leave Bumper alone):**
  - In a drift, ease the look target up to 0.8 m toward the drift's outside and roll the camera 2–3°.
  - Scale the boost FOV kick by source: tier 1 at +8°, tier 3 at +16°, plus a 100 ms pull-back.
  - In the air, soften the vertical follow and lift the view slightly so the landing stays in shot.
  - On landing, dip the camera 0.1 s in proportion to the fall speed.
- **Impact 4** · **Risk:** motion comfort on a big TV. Cap the roll and stay under the current shake amplitude · **Cost** 0 · **Effort S**

### 10. Wheels and steering are animated literally
- **Now:** the front-wheel angle comes from the heading change (`karts.ts:78-80`), so in a drift the wheels point *into* the turn
  (no countersteer). Wheels keep rolling at full speed through a spin-out (`karts.ts:83-84`) and never droop in the air.
- **Proposal:**
  - In a drift, countersteer the front wheels against `driftDir`, scaled by the ease.
  - Lock the wheels in a spin-out.
  - In the air, let the wheels droop and spin free.
  - On Gas from low speed, add wheelspin and smoke for the low-acceleration karts (Brick, Hot Rod), so the stats show.
- **Impact 3** · **Risk** none · **Cost** ~0 · **Effort S**

### 11. Wall contact is a thud with no sparks
- **Now:** the kart is turned along the wall and slowed by the impact angle (`kart.ts:196-210`). Events are spaced 20 ticks apart
  (`race.ts:120`), and the camera shakes 0.2.
- **Proposal:** while `k.walled` is set at speed, throw a continuous scrape-spark stream on the wall side and play a grind loop. A head-on hit
  gets a compression squash (from finding 2) and dust.
- **Impact 3** · **Risk** none · **Cost** a few sprites a tick · **Effort S**

### 12. The podium is a static shot
- **Now:** a fixed camera at (0, 4.2, 17). The top three stand on blocks with the `cheer` animation (`main.ts:416-427, 609-614`).
- **Proposal:** reveal 3rd, then 2nd, then 1st, 0.6 s apart: each block rises with a thump. Then confetti and streamers from the fx pool,
  a slow dolly in on the winner, and the winner's kart hops and plays its horn. The cup final gets a trophy beat and a longer hold.
  This is the "night out" photo moment.
- **Impact 4** · **Risk** none · **Cost:** a menu scene, outside the race budget · **Effort M**

### 13. There is no slingshot moment when you pull out of a slipstream
- **Now:** the wind lines show while `draft ≥ DRAFT_ON` (`fx.ts:240`). The pull continues for about 0.45 s while `draft` drains
  (`race.ts:209`), but pulling out to pass has no feedback.
- **Proposal:** when a drafting kart's sideways offset leaves `DRAFT_SIDE` while `draft ≥ DRAFT_ON`, burst the wind lines out
  sideways, kick the FOV by +4° and play a whoosh. That turns the existing pass into a moment.
- **Impact 3** · **Risk** none (visual only) · **Cost** ~0 · **Effort S**

### 14. Item pickup and roulette don't land
- **Now:** the capsule swells and vanishes (`capsules.ts:11-17`), and the HUD roulette spins for 60 ticks (`race.ts:48`). The kart itself
  shows nothing.
- **Proposal:** a capsule-coloured ring burst at the kart on pickup, a small flash where the roulette lands, and a brief gleam on
  the kart's rear. The last-place triple Nitro shows "×3" as a stamp.
- **Impact 2** · **Risk** none · **Cost** ~0 · **Effort S**

### 15. A spin-out is the same 1 s for every hit
- **Now:** `HIT_SPIN` is 1.0 s, at 4π rad/s (`kart.ts:47, 118`).
- **Proposal:** keep the timing. For a hazard knock, vary the look only: a tumble-hop instead of a flat spin, and a different star colour. That way a jeep
  hit reads differently from an orb hit.
- **Impact 2** · **Risk** none · **Cost** 0 · **Effort S**

**Suggested first PR (all S, ~0 ms):** findings 1, 3, 5, 8 and 4's orb colour.

## Balance and fairness concerns (separate from feel)

**Health: CONCERNS.** These are unmeasured: there are no targets in `design/`, the registry is empty, and the PLAYTEST-3 results are
blank. There is **no speed rubber-banding** in the sim (catch-up comes only from item odds, `items.ts:10-14`, and slipstream). That
respects skill and should stay.

1. **There is no protection after a hit.** `hitKart` (`items.ts:78-85`) can hit a kart again while it is already spinning, which resets
   the spin to 1 s. Only hazards have a 60-tick cooldown (`race.ts:176`). In a 6-kart pack, mines followed by an orb can chain-stun. **Suggest:**
   1–1.5 s of hit immunity after a spin ends, drawn with the shimmer from finding 5. This is a fairness fix, and it does not change handling.
2. **An EMP can push a kart into the Gearworks pit.** The pit is "only just clearable" at top speed 35.75 (`vehicles.ts:7`). An
   EMP caps top speed at ×0.6, and ×0.6 with the pad boost ×1.35 is 0.81 (`kart.ts:49, 66`), which is likely short of the pit. So an EMP fired at the run-up
   probably forces a lava fall (a full stop plus 3 s at half acceleration). Unverified: add a sim test. If it is confirmed, let the
   run-up pad clear `slow` (keep the LONG_GAP and GUARD pins).
3. **Vehicle parity was tuned on one course.** Parity was checked by autopilot laps on Clockwork Coast before M2 added the
   narrows and drift corners (`vehicles.ts:6-7`). Turn × grip puts Moto at 3.25 against Hot Rod's 1.65, the same 2× gap. Hot Rod may not be viable on
   the narrowed courses. **Suggest:** an autopilot lap-time harness across all 4 courses, aiming for within 7%.
4. **Finished karts still give a slipstream.** `slipstreams()` (`race.ts:204-208`) does not skip `o.finish`, though `bump()` and
   `ahead()` do. So a winner on the lap of honour tows the chasers. This is minor; skip finished karts for consistency.
5. **Leaders may hold the lead too easily.** The front bucket gets Shield 4 and Mine 4 out of a total weight of 14 (`items.ts:11`). An 8 s shield also blocks EMP and Surge
   (`race.ts:222`). The back of the field has no tool aimed at the leader: a drone only chases the kart just ahead (`race.ts:235-238`). That
   may be right for a skill-forward group, but it is the classic "beginners stop having a chance" risk the brief warns about. **Measure** how
   often the lead changes after lap 1 in PLAYTEST-3 before changing the odds.

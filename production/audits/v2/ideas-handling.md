# v2 Ideas: Handling Mechanics

**Date:** 2026-12-07 · **Branch:** v2 · **Scope:** how the kart *drives*: `src/sim/kart.ts` `stepKart`, `src/sim/input.ts`
`SteerFilter`, wall/offroad in `src/sim/track.ts`, and how it is shown in `src/render/karts.ts` and `camera.ts`. Stat balance between
vehicles is in `ideas-driving.md` and is not repeated here. Kart-kart weight, hit floor and the boost kick are covered there (#1, #3, #5).
**Bounds:** DRIFT_EASE 0.4 and SPEED_UNDERSTEER 0.62 are untouched, as is `applyAssist`. No proposal makes the basic drive
(gas plus tilt) harder unless it says so. No repo files were edited apart from this one.

**Method:** a patched copy of `kart.ts` in the scratchpad (`handling/`), with each change behind a flag. `laps.ts` runs
`autopilot` for 3 laps from a standstill for 6 vehicles on 4 courses (24 runs). `micro.ts` measures wall hits and turning on
`straightTrack`. `test/kart.test.ts` was re-run against the patched copy. Everything is deterministic.

## 1. How handling works today (one 60 Hz tick)

1. **Input** (`input.ts:17-30`, applied to every seat in `main.ts:433`, keyboard and dummies included). The phone sends steer at
   about 30 Hz (15 Hz on the relay). There is a 0.04 dead-zone, then a **linear** rescale, then a 50 ms one-pole smooth (90%
   reached in 115 ms). Keys give -1, 0 or +1 through the same filter, so there is a short ramp and no snap.
2. **Clamp and spin** (`kart.ts:113-121`). Steer is clamped to ±1. A spin-out ignores input and ends any drift.
3. **Speed** (`:134-147`). Gas follows a `max(0.15, 1 − v/top)` accel curve toward a stack of top-speed caps. Over a cap the kart
   only coasts down at DRAG 7 m/s². Brake is 36 m/s², so 30 m/s goes to 0 in 0.8 s.
4. **Drift** (`:149-160`). Press Drift with |steer| > 0.2 above 10 m/s, and the **direction is locked to the sign of steer at
   that tick**. Charge builds at 1–1.5× per second. Releasing on gas fires the tier boost. Releasing off gas, or dropping
   below 6 m/s, fizzles.
5. **Turn** (`:162-177`). `heading −= turn × eff × mult × grip × DT`. The yaw rate follows the filtered steer instantly: there
   is no yaw inertia. Grip is `v.grip × min(1, v/8) × (1 − 0.62 × v/top)`, so steering is already speed-sensitive. At full
   lock and top speed the Buggy yaws at 0.87 rad/s. In a drift (`:169`) the effective steer runs from **−0.15 (steer out) to
   0.3 (neutral) to 0.75 (steer in)**, times `1.15 × v.drift`, with understeer 0.2. All of it eases in over 0.4 s.
6. **Slip** (`:172, :183`). Lateral velocity exists **only in a drift**, and it decays ×0.85 per tick. In a steady drift it
   settles at ≈ 0.037 × speed, which is about 1.3 m/s or **a 2° slip angle** at 35 m/s. Normal cornering has zero slip: the
   kart runs on rails.
7. **Walls** (`:196-210`). The kart is pushed back to the wall line. Speed is multiplied by `1 − 0.6·|sin d|`, where d is
   the impact angle. Heading **snaps parallel to the wall in one tick**. Slip is zeroed and the **drift always ends**.
   Measured at 30 m/s on gas, the speed kept is: 5° 95%, 15° 85%, 30° 70%, 45° 58%, 60° 48%, 90° 40%.
8. **Offroad** (`:135, :211`). The top cap becomes ×0.45 and speed bleeds at 7 m/s². Grip is unchanged. This is already
   "drag, not stop".
9. **Air** (`:163, :215-238`). There is **no steering in the air**, so heading is frozen at take-off. On landing, vy is
   matched to the slope, but heading is **not aligned** to the road, and a trick pays 0.9 s of boost.
10. **Kart-kart** (`race.ts:261`). Contact only separates positions, by weight. Speed and heading are unaffected.
11. **Shown** (`karts.ts:68-93`, `camera.ts:35-38`). The model's yaw is exactly `heading`. The front wheels and the body lean
    follow the heading change. A drift adds only a 0.08 rad body roll. The chase camera lags yaw at exp(−6·dt). **There is no
    visible drift angle**: the "slide" you see is the camera lag.

**What feels arcade-good:** the input chain is responsive (about 115 ms plus the network). Speed-sensitive grip forces
lift-or-drift. The drift eases in gently and is tunable with tilt. Walls are graze-friendly at very shallow angles. Offroad
is forgiving.

**What likely feels bad:**
- **(a)** A 15–30° brush costs 15–30% of your speed **and** kills your drift. It is the most common contact in a pack, and it
  feels like glue.
- **(b)** A drift does not *look* like a drift: the slip is 2° and the body is not yawed.
- **(c)** The drift direction is locked on the press tick. Phone latency plus the 50 ms smoothing means that a quick
  left-right flick into a corner can lock the wrong side.
- **(d)** Counter-steering only widens the arc to −0.15. It never exits, so you must lift the Drift thumb.
- **(e)** Air is dead time: no correction is possible, so you land crooked if you took off crooked.
- **(f)** With linear tilt, hand tremor and 30 Hz jitter near the centre show up as straight-line wobble.
- **(g)** A head-on wall hit turns the kart 90° in one frame.

## 2. Ranked mechanic changes

**1. Glancing wall scrapes keep momentum and the drift** (prototyped)
- **Change:** at `kart.ts:206`, set `sd = |sin d|` and use `k.speed *= 1 − WALL_LOSS·sd²`. At `:209`, change to
  `if (sd > SCRAPE_KEEP_DRIFT) endDrift(k)`, with SCRAPE_KEEP_DRIFT = 0.5 (30°).
- **Feel:** brushing a wall in a pack or mid-drift becomes a scrape you drive through. Head-on hits still hurt, because
  90° is unchanged at 40%.
- **Beginner risk:** none. Beginners hit walls most, so this helps them.
- **Test:** on `straightTrack(14,0)` at 30 m/s on gas, a 30° hit keeps ≥ 80% (85% measured) and keeps `driftDir`. A 90° hit
  keeps ≤ 45%. The existing graze and head-on tests still pass.

**2. A visible drift angle and a smoothed wall snap** (render only, zero sim risk)
- **Change:** in `karts.ts`, add `View.yaw`, and set `m.root.rotation.y = heading + v.yaw`. The target is
  `driftDir·(0.30 + 0.15·steer·driftDir)·min(1, driftCharge/0.4)`, which is about 17–26° tail-out and eases in on the same
  0.4 s. Smooth it with `1 − exp(−dt·10)`.
- **Wall snap:** in the same view, when `k.walled` and the heading jumped more than 0.2 rad, add the jump back into
  `v.yaw` so that it decays over about 0.15 s.
- **Feel:** the kart finally looks like it is drifting, which is the core AAA-arcade read, and wall hits stop popping.
- **Test:** a pure function `driftYaw(k, steer)` with a unit test that gives 0 at charge 0, 0.30 at neutral with full ease,
  and 0.45 when steering in. Keep a screenshot in `production/qa/evidence/`.

**3. A drift direction grace window** (a phone latency fix)
- **Change:** in `kart.ts:154`, inside the `driftDir !== 0` branch: if `driftCharge < DRIFT_REPICK (0.15 s)`,
  `|steer| > 0.4` and `sign(steer) ≠ driftDir`, then set `driftDir = sign(steer)` and `slip = 0`.
- **Feel:** the classic flick into a drift (tilt away, press, tilt in) picks the side you meant. Only about 37% of the
  drift's turn has eased in by 0.15 s, so a flip is not a snap.
- **Beginner risk:** none, because there are fewer wrong-way drifts into a wall.
- **Test:** press Drift at steer +0.3, then steer −0.8 from 0.1 s, and `driftDir` is −1 at 0.2 s. A steer flip at 0.3 s does
  not change it.

**4. Tilt response curve** (in `SteerFilter`, `input.ts:26`)
- **Change:** after the dead-zone rescale, use `out = sign·((1−E)·a + E·a³)` with E = STEER_EXPO 0.25, applied to phone
  seats only. Keys stay ±1. One way to do it is a `SteerFilter(expo)` constructor argument set in `main.ts:350`, which leaves
  `applyAssist` alone.
- **Effect:** 0.1 of tilt gives 0.075, 0.2 gives 0.15, 0.5 gives 0.41, and full lock is unchanged. The slope at the centre is
  0.75×, which removes straight-line wobble.
- **Beginner risk:** a mid corner needs about 10–20% more tilt. Keep E ≤ 0.3, and playtest E 0.15 / 0.25 / 0.35 on the TV.
- **Test:** steady-state output at 0.2 → 0.150 ± 0.005 and at 1.0 → 1.0. The NaN and dead-zone behaviour is unchanged.

**5. Counter-steer to exit a drift**
- **Change:** in `kart.ts:158`, if `steer·driftDir < −0.6` for COUNTER_EXIT 0.15 s, end the drift exactly as a release
  does: the tier boost fires on gas.
- **Feel:** the "straighten up and fire" move works with tilt alone, so the Drift thumb can stay down through an S-bend.
- **Beginner risk:** a beginner who over-corrects gets an early, low-tier boost. That is never worse than today.
- **Test:** drift for 1.4 s (tier 2), then steer fully out for 0.2 s with Drift held, and the result is `boost ≥ 0.9` and
  `driftDir = 0`.

**6. Air control and landing alignment** (prototyped)
- **Change:** at `kart.ts:177`, in the air: `heading −= turn·steer·AIR_STEER(0.3)·DT`, with no grip or drift terms. At
  landing (`:235`), if the heading is within LAND_ALIGN_MAX 0.45 rad (26°) of the road tangent, rotate it LAND_ALIGN 50% of
  the way. A kart facing backwards is excluded.
- **Feel:** jumps are no longer dead time, and crooked take-offs land straight.
- **Beginner risk:** low. Full tilt in the air turns 40°/s, so a 1 s jump at full lock could over-rotate. The alignment
  catches anything inside 26°.
- **Test:** on the Sunset crest, launch 15° off the tangent with steer 0, and the landing heading is within 8° of the tangent.

**7. Trail-brake turn-in** (prototyped, marginal)
- **Change:** at `kart.ts:174`, with brake held, no gas and more than 10 m/s: `under ×= 0.6`.
- **Measured:** 1 s at full lock from 30 m/s turns 65° braking today and 75° with the change (73° lifting). Braking at 36 m/s²
  ends the effect in under a second, so it is a "feel" nicety only. It would need a softer brake to matter, which is a
  balance change.
- **Test:** the same pair of numbers.

**8. A grip-limit slide** (weight)
- **Change:** when not drifting, at `:172`: `k.slip −= SLIDE(0.005)·turnRate·speed`, where turnRate is + for right. The
  equilibrium is about 1 m/s outward at full lock and top speed.
- **Feel:** a visible scrabble in fast corners.
- **Beginner risk:** **it is harder**, because the line widens about 1 m. Do the render-only version first, which yaws the
  body by `atan(slip/speed)` from a virtual slip. Ship the sim version only if playtest wants it.

**9. Kart-kart side contact into slip**
- **Change:** in `race.ts bump()`, push the contact into `k.slip` (±3 m/s scaled by the weight ratio) instead of moving the
  position, so the push slides you rather than teleporting you. This is the same decision as C in `ideas-driving.md` and
  should pair with its #5.

**Rejected: yaw inertia in the sim.** Phone latency is already about 100 ms plus 115 ms of smoothing, and the brief says
"Avoid steering that feels laggy". Weight should come from the visuals (#2, #8) rather than delaying the yaw.
**Kept as is:** the speed-sensitive steering (SPEED_UNDERSTEER is pinned and already does it) and offroad (already drag at
7 m/s², and `ideas-driving.md` advises against harshening it).

## 3. Prototype results (scratch copy, deterministic)

| Variant | Sum of 24 three-lap runs | Change | Worst single run |
|---|---|---|---|
| today | 2149.28 s | — | — |
| #1 wall scrape | 2131.95 s | −0.81% | none slower; Snowglobe −1.5 s |
| #6 air + landing | 2148.73 s | −0.03% | Hot Rod Gearworks +0.02 s |
| #7 trail-brake | 2149.68 s | +0.02% | Hover Battery +0.11 s (+0.1%) |
| #1 + #6 | 2131.10 s | −0.85% | none slower |

No run got worse by more than 0.2%, against a limit of 2%. There were 0 falls in every variant, and the wall-tick counts
were unchanged.

Wall hits at 30 m/s on gas, today → #1:

| Hit angle | Speed kept | Drift |
|---|---|---|
| 15° | 85% → 96% | survives |
| 30° | 70% → 85% | survives |
| 45° | 58% → 70% | ends, as today |
| 60° | 48% → 55% | ends, as today |
| 90° | 40% → 40% | ends, as today |

`test/kart.test.ts` passes 17/17 against the #1 + #6 copy: the graze test, the head-on test (still under 0.7 × top), the
drift tiers and the crest jump.

## 4. Recommended v2.1 handling package

Ship together, as one story with one re-measure:

| # | Change | Constants |
|---|---|---|
| 1 | Wall scrapes | `WALL_LOSS 0.6` (kept), loss ∝ sin², `SCRAPE_KEEP_DRIFT 0.5` |
| 2 | Visible drift yaw and wall-snap smoothing (render) | `DRIFT_YAW 0.30`, `DRIFT_YAW_STEER 0.15`, smoothing rate 10/s |
| 3 | Drift re-pick window | `DRIFT_REPICK 0.15` s, steer threshold 0.4 |
| 5 | Counter-steer exit | `COUNTER_EXIT 0.15` s at `steer·dir < −0.6` |
| 6 | Air steer and landing align | `AIR_STEER 0.3`, `LAND_ALIGN 0.5` within `LAND_ALIGN_MAX 0.45` rad |
| 4 | Tilt expo, behind a playtest | `STEER_EXPO 0.25` (try 0.15–0.35), phone seats only |

Difficulty: #1, #3 and #6 make things easier. #2 is visual only. #5 adds skill without new punishment. #4 is the only change
that can make things harder, and it is gated on playtest. Overall difficulty should stay about level with today, with a
higher skill ceiling. Defer #7 (marginal) and #8/#9 (they make things harder, or depend on contact-racing decision C).
**Acceptance for the package:** the tests listed above, plus autopilot `laps.ts` no slower than +2% on any run, plus a
screenshot of a mid-drift kart showing the tail-out angle.

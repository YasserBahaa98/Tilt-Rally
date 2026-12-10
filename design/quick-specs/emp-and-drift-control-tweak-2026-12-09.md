# Quick Design Spec: EMP you can see, drift you can steer

**Type**: Tweak
**System**: Items (EMP) and Kart handling (drift)
**GDD Reference**: no GDD at `workflow: minimal`. The design record is `design/game-brief.md`: Features (the 8 items, drift tiers) and Handling ("a little" harder than M1; pins DRIFT_EASE 0.4, SPEED_UNDERSTEER 0.62).
**Date**: 2026-12-09
**Status**: Complete
**Last Updated**: 2026-12-10

## Change Summary

1. EMP: give it a visible blast at the kart that used it, a reach that catches rivals in a real race, and an effect on rivals you can see and feel.
2. Drift: holding a drift with the phone level now carries the kart round the corner, and steering moves the line across a wider range. The back of the kart slides out less.

## Motivation

From the owner's playtest on 2026-12-09:
- "The emp item has no effect at all so the player doesn't even know what happens after using it."
- "I feel like it lacks control and most players just hit a wall when they try to use it."

**EMP.** It only reaches 12 m, about two kart lengths, so in most uses it hits nobody. The player who fires it sees nothing at their own kart.

**Drift.**
- A drift held with the phone level turns at only 0.3 of the steering range.
- The back slides out at 12% of speed.
- Together these carry a drifting kart wide, into the outside wall.
- Steering into the drift only reaches 0.75, so a player who sees the wall coming can't tighten enough.

## Design Delta

Current behaviour, from the code (`src/sim/race.ts` `use()`, `src/sim/items.ts`, `src/sim/kart.ts` drift turn):

> EMP: every rival within EMP_RADIUS 12 m gets `slow` = EMP_SLOW 1.5 s (top speed × 0.6). A shield soaks it; guarded, spinning or immune karts are skipped. There's no event unless a rival is hit.
>
> Drift turn: `eff = steer + (dir·(0.3 + 0.45·steer·dir) − steer)·ease`. With ease 1, steering out gives −0.15, level gives 0.3, and steering in gives 0.75 (× dir). Slip target = −dir·speed·0.12.

This spec changes that to:

### EMP

1. **Reach.** EMP_RADIUS goes from 12 m to 30 m, measured from the user.
2. **Rivals hit.** Each rival hit gets `slow` for EMP_SLOW = 2.5 s (was 1.5 s) at top speed × 0.6, as before.
3. **Boost cut.** A rival hit also loses any boost it has left: `boost = 0`.
4. **Unchanged.** Shield, guard, spin and immunity rules stay as they are.
5. **Every fire shows a blast.** Every use of EMP pushes `{ t: 'emp', seat }`, whether or not it hits anyone. The renderer draws a flat purple shockwave ring at the user's kart:
   - it grows from 1 m to EMP_RADIUS over EMP_RING = 0.45 s;
   - it fades out as it grows.
   This way the player always sees what the item did and how far it reaches.
6. **Phone feedback.** The user's phone gets the same `emp` sound it already plays on use; this is unchanged.

### Drift

7. **Turn range.** The drift turn is `eff = steer + (dir·(DRIFT_BASE + DRIFT_RANGE·steer·dir) − steer)·ease`:
   - DRIFT_BASE = 0.45 (was 0.3);
   - DRIFT_RANGE = 0.5 (was 0.45).

   At full ease that gives:

   | Steer | eff (× dir) |
   |---|---|
   | Out | −0.05, close to straight (the widest line) |
   | Level | 0.45, holds a corner |
   | In | 0.95, the tightest line |

8. **Slide.** The slip target is `−dir·speed·DRIFT_SLIDE`, with DRIFT_SLIDE = 0.07 (was 0.12).
9. **Pins kept.** DRIFT_EASE 0.4 and SPEED_UNDERSTEER 0.62 stay the same.
10. **Unchanged.** Drift entry, charge, tiers, release and counter-steer exit stay as they are.

## New Rules / Values

| Parameter | Old | New | Where |
|---|---|---|---|
| EMP_RADIUS | 12 m | 30 m | `src/sim/items.ts` |
| EMP_SLOW | 1.5 s | 2.5 s | `src/sim/items.ts` |
| EMP hit clears boost | no | yes | `src/sim/race.ts` |
| `emp` race event | none | on every EMP use | `src/sim/race.ts` |
| EMP_RING | — | 0.45 s | `src/render/fx.ts` |
| DRIFT_BASE | 0.3 | 0.45 | `src/sim/kart.ts` |
| DRIFT_RANGE | 0.45 | 0.5 | `src/sim/kart.ts` |
| DRIFT_SLIDE | 0.12 | 0.07 | `src/sim/kart.ts` |

These values stay as named constants next to their system, which is the project's existing convention. There is no `assets/data/` file.

## Affected Systems

| System | Impact | Action Required |
|---|---|---|
| Items / race | EMP reach, length and boost cut; new `emp` event | code and tests |
| FX | shockwave ring | code and screenshot |
| Kart handling | drift arc and slide | code and tests; drift-corner and route tests must still pass |
| Autopilot (sims, tests) | uses drift: its lines change slightly | run the full suite |
| Assist driving | not touched (owner pin) | none |

## Acceptance Criteria

- [ ] A rival 25 m from the user is slowed for 2.5 s and loses its boost. A rival 35 m away is not touched.
- [ ] Using EMP with no rival in reach still emits an `emp` event, and the ring is drawn (screenshot).
- [ ] Drift at top speed with full ease: the yaw rate holding level is at least 0.45 × the rate steering fully in, and steering fully out is at most 0.1 × it.
- [ ] Drift at top speed: the sideways slide settles at no more than 7% of speed.
- [ ] No regression: every course's drift corner is still cleaner and faster on the drift line; every vehicle still laps every course on autopilot; the shield, guard and immunity rules for EMP all still hold.

## GDD Update Required?

No GDD exists at `workflow: minimal`. `design/game-brief.md` doesn't list these values, so no edit is needed.

## Revision 1: owner playtest 2026-12-10

The owner played the build from this spec on 2026-12-10:
- "ring is too faint, make it thicker"
- "I still would rather more control on the drift angle by steering"

**Why the drift still lacked control.**
- Holding a hard counter-steer (steer × dir < −0.6) for COUNTER_EXIT 0.15 s ends the drift.
- So the outer half of the "out" range doesn't widen the line. It cancels the drift.
- The drawn slide angle only moved when steering into the drift (17° to 26°). Steering out didn't change it at all.

| Parameter | Rev 0 | Rev 1 | Where |
|---|---|---|---|
| Ring band | 7% of radius | 25% of radius | `src/render/fx.ts` |
| Ring fade | opacity 0.9·(1 − f) | opacity 1 − f² (stays bright, then fades) | `src/render/fx.ts` |
| EMP_RING | 0.45 s | 0.6 s | `src/render/fx.ts` |
| DRIFT_RANGE | 0.5 | 0.6 | `src/sim/kart.ts` |
| Slide | −dir·speed·DRIFT_SLIDE | −dir·speed·DRIFT_SLIDE·(1 − DRIFT_SLIDE_STEER·s) | `src/sim/kart.ts` |
| DRIFT_SLIDE_STEER | — | 0.4 | `src/sim/kart.ts` |
| Drawn drift angle | 0.3 + 0.15·clamp(s, 0, 1) rad | 0.3 + 0.2·clamp(s, −1, 1) rad | `src/render/karts.ts` `driftYaw` |

Here s = steer × driftDir: +1 is full into the drift, −1 is full out.

At full ease, Rev 1 gives:

| Steer (s) | Turn (× dir) | Slide (share of speed) | Drawn angle |
|---|---|---|---|
| −1 (full out) | −0.15 | 9.8% | 6° |
| −0.6 (deepest out that keeps the drift) | 0.09, near straight | 8.7% | 10° |
| 0 (level) | 0.45 | 7% | 17° |
| +1 (full in) | 1.05 | 4.2% | 29° |

Unchanged: DRIFT_BASE 0.45, DRIFT_SLIDE 0.07, DRIFT_EASE, SPEED_UNDERSTEER, COUNTER_EXIT, and the EMP's reach, slow and boost cut.

### Rev 1 acceptance criteria (replace the drift and ring criteria above)

- [ ] Drift at top speed, full ease:
  - the yaw rate held level is at least 0.4 × the full-in rate;
  - full-out is at most 0.15 × the full-in rate, in magnitude;
  - at s = −0.6 the turn is at most 0.1 × full-in.
- [ ] Drift at top speed, held level: the slide settles at no more than 7% of speed. Steering in settles tighter than level.
- [ ] The drawn drift angle rises steadily from full out to full in (screenshot not required; unit test).
- [ ] The ring band is visibly thick at race speed (screenshot).
- [ ] No regression: every course's drift corner, the autopilot laps and the EMP rules all still hold.

## Revision 2: owner call at /story-done, 2026-12-10

The owner kept the drift and ring-thickness work ("Yes, passes") and changed one call the spec was silent on:

> "the ring should follow the kart"

| Parameter | Rev 1 | Rev 2 | Where |
|---|---|---|---|
| Ring position | fixed on the ground where the EMP was fired | follows the user's kart for the whole `EMP_RING` (0.6 s), staying centred on it, flat on the ground | `src/render/fx.ts` |

Rev 2 acceptance criterion:

- [ ] While the ring grows, its centre stays on the user's kart (unit test on the ring's position over time if it can be tested without WebGL, else a screenshot with the kart moving at speed).

Kept as built: the ring's light-purple colour, the pool of 4, and the 1 - f² fade.

## Completion Notes
**Completed**: 2026-12-10
**Criteria**: 8/8 passing (Rev 0 reach, event and no-regression criteria; Rev 1 drift, slide, drawn-angle and ring-thickness criteria; Rev 2 ring-follows-kart). Drift and ring feel: owner said "Yes — passes" at /story-done.
**Deviations**: None
**Test Evidence**: waived at qa.level minimal; tests exist anyway: `test/emp-drift.test.ts`, `test/handling.test.ts` (driftYaw), `test/marks.test.ts` (ring follows the kart; fails on the old code). 250 of 250 pass, typecheck clean. Screenshots: `production/qa/evidence/emp-and-drift-control-tweak-2026-12-09/emp-ring-rev1.png` and `emp-ring-rev2-follows-kart.jpg`.
**Reviewed by**: self, no independent review (solo mode)

## Calls beyond the design
- The EMP ring follows the kart's drawn (interpolated) position, the same blend the boost flames use (`src/render/fx.ts`) · kept 2026-12-10
- The ring stays 0.15 m above the kart's height, as before (`src/render/fx.ts`) · kept 2026-12-10
- Ring placement follows the kart, not the fire point: the owner's own call at /story-done (Revision 2) · kept 2026-12-10

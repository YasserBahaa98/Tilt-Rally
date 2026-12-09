# Quick Design Spec: EMP you can see, drift you can steer

**Type**: Tweak
**System**: Items (EMP) and Kart handling (drift)
**GDD Reference**: no GDD at `workflow: minimal`. The design record is `design/game-brief.md`: Features (the 8 items, drift tiers) and Handling ("a little" harder than M1; pins DRIFT_EASE 0.4, SPEED_UNDERSTEER 0.62).
**Date**: 2026-12-09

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

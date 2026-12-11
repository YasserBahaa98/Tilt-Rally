# Quick Design Spec: Comet Ride, a Magnet that follows the road, no EMP

**Type**: Addition
**System**: Items (`src/sim/items.ts`, `src/sim/race.ts`)
**GDD Reference**: `design/game-brief.md` (Features: position-weighted items; no GDD for items)
**Date**: 2026-12-11

## Change Summary

Owner, 2026-12-11: add a comeback ride item (an original take on the "ride to catch up" idea), fix the Magnet
pulling karts into walls on hard corners, and remove the EMP. The item set stays at 8: Nitro, Bounce Orb,
Sticky Mine, Homing Drone, Shield, Magnet, Power Surge, Comet Ride.

## 1. Comet Ride (new)

The kart is wrapped in a glowing cartoon comet shell with a fire trail (made in code) and carried along the
main road by itself.

- **Who can roll it**: only in a race of 2 or more, and only the kart in last place or one about to be lapped
  (the leader is at least 0.75 of a lap further round). Its odds weight grows with the gap to the leader:
  `weight = min(COMET_WEIGHT_MAX, gapSecs / COMET_WEIGHT_SECS)`, added to that kart's bucket.
  `gapSecs` = track distance to the leader / the rider's top speed.
- **Ride length** scales with the gap: `clamp(gapSecs * COMET_PER_GAP, COMET_MIN, COMET_MAX)` seconds.
- **On use**: the kart rides the main road's centre line at `COMET_SPEED` x its top speed, hovering just above
  the road (flat across pits, so it never falls or touches lava). No steering, braking or item use meanwhile.
- **Ends** at the first of: the time runs out; it is within `COMET_CAP` m behind the leader (never carries you
  past them); the rider crosses the finish line. If that moment is over a pit or lava, the ride carries on
  until it is past it.
- **Untouchable while riding**: shots, Power Surge and moving hazards do nothing. Karts it touches spin out
  (a Shield blocks it). On exit: `COMET_GUARD` s of the post-lava guard (can't be hit), at normal top speed.

| Knob | Default | Range |
|---|---|---|
| COMET_SPEED | 1.5 x top | 1.2-2 |
| COMET_PER_GAP | 0.4 | 0.2-0.6 |
| COMET_MIN / COMET_MAX | 3 s / 7 s | 2-4 / 5-10 |
| COMET_CAP | 20 m | 10-40 |
| COMET_GUARD | 1 s | 0.5-2 |
| COMET_WEIGHT_SECS / COMET_WEIGHT_MAX | 8 s / 2 | - |

## 2. Magnet follows the road

Today it turns the kart straight at the kart ahead, which goes through the wall once that kart has turned a
corner. Now it steers toward a point on the track `MAGNET_LOOK` (15) m ahead of the kart (or the target's own
spot if closer), on the target's side of the road, kept 1 m inside the road edge. Same turn rate, same top
speed lift. Only on the main road.

## 3. EMP removed

Gone from the odds, the race, the kart (the `slow` state), effects, sound, HUD icon and tests that covered it.
Shields now block hits and Power Surge. Odds: middle Nitro 3->4, Orb 3->4; last third Nitro 4->5, Drone 2->3.

## Acceptance Criteria

- [ ] A last-place kart 15 s behind rides 6 s (0.4 x 15), stays on the road, never falls into the pit, and
      stops within 20 m behind the leader at the latest.
- [ ] Only last place / about-to-be-lapped karts can roll a Comet Ride; never in a solo race.
- [ ] A kart touched by a Comet Ride spins out; the rider can't be hit while riding.
- [ ] Magnet on a hard corner: the pulled kart does not hit the wall (test on a course corner).
- [ ] No `emp` item, event or slow state anywhere.
- [ ] Tests and typecheck pass; screenshot of a Comet Ride in production/qa/evidence/items/; 6-player High perf
      shows no new stutter.

## GDD Update Required?

Yes: `design/game-brief.md` Features line "8 position-weighted items" lists the names; swap EMP for Comet Ride.

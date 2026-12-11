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

## Revision 1 (owner playtest, 2026-12-11, same day)

Owner: the Magnet does nothing in last place with nobody near; the Comet Ride is too rare, and a lap down it
left them still a lap down. Replaces sections 1 (ride length, odds) and 2 above:

- **Magnet removed** (item, odds, pull, effects, sound, icon). Item set: Nitro, Bounce Orb, Sticky Mine,
  Homing Drone, Shield, Power Surge, Comet Ride.
- **Comet Ride goes to a place, not for a time.** Target place = max(2, ceil(players / 2)): 6 -> 3rd,
  5 -> 3rd, 4 -> 2nd, 3 -> 2nd, 2 -> 2nd (closes to the leader). The ride ends once the rider is in the target
  place or better and `COMET_PAST` (8) m ahead of the kart that held it, or `COMET_CAP` m behind the leader,
  whichever comes first (never past the leader); never over a pit or lava. Safety: `COMET_MAX` (8) s.
- **Speed**: each tick, `max(COMET_SPEED x top, metres to the goal / seconds left)`, seconds left counted from
  `COMET_MAX`, so a kart a lap down still gets there in time.
- **Odds**: last place or about to be lapped: `COMET_BASE` (3) + 1 per `COMET_WEIGHT_SECS` (8) s behind, up to
  `COMET_WEIGHT_MAX` (6). About 21% close behind, 34% far behind in the last third.

Acceptance: 6 players, rider last and a lap down: the ride ends with the rider 3rd (4 players: 2nd), in
under 8 s, never falling, never passing the leader.

## Revision 2 (owner, 2026-12-11, same day)

Owner: not always 2nd; leave the player challenging again, the place depending on the gaps. Replaces the place rule
in revision 1: the ride ends `COMET_CONTEND` (2.5) s of the rider's top speed behind the leader, or `COMET_PAST` m past
the kart in place max(2, ceil(2/3 x players)) (6 -> 4th, 4 -> 3rd, 3 -> 2nd) if that is further on; never closer than
`COMET_CAP` m to the leader; at most `COMET_MAX` s. A spread field leaves you 2nd, a bunched one 3rd or 4th but right
on the leaders. Speed and odds as revision 1.

## Revision 3 (owner, 2026-12-11, same day)

- **Boosts drive you on without Gas**: any boost (Nitro, pads, drift sparks, start, tricks, slingshot) accelerates the
  kart as if Gas were held, unless braking (or the phone is lost). Before, a boost with Gas let go did nothing while
  its flames still showed.
- **Fewer triple Nitros**: last third Nitro 5 -> 4 (with the Magnet gone it had become 43% of last-third rolls; now
  24-30% beside the Comet Ride).
- **Comet Ride fixes** (found in a 4-player screenshot): it leaves the kart at its normal top speed (it had kept the
  ride's speed and driven past the leader), and it can only be rolled when more than `COMET_CONTEND` s behind the
  leader (closer, it has nowhere to take you).

## Revision 4 (owner, 2026-12-11, same day)

- **Nitros stack, with less each time**: the first Nitro gives the full 1.2 s. A Nitro fired while any boost is still
  running adds 60% of one (`NITRO_STACK`, 0.72 s), up to 2.5 s in all (`BOOST_CHAIN_MAX`, the drift-boost cap). Three
  fired at once give 2.5 s; three spaced out give 3.6 s, so saving them pays more than mashing. A Nitro never shortens
  a longer boost already running. Before, an extra Nitro during a boost added nothing.

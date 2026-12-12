# Quick Design Spec: Final-lap finale, cup awards, engine on the phones

**Type**: Addition
**System**: Courses (presentation), Cups, Phone audio
**GDD Reference**: `design/game-brief.md` (no GDDs at workflow minimal)
**Date**: 2026-12-11

## Change Summary

Owner picked three ideas from the 2026-12-11 studio idea round: each course changes once on the final lap, every
player gets an award card at the end of a cup, and each phone plays a quiet engine under its own cues.

## New Rules / Values

1. **Final-lap finale** (render only: no change to the sim, the racing line, items or handling). It starts when the
   leader begins the final lap (the same moment the music speeds up) and eases in over 2 s.
   - **Gearworks: eruption.** Fog and light turn redder; lava bombs arc from the sky and land just off the road
     beside the karts (never on it), each with a dark marker that grows before it lands and a glow after.
   - **Snowglobe: shaken.** The snow falls thicker and faster, and the fog closes in (a blizzard).
   - **Coast: storm.** The sky, fog and light darken to a storm grey.
   - **Battery: blackout.** The windows go out and the light drops to a third; the neon and kart lights stay lit.
2. **Cup awards.** During a cup the game counts, per seat: hits landed, hits taken, drift boosts, tricks, wall bumps,
   and the biggest climb in one race (worst place to finishing place). The final cup screen gives every player
   one award card: the one it stands out at most (its count over the best count for that award). No seat gets
   two, no award goes twice, a count of 0 wins nothing, and a seat left without one gets "Good Sport".
3. **Engine on the phones.** While racing, each phone with sound on plays its own kart's engine as a quiet hum
   (phone hum gain 0.03 at idle to 0.07 at top speed, 0.09 boosting; pitch three times the TV engine's so a phone speaker
   can play it), sent at most 5 times a second and only when it changes. It stops when that player finishes, the
   race ends or sound is turned off. Uses the Wii-Phone package's existing `hum` (package unchanged).

## Acceptance Criteria

- [ ] Each course shows its finale once the leader starts the final lap; nothing changes before; frame time on
      6 players stays within the last perf gate.
- [ ] Lava bombs never land on the road.
- [ ] The final cup screen shows one award per player, no award twice (unit test).
- [ ] A phone plays the engine while racing and is silent after finishing (unit test).
- [ ] No regression: items, handling, CPU laps unchanged (full test suite).

## Revision 1 (owner playtest, 2026-12-12)

The owner kept only the lava bombs and the cup awards. **Reverted:** every lighting change (Coast storm, Battery
blackout, Snowglobe blizzard, Gearworks red sky) and the phone engine hum. **Changed:** the drops now hit karts, on
every course.

- **Sky drops** (sim: `src/sim/drops.ts`, drawn by `src/render/world/finale.ts`). From the moment the leader starts the
  final lap (never in a one-lap race), each kart still racing gets one aimed at it every 2.5 s (karts staggered),
  landing on the main road 15-35 m past where that kart will be when it lands, within 2 m of its line, inside the
  road edges, never over a pit. A red ring the size of the hit (3 m radius) marks the spot 1.4 s before it lands and
  fills in as it falls. A kart on the ring when it lands spins out like an item hit; a shield takes it instead;
  a comet rider, a kart just back from a respawn or still spinning is untouched; finished karts are left alone.
  Drops use their own random stream, so item rolls are unchanged. A thud plays on the TV when one lands.
- **Per course:** Gearworks lava bombs, Coast cannonballs fired from a cartoon ship offshore, Snowglobe giant
  snowballs, Battery power sparks.

## Revision 2 (owner playtest, 2026-12-12)

**Tweak.** The drops never hit anyone: each landed 15-35 m past where its kart would be, so a kart at a steady speed was
always short of the ring when it landed. Now each lands in a random spot around where the kart will be when it lands:
up to 8 m before or past that spot (DROP_SPREAD) and up to 4 m either side of its line (DROP_SIDE), still on the road
and never over a pit. Not aimed straight at the kart, so a player does not have to dodge every one: a kart that holds
its line is hit by some and missed by others (CPU karts, which never dodge, are hit by about 15-40% of drops). Unit
test: test/drops.test.ts.

Revision 3 (owner playtest, 2026-12-12): the drops were a bit too accurate to where the kart would be, so the landing spot is more random: `DROP_SPREAD` 8 -> 16 m (before or past the predicted spot) and `DROP_SIDE` 4 -> 6 m (either side of its line), in `src/sim/drops.ts`. Measured with 6 autopilot CPU karts that never dodge, 30 s of final lap, seed 7 (hits / drops landed): Clockwork Coast 22/57 -> 8/57, Battery Boulevard 20/57 -> 10/57, Snowglobe Summit 17/57 -> 8/57, Gearworks Volcano 9/56 -> 5/55, so about 9-18% now hit, down from 16-39%.

**Revision 4 (owner, 2026-12-12):** sky drops removed entirely ("remove the canon shots in the last laps feature entirely", the game runs slow on a laptop even on Low). src/sim/drops.ts, src/render/world/finale.ts and their test are gone; the final lap keeps its banner, music speed-up and stronger colours.

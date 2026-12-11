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

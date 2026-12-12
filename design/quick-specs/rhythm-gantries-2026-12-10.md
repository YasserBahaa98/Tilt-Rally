# Quick Design Spec: Rhythm gantries

**Type**: Addition
**System**: Course props (render)
**GDD Reference**: no GDD at `workflow: minimal`; backlog D3 / courses audit F4 ("one overhead element every 40-60 m on chosen stretches"). The at-wall rhythm is already carried by the fence posts (every 4 m on High).
**Date**: 2026-12-10

## Change Summary

Light overhead frames, two posts and a beam in each course's arch colours, stand every 45 m along straight, level, single-lane road, so speed reads from the low camera.

## New Rules / Values (`src/render/world/props.ts`)

| Knob | Value | Meaning |
|---|---|---|
| RHYTHM_GAP | 45 m | spacing along a straight |
| RHYTHM_CLEAR | 30 m | kept clear of the line, forks and fork signs, narrows, hazard crossings, gaps, and any second lane |
| RHYTHM_BEND, RHYTHM_LOOK | 0.2 rad over 20 m either side | how straight the road must be |
| RHYTHM_CLIMB | 1.2 m over 10 m | how level (no gantry over a jump or crest) |
| RHYTHM_H | 7.5 m | beam height |

Counts: Coast 9, Battery 7, Gearworks 5, Snowglobe 4. Instanced: two draws per chunk.

## Acceptance Criteria

- [ ] A run of gantries along a Coast straight (screenshot)
- [ ] None on a fork, narrow, crossing, gap or jump (placement rule above)
- [ ] No regression: tests pass, no console errors

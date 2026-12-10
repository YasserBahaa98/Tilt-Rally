# Quick Design Spec: Hazard fade

**Type**: Tweak
**System**: Course hazards (render)
**GDD Reference**: no GDD at `workflow: minimal`; backlog D1 ("fade a hazard that is between the camera and you"). The rest of D1 (crossing paint, beacons) shipped in v2.2.
**Date**: 2026-12-10

## Change Summary

A hazard (the Gearworks gears, the Snowglobe groomers) that stands between a view's chase camera and its kart turns see-through, so it never hides your own kart. Each split-screen view fades on its own.

## New Rules / Values

- In the way: the hazard's middle (2 m up) is within 3.2 m of the line from the camera to the kart (1 m up), and between them (`blocksView` in `src/render/world/hazards.ts`). A hazard ahead of the kart is never faded: you see it coming.
- Faded opacity 0.3, easing at rate 10 /s per view; the ink outline hides while faded.
- Each hazard has its own material (transparent, opaque at 1).

## Acceptance Criteria

- [ ] A gear rolling between the camera and the kart is see-through and the kart shows through it (screenshot)
- [ ] A gear ahead of the kart stays solid (screenshot)
- [ ] `blocksView` unit tests: between, just off the line, beside, ahead, behind the camera
- [ ] No regression: tests pass

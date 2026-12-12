# Quick Design Spec: Sharper normal steering; living lava everywhere

**Type**: Tweak
**System**: Kart handling; Gearworks Volcano look
**GDD Reference**: no GDD at `workflow: minimal`; `design/game-brief.md`
**Date**: 2026-12-11

## Change Summary

1. Normal steering (not drifting) is 6% sharper for every vehicle: `GRIP_TURN = 1.06` in `src/sim/kart.ts`. It blends into the drift's own turn as a drift eases in, so drifting is unchanged. The autopilot's grip estimate uses the same value. SPEED_UNDERSTEER 0.62 stays pinned.
2. Lava strips beside the road (`zones` of kind `lava`) get the pit's effects: bubbles (0.45× the pit's size, one per 7 m), embers (0.16 per m²) and a 5 m heat-glow sheet along the strip, using the same shaders as the pit (`src/render/world/ground.ts`).

Owner, 2026-12-11: "increase the steering handling without drifting just a tiny bit for all of the vehicles"; the pit lava "looks very good, I want this applied to all of the lava in the map".

## Acceptance Criteria

- [x] Tests and typecheck pass; 48-race sim: every vehicle laps, none last in more than 18.
- [x] Screenshots show bubbles, embers and glow on the Rim and Spillway lava (`production/qa/evidence/steer-and-lava-2026-12-11/`).

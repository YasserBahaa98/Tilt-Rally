# Quick Design Spec: Phone steering a little more sensitive

**Type**: Tuning
**System**: Phone steering filter (`src/sim/input.ts`, `SteerFilter`)
**GDD Reference**: `design/game-brief.md` (no GDD at workflow minimal)
**Date**: 2026-12-12

## Change

| Parameter | Old Value | New Value | Rationale |
|-----------|-----------|-----------|-----------|
| `STEER_GAIN` (new; tilt x gain after the dead zone, capped at full lock) | 1 (none) | 1.15 | Owner 2026-12-12: "increase the phone steering sensitivity just a little bit". The same tilt steers 15% more; full lock now comes at about 87% of the old tilt. |

## Tuning Knob Mapping

New knob, range 1.0-1.4. The dead zone (0.04), the 50 ms smoothing, assist driving and the Wii-Phone package are unchanged. Keyboard steering is unaffected (it does not go through the filter).

## Acceptance Criteria

- [ ] A tilt of 0.5 settles at about 0.56 steer (was 0.48); full tilt still settles at 1, never above
- [ ] Small tilts under the dead zone are still 0
- [ ] No regression: existing input tests pass; the 8-player autopilot races are unchanged (CPUs don't use the filter)

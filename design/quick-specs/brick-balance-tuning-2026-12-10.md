# Quick Design Spec: Brick balance

**Type**: Tuning
**System**: Vehicles
**GDD Reference**: no GDD at `workflow: minimal`; `design/game-brief.md` Features ("6 vehicles with distinct stats")
**Date**: 2026-12-10

## Change

| Parameter | Old Value | New Value | Rationale |
|-----------|-----------|-----------|-----------|
| Brick `turn` | 1.85 | 1.95 | Brick was last most often (v2.2 close-out flag), losing on the twisty Battery and Gearworks. Still turns less than every kart but the Hot Rod; weight 1.8, accel 12 (slowest starter) and top 39 unchanged. |

## Evidence (48-race autopilot sim: 4 courses x 12 seeds, all 6 vehicles, items used)

| Vehicle | Last, before | Last, after |
|---|---|---|
| Brick | 17 | 15 |
| Hover | 13 | 11 |
| Hot Rod | 10 | 11 |
| Buggy | 5 | 6 |
| Zip | 1 | 5 |
| Moto | 2 | 0 |

Tried and dropped: accel 13.5 (breaks the 2x acceleration spread that keeps the karts distinct), grip 1.1 (Hover last 17), top 40 (Hot Rod last 19), drift 1.0 with grip 1.1 (Brick still last 17). The sim is noisy (about +/-3 per vehicle); Moto still leads most races, a separate flag.

## Acceptance Criteria

- [ ] Brick `turn` reads 1.95 in `src/sim/vehicles.ts`
- [ ] In the 48-race sim no vehicle is last in more than 16 of 48 (a third)
- [ ] No regression: the vehicle tests (distinct stat spreads, Coast autopilot laps within 7% of the Buggy, every vehicle laps every course) still pass

# Quick Design Spec: Steering, mid-race stutter, sharper picture

**Type**: Tweak
**System**: Kart handling, renderer, HUD
**GDD Reference**: `design/game-brief.md`
**Date**: 2026-12-11

## Change Summary

Owner: "increase the steering handling a bit more, but don't affect the drift"; "a stutter... once or twice per race, a big one"; "the game is kinda blurry".

## New Rules / Values

- `GRIP_TURN` 1.06 → 1.12 (normal turning only; the drift blend still ends at the vehicle's drift value).
- **Stutter (one 60-85 ms frame at the first item pickup, every race).** Two first-time GPU costs that landed together:
  - the item slot's radial-gradient background: the browser builds a GPU shader the first time it paints one. The empty slot now uses the same kind of gradient, so that happens on the first HUD paint, before GO;
  - the warm-up drew the scene into a 16×16 scratch target, so the driver still built shader variants on the first real draw. It now draws into the real frame target.
- **Garbage.** Transparent double-sided effects draw in one pass (`forceSinglePass`), and instanced meshes get their own material copies (`instancedMaterial`), so three.js no longer rebuilds shader parameters on every draw (39 → 18 MB/s of garbage).
- **Sharpen** in the final composite: `sharpness(scale)` = 0.3 at full size, up to 0.6 at scale 0.75; clamped to the 4 neighbours' range (no halos).

## Acceptance Criteria

- [x] No 60+ ms frame at the first pickup: 0 stalls in 5 of 6 races (Battery ×2, Gearworks, Coast ×2, Snowglobe), one 42 ms frame on Coast. Before: one 60-85 ms frame every race.
- [x] Picture visibly crisper (`production/qa/evidence/steer-perf-sharp/`).
- [x] Drift unchanged (`test/emp-drift.test.ts` passes).

# Quick Design Spec: Manual graphics quality, distinct CPU colours

**Type**: Tweak
**System**: Settings, garage
**GDD Reference**: `design/game-brief.md`
**Date**: 2026-12-11

## Change Summary

Owner: "2 players got the same color" (P1 and CPU1 both red on the results screen); "let me set [graphics] in the menu once and don't make it adjust automatically".

## New Rules / Values

- **Colours:** phones take palette colours from the front (P1 red, P2 blue...), CPU seats from the back (CPU1 pink, CPU2 purple...). Six colours, six seats at most, so a contiguous mixed lobby never shares one. Add CPU also skips a slot whose colour a seated phone already has.
- **Quality:** Settings offers High and Low only, and the game never changes it by itself (no frame-time step-down, no Low for 5-6 players). Default High; an old saved Auto reads as High. `?quality=` still overrides for one visit.

## Acceptance Criteria

- [x] No two seats share a colour for 0-6 phones plus CPUs up to six (`test/seat-colors.test.ts`).
- [x] Settings shows High / Low and the new note (`production/qa/evidence/manual-quality-cpu-colors/`).
- [x] Quality holds: the governor is always built fixed, and `frame()` / `settle()` return early when fixed.

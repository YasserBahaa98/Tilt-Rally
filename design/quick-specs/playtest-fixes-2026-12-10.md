# Quick Design Spec: Owner playtest fixes (2026-12-10)

**Type**: Tweak
**Date**: 2026-12-10

## Changes

- **Garage**: each kart is framed from its own bounds (`turntableFit` in `src/main.ts`), so the whole kart and helmet show in any card shape.
- **Coast join**: the Cliff path's edges hold on its way back down (`lanes()` in `src/sim/track.ts`); it is only a drop while it is still at full height. Cutting across to the main road no longer drops you on the grass.
- **Coast ramp**: the boost pad on the way down the Cliff path is gone.
- **Snowglobe Frozen lake**: mouth moved from 0.62 to 0.66 of the lap (past the icy S-bend), main-road ice there now 0.60-0.65, lake boost pad 0.55-0.61. Saves 0.5-1.3 s as before.
- **Race start**: a 2 s intro swoop (`INTRO` 120 ticks), then six seconds (`START_COUNT` 360) before GO; 3-2-1 shows over the last three.
- **Start boost**: a rev meter. Gas raises the rev (`REV_UP` 0.8/s), letting go lowers it (`REV_DOWN` 0.9/s). In the green band (`REV_GREEN` 0.6-0.8) at GO = start boost. Held flat out it goes past the green. HUD shows the meter with "Tap GAS to rev up. Keep the needle in the GREEN when it says GO for a boost!", then "PERFECT START READY!" in the green or "TOO HIGH! Ease off GAS" above it. Engine sound follows the rev.
- **Race camera**: in short views (2 players stacked) the camera tilts down until the kart's wheels sit inside 80% of the half-height (`KART_IN_FRAME`).

## Acceptance Criteria

- [x] Garage karts whole in wide and tall cards (`production/qa/evidence/playtest-fixes-2026-12-10/garage-*.jpg`)
- [x] No respawn cutting across from the Cliff path's descent (`test/ledges.test.ts`)
- [x] Frozen lake taken cleanly on autopilot, saves 0.5-1.3 s (`test/routes.test.ts`)
- [x] Six seconds after the intro, rev meter and hint shown, boost only in the green (`test/thrill.test.ts`, `start-*.jpg`)
- [x] Whole kart in frame in 1920x540 views (`test/camera.test.ts`, `racing-split.jpg`)

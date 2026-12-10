# Quick Design Spec: Start from load, perfect-start boost, speedometer rev gauge; Moto exhaust

**Type**: Tweak
**System**: Race start (countdown, start boost, HUD); boost flames
**GDD Reference**: no GDD at `workflow: minimal`; `design/game-brief.md`. Changes `design/quick-specs/playtest-fixes-2026-12-10.md` (rev meter, start timing).
**Date**: 2026-12-11

## Change Summary

Owner, 2026-12-11. Choices made in this session: 2.0 s perfect boost; perfect = a sweet spot inside the green; the speedometer becomes the rev gauge; mixed players, so the green zone stays the same.

1. **Timer from load.** COUNTDOWN = START_COUNT = 360 ticks (6 s) from the moment the race loads. The camera's 2 s intro swoop (INTRO 120) runs inside it; it used to run first. 3-2-1 still covers the last 3 s.
2. **Perfect start.** Green zone REV_GREEN 0.6–0.8 is unchanged and still gives START_BOOST 1.2 s. A sweet spot REV_PERFECT 0.66–0.74 inside it gives PERFECT_BOOST 2.0 s. The `start` event carries `perfect`.
3. **Rev gauge.** The full-width rev bar is gone. Until GO, the speedometer arc at the bottom of the view is the rev gauge, in every view, including 3–6 player views, which have no speedometer after GO. It has an outer ring with the green band and a bright sweet spot, and the fill shows the rev. Its label reads REV, then GOOD (green), PERFECT! (pale gold, glowing) or TOO HIGH (red). A one-line hint above it reads "Rev with GAS, land in the GREEN at GO". At GO it turns back into the speedometer.
4. **Moto exhaust.** Boost flames used the kart's right vector for the model's +x, which is the kart's left. So the Moto's single pipe flamed on the wrong side; two-pipe and centre-pipe vehicles hid the bug. Flames now use `kartOffset`, which matches the model transform.

## Acceptance Criteria

- [x] GO is at 6 s from load (test).
- [x] Sweet spot at GO gives 2.0 s, the rest of the green 1.2 s, over or under nothing (test; headless run: boost 2.0 at GO).
- [x] The full-screen bar is gone; the small gauge shows the bands and the states (screenshots).
- [x] Moto flame sits on its pipe at any heading (test against `Object3D.localToWorld`).
- [ ] Playtest: the gauge is easy to read on a phone-mirrored TV, including 3–6 player views (not screenshotted).

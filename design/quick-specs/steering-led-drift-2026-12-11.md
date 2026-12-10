# Quick Design Spec: Steering-led drift

**Type**: Tweak
**System**: Kart handling (drift)
**GDD Reference**: no GDD at `workflow: minimal`; the record is `design/game-brief.md` (Handling) and `design/quick-specs/emp-and-drift-control-tweak-2026-12-09.md` (this spec changes its drift values).
**Date**: 2026-12-11

## Change Summary

Pressing Drift now gives only a small angle and a gentle turn. Steering into the drift takes it up to the full angle and the full turn. Moto's drift stat drops so its drift is no sharper than the others.

## Motivation

Owner, 2026-12-11: "I don't want to click the drift button and then suddenly the car is just going sideways... I want to have a lot of control on the drifting angle." Moto is "extremely bad with the drifting": its 2.9 turn rate makes its drift the sharpest and twitchiest in the roster.

## New Rules / Values

With `s = steer · driftDir` (+1 fully into the drift, −1 fully out):

1. **Drift turn** (`src/sim/kart.ts`): target `eff = dir · (DRIFT_BASE + (s ≥ 0 ? DRIFT_IN : DRIFT_OUT) · s)`, still eased in over DRIFT_EASE 0.4 s.
   - DRIFT_BASE 0.45 → **0.3**; DRIFT_IN **0.75**; DRIFT_OUT **0.45** (one DRIFT_RANGE 0.6 before).
   - Full in stays 1.05 and full out stays −0.15. Level drops from 0.45 to 0.3, so steering carries more of the turn.
2. **Slide**: DRIFT_SLIDE 0.07 → **0.05**, so the back steps out less when Drift is pressed.
3. **Angle you see** (`src/render/karts.ts` `driftYaw`): `0.14 + 0.65·s²` rad when steering in, `0.14 − 0.09·|s|` when steering out, still eased over 0.4 s. That gives 8° level, 17° at half steer and 45° full in (was 17° / 23° / 29°), with 3° full out (was 6°). The curve is gentle around the centre, so small tilts make small changes.
4. **Moto**: drift 1.05 → **0.85**. A full-in drift turns at about 134°/s, close to the Buggy's 127°/s (it was 165°/s).
5. **Pins kept**: DRIFT_EASE 0.4, SPEED_UNDERSTEER 0.62. Entry, charge, tiers, release and counter-steer exit don't change.

## Acceptance Criteria

- [ ] A drift held level turns at 0.25–0.35 of full-in, and steering out still opens it (≤ 0.15 of full-in).
- [ ] The visual angle is under 10° when level and over 40° fully in.
- [ ] Moto's full-in drift yaw rate is within 10% of the Buggy's.
- [ ] 48-race autopilot sim: every vehicle still laps every course without respawns, and no vehicle is last in more than 18 races.
- [ ] All tests and the typecheck pass.

## GDD Update Required?

No.

# Quick Design Spec: Revert the Battery Service alley boost gate

**Type**: Tweak
**System**: Routes (Battery Service alley)
**GDD Reference**: `design/game-brief.md`
**Date**: 2026-12-10

## Change Summary

PR #39 (a shutter on the Service alley that opened only for boosting karts) is reverted in full. Owner, 2026-12-10: "it is very bad".

## Rules

- The Service alley is open to everyone again, with its old pads (branch-u 0.38–0.42 and 0.62–0.66).
- No gate code, shutter, barrier or gate tests remain.
- Boost gates and shutters are dropped from the v2.3 list; the gate ideas in `production/audits/v2/ideas-courses.md` (charge lane, pressure gate) are not to be built.

## Acceptance Criteria

- [x] Code, tests and the Service alley match v2 before PR #39
- [x] All tests pass

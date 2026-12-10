# Quick Design Spec: Add CPU player button (testing tool)

**Type**: Addition (temporary)
**System**: Garage / lobby
**Date**: 2026-12-11

Owner, 2026-12-11: add players without connecting phones. Mainly for testing; **remove before the final release** (search `addcpu` / `dropcpu`).

- The free seat card in the garage has **+ Add CPU player**. It adds an autopilot seat (CPU1-CPU6, slots 201-206), already ready, up to 6 seats. Each CPU gets its own split-screen view, like any player.
- A CPU card has **✕ Remove CPU**, which takes the seat out for good (new lobby action `drop`). Its arrows still change its vehicle, and it stays ready.

Evidence: `production/qa/evidence/add-cpu-button-2026-12-11/` (3 CPUs added, then one removed: 4 seats, then 3). Test: `drop` in test/lobby.test.ts.

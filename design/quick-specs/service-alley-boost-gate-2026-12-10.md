# Quick Design Spec: Boost gate on the Battery Service alley

**Type**: Addition
**System**: Routes (`src/sim/track.ts`), race (`src/sim/race.ts`), autopilot (`src/sim/input.ts`), world (`src/render/world/gates.ts`)
**GDD Reference**: `design/game-brief.md` (no GDD at `workflow: minimal`); idea from `production/audits/v2/ideas-courses.md` (boost gate)
**Date**: 2026-12-10

## Change Summary

The Battery Service alley gets a shutter: it opens only for a boosting kart and stays open 2.5 s for whoever is right behind. Its two inside pads are longer so the gated route pays about 0.9 s.

## Owner decisions (2026-12-10)

- First pick was a new road-level "charge lane" through the chicane at 0.64–0.75. It didn't fit: the bend there is 20–29 m in radius, and a separate walled lane needs to sit about 20 m inside the road. Only Snowglobe's climb and Coast's 60° right have bends wide enough.
- The owner chose instead: gate the existing Service alley (Battery keeps the feature).

## Rules

1. `BranchDef.gate?: { open: number }` (seconds). `Track.gates[b]` is the seconds left open; 0 is shut. Every race starts with them shut.
2. Each race tick, before karts move (`updateGates`): open gates count down; any kart with `boost > 0` inside the mouth (`Track.mouth(b)`, from the branch start to where its divider starts) sets the gate to `open`.
3. While shut, a kart on the main road can't switch onto that branch (`laneAt`): it is held at the main road's edge. A kart already on it carries on.
4. Autopilot aims into a gated branch only with a boost on or while it is open.
5. Look: a slatted roller shutter across the alley where it splits off, with a red/green light bar; a low red-lit barrier along the main road's edge across the mouth. Both roll up or sink when open.

| Knob | Value | Where |
|---|---|---|
| `gate.open` | 2.5 s | `src/tracks/battery.ts` |
| alley pads | branch-u 0.34–0.44 and 0.60–0.70 (were 0.38–0.42, 0.62–0.66) | `src/tracks/battery.ts` |

## Acceptance Criteria

- [x] Without a boost: stays on the main road, never sent back (`test/gates.test.ts`)
- [x] Steering hard at a shut gate: held on the main road (`test/gates.test.ts`)
- [x] With a boost carried in: takes the alley, no respawn (`test/gates.test.ts`)
- [x] Open for exactly 2.5 s, then shut (`test/gates.test.ts`)
- [x] Autopilot with a boost saves 0.92 s against the main road with the same boost (`test/routes.test.ts`)
- [x] Shutter and barrier visible shut and open (`production/qa/evidence/boost-gate-2026-12-10/`)

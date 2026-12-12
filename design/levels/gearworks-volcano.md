# Gearworks Volcano (v2.3 rework)

> This was compiled by /team-level at team.size `individual`, from the level designer's draft in `production/levels/gearworks-volcano/layout.md`.
> The real data is `src/tracks/gearworks.ts`. Where this document and that file disagree, the file is right.
> The draft's TrackDef had estimated fractions. The shipped one has measured fractions and the fixes noted under Verification.

## Why

At the 2026-12-09 playtest the owner said the volcano map was "very boring and easy". The old lap was an 860 m oval with one event, the pit.
Gearworks is meant to be the hardest course: trick rating 5 of 5.

## The lap (1008 m, anticlockwise)

| # | Section | Lap fraction | What happens |
|---|---|---|---|
| 1 | Clock-in straight | 0.00-0.11 | The grid. A belt (0.020-0.060) and an item row (0.089). |
| 2 | The Gate | 0.11-0.16 | A fast left. Lift, or drift it. |
| 3 | Feed leg | 0.16-0.18 | A short climb east. **Gear A** crosses at 0.169 (period 8 s). |
| 4 | The Crank | 0.18-0.25 | A right hairpin at the top of a 4 m climb. You brake uphill. |
| 5 | Exit belt | 0.254-0.276 | Downhill toward the Spillway. It ends early, so you can lift before the corner. |
| 6 | The Spillway | lava 0.312-0.352 | A left with lava on the outside run-off (lat 8.5-14 m: 1.5 m past the road edge). |
| 7 | Catwalk / the rim | branch 0.354-0.594; lava 0.420-0.502 | Inside: the raised catwalk with no rails. Main road: lava along the outside run-off (lat 7.5-14 m). |
| 8 | Kicker and pit | pad 0.631-0.639; gap 0.661-0.677 | The geometry is unchanged from v2.2: the six kicker points are identical. |
| 9 | The tailings | lava 0.751-0.784 | You land, with lava on the outside run-off of the kink (lat 7.5-14 m). Item row 0.796. |
| 10 | Gear B | 0.828 (period 6 s) | Crosses the run home. Its period differs from gear A, so the two never fall into one rhythm. |
| 11 | The Last Gasp | narrow 0.879-0.922, width 8 | The drift corner. The geometry is unchanged. |

**Pacing.** There are two escalation waves:
- Gate → gear A → Crank → Spillway, easing at the rim.
- Kicker → pit → tailings → gear B → Last Gasp, then rest on the straight.

The old lap had one decision point. This lap has seven.

## Hazard rules

- Lava never covers the road surface. It only takes the run-off past the road edge, so you can see it, and it punishes running wide, not the racing line.
- There is no lava within 60 m before the pit, in a hairpin, or in the narrow.
- No gear sits within about 40 m before a lava tongue, so a spin can't carry you into lava.

## Kept from v2.2

- Every point from (0,0,80) to (0,0,-160): the catwalk arc, the jump run-in, the kicker, and the drift corner.
- The pit stays inside 0.60-0.70 of the lap. Its geometry is identical; it is 16 m long and 7 m deep.

## Verification

All 234 tests pass in the repo suite. The candidate script also reported:

| Check | Result |
|---|---|
| Length | 1008 m |
| Closest the loop comes to itself | 39.4 m (need more than 34) |
| Jumps | 1 |
| Autopilot laps | Every vehicle laps with 0 respawns. The closest any vehicle gets to lava is 1.9 m (Hover, at the Spillway). |
| Catwalk saving | 0.39-1.36 s per vehicle, with 0 respawns |
| Drift corner | Grip: 277 ticks with a wall hit. Drift: 247 ticks, clean. |

Changes from the draft, all found by running its own checks:
- Every tongue's inner edge moved from 5.5-6 m to 7.5 m. The autopilot was touching the lava on the racing line.
- The Spillway moved to 8.5 m and starts 10 m later.
- The exit belt ends at the Spillway's leg, not 20 m before the corner. Hover ran wide off the belt at speed.

## Open items

- These need a playtest:
  - lava readability on the TV;
  - respawn counts per player (target 0.5-2 for an average player);
  - lap time against the other courses.
- The QA checklist is in `production/levels/gearworks-volcano/layout.md` §7.
- Accessibility: the lava is told apart by glow and animation as well as colour. Not reviewed by an accessibility specialist at this team size.

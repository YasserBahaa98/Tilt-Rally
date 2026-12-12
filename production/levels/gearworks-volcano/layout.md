# Gearworks Volcano: rework layout (v2.4 candidate)

> Status: **design complete, verification NOT RUN.** This session had no shell, so no candidate was executed.
> Every fraction below is a hand estimate (about ±0.003). The authoritative numbers come from the generator:
> `node --experimental-strip-types --no-warnings C:\Users\PC\AppData\Local\Temp\claude\s\640435264887\scratchpad\gear\gen.mts`
> It derives every fraction from world anchors, replays the checks from courses/routes/lava/zones, and writes
> `gearworks.generated.ts` (paste over `src/tracks/gearworks.ts`) and `result.json` next to itself.
> Paste the generated file only if the script prints `ALL CHECKS PASS`.

Source: owner playtest, 2026-12-09: "the volcano map is very boring and easy". This is meant to be the hardest course (trick 5/5).

## 1. Narrative and visual brief

**The fantasy:** you are racing through a foundry built into the side of a live volcano. The factory is losing the fight with the lava,
and the lap gets hotter and more broken the further round you go.

**The arc of a lap:**
1. **Clock-in.** A conveyor straight off the line. The factory is still working here: brass, belts, smokestacks. It feels calm.
2. **The Gearbox.** The road leaves the straight and climbs into the machinery. The Gate (a fast left) leads onto the feed leg, where gear A rolls across.
   Then comes the Crank: a right hairpin at the top of the climb, with the volcano glowing straight ahead (east) as you brake.
   The tension starts here.
3. **The spill.** An exit belt carries you downhill into the Spillway, a left whose outside edge has been eaten by lava.
   This is the first time the lava is on the road itself.
4. **The rim.** The long left round the top. The safe-looking main road has lava along its outer edge. The catwalk on the inside is faster but has no rails.
5. **The kicker.** The climb, the lip, the pit. This is still the peak of the lap.
6. **The tailings.** You land looking down a scarred run with lava licking the outside of the kink. Gear B crosses before the end.
7. **The Last Gasp.** The narrow drift corner, then the line. Relief.

**Landmarks** (all are already drawn by the render code from the TrackDef; listed so art direction can judge readability):
- The volcano and its glowing crater sit east of the course. You look straight at it on the Crank approach and down the rim.
- Two rolling brass gears, one on the feed leg and one on the tailings. Each is visible from at least 40 m out on a straight.
- The kicker ramp and pit glow. From the Spillway exit they are visible across the infield.
- Lava zones render as glowing ribbons (bloom). Every tongue is lit, so none is hidden in shadow.
- Conveyor belts animate in the direction of travel, so they read as "speed" before you reach them.

## 2. Layout: a lap walk

The coordinates are x (east) and z (north), in metres. The lap runs anticlockwise on the map, so almost every corner is a left
(+lat is right of travel). Lengths are estimates: L ≈ 1005 m (it was 860 m).

```
 z (north)
 162 |                 .--------P13(72,162)--------.
 140 |        P12(22,140)   ::: catwalk :::        P14(124,142)
     |        /   ~~~~~~~~~ RIM lava (outside) ~~~~~~~    \
  94 |       |                                         P15(146,94)
  80 |   P11(0,80) ~ SPILLWAY lava                         |
  56 |       P10(30,56) <<belt<< P9(58,52)  P8(84,48)   P16(144,50)  kicker climbs
  34 |                                ) CRANK P7(100,34)  P17(140,18)
  10 |      P3(30,10) -- P4(56,6) -- P5(80,4) -- P6(98,14)  P18(137,11.5,0) lip -> PIT
  -4 |   P2(14,-4)  GATE      [gear A]                      P19-P21 landing -> (126,-44)
 -56 |   P1(4,-56)                                         /
-112 |  P0 LINE(-4,-112)  ^ belt                  P22(110,-100) ~ TAILINGS lava
-160 |  P25(0,-160)                               /  [gear B]
-200 |      \___ LAST GASP (narrow) ___P24(30,-200) ___ P23(80,-168)
```

| # | Section | Lap fraction (est.) | What happens | Leading elements |
|---|---------|---------------------|--------------|------------------|
| 1 | **Clock-in straight** | 0.000-0.110 | Grid on the old straight, belt 0.020-0.060, item row 0.090 | Belt arrows, then the Gearbox stacks ahead |
| 2 | **The Gate** | 0.110-0.158 | A fast 75° left, r ≈ 36 m. It's a lift on flying laps, and you can drift it | Wall and kerb on the outside; the feed leg opens to the east |
| 3 | **Feed leg** | 0.158-0.183 | A short climb east. **Gear A at 0.170** | The gear rolls across in full view from the Gate exit |
| 4 | **The Crank** (hairpin) | 0.183-0.271 | A right hairpin of ~180°, r ≈ 22 m, at the top of a 4 m climb. Braking uphill | Volcano dead ahead; the legs are 46 m apart, so you see the exit across the hairpin |
| 5 | **Exit belt** | 0.255-0.280 belt | Downhill west on a belt: the reward for a clean hairpin exit | Belt arrows point at the Spillway |
| 6 | **The Spillway** | 0.303-0.352 lava, lat 5.5→14 | A left (W→N, ~85°). Lava covers the outer 1.5 m of road plus the shoulder | Seen from 45 m out down the straight belt leg, from above (you are descending) |
| 7 | **Catwalk fork** | branch 0.352-0.592 | Unchanged from v2.2: inside, raised 3 m, no rails, ~0.9 s faster | Same mouth on the inside of the left |
| 8 | **The rim** (main road) | 0.420-0.500 lava, lat 5.5→14 | Lava along the outside of the long fast left. Item row 0.525 just after it | The ribbon is lit along the whole arc; the arc is open, so there is no blind crest |
| 9 | **Kicker run-up** | pad 0.630-0.638 | Unchanged geometry (P15-P21 identical) | Pad chevrons, ramp |
| 10 | **The pit** | gap 0.659-0.675 | Unchanged: 16 m, depth 7 | Lava glow in the pit |
| 11 | **The tailings** | lava 0.752-0.784, lat 6→14 | Landing run-out; lava on the outside of the gentle P22 kink. Item row 0.796 | Visible from the top of the kicker (11.5 m up) |
| 12 | **Gear B** | 0.830 (period 6 s) | Crosses the run to the last corner | 50 m of straight in front of it |
| 13 | **The Last Gasp** | narrow 0.878-0.921, width 8 | Unchanged corner geometry: the drift corner. No lava (drift test) | Narrow walls close in; the line arch is beyond |

**What changed, and what did not:**
- New: the Gearbox (control points 0-10) replaces the old 240 m conveyor straight (old P1 and P2). The start line moves 48 m north to (-4, -112), so the grid still sits on the straight after the drift corner.
- New: a second gear, three lava tongues (`lat`), a second belt, and new item-row positions.
- Unchanged, to keep proven behaviour: every point from (0,0,80) to (0,0,-160). That includes the six kicker points, the jump run-in (120 m before the pit), the catwalk arc and the drift corner.
  Only the neighbours of (0,0,80) and (0,0,-160) changed, which bends those two segments slightly.
- Pit fraction: ~0.659-0.675 (it was 0.659-0.678). It is inside 0.60-0.70 by construction. The start line position is the knob that sets it.

## 3. Pacing curve

Intensity is on a 1-10 scale, plotted against lap fraction.

```
10 |                                                   ##
 9 |                                                  ####
 8 |                                  ~~~~~~~         ####                    ##
 7 |                 ###        ~~~~ ~       ~        ####   ~~~         #   ####
 6 |                #####      ~~                ~~  #####  ~   ~       ### #####
 5 |          ###  #######  ~~~                    ######  ~     ~~    ##########
 4 |        #####  ######## ~                      #######          ~~ ##########
 3 |  ###########  ######## ~                       ######               #########
 2 | ####                                                                    ####
   +----+----+----+----+----+----+----+----+----+----+----+----+----+----+----+---
   0   .07  .13  .2  .27  .33  .4  .47  .53  .6  .67  .73  .8  .87  .93   1.0
       belt Gate gearA CRANK belt SPILL rim(lava)    kicker PIT tailings gearB LAST GASP
```

- **Two escalation waves.** The first: Gate (5), gear A (6), Crank (7), belt, Spillway (7). It drops to the rim (6), where you choose catwalk or lava rim.
  The second: kicker and pit (10), tailings (7), gear B (6), Last Gasp (8), then rest on the straight (2).
- **Rest points:** the Clock-in straight (items, belt) and the rim arc for main-road drivers. There is no rest between the pit and the line, by design. That is where "hard" lives.
- The old lap had one real event (the pit) in an otherwise flat-out oval. This lap has 7 braking or line decisions.

## 4. Hazards, and why each is fair

| Hazard | Where | Punishes | Why it is fair |
|--------|-------|----------|----------------|
| **Spillway lava** | outside of the Gearbox exit left, lat 5.5→14 | Running wide off the belt | 45 m+ of straight, downhill sightline; only 1.5 m of road taken; the belt ends ~23 m before it, so you can lift; no gear within 130 m (no knock-into-lava combos) |
| **Rim lava** | outside of the long top left, lat 5.5→14 | Greedy wide line on the fast arc | Open arc, lit the whole way; centre of the road is 5.5 m from it; ends 160 m before the pit (respawn is the normal 12 m back, never "past the pit") |
| **Tailings lava** | outside of the P22 kink, lat 6→14 | A crooked landing you don't correct | Starts ~75 m after the pit; visible from the kicker crest; only 1 m of road; ends before the drift test's run-in |
| **Gear A** | feed leg, 0.170, period 8 | Not watching the road on the climb | 170 m from the line, so the bunch has spread; in full view from the Gate exit; nothing but walls after it (the Crank has no lava) |
| **Gear B** | tailings run, 0.830, period 6 | Not watching on the run home | 45 m past the tailings lava, so a spin can't carry you into it; a different period from gear A so the two never sync into a memorised rhythm |
| **Crank hairpin** | 0.183-0.271 | Late braking | Uphill braking helps; walls, no lava; exit visible across the hairpin |
| **Last Gasp narrow** | 0.878-0.921 | Grip line scrapes, drift line is clean | Unchanged |
| **Pit** | 0.659-0.675 | Slow or no pad | Unchanged |

Rules applied throughout: no lava where you cannot see it coming, no lava within 60 m before the pit (the respawn code would put you past the pit),
no lava in a hairpin or the narrow, and no gear within ~40 m before a lava tongue.

## 5. Final TrackDef (estimated fractions)

Paste **`gearworks.generated.ts`** from the script instead of this block. It is the same structure with exact fractions.
This block shows the design at a glance.

```ts
import type { TrackDef } from '../sim/track.ts';

// Gearworks Volcano: a factory on a volcano. A conveyor straight into the Gearbox (a fast left, a right hairpin up the
// climb, a belt down to a lava-edged left), the catwalk or the lava rim round the top, the kicker over the pit, and the
// tailings run to the narrow Last Gasp corner. Two giant gears roll across the road. Touch the lava and you're put back.
export const gearworks: TrackDef = {
  id: 'gearworks',
  name: 'Gearworks Volcano',
  laps: 3,
  width: 14,
  shoulder: 6,
  itemRows: [0.0895, 0.5253, 0.7959],
  props: [],
  points: [
    [-4, 0, -112], [4, 0, -56], [14, 0, -4], // the line, the conveyor straight
    [30, 0.5, 10], [56, 1.5, 6], [80, 2.5, 4], [98, 3.5, 14], [100, 4, 34], [84, 3.5, 48], [58, 2.5, 52], [30, 1, 56], // the Gearbox: the Gate, the feed leg, the Crank hairpin up the climb, the exit belt
    [0, 0, 80], [22, 1, 140], [72, 3, 162], [124, 5, 142], [146, 6, 94], // the Spillway left, round the rim
    [144, 7, 50], [140, 9, 18], [137, 11.5, 0], [134, 8, -10], [131, 4, -22], [126, 1.5, -44], // kicker over the lava
    [110, 1, -100], [80, 0, -168], [30, 0, -200], [0, 0, -160], // the tailings, the Last Gasp
  ],
  // v2.2: a raised catwalk on the inside of the long left, no rails: saves ~0.9 s clean, a fall costs ~3 s. Ends before the pit.
  branches: [{ name: 'Catwalk', from: 0.3524, to: 0.5921, offset: -24, width: 6, rise: 3, edge: 'drop', ramp: 0.45, items: [0.55],
    zones: [{ kind: 'boost', from: 0.4, to: 0.43 }, { kind: 'boost', from: 0.65, to: 0.68 }] }],
  narrows: [{ from: 0.8784, to: 0.9212, width: 8 }], // the Last Gasp: the last corner before the line
  hazards: [
    { kind: 'gear', at: 0.1701, period: 8, len: 3, wid: 0.7 }, // gear A rolls across the feed leg, before the Crank
    { kind: 'gear', at: 0.8297, period: 6, len: 3, wid: 0.7 }, // gear B rolls across the tailings run, before the Last Gasp
  ],
  zones: [
    { kind: 'belt', from: 0.0199, to: 0.0597 }, // off the line
    { kind: 'belt', from: 0.2545, to: 0.2795 }, // out of the Crank, down the hill
    { kind: 'lava', from: 0.3034, to: 0.3519, lat: [5.5, 14] }, // the Spillway: lava on the outside of the left
    { kind: 'lava', from: 0.4201, to: 0.5004, lat: [5.5, 14] }, // the rim: lava along the outside of the long left
    { kind: 'lava', from: 0.7520, to: 0.7840, lat: [6, 14] }, // the tailings: lava on the outside of the kink after the landing
    { kind: 'boost', from: 0.6295, to: 0.6375 }, // on the run-up: hit it and you clear the pit with room to spare
  ],
  gaps: [{ from: 0.6594, to: 0.6753, depth: 7 }], // the lava pit past the kicker's lip: 16 m, only just clearable at full speed without the pad
};
```

How the script anchors each fraction (so the design survives any length change):
- pit, pad, catwalk ends, narrow: the old world positions, projected with `buildTrack(new).project(x, z)`
- belt 2: P8 + 10 m to P10 - 20 m. Spillway: P10 + 4 m to P11 + 14 m. Rim: P12 + 18 m to P14 - 13 m
- tailings: P22 - 15 m to min(P22 + 18 m, narrow start - 95 m). Gear A: midpoint of P4-P5. Gear B: P23 - 12 m
- item rows: 90 m; P14 + 12 m; tailings end + 12 m

## 6. Verification

**Not run** (no shell available to this agent). Hand estimates and the reasoning behind them are below. `gen.mts` measures every row and exits non-zero on any failure.

| Constraint | Check in gen.mts | Estimate / reasoning |
|------------|------------------|----------------------|
| 1. Kicker points consecutive and unchanged; pit in 0.60-0.70 | point match; `g.from >= 0.6 && g.to <= 0.7` | Points identical by construction; pit ≈ 0.659-0.675 |
| 2. Loop 0.75-1.3 km; never close to itself (> 34 m) | the courses.test loop, reports the min distance and where | L ≈ 1005 m. Tightest pairs by hand: Crank legs ~42 m, Crank apex to kicker ~43 m, Gearbox legs 46 m |
| 3. Every vehicle laps on autopilot, no respawns | per vehicle: lap secs, respawns, wall ticks, **closest approach to each lava tongue** | Unknown. The lava tongues are the main risk (autopilot sliding wide at the Spillway after the belt) |
| 4. Catwalk saves 0.5-1.3 s | lapTime main vs catwalk, asserted for buggy (as the test), reported per vehicle | ≈ 0.9 s expected: the catwalk's arc is unchanged world geometry |
| 5. Drift corner | the routes.test run, grip vs drift | Corner geometry unchanged; the 90 m run-in is the same straight. Expected pass |
| 6. lava.test and zones.test | pit fall, never trapped (all vehicles, shrunk), real hole, jump ±pad, 70% falls | P15-P21 unchanged, so the run-in, pad, lip, pit and landing are identical. Expected pass |
| Extra: layout.test jump count = 1 | `jumpsOf` | The Gearbox's steepest drop is 1.5 m in 28 m, well under the 3 m in 10 m detector |
| Extra: catwalk centre projects back onto the main road | routes.test loop | The Gearbox is ≥ 35 m from the catwalk where its offset is large |

**If a check fails**, these are the knobs, all data-only (edit `gen.mts` and re-run):
- Autopilot touches a lava tongue: raise that tongue's `lat[0]` by 0.5 m at a time (minimum 7 = road edge only). For the Spillway, move belt 2's end 10 m earlier.
- Self-distance (Crank vs kicker): move P6/P7 west by 2-4 m.
- Pit fraction drifts below 0.62: move P0 south along the straight (toward (-2, -130)). This raises the fraction.
- Catwalk saving out of range: leave the geometry alone and adjust `offset` by ±2 m (a bigger inside offset gives a shorter line and more saving) and re-run.

## 7. QA playtest checklist

- [ ] The grid sits straight behind the line on the old straight; no kart spawns in the Last Gasp walls.
- [ ] Lap 1: 6 karts reach the Gate without a pile-up. Gear A at 0.170 does not catch more than 2 karts in the opening bunch (watch 3 starts).
- [ ] The Crank is visibly a hairpin from the feed leg. A newcomer brakes for it without hitting the outside wall 2 laps out of 3.
- [ ] Both belts render running in the direction of travel. The exit belt visibly "points at" the Spillway.
- [ ] Every lava tongue is visible from at least 40 m out on the TV view, in split screen too. The rim ribbon is readable against the dusk sky.
- [ ] A lava touch puts you back on the road centre (12 m back), guarded, never on lava and never past the pit.
- [ ] Spun by gear A or gear B, a kart never slides into lava.
- [ ] The catwalk is still worth it (about 1 s) and still scary. The rim lava does not make the main road feel unfair.
- [ ] The kicker jump feels exactly as before (pad, no pad, slow fall). A Hot Rod at 75% still just carries.
- [ ] The Last Gasp: grip scrapes, drift is clean (feel it with tilt steering, not just keys).
- [ ] Lap time versus the other courses. Target: the slowest of the four, but a 3-lap race still under ~2.5 min for the slowest vehicle.
- [ ] Owner verdict on "boring and easy": count the respawns per player per race (target 0.5-2 for an average player; 0 for a good one).
- [ ] The minimap and course-select drawing show one jump marker and the catwalk; no part of the Gearbox clips the frame.
- [ ] Performance: no perf gate needed (data change only), unless the playtest shows a frame-time change.

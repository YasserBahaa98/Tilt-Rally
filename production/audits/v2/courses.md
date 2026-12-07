# v2 audit: courses (level design)

**Scope:** the four v1.0 courses: layout, set pieces, readability, speed sense, mood. This is an audit only. No game files were changed.
**Sources:** `src/tracks/*.ts`, `src/sim/track.ts`, `src/render/world/*`, `design/game-brief.md`, `docs/M2-REPORT.md`, `docs/PLAYTEST-3.md`, screenshots in `production/qa/evidence/v2-audit/baseline/`.
**Fixed constraints:** keep the Gearworks lava respawn rules (GUARD 3, GUARD_ACCEL 0.5, LONG_GAP 30). Assist driving is frozen. Everything is built in code and original. The kill condition is a 4-player average of 12 ms on the UHD 770.
**How perf is costed here:** one new instanced or merged mesh costs about 1 draw call per viewport, and the High outline pass doubles it. At 4 players that is 4 to 8 draws per frame. Gearworks is already the heaviest course (14.6 ms uncapped on High, M2-REPORT), so anything added there should be cheap or limited to High quality.

## 1. The courses

**Clockwork Coast (the opener, 3 laps).** A beach road with the sea on the west, palms, beach bars, a pier and boats. It has a hairpin (narrowed to 9 m), an S-bend on the cliff, a kicker crest and a cliff-path alternate route with a drop edge. The jeep hazard is at lap fraction 0.485. The best moments are the cliff path and the kicker crest, and the sea vista on the right during the countdown reads well (`coast-1p-countdown`). The weak parts: the minimap is a thin bean, and the opening run from z=-100 to z=150 still reads as one long straight at 8 s (`coast-1p-a`). The left verge there is a bare sand slope. The far hills are stacked rounded cubes that look like placeholders (`coast-1p-c`). The floating islands in the sky pull against the grown-up look. The lighthouse is the only hero landmark, and it is small.

**Battery Boulevard (neon night city).** This is the strongest identity of the four. Lit towers with neon bands, glowing batteries, street lamps, a square city corner, a chicane between the towers, a back alley alternate route and a crossing tram. The countdown canyon of towers is the best start view in the game (`battery-1p-countdown`). The weak parts: the course is almost completely flat. The "hump-backed bridge" is only a 7 m rise in the road with no bridge built under or around it (`battery.ts:15`, no bridge mesh in `src/render`). The road itself is a uniform blue-grey with no pools of lamp light (`battery-1p-c`). The tram gives no warning before it crosses, and in `battery-4p-auto` it fills two of the four views.

**Snowglobe Summit (alpine, inside a globe).** It has the best layout. The minimap is a "B" shape: a switchback climb to 23 m, an icy descent, a frozen-lake shortcut, a groomer hazard and a cable car over the course. Pines are dense near the road and the falling snow gives real motion (`snowglobe-1p-a`). The weak parts: the globe, which is the whole premise, never shows in any of the five shots. The summit gives no view out as a reward for the climb. The distant "mountains" are white rounded cubes (`snowglobe-1p-c`). The ice zones are pale blue on white snow and hard to read (`snowglobe-1p-a`, left).

**Gearworks Volcano (dusk, lava).** It has the most dramatic set piece: a boost pad, a kicker and a 16 m lava pit, plus a catwalk over the lava lake, a conveyor-belt straight and a rolling gear hazard. The volcano silhouette reads well in 4-player (`gearworks-4p-auto`). The weak parts: the minimap is a plain oval. Between set pieces the course reads as brown dunes beside a lava sea, not a factory (`gearworks-1p-a`, `-c`), because there are only 8 gears and 6 smokestacks (`props-gear.ts`). The pit jump, the one moment meant to be remembered, turns the whole screen orange (`gearworks-1p-b`).

**Patterns shared by all four courses:**
- Every course opens the same way. The first 4 or 5 control points are a roughly 300 m run along x≈0 with ±10 m wiggles. The S-bends inside a corridor about 40 m wide (road plus shoulders) barely read as bends.
- Every alternate route forks at lap fraction 0.02, right after the grid.
- Every course uses the same start arch with different colours (`props.ts:282`).
- No course has banked corners.

## 2. Ranked findings

Impact is rated 1 to 5. Effort is S, M or L.

### F1. The Gearworks pit jump whites out the screen
- **Course:** Gearworks.
- **What:** in `gearworks-1p-b` the screen is solid orange mid-jump, so you cannot see the landing lip or the karts. The cause is three additive glow curtains at 1.5x strength, with `fog:false` and `renderOrder 4`, stacked across the pit (`ground.ts:391-430`), with bloom on top.
- **Proposal:**
  - Fade each curtain with camera distance in its fragment shader (alpha × smoothstep(4, 30, view depth)), and use one curtain instead of three.
  - Put a "landing gantry" across the far lip: a dark steel frame with a row of amber lights and chevrons, so the landing reads while you are in the air.
  - Keep the embers. Respawn rules are unchanged.
- **Impact:** 5. **Perf:** a net saving (less additive overdraw), plus 1 merged gantry mesh. **Effort:** S.

### F2. Hazards give no warning, and the tram fills the camera
- **Course:** all four, worst on Battery.
- **What:** in `battery-4p-auto`, two of four views are inside or against the tram, which is 12 m long and crosses a corridor about 25 m wide. The hazards are bare meshes (`hazards.ts`). The only sign of a crossing is a gap in the fence (`props.ts:239`).
- **Proposal:** a crossing kit for each hazard, driven by the phase of `hazardAt`:
  - Beacons on both verges that start flashing about 1.5 s before the hazard enters the road.
  - Crossing paint on the road:
    - tram: inset rails and a hatched box, plus a barrier arm that lowers
    - groomer: tread marks
    - gear: a groove slot
    - jeep: a sandy track across the road
  - Handoff to camera or gameplay: fade the hazard mesh when the camera is inside its hull.
- **Impact:** 5. **Perf:** 1 static merged mesh per course plus 2 small emissive meshes. **Effort:** S–M.

### F3. Narrow drift corners can't be read in advance
- **Course:** all four.
- **What:** the corners are made tight by narrowing the road, not by a sharper angle (M2 ruling 10). The kerbs and walls look the same as everywhere else, and there are no boards before the corner (`ground.ts:243-256`). You find out you are in the corner once you are in it.
- **Proposal:** build a corner kit from the `narrows` data plus a curvature threshold:
  - Instanced chevron boards on the outside wall, in each course's accent colour (canvas texture).
  - A 3-2-1 countdown-board pair before each narrow.
  - A brighter or wider rumble kerb through the narrow.
- **Impact:** 4. **Perf:** 1 instanced draw per viewport. **Effort:** S.

### F4. Too little close to the road to sell speed
- **Course:** Coast and Gearworks most; Snowglobe least.
- **What:** in `coast-1p-a` the left verge is an empty sand slope. In `gearworks-1p-a` the right verge is empty ash. M2 ruling 3 removed the roadside posts. The camera is low, so objects passing overhead or at the wall give the most sense of speed.
- **Proposal:** for each course, one overhead element every 40–60 m on chosen stretches, plus one rhythm prop every 8–12 m between 1 and 3 m past the wall:

  | Course | Overhead, every 40–60 m | At the wall, every 8–12 m |
  |---|---|---|
  | Coast | bunting lines on poles | flag poles, buoy rope |
  | Battery | neon light arches over the boulevard | bollards and sign pylons |
  | Snowglobe | banner timing gates | slalom poles, snowbanks |
  | Gearworks | pipe gantries and a travelling crane | hazard bollards |

- **Impact:** 4. **Perf:** 2 instanced draws per viewport (doubled on High); half density on Low. **Effort:** S–M.

### F5. All four openings share one template, and the S-bends read as a straight
- **Course:** all four.
- **What:** the first control points are nearly the same on every course (`coast.ts:23`, `battery.ts:14`, `snowglobe.ts:14`, `gearworks.ts:14`). The ±10 m wiggle is lost inside a 40 m corridor (`coast-1p-a` at 8 s, `gearworks-1p-c`).
- **Proposal:**
  - Without moving any points (this keeps the Gearworks pit fractions): place a solid object at each S apex, hard against the inside wall, so it blocks the sightline and the road visibly bends:

    | Course | Apex object |
    |---|---|
    | Coast | dune and rock outcrop |
    | Battery | a building corner pulled to the wall |
    | Snowglobe | a clump of pines on a snowbank |
    | Gearworks | a pipe manifold |

  - Owner's choice: on Coast, Battery and Snowglobe, increase the wiggle to about ±18 m. That moves every lap fraction (item rows, zones, hazards) on those courses. On Gearworks it would also mean re-deriving the pit fractions, so leave Gearworks out.
- **Impact:** 4. **Perf:** low (reuses existing instanced kinds). **Effort:** S for dressing, M for geometry.

### F6. Distant hills look like placeholder cubes
- **Course:** Coast and Snowglobe.
- **What:** one shared `blocks()` (`props.ts:298`) stacks rounded boxes. On Coast they are green cubes with brown tops (`coast-1p-c`). On Snowglobe they look like sugar cubes (`snowglobe-1p-a`, `-c`).
- **Proposal:** a silhouette generator per course:
  - Coast: stepped sea-cliff headlands that slope into the water.
  - Snowglobe: faceted cone peaks with snow caps, ringing the globe.
  - Gearworks: a mix of mesas and a factory skyline.
  - Battery: keep the towers, they work.
- **Impact:** 4. **Perf:** neutral (same instance count and draw). **Effort:** S–M.

### F7. The start and finish are the same everywhere, with little spectacle
- **Course:** all four.
- **What:** one `archGeo` per course in different colours. The countdown shots show an empty grid with no crowd and no start lights (`*-1p-countdown`).
- **Proposal:**
  - A start-light gantry on the arch that follows the 3-2-1 countdown (it reads the race state).
  - Grandstands on both sides of the grid, with an instanced crowd of capsule fans bobbing in the vertex shader.
  - Streamers at GO and when the leader starts the final lap.
  - One feature per course:

    | Course | Start feature |
    |---|---|
    | Coast | lifeguard tower |
    | Battery | a screen showing the leader's number |
    | Snowglobe | an ice-sculpture arch |
    | Gearworks | a steam whistle and a burst of sparks at GO |

- **Impact:** 4. **Perf:** crowd is 1 instanced draw (about 200 instances), culled away from the start. **Effort:** M.

### F8. Gearworks doesn't read as a factory
- **Course:** Gearworks.
- **What:** `gearworks-1p-a` and `-c` show dunes and a lava sea. Only 8 gears and 6 smokestacks are placed (`props-gear.ts:33,51`).
- **Proposal:**
  - **Factory hall over the belt straight (lap fraction 0.02–0.15).** An open-sided shed with roof trusses, hanging lamps, pistons pumping beside the belt and sparks. Driving through it works like a tunnel, the strongest speed cue available.
  - **Gear wall at the hairpin (around 0.3).** A wall of meshing gears.
  - **Molten-metal pour before the kicker (High only).** A crucible pouring molten metal in an arc over the road, built as an emissive ribbon with scrolling UVs.
- **Impact:** 4. **Perf:** roof as one merged mesh and pistons instanced. Watch the 14.6 ms figure. **Effort:** M.

### F9. The snow globe never shows, and the summit has no view
- **Course:** Snowglobe.
- **What:** the glass is an additive fresnel at 0.55 over a pale sky, and the brass rim sits at y=0 behind terrain and blocks (`props-snow.ts:105-116`). None of the five shots show it. Climbing to 23 m gives nothing to look at.
- **Proposal:**
  - Two curved highlight arcs on the glass, fixed in the world.
  - A brass base ring raised above the terrain line.
  - Clear the pines on the outside of the summit switchback (lap fraction 0.48–0.56) and add a viewpoint hut and flag there, so the valley, the frozen lake and the globe wall all come into view.
  - Once per lap, when the leader crests the summit, the snow speeds up into a flurry (a "shake"; a uniform change only).
- **Impact:** 4. **Perf:** 1 draw for the arcs; the flurry costs nothing. **Effort:** S–M.

### F10. Battery's bridge has no bridge
- **Course:** Battery.
- **What:** the hump in `battery.ts:15` is road on pavement, and the course is otherwise flat at y=0.
- **Proposal:**
  - Build the deck as a set piece: railings and tied arches, with a canal or rail cutting below.
  - Ambient motion: a train looping under the bridge.
  - At the crest, the skyline opens up as a view.
  - Optionally raise the crest to about 10 m. No Battery fractions are pinned, but the item rows shift.
- **Impact:** 4. **Perf:** 1 merged mesh plus 1 moving mesh. The terrain cut needs a height override in `ground.ts`. **Effort:** M.

### F11. Coast and Snowglobe have the same lighting mood
- **Course:** all four.
- **What:** Coast and Snowglobe are both blue midday under a high sun (`theme.ts:24,40`), so across a cup the moods run day, night, day, dusk. Battery's road gets no light from its lamps (`battery-1p-c`).
- **Proposal:**
  - Coast: warm late afternoon with a lower sun, gold haze and glints on the sea.
  - Snowglobe: crisp morning with blue-violet ambient light and a pink rim on the peaks.
  - Battery: additive light-pool decals under each street lamp.
  - Gearworks: a lava under-glow on the sea side of props.
- **Impact:** 3. **Perf:** theme data plus 1 decal draw. **Effort:** S.

### F12. Forks are early and not signposted
- **Course:** all four.
- **What:** every branch starts at lap fraction 0.02, inside the lap-1 start bunch. PLAYTEST-3 step 10 already asks whether players saw the fork in time.
- **Proposal:**
  - A split-sign gantry naming the route, and arrows in the course colour on the road at the mouth.
  - Owner's choice: move one fork to mid-lap for variety (for example, Snowglobe's lake to the descent).
- **Impact:** 3. **Perf:** 1 draw. **Effort:** S for signs, M to move a fork.

### F13. Ambient motion is all far from the road
- **Course:** Coast, Battery, Gearworks.
- **What:** the moving things are boats offshore, clouds, smoke and kites. Near the road only the Snowglobe snow and the hazards move.
- **Proposal:** near-road motion for each course, all done in shaders or with uniforms:

  | Course | Near-road motion |
  |---|---|
  | Coast | flags flapping, a foam line of breaking waves along the beach |
  | Battery | scrolling neon signs, traffic lights cycling |
  | Snowglobe | skiers on the slopes, cabins on the cable car (already there) |
  | Gearworks | pistons, spark bursts |

- **Impact:** 3. **Perf:** low. Pair it with F4 so the props are shared. **Effort:** S–M.

### F14. No corner is banked
- **Course:** all four.
- **What:** `project()` returns the height of the centre line only (`track.ts:120`), and the road ribbon puts both edges at the same height (`ground.ts:149`).
- **Proposal:**
  - An optional `bank` per control point. The sim adds lateral × tan(bank) to the height, and the render follows.
  - Use it on the Coast hairpin, the Snowglobe descent sweepers and the Battery corner onto the bridge.
  - Cap it at 8° or less and playtest it, because it changes handling, and the brief allows handling only "a little" harder.
- **Impact:** 3. **Perf:** 0. **Effort:** M–L (sim, render and tests).

### F15. Coast's floating islands distract and its landmark is weak
- **Course:** Coast.
- **What:** the floating islands (`sky.ts:78-92`, `coast-1p-a`) are out of place in a grounded coastal scene. The lighthouse at lap fraction 0.6 is small.
- **Proposal:**
  - Remove the islands.
  - Scale the lighthouse up on a headland that can be seen from the start straight, so players can steer by it. With F11's late afternoon, give it a turning lamp.
- **Impact:** 2. **Perf:** saves 1 draw. **Effort:** S.

## Order to build in
1. **S items first:** F1, F2, F3, F15 are quick fixes to readability and identity, and F4 dressing adds speed sense.
2. **Set pieces next, one per course:** F8 (Gearworks), F9 (Snowglobe), F10 (Battery), F7 (start and finish).
3. **Geometry last:** F5 at the M size, F12 moving a fork, F14 banking. These change lap fractions or handling, so each needs an owner decision.

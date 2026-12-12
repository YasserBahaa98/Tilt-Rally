# v2 Audit: Art Direction

> Auditor: art-director · Date: 2026-12-07 · Build: v1.0 (`54351f6`), branch `v2`
> Evidence: `production/qa/evidence/v2-audit/baseline/*.jpg` (25 captures). Code read: `src/render/style.ts`, `post.ts`,
> `textures.ts`, `karts.ts`, `models/kart.ts`, `world/{index,theme,sky,ground,props,props-gear}.ts`.
> Audit only. No game file changed.
> Not assessed: `04-course-select.jpg` shows the garage "Everyone's ready!" state, not course select. Drift sparks,
> item FX, hits and the podium do not appear in any capture, so I make no claims about them.

## 1. AAA target for Tilt Rally

The target is a grown-up cartoon look: chunky, rounded, ink-outlined, saturated but controlled. The quality comes
from light, value and restraint, not from realism. Each principle below can be checked against a screenshot.

1. **Key, fill, rim.** Every course has one readable key direction. On karts and props the shadow side is at
   least about 35% darker than the lit side, and the shadow is hue-shifted (cool under a warm key, warm/violet
   under a cool night key). Karts and drivers carry a thin rim light that separates them from the road.
2. **The hero always reads.** On every course a kart's body colour stays recognisably its garage colour (course
   tint under about 15%). It contrasts with the road in value, and no effect hides your kart or the road ahead for
   more than about 0.3 s.
3. **Highlights roll off and never wash out.** Outside UI and FX, under about 3% of the frame is pure white. Bloom
   is for things that emit light (lamps, neon, boost, lava core, sun), never for snow, white paint or sky.
4. **Each course has its own grade.** Each course defines white balance, lift/gain, saturation and bloom
   strength. Saturation and contrast are highest where the race happens (the mid-ground) and fall off with
   distance (aerial perspective).
5. **Surfaces show detail at two scales.** Every large surface (road, grass, snow, ash) has macro variation over
   5–30 m on top of micro grain. No tile repeat is visible from the chase camera.
6. **Everything is grounded.** Every kart, hazard and prop has a contact shadow or baked ambient occlusion at its
   base. Nothing looks pasted on.
7. **Designed silhouettes.** Shapes are rounded, tapered and irregular. At any distance, nothing reads as a raw
   primitive (cube, cone, cylinder). The backdrop sits in 3 value layers: near set dressing, mid hills, far
   landmark.
8. **Density falls off from the road.** Varied set dressing sits within about 15 m of the road, with a landmark at
   every major corner. Empty flat ground never fills more than about a quarter of the frame.
9. **Motion builds up.** Cruising is clean and sharp. Speed effects step up with boost tier and slipstream. The
   strongest screen effects are kept for boosts and hits.
10. **Night comes from light, not tint.** Night contrast comes from light sources: pools of light on the road,
    glows and reflections. It does not come from a blue multiply over a day scene.

## 2. What already works (keep)

- **Skies and clouds.** The gradient dome, sun glow and outlined puffy clouds (`coast-1p-b`) are the most
  finished-looking asset in the game.
- **Roadside rhythm.** Rounded fence posts with outlines and crisp kerb stripes (`coast-1p-b`, `snowglobe-1p-b`)
  give a strong sense of speed and frame the road well.
- **Kart models.** They are chunky and rounded, with distinct silhouettes and working head and tail lights
  (`01-title`). Outlines are kept on karts on Low.
- **Course palettes.** Each course is identifiable at a glance from its palette: blue day, navy neon night, white,
  red-orange dusk.
- **Typography and title.** The HUD numerals, the place badge and the logo (`01-title`) already sit at the
  quality bar.
- **Architecture.** One composite pass (`post.ts`) and shared toon materials mean most fixes below are a few lines
  of shader code or a few numbers, at no frame-time cost.
- **Scalable Low.** `coast-1p-low` is barely worse than High, which is the right design for 4–6 views.

## 3. Ranked findings

Frame-time costs are judged against the bar of 4 players at an average of 12 ms or less on the UHD 770, where
auto quality usually picks **Low** (M2-REPORT). Work that only shows on High mostly reaches 1–2 player games.

### F1. The Gearworks lava pit whites out the whole view
- **Seen:** `gearworks-1p-b`. The whole frame is orange-white, the kart is nearly invisible and you can't see the
  road at the jump.
- **Why it reads cheap:** this breaks principle 2 at the most dangerous moment on the course. AAA heat haze tints
  the view and stays readable.
- **Cause:** three additive heat-glow curtains per pit (`glowMat`, ×1.5 output, `fog: false`) are stacked along
  the road. The camera passes through all three, and bloom then amplifies the sum.
- **Change:** use one curtain, or fade each curtain by camera distance (alpha → 0 inside about 12 m). Cap the
  output at about 0.6. Keep the embers.
- **Impact 5 · Cost: none (less overdraw) · Low and High · Effort S** · `src/render/world/ground.ts` (glowMat, curtains)

### F2. Bloom and grade wash out snow, lava and white paint
- **Seen:** `snowglobe-1p-a/b/c`: a milky haze, and snow, sky and trees all blend together.
  `gearworks-1p-a/c`: the whole frame is one orange-brown. `coast-1p-b`: the sky clips near the sun.
- **Why it reads cheap:** the bright pass thresholds at luma 0.75 (`smoothstep(0.75, 1.05)`) on an 8-bit buffer,
  so anything near white blooms, including snow, lane lines and sky. The grade is one global saturation of 1.12
  with a hard `clamp` and no highlight shoulder, so every course gets the same treatment.
- **Change:**
  - Raise the bloom knee to about 0.88–1.0.
  - Add a soft highlight shoulder before the clamp, for example `col = col / (1.0 + max(col - 0.8, 0.0) * k)`.
  - Add a `grade` block to each `Theme`: `tint`, `lift`, `gain`, `sat` and `bloom`. Snow: cooler, lower gain, bloom
    about 0.4. Night: bloom about 1.1. Gearworks: neutralise the mid-tones so the karts keep their colour.
  - Pass the grade as uniforms. `SAT_FINAL` becomes a multiplier on the course's own saturation.
- **Impact 5 · Cost: none (a few ALU in the existing composite) · Low and High · Effort S–M**
- `src/render/post.ts`, `src/render/world/theme.ts`, and the caller that sets `post.saturation`

### F3. Flat lighting: no form, and the karts lose their colour
- **Seen:**
  - The karts look evenly lit from behind on every course (`coast-1p-c`, `snowglobe-1p-countdown`).
  - `gearworks-4p-auto`: the green and blue karts read as olive and teal.
  - `battery-1p-*`: the red kart turns maroon against navy.
- **Why it reads cheap:** the hemisphere fill (1.25–1.55) is about as strong as the sun (1.25–2.1), which fills
  in the 4-band toon ramp. The hemisphere colours are the course's tint colours, so the karts take on the course
  cast. There is no rim term, so karts don't separate from the road (principle 1).
- **Change:**
  - Rebalance each course's light to hemi 0.8–1.0 and sun +20%, and make the hemisphere ground colour darker and
    cooler.
  - Give karts and drivers a toon variant that adds:
    - a fresnel rim, 0.25–0.35, in a pale course-neutral colour;
    - a 40–50% pull of the ambient toward neutral, so the player colour holds on every course.
  - Both changes go in through `onBeforeCompile` on the shared kart material, so no new draw calls.
- **Impact 4 · Cost: none · Low and High · Effort S–M**
- `src/render/world/theme.ts`, `src/render/style.ts`, `src/render/models/kart.ts`, `src/render/models/driver.ts`

### F4. The road, about 40% of every frame, reads as a tiled polka-dot pattern
- **Seen:** the same dark round blotches repeat every 7 m in `coast-1p-b`, `snowglobe-1p-a`, `gearworks-1p-c`
  and `battery-1p-c`. The road is also one uniform blue-grey value from edge to edge.
- **Why it reads cheap:** `TEX.asphalt` paints 26 big patches (r 24–60 px) into a 512 px tile, so the repeat is
  obvious at chase-camera distance (principle 5). The road has no wear, no racing line and no grime by the kerbs.
- **Change:**
  - Remove the big patches from the tile and keep only the fine grain.
  - Add macro variation in the road shader from world-space position: a second sample of the same texture at
    about 1/9 scale, blurred, at ±6% value.
  - Darken a tyre-polished racing line, and add edge grime along the kerbs (from the ribbon's u coordinate).
  - Optionally, put skid-mark decal ribbons on the drift corners.
  - Make the asphalt course-specific: warm grey for Gearworks, cool for Snowglobe.
- **Impact 4 · Cost: low (one extra texture fetch on road pixels) · Low and High · Effort S–M**
- `src/render/textures.ts` (asphalt), `src/render/world/ground.ts` (road ribbon material)

### F5. Backdrops read as placeholder blocks and cones
- **Seen:**
  - `coast-1p-c`: giant green rounded cubes with tan cubes stacked on top, floating behind the hill.
  - `snowglobe-1p-b/c`: stacked white cubes as "mountains".
  - `coast-1p-a` and `01-title`: floating islands that are inverted cones with a disc on top.
  - `battery-1p-*`: grass verges that are flat colour.
- **Why it reads cheap:** they are primitives at landmark scale (principle 7). `blocks()` instances
  `rbox(1,1,1,0.22)` scaled 18–48 m, so the silhouettes are cubes.
- **Change:** swap the instanced base geometry for 2–3 designed shapes per course, at the same instance count:
  - **Coast:** tapered headland or mesa blobs (a lathe with a noisy profile, flat base) with a rock-band vertex
    colour and grass caps.
  - **Snowglobe:** peaked drift mountains with blue-shadowed flanks and snowcaps.
  - **Gearworks:** layered basalt mesas.
  - **Islands:** an irregular rock underside (squashed noise icosphere) instead of a cone.
  - Tint by distance band so the three depth layers read.
- **Impact 4 · Cost: none (same instances, similar vertex count) · Low and High · Effort M**
- `src/render/world/props.ts` (`blocks`), `props-snow.ts`, `props-gear.ts`, `world/sky.ts` (islands)

### F6. Battery Boulevard is a blue-tinted day scene, not a lit night
- **Seen:** `battery-1p-a/b/c` and `battery-1p-countdown`.
  - The road and verges are lit evenly, and the street lamps cast nothing.
  - The neon is thin lines that don't touch the ground.
  - The windows are one repeating 4×8 grid of large, same-size rectangles on every tower.
- **Why it reads cheap:** this breaks principle 10. The scene's contrast comes from windows on dark boxes, not from
  light falling on the race surface.
- **Change:**
  - Add additive light-pool decals on the road under each lamp and at neon corners (instanced quads; Low and High).
  - High only: stretched additive reflection streaks of the neon on the road ("wet-look", no real reflections).
  - Add 3 window-atlas variants with a per-instance UV offset, a lower lit ratio, smaller windows, and some
    coloured or flickering windows.
  - Shade the facades darker toward the top, and add a horizon city glow to the sky.
- **Impact 4 · Cost: low (pools) / low–med (High streaks) · Effort M**
- `src/render/world/props-city.ts`, `src/render/textures.ts` (windows), `src/render/world/theme.ts`

### F7. Karts and props float; contact shadows don't read
- **Seen:**
  - `coast-1p-countdown`, `battery-1p-countdown`, `gearworks-1p-countdown`: there is no visible dark contact under
    the kart.
  - Palms, fences, buildings and blocks meet the ground with no darkening (`coast-1p-b`, `battery-1p-b`).
- **Why it reads cheap:** this breaks principle 6. The blob shadow is a 2.6×3.0 m soft sprite in INK at 0.55
  opacity, so on dark asphalt it disappears. The "baked darkening at prop bases" in the look spec isn't visible.
- **Change:**
  - Give the kart blob a tighter, darker core (opacity about 0.8, a 30% smaller falloff), plus 4 small wheel-contact
    blobs on the same material.
  - Bake ambient occlusion into ground vertex colours under fences, trees and buildings at build time.
  - Optional, High only, 1-view only: one 1024 px shadow map that renders only karts and hazards, following the
    camera. Measure it before keeping it.
- **Impact 4 · Cost: none (blobs, baked) / med (optional shadow map, High 1p only) · Effort S–M**
- `src/render/karts.ts`, `src/render/world/ground.ts`, `src/render/world/props*.ts`

### F8. Speed effects are always on, which blurs the cruise and leaves boost nowhere to go
- **Seen:** `coast-1p-a`, `battery-1p-a` and `gearworks-1p-a` at normal speed (131–133). The outer third of the
  view is smeared, buildings and palms are mush, and white streaks cover the screen.
- **Why it reads cheap:** heavy radial blur at cruise reads as a low-resolution or out-of-focus render. It hides
  the crisp outline art that is the style's strength, and it leaves no headroom for boost (principle 9).
  Streaks switch on at 20% speed.
- **Change:**
  - Use no radial blur at cruise. Ramp blur only during boost or mini-turbo, at about half today's strength.
  - Drive streaks from boost, slipstream and drift tier instead of raw speed.
  - Let FOV kick and camera pull carry the baseline sense of speed.
- **Impact 4 · Cost: negative (removes 5 texture taps per blurred pixel most of the time) · Effort S**
- `src/render/post.ts`, and the caller that fills `views[].speed` (pass a boost-weighted value)

### F9. Grass, snow and ash are flat with repeating dots
- **Seen:**
  - `coast-1p-b/c`: one saturated green with evenly spaced blotches, like astroturf.
  - `snowglobe-1p-b`: a mottled snow repeat.
  - `coast-1p-a`: ripple stripes stretched down the sand berm.
  - `gearworks-1p-a`: rock "crack" lines that tile visibly.
- **Why it reads cheap:** these surfaces have only one scale of detail, and a big blotch is repeated every tile
  (principle 5).
- **Change:**
  - Add macro colour variation from the existing `patches()`/`blend` noise, written into ground vertex colours.
  - Use mown-edge darker bands along the verges, and grass and flower tufts instanced along the fence lines
    (High: denser).
  - Snow: blue-violet in the hollows, sparkle only in the lit band.
  - Use a world-space UV on steep berms to stop the stretching.
- **Impact 3 · Cost: none (vertex colours) / low (tufts) · Effort S–M** · `src/render/textures.ts`, `src/render/world/ground.ts`

### F10. From the chase camera the kart reads as a grey engine and black tyres
- **Seen:** `coast-1p-b`, `snowglobe-1p-countdown`, `battery-1p-a`. From behind, the player colour shows only on the
  wing and side pods. The driver is a small helmet and the grey engine block is the biggest shape.
- **Why it reads cheap:** in split screen the rear view is the kart's identity. The look spec says "drivers with
  oversized heads sit up high", and the current driver is under-scaled for the camera.
- **Change:**
  - Scale the driver to about 1.25× (helmet and shoulders).
  - Paint the engine cover or rear bumper and the wing endplates in the player colour, and add a large rear
    number plate.
  - Make the tail lights emissive enough to bloom (they are a deliberate light source).
- **Impact 3 · Cost: none · Effort S** · `src/render/models/kart.ts`, `src/render/models/driver.ts`, `src/render/models/livery.ts`

### F11. Hazards are the plainest models and can fill the camera
- **Seen:** `battery-4p-auto` (top two views): the tram is a flat grey box with a black window band, and it fills
  half the view between the camera and the kart. The groomer in `snowglobe-4p-auto` is a red box at distance.
- **Why it reads cheap:** the moving set-piece of each course is below the detail level of the karts.
- **Change:**
  - Do a model pass on each hazard: rounded forms, livery stripes, lit windows, and blinking beacons (emissive,
    so they read at night and across the course).
  - Dither-fade any hazard between the camera and its own kart, extending the kart-hiding rule in `karts.lod()`.
- **Impact 3 · Cost: low · Effort S–M** · `src/render/world/hazards.ts`, `src/render/world/props-snow.ts` (`groomerGeo`)

### F12. The mid-ground is empty between fence and backdrop
- **Seen:** `coast-1p-c`, `snowglobe-1p-a`, `gearworks-1p-c` and `battery-1p-b`: large flat bands of ground with
  nothing on them.
- **Why it reads cheap:** this breaks principle 8, and empty mid-grounds are where code-built worlds give
  themselves away.
- **Change:** add a per-course instanced set-dressing kit, weighted toward corners:
  - tyre stacks, corner boards with chevrons, flag and banner poles, grandstands with a billboard crowd, rocks, and
    course props (deck chairs, ski racks, pipe junctions);
  - cap it at about 6 new instanced meshes per course;
  - High gets the full count, Low half and no outlines.
- **Impact 3 · Cost: low–med (draw calls; measure at 4p Low) · Effort M** · `src/render/world/props*.ts`

### F13. The sea and lava are flat fills
- **Seen:**
  - `coast-1p-a` and `01-title`: a flat cyan sea, a hard horizon line and no sun glint.
  - `gearworks-1p-countdown`: the lava sea reads as a flat checker of orange cells.
- **Change:**
  - Sea: a view-angle gradient (deep near, pale toward the horizon matching the fog), a sun-glint band along
    `SUN_DIR`, and a soft horizon blend.
  - Lava: a dark cooling crust with bright flowing cracks, with the brightest parts as the only bloom source.
- **Impact 2 · Cost: low (shader ALU) · Effort S** · `src/render/world/ground.ts`

### F14. The garage wastes the hero shot
- **Seen:** `02-garage` and `03-garage-next`. The kart is about 80 px wide on a flat grey strip, unlit, and K1's kart
  is white-grey. Five empty "Scan to join" cards dominate, over a murky, dimmed background.
- **Why it reads cheap:** in AAA, kart select is where you fall for your kart, and here it is a thumbnail.
- **Change:**
  - Make the stage per card about 2.5× larger.
  - Use a gradient backdrop in the seat colour, a floor disc with a contact shadow and a rim light.
  - Rest at a 3/4 hero angle and turn slowly.
  - Collapse the empty cards to slim "Scan to join" slots. Coordinate the layout with ux-designer.
- **Impact 3 · Cost: none (menu) · Effort S–M** · `src/render/showroom.ts`, plus the garage UI markup and CSS

### F15. HUD pieces sit on top of the action
- **Seen:**
  - Every in-race capture: the "Click or press any key for sound" pill sits on the kart and vanishing point. This
    may only happen in the capture, but it is the most valuable pixel area.
  - The empty item slot is a heavy opaque navy square.
  - The 1p minimap panel is opaque and about 20% of the frame width.
  - `CPU1` appears twice (name tag and standings pill).
- **Change:**
  - Dock the sound pill in the bottom bar.
  - Show the empty item slot as a 40%-opacity outline.
  - Give the minimap a translucent fill.
  - Defer the rest to the UI audit.
- **Impact 2 · Cost: none · Effort S** · `src/render/hud.ts`

## 4. Suggested order

1. **The no-cost pass:** F1, F2, F3, F8, F10. These are numbers and shader lines in existing passes, they fix the
   worst frames (Gearworks, Snowglobe), and they make Low look better too.
2. **Surfaces and grounding:** F4, F7, F9.
3. **Shape and life:** F5, F6, F11, F12.
4. **Polish:** F13, F14, F15.

Measure each PR with the M2 method (UHD 770, 4p and 6p, vsync and uncapped). Only F6 (wet streaks), F7 (optional
shadow map) and F12 (full density) should be High-only.

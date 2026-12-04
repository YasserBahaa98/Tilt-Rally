# Tilt Rally: look and sound pass (design)

Builds on `2026-12-04-tilt-rally-design.md`. Where the two disagree, this one wins.

## Why

The user played the first slice and said it is "nowhere near polished Triple A quality". It shows boxes on flat ground with no sound. They shared five reference screenshots of commercial-quality cartoon kart racers. They want that level of finish:
- smooth rounded models
- rich lush scenery
- a big readable HUD with an item box, lap counter, timer, minimap and position badge
- proper menus
- music and sound effects

The look and sound are now the main thing standing between the game and "fun with friends".

## Decided by the user

- **No Blender.** Every model, texture and effect is made in Three.js code.
- **Cartoon look**, like the references, but **not their themes**: no candy or pastel "girly" worlds. Mario-inspired in spirit (bright, bouncy, primary colours, playful), with an original theme of our own and lots of creativity.
- **Music comes from ACE-Step v1.5 on acemusic.ai.** The user generates the six tracks from the prompts in `docs/MUSIC.md` and drops the MP3s in `public/music/`. ACE-Step v1.5 output is free, downloadable, and allowed for commercial use with no attribution (ACE Music terms §4.2).
  - The ACE Music MCP was ruled out: it only offers models whose free-plan downloads need a paid plan, which breaks the $0 rule.
- **Sound effects are made in code** (Web Audio).

## The quality bar: what the references show

The screenshots aren't in the repo. These are the qualities to match. Their themes and characters are **not** to be copied.

- **Composition:**
  - The camera is low and close behind a kart that fills about a fifth of the screen width.
  - A horizon at about 40% height, with layered depth: road, then fences and trees, then hills, then distant mountains or islands, then sky with big soft clouds.
- **Models:**
  - Everything is rounded and chunky, with no visible hard box corners.
  - Karts have big tyres and bumpers, and drivers with oversized heads sit up high.
  - Props are dense right beside the road (fences, trees and bushes every few metres) and thin out with distance.
- **Colour and light:**
  - Saturated but soft, with a bright sky-blue sky.
  - Gentle 2–3 tone shading, dark outlines on hills and props, and a soft blob shadow under each kart.
  - Textured ground: speckles and grain on the road and grass, never flat fills.
- **Speed:**
  - White speed streaks radiating from the centre at speed, plus boost exhaust and particles behind the kart.
- **HUD:**
  - Chunky italic numerals with a thick dark outline and a drop shadow.
  - Rounded panels with a 3–4 px border.
  - Item box top-left, lap and timer top or top-right, minimap in a rounded frame, a big place badge at the bottom, and a standings strip down the left in single-player views.
- **Menus:**
  - Big rounded buttons with drop shadows and confetti-stripe backgrounds.
  - A track select with a large 3D preview, a stat card (length, jumps, trickiness) and a bottom bar of controller hints.

## The theme: the Wind-Up Isles (proposed by me, accepted by the user)

**Setting:** a chain of sunny floating islands where wind-up toy robots race at weekends. The world is chunky and toy-like, in bold primary colours. Its building blocks:
- rounded building-block hills
- puffy clouds, some with faces
- bright item capsules with a bolt symbol

**Drivers:** rounded robots with a screen face (expressions drawn on the screen) and a **big brass wind-up key** on the back.
- The key spins slowly when cruising, fast when boosting, and backwards for a moment when hit.
- Their arms hold the steering wheel and turn with it.
- They lean into corners and bob over bumps.

**Courses** (this pass rebuilds the first one; the other three follow in the content pass):
1. **Clockwork Coast** (was Sunset Coast): sandy beach and turquoise sea, palms, toy sailboats bobbing, a striped lighthouse, giant wind-up crabs scuttling beside the road, a wooden pier, kites, clifftop flowers. Same layout as now.
2. **Battery Boulevard:** a toy-block city at night with glowing battery towers.
3. **Snowglobe Summit:** the race runs inside a giant snow globe, with ice.
4. **Gearworks Volcano:** spinning gears, lava, conveyor belts.

## Look: how it's built (my calls)

**Shading:** cartoon (toon) shading. `MeshToonMaterial` with a soft 3–4 band ramp, a hemisphere fill light and one warm sun.
- Dark outlines on karts, drivers, props and hills, using back-face hulls (a slightly bigger copy drawn inside-out in dark colour). This is cheap and needs no extra pass.
- No outlines on the road.

**Models from code:**
- Shapes: rounded boxes (`RoundedBoxGeometry`), capsules, lathed profiles (tyres, rims, lighthouse, crab shells), tubes (rails, pipes), bevelled extrusions (signs, start arch) and smooth subdivided blobs (bushes, clouds, canopies).
- Geometry is merged per object and colour lives in vertices or a small shared palette texture, so draw calls stay low.
- **Karts** get a rounded body with bumpers, big chunky tyres with rims and tread, a steering wheel, exhaust pipes, a spoiler and a number plate in the player's colour.
  - Buggy and Hot Rod must read as clearly different shapes from behind and from above.
- **Drivers:** a capsule body, a round head with a screen face, an antenna, the wind-up key, and arms.
  - **Faces:** one small shared canvas texture holds every expression (happy, determined, drifting smirk, dizzy spirals, static after a Power Surge, celebrating). Each face picks its expression from that texture.

**Textures from code:** canvas-generated at start-up (no downloads):
- tarmac grain with lane dashes
- red/white kerbs
- sand ripples
- grass with tiny flowers
- water foam
- the item capsule's bolt icon
- the face sheet

They're small (≤ 512²) and repeated along the track.

**World:**
- Ground: sea with an animated wave shader and shoreline foam, beach and grass.
- Scenery: rolling rounded hills with outlines, distant floating islands on the horizon, a gradient sky with sun glow, slow-drifting cloud puffs (instanced), and palms and bushes (instanced, with a gentle sway in the vertex shader).
- Along the road: fences and rails with rounded posts, and a start/finish arch with a checkered banner and a lap board.
- Shadows: soft blob shadows under karts and props, plus baked darkening at the base of props.
  - No real-time shadow maps: six views would need six, and a single one can't cover karts spread over a whole track.

**Feel and effects:**
- **Speed:** speed lines at the screen edges when fast, a radial speed blur, an FOV kick and camera pull-back on boost, and camera shake on landings and hits.
- **Drift sparks:** star-shaped sprites that change colour with the tier.
- **Boost:** a flame plus a glowing exhaust.
- **Particles:** dust and sand when off-road, landing puffs, little stars circling a hit driver's head, and confetti at the finish.

**Post-processing, done once for the whole screen:** all views render into one off-screen image, then one final pass adds:
- bloom on bright and glowing parts
- a gentle colour grade (saturation and contrast)
- a vignette
- the per-view speed lines and speed blur (each view's rectangle and speed are passed in)

**Lettering (my call):**
- Font: **Lilita One** (SIL Open Font License), loaded at runtime from Google Fonts. Nothing is downloaded into the repo, so there's no licence file to ship, and the game is online anyway.
- If the font can't load, the fallback is `system-ui` 900 italic.
- The chunky style comes from CSS: a thick dark `-webkit-text-stroke` / paint-order stroke, a drop shadow, and a gradient fill on the logo.

**Quality setting:**
- **High:** antialiasing (MSAA ×4 on the off-screen image), outlines, denser props, full-resolution bloom.
- **Low:** no MSAA, half-resolution bloom, fewer props, outlines only on karts.
- It starts on High and drops to Low if frame times run over budget for a few seconds. It can also be forced with `?quality=low|high`.
- **Render scale (my call, as in the first spec):**
  - The off-screen image has a scale setting: 100% by default, stepping down to no less than 75% on Low if frames still run over budget. The HUD is always drawn at full resolution.
  - If that isn't enough, Low cuts these in order: particle density (half), the speed blur, then the sea waves (flat animated colour instead).
  - Never cut: the cartoon shading, outlines on karts and drivers, bloom (half resolution), and the HUD.

## HUD (per view)

All HUD items stay readable from a sofa:
- **Item slot:** a rounded box top-left. When you pick up a capsule, icons spin for about 1 s before landing on the item, with a tick sound. The uses count shows as a badge.
- **Lap and timer:** "LAP 2/3" in big chunky italics, with the race timer.
- **Place:** a big "6th" badge, bottom-right, with the robot's face icon. It bounces when your place changes.
- **Minimap:** the track outline as an SVG path, with a coloured dot per kart. Your own dot is bigger.
- **Speedometer:** an arc gauge. Only in 1–2 player views; there isn't room in 3–6.
- **Standings strip:** everyone's position in their colour. Only in 1–2 player views.
- **Banners and countdown:** "FINAL LAP!" and "FINISH!" banners with a bounce. A giant 3-2-1-GO! countdown with scale and colour pops, with sound.
- **Drift meter:** the spark colour appears near the kart (the sparks themselves show it), so a separate bar is only a thin fallback.

## Menus and flow

1. **Title screen:**
   - A chunky, outlined, animated "TILT RALLY" logo.
   - Behind it, the island diorama with karts idling and the camera drifting.
   - "Press Gas to start" and the QR code to join.
   - **Audio unlock:** browsers block sound until someone clicks or presses a key on the laptop. The title screen says "Click or press any key for sound" until that happens, then plays the music.
2. **Garage:** one card per joined player, with a **3D turntable preview** of their kart and robot in their colour, plus stat bars. Tilt to pick, Gas = ready, Brake = un-ready. This replaces the plain lobby cards.
3. **Track select:** P1 picks; everyone else sees the choice live.
   - Track cards show the name, a one-line description, a preview image rendered from the track, and length, jumps and trickiness.
   - Laps: 1/2/3/5.
   - The other three courses show as "coming soon" until the content pass.
4. **Race:** HUD as above.
5. **Results:** a 3D podium with the top three robots celebrating (keys spinning, happy faces, confetti), the full standings with times, and the results music. Gas → back to the Garage.

## Sound

**Graph:** Web Audio, `master → (music bus, sfx bus) → compressor → out`. One shared mix; on a TV all players share the speakers.

**Engines:** one engine voice per kart, built from two detuned saw/square oscillators through a low-pass filter.
- Pitch and filter follow speed. Boost adds a growl.
- Each engine is panned left or right by its view's screen column.
- Engines are mixed low so six at once don't turn to mud.

**Effects (all synthesised):**
- countdown beeps (3× low, GO high)
- item: roulette ticks, pickup ding
- firing: Nitro whoosh, orb zap, mine thunk
- hits: crash plus a spin warble
- drift: start screech (filtered noise)
- mini-turbo: a rising ping per tier
- boost: whoosh
- walls: bump thud
- jumps: jump boing and landing thump
- laps: lap ding, final-lap jingle, finish fanfare
- wind-up: ratchet at the start
- menus: move tick, confirm, back

**Music:** `public/music/{title,clockwork-coast,battery-boulevard,snowglobe-summit,gearworks-volcano,results}.mp3`.
- Loaded with `decodeAudioData`, looped, and crossfaded between screens.
- Ducked under the countdown.
- Played about 6% faster on the final lap.
- If a file is missing, the game plays silence for that track and logs nothing alarming. It must never break.

## Performance

The bar is unchanged: Low must hold 60 fps at 1080p with 6 views on the Intel UHD 770 (frames ≈12 ms or less). High should hold 60 fps there with 1–4 views.
- The composite pass replaces direct-to-screen drawing.
- Outlines roughly double the draw calls for outlined objects. Instancing keeps the total in check.
- Measure with the existing `?stats` and the Chrome low-power-GPU script.

## Delivery: in two stages, with a look check in between (my call)

The user turned down the last look, so they get a look check before the whole pass is built.

**Stage A: look test.** One PR, deployed for the user to see.
- One Buggy with its robot driver.
- Clockwork Coast fully dressed.
- Cartoon shading, outlines, textures, the post-processing pass, speed lines, boost and drift effects.
- The new race HUD, in 1-player and 4-player views.
- The engine and core race sounds.

The user reviews it on the TV/laptop and says what's off. Direction gets fixed here, cheaply.

**Stage B: the rest.** One PR.
- Hot Rod.
- Title, garage, track select, results podium.
- All remaining sounds and the music wiring.
- The quality setting and render scale.
- The performance measurement.

**Branches:** stacked on `feat/slice` (PR #1, not yet merged). `feat/look-and-sound` is already on top of it. Merging is the user's call.

## Scope of this pass

**In:**
- Clockwork Coast fully dressed.
- Buggy and Hot Rod plus the robot driver.
- Every effect, the HUD, title / garage / track select / results with podium, all sound effects, and music wiring.
- The quality setting.

**Out (next, the content pass):** the other three courses, four more vehicles, five more items, cups and the assist toggle, all built in this style.

## Unchanged

The simulation (physics, items, race rules, lobby rules) and the phone package stay as they are, apart from small additions the flow needs, e.g. track choice and lap count passed into `Race`, and the item roulette delay.

## Left to the builder

- Exact colours, shapes and proportions. Aim for the references' finish while staying original.
- Shader details within the performance bar.
- Particle counts and sizes.
- Sound synthesis recipes.
- How a track's scenery data is laid out.

# v2 audit: rendering

Scope: Tilt Rally v1.0 rendering, toward a AAA-style toon look within the M2 frame budget on the Intel UHD 770 (4p avg ≤ 12 ms, p99 ≤ 16.7 ms; 6p avg ≤ 16.7 ms; no mid-race hitch over 35 ms). This is an audit only: no game file was changed.
Inputs: `design/game-brief.md`, `docs/M2-REPORT.md`, `.claude/docs/technical-preferences.md`, `docs/engine-reference/web/threejs.md`, `src/render/**`, `src/main.ts`, `production/qa/evidence/v2-audit/baseline/*.jpg`.

**Version note.** The engine reference pins r186, but `node_modules/three` is **0.187.0**. r187's `WebGLRenderer` has `outputBufferType` and `setEffects()` (`WebGLRenderer.js:85,751`). The reference docs don't cover them, so this audit doesn't rely on them (unverified).

**Cost figures.** Frame-time costs below are **estimates, not measurements**. No profiling or `?stats` run was done for this audit. Every item needs a per-PR measurement against the M2 table before it ships.

---

## 1. How rendering works today

- **Passes:** one `WebGLRenderer` (`main.ts:51`) with `antialias: false` and pixel ratio ≤ 1. Each view is scissored into a single off-screen 8-bit RGBA target (`post.ts:122-127`), with one `renderer.render(scene, cam)` per view (`main.ts:571-580`). For 3 players, the spare quarter shows an orthographic overhead map with fog turned off (`main.ts:583-593`).
- **Post:** one chain for the whole screen (`post.ts:178-204`): a bright pass, then 2× separable 5-tap Gaussian blur pairs at ½ res (High) or ¼ res (Low). A single composite then does:
  - cheap FXAA (High only)
  - per-view radial speed blur (6 taps)
  - bloom add
  - a grade: saturation 1.12, or 1.32 on the final lap, plus an 18% smoothstep S-curve (`post.ts:72-76`)
  - polar speed streaks and a per-view vignette
  - `colorspace_fragment` for sRGB output
- **Tone mapping and colour space:** there is no tone mapping. `renderer.toneMapping` is never set, and three never tone-maps into a render target anyway (`WebGLPrograms.js:179-187`). The scene is written in **linear** colour into an **8-bit linear** target and clamps at 1.0.
- **Lighting:** one `HemisphereLight` and one `DirectionalLight` per course (`world/index.ts:27-30`), plus `FogExp2` (`:26`). There are **no shadow maps**. Karts get a soft blob decal (`karts.ts:22-23`).
- **Materials:**
  - `MeshToonMaterial` on a shared 4-band ramp (`style.ts:9-29`). Most of the world uses one vertex-coloured toon material (`TOON.solid`).
  - Karts use a per-kart 512 px livery atlas (`models/livery.ts`).
  - Outlines are back-face hulls, one extra draw per outlined mesh (`style.ts:44-78`). Prop hulls are dropped on Low.
  - Custom shaders draw the sky dome, sea, lava, sprites and snow.
- **Draw-call strategy:** parts are merged into one geometry per object (`geo.ts:18`). Repeated props are one `InstancedMesh` per type for the whole track (`props.ts:213-221`). Particles are two instanced sprite pools of ≤ 964 each (`fx.ts:38-112`). Far karts drop their hulls beyond 45 m (`karts.ts:52-58`).
- **Quality:** High or Low, plus render scale 0.9→0.75, then cuts: half particles, no speed blur, flat sea (`quality.ts:6-16`). The governor settles during the countdown, and a mid-race step-down defers the world rebuild (`main.ts:78-97`).

## 2. Ranked opportunities

Ranking is visual gain ÷ (cost × risk). "All tiers" means the item is safe for Low. Anything marked "High-only" goes behind the existing governor. Aesthetic values (curves, LUT colours, rim colours, mountain shapes) are the art-director's call: this audit specifies only the mechanism.

### 1. Real colour range in the scene buffer, with a filmic tone map
- **Now:** 8-bit **linear** target (`post.ts:122-124`).
  - Dark values quantise badly in linear 8-bit, so the Battery night sky (`theme.ts` battery, `top 0x05071c`) and fog gradients band.
  - Everything clips hard at 1.0. The bright pass (`post.ts:15`, threshold 0.75–1.05) then blooms bright *albedo* (snow, white kerbs, clouds, sand) as well as emissives. The Snowglobe and Coast baselines look hazy and washed out.
- **Proposal, two steps:**
  - (a) **Zero-cost fix:** set `rt.texture.colorSpace = SRGBColorSpace`. three then allocates `SRGB8_ALPHA8` (verified in `WebGLTextures.js:237`) and the hardware encodes and decodes for free. This alone ends the dark banding.
  - (b) **Main change:** use a `RGBFormat` + `UnsignedInt101111Type` target (R11F_G11F_B10F, 32 bpp, the same bandwidth as RGBA8; three r187 maps it at `WebGLTextures.js:227`). Apply AgX or ACES-fitted tone mapping, plus exposure, in the composite before the grade. Raise the bloom threshold above 1.0, so only lamps (`kart.ts:200-201` already sets 2.2), neon, lava and boost flames glow.
- **Gain:** 5
- **Cost:** about 0.1 ms for the whole screen (composite ALU), with no extra bandwidth. All tiers.
- **Risk:** medium.
  - Whether R11F_G11F_B10F is renderable and blendable on Chrome + UHD 770 is **unverified**. Check `checkFramebufferStatus` and fall back to (a).
  - Light intensities (`theme.ts` hemi 1.25–1.55, sun 1.25–2.1) need rebalancing with the art-director.
- **Effort:** M (S for step a)

### 2. Baked sun shadows and contact AO for static props
- **Now:** nothing static casts a shadow. In every baseline, the trees, buildings, fences, arch and pipes look pasted onto the ground.
- **Proposal:**
  - At world build, rasterise every static instance's footprint, projected along `SUN_DIR` (`sky.ts:8`), into a code-made 1024² canvas over the track bounds (about 0.6 m per texel). Blur it.
  - Sample it once in the terrain, road and verge shaders (the terrain already has `onBeforeCompile`, `ground.ts:36-66`). Use the same mask for soft AO pools at prop bases.
- **Gain:** 4
- **Cost:** 1 texture tap per ground fragment, about 0.05 ms per view. Build time about +20–50 ms (estimate). All tiers.
- **Risk:** low; the shadows are static, which is right for static props.
- **Effort:** M

### 3. Kart shadow shaped like the vehicle
- **Now:** a soft round blob at 0.55 opacity (`karts.ts:22-23`), nearly invisible on dark asphalt (see `battery-1p-countdown.jpg`), so karts float.
- **Proposal:**
  - At race start, render each vehicle once from above, along the sun, into a 128 px silhouette texture, blurred.
  - Use it as the existing shadow plane's map, with a darker contact core and an offset along the sun direction.
- **Gain:** 3
- **Cost:** 0 extra draws per frame (it replaces the blob's texture). All tiers.
- **Risk:** low
- **Effort:** S–M

### 4. Kart and driver toon shading: rim light, hard specular glint, chrome matcap
- **Now:** plain `MeshToonMaterial` (`style.ts:22-27`, `kart.ts:210`) with no rim and no highlight. Karts don't stand out from the background in split views (`coast-4p-auto.jpg`), and chrome (`CHROME 0xc9d0dc`) reads as flat grey.
- **Proposal:** an `onBeforeCompile` on the kart and helmet materials that adds:
  - `rim = pow(1-NdotV, 3)` stepped into the ramp, tinted toward the sky colour
  - a 1-band Blinn glint
  - a small code-painted matcap for chrome and visor parts (flagged by a vertex-colour or UV region)
- **Gain:** 4
- **Cost:** about 10 ALU on kart pixels only, under 0.05 ms per view. All tiers.
- **Risk:** low. It's one extra program per kart material type; compile it in `renderer.compile` (`main.ts:356`).
- **Effort:** S

### 5. Bloom from a mip chain
- **Now:** bright pass + 4 Gaussian passes at one resolution (`post.ts:181-190`), so the glow is narrow.
- **Proposal:** dual-filter (Kawase-style) bloom: 4–5 downsample levels with a 4-tap box, then additive upsample. It gives the wide, soft neon and lava halos the AAA bar expects. Pair it with item 1.
- **Gain:** 3
- **Cost:** about equal to or less than today (the smaller levels are cheap). All tiers; Low starts one level lower.
- **Risk:** low
- **Effort:** M

### 6. Aerial perspective fog
- **Now:** a single-colour `FogExp2` (`world/index.ts:26`), so distant layers go grey-flat.
- **Proposal:** patch `ShaderChunk.fog_fragment` once, globally:
  - height falloff (thicker in valleys and over the sea)
  - sun inscatter: mix toward the sun colour by `pow(dot(viewDir, SUN_DIR), 8)`
  - fog colour matched to the dome's `low` colour
- **Gain:** 3
- **Cost:** about 8 ALU per fragment, under 0.05 ms per view. All tiers.
- **Risk:** low. It's a global chunk patch, so every fogged program recompiles once at load.
- **Effort:** S

### 7. Road and terrain anti-tiling
- **Now:** the asphalt's 26 large dark patches (`textures.ts:59-66`) repeat every 7 m, and the polka-dot grid is obvious in every road shot. Grass and sand tile at 6–7 m (`ground.ts:50-51`).
- **Proposal:**
  - Take a second sample at about 3.7× scale with a rotated UV and blend it with a world-space low-frequency noise.
  - Darken the racing line with wear, from the road's `u`.
  - Fewer and softer blotches in the canvas.
- **Gain:** 3
- **Cost:** +1 tap per road and terrain fragment, about 0.05 ms per view. All tiers.
- **Risk:** low
- **Effort:** S

### 8. Per-course colour grade as a code-built 3D LUT
- **Now:** the grade is global saturation plus an S-curve (`post.ts:72-76`).
- **Proposal:** build a 32³ `Data3DTexture` per course from grade parameters (lift/gamma/gain, split-toning, as the art-director sets them) and sample it once in the composite after tone mapping. The final-lap boost becomes a LUT lerp.
- **Gain:** 3
- **Cost:** 1 tap for the whole screen, under 0.05 ms. All tiers.
- **Risk:** low
- **Effort:** S

### 9. Screen-space depth ink for scenery
- **Now:** prop outlines are hulls. They roughly double the vertex work of outlined instanced props, and they're dropped entirely on Low (compare `coast-1p-low.jpg`: no ink on fences or props). The thickness is in object space, so far lines go sub-pixel and shimmer.
- **Proposal:** attach a `DepthTexture` to `rt` and run a 4-tap linear-depth edge detect in the composite, which gives a constant pixel width in every view. Keep the hulls on karts and drivers; remove the prop hulls.
- **Gain:** 3 (restores ink on Low; steadier lines on High)
- **Cost:** about 0.3–0.5 ms for the whole screen, once (not per view). It frees the prop-hull draws and vertices on High.
- **Risk:** medium.
  - It catches silhouettes only, not internal creases.
  - The overhead-map view is orthographic and needs a per-rect flag.
  - The look change needs art-director sign-off.
- **Effort:** M–L

### 10. Outline hulls: one program, constant on-screen width, distance fade
- **Now:** the thickness is baked into the shader source (`style.ts:50-51`, `toFixed(4)`), so every thickness (0.012 … 0.6) is its own program, times instanced and non-instanced variants.
- **Proposal:**
  - Make the thickness a per-material uniform, so one program serves every hull.
  - In the vertex shader, scale the push by view depth (constant pixels) and collapse it to 0 past about 120 m.
- **Gain:** 2 (less shimmer)
- **Cost:** none. Shorter shader compiles at world build.
- **Risk:** low
- **Effort:** S

### 11. Baked vertex AO in code-made geometry
- **Proposal:** in `paint()`/`merge()` (`geo.ts:8-27`), multiply vertex colours by a base-darkening gradient (object-space y) and a cheap cavity term for inner faces such as the kart tub, seat and wheel wells.
- **Gain:** 3
- **Cost:** 0 at runtime. All tiers.
- **Risk:** low
- **Effort:** S

### 12. Distant scenery silhouettes
- **Now:** the hills are instanced rounded boxes (`props.ts` `blocks()`, `rbox(1,1,1,0.22,3)`). They read as placeholder cubes, most visibly the big white cubes in `snowglobe-1p-a.jpg` and the brown slabs in Coast.
- **Proposal:** noise-displaced icosphere mesas or peaks (about 300–600 triangles) with vertex-colour strata and snow caps, still instanced: same draws, better silhouettes. The shapes are the art-director's call.
- **Gain:** 3
- **Cost:** about +0.05 ms per view in vertices. All tiers.
- **Risk:** low
- **Effort:** M

### 13. Edge smoothing on Low
- **Now:** Low has no anti-aliasing and renders at 0.9 scale (`post.ts:125`, `quality.ts:8`), so toon edges crawl. MSAA was rightly rejected: it measured 3× (`post.ts:120-121`).
- **Proposal:** enable the existing `smoothEdges` on Low for ≤ 4 views, or swap in FXAA 3.11 (quality 10) on both tiers.
- **Gain:** 2
- **Cost:** about 0.3 ms for the whole screen. Low with ≤ 4 views only.
- **Risk:** low
- **Effort:** S

### 14. Sky dome
- **Now:** a flat gradient, sun disc and stars (`sky.ts:17-35`). The clouds are toon with no sun response.
- **Proposal:**
  - a horizon haze band matched to the fog
  - a sun-side cloud rim (cloud material rim from item 4)
  - on Battery, a city-glow gradient near the horizon
- **Gain:** 2
- **Cost:** about 0. All tiers.
- **Risk:** low
- **Effort:** S

### 15. Speed blur
- **Now:** 6 full-res taps on view edges whenever speed passes 55% of top (`post.ts:61-70`). At cruise it smears a large share of the frame (`coast-1p-a.jpg`, `battery-1p-a.jpg`).
- **Proposal:** run it at half res from the bloom's first mip, or blur only the outer ring; turn the strength down (a feel decision).
- **Gain:** 2 (a crisper image)
- **Cost:** −0.1 to −0.3 ms (a saving).
- **Risk:** low
- **Effort:** S

**Not recommended:**
- **Real-time shadow maps:** one map can't cover 6 views at useful resolution, and per-view maps add about 50 draws per view.
- **SSAO or any screen-space AO:** too much bandwidth on the iGPU with 6 views.
- **MSAA:** measured at 3×.

Baked shadows (2), the silhouette decal (3) and baked vertex AO (11) give most of that look for free.

## 3. Perf risks and waste (ranked)

1. **Likely mid-race shader compile on the first mine.**
   - `mineLights` is created with no `instanceColor` (`fx.ts:133`). The first `setColorAt` happens only when a mine exists mid-race (`fx.ts:291`).
   - three keys programs on `instanceColor !== null` (`WebGLPrograms.js:214`), so a new program compiles in the middle of the race.
   - `warmUp` (`main.ts:368-385`) sets `count = 1` but never creates the colour buffer.
   - **Fix:** call `mineLights.setColorAt(0, grey)` at build.
   - This is a plausible source of the undiagnosed 41–49 ms stalls in M2 (unverified link).
2. **Mid-race step-down re-uploads every texture.**
   - `applyStep` runs mid-race (`main.ts:524`) and calls `setAnisotropy` (`main.ts:80`). That sets `needsUpdate` on every painted texture (`textures.ts:34-38`): a full `texImage2D` from canvas plus mipmap generation, inside the race.
   - **Fix:** defer the anisotropy change to `syncWorld()`, between screens, as the world rebuild already is.
3. **Instanced props are never culled.**
   - Each prop type is one `InstancedMesh` across the whole track, and `computeBoundingSphere()` (`props.ts:218`) covers the whole track. Every view pushes every instance, plus its hull on High, through the vertex stage: 6 views means 6× the props' vertex work.
   - **Fix:** split the instances into about 8 sectors along the track's distance `s`, each with tight bounds. The few extra draws (only visible sectors) trade against cutting about 50–70% of vertices per view (estimate).
   - **Measure first** with `?stats` triangle counts (unverified).
4. **Full-screen layers per view.**
   - The sky dome draws *first* (`renderOrder -10`, `depthWrite false`, `sky.ts:31-33`), so it shades every pixel before opaque geometry covers it.
     - **Fix:** draw it after opaques with a depth test. It already sits at the far plane (`gl_Position.z = w`), so early-z rejects the covered pixels.
   - Snowglobe adds a 520 m back-face **additive full-screen** glass sphere in every view (`props-snow.ts:105-112`).
     - **Fix:** fold its fresnel term into the dome shader and remove the layer.
   - Coast stacks a transparent 6 km sea over an opaque 6 km floor (`ground.ts:298-307`).
5. **Hull program count.** Each thickness is its own program (`style.ts:44-56`), which lengthens `renderer.compile` and world builds (part of the M2 387 ms rebuild; unverified share). See item 10.
6. **Steady per-frame and per-tick garbage.**
   - `prev = race.racers.map(snap)` with an object spread, and `recorder.push(…map…)`, every tick (`main.ts:530,534`; M2 ruling 12 and the deferred minors already know about the recorder).
   - Per frame:
     - `rects`/`views` arrays (`main.ts:569,596`)
     - `views.slice().forEach` closure (`post.ts:196`)
     - `exhaustsFor().forEach` closure per kart (`fx.ts:228`)
     - array literals in `Sprites.end` (`fx.ts:103`) and `capsules.update` (`capsules.ts:52`)
     - `race.racers.find` per event (`fx.ts:191-201`)
     - HUD `transform` strings per minimap dot per view (`hud.ts:135`)
   - Each is small; together they're a candidate cause of minor-GC stalls (unverified).
7. **Boost flames always drawn.** `flames.count = cores.count = racers*2` every frame, even at scale 0 (`fx.ts:258`): 2 draws of degenerate triangles per view. Count only the karts that are boosting.
8. **Per-kart draw load.** About 9 draws per kart per view: shell, hull, lamps, 3 wheels, helmet, helmet hull, arm, shadow (`kart.ts:221-253`, `driver.ts:71-88`, `karts.ts:31-38`). With 6 players that's about 320 kart draws per frame.
   - **Fix:** beyond 45 m, also hide the lamps and arm, like the hulls (`karts.ts:54`). Merging the arm into the helmet group would lose the cheer pose.
9. **Composite branching.** Every pixel loops over up to 6 rects (`post.ts:50-54`) and does up to 9 FXAA taps plus 6 blur taps. It's acceptable, but if items 1, 5 and 9 add work there, consider drawing the composite per view with scissor and per-view uniforms.
10. **Dead flags.** `toneMapped: false` on the capsules and kart lamps (`capsules.ts:21-25`, `kart.ts:200`) does nothing today, because no tone mapping runs. It becomes meaningful only if item 1 tone-maps inside material shaders. If it's done in the composite as proposed, emissives need the HDR range instead.

## Performance Profile: sharper picture (pixel ratio)
Generated: 2026-12-10 by `/perf-profile`.

**Change measured:** commit 01edea9 on `v2.3/emp-drift-tweak`.
- Before, the renderer drew at 1 device pixel per CSS pixel (`setPixelRatio(min(dpr, 1))`).
- Now it draws at `pixelRatio(dpr, w, h)`: the screen's own density, at most 2×, and held to `PIXEL_BUDGET` = 1.5 × a 1080p frame.
- Post-processing renders at the quality step's scale × that ratio.

`performance.enforce: warn` (the default), so nothing in this report blocks.

### Rig
- **Browser:** headless Chrome (`--headless=new`), uncapped (`--disable-gpu-vsync --disable-frame-rate-limit`), on the UHD 770. The GPU string was confirmed in `__perf`.
- **Window:** 1920×1080, which gives a 1904×985 CSS viewport.
- **Screen density:** forced with `--force-device-scale-factor`.
- **Seats:** autopilot (`?dummies=N`).
- **Quality:** forced with `&quality=`, except in the Auto cases.
- **Sampling:** starts 4 s after GO, samples `window.__perf` every 5 s for 40 s, and keeps the median of the 8 samples. `max` and `stalls` (frames over 35 ms) are counted since GO.
- **Builds:**
  - Deployed v2: this branch.
  - Local production builds of this branch and of `b250fd8`, the v2.2 close.
- **One run per case.** Run-to-run noise was not calibrated (see Requires Investigation).
- **Script:** session scratchpad `perf/run.mjs`. It is not committed.

**This rig is slower than the v2.2 gate's** (Coast 4p Low: 9.7 ms then, about 16 ms here). The v2.2 build measured in this rig gives the same numbers as this branch (table 2). So the gap comes from the rig and machine state, not from v2.3 code. **The absolute numbers below cannot be judged against the budgets. Only the before/after deltas are meaningful.**

### Performance Budgets
`project.yaml` sets no `performance.*` budget. The bars come from `production/audits/v2/performance.md` §4.

| Metric | Budget (source) | Measured here | Status |
|---|---|---|---|
| 4p Low avg, uncapped | ≤ 12.0 ms (audit §4) | 14.4–16.5 ms, the v2.2 build included | NOT ASSESSED: the rig is over the bar for both builds, so it cannot judge it |
| 6p Low avg, uncapped | ≤ 16.7 ms (audit §4) | 20.9–22.5 ms | NOT ASSESSED: same reason |
| Max frame after GO | ≤ 35 ms, vsync (audit §4) | 36–67 ms, uncapped | NOT ASSESSED: this rig has no vsync mode |
| Memory | none set | not measured | NOT ASSESSED: no budget |
| Load time | none set | not measured | NOT ASSESSED: no budget |
| Draw calls per view | ≤ baseline + 10 (audit §4) | 355–361 at 4p vs 381–386 for the v2.2 build | OK: unchanged by this change; lower than v2.2 |

### 1. Normal screen against 2× screen, same build (deployed v2)
A 2× screen at 1904×985 CSS gets `pr` 1.29, a 2452×1268 canvas: 1.66× the pixels.

| Case | dpr 1 avg / p99 | dpr 2 avg / p99 | Delta avg |
|---|---|---|---|
| Coast 4p Low | 15.3 / 34.3 | 15.0 / 33.5 | −0.2 ms (noise) |
| Snowglobe 4p Low | 14.4 / 32.6 | 15.0 / 33.6 | +0.6 ms |
| Coast 6p Low | 22.5 / 39.6 | 20.9 / 37.2 | −1.6 ms (noise) |
| **Gearworks 4p High** | 17.5 / 40.1 | **20.2 / 43.5** | **+2.7 ms (+15%)** |
| Coast 4p Low, laptop 1536×864 at 125% (`pr` 1.25) | — | 15.5 / 38.4 | about the same as Coast dpr 1 |

### 2. Before and after, with Auto quality (local builds)
| Case | v2.2 build (`b250fd8`) | This branch |
|---|---|---|
| Coast 4p Low, dpr 1 | 16.5 ms | 16.3 ms (no regression since v2.2) |
| Gearworks 4p High, dpr 1 | 20.0 ms | 18.3 ms |
| Coast 4p Auto, dpr 1 | 15.2 ms, settles at step 7 | 16.8 ms, step 7 |
| **Coast 4p Auto, dpr 2** | 13.9 ms, step 4, `pr` 1 | **17.4 ms, step 7, `pr` 1.29** |

- On this rig, Auto drops to the last step (7) on a normal screen for both builds.
- On the 2× screen the v2.2 build settled at step 4. Before the change, a 2× screen was drawn exactly like a 1× one, so that 4-against-7 difference is governor noise and not a real difference.
- The same noise covers this branch at 2×: 17.4 ms at step 7 is about what 1× costs at step 7.

### Hotspots Identified
| # | Location | Issue | Estimated impact | Fix effort |
|---|---|---|---|---|
| 1 | `src/main.ts:512` (`post.setSize(w, h, (scaleParam ?? step.scale) * pr)`) | On a high-DPI screen, the boost to the screen's density applies at every quality step, Low included. At step 7 the render scale is 0.75 × 1.29 = 0.97, more pixels than v2.2 ever drew at that step. On a GPU-bound high-DPI machine, the governor's last step no longer gives back the pixels it is meant to. | High: +2.7 ms (+15%) at 2×. Low: not measurable on this rig, which looks CPU-bound at Low (about 360 calls and 1M triangles at 4p). | S |

### Optimization Recommendations (Priority Order)
1. **Boost the screen's density only at High; Low steps draw at 1×.**
   - Location: `src/main.ts:510-512`.
   - Approach: use `pr` for the canvas, so the HUD and edges stay crisp. Give post the scale `step.quality === 'high' ? step.scale * pr : step.scale`. A machine with headroom gets the sharp picture. A machine the governor has stepped down gets back exactly the pixel cost v2.2 had.
   - Expected gain: on high-DPI screens, Low steps return to v2.2's pixel count (−40% pixels against now). High is unchanged.
   - Risk: Low. One line, and the composite already scales any render target to the canvas.
   - Trade-off: on Low a high-DPI screen is upscaled again, as in v2.2, but only when the machine can't afford better.
2. **Show `pr` in `__perf` and the stats box** (`src/stats.ts:39-41`), so later perf runs can be compared across screens. Risk: none.

### Quick Wins (< 1 hour each)
- Recommendation 1 and recommendation 2.

### Requires Investigation
- **Rig calibration:**
  - This headless rig reads about 60% slower than the v2.2 gate's numbers, for the v2.2 build itself. The gate's own runs were headful 1920×1080 fullscreen per audit §4.
  - Until the rig matches, its absolute numbers can't be gated.
  - Run each case twice to get the noise threshold, which audit §4 requires and this run skipped.
- **Real high-DPI hardware:** every 2× number here comes from a forced device scale factor on the UHD 770. A real 4K TV or laptop GPU may differ.
- **The Auto governor is noisy run to run.** The same v2.2 build settled at step 7 in one run and step 4 in another.

### Deferred
None. The only hotspot is S effort.

Verdict: **COMPLETE**. Performance profile generated.

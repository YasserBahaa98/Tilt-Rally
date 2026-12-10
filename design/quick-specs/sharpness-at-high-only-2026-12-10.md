# Quick Design Spec: Sharpness at High quality only

**Type**: Tweak
**System**: Render quality (Governor ladder, post-processing render scale)
**GDD Reference**: `design/game-brief.md`, build order item 3: "Costlier effects gated to High quality only". There is no GDD for render quality at `workflow: minimal`.
**Date**: 2026-12-10

## Change Summary

The pixel-density boost added for high-DPI screens (commit 01edea9) applies only at the High step. Low steps draw at their own scale of the CSS size, as in v2.2.

## Motivation

`/perf-profile` on 2026-12-10 (`production/polish/sharper-picture-report-2026-12-10.md`) measured the boost:
- It costs +2.7 ms (+15%) at High on a simulated 2× screen.
- It applies at every Governor step. At the last step (7) a 2× screen draws 0.75 × 1.29 = 0.97 of the canvas, more pixels than v2.2 drew there.

So on a GPU-bound high-DPI machine, the steps the Governor takes to save time no longer give the pixels back. The owner's complaint was fuzziness ("things look a bit fuzzy"). The fix should sharpen the picture where the machine can afford it, never at the price of frame rate.

## Design Delta

Currently `src/main.ts:512` reads:

> `post.setSize(w, h, (scaleParam ?? step.scale) * pr)`

This spec changes it to: the off-screen image is drawn at

- `step.scale × pr` when the step's quality is `high`;
- `step.scale` when the step's quality is `low`, which is v2.2's pixel count;
- `?scale=` (a dev override) as a share of CSS pixels with no `pr`, which is its v2.2 meaning.

The canvas itself keeps `pr` at every step, so the composite and HUD edges are drawn at the screen's density.

## New Rules / Values

- New pure function `renderScale(step: Step, pr: number, override: number | null): number` in `src/render/quality.ts`. It returns `override ?? (step.quality === 'high' ? step.scale * pr : step.scale)`.
- `main.ts` passes `renderScale(step, pr, scaleParam)` to `post.setSize`.
- No new states. `PIXEL_BUDGET` and `pixelRatio` are unchanged.

## Affected Systems

| System | Impact | Action Required |
|---|---|---|
| Governor (`quality.ts`) | Low steps on high-DPI screens give back 40% of pixels again | none: same ladder |
| Post (`post.ts`) | Gets a smaller scale on Low with high-DPI | none: it already scales any render target to the canvas |
| Dev `?scale=` | Back to v2.2 meaning (share of CSS pixels) | none |

## Acceptance Criteria

- [ ] `renderScale(STEPS[0], 1.29, null)` is 1.29. `renderScale(STEPS[7], 1.29, null)` is 0.75. `renderScale(any, 1.29, 0.6)` is 0.6. These are unit tests in `test/quality.test.ts`.
- [ ] In the browser with a 2× screen, `quality=high` draws the off-screen image at 1.29 × CSS size, and `quality=low` draws it at 0.9 × CSS size.
- [ ] No regression: on a 1× screen every step draws exactly as before (pr = 1).

## GDD Update Required?

No. This follows the brief's rule that costlier effects are gated to High.

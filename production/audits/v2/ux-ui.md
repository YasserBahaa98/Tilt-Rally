# v2 Audit: UX / UI (menus, HUD, screen flow)

Scope: Tilt Rally v1.0 (`54351f6`). Audit only, no game files changed. Evidence: `production/qa/evidence/v2-audit/baseline/`.
Sizes are computed from the CSS/JS at 1920x1080 unless stated (`--u` = 19.2 px; HUD base font = `min(view.h*0.042, view.w*0.03)`, `src/render/hud.ts:107`).

**Evidence gaps.** `04-course-select.jpg` shows the **garage countdown**, not course select. There are no baseline shots of course select, results/podium, cup standings, photo finish, settings, or 2p/3p/5-6p races, so findings on those screens come from the code only. Capture those shots, plus a 1366x657 laptop-window set, before any UI story closes.

## 1. Screen flow today

1. **Title** (`mountTitle`). Logo, karts idling, QR card and joined-player chips. Gas, click, Enter or Space goes to the garage. A "Click or press any key for sound" pill floats mid-screen until the laptop gets a click or key press.
2. **Garage** (`mountGarage`). Six seat cards in a 3x2 grid. Tilt picks a kart, Drift toggles assist, Gas readies, Brake un-readies. When everyone is ready, "Everyone's ready! 3-2-1" runs, then course select (`main.ts:507`).
3. **Course select** (`mountTracks`). Only the lowest connected seat can pick. Tilt browses (the 3D world rebuilds 350 ms after browsing stops), Item cycles laps, Gas races, Brake goes back. The Grand Cup is the fifth card.
4. **Race**. Hard cut to the countdown (3-2-1-GO, start-boost window), then the per-view HUD. FINAL LAP! and FINISH! banners. Thrill callouts appear in a small corner tag.
5. **Photo finish** (only for close finishes). The HUD hides and a "PHOTO FINISH / Replay" banner shows over a slow-motion side-on replay. It cannot be skipped except with Esc, which also skips results.
6. **Results** (`mountResults`). Podium with 3D karts, standings list, confetti. After 3 s a "Press Gas or click" prompt starts blinking. Quick race goes back to the garage. In a cup it goes to the next course (hard cut into the race), and after race 4 the final standings lead back to the garage.
7. **Escape hatch**: Esc in race, results or course select goes to the garage and cancels the cup (`main.ts:261`).

Every transition is an instant DOM unmount/mount (`go()`, `main.ts:155`). There are no fades, wipes or intro cameras anywhere.

## 2. Ranked findings

Impact: 1–5 for the sofa group. Perf: DOM/CSS cost **during races** (menus have frame budget to spare). Effort: S = under a day, M = 1–3 days, L = more.

**1. Thrill callouts are tiny corner text.**
- *What:* PERFECT START!, TRICK!, CLOSE ONE! and SLIPSTREAM (the brief's headline hooks), plus "Camera: X", all go into `.hud .tag`. That is 0.75em, letter-spaced, no outline, no animation, under the lap counter (`main.ts:329`, `hud.ts:171`, `index.html:190`). In 4p that is 17 px, in 6p 14 px, and on a 1366x657 laptop in 6p 10 px. In `battery-4p-auto.jpg`, SLIPSTREAM disappears into lit windows and CLOSE ONE! is barely legible. Snow (`snowglobe-*`) gives yellow-on-white.
- *Why not AAA:* the game's best moments get the weakest feedback. Big-studio kart racers stamp these near the kart with a pop and a colour per type. Today the only real signal is the phone sound.
- *Proposal:* move callouts to a centre-low "stamp" in each view, at 2–2.5em with the display outline. Use a per-type colour plus a small icon, and a 0.6 s scale-pop then fade (reuse `@keyframes bump`). Queue callouts so two in one frame don't overwrite each other. Keep the Camera note in the corner, since it is information rather than praise.
- *Impact 5 · Perf: negligible (one existing layer per view, transform/opacity only) · Effort S*

**2. Hard cuts between every screen expose the hitches.**
- *What:* `go()` destroys and mounts the DOM in one frame. Title, garage, course and race all cut instantly. Race start runs `renderer.compile` + `warmUp` (`main.ts:356`), and course browsing calls `setCourse` and rebuilds the world. These freezes land on screen as stalls.
- *Why not AAA:* transitions are the cheapest polish signal there is, and big-studio front-ends never show a raw cut or a frozen frame.
- *Proposal:* one full-screen wipe element: an angled stripe in the logo's speed-stripe gradient, transform-animated. The sequence is cover → do the work (mount, `setCourse`, compile, warm-up) → uncover. Add a 1.5 s course-intro title card ("Clockwork Coast · 3 laps") under the uncover, before the countdown. Use the same wipe into results.
- *Impact 4 · Perf: none in race (the element is removed after the uncover) · Effort M*

**3. Weak player identity in split screen.**
- *What:* each view's only seat marker is a 0.28em colour bar along the top: 6 px in 4p, 5 px in 6p, and almost invisible on the bottom row (`coast-4p-auto.jpg`). The name `.who` is seat-coloured text with no plate or outline. In the screenshots, CPU2 blue sits on blue sky, CPU1 red on Gearworks' red sky (`gearworks-1p-c.jpg`) and CPU3 green on grass. In 1p the name shows twice (label plus standings strip, `coast-1p-a.jpg`).
- *Why not AAA:* "which one is me?" has to be answerable in a glance from 3 m. Seat colour also carries the whole job, with no number or shape to back it up.
- *Proposal:* a solid seat-colour corner tab on each view holding "P1" in dark text (or white on the darker seats, see section 3). Thicken the top edge to about 0.5em. Add 2 px dark gutters between views. Drop the floating `.who` label. Hide the standings strip when there is 1 racer.
- *Impact 4 · Perf: static, free · Effort S*

**4. The results screen is a static list.**
- *What:* `mountResults` renders all rows at once. Times have no gaps to the leader. In a cup, "+N" and totals appear already summed, with no movement in the order. Gas is ignored for 3 s and then a blinking prompt appears (`screens.ts:173`, `main.ts:211`). There is no baseline screenshot.
- *Why not AAA:* results are the payoff beat for a mixed group. The reveal sequence (who won, by how much, the cup order shuffling) is where people cheer.
- *Proposal:* staggered row slide-ins from last to first, with the winner landing last and big. Show "+0.42" gaps. In a cup: count the points up, re-sort the rows with a FLIP animation, and add ▲/▼ arrows plus text for place changes. Replace the blinking prompt with a steady "Gas: Continue" key chip that fills over the 3 s lock, so the wait is visible.
- *Impact 4 · Perf: menu-time only · Effort M*

**5. Garage: empty seats dominate and the kart is the smallest thing on screen.**
- *What:* with one player, five dashed "Scan to join" cards fill 83 % of the grid (`02-garage.jpg`). In the joined card the turntable kart is about 80 px tall on a grey band, smaller than the stat bars. Stat labels are 17 px and bars 13 px tall, all in one colour (white for keyboard seats), with no comparison against the other karts. Kart changes rebuild every card with no animation (`screens.ts:89`). Risk: on a short laptop window, the 4 stat rows plus Ready may clip inside `overflow: hidden` cards. This is unverified; a 1366x657 shot is needed.
- *Why not AAA:* character/kart select is the showroom. It should make the kart the hero and make joining feel like an event.
- *Proposal:* an adaptive grid, sized to joined seats + 1. A single "join" card holds the QR, so the separate head QR goes. Make the turntable take about 55 % of the card height. Slide the kart in on change (left/right by direction), pop the card plus a sound on join, and make ready a stamp. Stat bars: thicker, segmented, with a ghost marker for the class average. Leave assist behaviour alone (it is frozen); only its pill's styling is in scope.
- *Impact 4 · Perf: menu-time only · Effort M*

**6. The sound-unlock pill sits over the races and gates the whole TV mix.**
- *What:* `.soundhint` is fixed at screen centre and blinks forever until a laptop click or key (`main.ts:114`). In every baseline race shot it sits on the kart and the split-screen seam. Joining by phone and starting with Gas never unlocks the audio, so a sofa session can run silent on the TV all night.
- *Why not AAA:* this kind of permission UI should never cover gameplay. The bigger risk is missing music and engines entirely.
- *Proposal:* show it only on the title and garage screens, as a key chip in the bottom hints bar ("Click: Sound on") and in the QR card. In a race show a small corner speaker-off icon. Unlock on the title's "click to start" (already a click), and say so on screen.
- *Impact 4 · Perf: removes an infinite animation from race · Effort S*

**7. Drift charge, the core skill, has a thin colour-only meter and costs layout every frame.**
- *What:* `.hud .drift` is a 0.45em bar whose `width` is rewritten every drift frame (`hud.ts:155`). That is layout plus paint per view, up to 6 views. The tier is shown only by colour (`TIER_COLORS`). The phone pings per tier, which is good, but the TV has no non-colour cue.
- *Why not AAA:* drift tiers are the brief's stated payoff. Big-studio games make tier-up a visible event.
- *Proposal:* three segmented pips that fill and pop on tier-up (count works without colour), and a short "MAX" stamp at tier 3. Drive the fill with `transform: scaleX()` instead of `width`.
- *Impact 4 · Perf: a net win (removes per-frame layout) · Effort S*

**8. The empty item slot reads as broken, and the roulette churns the DOM.**
- *What:* the empty slot is a dark square at 70 % opacity. It reads as a missing texture and vanishes on Battery Boulevard (`battery-4p-auto.jpg`, top-left). During the roulette, `innerHTML` swaps a fresh SVG every 4 ticks in every view (`hud.ts:113-114`), which is 15 SVG parses per second per view.
- *Proposal:* show the empty state as a solid slot with a faint "?" or dashed ring. For the roulette, pre-render all 8 icons once per view and toggle `hidden`, or use a CSS `steps()` strip. Add a short flash on the land plus the existing bump.
- *Impact 3 · Perf: a win · Effort S*

**9. No incoming-threat warning.**
- *What:* a homing drone has `Shot.target` (`sim/items.ts:64`), but the target's HUD shows nothing until the hit lands.
- *Why not AAA:* being hit without warning feels unfair, which the brief lists under Avoid. A warning icon is standard genre UX.
- *Proposal:* a pulsing chevron and drone icon at the bottom edge of the target's view, plus a phone cue (a new sound name in `phone.ts` `LAYOUT.sounds`, game-side only). This is feedback only, with no rule change; confirm with game-designer.
- *Impact 3 · Perf: one element per view, toggled · Effort S–M*

**10. The finish moment fizzles.**
- *What:* FINISH! shows at 3em for 4 s (`hud.ts:169`), and then the finished player's view carries on with no final-place stamp and no "waiting for P3, P5…" status.
- *Proposal:* a large final-place stamp ("2nd!" in place colour) with the driver portrait, the view desaturated or darkened, and a "Waiting for: P3 · P5" line so finished players know why they're waiting.
- *Impact 3 · Perf: negligible · Effort S*

**11. Photo finish framing and control.**
- *What:* there is only a text banner (`.photo`). The replay can't be skipped with Gas or a click, and Esc during it drops the results and cancels the cup (`main.ts:261, 388`).
- *Proposal:* animate letterbox bars in (2 divs, transform), show the finishing gap ("by 0.03 s") at the end, and let Gas or a click skip to results.
- *Impact 3 · Perf: none (the HUD is already hidden) · Effort S*

**12. The minimap is oversized in 1-2p and its dots are colour-only.**
- *What:* the 7.5em square is 340 px (31 % of the height) in 1p (`coast-1p-a.jpg`). The track fills a narrow strip of it. Other racers' dots differ only by colour; only "me" is larger.
- *Proposal:* cap it at about 20 % of the view height and fit the panel to the track's aspect ratio. Give your own dot a white ring and a slow pulse. Outline rivals' dots in dark ink as now, and consider small number glyphs at 1-2p.
- *Impact 2 · Perf: none · Effort S*

**13. Prompt glyphs and icons are inconsistent.**
- *What:* hint chips are all yellow (`.hints .key`), while the phone shows Item purple, Drift blue and Brake dark red (`phone.ts:12-15`). ⚙, 🏆, ◀ and ▶ render in system or emoji fonts, outside the Barlow system.
- *Proposal:* tint each chip with its `LAYOUT` button colour so the TV prompt matches what the thumb sees, and swap the glyphs for inline SVGs in the item-icon style (`hud.ts:20`).
- *Impact 2 · Perf: none · Effort S*

**14. HUD perf hygiene before adding any polish.**
- *What:* `bump()` forces a synchronous reflow with `void offsetWidth` (`hud.ts:44`). It fires on every place change, so it can run several times per frame in 6p at the start. `will-change` on 9 parts per view plus 36 minimap dots comes to roughly 90 compositor layers in 6p.
- *Proposal:* restart animations with `el.animate()` (no forced reflow). Promote layers only on parts that actually animate, and check this with the Chrome Layers panel on the UHD 770. Gate every finding above on the same 4p 12 ms budget.
- *Impact 2 (indirect) · Perf: a win · Effort S*

**15. Course select feedback (code only, no screenshot).**
- *What:* browsing rebuilds the 3D world 350 ms after a pause (`main.ts:207`), a visible hitch while choosing. Non-choosers' presses do nothing, silently. The lap chips are 1.8em circles. "Coming soon" cards stay in the tilt order as dimmed cards.
- *Proposal:* show each course's pre-rendered SVG map plus a colour wash while browsing, and swap the 3D world only on confirm, under the wipe from finding 2. If a non-chooser presses, flash "P1 is picking". Hide unopened courses.
- *Impact 2 · Perf: removes menu hitches · Effort M*

## 3. Accessibility quick checks

**Contrast of the seat colours** (`SLOT_COLORS`, from the remote-three package), against the ink plate `#1d1b2e`, approximate WCAG ratios:

| Seat | Colour | On ink plate | Notes |
|---|---|---|---|
| P1 | `#e63946` red | ~3.4:1 | Passes for large text only. Fails as small text. Near 1:1 on Gearworks' red sky. |
| P2 | `#2a9df4` blue | ~5.9:1 | Lost on Coast and Snowglobe sky when it has no plate. |
| P3 | `#2bb673` green | ~6.6:1 | Lost on grass when it has no plate. |
| P4 | `#f4b400` amber | ~9.3:1 | Close to place gold `#ffd84d` and the yellow UI accent. |
| P5 | `#9b5de5` purple | ~4.2:1 | Borderline for small text. |
| P6 | `#ff5fa2` pink | ~6.1:1 | |

- Any text drawn straight on the 3D scene with no plate (`.who`, `.tag`, `.lost`) has uncontrolled contrast. Text on a dark plate, or with the display outline, passes. Rule: every HUD string gets a plate or the 0.045em ink stroke.
- On a seat-colour plate (finding 3), use dark ink text for blue, green, amber and pink, and white for red and purple.

**Colour-only cues across the 6 seats**
- At-risk pairs: under deuteranopia/protanopia, **P1 red, P3 green and P4 amber** collapse toward olive/mustard and **P2 blue vs P5 purple** merge. Under protanopia **P1 red vs P6 pink** also drift together.
- Already backed by text: garage cards, results rows, standings strip, title chips (P-number), and karts (race numbers on the livery).
- Colour-only today: the view top bar (fixed by finding 3), rival minimap dots (finding 12), drift tier (finding 7) and the alternate route on maps (orange vs white; acceptable, since shape and position differ).
- Place colours (gold, silver, bronze) always come with "1st/2nd/3rd" text, so they are fine.

**Text size at TV distance.** Common 10-foot UI guidance puts the floor around 24–28 px at 1080p.
- Menus: hints bar 23 px and QR hint 25 px are at the floor. Garage stat labels (17 px), course card subtitles (17 px) and settings notes (20 px) fall **below** it.
- HUD 1p: everything is 45 px or larger. Fine, or oversized (finding 12).
- HUD 4p: name 25 px OK; **callouts 17 px fail**.
- HUD 6p at 1080p: **callouts 14 px and minimap dots 12 px fail**.
- 6p on a 1366x657 laptop window: base 14 px, callouts 10 px. That is the worst case and needs a screenshot.

**Other checks**
- Flashing: all blinks are 0.7 Hz, well under 3 Hz. Pass.
- No `prefers-reduced-motion` handling, and camera shake and FOV kick have no toggle. Suggest a "Screen shake" option in Settings.
- Keyboard: Settings is reachable only by mouse, or by Tab to an unstyled `<button>` with no focus ring. Add `:focus-visible` styling.
- Gamepad: out of scope per the brief.
- Subtitles: N/A (no dialogue).

## Recommended first batch
Findings 1, 3, 6, 7 and 14: all S effort, and together they fix the most visible gaps (callouts, identity, the sound pill, drift feedback) while lowering in-race DOM cost. Findings 2, 4 and 5 are the M-sized presentation pass after that.

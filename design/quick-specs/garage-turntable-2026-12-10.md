# Quick Design Spec: Garage hero turntable

**Type**: Tweak
**System**: Garage screen
**GDD Reference**: no GDD at `workflow: minimal`; `design/game-brief.md` ("Garage: pick one of six karts (turntable, stat bars)"); backlog C7 ("a hero turntable instead of 80 px karts on empty cards")
**Date**: 2026-12-10

## Change Summary

Each seat's kart stands on a real turntable and fills its card. The garage shows only the seats in plus one card to join, so with up to 4 cards they sit in one tall row.

## New Rules / Values

- **Cards**: the seats in, plus one "Scan to join" card (at most 6). Up to 4 cards: one row. 5-6: the 3 x 2 grid as before.
- **Turntable**: a dark disc (radius 1.75-1.85 m) with a ring in the seat's colour (radius 2 m), spinning with the kart (`src/render/showroom.ts` `turntable`).
- **Framing**: the camera backs off per card so the whole disc fits the card's width (2.2 m either side) and the kart its height (1.25 m), looking a little down (`TABLE_FIT_W`, `TABLE_FIT_H` in `src/main.ts`).
- **Switch pop**: a new pick drops onto the disc from 70% size with a small overshoot over 0.35 s (`TABLE_POP`).

## Acceptance Criteria

- [ ] With 3 seats in, each kart and its disc fill most of a tall card (screenshot)
- [ ] With 6 seats in, the 3 x 2 grid still shows every kart whole (screenshot)
- [ ] Switching vehicle swaps the kart on the same disc, with no console errors
- [ ] No regression: the podium and title diorama are unchanged; tests pass

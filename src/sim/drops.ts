// Sky drops: on the final lap, things fall onto the road ahead of each kart (lava bombs, cannonballs, snowballs,
// power sparks, by course). A dark mark shows where one will land DROP_FLY ticks before it does; a kart on the
// mark when it lands spins out (a shield takes it). Owner, 2026-12-11. Spec:
// design/quick-specs/finale-awards-phone-engine-2026-12-11.md (revision 1).
import type { KartState } from './kart.ts';
import type { Track } from './track.ts';

/** Ticks from the mark appearing to the landing (1.4 s at 60 Hz). */
export const DROP_FLY = 84;
/** Each kart gets one aimed at it every DROP_EVERY ticks (2.5 s), the karts staggered by DROP_STAGGER. */
export const DROP_EVERY = 150, DROP_STAGGER = 25;
/** Landing: karts within DROP_R m (across the ground) and 3 m up or down are hit. */
export const DROP_R = 3;
/** It lands somewhere around where the kart will be by then at its speed: up to DROP_SPREAD m before or past that
 *  spot and up to DROP_SIDE m either side of its line, so some hit and some miss (owner, 2026-12-12). Widened from
 *  8 / 4 after a playtest found them too accurate: about 1 in 7 lands on a kart that does not dodge (revision 3). */
export const DROP_SPREAD = 16, DROP_SIDE = 6;
/** Ticks a landed drop is kept (for its splash on screen). */
export const DROP_KEEP = 54;

export interface Drop { id: number; x: number; y: number; z: number; s: number; lateral: number; spawn: number; land: number }

/** Where a drop aimed at kart k lands (u, v in 0-1), or null over a pit. Always on the main road, inside its edges. */
export function dropSpot(track: Track, k: KartState, u: number, v: number): { x: number; y: number; z: number; s: number; lateral: number } | null {
  const L = track.length;
  const s = (((k.s + Math.max(0, k.speed) * DROP_FLY / 60 + (u * 2 - 1) * DROP_SPREAD) % L) + L) % L;
  if (track.gapAt(s)) return null;
  const p = track.at(s), half = track.halfWidthAt(s) - 1;
  const lateral = Math.max(-half, Math.min(half, (k.route === 0 ? k.lateral : 0) + (v * 2 - 1) * DROP_SIDE));
  return { x: p.x - p.tz * lateral, y: p.y, z: p.z + p.tx * lateral, s: p.s, lateral };
}

/** Is kart k on a drop's mark as it lands? */
export const underDrop = (d: Drop, k: KartState) => (k.x - d.x) ** 2 + (k.z - d.z) ** 2 <= DROP_R ** 2 && Math.abs(k.y - d.y) <= 3;

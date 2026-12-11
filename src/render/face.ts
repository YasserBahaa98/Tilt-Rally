// The driver's mood (pose and HUD portrait), from what its kart is doing. Pure, so it's tested.
import type { KartState } from '../sim/kart.ts';

export type Expression = 'happy' | 'focus' | 'smirk' | 'dizzy' | 'boost' | 'hurt' | 'cheer' | 'static';

/** Where each expression sits on the 4x2 face sheet (column, row). */
export const FACE_CELL: Record<Expression, [col: number, row: number]> = {
  happy: [0, 0], focus: [1, 0], smirk: [2, 0], dizzy: [3, 0],
  boost: [0, 1], hurt: [1, 1], cheer: [2, 1], static: [3, 1],
};

export function faceFor(k: KartState, finished: boolean, place: number): Expression {
  if (k.spin > 0) return 'dizzy';
  if (k.shrink > 0) return 'static'; // Power Surge: low-power mode
  if (k.comet > 0) return 'boost'; // riding a Comet
  if (finished) return place <= 3 ? 'cheer' : 'happy';
  if (k.boost > 0) return 'boost';
  if (k.driftDir !== 0) return 'smirk';
  if (k.speed > 18) return 'focus';
  return 'happy';
}

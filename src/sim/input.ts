// Turns phones (or keyboards, while developing) into the sim's plain Input objects.
import type { Player } from 'remote-three';
import { DT, NEUTRAL, type Input, type KartState } from './kart.ts';
import type { Track } from './track.ts';

export { NEUTRAL, type Input } from './kart.ts';

/** A phone that has dropped gives neutral input, so its kart coasts to a stop. Gas is held by its own thumb
 *  (the layout lets you press Item or Drift without letting go); jabbing the phone forward also fires the item. */
export function fromPlayer(p: Player | undefined): Input {
  if (!p?.connected) return NEUTRAL;
  return { steer: p.steer, gas: p.gas, brake: p.brake, drift: p.drift, item: p.item || p.flick, back: p.action };
}

const DEADZONE = 0.04;
const SMOOTH = 1 - Math.exp(-DT / 0.05); // 50 ms time constant

/** Phone steering arrives ~30 Hz (15 on the relay) with jitter: dead-zone it, then smooth it per tick. */
export class SteerFilter {
  private v = 0;
  next(raw: number): number {
    if (!Number.isFinite(raw)) raw = 0; // a garbled reading never sticks
    const a = Math.abs(raw);
    const target = a < DEADZONE ? 0 : (Math.sign(raw) * (Math.min(1, a) - DEADZONE)) / (1 - DEADZONE);
    this.v += (target - this.v) * SMOOTH;
    return Math.abs(this.v) < 1e-4 ? 0 : this.v;
  }
}

export const KEYSETS = [
  { left: 'ArrowLeft', right: 'ArrowRight', gas: 'ArrowUp', brake: 'ArrowDown', drift: 'ShiftRight', item: 'Enter', back: 'Slash' },
  { left: 'KeyA', right: 'KeyD', gas: 'KeyW', brake: 'KeyS', drift: 'KeyQ', item: 'KeyE', back: 'KeyR' },
];

export function fromKeys(down: ReadonlySet<string>, set: number): Input {
  const k = KEYSETS[set];
  return {
    steer: (down.has(k.right) ? 1 : 0) - (down.has(k.left) ? 1 : 0),
    gas: down.has(k.gas) || down.has(k.item), brake: down.has(k.brake), drift: down.has(k.drift), item: down.has(k.item), back: down.has(k.back),
  };
}

/** Dev only (?dummies=N): steer at a point 12 m ahead on the centre line; lift off when the corner
 *  needs more than full lock. */
export function autopilot(k: KartState, track: Track): Input {
  const p = track.at(k.s + 12);
  const want = Math.atan2(p.x - k.x, p.z - k.z);
  const diff = Math.atan2(Math.sin(want - k.heading), Math.cos(want - k.heading));
  const raw = -diff * 2;
  // Lift only when moving: at a standstill there's no grip to turn without gas.
  return { ...NEUTRAL, gas: Math.abs(raw) < 1.2 || k.speed < 8, steer: Math.max(-1, Math.min(1, raw)) };
}

/** Assist (per player, for newcomers): near a wall and heading into it, steering is pulled back
 *  toward the road; steering away is never overridden. Speed is capped a little under top, so
 *  assisted driving can't match skilled driving. */
export function applyAssist(input: Input, k: KartState, track: Track, v: { top: number }): Input {
  let { steer, gas } = input;
  const p = track.at(k.s), side = Math.sign(k.lateral);
  const rel = Math.atan2(Math.sin(k.heading - Math.atan2(p.tx, p.tz)), Math.cos(k.heading - Math.atan2(p.tx, p.tz)));
  const intoWall = side * -rel > 0; // right steer lowers heading: on the right side, heading below the road's = toward the wall
  if (Math.abs(k.lateral) > track.halfWidth * 0.55 && intoWall && Math.sign(steer) !== -side) {
    const want = -side * Math.min(1, 0.4 + Math.abs(rel) * 2);
    steer = steer + (want - steer) * 0.6;
  }
  if (k.boost === 0 && k.speed > v.top * 0.94) gas = false; // boosts (nitro, mini-turbos, pads) still work
  return { ...input, steer, gas };
}

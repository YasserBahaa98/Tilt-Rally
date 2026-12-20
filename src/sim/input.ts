// Turns phones (or keyboards, while developing) into the sim's plain Input objects.
import type { Player } from 'remote-three';
import { DRIFT_UNDERSTEER, DT, GRIP_TURN, LOST, NEUTRAL, SPEED_UNDERSTEER, type Input, type KartState } from './kart.ts';
import { VEHICLES, type VehicleStats } from './vehicles.ts';
import { autoLevelSteer } from '../level.ts';
import type { Track } from './track.ts';

export { NEUTRAL, type Input } from './kart.ts';

/** A phone that has dropped gives neutral input, so its kart coasts to a stop. Gas is held by its own thumb
 *  (the layout lets you press Item or Drift without letting go). A flick of the phone is a jump trick in
 *  the air, and fires the item on the ground (the Race decides which). autoLevel: steer from true level (Settings opt-in). */
export function fromPlayer(p: Player | undefined, autoLevel = false): Input {
  if (!p?.connected) return LOST;
  return { steer: autoLevel ? autoLevelSteer(p.quaternion, p.up, p.steer) : p.steer, gas: p.gas, brake: p.brake, drift: p.drift, item: p.item, back: p.action, trick: p.flick };
}

const DEADZONE = 0.04;
const STEER_GAIN = 1.15; // owner, 2026-12-12: a little more sensitive (design/quick-specs/phone-steer-sensitivity-2026-12-12.md)
const SMOOTH = 1 - Math.exp(-DT / 0.05); // 50 ms time constant

/** Phone steering arrives ~30 Hz (15 on the relay) with jitter: dead-zone it, then smooth it per tick. */
export class SteerFilter {
  private v = 0;
  next(raw: number): number {
    if (!Number.isFinite(raw)) raw = 0; // a garbled reading never sticks
    const a = Math.abs(raw);
    const target = a < DEADZONE ? 0 : Math.sign(raw) * Math.min(1, (STEER_GAIN * (Math.min(1, a) - DEADZONE)) / (1 - DEADZONE));
    this.v += (target - this.v) * SMOOTH;
    return Math.abs(this.v) < 1e-4 ? 0 : this.v;
  }
}

export const KEYSETS = [
  { left: 'ArrowLeft', right: 'ArrowRight', gas: 'ArrowUp', brake: 'ArrowDown', drift: 'ShiftRight', item: 'Enter', back: 'Slash', camera: 'Period', trick: 'ControlRight' },
  { left: 'KeyA', right: 'KeyD', gas: 'KeyW', brake: 'KeyS', drift: 'KeyQ', item: 'KeyE', back: 'KeyR', camera: 'KeyC', trick: 'KeyF' },
];

export function fromKeys(down: ReadonlySet<string>, set: number): Input {
  const k = KEYSETS[set];
  return {
    steer: (down.has(k.right) ? 1 : 0) - (down.has(k.left) ? 1 : 0),
    gas: down.has(k.gas) || down.has(k.item), brake: down.has(k.brake), drift: down.has(k.drift), item: down.has(k.item), back: down.has(k.back), trick: down.has(k.trick),
  };
}

const AUTO_V: VehicleStats = VEHICLES.buggy;

/** Which branches a driver takes this lap: bit b set = take branch b. Varies by seat and lap. */
export const branchPick = (seat: number, lap: number) => ((seat * 2654435761 + lap * 40503) >>> 7) & 0xff;

/** The lateral offset to aim for at lap distance s: the branch we're on, or one we mean to take
 *  while its mouth is still open; otherwise the main road's centre. */
function aimLateral(k: KartState, track: Track, s: number, pick: number): number {
  if (k.route > 0) { const at = track.branchAt(k.route - 1, s); return at.on ? at.o : 0; }
  for (let b = 0; b < track.routes - 1; b++) {
    if (!((pick >> b) & 1)) continue;
    const at = track.branchAt(b, s);
    if (!at.on) continue;
    // Only while we can still get in: the branch hasn't split from our road yet where we are.
    const here = track.lanes(k.s).find((l) => l.route === b + 1);
    if (!here || track.laneAt(k.s, here.centre, 0)) return at.o;
  }
  return 0;
}

/** Dummies, finishers' lap of honour, and the fairness tests: steer at a point ahead on the centre
 *  line (further ahead when faster), and read the corner coming up. Drift through it when grip alone
 *  can't make it; lift, then brake, when even a drift can't. pick: which branches to take (branchPick). */
export function autopilot(k: KartState, track: Track, v: VehicleStats = AUTO_V, pick = 0): Input {
  const sp = Math.max(0, k.speed);
  const ahead = k.s + 10 + sp * 0.12, c = track.at(ahead), lat = aimLateral(k, track, ahead, pick);
  const p = { x: c.x - c.tz * lat, z: c.z + c.tx * lat };
  const want = Math.atan2(p.x - k.x, p.z - k.z);
  const diff = Math.atan2(Math.sin(want - k.heading), Math.cos(want - k.heading));
  const raw = -diff * 2;
  const steer = Math.max(-1, Math.min(1, raw));
  // The corner ahead: the turn rate it needs at this speed over the next ~1 s of road.
  const L = Math.max(15, sp * 1.1), a = track.at(k.s + 4), b = track.at(k.s + 4 + L);
  const bend = Math.atan2(a.tx * b.tz - a.tz * b.tx, a.tx * b.tx + a.tz * b.tz); // + = left
  const need = Math.abs(bend) * sp / L;
  const f = Math.min(1, sp / v.top), low = Math.min(1, sp / 8);
  const gripRate = GRIP_TURN * v.turn * v.grip * low * (1 - SPEED_UNDERSTEER * f);
  const driftRate = v.turn * 1.25 * v.drift * v.grip * low * (1 - DRIFT_UNDERSTEER * f) * 0.9;
  const sameWay = Math.sign(bend) === -Math.sign(steer) || Math.abs(steer) < 0.2; // right steer = negative bend
  const drift = sp > 14 && sameWay && (k.driftDir !== 0 ? need > gripRate * 0.45 : need > gripRate * 0.95);
  const over = need / (drift || k.driftDir !== 0 ? driftRate : gripRate);
  // Lift only when moving: at a standstill there's no grip to turn without gas.
  const gas = sp < 8 || (over < 1.05 && Math.abs(raw) < 1.6);
  return { ...NEUTRAL, gas, brake: sp > 12 && over > 1.5, drift, steer };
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

// Recenter feedback: is the phone's "straight ahead" really level?
// The phone's Recenter makes whatever pose it is in "straight ahead" (the Wii-Phone controller re-zeroes
// on the phone itself). Hold it tilted when you tap, and the kart pulls to one side forever after.
// Phones also send world up in the recentered pose's screen axes (x right, y up, z towards you), so the
// game can tell how far off level that pose was, and spot the moment a phone recenters (up changes
// while the rotation since the zero pose is ~nothing).
import { STEER_MAX_DEG, type Quat, type Vec3 } from 'remote-core';

const DEG = 180 / Math.PI;

/** Within this many degrees of level, a recenter counts as good. */
export const LEVEL_OK_DEG = 6;
/** World up this close to the screen normal (|z| over this) means the phone is lying near flat, where
 *  "level" can't be read and wheel turns become compass turns, which drift. ~58 degrees back from upright. */
export const FLAT_Z = 0.85;

/** Wheel twist of q (screen axes) about the screen normal, degrees, clockwise (steer right) positive. Matches steerOf. */
export function twistDeg(q: Quat): number {
  let a = 2 * Math.atan2(q[2], q[3]);
  if (a > Math.PI) a -= 2 * Math.PI;
  if (a < -Math.PI) a += 2 * Math.PI;
  return -a * DEG;
}

/** How far the zero (recentered) pose was turned off level, degrees, clockwise positive. */
export const zeroTiltDeg = (up: Vec3) => Math.atan2(-up[0], up[1]) * DEG;

export type Verdict = 'level' | 'tilted' | 'flat' | 'unknown';

export interface LevelInfo {
  /** The phone's wheel angle from true level right now, degrees (clockwise +). NaN when unknown. */
  now: number;
  /** Where "straight ahead" sits from true level, degrees (clockwise +). NaN when unknown. */
  zero: number;
  verdict: Verdict;
}

/** Read one phone. Without world up (an older controller page) only the verdict 'unknown' is possible. */
export function levelOf(q: Quat, up: Vec3 | undefined): LevelInfo {
  if (!up) return { now: NaN, zero: NaN, verdict: 'unknown' };
  const zero = zeroTiltDeg(up);
  const verdict: Verdict = Math.abs(up[2]) > FLAT_Z ? 'flat' : Math.abs(zero) <= LEVEL_OK_DEG ? 'level' : 'tilted';
  return { now: zero + twistDeg(q), zero, verdict };
}

/** Short words for a verdict, for the TV. */
export function verdictText(info: LevelInfo): { big: string; small: string; color: string } {
  const side = info.zero > 0 ? 'right' : 'left';
  switch (info.verdict) {
    case 'level': return { big: 'CENTERED ✓', small: 'Straight ahead is level', color: '#5be37a' };
    case 'tilted': return { big: `TILTED ${Math.round(Math.abs(info.zero))}° ${side.toUpperCase()}`, small: 'Hold the phone level, tap Recenter again', color: '#ffb340' };
    case 'flat': return { big: 'TOO FLAT', small: 'Hold the phone upright like a wheel, tap Recenter', color: '#ffb340' };
    default: return { big: 'RECENTERED', small: 'Hold level when you tap Recenter', color: '#e6ecf5' };
  }
}

/** Rotation q is within ~2 degrees of no rotation at all: the phone has just been zeroed. */
const atZero = (q: Quat) => Math.abs(q[3]) > 0.99985;
const sameUp = (a: Vec3, b: Vec3) => Math.abs(a[0] - b[0]) < 0.01 && Math.abs(a[1] - b[1]) < 0.01 && Math.abs(a[2] - b[2]) < 0.01;

/**
 * Spots recenters, one phone at a time. Feed it every frame with what the phone last sent.
 * True on the frame a recenter (or the first zeroing on joining) shows up.
 * With world up: up changed while the rotation is ~nothing (a sideways flip changes up but not to zero).
 * Without it: the rotation snapped to ~nothing from a clear turn.
 */
export class RecenterWatch {
  private up?: Vec3;
  private turned = false;
  feed(q: Quat, up: Vec3 | undefined): boolean {
    if (up) {
      const changed = !this.up || !sameUp(this.up, up);
      if (changed && !atZero(q)) { this.up = up; return false; } // re-expressed (flipped), not re-zeroed
      this.up = up;
      return changed;
    }
    const was = this.turned;
    this.turned = Math.abs(twistDeg(q)) > 6;
    return was && atZero(q);
  }
}

/**
 * Auto-level steering (an opt-in in Settings; the default stays the package's steer): the wheel angle
 * from true level, so straight ahead is level whatever pose the phone was in at Recenter. Falls back to
 * the usual recentered steer when level can't be read (an older controller page, or the phone held flat).
 */
export function autoLevelSteer(q: Quat, up: Vec3 | undefined, fallback: number, maxDeg = STEER_MAX_DEG): number {
  const l = levelOf(q, up);
  if (l.verdict !== 'level' && l.verdict !== 'tilted') return fallback;
  return Math.max(-1, Math.min(1, l.now / maxDeg));
}

/** What the gauge and recenter cues show under auto-level: straight ahead is true level, so a tilted tap is fine. */
export const asAutoLevel = (l: LevelInfo): LevelInfo => (l.verdict === 'tilted' ? { ...l, zero: 0, verdict: 'level' } : l.verdict === 'level' ? { ...l, zero: 0 } : l);

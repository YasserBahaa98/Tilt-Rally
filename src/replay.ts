// The photo-finish replay: the race keeps a rolling record of every kart's state, and when the first two
// cross the line close together (Race.photo) the moments around it are cut out and played back slowly.
import type { KartState } from './sim/kart.ts';

export const PHOTO_BEFORE = 100; // ticks of run-up before the winner crosses
export const PHOTO_AFTER = 30; // ticks after the runner-up crosses
export const REPLAY_SPEED = 0.3; // of real time

/** A rolling record of the last `keep` ticks of kart states. */
export class Recorder {
  private frames: { tick: number; karts: KartState[] }[] = [];
  private keep: number;
  constructor(keep = 300) { this.keep = keep; }
  push(tick: number, karts: KartState[]) {
    this.frames.push({ tick, karts: karts.map((k) => ({ ...k })) });
    if (this.frames.length > this.keep) this.frames.shift();
  }
  /** The recorded frames from tick `from` to `to` (inclusive) that are still held, oldest first. */
  clip(from: number, to: number): KartState[][] {
    return this.frames.filter((f) => f.tick >= from && f.tick <= to).map((f) => f.karts);
  }
  clear() { this.frames.length = 0; }
}

/** Where the replay is, given its clip length and the seconds it has played: the frame pair and blend, or null when over. */
export function replayAt(frames: number, seconds: number): { i: number; alpha: number } | null {
  const f = seconds * 60 * REPLAY_SPEED;
  if (frames < 2 || f >= frames - 1) return null;
  return { i: Math.floor(f), alpha: f - Math.floor(f) };
}

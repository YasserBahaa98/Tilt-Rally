// The photo-finish replay: the race keeps a rolling record of every kart's state, and when the first two
// cross the line close together (Race.photo) the moments around it are cut out and played back slowly.
import type { KartState } from './sim/kart.ts';

export const PHOTO_BEFORE = 100; // ticks of run-up before the winner crosses
export const PHOTO_AFTER = 30; // ticks after the runner-up crosses
export const REPLAY_SPEED = 0.3; // of real time

/** A rolling record of the last `keep` ticks of kart states: a ring of state objects reused every lap round it, so a race
 *  makes no garbage here (60 copies of every kart a second used to). */
export class Recorder {
  private frames: { tick: number; karts: KartState[] }[] = [];
  private next = 0; // where the next push goes once the ring is full (= the oldest frame)
  private keep: number;
  constructor(keep = 300) { this.keep = keep; }
  push(tick: number, karts: KartState[]) {
    if (this.frames.length < this.keep) { this.frames.push({ tick, karts: karts.map((k) => ({ ...k })) }); return; }
    const f = this.frames[this.next];
    this.next = (this.next + 1) % this.keep;
    f.tick = tick;
    karts.forEach((k, i) => { if (f.karts[i]) Object.assign(f.karts[i], k); else f.karts[i] = { ...k }; });
    f.karts.length = karts.length;
  }
  /** Copies of the recorded frames from tick `from` to `to` (inclusive) that are still held, oldest first. */
  clip(from: number, to: number): KartState[][] {
    const n = this.frames.length, out: KartState[][] = [];
    for (let j = 0; j < n; j++) {
      const f = this.frames[(this.next + j) % n];
      if (f.tick >= from && f.tick <= to) out.push(f.karts.map((k) => ({ ...k })));
    }
    return out;
  }
  clear() { this.frames.length = 0; this.next = 0; }
}

/** Where the replay is, given its clip length and the seconds it has played: the frame pair and blend, or null when over. */
export function replayAt(frames: number, seconds: number): { i: number; alpha: number } | null {
  const f = seconds * 60 * REPLAY_SPEED;
  if (frames < 2 || f >= frames - 1) return null;
  return { i: Math.floor(f), alpha: f - Math.floor(f) };
}

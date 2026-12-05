// Quality that adapts to the machine: the game starts on High and, if race frames run over
// budget for a few seconds, steps down one rung at a time (Low, then render scale, then the
// spec's cut order). It never steps back up within a session, so it can't flip-flop. Pure.

export interface Step { quality: 'low' | 'high'; scale: number; cut: 0 | 1 | 2 | 3 } // cut: 1 half particles, 2 + no speed blur, 3 + flat sea
export const STEPS: Step[] = [
  { quality: 'high', scale: 1, cut: 0 },
  { quality: 'low', scale: 0.9, cut: 0 }, // Low starts a touch under full size: the 6-view headroom on the UHD 770
  { quality: 'low', scale: 0.85, cut: 0 },
  { quality: 'low', scale: 0.8, cut: 0 },
  { quality: 'low', scale: 0.75, cut: 0 },
  { quality: 'low', scale: 0.75, cut: 1 },
  { quality: 'low', scale: 0.75, cut: 2 },
  { quality: 'low', scale: 0.75, cut: 3 },
];

const SETTLE_MIN = 60; // frames needed to judge early
const WINDOW = 180, SLOW = 1.08, SLOW_SHARE = 0.1, AVG = 1.11; // a frame is slow past 108% of the frame interval; average past 111%

export class Governor {
  step: number;
  private forced: boolean;
  private n = 0; private slow = 0; private sum = 0;
  private interval = 1000 / 60;

  constructor(start: number, forced: boolean) { this.step = start; this.forced = forced; }

  /** The screen's refresh interval (ms), learned from menu frames. The budget is that or 60 fps, whichever is slower:
   *  a 30 or 50 Hz TV at full speed isn't a slow GPU, and on a 144 Hz screen the game still only aims for 60. */
  setInterval(ms: number) { if (Number.isFinite(ms) && ms > 0) this.interval = Math.max(1000 / 60, ms); }

  /** Feed one race frame's time (ms). Returns the new step index when it steps down, else null. */
  frame(ms: number): number | null {
    if (this.forced || this.step >= STEPS.length - 1) return null;
    this.n++; this.sum += ms; if (ms > this.interval * SLOW) this.slow++;
    return this.n < WINDOW ? null : this.judge();
  }

  /** Judge the frames seen so far now, if there are enough (the countdown: a step-down then lands before GO). */
  settle(): number | null {
    return this.forced || this.step >= STEPS.length - 1 || this.n < SETTLE_MIN ? null : this.judge();
  }

  /** Forget the frames seen so far (a new race). */
  reset() { this.n = this.slow = this.sum = 0; }

  private judge(): number | null {
    const over = this.slow / this.n > SLOW_SHARE || this.sum / this.n > this.interval * AVG;
    this.n = this.slow = this.sum = 0;
    return over ? ++this.step : null;
  }
}

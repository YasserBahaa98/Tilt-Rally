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

const WINDOW = 180, SLOW_MS = 18, SLOW_SHARE = 0.1, AVG_MS = 18.5;

export class Governor {
  step: number;
  private forced: boolean;
  private n = 0; private slow = 0; private sum = 0;

  constructor(start: number, forced: boolean) { this.step = start; this.forced = forced; }

  /** Feed one race frame's time (ms). Returns the new step index when it steps down, else null. */
  frame(ms: number): number | null {
    if (this.forced || this.step >= STEPS.length - 1) return null;
    this.n++; this.sum += ms; if (ms > SLOW_MS) this.slow++;
    if (this.n < WINDOW) return null;
    const over = this.slow / this.n > SLOW_SHARE || this.sum / this.n > AVG_MS;
    this.n = this.slow = this.sum = 0;
    return over ? ++this.step : null;
  }
}

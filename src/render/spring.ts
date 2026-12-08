// A damped spring for the kart body (pitch, roll, squash): it overshoots a little and settles, so the
// kart reads as sprung and weighted instead of snapping between poses. Render only; the sim never sees it.

/** Position and velocity of one spring. */
export interface Spring { x: number; v: number }

const STIFF = 220, DAMP = 16; // ~2.4 Hz, a single visible overshoot (damping ratio ~0.55)
const STEP = 1 / 120;         // integrated in small steps, so a long frame can't make it blow up

/** Pull s towards target over dt seconds (semi-implicit Euler). Mutates s. */
export function spring(s: Spring, target: number, dt: number, stiff = STIFF, damp = DAMP): void {
  for (let t = Math.min(dt, 0.1); t > 1e-6; t -= STEP) {
    const h = Math.min(STEP, t);
    s.v += (stiff * (target - s.x) - damp * s.v) * h;
    s.x += s.v * h;
  }
}

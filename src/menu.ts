// Menu state that isn't seats: which course and how many laps. Pure, so it's tested.
import type { Seat } from './lobby.ts';

export type Screen = 'title' | 'garage' | 'tracks' | 'race' | 'results';
export interface Menu { track: number; laps: number } // track: index into COURSES
export const LAP_CHOICES = [1, 2, 3, 5];

/** Who picks the course: the lowest connected seat (phones 1-6 before keyboards 101+), or null. */
export function chooser(seats: Seat[]): number | null {
  const c = seats.filter((s) => s.connected).map((s) => s.slot).sort((a, b) => a - b);
  return c[0] ?? null;
}

export type MenuAction = { t: 'next' | 'prev' | 'laps' } | { t: 'pick'; i: number } | { t: 'setLaps'; n: number };

/** next/prev browse open courses (wrapping); laps cycles 1, 2, 3, 5; pick and setLaps are mouse clicks. */
export function menuReduce(m: Menu, a: MenuAction, open: boolean[]): Menu {
  if (a.t === 'laps') return { ...m, laps: LAP_CHOICES[(LAP_CHOICES.indexOf(m.laps) + 1) % LAP_CHOICES.length] };
  if (a.t === 'pick') return open[a.i] && a.i !== m.track ? { ...m, track: a.i } : m;
  if (a.t === 'setLaps') return LAP_CHOICES.includes(a.n) && a.n !== m.laps ? { ...m, laps: a.n } : m;
  const n = open.length, d = a.t === 'next' ? 1 : -1;
  for (let k = 1; k <= n; k++) {
    const i = (((m.track + d * k) % n) + n) % n;
    if (open[i]) return i === m.track ? m : { ...m, track: i };
  }
  return m;
}

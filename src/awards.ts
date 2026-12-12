// Cup awards: one card per player at the end of a cup, from what they did across its races. Pure.
// Spec: design/quick-specs/finale-awards-phone-engine-2026-12-11.md (owner pick, 2026-12-11).
import type { RaceEvent, Racer } from './sim/race.ts';

export interface Counts { hits: number; taken: number; drifts: number; tricks: number; walls: number; climb: number }
export type Tally = Map<number, Counts>; // seat -> counts over the cup
export interface Award { title: string; line: string }

const zero = (): Counts => ({ hits: 0, taken: 0, drifts: 0, tricks: 0, walls: 0, climb: 0 });
const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;

/** Ties between awards go by this order. */
const AWARDS: { key: keyof Counts; title: string; line: (n: number) => string }[] = [
  { key: 'climb', title: 'Comeback Kid', line: (n) => `climbed ${plural(n, 'place')} in one race` },
  { key: 'hits', title: 'Sharpshooter', line: (n) => `${plural(n, 'hit')} landed` },
  { key: 'drifts', title: 'Drift King', line: (n) => `${plural(n, 'drift boost')}` },
  { key: 'tricks', title: 'Stunt Star', line: (n) => `${plural(n, 'trick')} landed` },
  { key: 'taken', title: 'Punching Bag', line: (n) => `took ${plural(n, 'hit')}` },
  { key: 'walls', title: 'Bumper Car', line: (n) => `${plural(n, 'wall bump')}` },
];
export const GOOD_SPORT: Award = { title: 'Good Sport', line: 'raced the whole cup' };

/** Counts one cup race as it runs: feed it each frame's events and the racers, then end() it at the finish. */
export function makeTally(tally: Tally) {
  const worst = new Map<number, number>();
  const at = (seat: number) => { let c = tally.get(seat); if (!c) tally.set(seat, (c = zero())); return c; };
  return {
    frame(events: readonly RaceEvent[], racers: readonly Racer[], racing: boolean) {
      for (const e of events) {
        if (e.t === 'hit') { at(e.seat).taken++; if (e.by >= 0 && e.by !== e.seat) at(e.by).hits++; }
        else if (e.t === 'boost' && e.tier > 0) at(e.seat).drifts++;
        else if (e.t === 'trick') at(e.seat).tricks++;
        else if (e.t === 'wall') at(e.seat).walls++;
      }
      if (racing) for (const r of racers) if (r.finish === null) worst.set(r.seat, Math.max(worst.get(r.seat) ?? 0, r.place));
    },
    /** The race is over: keep each seat's biggest climb (worst place on the way to where it finished). */
    end(finishOrder: readonly number[]) {
      finishOrder.forEach((seat, i) => { const c = at(seat); c.climb = Math.max(c.climb, (worst.get(seat) ?? i + 1) - (i + 1)); });
    },
  };
}

/** One award per seat. Each seat gets what it stands out at most (its count over the best count for that award),
 *  each award goes to one seat at most, a count of 0 wins nothing, ties go by the AWARDS order; the rest are Good Sports. */
export function giveAwards(tally: Tally, seats: readonly number[]): Map<number, Award> {
  const cands: { a: number; seat: number; v: number; score: number }[] = [];
  AWARDS.forEach((aw, a) => {
    const best = Math.max(0, ...seats.map((s) => tally.get(s)?.[aw.key] ?? 0));
    if (best > 0) for (const seat of seats) { const v = tally.get(seat)?.[aw.key] ?? 0; if (v > 0) cands.push({ a, seat, v, score: v / best }); }
  });
  cands.sort((x, y) => y.score - x.score || x.a - y.a || y.v - x.v);
  const out = new Map<number, Award>(), used = new Set<number>();
  for (const c of cands) if (!out.has(c.seat) && !used.has(c.a)) { used.add(c.a); out.set(c.seat, { title: AWARDS[c.a].title, line: AWARDS[c.a].line(c.v) }); }
  for (const s of seats) if (!out.has(s)) out.set(s, GOOD_SPORT);
  return out;
}

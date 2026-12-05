// Cups: the four courses in a row, points for each finishing place, and the overall order. Pure.

export const CUP_POINTS = [10, 8, 6, 4, 2, 1];
export type Totals = Record<number, number>; // seat -> points

/** Add one race's result (seats in finishing order) to the running totals. */
export function addRace(totals: Totals, order: number[]): Totals {
  const out = { ...totals };
  order.forEach((seat, i) => (out[seat] = (out[seat] ?? 0) + (CUP_POINTS[i] ?? 0)));
  return out;
}

/** Seats by points, most first; a tie goes to whoever finished better in the last race. */
export function cupOrder(totals: Totals, lastRace: number[]): number[] {
  const rank = (s: number) => { const i = lastRace.indexOf(s); return i < 0 ? 99 : i; };
  return Object.keys(totals).map(Number).sort((a, b) => totals[b] - totals[a] || rank(a) - rank(b));
}

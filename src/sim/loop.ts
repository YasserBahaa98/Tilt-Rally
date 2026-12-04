export const STEP_MS = 1000 / 60;
const MAX_TICKS = 5;

/** How many fixed ticks to run for the time banked so far. After a stall (tab hidden, TV input
 *  switch) it runs at most 5 and drops the rest, instead of hundreds of catch-up ticks. */
export function ticksToRun(accMs: number): { ticks: number; accMs: number } {
  const ticks = Math.floor(accMs / STEP_MS);
  if (ticks > MAX_TICKS) return { ticks: MAX_TICKS, accMs: accMs % STEP_MS };
  return { ticks, accMs: accMs - ticks * STEP_MS };
}

/** How strong the speed lines and blur are for one view: 0 below 55% of top speed, 0.7 at top, 1 when boosting. */
export function speedAmount(speed: number, top: number, boost: boolean): number {
  if (boost) return 1;
  const t = (speed / top - 0.55) / 0.45;
  return Math.min(1, Math.max(0, t) * 0.7);
}

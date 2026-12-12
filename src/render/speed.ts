/** How strong the speed lines and blur are for one view, from the boost seconds left: none while cruising
 *  (FOV and the camera carry plain speed), half on any boost, all of it with 2 s or more left. */
export function speedAmount(boostLeft: number): number {
  if (boostLeft <= 0) return 0;
  return 0.5 + 0.5 * Math.min(1, boostLeft / 2);
}

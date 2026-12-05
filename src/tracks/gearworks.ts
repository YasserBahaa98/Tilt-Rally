import type { TrackDef } from '../sim/track.ts';

// Gearworks Volcano: a factory on a volcano. Conveyor belts speed you down the straights, giant gears
// turn overhead, and a kicker throws you over a lava pit (hit the boost pad on the run-up; fall in and you're put back).
export const gearworks: TrackDef = {
  id: 'gearworks',
  name: 'Gearworks Volcano',
  laps: 3,
  width: 14,
  shoulder: 6,
  itemRows: [0.14, 0.45, 0.82],
  props: [],
  points: [
    [0, 0, -160], [0, 0, 80], [22, 1, 140], [72, 3, 162], [124, 5, 142], [146, 6, 94], // belt straight, round the gears
    [144, 7, 50], [140, 9, 18], [137, 11.5, 0], [134, 8, -10], [131, 4, -22], [126, 1.5, -44], // kicker over the lava
    [110, 1, -100], [80, 0, -168], [30, 0, -200], // back past the lava lake
  ],
  zones: [
    { kind: 'belt', from: 0.02, to: 0.15 },
    { kind: 'boost', from: 0.6233, to: 0.6326 }, // on the run-up: hit it and you clear the pit with room to spare
  ],
  gaps: [{ from: 0.6593, to: 0.6779, depth: 7 }], // the lava pit past the kicker's lip: 16 m, only just clearable at full speed without the pad
};

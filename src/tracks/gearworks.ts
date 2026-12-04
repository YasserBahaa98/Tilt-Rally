import type { TrackDef } from '../sim/track.ts';

// Gearworks Volcano: a factory on a volcano. Conveyor belts speed you down the straights, giant gears
// turn overhead, and a kicker throws you over a river of lava (miss it and you're put back).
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
    { kind: 'belt', from: 0.72, to: 0.8 },
    { kind: 'lava', from: 0.6616, to: 0.6733 }, // under the jump: at racing speed every vehicle clears it
  ],
};

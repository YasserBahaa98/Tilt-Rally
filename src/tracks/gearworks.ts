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
    [0, 0, -160], [-10, 0, -75], [1, 0, 10], [0, 0, 80], [22, 1, 140], [72, 3, 162], [124, 5, 142], [146, 6, 94], // belt straight, round the gears
    [144, 7, 50], [140, 9, 18], [137, 11.5, 0], [134, 8, -10], [131, 4, -22], [126, 1.5, -44], // kicker over the lava
    [110, 1, -100], [80, 0, -168], [30, 0, -200], // back past the lava lake
  ],
  // The catwalk: out over the lava lake on a raised walkway with no rails and two boost pads. Fall off and it's the lava.
  // v2.2: over the slag on the inside of the long left, above the rolling gear: saves ~0.9 s clean, lava costs ~4 s. Ends before the pit (0.60).
  branches: [{ name: 'Catwalk', from: 0.3, to: 0.58, offset: -24, width: 6, rise: 3, edge: 'drop', lava: true, ramp: 0.45, items: [0.55],
    zones: [{ kind: 'boost', from: 0.4, to: 0.43 }, { kind: 'boost', from: 0.65, to: 0.68 }] }],
  narrows: [{ from: 0.915, to: 0.965, width: 8 }], // the last corner before the line
  hazards: [{ kind: 'gear', at: 0.45, period: 8, len: 3, wid: 0.7 }], // a giant gear rolling across the road
  zones: [
    { kind: 'belt', from: 0.02, to: 0.15 },
    { kind: 'boost', from: 0.6239, to: 0.6332 }, // on the run-up: hit it and you clear the pit with room to spare
  ],
  gaps: [{ from: 0.6590, to: 0.6776, depth: 7 }], // the lava pit past the kicker's lip: 16 m, only just clearable at full speed without the pad
};

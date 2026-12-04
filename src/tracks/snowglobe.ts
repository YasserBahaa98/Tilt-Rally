import type { TrackDef } from '../sim/track.ts';

// Snowglobe Summit: inside a giant snow globe. A climb up switchbacks to the summit, then a fast
// icy descent where the corners are glazed with ice.
export const snowglobe: TrackDef = {
  id: 'snowglobe',
  name: 'Snowglobe Summit',
  laps: 3,
  width: 14,
  shoulder: 6,
  itemRows: [0.16, 0.48, 0.8],
  props: [],
  points: [
    [0, 0, -120], [0, 2, 60], [18, 5, 118], [64, 9, 142], [104, 12, 126], [112, 14, 86], // climb and the first hairpin
    [84, 17, 52], [56, 19, 22], [62, 21, -14], [100, 23, -32], [140, 23, -26], // switchback to the summit
    [170, 19, -54], [168, 13, -110], [140, 8, -158], [88, 4, -186], [32, 1, -176], // icy descent
  ],
  zones: [
    { kind: 'ice', from: 0.62, to: 0.7 },
    { kind: 'ice', from: 0.78, to: 0.84 },
    { kind: 'ice', from: 0.25, to: 0.29 },
  ],
};

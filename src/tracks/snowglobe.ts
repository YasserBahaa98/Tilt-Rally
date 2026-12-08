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
    [0, 0, -120], [8, 1, -35], [-1, 2, 40], [18, 5, 118], [64, 9, 142], [104, 12, 126], [112, 14, 86], // climb and the first hairpin
    [84, 17, 52], [56, 19, 22], [62, 21, -14], [100, 23, -32], [140, 23, -26], // switchback to the summit
    [170, 19, -54], [168, 13, -110], [140, 8, -158], [88, 4, -186], [32, 1, -176], // icy descent
  ],
  // The frozen lake: cut across the inside of the opening bend on sheet ice, or drive round the shore.
  // v2.2: across the lake on the inside of the icy descent: saves ~0.6 s clean, a slide wide on the ice costs it back.
  branches: [{ name: 'Frozen lake', from: 0.62, to: 0.92, offset: -29, width: 12, rise: -0.6, ramp: 0.45, items: [0.6], zones: [{ kind: 'ice', from: 0.3, to: 0.52 }, { kind: 'boost', from: 0.6, to: 0.64 }] }],
  narrows: [{ from: 0.485, to: 0.56, width: 9 }], // the summit switchback
  hazards: [{ kind: 'groomer', at: 0.4, period: 11, len: 2.6, wid: 1.6 }], // a snow groomer crossing the piste
  zones: [
    { kind: 'ice', from: 0.62, to: 0.7 },
    { kind: 'ice', from: 0.78, to: 0.84 },
    { kind: 'ice', from: 0.25, to: 0.29 },
  ],
};

import type { TrackDef } from '../sim/track.ts';

// Clockwork Coast (was Sunset Coast): the easy opener. A long seaside straight, a hairpin, an S-bend up on the cliff,
// a crest that throws karts into the air, and a sweep back down to the beach.
const S = 1.2; // layout drawn at 1/1.2 scale
export const coast: TrackDef = {
  id: 'coast',
  name: 'Clockwork Coast',
  laps: 3,
  width: 14,
  shoulder: 6,
  itemRows: [0.18, 0.52, 0.8],
  // The cliff path: up on the hillside above the beach road, no walls, a boost pad halfway. Fall off and you're back on the beach.
  // v2.2: on the inside of the long left into the hairpin, unrailed, with a 7 m break in the ledge to carry speed over
  // (the pad before it sees to that): saves ~0.7 s clean; a fall off the side or into the break costs ~3 s.
  branches: [{ name: 'Cliff path', from: 0.2, to: 0.39, offset: -26, width: 6, rise: 6, ramp: 0.35, edge: 'drop', gaps: [{ from: 0.47, to: 0.501 }], zones: [{ kind: 'boost', from: 0.3, to: 0.34 }, { kind: 'boost', from: 0.62, to: 0.66 }] }],
  narrows: [{ from: 0.37, to: 0.44, width: 9 }], // the hairpin: no room to straighten it, drift it
  hazards: [{ kind: 'jeep', at: 0.485, period: 9, len: 2.3, wid: 1.2 }], // a lifeguard jeep crossing to the beach
  props: [
    { kind: 'palm', every: 18, offset: 17 },
    { kind: 'rock', every: 31, offset: 21 },
  ],
  points: (
    [
      [0, 0, -100], [9, 0, -40], [-2, 0, 25], [5, 1, 150], [40, 3, 200], [92, 5, 206], // straight, into the hairpin
      [112, 6, 199], [118, 6, 184], [110, 7, 168], [97, 8, 140], // tight hairpin: fast karts must lift or drift
      [95, 10, 70], [120, 12, 20], [90, 12, -30], [115, 10, -80], // S-bend on the cliff
      [106, 6, -138], [100, 8.5, -156], [97, 10, -163], [94, 7, -169], [85, 3, -185], [72, 1, -198], // kicker crest: up, then the road drops away
      [35, 0, -205], [5, 0, -165], // back to the beach
    ] as [number, number, number][]
  ).map(([x, y, z]) => [x * S, y, z * S]),
};

/** Render-only dressing (the sim never reads it). Positions are [lap fraction, lateral m] (+ lateral = right of travel). */
export const coastScenery = {
  seaX: -42, // the shoreline runs north-south here: sea to the west, beach up to the road, grass inland
  lighthouse: [0.6, 40] as [number, number], // on the cliff, outside the S-bend
  pier: [0.12, 30] as [number, number], // off the beach straight, out to sea
  bars: [0.03, 0.17, 0.95], // beach bars on the sand beside the road
  kites: [0.08, 0.2, 0.88],
};

import type { TrackDef } from '../sim/track.ts';

// Gearworks Volcano: a factory on a volcano. A conveyor straight into the Gearbox (a fast left, a right hairpin up the
// climb, a belt down to a lava-edged left), the catwalk or the lava rim round the top, the kicker over the pit, and the
// tailings run to the narrow Last Gasp corner. Two giant gears roll across the road. Touch the lava and you're put back.
export const gearworks: TrackDef = {
  id: 'gearworks',
  name: 'Gearworks Volcano',
  laps: 3,
  width: 14,
  shoulder: 6,
  itemRows: [0.0893, 0.5263, 0.7960],
  props: [],
  points: [
    [-4, 0, -112], [4, 0, -56], [14, 0, -4], // the line, the conveyor straight
    [30, 0.5, 10], [56, 1.5, 6], [80, 2.5, 4], [98, 3.5, 14], [100, 4, 34], [84, 3.5, 48], [58, 2.5, 52], [30, 1, 56], // the Gearbox: the Gate, the feed leg, the Crank hairpin up the climb, the exit belt
    [0, 0, 80], [22, 1, 140], [72, 3, 162], [124, 5, 142], [146, 6, 94], // the Spillway left, round the rim
    [144, 7, 50], [140, 9, 18], [137, 11.5, 0], [134, 8, -10], [131, 4, -22], [126, 1.5, -44], // kicker over the lava
    [110, 1, -100], [80, 0, -168], [30, 0, -200], [0, 0, -160], // the tailings, the Last Gasp
  ],
  // v2.2: a raised catwalk on the inside of the long left, no rails: saves ~0.9 s clean, a fall costs ~3 s. Ends before the pit.
  branches: [{ name: 'Catwalk', from: 0.3540, to: 0.5935, offset: -24, width: 6, rise: 3, edge: 'drop', ramp: 0.45, items: [0.55],
    zones: [{ kind: 'boost', from: 0.4, to: 0.43 }, { kind: 'boost', from: 0.65, to: 0.68 }] }],
  narrows: [{ from: 0.8794, to: 0.9220, width: 8 }], // the Last Gasp: the last corner before the line
  hazards: [
    { kind: 'gear', at: 0.1689, period: 8, len: 3, wid: 0.7 }, // gear A rolls across the feed leg, before the Crank
    { kind: 'gear', at: 0.8282, period: 6, len: 3, wid: 0.7 }, // gear B rolls across the tailings run, before the Last Gasp
  ],
  zones: [
    { kind: 'belt', from: 0.0198, to: 0.0595 }, // off the line
    { kind: 'belt', from: 0.2538, to: 0.2760 }, // out of the Crank, down the hill
    { kind: 'lava', from: 0.3122, to: 0.3517, lat: [8.5, 14] }, // the Spillway: lava on the outside of the left
    { kind: 'lava', from: 0.4203, to: 0.5015, lat: [7.5, 14] }, // the rim: lava along the outside of the long left
    { kind: 'lava', from: 0.7514, to: 0.7841, lat: [7.5, 14] }, // the tailings: lava on the outside of the kink after the landing
    { kind: 'boost', from: 0.6309, to: 0.6389 }, // on the run-up: hit it and you clear the pit with room to spare
  ],
  gaps: [{ from: 0.6609, to: 0.6768, depth: 7 }], // the lava pit past the kicker's lip: 16 m, only just clearable at full speed without the pad
};

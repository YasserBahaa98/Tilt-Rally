import type { TrackDef } from '../sim/track.ts';

// Battery Boulevard: a neon city at night. Long boulevards with glowing boost pads, square city
// corners, a hump-backed bridge and a chicane between the battery towers.
export const battery: TrackDef = {
  id: 'battery',
  name: 'Battery Boulevard',
  laps: 3,
  width: 15,
  shoulder: 5,
  itemRows: [0.2, 0.5, 0.78],
  props: [],
  points: [
    [0, 0, -150], [-10, 0, -70], [1, 0, 10], [0, 0, 70], [14, 0, 122], [58, 0, 140], [150, 0, 140], [196, 1, 120], [212, 3, 75], // boulevard, round the corner
    [214, 6, 20], [212, 7, -10], [210, 5, -40], // the bridge hump
    [196, 2, -82], [160, 0, -96], [130, 0, -74], [100, 0, -96], [68, 0, -126], // chicane through the towers
    [40, 0, -178], [12, 0, -186], // back onto the boulevard
  ],
  // The back alley: narrow, walled in, with a row of item cubes and a pad at the exit. Or stay on the boulevard.
  branches: [{ name: 'Back alley', from: 0.03, to: 0.235, offset: 22, width: 5.5, ramp: 0.4, items: [0.5], zones: [{ kind: 'boost', from: 0.6, to: 0.63 }] }],
  narrows: [{ from: 0.915, to: 0.975, width: 10 }], // the last corner onto the boulevard
  hazards: [{ kind: 'tram', at: 0.37, period: 10, len: 6, wid: 1.4 }], // a tram crossing the boulevard
  zones: [
    { kind: 'boost', from: 0.05, to: 0.058, lat: [-4, 4] },
    { kind: 'boost', from: 0.3, to: 0.308, lat: [-7.5, -1] },
    { kind: 'boost', from: 0.3, to: 0.308, lat: [1, 7.5] },
  ],
};

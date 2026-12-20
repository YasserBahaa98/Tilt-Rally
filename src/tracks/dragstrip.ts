import type { TrackDef } from '../sim/track.ts';

// Drag Strip: one long, dead-straight sprint through the neon city at night. No laps, no corners on the way:
// floor it from the line to the finish gantry, with rows of item cubes along the way. Past the finish the
// road loops back along a return lane (only the lap of honour drives it).
const START = -150, FINISH_Z = 1200, RUNOFF = 160, GAP = 120; // metres: grid run-up, finish line, braking room, return-lane spacing
const END = FINISH_Z + RUNOFF, STEP = 120; // control points every STEP m keep the long sides dead straight
const strip: [number, number, number][] = [];
for (let z = 0; z < END; z += STEP) strip.push([0, 0, z]);
strip.push([0, 0, END]);
const back: [number, number, number][] = [];
for (let z = END; z > START; z -= STEP) back.push([GAP, 0, z]);
back.push([GAP, 0, START]);
const turn = (z: number, dir: 1 | -1): [number, number, number][] => [ // a wide U-turn from x=0 to x=GAP (dir 1: at the far end)
  [GAP * 0.15, 0, z + dir * 38], [GAP * 0.5, 0, z + dir * 52], [GAP * 0.85, 0, z + dir * 38],
];

export const dragstrip: TrackDef = {
  id: 'dragstrip',
  name: 'Drag Strip',
  laps: 1,
  width: 16,
  shoulder: 5,
  points: [
    ...strip,
    ...turn(FINISH_Z + RUNOFF, 1),
    ...back,
    ...turn(START, -1).reverse(),
    [0, 0, START], [0, 0, START / 2],
  ],
  finish: 0.35587, // the finish line, 1200 m from the start (test/dragstrip.test.ts checks it sits on the strip)
  itemRows: [0.0593, 0.13346, 0.20761, 0.28175], // a row every 250 m: 200, 450, 700 and 950 m
  props: [],
};

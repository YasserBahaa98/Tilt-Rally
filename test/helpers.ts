import { buildTrack, type Track, type TrackDef } from '../src/sim/track.ts';

/** A flat circle, radius 50, driven so that the outside of the circle is on the driver's right. */
export function circleDef(): TrackDef {
  const points: TrackDef['points'] = [];
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    points.push([50 * Math.cos(a), 0, -50 * Math.sin(a)]);
  }
  return { id: 'circle', name: 'Circle', laps: 3, points, width: 14, shoulder: 6, itemRows: [0.5], props: [] };
}

export function circleTrack(): Track {
  return buildTrack(circleDef());
}

/** A long loop, dead straight along +z from s = 100 to 900. width sets the road width. */
export function straightTrack(width = 14, shoulder = 6): Track {
  const points: TrackDef['points'] = [];
  for (let z = 0; z <= 1000; z += 100) points.push([0, 0, z]);
  points.push([150 + width, 0, 1100], [300 + width * 2, 0, 1000]);
  for (let z = 900; z >= 0; z -= 300) points.push([300 + width * 2, 0, z]);
  points.push([150 + width, 0, -100]);
  return buildTrack({ id: "straight", name: "Straight", laps: 3, points, width, shoulder, itemRows: [0.5], props: [] });
}

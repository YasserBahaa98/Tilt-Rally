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

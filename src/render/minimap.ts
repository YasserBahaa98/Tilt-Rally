// The minimap: the track's outline as an SVG path, fitted into a square, north up. Pure, so it's tested.
import type { Track } from '../sim/track.ts';

/** Each branch's centre line as world points (every 4 m), from where it leaves the main road to where it rejoins. */
export function branchLines(track: Track): [number, number][][] {
  return (track.def.branches ?? []).map((b, bi) => {
    const pts: [number, number][] = [];
    for (let s = b.from * track.length; s <= b.to * track.length; s += 4) {
      const p = track.at(s), o = track.branchAt(bi, s).o;
      pts.push([p.x - p.tz * o, p.z + p.tx * o]);
    }
    return pts;
  });
}

/** d: the main loop. routes: the branches as open paths (draw them under the main road). */
export function minimapPath(track: Track, size: number, pad: number): { d: string; routes: string; project(x: number, z: number): [number, number] } {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  const lines = branchLines(track);
  for (const [x, z] of [...track.samples.map((s) => [s.x, s.z]), ...lines.flat()]) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); }
  const k = (size - 2 * pad) / Math.max(x1 - x0, z1 - z0, 1);
  const ox = (size - (x1 - x0) * k) / 2, oy = (size - (z1 - z0) * k) / 2;
  // x to the right, z down the screen (the track's start straight runs up the map).
  const project = (x: number, z: number): [number, number] => [ox + (x - x0) * k, size - (oy + (z - z0) * k)];
  const pts = track.samples.filter((_, i) => i % 4 === 0).map((s) => project(s.x, s.z).map((v) => v.toFixed(1)).join(' '));
  const routes = lines.map((l) => 'M' + l.map(([x, z]) => project(x, z).map((v) => v.toFixed(1)).join(' ')).join(' L')).join(' ');
  return { d: `M${pts[0]} L${pts.slice(1).join(' L')} Z`, routes, project };
}

/** Where the road throws you into the air: crests that fall more than 3 m over the next 10 m (pit edges included). */
export function jumpsOf(track: Track): number[] {
  const out: number[] = [];
  for (let s = 0; s < track.length; s += 1) {
    if (track.at(s).y - track.at(s + 10).y > 3 && (out.length === 0 || s - out[out.length - 1] > 40)) out.push(s);
  }
  return out;
}

/** The course drawing for course select: the road, a chequered start line, and a marker at each jump. */
export function courseSvg(track: Track, size: number): string {
  const { d, routes, project } = minimapPath(track, size, size * 0.08);
  const st = track.at(0), [sx, sy] = project(st.x, st.z), a = Math.atan2(-st.tz, st.tx) * (180 / Math.PI);
  const jumps = jumpsOf(track).map((s) => {
    const p = track.at(s), [x, y] = project(p.x, p.z);
    return `<g class="jump" transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><circle r="${size * 0.045}"/><path d="M${-size * 0.022} ${size * 0.014}L0 ${-size * 0.022}L${size * 0.022} ${size * 0.014}Z"/></g>`;
  });
  const alt = routes ? `<path class="edge" d="${routes}"/><path class="road alt" d="${routes}"/>` : '';
  return `<svg viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">${alt}<path class="edge" d="${d}"/><path class="road" d="${d}"/>`
    + `<g class="start" transform="translate(${sx.toFixed(1)} ${sy.toFixed(1)}) rotate(${a.toFixed(0)})"><rect x="${-size * 0.012}" y="${-size * 0.04}" width="${size * 0.024}" height="${size * 0.08}"/></g>`
    + jumps.join('') + '</svg>';
}

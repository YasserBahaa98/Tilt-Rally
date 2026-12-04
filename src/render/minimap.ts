// The minimap: the track's outline as an SVG path, fitted into a square, north up. Pure, so it's tested.
import type { Track } from '../sim/track.ts';

export function minimapPath(track: Track, size: number, pad: number): { d: string; project(x: number, z: number): [number, number] } {
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
  for (const s of track.samples) { x0 = Math.min(x0, s.x); x1 = Math.max(x1, s.x); z0 = Math.min(z0, s.z); z1 = Math.max(z1, s.z); }
  const k = (size - 2 * pad) / Math.max(x1 - x0, z1 - z0, 1);
  const ox = (size - (x1 - x0) * k) / 2, oy = (size - (z1 - z0) * k) / 2;
  // x to the right, z down the screen (the track's start straight runs up the map).
  const project = (x: number, z: number): [number, number] => [ox + (x - x0) * k, size - (oy + (z - z0) * k)];
  const pts = track.samples.filter((_, i) => i % 4 === 0).map((s) => project(s.x, s.z).map((v) => v.toFixed(1)).join(' '));
  return { d: `M${pts[0]} L${pts.slice(1).join(' L')} Z`, project };
}

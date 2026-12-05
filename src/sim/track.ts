// A track is data: a closed centre line plus widths and features. This turns it into
// 1 m samples the sim can project karts onto (distance along the lap, and offset from the centre).
import { CatmullRomCurve3, Vector3 } from 'three';

export interface TrackDef {
  id: string;
  name: string;
  laps: number;
  points: [x: number, y: number, z: number][]; // closed loop of control points, metres, y = height
  width: number; // road width
  shoulder: number; // drivable off-road strip beyond each road edge, before the wall
  itemRows: number[]; // fractions of lap length (0..1) where a row of item cubes sits
  props: { kind: 'palm' | 'rock' | 'hut'; every: number; offset: number }[]; // instanced along both sides
  /** Surface zones: boost pads, ice, conveyor belts, lava. from/to: lap fractions (to < from wraps); lat: lateral range, default the road (lava: wall to wall). */
  zones?: { kind: ZoneKind; from: number; to: number; lat?: [number, number] }[];
  /** Pits across the whole road: the ground drops `depth` metres below the lower lip into lava between from and to (lap fractions). Jump them. */
  gaps?: { from: number; to: number; depth: number }[];
}
export type ZoneKind = 'boost' | 'ice' | 'belt' | 'lava';
/** (tx, tz) is the unit tangent in the ground plane; s is the distance along the lap. */
export interface Sample { x: number; y: number; z: number; tx: number; tz: number; s: number }
/** lateral: + is right of travel. The right of travel is (-tz, tx) with y up, as in three.js. */
export interface Projection { i: number; s: number; lateral: number; y: number }
export interface Track {
  def: TrackDef;
  samples: Sample[];
  length: number;
  halfWidth: number;
  wall: number;
  project(x: number, z: number, hint?: number): Projection;
  at(s: number): Sample;
  zoneAt(s: number, lateral: number): ZoneKind | null;
  /** Inside a pit (at any lateral position)? */
  gapAt(s: number): boolean;
}

const WINDOW = 40;

export function buildTrack(def: TrackDef): Track {
  const curve = new CatmullRomCurve3(def.points.map(([x, y, z]) => new Vector3(x, y, z)), true, 'centripetal');
  const length = curve.getLength();
  const n = Math.max(8, Math.round(length));
  const step = length / n;
  const pts = curve.getSpacedPoints(n).slice(0, n); // closed: the last point repeats the first
  const samples: Sample[] = pts.map((p, i) => {
    const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
    const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1;
    return { x: p.x, y: p.y, z: p.z, tx: dx / d, tz: dz / d, s: i * step };
  });
  const halfWidth = def.width / 2;
  const frac = (d: number) => (((d / length) % 1) + 1) % 1;
  const gapAt = (d: number) => { const f = frac(d); return (def.gaps ?? []).some((g) => (g.from <= g.to ? f >= g.from && f <= g.to : f >= g.from || f <= g.to)); };
  // Pits: the ground inside drops to `depth` below the lower lip, with sheer sides.
  for (const g of def.gaps ?? []) {
    const lip = (f: number) => samples[((Math.round(f * n) % n) + n) % n].y;
    const floor = Math.min(lip(g.from - 2 / n), lip(g.to + 2 / n)) - g.depth;
    for (const p of samples) if (gapAt(p.s)) p.y = floor;
  }

  const dist2 = (i: number, x: number, z: number) => (samples[i].x - x) ** 2 + (samples[i].z - z) ** 2;

  function project(x: number, z: number, hint?: number): Projection {
    let best = 0, bestD = Infinity;
    const from = hint === undefined ? 0 : hint - WINDOW;
    const count = hint === undefined ? n : WINDOW * 2 + 1;
    for (let k = 0; k < count; k++) {
      const i = (((from + k) % n) + n) % n;
      const d = dist2(i, x, z);
      if (d < bestD) { bestD = d; best = i; }
    }
    // Refine on the segment towards the closer neighbour.
    const prev = (best - 1 + n) % n, next = (best + 1) % n;
    const [i0, i1] = dist2(next, x, z) < dist2(prev, x, z) ? [best, next] : [prev, best];
    const a = samples[i0], b = samples[i1];
    const sx = b.x - a.x, sz = b.z - a.z, len2 = sx * sx + sz * sz || 1;
    const t = Math.min(1, Math.max(0, ((x - a.x) * sx + (z - a.z) * sz) / len2));
    const px = a.x + sx * t, pz = a.z + sz * t;
    const tx = a.tx + (b.tx - a.tx) * t, tz = a.tz + (b.tz - a.tz) * t, tl = Math.hypot(tx, tz) || 1;
    const lateral = ((x - px) * -tz + (z - pz) * tx) / tl;
    return { i: best, s: (i0 * step + step * t) % length, lateral, y: a.y + (b.y - a.y) * t };
  }

  function at(s: number): Sample {
    const w = ((s % length) + length) % length;
    const f = w / step, i0 = Math.floor(f) % n, i1 = (i0 + 1) % n, t = f - Math.floor(f);
    const a = samples[i0], b = samples[i1];
    const tx = a.tx + (b.tx - a.tx) * t, tz = a.tz + (b.tz - a.tz) * t, tl = Math.hypot(tx, tz) || 1;
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t, tx: tx / tl, tz: tz / tl, s: w };
  }

  const wall = halfWidth + def.shoulder;
  function zoneAt(s: number, lateral: number): ZoneKind | null {
    const zs = def.zones;
    if (gapAt(s) && Math.abs(lateral) <= wall + 1) return 'lava';
    if (!zs) return null;
    const f = frac(s);
    for (const z of zs) {
      const inS = z.from <= z.to ? f >= z.from && f <= z.to : f >= z.from || f <= z.to;
      const [lo, hi] = z.lat ?? (z.kind === 'lava' ? [-wall - 1, wall + 1] : [-halfWidth, halfWidth]);
      if (inS && lateral >= lo && lateral <= hi) return z.kind;
    }
    return null;
  }

  return { def, samples, length, halfWidth, wall, project, at, zoneAt, gapAt };
}

// A track is data: a closed centre line plus widths and features. This turns it into
// 1 m samples the sim can project karts onto (distance along the lap, and offset from the centre).
import { CatmullRomCurve3, Vector3 } from 'three';

export interface TrackDef {
  id: string;
  name: string;
  laps: number;
  /** A sprint: the race is one run that ends here (lap fraction) instead of at the start line. Laps are ignored. */
  finish?: number;
  points: [x: number, y: number, z: number][]; // closed loop of control points, metres, y = height
  width: number; // road width
  shoulder: number; // drivable off-road strip beyond each road edge, before the wall
  itemRows: number[]; // fractions of lap length (0..1) where a row of item cubes sits
  props: { kind: 'palm' | 'rock' | 'hut'; every: number; offset: number }[]; // instanced along both sides
  /** Surface zones: boost pads, ice, conveyor belts, lava. from/to: lap fractions (to < from wraps); lat: lateral range, default the road (lava: wall to wall). */
  zones?: { kind: ZoneKind; from: number; to: number; lat?: [number, number] }[];
  /** Pits across the whole road: the ground drops `depth` metres below the lower lip into lava between from and to (lap fractions). Jump them. */
  gaps?: { from: number; to: number; depth: number }[];
  /** Alternate routes beside the main road (see BranchDef). Never over a pit. */
  branches?: BranchDef[];
  /** Narrower stretches of the main road: `width` between from and to (lap fractions), easing in and out over ~20 m. */
  narrows?: { from: number; to: number; width: number }[];
  /** Moving hazards: something crossing the road at `at` (lap fraction), side to side every `period` seconds. */
  hazards?: HazardDef[];
}
/** A second road beside the main one between from and to (lap fractions, from < to). It swings out to
 *  `offset` metres (+ right of travel) and back, rising `rise` m once it's clear of the main road. Lap
 *  distance on it is the main road's, so progress, places and laps just work. edge 'drop': no walls,
 *  go over the side and you fall (into lava if `lava`). zones, items and gaps: fractions along the branch.
 *  gaps: holes in the branch road to jump (too slow and you drop in). */
export interface BranchDef {
  name: string; from: number; to: number; offset: number; width: number; rise?: number; ramp?: number;
  edge?: 'wall' | 'drop'; lava?: boolean;
  zones?: { kind: ZoneKind; from: number; to: number }[];
  items?: number[];
  gaps?: { from: number; to: number }[];
}
/** len: half its length across the road (the way it moves), wid: half its width along the road. */
export interface HazardDef { kind: 'jeep' | 'tram' | 'groomer' | 'gear'; at: number; period: number; len: number; wid: number }
export type ZoneKind = 'boost' | 'ice' | 'belt' | 'lava';
/** A drivable strip across the track at some s: lo..hi lateral (walls or drops at the ends), raised dy m. */
export interface Lane { route: number; lo: number; hi: number; centre: number; half: number; dy: number; drop: boolean; lava: boolean }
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
  zoneAt(s: number, lateral: number, route?: number): ZoneKind | null;
  /** Inside a pit (at any lateral position)? */
  gapAt(s: number): boolean;
  /** Route 0 is the main road, route b + 1 is branch b. */
  routes: number;
  /** Main road half width at s (narrows included). */
  halfWidthAt(s: number): number;
  /** Main road wall distance from the centre at s (narrows included). */
  wallAt(s: number): number;
  /** Every lane at s: the main road, then any branch that is there. */
  lanes(s: number): Lane[];
  /** The lane at (s, lateral), staying on `route` where it can and only switching where lanes overlap. Null: between lanes. */
  laneAt(s: number, lateral: number, route?: number): Lane | null;
  /** Keep a point on its lane: clamps lateral to the lane's edge (side: which edge, 0 = inside). A drop edge isn't clamped. */
  confine(s: number, lateral: number, route?: number): { lane: Lane; lateral: number; side: -1 | 0 | 1 };
  /** Branch centre offset and rise at s (0, 0 outside it). */
  branchAt(b: number, s: number): { o: number; dy: number; on: boolean };
  /** Over a hole in branch b's road at s? */
  branchGapAt(b: number, s: number): boolean;

  /** Not on any road (and its shoulder) within margin m: for scenery. */
  clear(x: number, z: number, margin: number): boolean;
}

const smoothstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const BRANCH_SHOULDER = 1.2; // a branch's drivable strip past its road edge
const NARROW_SHOULDER = 1.5; // the shoulder left in a narrow stretch
const LIFT_RUN = 6; // metres of road per metre a branch rises or falls (v2.3: a 6 m climb was a 20 m wall)
/** A no-walls branch (a ledge) is only a drop where it stands this high: lower, it sits on the grass and its edge holds (owner, 2026-12-10). */
export const LEDGE_MIN = 1.5;
/** The ground under a ledge sits this far below it (never below the main road's ground). */
export const LEDGE_DROP = 4;
/** Height of the ground drawn under a ledge raised dy, over the main road's height there. */
export const ledgeFloor = (dy: number) => Math.max(0, dy - LEDGE_DROP) - 0.5;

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
  const gapList = def.gaps ?? [];
  const gapAt = (d: number) => {
    const f = frac(d);
    for (const g of gapList) if (g.from <= g.to ? f >= g.from && f <= g.to : f >= g.from || f <= g.to) return true;
    return false;
  };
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
    const toNext = dist2(next, x, z) < dist2(prev, x, z), i0 = toNext ? best : prev, i1 = toNext ? next : best;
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

  // Narrow stretches: the road narrows and the walls close in (the shoulder shrinks to NARROW_SHOULDER).
  // narrowAt(d) sets nk (0..1 how far into a narrow) and nw (its road width): scratch values, not a fresh object per call.
  const narrowList = def.narrows ?? [];
  let nk = 0, nw = def.width;
  const narrowAt = (d: number) => {
    nk = 0; nw = def.width;
    for (const nr of narrowList) {
      const s0 = nr.from * length, s1 = nr.to * length, x = (((d - s0) % length) + length) % length, span = (((s1 - s0) % length) + length) % length;
      const xs = x > span + 20 ? x - length : x, k = smoothstep(-20, 0, xs) * smoothstep(-20, 0, span - xs);
      if (k > nk) { nk = k; nw = nr.width; }
    }
  };
  const halfWidthAt = (d: number) => { narrowAt(d); return (def.width + (nw - def.width) * nk) / 2; };
  const wallAt = (d: number) => halfWidthAt(d) + def.shoulder + (NARROW_SHOULDER - def.shoulder) * nk; // nk: set by halfWidthAt's narrowAt(d)

  // Branches: offset swings out over `ramp` of the branch and back; the rise only starts once the
  // branch is clear of the main road, so where the two overlap they're level.
  const branches = (def.branches ?? []).map((b) => {
    const s0 = b.from * length, s1 = b.to * length, ramp = b.ramp ?? 0.3, half = b.width / 2 + BRANCH_SHOULDER;
    const ease = (u: number) => smoothstep(0, ramp, u) * smoothstep(0, ramp, 1 - u);
    let sep = 0.5;
    for (let u = 0; u <= 0.5; u += 0.002) if (Math.abs(b.offset) * ease(u) - half > halfWidth + def.shoulder + 3) { sep = u; break; } // the divider starts 3 m wide
    if (b.rise && sep >= 0.5) throw new Error(`branch ${b.name} never clears the main road`);
    const up = Math.max(0.1, (LIFT_RUN * Math.abs(b.rise ?? 0)) / (s1 - s0));
    if (sep + up > 0.5) throw new Error(`branch ${b.name} has no room to climb ${b.rise} m`);
    const lift = (u: number) => smoothstep(sep, sep + up, u) * smoothstep(sep, sep + up, 1 - u);
    return { def: b, s0, s1, half, ease, lift, sep, up };
  });
  function branchAt(bi: number, d: number) {
    const b = branches[bi], w = ((d % length) + length) % length;
    if (!b || w <= b.s0 || w >= b.s1) return { o: 0, dy: 0, on: false };
    const u = (w - b.s0) / (b.s1 - b.s0);
    return { o: b.def.offset * b.ease(u), dy: (b.def.rise ?? 0) * b.lift(u), on: true };
  }
  function lanes(d: number): Lane[] {
    const hw = halfWidthAt(d), wl = wallAt(d), out: Lane[] = [{ route: 0, lo: -wl, hi: wl, centre: 0, half: hw, dy: 0, drop: false, lava: false }];
    branches.forEach((b, bi) => {
      const at = branchAt(bi, d);
      if (!at.on) return;
      let lo = at.o - b.half, hi = at.o + b.half;
      // The mouth (until the divider starts): the branch funnels in from the main road's edge, so there's never a gap to fall in.
      const u = (((d % length) + length) % length - b.s0) / (b.s1 - b.s0);
      if (u < b.sep || u > 1 - b.sep) { if (b.def.offset > 0) lo = Math.min(lo, out[0].hi); else hi = Math.max(hi, out[0].lo); }
      // On the way back down to the join its edges hold (v2.3, owner playtest 2026-12-10: cutting across to the main road
      // dropped you onto the grass and sent you back). Up top it stays a drop.
      const down = u > 0.5 && at.dy < (b.def.rise ?? 0) - 0.01;
      out.push({ route: bi + 1, lo, hi, centre: at.o, half: b.def.width / 2, dy: at.dy, drop: b.def.edge === 'drop' && at.dy >= LEDGE_MIN && !down, lava: !!b.def.lava });
    });
    return out;
  }
  const overlap = (a: Lane, b: Lane) => a.lo <= b.hi && b.lo <= a.hi;
  function laneAt(d: number, lateral: number, route = 0): Lane | null {
    const ls = lanes(d), own = ls.find((l) => l.route === route) ?? ls[0];
    // Where a branch overlaps the main road (its mouth and its exit), anyone on the main road's strip is on the main road.
    if (own.route > 0 && lateral >= ls[0].lo && lateral <= ls[0].hi) return ls[0];
    if (lateral >= own.lo && lateral <= own.hi) return own;
    let best: Lane | null = null;
    for (const l of ls) if (l !== own && lateral >= l.lo && lateral <= l.hi && overlap(l, own) && (!best || Math.abs(lateral - l.centre) < Math.abs(lateral - best.centre))) best = l;
    return best;
  }
  function confine(d: number, lateral: number, route = 0): { lane: Lane; lateral: number; side: -1 | 0 | 1 } {
    const hit = laneAt(d, lateral, route);
    if (hit) return { lane: hit, lateral, side: 0 };
    const ls = lanes(d), own = ls.find((l) => l.route === route) ?? ls[0];
    const side = lateral < own.lo ? -1 : 1;
    return { lane: own, lateral: own.drop ? lateral : side < 0 ? own.lo : own.hi, side };
  }
  const clear = (x: number, z: number, margin: number) => {
    const p = project(x, z);
    return lanes(p.s).every((l) => p.lateral < l.lo - margin || p.lateral > l.hi + margin);
  };

  // Main-road zones with their lateral range resolved once (not an array per zone per call); rebuilt if def.zones is replaced.
  let zoneSrc: TrackDef['zones'] | null = null, zoneList: { kind: ZoneKind; from: number; to: number; lo: number; hi: number }[] = [];
  const mainZones = () => {
    if (def.zones !== zoneSrc) {
      zoneSrc = def.zones;
      zoneList = (def.zones ?? []).map((z) => {
        const [lo, hi] = z.lat ?? (z.kind === 'lava' ? [-wall - 1, wall + 1] : [-halfWidth, halfWidth]);
        return { kind: z.kind, from: z.from, to: z.to, lo, hi };
      });
    }
    return zoneList;
  };
  function zoneAt(s: number, lateral: number, route = 0): ZoneKind | null {
    if (route > 0) {
      const b = branches[route - 1], at = b && branchAt(route - 1, s);
      if (!b || !at.on) return zoneAt(s, lateral, 0);
      const u = (((s % length) + length) % length - b.s0) / (b.s1 - b.s0);
      for (const z of b.def.zones ?? []) if (u >= z.from && u <= z.to && Math.abs(lateral - at.o) <= b.def.width / 2) return z.kind;
      return null;
    }
    if (gapAt(s) && Math.abs(lateral) <= wall + 1) return 'lava';
    const zs = mainZones();
    if (!zs.length) return null;
    const f = frac(s);
    for (const z of zs) {
      const inS = z.from <= z.to ? f >= z.from && f <= z.to : f >= z.from || f <= z.to;
      if (inS && lateral >= z.lo && lateral <= z.hi) return z.kind;
    }
    return null;
  }

  function branchGapAt(bi: number, d: number): boolean {
    const b = branches[bi], w = ((d % length) + length) % length;
    if (!b || w <= b.s0 || w >= b.s1) return false;
    const u = (w - b.s0) / (b.s1 - b.s0);
    return (b.def.gaps ?? []).some((g) => u >= g.from && u <= g.to);
  }

  return { def, samples, length, halfWidth, wall, project, at, zoneAt, gapAt, routes: branches.length + 1, halfWidthAt, wallAt, lanes, laneAt, confine, branchAt, branchGapAt, clear };
}

/** At s, does a branch open off the main road on this side (-1 left, +1 right)? True across its mouth and exit,
 *  where its lane reaches the main road's wall: no wall, fence or kerb belongs there. */
export function branchMouth(track: Track, s: number, side: number): boolean {
  return track.lanes(s).some((l) => l.route > 0 && Math.sign(track.def.branches![l.route - 1].offset) === side
    && (side > 0 ? l.lo <= track.wallAt(s) + 0.01 : l.hi >= -track.wallAt(s) - 0.01));
}

/** Where a moving hazard is at time t (s): it waits off one side of the road, crosses, waits off the other. */
export function hazardAt(track: Track, h: HazardDef, t: number) {
  const s = h.at * track.length, p = track.at(s), reach = track.halfWidthAt(s) + track.def.shoulder + 6;
  const phase = Math.sin((t / h.period) * Math.PI * 2), lateral = reach * Math.max(-1, Math.min(1, phase * 1.6));
  const moving = Math.cos((t / h.period) * Math.PI * 2) * (Math.abs(phase * 1.6) < 1 ? 1 : 0);
  return { x: p.x - p.tz * lateral, y: p.y, z: p.z + p.tx * lateral, s, lateral, dir: Math.sign(moving), heading: Math.atan2(-p.tz, p.tx) };
}

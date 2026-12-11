// Items: Nitro, Bounce Orb, Sticky Mine, Homing Drone, Shield, Power Surge, Comet Ride. Odds depend
// on race position, so the leaders get defensive picks and the back of the pack gets catch-up ones.
// Items that act on other karts or the race (Power Surge, Comet Ride) are applied by the Race.
// Spec: design/quick-specs/items-comet-magnet-emp-2026-12-11.md (EMP and Magnet removed, Comet Ride added; Nitro stacking, revision 4).
import { BOOST_CHAIN_MAX, DT, type KartState } from './kart.ts';
import type { Track } from './track.ts';

export type ItemKind = 'nitro' | 'orb' | 'mine' | 'drone' | 'shield' | 'surge' | 'comet';
type Bucket = 'front' | 'mid' | 'back';

/** Comet Ride is not in this table: only last place (or a kart about to be lapped) can roll it, weighted by its gap (cometWeight). */
export const ODDS: Record<Bucket, Partial<Record<ItemKind, number>>> = {
  front: { nitro: 3, orb: 3, mine: 3, shield: 2, drone: 1 }, // v2.2: fewer shields up front (they also block Surge)
  mid: { nitro: 4, orb: 4, mine: 2, drone: 3, shield: 1 },
  back: { nitro: 4, orb: 2, drone: 3, surge: 1.5 }, // plus the Comet Ride for last place (cometWeight)
};

/** Comet Ride (revision 2): least speed (x top), the most seconds it takes, where it leaves you (COMET_CONTEND seconds of the
 *  rider's top speed behind the leader, or COMET_PAST m past the kart in cometPlace if that is further on), the stop short of
 *  the leader (m), guard seconds on exit, the lapped share of a lap, and the odds weight (COMET_BASE plus one per
 *  COMET_WEIGHT_SECS behind the leader, up to COMET_WEIGHT_MAX). */
export const COMET_SPEED = 1.5, COMET_MAX = 8, COMET_CONTEND = 2.5, COMET_PAST = 8, COMET_CAP = 20, COMET_GUARD = 1, COMET_FASTEST = 6;
export const COMET_LAPPED = 0.75, COMET_BASE = 3, COMET_WEIGHT_SECS = 8, COMET_WEIGHT_MAX = 6;
/** The worst place a Comet Ride leaves you in (when the field is bunched): two thirds of the way back, never better than 2nd. */
export const cometPlace = (count: number) => Math.max(2, Math.ceil((count * 2) / 3));
/** The Comet Ride odds weight: 0 unless last place or about to be lapped, and more than COMET_CONTEND s behind (closer, you
 *  are already in contention: it would have nowhere to take you). Never alone. */
export function cometWeight(place: number, count: number, gapSecs: number, gapLaps: number): number {
  if (count < 2 || gapSecs <= COMET_CONTEND || (place < count && gapLaps < COMET_LAPPED)) return 0;
  return Math.min(COMET_WEIGHT_MAX, COMET_BASE + gapSecs / COMET_WEIGHT_SECS);
}

export const HIT_SPIN = 1.0; // seconds
export const BOX_RESPAWN = 180; // ticks
const NITRO = 1.2; // seconds of boost
/** A Nitro fired while already boosting adds this share of a Nitro, up to BOOST_CHAIN_MAX (spec revision 4). */
export const NITRO_STACK = 0.6;
const ORB_SPEED = 30, ORB_LIFE = 360, ORB_GRACE = 20, ORB_RADIUS = 1.6;
const MINE_ARM = 30, MINE_RADIUS = 1.8;
const DRONE_SPEED = 64, DRONE_LIFE = 480, DRONE_RADIUS = 1.8;
export const SHIELD = 5, SURGE = 4; // seconds

/** Place 1 = front; the last third (rounded up) = back; a solo racer is mid. */
export function bucket(place: number, count: number): Bucket {
  if (count <= 1) return 'mid';
  if (place === 1) return 'front';
  return place > count - Math.ceil(count / 3) ? 'back' : 'mid';
}

/** comet: the Comet Ride's odds weight for this kart (cometWeight), added to its bucket. */
export function rollItem(place: number, count: number, rng: () => number, comet = 0): { kind: ItemKind; uses: number } {
  const b = bucket(place, count);
  const odds = ([...Object.entries(ODDS[b]), ['comet', comet]] as [ItemKind, number][]).filter(([, w]) => w > 0);
  let r = rng() * odds.reduce((sum, [, w]) => sum + w, 0);
  let kind = odds[odds.length - 1][0];
  for (const [k, w] of odds) if ((r -= w) < 0) { kind = k; break; }
  return { kind, uses: kind === 'nitro' && b === 'back' ? 3 : 1 };
}

export interface Box { x: number; z: number; y: number; hidden: number } // hidden: ticks until it reappears

/** 5 cubes across the road at each item row (3 across a branch's road at each of its rows). */
export function placeBoxes(track: Track): Box[] {
  const boxes: Box[] = [];
  for (const f of track.def.itemRows) {
    const p = track.at(f * track.length), hw = track.halfWidthAt(p.s);
    for (const lat of [-0.7, -0.35, 0, 0.35, 0.7]) {
      const l = lat * hw;
      boxes.push({ x: p.x - p.tz * l, z: p.z + p.tx * l, y: p.y + 1, hidden: 0 });
    }
  }
  (track.def.branches ?? []).forEach((b, bi) => {
    for (const u of b.items ?? []) {
      const s = (b.from + (b.to - b.from) * u) * track.length, p = track.at(s), at = track.branchAt(bi, s);
      for (const lat of [-0.6, 0, 0.6]) {
        const l = at.o + lat * b.width / 2;
        boxes.push({ x: p.x - p.tz * l, z: p.z + p.tx * l, y: p.y + at.dy + 1, hidden: 0 });
      }
    }
  });
  return boxes;
}

export interface Shot { kind: 'orb' | 'mine' | 'drone'; owner: number; x: number; z: number; y: number; dx: number; dz: number; age: number; i: number; target: number; route: number }

/** Where a shot is: projection, kept on its lane (pushed back off walls; over a drop it just carries on). */
function onLane(s: Shot, track: Track, inset = 0) {
  const p = track.project(s.x, s.z, s.i), c = track.confine(p.s, p.lateral, s.route);
  s.i = p.i; s.route = c.lane.route;
  let lat = c.lateral;
  if (!c.lane.drop) lat = Math.min(c.lane.hi - inset, Math.max(c.lane.lo + inset, lat));
  const t = track.samples[p.i], over = p.lateral - lat;
  if (over !== 0) { s.x -= -t.tz * over; s.z -= t.tx * over; }
  return { p, lane: c.lane, side: Math.sign(over) };
}

/** Hit a kart: a shield soaks it up (and goes), otherwise a spin-out. Returns whether it landed. */
export function hitKart(k: KartState): boolean {
  if (k.guard > 0 || k.comet > 0) return false; // just back from the lava, or riding a comet: untouchable
  if (k.spin > 0 || k.immune > 0) return false; // spinning out, or just after: no chain-stuns
  if (k.shield > 0) { k.shield = 0; return false; }
  k.spin = HIT_SPIN;
  k.speed *= 0.3;
  k.boost = 0;
  return true;
}

/** Use an item on yourself or put a shot on the track. target: the kart a drone chases (-1: none).
 *  Power Surge and Comet Ride return null: the Race applies them. */
export function fire(kind: ItemKind, k: KartState, owner: number, backward: boolean, track: Track, target = -1): Shot | null {
  if (kind === 'nitro') {
    k.boost = k.boost > 0 ? Math.max(k.boost, Math.min(BOOST_CHAIN_MAX, k.boost + NITRO * NITRO_STACK)) : NITRO;
    return null;
  }
  if (kind === 'shield') { k.shield = SHIELD; return null; }
  if (kind === 'surge' || kind === 'comet') return null;
  const fx = Math.sin(k.heading), fz = Math.cos(k.heading);
  const dir = kind === 'mine' || (backward && kind === 'orb') ? -1 : 1;
  const off = kind === 'mine' ? 3 : 2.5;
  const speed = kind === 'mine' ? 0 : kind === 'drone' ? DRONE_SPEED : backward ? ORB_SPEED : Math.max(0, k.speed) + ORB_SPEED;
  const shot: Shot = { kind, owner, x: k.x + fx * off * dir, z: k.z + fz * off * dir, y: 0, dx: fx * speed * dir, dz: fz * speed * dir, age: 0, i: k.i, target: kind === 'drone' ? target : -1, route: k.route };
  // Never drop or launch it outside the walls: pull it back onto its lane.
  const { p, lane } = onLane(shot, track, 0.5);
  if (kind === 'mine' && lane.route > 0 && track.branchGapAt(lane.route - 1, p.s)) return null; // dropped over a hole: it falls in
  shot.y = p.y + lane.dy + (kind === 'drone' ? 1.5 : 0.5);
  return shot;
}

/** Advance shots one tick: move and bounce orbs, arm mines, apply hits. Mutates shots and karts. */
/** Moves the shots one tick. Returns each kart reached: block is true when its shield soaked the shot instead. */
export function stepShots(shots: Shot[], karts: KartState[], track: Track): { hit: number; by: number; kind: Shot['kind']; block: boolean }[] {
  const hits: { hit: number; by: number; kind: Shot['kind']; block: boolean }[] = [];
  for (let n = shots.length - 1; n >= 0; n--) {
    const s = shots[n];
    s.age++;
    if (s.kind === 'drone') {
      // Fly straight at the target (or straight on, with none), kept inside the walls.
      if (s.age > DRONE_LIFE) { shots.splice(n, 1); continue; }
      const t = karts[s.target];
      if (t) {
        const dx = t.x - s.x, dz = t.z - s.z, d = Math.hypot(dx, dz) || 1;
        s.dx = (dx / d) * DRONE_SPEED; s.dz = (dz / d) * DRONE_SPEED;
      }
      s.x += s.dx * DT; s.z += s.dz * DT;
      const { p, lane } = onLane(s, track);
      if (!track.gapAt(p.s) || s.route > 0) s.y = p.y + lane.dy + 1.5;
    } else if (s.kind === 'orb') {
      if (s.age > ORB_LIFE) { shots.splice(n, 1); continue; }
      s.x += s.dx * DT;
      s.z += s.dz * DT;
      const { p, lane, side } = onLane(s, track);
      if (!track.gapAt(p.s) || s.route > 0) s.y = p.y + lane.dy + 0.5; // over a pit it glides across at lip height, not down into the lava
      if (side !== 0) {
        // Mirror the sideways part of the velocity off the wall.
        const t = track.samples[p.i], rx = -t.tz, rz = t.tx;
        const vr = s.dx * rx + s.dz * rz;
        if (vr * side > 0) { s.dx -= 2 * vr * rx; s.dz -= 2 * vr * rz; }
      }
    }
    const armed = s.kind === 'mine' ? s.age >= MINE_ARM : true;
    if (!armed) continue;
    const r = s.kind === 'orb' ? ORB_RADIUS : s.kind === 'drone' ? DRONE_RADIUS : MINE_RADIUS;
    const j = karts.findIndex((k, idx) =>
      !(s.kind !== 'mine' && idx === s.owner && s.age < ORB_GRACE) &&
      !(s.kind === 'drone' && s.target >= 0 && idx !== s.target) && !(k.guard > 0 || k.comet > 0 || k.spin > 0 || k.immune > 0) && // guarded, on a comet, spinning or just spun: shots pass through
      (k.x - s.x) ** 2 + (k.z - s.z) ** 2 < r * r && Math.abs(k.y - s.y) < 2.5);
    if (j < 0) continue;
    shots.splice(n, 1);
    const shielded = karts[j].shield > 0;
    if (hitKart(karts[j]) || shielded) hits.push({ hit: j, by: s.owner, kind: s.kind, block: shielded });
  }
  return hits;
}

// Items for the slice: Nitro, Bounce Orb, Sticky Mine. Odds depend on race position, so the
// leaders get defensive picks and the back of the pack gets catch-up ones.
import { DT, type KartState } from './kart.ts';
import type { Track } from './track.ts';

export type ItemKind = 'nitro' | 'orb' | 'mine';
type Bucket = 'front' | 'mid' | 'back';

export const ODDS: Record<Bucket, Record<ItemKind, number>> = {
  front: { nitro: 2, orb: 3, mine: 5 },
  mid: { nitro: 3, orb: 4, mine: 3 },
  back: { nitro: 6, orb: 3, mine: 1 },
};

export const HIT_SPIN = 1.0; // seconds
export const BOX_RESPAWN = 180; // ticks
const NITRO = 1.2; // seconds of boost
const ORB_SPEED = 30, ORB_LIFE = 360, ORB_GRACE = 20, ORB_RADIUS = 1.6;
const MINE_ARM = 30, MINE_RADIUS = 1.8;

/** Place 1 = front; the last third (rounded up) = back; a solo racer is mid. */
export function bucket(place: number, count: number): Bucket {
  if (count <= 1) return 'mid';
  if (place === 1) return 'front';
  return place > count - Math.ceil(count / 3) ? 'back' : 'mid';
}

export function rollItem(place: number, count: number, rng: () => number): { kind: ItemKind; uses: number } {
  const b = bucket(place, count);
  const odds = Object.entries(ODDS[b]) as [ItemKind, number][];
  let r = rng() * odds.reduce((sum, [, w]) => sum + w, 0);
  let kind = odds[odds.length - 1][0];
  for (const [k, w] of odds) if ((r -= w) < 0) { kind = k; break; }
  return { kind, uses: kind === 'nitro' && b === 'back' ? 3 : 1 };
}

export interface Box { x: number; z: number; y: number; hidden: number } // hidden: ticks until it reappears

/** 5 cubes across the road at each item row. */
export function placeBoxes(track: Track): Box[] {
  const boxes: Box[] = [];
  for (const f of track.def.itemRows) {
    const p = track.at(f * track.length);
    for (const lat of [-0.7, -0.35, 0, 0.35, 0.7]) {
      const l = lat * track.halfWidth;
      boxes.push({ x: p.x - p.tz * l, z: p.z + p.tx * l, y: p.y + 1, hidden: 0 });
    }
  }
  return boxes;
}

export interface Shot { kind: 'orb' | 'mine'; owner: number; x: number; z: number; y: number; dx: number; dz: number; age: number; i: number }

/** Use an item. Nitro acts at once (returns null); orbs and mines go on the track. */
export function fire(kind: ItemKind, k: KartState, owner: number, backward: boolean, track: Track): Shot | null {
  if (kind === 'nitro') { k.boost = Math.max(k.boost, NITRO); return null; }
  const fx = Math.sin(k.heading), fz = Math.cos(k.heading);
  const dir = kind === 'mine' || backward ? -1 : 1;
  const off = kind === 'mine' ? 3 : 2.5;
  const x = k.x + fx * off * dir, z = k.z + fz * off * dir;
  const speed = kind === 'mine' ? 0 : backward ? ORB_SPEED : Math.max(0, k.speed) + ORB_SPEED;
  const p = track.project(x, z, k.i);
  return { kind, owner, x, z, y: p.y + 0.5, dx: fx * speed * dir, dz: fz * speed * dir, age: 0, i: p.i };
}

/** Advance shots one tick: move and bounce orbs, arm mines, apply hits. Mutates shots and karts. */
export function stepShots(shots: Shot[], karts: KartState[], track: Track): { hit: number; by: number; kind: Shot['kind'] }[] {
  const hits: { hit: number; by: number; kind: Shot['kind'] }[] = [];
  for (let n = shots.length - 1; n >= 0; n--) {
    const s = shots[n];
    s.age++;
    if (s.kind === 'orb') {
      if (s.age > ORB_LIFE) { shots.splice(n, 1); continue; }
      s.x += s.dx * DT;
      s.z += s.dz * DT;
      const p = track.project(s.x, s.z, s.i);
      s.i = p.i;
      s.y = p.y + 0.5;
      if (Math.abs(p.lateral) > track.wall) {
        // Mirror the sideways part of the velocity and step back inside.
        const t = track.samples[p.i], rx = -t.tz, rz = t.tx, side = Math.sign(p.lateral);
        const vr = s.dx * rx + s.dz * rz;
        if (vr * side > 0) { s.dx -= 2 * vr * rx; s.dz -= 2 * vr * rz; }
        const over = Math.abs(p.lateral) - track.wall;
        s.x -= rx * side * over;
        s.z -= rz * side * over;
      }
    }
    const armed = s.kind === 'mine' ? s.age >= MINE_ARM : true;
    if (!armed) continue;
    const r = s.kind === 'orb' ? ORB_RADIUS : MINE_RADIUS;
    const j = karts.findIndex((k, idx) =>
      !(s.kind === 'orb' && idx === s.owner && s.age < ORB_GRACE) &&
      (k.x - s.x) ** 2 + (k.z - s.z) ** 2 < r * r && Math.abs(k.y - s.y) < 2.5);
    if (j < 0) continue;
    karts[j].spin = HIT_SPIN;
    karts[j].speed *= 0.3;
    karts[j].boost = 0;
    shots.splice(n, 1);
    hits.push({ hit: j, by: s.owner, kind: s.kind });
  }
  return hits;
}

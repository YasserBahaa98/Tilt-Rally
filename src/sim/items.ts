// Items: Nitro, Bounce Orb, Sticky Mine, Homing Drone, Shield, EMP, Magnet, Power Surge. Odds depend
// on race position, so the leaders get defensive picks and the back of the pack gets catch-up ones.
// Items that act on other karts at once (EMP, Magnet, Power Surge) are applied by the Race.
import { DT, type KartState } from './kart.ts';
import type { Track } from './track.ts';

export type ItemKind = 'nitro' | 'orb' | 'mine' | 'drone' | 'shield' | 'emp' | 'magnet' | 'surge';
type Bucket = 'front' | 'mid' | 'back';

export const ODDS: Record<Bucket, Partial<Record<ItemKind, number>>> = {
  front: { nitro: 2, orb: 3, mine: 4, shield: 4, drone: 1 },
  mid: { nitro: 3, orb: 3, mine: 2, drone: 3, emp: 2, shield: 1, magnet: 1 },
  back: { nitro: 4, orb: 2, drone: 2, emp: 2, magnet: 3, surge: 1.5 },
};

export const HIT_SPIN = 1.0; // seconds
export const BOX_RESPAWN = 180; // ticks
const NITRO = 1.2; // seconds of boost
const ORB_SPEED = 30, ORB_LIFE = 360, ORB_GRACE = 20, ORB_RADIUS = 1.6;
const MINE_ARM = 30, MINE_RADIUS = 1.8;
const DRONE_SPEED = 56, DRONE_LIFE = 480, DRONE_RADIUS = 1.8;
export const SHIELD = 8, EMP_RADIUS = 12, EMP_SLOW = 1.5, MAGNET = 120, SURGE = 4; // seconds, metres, seconds, ticks, seconds

/** Place 1 = front; the last third (rounded up) = back; a solo racer is mid. */
export function bucket(place: number, count: number): Bucket {
  if (count <= 1) return 'mid';
  if (place === 1) return 'front';
  return place > count - Math.ceil(count / 3) ? 'back' : 'mid';
}

export function rollItem(place: number, count: number, rng: () => number): { kind: ItemKind; uses: number } {
  const b = bucket(place, count);
  const odds = (Object.entries(ODDS[b]) as [ItemKind, number][]).filter(([, w]) => w > 0);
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

export interface Shot { kind: 'orb' | 'mine' | 'drone'; owner: number; x: number; z: number; y: number; dx: number; dz: number; age: number; i: number; target: number }

/** Hit a kart: a shield soaks it up (and goes), otherwise a spin-out. Returns whether it landed. */
export function hitKart(k: KartState): boolean {
  if (k.shield > 0) { k.shield = 0; return false; }
  k.spin = HIT_SPIN;
  k.speed *= 0.3;
  k.boost = 0;
  return true;
}

/** Use an item on yourself or put a shot on the track. target: the kart a drone chases (-1: none).
 *  EMP, Magnet and Power Surge return null: the Race applies them. */
export function fire(kind: ItemKind, k: KartState, owner: number, backward: boolean, track: Track, target = -1): Shot | null {
  if (kind === 'nitro') { k.boost = Math.max(k.boost, NITRO); return null; }
  if (kind === 'shield') { k.shield = SHIELD; return null; }
  if (kind === 'emp' || kind === 'magnet' || kind === 'surge') return null;
  const fx = Math.sin(k.heading), fz = Math.cos(k.heading);
  const dir = kind === 'mine' || (backward && kind === 'orb') ? -1 : 1;
  const off = kind === 'mine' ? 3 : 2.5;
  let x = k.x + fx * off * dir, z = k.z + fz * off * dir;
  const speed = kind === 'mine' ? 0 : kind === 'drone' ? DRONE_SPEED : backward ? ORB_SPEED : Math.max(0, k.speed) + ORB_SPEED;
  const p = track.project(x, z, k.i);
  if (Math.abs(p.lateral) > track.wall - 0.5) {
    // Never drop or launch it outside the walls: pull it back onto the track side.
    const t = track.samples[p.i], side = Math.sign(p.lateral), over = Math.abs(p.lateral) - (track.wall - 0.5);
    x += t.tz * side * over; z -= t.tx * side * over;
  }
  return { kind, owner, x, z, y: p.y + (kind === 'drone' ? 1.5 : 0.5), dx: fx * speed * dir, dz: fz * speed * dir, age: 0, i: p.i, target: kind === 'drone' ? target : -1 };
}

/** Advance shots one tick: move and bounce orbs, arm mines, apply hits. Mutates shots and karts. */
export function stepShots(shots: Shot[], karts: KartState[], track: Track): { hit: number; by: number; kind: Shot['kind'] }[] {
  const hits: { hit: number; by: number; kind: Shot['kind'] }[] = [];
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
      const p = track.project(s.x, s.z, s.i);
      s.i = p.i;
      if (!track.gapAt(p.s)) s.y = p.y + 1.5;
      if (Math.abs(p.lateral) > track.wall) { const tt = track.samples[p.i], side = Math.sign(p.lateral), over = Math.abs(p.lateral) - track.wall; s.x += tt.tz * side * over; s.z -= tt.tx * side * over; }
    } else if (s.kind === 'orb') {
      if (s.age > ORB_LIFE) { shots.splice(n, 1); continue; }
      s.x += s.dx * DT;
      s.z += s.dz * DT;
      const p = track.project(s.x, s.z, s.i);
      s.i = p.i;
      if (!track.gapAt(p.s)) s.y = p.y + 0.5; // over a pit it glides across at lip height, not down into the lava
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
    const r = s.kind === 'orb' ? ORB_RADIUS : s.kind === 'drone' ? DRONE_RADIUS : MINE_RADIUS;
    const j = karts.findIndex((k, idx) =>
      !(s.kind !== 'mine' && idx === s.owner && s.age < ORB_GRACE) &&
      !(s.kind === 'drone' && s.target >= 0 && idx !== s.target) &&
      (k.x - s.x) ** 2 + (k.z - s.z) ** 2 < r * r && Math.abs(k.y - s.y) < 2.5);
    if (j < 0) continue;
    shots.splice(n, 1);
    if (hitKart(karts[j])) hits.push({ hit: j, by: s.owner, kind: s.kind });
  }
  return hits;
}

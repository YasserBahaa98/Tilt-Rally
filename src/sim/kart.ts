// Arcade kart physics, one fixed tick at a time. No physics engine: the kart is a point that
// follows the track surface, with tuned grip, drift and boost. Plain numbers only, so state can
// be copied, compared and (later) sent over the network.
import { ledgeFloor, type Track } from './track.ts';
import type { VehicleStats } from './vehicles.ts';

/** trick: the phone flicked up. In the air it's a jump trick; on the ground the Race treats it as Item. */
/** lost: the controller is gone (a phone dropped out), not a player letting go: a drift then ends without its boost. */
export interface Input { steer: number; gas: boolean; brake: boolean; drift: boolean; item: boolean; back: boolean; trick?: boolean; lost?: boolean }
export const NEUTRAL: Input = { steer: 0, gas: false, brake: false, drift: false, item: false, back: false, trick: false };
/** No controller: hands off, and a drift in progress fizzles (an unattended kart never surges). */
export const LOST: Input = { ...NEUTRAL, lost: true };

export interface KartState {
  x: number; y: number; z: number;
  heading: number; // radians; 0 faces +z, forward = (sin h, cos h), like three.js rotation.y
  speed: number; // m/s along heading (negative = reversing)
  slip: number; // m/s sideways, + = right
  vy: number;
  air: boolean;
  driftDir: -1 | 0 | 1;
  driftCharge: number; // seconds
  boost: number; // seconds left
  spin: number; // seconds left
  shield: number; // seconds of shield left (blocks one hit)
  shrink: number; // seconds of Power Surge low-power mode left (small and slower)
  comet: number; // seconds of Comet Ride left (the Race ends it, usually sooner): carried along the road, untouchable
  i: number; s: number; lateral: number; // track projection
  route: number; // 0: the main road, b + 1: on branch b
  offroad: boolean;
  walled: boolean; // pushed off a wall this tick
  draft: number; // seconds tucked in behind another kart (the Race sets it); a slipstream from DRAFT_ON
  trick: number; // seconds of jump-trick spin left (for the look)
  tricked: boolean; // a trick done this jump: boost on landing
  trickLanded: boolean; // landed a trick this tick
  guard: number; // seconds of protection after a lava fall: nothing can hit you, and you accelerate at half rate
  immune: number; // seconds a spun-out kart can't be hit again (during the spin and IMMUNE after): no chain-stuns
  counter: number; // seconds of hard counter-steer in the current drift (COUNTER_EXIT ends it)
  driftLock: boolean; // a counter-steer ended the drift: no new one until Drift is let go (no wiggle boost farm)
  safeS: number; // last on-road, on-ground distance: where a lost kart respawns
}

export const DT = 1 / 60;
export const DRIFT_TIERS = [0.6, 1.3, 2.2];
export const TIER_BOOST = [0, 0.5, 0.9, 2.0]; // the top spark tier pays much more (milestone 2)
export const DRAFT_ON = 0.6, DRAFT_TOP = 1.08; // seconds in a slipstream before it pulls you; top speed while it does
export const TRICK_TIME = 0.5, TRICK_BOOST = 0.9; // the spin's length; boost for landing a trick
/** Skill boosts (drift, trick, near miss) add up to this many seconds; pads and Nitro just top up to their own. */
export const BOOST_CHAIN_MAX = 2.5;
/** Add a skill boost on top of what's left (a chain), capped. */
export const chainBoost = (k: KartState, secs: number) => { k.boost = Math.min(BOOST_CHAIN_MAX, Math.max(k.boost, 0) + secs); };
const GRAVITY = 50; // scaled with top speed squared (x1.3 in milestone 2): jump arcs keep their shape in metres
const BRAKE = 36;
const REVERSE_MAX = 8;
const DRAG = 7;
const SPIN_RATE = 4 * Math.PI; // rad/s while spinning out
const OFFROAD = 0.45;
const BOOST = 1.35;
const WALL_LOSS = 0.6; // fraction of speed lost hitting a wall head-on (scaled by sin² of the angle: a glance is a scrape)
const SCRAPE_KEEP_DRIFT = 0.5; // sin of the hit angle (30°) below which a wall scrape keeps the drift
const DRIFT_REPICK = 0.15; // seconds after pressing Drift in which a firm steer the other way flips its side (phone latency)
const COUNTER_EXIT = 0.15; // seconds of hard counter-steer that end a drift like a release
const AIR_STEER = 0.3; // share of the turn rate you get in the air
const LAND_ALIGN = 0.5, LAND_ALIGN_MAX = 0.45; // landing within 26° of the road turns you half way back to it
export const HIT_FLOOR = 0.35; // a spin-out never slows you below this share of top speed (or the speed the hit left you)
export const IMMUNE = 1; // seconds after a spin-out you can't be hit again
const KICK = [0, 0.04, 0.08, 0.12]; // instant speed (share of top) when a drift tier fires: every tier is felt
// Fraction of turn rate lost at top speed: at full speed a kart turns about half as tightly as it did
// in milestone 1 (radius about 2x), so fast corners need a lift, a brake or a drift.
export const SPEED_UNDERSTEER = 0.62; // 0.58 in milestone 2: a touch harder (feedback)
/** Normal (non-drift) steering, a touch sharper for every vehicle (owner, 2026-12-11). Blends to the drift's own turn as a drift eases in. */
export const GRIP_TURN = 1.12; // 1.06 (2026-12-11), then a bit more the same day
export const DRIFT_UNDERSTEER = 0.2; // a held drift keeps most of its bite at speed: the fastest line
const DRIFT_ENTRY = 0.08; // how fast the back steps out (per tick): gentle, not a snap
const DRIFT_EASE = 0.4; // seconds of drift charge for the drift's turn to come fully in
// The drift's turn (share of full lock): out -0.15, level 0.3, in 1.05. Pressing Drift gives little; steering takes it
// the rest of the way (owner, 2026-12-11: control the angle, don't snap sideways).
const DRIFT_BASE = 0.3, DRIFT_IN = 0.75, DRIFT_OUT = 0.45;
const DRIFT_SLIDE = 0.05, DRIFT_SLIDE_STEER = 0.4; // how far the back slides out (share of speed, held level); steering in tucks it, out swings it wider
const BOOST_PAD = 0.8; // seconds of boost from a pad
const BELT = 11; // m/s² push along a conveyor belt (beats coasting drag)
const ICE_GRIP = 0.45;
const LAVA_BACK = 40; // metres before the last safe spot: before the run-up boost pad (long jumps)
export const GUARD = 3; // seconds untouchable after a lava fall
const GUARD_ACCEL = 0.5; // acceleration while guarded: the fall still costs time
const LONG_GAP = 30; // metres: a pit longer than this sends you back before it instead of past it
const LANDING = 8; // metres past a short pit's far edge
const DROP_BACK = 12; // metres back after going over a drop edge (put back on the main road)
const SHRINK_TOP = 0.8; // top speed while shrunk by a Power Surge
const BELT_TOP = 1.15;

export function driftTier(charge: number): 0 | 1 | 2 | 3 {
  return charge >= DRIFT_TIERS[2] ? 3 : charge >= DRIFT_TIERS[1] ? 2 : charge >= DRIFT_TIERS[0] ? 1 : 0;
}

export function spawnKart(track: Track, s: number, lateral: number): KartState {
  const p = track.at(s);
  const k: KartState = {
    x: p.x - p.tz * lateral, y: p.y, z: p.z + p.tx * lateral,
    heading: Math.atan2(p.tx, p.tz), speed: 0, slip: 0, vy: 0, air: false,
    driftDir: 0, driftCharge: 0, boost: 0, spin: 0, shield: 0, shrink: 0, comet: 0,
    i: 0, s: p.s, lateral, route: 0, offroad: Math.abs(lateral) > track.halfWidthAt(p.s), walled: false, safeS: p.s,
    draft: 0, trick: 0, tricked: false, trickLanded: false, guard: 0, immune: 0, counter: 0, driftLock: false,
  };
  k.i = track.project(k.x, k.z).i;
  return k;
}

function respawn(k: KartState, track: Track, back = 0) {
  Object.assign(k, spawnKart(track, Number.isFinite(k.safeS) ? k.safeS - back : 0, 0));
}

/** Into the lava: from a stop, slow to get going and untouchable for GUARD s. A short jump puts you down past it;
 *  a long one (LONG_GAP, none yet) back before it, with a full run-up; lava off a jump (the catwalk) on the main road. */
function lavaRespawn(k: KartState, track: Track) {
  const L = track.length;
  const gap = k.route === 0 ? (track.def.gaps ?? []).find((g) => {
    const before = (((g.from * L - k.safeS) % L) + L) % L; // metres from the last safe spot on to the pit's near edge
    return before < 60 || L - before < (g.to - g.from) * L + 5; // just short of it, or already over it
  }) : undefined;
  if (gap && (gap.to - gap.from) * L <= LONG_GAP) Object.assign(k, spawnKart(track, (gap.to * L + LANDING) % L, 0));
  else respawn(k, track, gap ? LAVA_BACK : DROP_BACK);
  k.guard = GUARD;
}

const endDrift = (k: KartState) => { k.driftDir = 0; k.driftCharge = 0; k.counter = 0; };
/** Fire the drift's mini-turbo (a boost and an instant kick, on the gas or off it: owner, 2026-12-09) and end it.
 *  The kick lifts you to `top` (this tick's top speed, so offroad and shrink still cap it) plus the tier's share. */
function releaseDrift(k: KartState, top: number, lost = false) {
  const tier = driftTier(k.driftCharge);
  if (tier > 0 && !lost) { chainBoost(k, TIER_BOOST[tier]); k.speed = Math.max(k.speed, top * (1 + KICK[tier])); }
  endDrift(k);
}

/** Comet Ride, one DT: carried along the main road's centre at speed (m/s), hovering above it and flat across pits,
 *  so it never falls, hits a wall or touches lava. Mutates k; the Race counts k.comet down and ends the ride. */
export function rideComet(k: KartState, speed: number, track: Track): void {
  const L = track.length, s = (k.s + speed * DT) % L, p = track.at(s);
  const lateral = k.lateral * 0.95; // ease onto the centre line
  k.x = p.x - p.tz * lateral; k.z = p.z + p.tx * lateral;
  const gap = (track.def.gaps ?? []).find((g) => s >= g.from * L - 1 && s <= g.to * L + 1); // a pit (and its sloped edge samples)
  if (gap) { // glide straight from lip to lip
    const a = gap.from * L - 1, b = gap.to * L + 1, f = (s - a) / (b - a);
    k.y = track.at(a).y + (track.at(b).y - track.at(a).y) * f + 0.6;
  } else k.y = p.y + 0.6;
  k.heading = Math.atan2(p.tx, p.tz);
  k.i = track.project(k.x, k.z, k.i).i; k.s = s; k.lateral = lateral; k.route = 0;
  k.speed = speed; k.slip = 0; k.vy = 0; k.air = false; k.offroad = false; k.walled = false;
  k.spin = 0; k.boost = 0; k.shrink = 0; k.trick = 0; k.tricked = false; k.trickLanded = false; endDrift(k);
  k.comet = Math.max(0, k.comet - DT);
  if (!track.gapAt(s) && track.zoneAt(s, lateral) !== 'lava') k.safeS = s;
}

/** Advance one kart by one DT. Mutates k. */
export function stepKart(k: KartState, input: Input, v: VehicleStats, track: Track): void {
  for (const key in k) { const n = k[key as keyof KartState]; if (typeof n === 'number' && !Number.isFinite(n)) return respawn(k, track); } // no per-tick array (Object.values)

  let { steer, gas, brake } = input;
  // The surface under us (from last tick's position): boost pads, ice, conveyor belts.
  const zone = k.air ? null : track.zoneAt(k.s, k.lateral, k.route);
  if (zone === 'boost') k.boost = Math.max(k.boost, BOOST_PAD);
  steer = Math.max(-1, Math.min(1, Number.isFinite(steer) ? steer : 0));

  let spinFloor = -Infinity;
  if (k.spin > 0) {
    k.spin = Math.max(0, k.spin - DT);
    if (k.spin === 0) k.immune = IMMUNE;
    spinFloor = Math.min(k.speed, HIT_FLOOR * v.top); // a hit slows you, it doesn't stop you
    k.speed = Math.max(spinFloor, k.speed * 0.96);
    k.heading += SPIN_RATE * DT; // two whole turns over a 1 s spin-out: you end up facing the way you were
    steer = 0; gas = brake = false;
    endDrift(k);
  }

  // Any boost drives you on, Gas held or not (owner, 2026-12-11): only braking (or a lost phone) stops it.
  if (k.boost > 0 && !brake && !input.lost) gas = true;

  // Item effects wear off.
  k.shield = Math.max(0, k.shield - DT);
  k.shrink = Math.max(0, k.shrink - DT);
  k.guard = Math.max(0, k.guard - DT);
  if (k.spin === 0) k.immune = Math.max(0, k.immune - DT);
  k.trick = Math.max(0, k.trick - DT);
  k.trickLanded = false;
  // Jump trick: flick the phone up while airborne (once per jump), land it for a boost.
  if (input.trick && k.air && !k.tricked && k.spin === 0) { k.tricked = true; k.trick = TRICK_TIME; }

  // Speed
  const topNow = v.top * (k.offroad ? OFFROAD : 1) * (k.boost > 0 ? BOOST : 1) * (k.shrink > 0 ? SHRINK_TOP : 1)
    * (zone === 'belt' ? BELT_TOP : 1) // belts raise the ceiling, so they work at full speed too
    * (k.draft >= DRAFT_ON ? DRAFT_TOP : 1); // and so does a slipstream
  if (zone === 'belt' && k.speed < topNow) k.speed = Math.min(topNow, k.speed + BELT * DT);
  if (k.boost > 0) k.boost = Math.max(0, k.boost - DT); // boost lifts top speed and grip, and presses gas for you (above)
  if (gas) {
    if (k.speed < topNow) k.speed = Math.min(topNow, k.speed + v.accel * (k.boost > 0 ? 2 : 1) * (k.guard > 0 ? GUARD_ACCEL : 1) * Math.max(0.15, 1 - k.speed / topNow) * DT);
    else k.speed = Math.max(topNow, k.speed - DRAG * DT); // e.g. just left the road at speed: no harsher than coasting
  } else if (brake) {
    k.speed = k.speed > 0 ? k.speed - BRAKE * DT : Math.max(-REVERSE_MAX, k.speed - v.accel * 0.5 * DT);
  } else {
    k.speed = k.speed > 0 ? Math.max(0, k.speed - DRAG * DT) : Math.min(0, k.speed + DRAG * DT);
  }
  k.speed = Math.max(k.speed, spinFloor);

  // Drift: tap Drift while steering at speed; hold it to charge a mini-turbo, release to fire it.
  if (!k.air && k.spin === 0) {
    if (!input.drift) k.driftLock = false;
    if (k.driftDir === 0 && input.drift && !k.driftLock && Math.abs(steer) > 0.2 && k.speed > 10) {
      k.driftDir = steer > 0 ? 1 : -1;
      k.driftCharge = 0;
    } else if (k.driftDir !== 0) {
      // Released: fire the mini-turbo, whether or not Gas is held (the pips you saw fill are the boost you get).
      if (k.driftCharge < DRIFT_REPICK && Math.abs(steer) > 0.4 && Math.sign(steer) !== k.driftDir) { k.driftDir = steer > 0 ? 1 : -1; k.slip = 0; }
      k.counter = steer * k.driftDir < -0.6 ? k.counter + DT : 0;
      if (!input.drift || k.counter >= COUNTER_EXIT) { // let go, or straighten up hard: fire it
        k.driftLock = input.drift;
        releaseDrift(k, Math.min(topNow, v.top), input.lost); // penalties lower the kick; boosts, belts and slipstreams do not raise it
      }
      else if (k.speed < 6) endDrift(k);
      else k.driftCharge += DT * (1 + 0.5 * Math.abs(steer));
    }
  }

  // Turn. Right steer lowers heading (three.js: +rotation.y turns left).
  if (!k.air) {
    let eff = steer, mult = GRIP_TURN, under = SPEED_UNDERSTEER;
    if (k.driftDir !== 0) {
      // Steer out of the drift and it opens to straight; steer into it and it tightens. The drift's own turn
      // eases in over DRIFT_EASE s, so pressing Drift doesn't snap the nose into the inside wall.
      const ease = Math.min(1, k.driftCharge / DRIFT_EASE);
      const s = steer * k.driftDir;
      eff = steer + (k.driftDir * (DRIFT_BASE + (s >= 0 ? DRIFT_IN : DRIFT_OUT) * s) - steer) * ease;
      mult = GRIP_TURN + (1.15 * v.drift - GRIP_TURN) * ease;
      under = SPEED_UNDERSTEER + (DRIFT_UNDERSTEER - SPEED_UNDERSTEER) * ease;
      k.slip += (-k.driftDir * k.speed * DRIFT_SLIDE * (1 - DRIFT_SLIDE_STEER * steer * k.driftDir) - k.slip) * DRIFT_ENTRY; // the back steps out
    }
    // Less grip at speed: fast karts must lift or drift through tight corners.
    const grip = (zone === 'ice' ? ICE_GRIP : 1) * v.grip * Math.min(1, Math.abs(k.speed) / 8) * (1 - under * Math.min(1, Math.abs(k.speed) / v.top));
    k.heading -= v.turn * eff * mult * grip * Math.sign(k.speed) * DT;
  } else if (k.spin === 0) {
    k.heading -= v.turn * steer * AIR_STEER * v.grip * Math.sign(k.speed) * DT; // a little air control: jumps aren't dead time
  }

  // Move
  const fx = Math.sin(k.heading), fz = Math.cos(k.heading);
  k.x += (fx * k.speed - fz * k.slip) * DT;
  k.z += (fz * k.speed + fx * k.slip) * DT;
  k.slip *= 0.85;

  // Where on the track, and on which lane (main road or a branch)?
  const p = track.project(k.x, k.z, k.i);
  const c = track.confine(p.s, p.lateral, k.route), lane = c.lane;
  const inGap = lane.route > 0 && track.branchGapAt(lane.route - 1, p.s); // over a hole in a branch road
  // Gone off a ledge while it was a drop, and it comes down below LEDGE_MIN under you: still falling, not caught by its edge.
  // (A kart held at an edge is never under its road, nor in the air a metre past it.)
  const sunk = c.side !== 0 && lane.route > 0 && (k.y < p.y + lane.dy - 1 || (k.air && Math.abs(p.lateral - c.lateral) > 1));
  const overDrop = (c.side !== 0 && (lane.drop || sunk)) || inGap; // off the side of a road with no walls, or into a hole: falling
  if (c.side !== 0 && !overDrop && Math.abs(p.lateral - c.lateral) > 5) return respawn(k, track);
  k.i = p.i; k.s = p.s; k.lateral = p.lateral; k.route = lane.route;
  k.walled = false;

  // Walls push back along the track's right vector and kill the drift. Speed lost scales with the
  // impact angle (a graze costs almost nothing, head-on costs a lot), and the kart is turned to
  // slide along the wall, so it doesn't stick there losing speed every tick.
  if (c.side !== 0 && !overDrop) {
    const t = track.samples[p.i], side = c.side, over = (p.lateral - c.lateral) * side;
    k.x -= -t.tz * side * over;
    k.z -= t.tx * side * over;
    k.lateral = c.lateral;
    k.walled = true;
    const tangent = Math.atan2(t.tx, t.tz);
    const backwards = Math.cos(k.heading - tangent) < 0;
    const along = tangent + (backwards ? Math.PI : 0); // parallel to the wall, the way we were facing
    const d = Math.atan2(Math.sin(along - k.heading), Math.cos(along - k.heading));
    const sd = Math.abs(Math.sin(d));
    k.speed *= 1 - WALL_LOSS * sd * sd; // a glancing scrape keeps its momentum; head-on still costs 60%
    k.heading = along + side * (backwards ? -0.02 : 0.02); // nose just off the wall (left turns raise heading)
    k.slip = 0;
    if (sd > SCRAPE_KEEP_DRIFT) endDrift(k);
  }
  k.offroad = Math.abs(k.lateral - lane.centre) > lane.half;

  // Height: follow the ground; leave it when it falls away faster than gravity would pull us down.
  const road = p.y + lane.dy, groundY = overDrop ? road - 60 : road;
  if (!k.air) {
    const free = k.y + k.vy * DT - 0.5 * GRAVITY * DT * DT;
    if (groundY < free - 0.04) { // tiny crests don't launch you (no one-tick hops and landing thuds at speed)
      k.air = true;
      k.y = free;
      k.vy -= GRAVITY * DT;
    } else {
      k.vy = (groundY - k.y) / DT;
      k.y = groundY;
    }
  } else {
    k.vy -= GRAVITY * DT;
    k.y += k.vy * DT;
    // Came up short of a pit and met its far wall: into the lava, not onto the far lip.
    if (k.route === 0 && p.y - k.y > 1.5 && track.gapAt(k.s - 4)) return lavaRespawn(k, track);
    if (k.route > 0 && road - k.y > 1.5 && track.branchGapAt(k.route - 1, k.s - 4)) return lane.lava ? lavaRespawn(k, track) : respawn(k, track, DROP_BACK); // short of a branch gap's far lip
    if (k.y <= groundY) {
      // Land moving with the road, or a still-falling slope throws us straight back up.
      k.y = groundY;
      const laneY = (s: number) => track.at(s).y + (k.route > 0 ? track.branchAt(k.route - 1, s).dy : 0);
      // Slope just ahead (forward difference): a sample behind could fall in a pit just cleared and fling you skywards.
      k.vy = track.gapAt(k.s + 1) ? 0 : (laneY(k.s + 1) - laneY(k.s)) * k.speed;
      k.air = false;
      // A crooked landing is pulled half way back towards the road (not a kart that's facing the wrong way).
      const tp = track.at(k.s), off = Math.atan2(Math.sin(Math.atan2(tp.tx, tp.tz) - k.heading), Math.cos(Math.atan2(tp.tx, tp.tz) - k.heading));
      if (k.route === 0 && Math.abs(off) < LAND_ALIGN_MAX) k.heading += off * LAND_ALIGN;
      if (k.tricked) { k.tricked = false; k.trickLanded = true; chainBoost(k, TRICK_BOOST); }
    }
  }
  // Off a ledge (or into a hole in one) onto the ground drawn under it: put back, before you sink into it.
  if (overDrop && (lane.drop || sunk) && !lane.lava && k.y <= p.y + ledgeFloor(lane.dy)) return respawn(k, track, DROP_BACK);
  if (k.y < road - (overDrop ? 7 : 10)) {
    if (overDrop && lane.lava) return lavaRespawn(k, track);
    return respawn(k, track, overDrop ? DROP_BACK : 0);
  }

  // Lava: touch it on the ground and you're put back at the last safe spot.
  const under = track.zoneAt(k.s, k.lateral, k.route);
  if (!k.air && under === 'lava') return lavaRespawn(k, track);
  if (!k.air) k.safeS = k.s; // anywhere drivable (the shoulder too), so a respawn never sends you far back
}

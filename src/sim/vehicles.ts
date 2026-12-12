export type VehicleId = 'buggy' | 'hotrod' | 'zip' | 'hover' | 'brick' | 'moto';

/** top: m/s, accel: m/s² at standstill, turn: rad/s at full lock, weight: who wins a bump, drift: drift turn multiplier, grip: cornering grip (1 = normal). */
export interface VehicleStats { name: string; top: number; accel: number; turn: number; weight: number; drift: number; grip: number }

// One clear trade-off each (first spec), spread wider after playtest feedback. Tuned so autopilot laps of
// Clockwork Coast stay within 7% of the Buggy. No top speed under 35.75: the Gearworks pit is only just clearable there.
export const VEHICLES: Record<VehicleId, VehicleStats> = {
  buggy: { name: 'Buggy', top: 37, accel: 17.5, turn: 2.3, weight: 1, drift: 1, grip: 1 },        // all-rounder
  hotrod: { name: 'Hot Rod', top: 40.5, accel: 15, turn: 1.75, weight: 1.15, drift: 0.9, grip: 1 }, // top speed, wide turns (v2.1: was last in 18-26 of 48 sim races)
  zip: { name: 'Zip', top: 35.75, accel: 24, turn: 2.5, weight: 0.65, drift: 1, grip: 1 },       // acceleration, gets knocked around
  hover: { name: 'Hover', top: 38, accel: 16.5, turn: 2.1, weight: 0.85, drift: 1.4, grip: 0.93 }, // long smooth drifts, floaty grip
  brick: { name: 'Brick', top: 39, accel: 12, turn: 1.95, weight: 1.8, drift: 0.85, grip: 1.05 }, // shoves others, slow to get going (v2.3: turn 1.85 -> 1.95, was last in 17 of 48 sim races)
  moto: { name: 'Moto', top: 35.75, accel: 17.5, turn: 2.9, weight: 0.6, drift: 0.85, grip: 0.98 }, // sharp handling, fragile (v2.3: drift 1.05 -> 0.85, its drift was the twitchiest)
};

/** Garage bars (0–1): each stat placed across this roster, so the weakest shows a short bar and the best a full one. */
export function statBars(v: VehicleStats): { speed: number; accel: number; handling: number; weight: number } {
  const all = Object.values(VEHICLES);
  const place = (f: (x: VehicleStats) => number) => {
    const lo = Math.min(...all.map(f)), hi = Math.max(...all.map(f));
    return hi > lo ? Math.min(1, 0.2 + 0.8 * (f(v) - lo) / (hi - lo)) : 1;
  };
  return { speed: place((x) => x.top), accel: place((x) => x.accel), handling: place((x) => x.turn * x.grip), weight: place((x) => x.weight) };
}

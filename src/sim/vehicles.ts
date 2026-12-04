export type VehicleId = 'buggy' | 'hotrod' | 'zip' | 'hover' | 'brick' | 'moto';

/** top: m/s, accel: m/s² at standstill, turn: rad/s at full lock, weight: who wins a bump, drift: drift turn multiplier, grip: cornering grip (1 = normal). */
export interface VehicleStats { name: string; top: number; accel: number; turn: number; weight: number; drift: number; grip: number }

// One clear trade-off each (first spec). Tuned so autopilot laps of Clockwork Coast stay within 7% of the Buggy.
export const VEHICLES: Record<VehicleId, VehicleStats> = {
  buggy: { name: 'Buggy', top: 28.5, accel: 14, turn: 2.3, weight: 1, drift: 1, grip: 1 },        // all-rounder
  hotrod: { name: 'Hot Rod', top: 30, accel: 11, turn: 1.6, weight: 1.1, drift: 0.9, grip: 1 },  // top speed, wide turns
  zip: { name: 'Zip', top: 27.5, accel: 18, turn: 2.4, weight: 0.7, drift: 1, grip: 1 },         // acceleration, gets knocked around
  hover: { name: 'Hover', top: 29, accel: 13, turn: 2.2, weight: 0.9, drift: 1.35, grip: 0.8 }, // long smooth drifts, floaty grip
  brick: { name: 'Brick', top: 29, accel: 9, turn: 1.9, weight: 1.7, drift: 0.85, grip: 1.05 }, // shoves others, slow to get going
  moto: { name: 'Moto', top: 28.5, accel: 13, turn: 2.7, weight: 0.65, drift: 1.05, grip: 1.1 }, // sharp handling, fragile
};

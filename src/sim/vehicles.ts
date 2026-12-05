export type VehicleId = 'buggy' | 'hotrod' | 'zip' | 'hover' | 'brick' | 'moto';

/** top: m/s, accel: m/s² at standstill, turn: rad/s at full lock, weight: who wins a bump, drift: drift turn multiplier, grip: cornering grip (1 = normal). */
export interface VehicleStats { name: string; top: number; accel: number; turn: number; weight: number; drift: number; grip: number }

// One clear trade-off each (first spec). Tuned so autopilot laps of Clockwork Coast stay within 7% of the Buggy.
export const VEHICLES: Record<VehicleId, VehicleStats> = {
  buggy: { name: 'Buggy', top: 37, accel: 17.5, turn: 2.3, weight: 1, drift: 1, grip: 1 },        // all-rounder
  hotrod: { name: 'Hot Rod', top: 39, accel: 14, turn: 1.8, weight: 1.1, drift: 0.9, grip: 1 },  // top speed, wide turns
  zip: { name: 'Zip', top: 35.75, accel: 22.5, turn: 2.4, weight: 0.7, drift: 1, grip: 1 },      // acceleration, gets knocked around
  hover: { name: 'Hover', top: 37.7, accel: 16.25, turn: 2.2, weight: 0.9, drift: 1.35, grip: 0.88 }, // long smooth drifts, floaty grip
  brick: { name: 'Brick', top: 37.7, accel: 11.25, turn: 2.0, weight: 1.7, drift: 0.85, grip: 1.05 }, // shoves others, slow to get going
  moto: { name: 'Moto', top: 35.8, accel: 16.25, turn: 2.7, weight: 0.65, drift: 1.05, grip: 1.1 }, // sharp handling, fragile
};

export type VehicleId = 'buggy' | 'hotrod';

/** top: m/s, accel: m/s² at standstill, turn: rad/s at full lock, weight: who wins a bump, drift: drift turn multiplier. */
export interface VehicleStats { name: string; top: number; accel: number; turn: number; weight: number; drift: number }

// Starting values; tune by feel on the phone.
export const VEHICLES: Record<VehicleId, VehicleStats> = {
  buggy: { name: 'Buggy', top: 28.5, accel: 14, turn: 2.3, weight: 1, drift: 1 },
  hotrod: { name: 'Hot Rod', top: 30, accel: 11, turn: 1.6, weight: 1.1, drift: 0.9 },
};

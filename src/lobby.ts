// The lobby as a pure reducer: who's in, which vehicle, who's ready, and when the race starts.
// Seats survive a dropped phone, so rejoining keeps your vehicle.
import type { VehicleId } from './sim/vehicles.ts';

export const VEHICLE_ORDER: VehicleId[] = ['buggy', 'hotrod'];
export const START_DELAY = 3000; // ms of "everyone's ready" before the race starts

/** slot: phone slot 1-6, or 101/102 for keyboard seats. A race Entry's seat is this slot. */
export interface Seat { slot: number; vehicle: VehicleId; ready: boolean; connected: boolean }
export interface Lobby { seats: Seat[]; startAt: number | null } // startAt: performance.now() ms
export type LobbyAction =
  | { t: 'join'; slot: number }
  | { t: 'leave'; slot: number }
  | { t: 'next' | 'prev' | 'ready'; slot: number }
  | { t: 'tick'; now: number };

const allReady = (seats: Seat[]) => seats.some((s) => s.connected) && seats.every((s) => !s.connected || s.ready);

export function lobbyReduce(l: Lobby, a: LobbyAction): Lobby {
  if (a.t === 'tick') return { ...l, startAt: allReady(l.seats) ? (l.startAt ?? a.now + START_DELAY) : null };
  const i = l.seats.findIndex((s) => s.slot === a.slot);
  if (a.t === 'join') {
    const seat: Seat = i < 0 ? { slot: a.slot, vehicle: VEHICLE_ORDER[0], ready: false, connected: true } : { ...l.seats[i], ready: false, connected: true };
    const seats = [...l.seats.filter((s) => s.slot !== a.slot), seat].sort((x, y) => x.slot - y.slot);
    return { seats, startAt: null };
  }
  if (i < 0) return l;
  const s = l.seats[i];
  let next: Seat;
  if (a.t === 'leave') next = { ...s, connected: false, ready: false };
  else if (a.t === 'ready') next = { ...s, ready: !s.ready };
  else {
    const j = VEHICLE_ORDER.indexOf(s.vehicle) + (a.t === 'next' ? 1 : -1);
    next = { ...s, vehicle: VEHICLE_ORDER[(j + VEHICLE_ORDER.length) % VEHICLE_ORDER.length], ready: false };
  }
  const seats = l.seats.map((x, k) => (k === i ? next : x));
  return { seats, startAt: a.t === 'ready' && next.ready && allReady(seats) ? l.startAt : null };
}

/** Back from results: everyone stays seated with their vehicle, nobody is ready. */
export function lobbyAfterRace(l: Lobby): Lobby {
  return { seats: l.seats.map((s) => ({ ...s, ready: false })), startAt: null };
}

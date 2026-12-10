// The lobby as a pure reducer: who's in, which vehicle, who's ready, and when the race starts.
// Seats survive a dropped phone, so rejoining keeps your vehicle.
import type { VehicleId } from './sim/vehicles.ts';

export const VEHICLE_ORDER: VehicleId[] = ['buggy', 'hotrod', 'zip', 'hover', 'brick', 'moto'];
export const START_DELAY = 3000; // ms of "everyone's ready" before the race starts

/** slot: phone slot 1-6, or 101/102 for keyboard seats. A race Entry's seat is this slot. */
export interface Seat { slot: number; vehicle: VehicleId; ready: boolean; connected: boolean; assist: boolean }
export interface Lobby { seats: Seat[]; startAt: number | null } // startAt: performance.now() ms
export type LobbyAction =
  | { t: 'join'; slot: number }
  | { t: 'leave'; slot: number }
  | { t: 'drop'; slot: number } // gone for good (a CPU seat taken out): unlike leave, no seat is kept
  | { t: 'next' | 'prev' | 'ready' | 'unready' | 'assist'; slot: number } // ready: Gas (sets, never toggles); unready: Brake; assist: Drift (toggles)
  | { t: 'tick'; now: number };

const allReady = (seats: Seat[]) => seats.some((s) => s.connected) && seats.every((s) => !s.connected || s.ready);

export function lobbyReduce(l: Lobby, a: LobbyAction): Lobby {
  if (a.t === 'tick') {
    const startAt = allReady(l.seats) ? (l.startAt ?? a.now + START_DELAY) : null;
    return startAt === l.startAt ? l : { ...l, startAt }; // unchanged: same object, so screens can skip a re-render
  }
  const i = l.seats.findIndex((s) => s.slot === a.slot);
  if (a.t === 'join') {
    const seat: Seat = i < 0 ? { slot: a.slot, vehicle: VEHICLE_ORDER[0], ready: false, connected: true, assist: false } : { ...l.seats[i], ready: false, connected: true };
    const seats = [...l.seats.filter((s) => s.slot !== a.slot), seat].sort((x, y) => x.slot - y.slot);
    return { seats, startAt: null };
  }
  if (i < 0) return l;
  if (a.t === 'drop') return { seats: l.seats.filter((_, k) => k !== i), startAt: null };
  const s = l.seats[i];
  let next: Seat;
  if (a.t === 'leave') next = { ...s, connected: false, ready: false };
  else if (a.t === 'assist') next = { ...s, assist: !s.assist };
  else if (a.t === 'ready' || a.t === 'unready') {
    if (s.ready === (a.t === 'ready')) return l;
    next = { ...s, ready: a.t === 'ready' };
  } else {
    const j = VEHICLE_ORDER.indexOf(s.vehicle) + (a.t === 'next' ? 1 : -1);
    next = { ...s, vehicle: VEHICLE_ORDER[(j + VEHICLE_ORDER.length) % VEHICLE_ORDER.length], ready: false };
  }
  const seats = l.seats.map((x, k) => (k === i ? next : x));
  return { seats, startAt: a.t === 'ready' && next.ready && allReady(seats) ? l.startAt : null };
}

/** Match phone seats to who's actually connected now: seats phones that joined (or came back)
 *  while a race was on, and marks gone ones away. Keyboard and dummy seats are left alone. */
export function lobbySync(l: Lobby, phones: { slot: number; connected: boolean }[]): Lobby {
  let out = l;
  for (const p of phones) {
    const seat = out.seats.find((s) => s.slot === p.slot);
    if (p.connected && !seat?.connected) out = lobbyReduce(out, { t: 'join', slot: p.slot });
    else if (!p.connected && seat?.connected) out = lobbyReduce(out, { t: 'leave', slot: p.slot });
  }
  return out;
}

/** Back from results: everyone stays seated with their vehicle, nobody is ready. */
export function lobbyAfterRace(l: Lobby): Lobby {
  return { seats: l.seats.map((s) => ({ ...s, ready: false })), startAt: null };
}

// Race sound: an engine and a drift screech per kart (panned by its view's screen column), and the
// effects for this frame's race events. Only the events of ticks run this frame play, so a long
// stall can't release a burst of queued sounds.
import { driftTier } from '../sim/kart.ts';
import { COUNTDOWN, countDigit, type Race, type RaceEvent, type Racer } from '../sim/race.ts';
import { VEHICLES } from '../sim/vehicles.ts';
import type { AudioEngine } from './engine.ts';
import { SFX, screechVoice, windVoice } from './sfx.ts';
import { engineParams, engineVoice, type EngineVoice } from './voices.ts';

/** Personal cues: about one player only. While that player's phone can play them (owns), the TV leaves them to it. */
const PERSONAL = new Set<RaceEvent['t']>(['pickup', 'boost', 'lap', 'trick', 'start', 'near']);
/** Whether the TV skips this event's sound because the player's own phone plays it. Shared moments always stay on the TV. */
export function tvSkips(e: RaceEvent, owns: (seat: number) => boolean): boolean {
  return PERSONAL.has(e.t) && 'seat' in e && owns(e.seat);
}

/** A full rev on the grid sounds like this share of top speed. */
const COUNTDOWN_REV = 0.85;
/** The speed an engine sounds at: on the grid, the rev meter (you hear it climb into the green); after GO, the kart's own speed. */
export function engineSpeed(r: Racer, tick: number): number {
  if (tick < COUNTDOWN) return VEHICLES[r.vehicle].top * COUNTDOWN_REV * r.rev;
  return Math.abs(r.k.speed);
}

/** owns(seat): that seat's phone plays its personal cues (sound on and connected), so the TV covers only the others. */
export function makeRaceAudio(a: AudioEngine, kartCount: number, panFor: (i: number) => number, owns: (seat: number) => boolean = () => false) {
  let engines: (EngineVoice | null)[] = [];
  let screeches: (ReturnType<typeof screechVoice>)[] = [];
  let winds: (ReturnType<typeof windVoice>)[] = [];
  const ahead = new Map<string, boolean>(); // "i,j": was kart i ahead of kart j last frame (for pass whooshes)
  let lastDigit = 0;
  const wasAir: boolean[] = [], rolling: number[] = [], lastS: number[] = [];

  return {
    update(race: Race, events: RaceEvent[], _dt: number) {
      if (!a.ctx) return;
      if (engines.length === 0) {
        engines = race.racers.map((_, i) => engineVoice(a, panFor(i)));
        screeches = race.racers.map((_, i) => screechVoice(a, panFor(i)));
        winds = race.racers.map((_, i) => windVoice(a, panFor(i)));
      }
      const seatIdx = (seat: number) => race.racers.findIndex((r) => r.seat === seat);
      const pan = (seat: number) => panFor(Math.max(0, seatIdx(seat)));

      // Countdown beeps on 3, 2, 1 (GO comes as an event).
      const digit = countDigit(race.tick);
      if (digit !== lastDigit && digit > 0) SFX.countBeep(a); // a beep as each of 3, 2, 1 shows
      lastDigit = digit;

      race.racers.forEach((r, i) => {
        const k = r.k;
        engines[i]?.set(engineParams(engineSpeed(r, race.tick), VEHICLES[r.vehicle].top, k.boost > 0, kartCount));
        screeches[i]?.set(k.driftDir !== 0 && !k.air, driftTier(k.driftCharge));
        winds[i]?.set(Math.abs(k.speed) / VEHICLES[r.vehicle].top, kartCount);
        // Through a row of item capsules at speed: they flash past.
        const s0 = lastS[i] ?? k.s;
        if (k.speed > 25 && k.s > s0 && k.s - s0 < 10) for (const f of race.track.def.itemRows) { const rs = f * race.track.length; if (s0 < rs && k.s >= rs) SFX.whoosh(a, panFor(i)); }
        lastS[i] = k.s;
        // Passing (or being passed by) a kart close alongside: a whoosh for the passer.
        race.racers.forEach((o, j) => {
          if (j === i) return;
          const key = `${i},${j}`, d = k.s - o.k.s, near = Math.abs(d) < 3 && Math.hypot(k.x - o.k.x, k.z - o.k.z) < 4.5;
          const was = ahead.get(key);
          if (near && was === false && d > 0 && k.speed > 20 && k.speed > o.k.speed + 2) SFX.whoosh(a, panFor(i));
          ahead.set(key, d > 0);
        });
        if (wasAir[i] && !k.air) SFX.land(a, panFor(i));
        if (!wasAir[i] && k.air && k.vy > 3) SFX.boing(a, panFor(i));
        wasAir[i] = k.air;
        // Roulette: a tick every 4 sim ticks while it spins, a ding when it lands (on the TV only for a seat without its phone).
        const was = rolling[i] ?? 0;
        if (owns(r.seat)) { rolling[i] = r.itemIn; return; }
        if (r.itemIn > 0 && Math.floor(r.itemIn / 4) !== Math.floor(was / 4)) SFX.rouletteTick(a, panFor(i));
        if (was > 0 && r.itemIn === 0 && r.item) SFX.itemReady(a, panFor(i));
        rolling[i] = r.itemIn;
      });

      for (const e of events) {
        if (tvSkips(e, owns)) continue;
        switch (e.t) {
          case 'go': SFX.go(a); break;
          case 'pickup': SFX.pickup(a, pan(e.seat)); break;
          case 'fire': SFX[e.kind](a, pan(e.seat)); break;
          case 'zap': SFX.zapped(a, pan(e.seat)); break;
          case 'hit': SFX.hit(a, pan(e.seat)); break;
          case 'block': SFX.zapped(a, pan(e.seat)); break;
          case 'boost': if (e.tier > 0) { SFX.tierPing(a, e.tier, pan(e.seat)); SFX.boost(a, pan(e.seat)); } break;
          case 'wall': SFX.thud(a, pan(e.seat)); break;
          case 'lap': (e.lap === race.laps - 1 ? SFX.finalLap : SFX.lap)(a); break;
          case 'finish': SFX.finish(a); break;
          case 'trick': SFX.trick(a); SFX.boost(a, pan(e.seat)); break;
          case 'start': SFX.perfectStart(a); break;
          case 'near': SFX.nearMiss(a, pan(e.seat)); break;
          case 'drop': SFX.thud(a); break; // a final-lap sky drop lands
          case 'draft': SFX.whoosh(a, pan(e.seat)); break;
        }
      }
    },
    stop() {
      for (const e of engines) e?.stop();
      for (const s of screeches) s?.stop();
      for (const w of winds) w?.stop();
      engines = []; screeches = []; winds = []; ahead.clear();
    },
  };
}

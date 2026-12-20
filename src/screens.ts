// The menu screens as DOM over the 3D view, sized to read from a sofa: title, garage, track
// select and results. 3D bits (turntables, podium) are drawn by main.ts into the .stage boxes.
import { LAP_CHOICES, type Menu } from './menu.ts';
import type { Lobby } from './lobby.ts';
import { COUNTDOWN, type Racer } from './sim/race.ts';
import { VEHICLES, statBars } from './sim/vehicles.ts';
import { COURSES, CUP_COURSES } from './tracks/index.ts';
import { fmtTime } from './render/hud.ts';
import type { Award } from './awards.ts';
import { CUP_POINTS, type Totals } from './cup.ts';
import { buildTrack, type TrackDef } from './sim/track.ts';
import { courseSvg } from './render/minimap.ts';
import { verdictText, type LevelInfo } from './level.ts';

const maps = new Map<string, string>();
/** A course's drawing (cached: building the track takes a few ms). */
function courseMap(def: TrackDef, kind: 'big' | 'mini') {
  const key = def.id + kind;
  if (!maps.has(key)) maps.set(key, `<div class="map-${kind}">${courseSvg(buildTrack(def), 200)}${kind === 'mini' ? `<span>${def.name}</span>` : ''}</div>`);
  return maps.get(key)!;
}

/** Phones take colours from the front of the palette, CPU seats from the back, so a mixed lobby of up to six never shares one. */
export const seatColor = (slot: number, colors: string[]) => (slot >= 201 ? colors[colors.length - 1 - ((slot - 201) % colors.length)] : slot >= 101 ? (slot === 101 ? '#ffffff' : '#9aa0a6') : colors[slot - 1]);
export const seatName = (slot: number) => (slot >= 201 ? `CPU${slot - 200}` : slot >= 101 ? `K${slot - 100}` : `P${slot}`);
const el = (tag: string, cls: string, text = '') => Object.assign(document.createElement(tag), { className: cls, textContent: text });
/** A mouse target: main.ts handles clicks on anything with data-act (plus its data-* details). */
const btn = (tag: string, cls: string, text: string, act: string, data: Record<string, string | number> = {}) => {
  const b = el(tag, cls + ' click', text);
  b.dataset.act = act;
  for (const [k, v] of Object.entries(data)) b.dataset[k] = String(v);
  return b;
};
const gear = () => btn('button', 'gear', '⚙ Settings', 'settings');
const ORD = ['1st', '2nd', '3rd', '4th', '5th', '6th'];

function bar(label: string, value: number) {
  const row = el('div', 'stat'), meter = el('b', ''), fill = el('i', '');
  fill.style.width = `${Math.round(Math.min(1, Math.max(0.08, value)) * 100)}%`;
  meter.append(fill);
  row.append(el('span', '', label), meter);
  return row;
}
const hints = (...h: [key: string, label: string][]) => {
  const b = el('div', 'hints');
  for (const [k, l] of h) { const x = el('span', ''); x.append(el('b', 'key', k), document.createTextNode(l)); b.append(x); }
  return b;
};

export function mountTitle(root: HTMLElement, qr: HTMLElement) {
  const box = el('div', 'screen title-screen');
  const logo = el('h1', 'logo chunky');
  logo.append(el('span', 'w1', 'TILT'), el('span', 'w2', 'RALLY'));
  const join = el('div', 'join');
  join.append(qr, el('p', 'hint', 'Scan with your iPhone camera, open in Safari, tap Start.'));
  const press = btn('div', 'press chunky', 'Press Gas or click to start', 'start');
  const seats = el('div', 'chips');
  box.append(logo, el('p', 'tagline chunky', 'Island Grand Prix'), join, press, seats, gear(), hints(['Gas', 'Start'], ['Tilt', 'Steer']));
  root.append(box);
  let shown = '';
  return {
    render(names: { name: string; color: string }[]) {
      const key = names.map((n) => n.name).join();
      if (key === shown) return;
      shown = key;
      seats.replaceChildren(...names.map((n) => { const c = el('span', 'chip', n.name); c.style.setProperty('--c', n.color); return c; }));
    },
    destroy: () => box.remove(),
  };
}

export function mountGarage(root: HTMLElement, qr: HTMLElement, colors: string[], maxSeats: number) {
  const box = el('div', 'screen garage');
  const head = el('div', 'head');
  const side = el('div', 'side');
  side.append(qr, el('p', 'hint', 'Scan to join'));
  head.append(el('h2', 'title chunky', 'GARAGE'), side, gear());
  const grid = el('div', 'seats');
  const go = el('div', 'go chunky');
  box.append(head, grid, go, hints(['Tilt', 'Pick kart'], ['Drift', 'Assist'], ['Gas', 'Ready'], ['Brake', 'Not ready']));
  root.append(box);
  let shown: Lobby | null = null, goText = '';
  const stages = new Map<number, HTMLElement>();
  const levels = new Map<number, { box: HTMLElement; zero: HTMLElement; needle: HTMLElement; txt: HTMLElement; shown: string }>();
  return {
    /** Cheap to call every frame: rebuilds the cards only when the lobby object changed. */
    render(l: Lobby, now: number) {
      const text = l.startAt === null ? '' : `Everyone's ready! ${Math.max(1, Math.ceil((l.startAt - now) / 1000))}`;
      if (text !== goText) go.textContent = goText = text;
      if (l === shown) return;
      shown = l;
      stages.clear();
      levels.clear();
      // The seats in, plus one card to join: up to 4 sit in one tall row (big turntables), 5-6 in a 3 x 2 grid.
      const cards = Math.min(maxSeats, l.seats.length + 1);
      grid.style.gridTemplateColumns = `repeat(${cards <= 4 ? cards : 3}, 1fr)`;
      grid.style.gridTemplateRows = cards <= 4 ? '1fr' : 'repeat(2, 1fr)';
      grid.replaceChildren(...Array.from({ length: cards }, (_, i) => {
        const s = l.seats[i];
        const card = el('div', 'seat' + (s ? (s.connected ? (s.ready ? ' ready' : '') : ' away') : ' empty'));
        if (!s) {
          card.append(el('div', 'name', 'Scan to join'));
          // The first free card offers the laptop's keyboard and mouse as a player (P1 when no phone is here).
          if (i === l.seats.length && !l.seats.some((x) => x.slot === 101)) card.append(btn('button', 'small', 'or play with keyboard', 'joinkeys'));
          return card;
        }
        const v = VEHICLES[s.vehicle];
        card.style.setProperty('--c', seatColor(s.slot, colors));
        const stage = el('div', 'stage');
        stages.set(s.slot, stage);
        // The stage box stays see-through: the kart's turntable is drawn behind it, in the canvas.
        const info = el('div', 'info');
        const name = el('div', 'name chunky');
        name.append(btn('b', 'arrow', '◀', 'prev', { slot: s.slot }), el('span', '', v.name), btn('b', 'arrow', '▶', 'next', { slot: s.slot }));
        // Phones: a live level gauge, so a recenter held tilted shows at a glance (see level.ts).
        let gauge: HTMLElement | '' = '';
        if (s.slot <= 6 && s.connected) {
          gauge = el('div', 'level');
          const scale = el('div', 'scale'), zero = el('i', 'zero'), needle = el('i', 'needle'), txt = el('div', 'txt', 'Hold the phone level, tap Recenter');
          scale.append(el('i', 'true'), zero, needle);
          gauge.append(scale, txt);
          levels.set(s.slot, { box: gauge, zero, needle, txt, shown: '' });
        }
        info.append(gauge, name,
          bar('Speed', statBars(v).speed), bar('Accel', statBars(v).accel), bar('Handling', statBars(v).handling), bar('Weight', statBars(v).weight),
          s.slot >= 201 ? el('div', 'state ready chunky', 'READY!') // a CPU (the ?dummies= dev link) is always ready
          : !s.connected ? el('div', 'state chunky', 'reconnecting…')
            : s.ready ? btn('button', 'state ready chunky', 'READY!', 'unready', { slot: s.slot }) : btn('button', 'state chunky', 'Ready', 'ready', { slot: s.slot }),
          s.slot <= 6 && s.connected && !s.ready ? el('div', 'soundcheck', 'Ready rings your phone. No chime? Check the silent switch.') : '');
        const who = el('div', 'who chunky', seatName(s.slot));
        // Assist: gentle steering help, a little less top speed. Dim when off, so it can be clicked on.
        who.append(btn('span', 'assist' + (s.assist ? ' on' : ''), s.assist ? 'ASSIST ON' : 'ASSIST', 'assist', { slot: s.slot }));
        card.append(who, stage, info);
        return card;
      }));
    },
    /** Move one phone's level gauge (cheap: call every frame). The white notch is true level, the needle the phone
     *  now, the diamond "straight ahead" (where the phone was when it last recentered). */
    level(slot: number, info: LevelInfo) {
      const g = levels.get(slot);
      if (!g) return;
      const at = (deg: number) => `${50 + Math.max(-1, Math.min(1, deg / 45)) * 50}%`;
      const known = info.verdict !== 'unknown';
      g.needle.style.left = known ? at(info.now) : '50%';
      g.zero.style.left = known ? at(info.zero) : '50%';
      const t = verdictText(info);
      const text = info.verdict === 'level' ? '✓ Centered. Tap Recenter any time' : info.verdict === 'unknown' ? 'Hold level when you tap Recenter' : `${t.big}. ${t.small}`;
      if (text !== g.shown) { g.txt.textContent = g.shown = text; for (const v of ['level', 'tilted', 'flat', 'unknown']) g.box.classList.toggle('v-' + v, v === info.verdict); }
    },
    /** A recenter just landed on this phone: pulse its gauge. */
    recentered(slot: number) { const g = levels.get(slot); if (g) { g.box.classList.remove('pulse'); void g.box.offsetWidth; g.box.classList.add('pulse'); } },
    /** The turntable boxes, by seat slot (main draws each seat's kart into its box). */
    stages: () => stages,
    destroy: () => box.remove(),
  };
}

export function mountTracks(root: HTMLElement) {
  const box = el('div', 'screen tracks');
  const panel = el('div', 'panel');
  const name = el('h2', 'cname chunky'), blurb = el('p', 'blurb'), stats = el('div', 'cstats'), laps = el('div', 'laps chunky'), who = el('div', 'who chunky');
  const map = el('div', 'cmap');
  const go = el('div', 'go-row');
  go.append(btn('button', 'back chunky', 'Back', 'back'), btn('button', 'race chunky', 'Race!', 'race'));
  panel.append(who, name, blurb, map, stats, laps, go);
  const row = el('div', 'courses');
  const head = el('div', 'head');
  head.append(el('h2', 'title chunky', 'CHOOSE A COURSE'), gear());
  box.append(head, panel, row, hints(['Tilt', 'Course'], ['Item', 'Laps'], ['Gas', 'Race!'], ['Brake', 'Back']));
  root.append(box);
  let shown = '';
  return {
    render(m: Menu, picker: { name: string; color: string } | null) {
      const key = `${m.track}:${m.laps}:${picker?.name}`;
      if (key === shown) return;
      shown = key;
      const isCup = m.track === COURSES.length;
      const c = COURSES[Math.min(m.track, COURSES.length - 1)];
      who.textContent = picker ? `${picker.name} picks` : '';
      who.style.color = picker?.color ?? '#fff';
      name.textContent = isCup ? 'Grand Cup' : c.name;
      blurb.textContent = isCup ? 'All four courses in a row. Points for every finish, and a podium at the end.' : c.blurb;
      const cupDefs = CUP_COURSES.map((i) => COURSES[i].def!), total = cupDefs.reduce((sum, d) => sum + lengthOf(d.points), 0);
      const sprint = !isCup && c.def?.finish !== undefined, run = sprint ? Math.round((buildTrack(c.def!).length * c.def!.finish!) / 10) * 10 : 0; // a sprint: start to finish line
      const rows = isCup ? [['Courses', String(cupDefs.length)], ['Length', `${(total / 1000).toFixed(1)} km`], ['Points', CUP_POINTS.slice(0, 3).join('-') + '…']]
        : [['Length', c.def ? `${sprint ? run : Math.round(lengthOf(c.def.points))} m` : '—'], ['Jumps', String(c.jumps)], ['Tricky', '★'.repeat(c.trick) + '☆'.repeat(5 - c.trick)]];
      stats.replaceChildren(...rows.map(([k, v]) => { const d = el('div', ''); d.append(el('span', '', k), el('b', '', v)); return d; }));
      if (sprint) laps.replaceChildren(el('span', '', 'ONE RUN'), el('b', 'on wide', 'SPRINT')); // no laps to pick: start to finish, once
      else laps.replaceChildren(el('span', '', 'LAPS'), ...LAP_CHOICES.map((n) => btn('b', n === m.laps ? 'on' : '', String(n), 'laps', { n })));
      map.innerHTML = isCup ? cupDefs.map((d) => courseMap(d, 'mini')).join('') : c.def ? courseMap(c.def, 'big') : '';
      map.classList.toggle('cup', isCup);
      row.replaceChildren(...COURSES.map((x, i) => {
        const card = btn('div', 'course' + (i === m.track ? ' on' : '') + (x.def ? '' : ' soon'), '', 'pick', { i });
        card.append(el('b', 'chunky', x.name), el('span', '', x.def ? '' : 'Coming soon'));
        return card;
      }), (() => { const card = btn('div', 'course cup' + (isCup ? ' on' : ''), '', 'pick', { i: COURSES.length }); card.append(el('b', 'chunky', '🏆 Grand Cup'), el('span', '', 'all four')); return card; })());
    },
    destroy: () => box.remove(),
  };
}

/** Approximate lap length from the control points (the menu doesn't need the sampled track). */
function lengthOf(points: [number, number, number][]): number {
  let d = 0;
  for (let i = 0; i < points.length; i++) { const a = points[i], b = points[(i + 1) % points.length]; d += Math.hypot(b[0] - a[0], b[2] - a[2]); }
  return d * 1.04;
}

/** cup: during a cup, the race number, running totals and overall order (the final shows the cup podium). */
export function mountResults(root: HTMLElement, colors: string[], cup?: { race: number; of: number; totals: Totals; order: number[]; final: boolean; awards?: Map<number, Award> }) {
  const box = el('div', 'screen results');
  const stage = el('div', 'stage podium');
  const list = el('div', 'standings');
  const hint = btn('p', 'hint chunky', '', 'continue');
  const title = !cup ? 'RESULTS' : cup.final ? 'GRAND CUP: FINAL STANDINGS' : `RACE ${cup.race} OF ${cup.of}`;
  box.append(el('h2', 'title chunky', title), stage, list, hint);
  const confetti = el('div', 'confetti');
  for (let i = 0; i < 60; i++) {
    const c = el('i', '');
    c.style.cssText = `--x:${(i * 37) % 100}vw;--d:${(i % 7) * 0.35}s;--t:${3 + (i % 5) * 0.6}s;--c:${colors[i % colors.length]};--r:${(i * 53) % 360}deg`;
    confetti.append(c);
  }
  box.append(confetti);
  root.append(box);
  let shown: boolean | null = null;
  return {
    stage,
    /** Cheap to call every frame: the standings are final, so it only redraws when canLeave flips. */
    render(standings: Racer[], canLeave: boolean) {
      if (canLeave === shown) return;
      const first = shown === null; // rows slide in once, not again when the hint appears
      shown = canLeave;
      if (cup) {
        // Cup: everyone by points so far, with what this race earned them.
        const earned = new Map(standings.map((r, i) => [r.seat, CUP_POINTS[i] ?? 0]));
        list.replaceChildren(...cup.order.map((seat, i) => {
          const row = el('div', first ? 'row cuprow in' : 'row cuprow');
          row.style.setProperty('--c', seatColor(seat, colors));
          row.style.setProperty('--i', String(cup.order.length - 1 - i));
          row.append(el('b', 'place chunky', ORD[i]), el('span', 'who chunky', seatName(seat)), el('span', 'veh', `+${earned.get(seat) ?? 0}`), el('span', 'time chunky', `${cup.totals[seat] ?? 0} pts`));
          // The final: everyone's award card (spec finale-awards-phone-engine-2026-12-11.md).
          const a = cup.awards?.get(seat);
          if (a) { const card = el('span', 'award'); card.append(el('b', 'chunky', a.title), el('span', '', a.line)); row.append(card); }
          return row;
        }));
        hint.textContent = !canLeave ? '' : cup.final ? 'Press Gas or click to go back to the garage' : 'Press Gas or click for the next course';
        return;
      }
      list.replaceChildren(...standings.map((r, i) => {
        const row = el('div', first ? 'row in' : 'row');
        row.style.setProperty('--c', seatColor(r.seat, colors));
        row.style.setProperty('--i', String(standings.length - 1 - i)); // last place first, the winner last
        const time = r.finish === null ? 'DNF' : fmtTime(r.finish - COUNTDOWN);
        row.append(el('b', 'place chunky', ORD[i]), el('span', 'who chunky', seatName(r.seat)), el('span', 'veh', VEHICLES[r.vehicle].name), el('span', 'time', time));
        return row;
      }));
      hint.textContent = canLeave ? 'Press Gas or click to go back to the garage' : '';
    },
    destroy: () => box.remove(),
  };
}

export type QualityPref = 'high' | 'low';
/** Settings, over whatever screen is showing. Mouse only (phones keep to racing). */
export function mountSettings(root: HTMLElement, colors: readonly string[]) {
  const box = el('div', 'screen settings');
  const panel = el('div', 'panel');
  const quality = el('div', 'opts'), sound = el('div', 'opts'), steer = el('div', 'opts');
  panel.append(el('h2', 'title chunky', 'SETTINGS'), el('h3', 'label', 'Graphics quality'), quality,
    el('p', 'note', 'Stays as you set it. High looks best; pick Low if races stutter (with 5–6 players on a slower PC).'),
    el('h3', 'label', 'Sound on each phone'), sound,
    el('p', 'note', 'Your own hits, sparks, boosts and laps play on your phone. On iPhone, flip the silent switch off and turn the volume up.'),
    el('h3', 'label', 'Phone steering'), steer,
    el('p', 'note', 'Classic: straight ahead is however the phone was held when you tapped Recenter. Auto-level (to try): straight ahead is always level, so Recenter needs no care.'),
    btn('button', 'race chunky', 'Done', 'settings'));
  box.append(panel);
  root.append(box);
  return {
    render(q: QualityPref, phone: readonly boolean[], autoLevel = false) {
      steer.replaceChildren(btn('button', 'opt' + (autoLevel ? '' : ' on'), 'Classic', 'steer', { v: 'classic' }), btn('button', 'opt' + (autoLevel ? ' on' : ''), 'Auto-level', 'steer', { v: 'auto' }));
      quality.replaceChildren(...(['high', 'low'] as const).map((v) => btn('button', 'opt' + (v === q ? ' on' : ''), v[0].toUpperCase() + v.slice(1), 'quality', { v })));
      sound.replaceChildren(...phone.map((on, i) => {
        const b = btn('button', 'opt' + (on ? ' on' : ''), `P${i + 1} ${on ? 'On' : 'Off'}`, 'phonesound', { slot: String(i + 1) });
        b.style.borderColor = colors[i];
        return b;
      }));
    },
    destroy: () => box.remove(),
  };
}

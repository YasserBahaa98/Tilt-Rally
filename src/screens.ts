// Lobby and results screens: plain DOM over the 3D view, sized to read from a sofa.
import { COUNTDOWN, type Racer } from './sim/race.ts';
import { VEHICLES } from './sim/vehicles.ts';
import type { Lobby } from './lobby.ts';

export const seatColor = (slot: number, colors: string[]) => (slot >= 201 ? colors[(slot - 201) % colors.length] : slot >= 101 ? (slot === 101 ? '#ffffff' : '#9aa0a6') : colors[slot - 1]);
export const seatName = (slot: number) => (slot >= 201 ? `CPU${slot - 200}` : slot >= 101 ? `K${slot - 100}` : `P${slot}`);
const el = (tag: string, cls: string, text = '') => Object.assign(document.createElement(tag), { className: cls, textContent: text });

function bar(label: string, value: number) {
  const row = el('div', 'stat'), meter = el('b', ''), fill = el('i', '');
  fill.style.width = `${Math.round(Math.min(1, value) * 100)}%`;
  meter.append(fill);
  row.append(el('span', '', label), meter);
  return row;
}

export function mountLobby(root: HTMLElement, qr: HTMLElement, colors: string[], maxSeats: number) {
  const box = el('div', 'lobby');
  const side = el('div', 'side');
  side.append(el('h1', 'title', 'TILT RALLY'), qr, el('p', 'hint', 'Scan with your iPhone camera, open in Safari, tap Start.'),
    el('p', 'hint', 'Tilt to pick a vehicle · Gas when ready · Brake to cancel'));
  const grid = el('div', 'seats');
  const go = el('div', 'go');
  box.append(side, grid, go);
  root.append(box);
  let shown: Lobby | null = null, goText = '';
  return {
    /** Cheap to call every frame: rebuilds the cards only when the lobby object changed. */
    render(l: Lobby, now: number) {
      const text = l.startAt === null ? '' : `Starting in ${Math.max(1, Math.ceil((l.startAt - now) / 1000))}`;
      if (text !== goText) go.textContent = goText = text;
      if (l === shown) return;
      shown = l;
      grid.replaceChildren(...Array.from({ length: maxSeats }, (_, i) => {
        const s = l.seats[i];
        const card = el('div', 'seat' + (s ? (s.connected ? (s.ready ? ' ready' : '') : ' away') : ' empty'));
        if (!s) { card.append(el('div', 'name', 'Scan to join')); return card; }
        const v = VEHICLES[s.vehicle];
        card.style.setProperty('--c', seatColor(s.slot, colors));
        card.append(el('div', 'who', seatName(s.slot)), el('div', 'name', `◀ ${v.name} ▶`),
          bar('Speed', (v.top - 22) / 12), bar('Accel', v.accel / 16), bar('Handling', v.turn / 2.6), bar('Weight', v.weight / 1.3),
          el('div', 'state', s.connected ? (s.ready ? 'READY' : 'press Gas') : 'reconnecting…'));
        return card;
      }));
    },
    destroy: () => box.remove(),
  };
}

export function mountResults(root: HTMLElement, colors: string[]) {
  const box = el('div', 'results');
  root.append(box);
  let shown: boolean | null = null;
  return {
    /** Cheap to call every frame: the standings are final, so it only redraws when canLeave flips. */
    render(standings: Racer[], canLeave: boolean) {
      if (canLeave === shown) return;
      shown = canLeave;
      const ord = ['1st', '2nd', '3rd', '4th', '5th', '6th'];
      box.replaceChildren(el('h1', 'title', 'RESULTS'), ...standings.map((r, i) => {
        const row = el('div', 'row');
        row.style.setProperty('--c', seatColor(r.seat, colors));
        const time = r.finish === null ? 'DNF' : `${((r.finish - COUNTDOWN) / 60).toFixed(2)} s`;
        row.append(el('b', 'place', ord[i]), el('span', 'who', seatName(r.seat)), el('span', 'veh', VEHICLES[r.vehicle].name), el('span', 'time', time));
        return row;
      }), el('p', 'hint', canLeave ? 'Press Gas to go back to the lobby' : ''));
    },
    destroy: () => box.remove(),
  };
}

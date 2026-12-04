// Per-view HUD: place, lap, item, drift charge, connection state, countdown. DOM over the canvas,
// sized from each view's height so it reads from a sofa on 1 view or 6.
import { DRIFT_TIERS, driftTier } from '../sim/kart.ts';
import { COUNTDOWN, type Race } from '../sim/race.ts';
import type { Rect } from './layout.ts';
import { TIER_COLORS } from './fx.ts';

const ORD = ['1st', '2nd', '3rd', '4th', '5th', '6th'];
const ITEM = { nitro: 'NITRO', orb: 'ORB', mine: 'MINE' } as const;
export interface SeatStatus { name: string; color: string; connected: boolean; relay: boolean }

export function mountHud(root: HTMLElement) {
  const views: Record<string, HTMLElement>[] = [];
  const box = document.createElement('div');
  box.className = 'hud';
  root.append(box);

  function view(i: number) {
    if (views[i]) return views[i];
    const v: Record<string, HTMLElement> = {};
    v.root = document.createElement('div');
    v.root.className = 'view';
    for (const k of ['who', 'lap', 'tag', 'item', 'place', 'drift', 'center', 'banner']) {
      v[k] = document.createElement('div');
      v[k].className = k;
      v.root.append(v[k]);
    }
    box.append(v.root);
    return (views[i] = v);
  }

  // Only touch the DOM when a value changes: rewriting text and styles every frame costs layout
  // work six times over and shows up as stutter on integrated graphics.
  const last = new Map<HTMLElement, Record<string, string>>();
  const put = (el: HTMLElement, key: string, value: string) => {
    let seen = last.get(el);
    if (!seen) last.set(el, (seen = {}));
    if (seen[key] === value) return;
    seen[key] = value;
    if (key === 'text') el.textContent = value;
    else if (key === 'class') el.className = value;
    else el.style.setProperty(key, value);
  };

  return {
    update(race: Race, rects: Rect[], status: SeatStatus[]) {
      rects.forEach((r, i) => {
        const v = view(i), racer = race.racers[i], st = status[i];
        put(v.root, 'display', 'block');
        put(v.root, 'left', `${r.x}px`); put(v.root, 'top', `${r.y}px`); put(v.root, 'width', `${r.w}px`); put(v.root, 'height', `${r.h}px`);
        put(v.root, 'font-size', `${Math.max(12, Math.round(r.h * 0.045))}px`);
        put(v.who, 'text', st.name); // whose view this is, in their colour
        put(v.root, '--c', st.color);
        put(v.lap, 'text',`LAP ${Math.min(race.track.def.laps, Math.max(1, racer.lap + 1))}/${race.track.def.laps}`);
        put(v.tag, 'text', st.relay ? 'RELAY' : '');
        put(v.item, 'text', racer.item ? `${ITEM[racer.item.kind]}${racer.item.uses > 1 ? ` ×${racer.item.uses}` : ''}` : '');
        put(v.item, 'class', racer.item ? 'item on' : 'item');
        put(v.place, 'text', racer.finish !== null ? 'FINISH' : ORD[racer.place - 1]);
        const k = racer.k, tier = driftTier(k.driftCharge);
        put(v.drift, 'opacity', k.driftDir !== 0 ? '1' : '0');
        put(v.drift, 'background', `#${TIER_COLORS[tier].toString(16).padStart(6, '0')}`);
        put(v.drift, 'width', `${Math.round(Math.min(1, k.driftCharge / DRIFT_TIERS[2]) * 30)}%`);
        const t = race.tick;
        put(v.center, 'text', t < COUNTDOWN ? String(3 - Math.floor((t / COUNTDOWN) * 3)) : t < COUNTDOWN + 60 ? 'GO!' : '');
        put(v.banner, 'text', st.connected ? '' : `${st.name} reconnecting…`);
      });
      for (let i = rects.length; i < views.length; i++) put(views[i].root, 'display', 'none');
    },
    destroy: () => box.remove(),
  };
}

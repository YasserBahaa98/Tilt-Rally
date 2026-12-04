// Per-view HUD: place, lap, item, drift charge, connection state, countdown. DOM over the canvas,
// sized from each view's height so it reads from a sofa on 1 view or 6.
import { DRIFT_TIERS, driftTier } from '../sim/kart.ts';
import { COUNTDOWN, type Race } from '../sim/race.ts';
import type { Rect } from './layout.ts';
import { TIER_COLORS } from './fx.ts';

const ORD = ['1st', '2nd', '3rd', '4th', '5th', '6th'];
const ITEM = { nitro: 'NITRO', orb: 'ORB', mine: 'MINE' } as const;
export interface SeatStatus { name: string; connected: boolean; relay: boolean }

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
    for (const k of ['lap', 'tag', 'item', 'place', 'drift', 'center', 'banner']) {
      v[k] = document.createElement('div');
      v[k].className = k;
      v.root.append(v[k]);
    }
    box.append(v.root);
    return (views[i] = v);
  }

  return {
    update(race: Race, rects: Rect[], status: SeatStatus[]) {
      rects.forEach((r, i) => {
        const v = view(i), racer = race.racers[i], st = status[i];
        Object.assign(v.root.style, { left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px`, fontSize: `${Math.max(12, r.h * 0.045)}px` });
        v.lap.textContent = `LAP ${Math.min(race.track.def.laps, Math.max(1, racer.lap + 1))}/${race.track.def.laps}`;
        v.tag.textContent = st.relay ? 'RELAY' : '';
        v.item.textContent = racer.item ? `${ITEM[racer.item.kind]}${racer.item.uses > 1 ? ` ×${racer.item.uses}` : ''}` : '';
        v.item.classList.toggle('on', !!racer.item);
        v.place.textContent = racer.finish !== null ? 'FINISH' : ORD[racer.place - 1];
        const k = racer.k, tier = driftTier(k.driftCharge);
        v.drift.style.opacity = k.driftDir !== 0 ? '1' : '0';
        v.drift.style.background = `#${TIER_COLORS[tier].toString(16).padStart(6, '0')}`;
        v.drift.style.width = `${Math.min(1, k.driftCharge / DRIFT_TIERS[2]) * 30}%`;
        const t = race.tick;
        v.center.textContent = t < COUNTDOWN ? String(3 - Math.floor((t / COUNTDOWN) * 3)) : t < COUNTDOWN + 60 ? 'GO!' : '';
        v.banner.textContent = st.connected ? '' : `${st.name} reconnecting…`;
      });
      for (let i = rects.length; i < views.length; i++) views[i].root.style.display = 'none';
    },
    destroy: () => box.remove(),
  };
}

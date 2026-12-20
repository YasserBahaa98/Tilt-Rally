// Per-view race HUD, DOM over the canvas, sized from each view's height so it reads from a sofa:
// item slot with roulette (top left), lap and timer (top right), place badge
// (bottom right), minimap (bottom left), and in 1-2 player views a speedometer and standings strip.
import { DRIFT_TIERS, driftTier } from '../sim/kart.ts';
import type { ItemKind } from '../sim/items.ts';
import { COUNTDOWN, REV_GREEN, REV_PERFECT, ROULETTE, countDigit, revGreen, revPerfect, type Race } from '../sim/race.ts';
import type { Track } from '../sim/track.ts';
import { VEHICLES } from '../sim/vehicles.ts';
import { TIER_COLORS } from './fx.ts';
import type { Rect } from './layout.ts';
import { minimapPath } from './minimap.ts';

const ORD = ['1st', '2nd', '3rd', '4th', '5th', '6th'];
const PLACE_COLORS = ['#ffd84d', '#e6ecf5', '#ff9f5a', '#ffffff', '#ffffff', '#ffffff'];
export interface SeatStatus { name: string; color: string; connected: boolean; relay: boolean }

/** Item icons as small inline SVGs (viewBox 0 0 64 64). */
export const ITEM_ICON: Record<ItemKind, string> = {
  nitro: '<svg viewBox="0 0 64 64"><path d="M32 4c10 12 16 22 16 34a16 16 0 0 1-32 0c0-6 3-11 6-15 1 6 4 9 7 10-2-11 0-20 3-29z" fill="#ff7a1a" stroke="#1d1b2e" stroke-width="4" stroke-linejoin="round"/><path d="M32 30c5 6 8 10 8 15a8 8 0 0 1-16 0c0-5 4-9 8-15z" fill="#ffe14d"/></svg>',
  orb: '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="22" fill="#ff3db8" stroke="#1d1b2e" stroke-width="4"/><circle cx="32" cy="32" r="12" fill="#ffc2ea"/><circle cx="25" cy="24" r="5" fill="#fff"/></svg>',
  mine: '<svg viewBox="0 0 64 64"><path d="M10 46a22 22 0 0 1 44 0z" fill="#3a3550" stroke="#1d1b2e" stroke-width="4" stroke-linejoin="round"/><rect x="6" y="44" width="52" height="8" rx="4" fill="#5a5370" stroke="#1d1b2e" stroke-width="4"/><circle cx="32" cy="22" r="6" fill="#ff2a2a" stroke="#1d1b2e" stroke-width="3"/></svg>',
  drone: '<svg viewBox="0 0 64 64"><g stroke="#1d1b2e" stroke-width="4" stroke-linecap="round"><path d="M10 16h18M36 16h18M19 16v10M45 16v10"/><rect x="14" y="24" width="36" height="24" rx="12" fill="#ff9f1c"/></g><rect x="22" y="30" width="20" height="10" rx="5" fill="#12202f"/><circle cx="28" cy="35" r="2.5" fill="#5ff2ff"/><circle cx="36" cy="35" r="2.5" fill="#5ff2ff"/></svg>',
  shield: '<svg viewBox="0 0 64 64"><path d="M32 6l22 8v16c0 14-10 24-22 28C20 54 10 44 10 30V14z" fill="#4cc9f0" stroke="#1d1b2e" stroke-width="4" stroke-linejoin="round"/><path d="M32 14l14 5v11c0 9-6 16-14 19z" fill="#c8f7ff"/></svg>',
  comet: '<svg viewBox="0 0 64 64"><path d="M6 50L30 22l12 12z" fill="#ff7a1a" opacity="0.8"/><path d="M14 56L34 30l6 6z" fill="#ffd24d" opacity="0.9"/><circle cx="42" cy="22" r="14" fill="#ffd24d" stroke="#1d1b2e" stroke-width="4"/><circle cx="46" cy="18" r="5" fill="#fff6d6"/></svg>',
  surge: '<svg viewBox="0 0 64 64"><path d="M38 4L14 36h14l-4 24 26-34H36z" fill="#ffe14d" stroke="#1d1b2e" stroke-width="4" stroke-linejoin="round"/></svg>',
};
const KINDS = Object.keys(ITEM_ICON) as ItemKind[];

export const fmtTime = (ticks: number) => {
  const cs = Math.max(0, Math.round((ticks / 60) * 100));
  return `${Math.floor(cs / 6000)}:${String(Math.floor(cs / 100) % 60).padStart(2, '0')}.${String(cs % 100).padStart(2, '0')}`;
};


/** Whether a #rrggbb colour is pale enough to want dark text on it. */
const light = (hex: string) => { const n = parseInt(hex.slice(1), 16); return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 180; };
const el = (cls: string, parent: HTMLElement, tag = 'div') => { const e = document.createElement(tag); e.className = cls; parent.append(e); return e; };

/** Restart a CSS animation on an element (used when a value changes: place, countdown, banner). */
function bump(e: Element) { e.classList.remove('bump'); void (e as HTMLElement).offsetWidth; e.classList.add('bump'); }

interface View {
  root: HTMLElement; item: HTMLElement; icon: HTMLElement; uses: HTMLElement; who: HTMLElement; lap: HTMLElement; timer: HTMLElement;
  place: HTMLElement; ord: HTMLElement; dots: HTMLElement[]; speedFg: Element; speedNum: Element; strip: HTMLElement;
  drift: HTMLElement; center: HTMLElement; banner: HTMLElement; tag: HTMLElement; lost: HTMLElement;
  pips: HTMLElement[]; fills: HTMLElement[]; stamp: HTMLElement; warn: HTMLElement; flash: HTMLElement; glow: HTMLElement; delta: HTMLElement;
  speedo: HTMLElement;
  lastLap: number; bannerUntil: number; lastCount: string; finished: boolean;
  note: string; noteUntil: number;
  queue: { text: string; color: string }[]; stampUntil: number; lastTier: number; lastPlace: number; deltaAt: number;
}
/** Callouts waiting per view at most: a pack's burst of events doesn't back up for seconds. */
const QUEUE = 3, STAMP_MS = 850; // a little under the 0.9 s stamp animation, so it is never seen again at full size after it ends

export function mountHud(root: HTMLElement, track: Track) {
  const box = el('hud', root);
  // The course's title card over the start, wiped away as the camera swoops in (CSS only).
  el('card chunky', box).textContent = track.def.name;
  const map = minimapPath(track, 100, 6);
  let L = track.def.laps;
  const views: View[] = [];

  function view(i: number, n: number): View {
    if (views[i]) return views[i];
    const r = el('view', box);
    const item = el('item', r), icon = el('icon', item), uses = el('uses chunky', item);
    const who = el('who chunky', r);
    const lapBox = el('lapbox', r), lap = el('lap chunky', lapBox), timer = el('timer chunky', lapBox);
    const place = el('place', r), ord = el('ord chunky', place);
    const mm = el('minimap', r);
    // The outline is drawn once; the dots are separate layers moved with transforms (no repaint).
    const alt = map.routes ? `<path d="${map.routes}" class="edge"/><path d="${map.routes}" class="road alt"/>` : '';
    mm.innerHTML = `<svg viewBox="0 0 100 100">${alt}<path d="${map.d}" class="edge"/><path d="${map.d}" class="road"/></svg>${Array.from({ length: n }, () => '<i><b></b></i>').join('')}`;
    const speedo = el('speedo', r);
    // Before GO it is the rev gauge: the green band and its bright sweet spot on an outer ring, the fill is the engine's rev.
    const band = (cls: string, [a, b]: readonly [number, number]) => `<path d="M3 55 A47 47 0 0 1 97 55" class="band ${cls}" pathLength="100" stroke-dasharray="${(b - a) * 100} 100" stroke-dashoffset="${-a * 100}"/>`;
    speedo.innerHTML = `<i class="hint">Rev with <em>GAS</em>, land in the <em class="g">GREEN</em> at GO</i><svg viewBox="0 0 100 60">${band('g', REV_GREEN)}${band('p', REV_PERFECT)}<path d="M10 55 A40 40 0 0 1 90 55" class="bg" pathLength="100"/><path d="M10 55 A40 40 0 0 1 90 55" class="fg" pathLength="100"/></svg><b class="chunky"></b>`;
    const strip = el('standings', r);
    const drift = el('drift', r), center = el('center chunky', r), banner = el('banner chunky', r), tag = el('tag', r), lost = el('lost chunky', r);
    // Drift meter: three pips that fill (transform only, no layout) and pop as each tier is reached.
    drift.innerHTML = [1, 2, 3].map((n) => `<i style="--t:#${TIER_COLORS[n].toString(16).padStart(6, '0')}"><b></b></i>`).join('');
    const glow = el('glow', r), stamp = el('stamp chunky', r), warn = el('warn', r), flash = el('flash', r), delta = el('delta chunky', place);
    warn.innerHTML = `<span>${ITEM_ICON.drone}</span>▲`;
    return (views[i] = {
      root: r, item, icon, uses, who, lap, timer, place, ord, dots: Array.from(mm.querySelectorAll('i')),
      speedFg: speedo.querySelector('.fg')!, speedNum: speedo.querySelector('b')!, strip, drift, center, banner, tag, lost,
      pips: Array.from(drift.querySelectorAll('i')), fills: Array.from(drift.querySelectorAll('b')), stamp, warn, flash, glow, delta,
      speedo,
      lastLap: -1, bannerUntil: 0, lastCount: '', finished: false, note: '', noteUntil: 0,
      queue: [], stampUntil: 0, lastTier: 0, lastPlace: 0, deltaAt: -1e9,
    });
  }

  // Only touch the DOM when a value changes: rewriting text and styles every frame costs layout
  // work six times over and shows up as stutter on integrated graphics.
  const last = new Map<Element, Record<string, string>>();
  const put = (e: Element, key: string, value: string) => {
    let seen = last.get(e);
    if (!seen) last.set(e, (seen = {}));
    if (seen[key] === value) return false;
    seen[key] = value;
    if (key === 'text') e.textContent = value;
    else if (key === 'html') e.innerHTML = value;
    else if (key === 'class') e.setAttribute('class', value);
    else if (key.startsWith('@')) e.setAttribute(key.slice(1), value);
    else (e as HTMLElement).style.setProperty(key, value);
    return true;
  };

  function callout(i: number, text: string, color: string) {
    const v = views[i];
    if (v && v.queue.length < QUEUE) v.queue.push({ text, color });
  }
  return {
    update(race: Race, rects: Rect[], status: SeatStatus[], now = performance.now()) {
      const t = race.tick, big = rects.length <= 2;
      L = race.laps;
      const standings = big ? race.standings() : [];
      rects.forEach((r, i) => {
        const v = view(i, race.racers.length), racer = race.racers[i], st = status[i], k = racer.k;
        put(v.root, 'display', 'block');
        put(v.root, 'left', `${r.x}px`); put(v.root, 'top', `${r.y}px`); put(v.root, 'width', `${r.w}px`); put(v.root, 'height', `${r.h}px`);
        put(v.root, 'font-size', `${Math.max(11, Math.round(Math.min(r.h * 0.042, r.w * 0.03)))}px`);
        put(v.root, '--c', st.color);
        put(v.root, 'class', big ? 'view big' : 'view');
        put(v.who, 'text', st.name);
        put(v.who, 'color', light(st.color) ? '#1d1b2e' : '#fff'); // dark text on a pale plate (keyboard seats are white)

        // Item slot: spins through the icons during the roulette, then lands with a pop.
        const kind = !racer.item ? '' : racer.itemIn > 0 ? KINDS[Math.floor((ROULETTE - racer.itemIn) / 4) % KINDS.length] : racer.item.kind;
        if (put(v.icon, 'html', kind ? ITEM_ICON[kind as ItemKind] : '') && racer.item && racer.itemIn === 0) bump(v.item);
        put(v.item, 'class', racer.item ? (racer.itemIn > 0 ? 'item on rolling' : 'item on') : 'item');
        put(v.uses, 'text', racer.item && racer.itemIn === 0 && racer.item.uses > 1 ? `×${racer.item.uses}` : '');

        // Lap and time.
        // A sprint has one run: metres to the finish line (in tens, so the text changes less often) instead of the lap.
        const sprint = race.track.def.finish;
        if (sprint !== undefined) put(v.lap, 'html', `${racer.finish !== null ? 0 : Math.ceil(Math.max(0, racer.lap < 0 ? sprint * race.track.length + race.track.length - k.s : sprint * race.track.length - k.s) / 10) * 10}<small> m</small>`);
        else put(v.lap, 'html', `<small>LAP</small> ${Math.min(L, Math.max(1, racer.lap + 1))}<small>/${L}</small>`);
        // The timer ticks in tenths on screen (repainting text every frame, six times over, is costly).
        const shown = racer.finish !== null ? racer.finish - COUNTDOWN : Math.max(0, t - COUNTDOWN) - (Math.max(0, t - COUNTDOWN) % 6);
        put(v.timer, 'text', big || racer.finish !== null ? fmtTime(shown) : ''); // 3-6 views: no running clock (less clutter, less repainting)

        // Place badge; bounces when the place changes.
        const done = racer.finish !== null;
        if (put(v.ord, 'text', ORD[racer.place - 1]) && t > COUNTDOWN) bump(v.place);
        // Overtakes: a green up arrow by the badge, a red down one when passed (at most one a second).
        if (v.lastPlace && racer.place !== v.lastPlace && t > COUNTDOWN && !done && now - v.deltaAt > 1000) {
          const up = racer.place < v.lastPlace;
          put(v.delta, 'text', up ? '▲' : '▼'); put(v.delta, 'class', `delta chunky ${up ? 'up' : 'down'}`); bump(v.delta);
          v.deltaAt = now;
        }
        if (now - v.deltaAt > 900) put(v.delta, 'text', '');
        v.lastPlace = racer.place;
        put(v.ord, 'color', PLACE_COLORS[racer.place - 1]);

        // Minimap dots: everyone in their colour, you bigger and on top. 20 times a second is plenty.
        if (t % 3 === 0) race.racers.forEach((o, j) => {
          const [x, y] = map.project(o.k.x, o.k.z), dot = v.dots[j];
          put(dot, 'transform', `translate(${x.toFixed(1)}%, ${y.toFixed(1)}%)`); // a kart standing still: no style write
          put(dot, 'class', j === i ? 'me' : '');
          put(dot, '--c', status[j]?.color ?? '#fff');
        });

        // Before GO the speedometer is the rev gauge, in every view; after it, the speedometer (1-2 player views only).
        const revving = t < COUNTDOWN;
        const state = racer.rev > REV_GREEN[1] ? 'over' : revPerfect(racer.rev) ? 'perfect' : revGreen(racer.rev) ? 'green' : '';
        put(v.speedo, 'class', revving ? `speedo revving ${state}` : 'speedo');
        if (revving) {
          put(v.speedFg, '@stroke-dasharray', `${(racer.rev * 100).toFixed(1)} 100`);
          put(v.speedNum, 'text', ({ over: 'TOO HIGH', perfect: 'PERFECT!', green: 'GOOD', '': 'REV' } as const)[state]);
        } else if (big) {
          const top = VEHICLES[racer.vehicle].top * 1.35;
          put(v.speedFg, '@stroke-dasharray', `${Math.round(Math.min(1, Math.max(0, k.speed) / top) * 100)} 100`);
          put(v.speedNum, 'text', String(Math.round(Math.max(0, k.speed) * 3.6)));
        }
        if (big) {
          put(v.strip, 'display', standings.length > 1 ? '' : 'none'); // alone: your name is already on the plate
          put(v.strip, 'html', standings.map((o) => {
            const j = race.racers.indexOf(o);
            return `<div class="${j === i ? 'me' : ''}" style="--c:${status[j]?.color ?? '#fff'}"><b>${o.place}</b>${status[j]?.name ?? ''}</div>`;
          }).join(''));
        }

        // Drift charge: each pip fills towards its tier, pops when reached; at the top tier the whole meter glows.
        const tier = k.driftDir !== 0 ? driftTier(k.driftCharge) : 0;
        put(v.drift, 'opacity', k.driftDir !== 0 ? '1' : '0');
        for (let n = 0; n < 3; n++) {
          const lo = n ? DRIFT_TIERS[n - 1] : 0, f = k.driftDir !== 0 ? Math.min(1, Math.max(0, (k.driftCharge - lo) / (DRIFT_TIERS[n] - lo))) : 0;
          put(v.fills[n], 'transform', `scaleX(${f.toFixed(2)})`);
          if (put(v.pips[n], 'class', tier > n ? 'on' : '') && tier > n) bump(v.pips[n]);
        }
        put(v.drift, 'class', tier === 3 ? 'drift max' : 'drift');
        v.lastTier = tier;
        // Incoming homing drone: a pulsing warning at the bottom of the target's view.
        put(v.warn, 'class', race.shots.some((s) => s.kind === 'drone' && s.target === i) ? 'warn on' : 'warn');

        // Countdown 3-2-1-GO!, then banners for the final lap and the finish.
        const digit = countDigit(t), count = digit > 0 ? String(digit) : t >= COUNTDOWN && t < COUNTDOWN + 60 ? 'GO!' : '';
        if (count !== v.lastCount) {
          v.lastCount = count;
          put(v.center, 'text', count);
          put(v.center, 'class', `center chunky ${count === 'GO!' ? 'go' : ''}`);
          if (count) bump(v.center);
        }
        if (racer.lap !== v.lastLap) {
          if (racer.lap === L - 1 && L > 1 && v.lastLap >= 0 && !done) { put(v.banner, 'text', 'FINAL LAP!'); v.bannerUntil = now + 2200; bump(v.banner); }
          v.lastLap = racer.lap;
        }
        // Over the line: a big stamp of the place you finished in, high, above the kart the camera swings round to.
        if (done && !v.finished) { v.finished = true; put(v.banner, 'text', ORD[racer.place - 1]); put(v.banner, 'font-size', '6em'); put(v.banner, 'top', '6%'); put(v.banner, 'color', racer.place === 1 ? '#ffe14d' : '#fff3c4'); v.bannerUntil = now + 4000; bump(v.banner); }
        if (now > v.bannerUntil) put(v.banner, 'text', '');
        put(v.tag, 'text', now < v.noteUntil ? v.note : st.relay ? 'RELAY' : '');
        // Thrill callouts: one big stamp at a time, the rest wait their turn.
        if (now > v.stampUntil && v.queue.length) {
          const c = v.queue.shift()!;
          put(v.stamp, 'text', c.text); put(v.stamp, '--k', c.color); bump(v.stamp);
          v.stampUntil = now + STAMP_MS;
        } else if (now > v.stampUntil) put(v.stamp, 'text', '');
        put(v.lost, 'text', st.connected ? '' : `${st.name} reconnecting…`);
      });
      for (let i = rects.length; i < views.length; i++) put(views[i].root, 'display', 'none');
    },
    /** A big stamp low in one view's centre, for major moments only (HIT!). Queued behind any showing. */
    callout,
    /** A soft glow around one view's edges in the moment's colour: the wordless cue for small moments (a trick, a close call, a block). */
    glow(i: number, color: string) { const v = views[i]; if (v) { v.glow.style.setProperty('--g', color); v.glow.classList.remove('go'); void v.glow.offsetWidth; v.glow.classList.add('go'); } },
    /** A quick white flash over one view (a hit taken, a respawn). */
    flash(i: number) { const v = views[i]; if (v) { v.flash.classList.remove('go'); void v.flash.offsetWidth; v.flash.classList.add('go'); } },
    /** A short note in one view's corner (e.g. the camera just changed). */
    note(i: number, text: string, ms = 1500) { const v = views[i]; if (v) { v.note = text; v.noteUntil = performance.now() + ms; } },
    destroy: () => box.remove(),
    /** Hide or show the whole HUD (the photo-finish replay hides it). */
    set hidden(h: boolean) { box.style.display = h ? 'none' : ''; },
  };
}

// Every texture is painted on a canvas at start-up: nothing is downloaded. Each is made once,
// on first use, and tiles (RepeatWrapping) so a small image covers a whole track.
import * as THREE from 'three';
import { makeRng } from '../sim/rng.ts';
import { shared } from './dispose.ts';
import { FACE_CELL, type Expression } from './face.ts';

type Paint = (g: CanvasRenderingContext2D, w: number, h: number, rnd: () => number) => void;

function canvasTexture(w: number, h: number, paint: Paint, repeat = true): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d')!;
  paint(g, w, h, makeRng(w * 31 + h));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  made.push(t);
  return shared(t);
}

// Sharp road and textures at grazing angles on High; light on Low.
const made: THREE.Texture[] = [];
let aniso = 4;
/** Anisotropic filtering for every painted texture, now and later (e.g. 16 on High, 2 on Low). */
export function setAnisotropy(n: number) {
  if (n === aniso) return;
  aniso = n;
  for (const t of made) { t.anisotropy = n; t.needsUpdate = true; }
}

/** Dots drawn at (x, y) and, near the edges, again on the opposite edge, so the tile has no seams. */
function dot(g: CanvasRenderingContext2D, w: number, h: number, x: number, y: number, r: number) {
  for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) {
    if (x + ox < -r || x + ox > w + r || y + oy < -r || y + oy > h + r) continue;
    g.beginPath(); g.arc(x + ox, y + oy, r, 0, Math.PI * 2); g.fill();
  }
}

function speckle(g: CanvasRenderingContext2D, w: number, h: number, rnd: () => number, n: number, colors: string[], r: [number, number]) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = colors[(rnd() * colors.length) | 0];
    dot(g, w, h, rnd() * w, rnd() * h, r[0] + rnd() * (r[1] - r[0]));
  }
}

const once = <T>(make: () => T) => { let v: T | undefined; return () => (v ??= make()); };

export const TEX = {
  // 512 px over 7 m of road: fine grain, a few darker patches, and a cross seam per tile that flicks past at speed.
  asphalt: once(() => canvasTexture(512, 512, (g, w, h, rnd) => {
    g.fillStyle = '#4f5260'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, rnd, 26, ['#474a57', '#565968'], [24, 60]);
    speckle(g, w, h, rnd, 9000, ['#444755', '#5b5e6d', '#666979', '#3d404c'], [0.5, 1.4]);
    speckle(g, w, h, rnd, 260, ['#34363f', '#777a8b'], [1.2, 2.6]);
    g.fillStyle = '#2f313a'; g.fillRect(0, 0, w, 3); // tar seam
    g.fillStyle = '#6a6d7c'; g.fillRect(0, 3, w, 1);
  })),
  kerb: once(() => canvasTexture(128, 32, (g, w, h) => {
    for (let i = 0; i < 2; i++) {
      g.fillStyle = i ? '#f6f2e8' : '#e53b2c';
      g.fillRect(i * w / 2, 0, w / 2, h);
    }
    g.fillStyle = '#0000002a'; g.fillRect(0, h * 0.8, w, h * 0.2); // shaded outer lip
    g.fillStyle = '#ffffff33'; g.fillRect(0, 0, w, h * 0.12);
  })),
  sand: once(() => canvasTexture(256, 256, (g, w, h, rnd) => {
    g.fillStyle = '#f0d49a'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#e2bf7f'; g.lineWidth = 3;
    for (let y = 0; y < h; y += 22) { // gentle ripples, periodic across the tile
      g.beginPath();
      for (let x = 0; x <= w; x += 8) g.lineTo(x, y + Math.sin((x / w) * Math.PI * 4 + y) * 4);
      g.stroke();
    }
    speckle(g, w, h, rnd, 1200, ['#f7e2b5', '#e0bd80', '#d8b16f'], [0.5, 1.3]);
  })),
  grass: once(() => canvasTexture(256, 256, (g, w, h, rnd) => {
    g.fillStyle = '#6cc24a'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, rnd, 260, ['#5db33d', '#7dd158', '#63b944'], [5, 14]);
    speckle(g, w, h, rnd, 1800, ['#4f9e33', '#8ee06a', '#5aad3b'], [0.6, 1.5]);
    for (let i = 0; i < 26; i++) { // tiny flowers
      const x = rnd() * w, y = rnd() * h;
      g.fillStyle = ['#ffffff', '#ffe14d', '#ff7fae', '#ffffff'][(rnd() * 4) | 0];
      for (let p = 0; p < 4; p++) dot(g, w, h, x + Math.cos(p * 1.57) * 2, y + Math.sin(p * 1.57) * 2, 1.6);
      g.fillStyle = '#ffb703'; dot(g, w, h, x, y, 1.1);
    }
  })),
  foam: once(() => canvasTexture(256, 64, (g, w, h, rnd) => {
    g.fillStyle = '#ffffffee';
    for (let i = 0; i < 70; i++) dot(g, w, h, rnd() * w, h * 0.5 + (rnd() - 0.5) * h * 0.6, 3 + rnd() * 9);
  })),
  capsule: once(() => canvasTexture(128, 128, (g, w) => {
    g.fillStyle = '#fff8e1'; g.beginPath(); g.arc(w / 2, w / 2, w * 0.46, 0, Math.PI * 2); g.fill();
    g.lineWidth = 6; g.strokeStyle = '#1d1b2e'; g.stroke();
    g.beginPath();
    for (const [x, y] of [[0.58, 0.12], [0.3, 0.55], [0.5, 0.55], [0.4, 0.88], [0.72, 0.42], [0.52, 0.42]]) g.lineTo(x * w, y * w);
    g.closePath();
    g.fillStyle = '#ffc61a'; g.fill(); g.lineWidth = 5; g.lineJoin = 'round'; g.stroke();
  }, false)),
  /** City pavement: big square slabs with joints and a few speckles. */
  pavement: once(() => canvasTexture(256, 256, (g, w, h, rnd) => {
    g.fillStyle = '#4b4f66'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = ['#525770', '#4a4e66', '#565b75'][(x * 3 + y * 5) % 3]; g.fillRect(x * 64 + 2, y * 64 + 2, 60, 60); }
    speckle(g, w, h, rnd, 700, ['#43475c', '#5e6380'], [0.6, 1.4]);
  })),
  /** Snow: soft white with blue-grey drifts and sparkles. */
  snow: once(() => canvasTexture(256, 256, (g, w, h, rnd) => {
    g.fillStyle = '#eef4fb'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, rnd, 220, ['#dde8f4', '#e5eef8', '#d3e1f0'], [6, 16]);
    speckle(g, w, h, rnd, 500, ['#ffffff', '#cbdcef'], [0.5, 1.4]);
  })),
  /** Packed snow by the road: whiter with tyre-ish streaks. */
  snowPack: once(() => canvasTexture(256, 256, (g, w, h, rnd) => {
    g.fillStyle = '#e3ecf6'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, rnd, 900, ['#d0dcea', '#f4f8fc'], [0.6, 2]);
  })),
  /** Volcanic rock: dark with warm cracks. */
  rock: once(() => canvasTexture(256, 256, (g, w, h, rnd) => {
    g.fillStyle = '#4a3a3e'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, rnd, 300, ['#3d3034', '#56454a', '#433538'], [5, 14]);
    g.strokeStyle = '#ff7a1a55'; g.lineWidth = 2;
    for (let i = 0; i < 18; i++) { g.beginPath(); let x = rnd() * w, y = rnd() * h; g.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (rnd() - 0.5) * 40; y += (rnd() - 0.5) * 40; g.lineTo(x, y); } g.stroke(); }
  })),
  /** Ash: warm grey grit. */
  ash: once(() => canvasTexture(256, 256, (g, w, h, rnd) => {
    g.fillStyle = '#6e6266'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, rnd, 1600, ['#5f5458', '#7c7074', '#66595d'], [0.6, 1.8]);
  })),
  /** Lit windows for toy-city blocks (emissive map): a grid, some lit warm, some dark. */
  windows: once(() => canvasTexture(128, 128, (g, w, h, rnd) => {
    g.fillStyle = '#000000'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) if (rnd() < 0.6) { g.fillStyle = ['#ffd84d', '#ffe9a8', '#7df9ff', '#ff9fd8'][(rnd() * 4) | 0]; g.fillRect(x * 32 + 8, y * 16 + 4, 16, 9); }
  })),
  /** Boost pad: bright chevrons pointing along the track. */
  chevron: once(() => canvasTexture(64, 64, (g, w) => {
    g.fillStyle = '#ffb703'; g.fillRect(0, 0, w, w);
    g.fillStyle = '#fff6c8';
    for (let k = 0; k < 2; k++) { g.beginPath(); const y = k * 32; g.moveTo(8, y + 28); g.lineTo(32, y + 6); g.lineTo(56, y + 28); g.lineTo(56, y + 40 > 64 ? 64 : y + 38); g.lineTo(32, y + 16); g.lineTo(8, y + 38); g.closePath(); g.fill(); }
  })),
  /** Conveyor belt: dark rubber with yellow cross slats. */
  belt: once(() => canvasTexture(64, 64, (g, w) => {
    g.fillStyle = '#2f2c38'; g.fillRect(0, 0, w, w);
    g.fillStyle = '#ffc61a'; g.fillRect(0, 26, w, 10);
    g.fillStyle = '#1d1b2e'; g.fillRect(0, 36, w, 3);
  })),
  /** Soft round particle sprite (white, alpha falls off). */
  soft: once(() => canvasTexture(64, 64, (g, w) => {
    const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    r.addColorStop(0, '#ffffffff'); r.addColorStop(0.45, '#ffffffaa'); r.addColorStop(1, '#ffffff00');
    g.fillStyle = r; g.fillRect(0, 0, w, w);
  }, false)),
  /** Five-point star sprite with a soft glow, for drift sparks and hit stars. */
  star: once(() => canvasTexture(64, 64, (g, w) => {
    const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    r.addColorStop(0, '#ffffffaa'); r.addColorStop(1, '#ffffff00');
    g.fillStyle = r; g.fillRect(0, 0, w, w);
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5, rad = i % 2 ? w * 0.17 : w * 0.42;
      g.lineTo(w / 2 + Math.cos(a) * rad, w / 2 + Math.sin(a) * rad);
    }
    g.closePath(); g.fillStyle = '#ffffff'; g.fill();
  }, false)),
  /** The robots' screen faces: a 4x2 sheet of 128px cells, one expression per cell. */
  faces: once(() => {
    const t = canvasTexture(512, 256, (g) => {
      for (const [e, [c, r]] of Object.entries(FACE_CELL)) drawFace(g, c * 128, r * 128, e as Expression);
    }, false);
    return t;
  }),
};

/** One face, drawn into a 128px cell: glowing cyan features on a dark screen. */
export function drawFace(g: CanvasRenderingContext2D, x: number, y: number, e: Expression) {
  g.save();
  g.translate(x, y);
  g.fillStyle = '#12202f'; g.fillRect(0, 0, 128, 128);
  const glow = e === 'hurt' || e === 'dizzy' ? '#ff6b6b' : e === 'boost' ? '#ffd84d' : e === 'static' ? '#c8f7ff' : '#5ff2ff';
  g.strokeStyle = g.fillStyle = glow;
  g.shadowColor = glow; g.shadowBlur = 10;
  g.lineWidth = 9; g.lineCap = g.lineJoin = 'round';
  const line = (pts: number[][]) => { g.beginPath(); pts.forEach(([a, b]) => g.lineTo(a, b)); g.stroke(); };
  const arc = (cx: number, cy: number, r: number, a0: number, a1: number) => { g.beginPath(); g.arc(cx, cy, r, a0, a1); g.stroke(); };
  const eye = (cx: number, cy: number, rx: number, ry: number) => { g.beginPath(); g.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); g.fill(); };
  switch (e) {
    case 'happy': eye(42, 52, 9, 13); eye(86, 52, 9, 13); arc(64, 72, 22, 0.2, Math.PI - 0.2); break;
    case 'focus': line([[30, 42], [54, 50]]); line([[98, 42], [74, 50]]); eye(44, 60, 8, 8); eye(84, 60, 8, 8); line([[48, 92], [80, 92]]); break;
    case 'smirk': line([[32, 54], [54, 54]]); eye(86, 52, 9, 13); line([[44, 90], [66, 94], [88, 82]]); break;
    case 'dizzy':
      for (const cx of [42, 86]) { g.beginPath(); for (let a = 0; a < 12; a += 0.3) g.lineTo(cx + Math.cos(a) * a * 1.4, 54 + Math.sin(a) * a * 1.4); g.lineWidth = 5; g.stroke(); }
      g.lineWidth = 8; line([[40, 96], [52, 90], [64, 96], [76, 90], [88, 96]]); break;
    case 'boost': line([[30, 46], [52, 56], [30, 64]]); line([[98, 46], [76, 56], [98, 64]]); eye(64, 92, 14, 12); break;
    case 'hurt': line([[34, 42], [52, 62]]); line([[52, 42], [34, 62]]); line([[76, 42], [94, 62]]); line([[94, 42], [76, 62]]); arc(64, 104, 16, Math.PI + 0.3, -0.3); break;
    case 'cheer': line([[30, 58], [42, 44], [54, 58]]); line([[74, 58], [86, 44], [98, 58]]); g.beginPath(); g.arc(64, 76, 24, 0, Math.PI); g.closePath(); g.fill(); break;
    case 'static':
      g.shadowBlur = 0;
      for (let i = 0; i < 26; i++) { g.globalAlpha = 0.3 + ((i * 37) % 7) / 10; g.fillRect(8, 8 + i * 4.5, 112 * (0.4 + ((i * 53) % 11) / 18), 2.5); }
      break;
  }
  g.restore();
}

const kerbs = new Map<string, THREE.CanvasTexture>();
/** Kerb stripes in any two colours (each course has its own). */
export function kerbOf(a: string, b: string): THREE.CanvasTexture {
  const key = a + b;
  let t = kerbs.get(key);
  if (!t) kerbs.set(key, (t = canvasTexture(128, 32, (g, w, h) => {
    g.fillStyle = a; g.fillRect(0, 0, w / 2, h);
    g.fillStyle = b; g.fillRect(w / 2, 0, w / 2, h);
    g.fillStyle = '#0000002a'; g.fillRect(0, h * 0.8, w, h * 0.2);
    g.fillStyle = '#ffffff33'; g.fillRect(0, 0, w, h * 0.12);
  })));
  return t;
}

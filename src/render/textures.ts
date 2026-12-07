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
/** Have a texture made elsewhere follow the quality's anisotropy until it is disposed. */
export function followAnisotropy<T extends THREE.Texture>(t: T): T {
  t.anisotropy = aniso;
  made.push(t);
  t.addEventListener('dispose', () => { const i = made.indexOf(t); if (i >= 0) made.splice(i, 1); });
  return t;
}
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
      g.fillStyle = i ? '#efeadf' : '#c23a2a';
      g.fillRect(i * w / 2, 0, w / 2, h);
    }
    g.fillStyle = '#0000002a'; g.fillRect(0, h * 0.8, w, h * 0.2); // shaded outer lip
    g.fillStyle = '#ffffff33'; g.fillRect(0, 0, w, h * 0.12);
  })),
  sand: once(() => canvasTexture(256, 256, (g, w, h, rnd) => {
    g.fillStyle = '#e4cc9a'; g.fillRect(0, 0, w, h);
    g.strokeStyle = '#d3b680'; g.lineWidth = 3;
    for (let y = 0; y < h; y += 22) { // gentle ripples, periodic across the tile
      g.beginPath();
      for (let x = 0; x <= w; x += 8) g.lineTo(x, y + Math.sin((x / w) * Math.PI * 4 + y) * 4);
      g.stroke();
    }
    speckle(g, w, h, rnd, 1200, ['#efdcb4', '#d2b482', '#c8a873'], [0.5, 1.3]);
  })),
  grass: once(() => canvasTexture(256, 256, (g, w, h, rnd) => {
    g.fillStyle = '#5a9440'; g.fillRect(0, 0, w, h);
    speckle(g, w, h, rnd, 260, ['#4e8738', '#679f4a', '#538c3b'], [5, 14]);
    speckle(g, w, h, rnd, 1800, ['#437a2f', '#76ad57', '#4d8636'], [0.6, 1.5]);
    for (let i = 0; i < 14; i++) { // a few wild flowers
      const x = rnd() * w, y = rnd() * h;
      g.fillStyle = ['#f1eee4', '#e8c95a', '#f1eee4'][(rnd() * 3) | 0];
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
  /** Lit windows for city towers (emissive map): a grid, some lit warm, some dark. */
  windows: once(() => canvasTexture(128, 128, (g, w, h, rnd) => {
    g.fillStyle = '#000000'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 4; x++) if (rnd() < 0.5) { g.fillStyle = ['#f6c96a', '#fff0c8', '#cfe2ff', '#f6c96a'][(rnd() * 4) | 0]; g.fillRect(x * 32 + 8, y * 16 + 4, 16, 9); }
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
  /** Contact shadow: a dark core that falls off quickly, so it reads on dark asphalt too. */
  contact: once(() => canvasTexture(64, 64, (g, w) => {
    const r = g.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2);
    r.addColorStop(0, '#ffffffff'); r.addColorStop(0.4, '#ffffffe0'); r.addColorStop(0.75, '#ffffff40'); r.addColorStop(1, '#ffffff00');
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
  /** The drivers' portraits (HUD place badge): a 4x2 sheet of 128px cells, one expression per cell. */
  faces: once(() => {
    const t = canvasTexture(512, 256, (g) => {
      for (const [e, [c, r]] of Object.entries(FACE_CELL)) drawFace(g, c * 128, r * 128, e as Expression);
    }, false);
    return t;
  }),
};

/** One driver portrait, drawn into a 128px cell: a helmet in profile on a dark tile. The mood shows in the
 *  helmet's tilt and what's around it (motion lines, a glow, a raised glove), never in a face. */
export function drawFace(g: CanvasRenderingContext2D, x: number, y: number, e: Expression) {
  g.save();
  g.translate(x, y);
  const bg = g.createLinearGradient(0, 0, 0, 128);
  bg.addColorStop(0, '#2a3344'); bg.addColorStop(1, '#161b26');
  g.fillStyle = bg; g.fillRect(0, 0, 128, 128);
  g.lineCap = g.lineJoin = 'round';
  const lines = (color: string, ys: number[], x0: number, len: number) => {
    g.strokeStyle = color; g.lineWidth = 5;
    for (const yy of ys) { g.beginPath(); g.moveTo(x0, yy); g.lineTo(x0 - len, yy); g.stroke(); }
  };
  if (e === 'boost') { const r = g.createRadialGradient(64, 66, 10, 64, 66, 64); r.addColorStop(0, '#ffcf4d88'); r.addColorStop(1, '#ffcf4d00'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); lines('#ffcf4d', [44, 66, 88], 30, 22); }
  if (e === 'focus') lines('#9fb3cc', [52, 80], 26, 16);
  if (e === 'hurt') { g.fillStyle = '#ff4d4d33'; g.fillRect(0, 0, 128, 128); }
  const tilt = { happy: 0, focus: 0.18, smirk: -0.28, dizzy: 0.42, boost: 0.12, hurt: 0.5, cheer: -0.3, static: 0.3 }[e];
  g.translate(68, 70); g.rotate(tilt);
  // Shell (facing right), with a stripe over the top and a dark chin bar.
  g.fillStyle = '#e9edf3'; g.strokeStyle = '#0d1018'; g.lineWidth = 6;
  g.beginPath(); g.ellipse(0, 0, 38, 36, 0, 0, Math.PI * 2); g.fill(); g.stroke();
  g.strokeStyle = '#c9312e'; g.lineWidth = 8; g.beginPath(); g.arc(0, 0, 30, Math.PI * 1.15, Math.PI * 1.75); g.stroke();
  // Visor: a dark band across the front with a cool glint.
  g.fillStyle = '#121a26'; g.beginPath(); g.moveTo(4, -14); g.quadraticCurveTo(40, -16, 39, 4); g.lineTo(10, 6); g.closePath(); g.fill();
  g.strokeStyle = '#5f84a8'; g.lineWidth = 3; g.beginPath(); g.moveTo(16, -10); g.lineTo(30, -10); g.stroke();
  g.fillStyle = '#3a4252'; g.beginPath(); g.moveTo(8, 12); g.quadraticCurveTo(34, 12, 32, 26); g.quadraticCurveTo(12, 34, 2, 24); g.closePath(); g.fill();
  if (e === 'hurt') { g.strokeStyle = '#ff6b6b'; g.lineWidth = 3; g.beginPath(); g.moveTo(14, -12); g.lineTo(20, -4); g.lineTo(16, 2); g.stroke(); }
  g.restore(); g.save(); g.translate(x, y);
  g.lineCap = 'round';
  if (e === 'dizzy') { g.strokeStyle = '#cfd8e6'; g.lineWidth = 4; for (const [cx, a0] of [[30, 3.6], [100, 5.2], [64, 2.6]]) { g.beginPath(); g.arc(cx, cx === 64 ? 18 : 40, 12, a0, a0 + 1.8); g.stroke(); } }
  if (e === 'smirk') { g.fillStyle = '#ff9f2e'; for (const [px, py] of [[22, 104], [34, 112], [14, 114]]) { g.beginPath(); g.arc(px, py, 4, 0, Math.PI * 2); g.fill(); } }
  if (e === 'cheer') { // a raised glove beside the helmet
    g.strokeStyle = '#0d1018'; g.lineWidth = 5; g.fillStyle = '#e9edf3';
    g.beginPath(); g.roundRect(98, 12, 20, 24, 7); g.fill(); g.stroke();
    g.fillRect(103, 34, 10, 22); g.strokeRect(103, 34, 10, 22);
  }
  if (e === 'static') { g.fillStyle = '#8fd8ff'; for (let i = 0; i < 18; i++) { g.globalAlpha = 0.25 + ((i * 37) % 7) / 14; g.fillRect(0, 6 + i * 7, 128 * (0.4 + ((i * 53) % 11) / 18), 2); } }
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

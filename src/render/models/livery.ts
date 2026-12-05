// A kart's paint job, drawn in code onto one 512 px atlas per kart: livery stripes with its race
// number, number roundels for the flanks, carbon weave, brushed metal, tyre lettering and tread.
// Every part of the kart samples it (plain parts point at a white patch), so a kart stays one draw call.
import * as THREE from 'three';
import { makeRng } from '../../sim/rng.ts';
import { followAnisotropy } from '../textures.ts';

const S = 512;
type Region = readonly [x0: number, y0: number, x1: number, y1: number]; // canvas pixels
export const LIVERY: Region = [0, 0, 256, 256];
export const ROUNDEL: Region = [256, 0, 384, 128];
export const CARBON: Region = [384, 0, 512, 128];
export const BRUSHED: Region = [256, 128, 384, 256];
export const TYRE_WALL: Region = [0, 256, 512, 320];
export const TREAD: Region = [0, 320, 512, 384];
const WHITE: Region = [448, 448, 512, 512];

/** Map uv (0..1) into a region of the atlas (canvas y runs down; textures flip it). */
function toRegion(u: number, v: number, [x0, y0, x1, y1]: Region): [number, number] {
  return [(x0 + (x1 - x0) * u) / S, 1 - (y0 + (y1 - y0) * (1 - v)) / S];
}

/** Squeeze a part's own uvs (0..1 per face) into a region. Parts with no uvs get the white patch. */
export function skin<T extends THREE.BufferGeometry>(g: T, r: Region = WHITE): T {
  const n = g.attributes.position.count, uv = g.attributes.uv as THREE.BufferAttribute | undefined;
  const out = new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    const [u, v] = r === WHITE || !uv ? [0.5, 0.5] : [uv.getX(i), uv.getY(i)];
    const m = toRegion(Math.min(1, Math.max(0, u)), Math.min(1, Math.max(0, v)), r);
    out[i * 2] = m[0]; out[i * 2 + 1] = m[1];
  }
  g.setAttribute('uv', new THREE.BufferAttribute(out, 2));
  return g;
}

/** A flat decal (w across x, l along z), facing +y, from a region. Rotate/translate it into place. */
export function decal(w: number, l: number, r: Region): THREE.BufferGeometry {
  return skin(new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2), r);
}

/** Tyre uvs: the sidewalls get the lettering strip, the tread gets the tread pattern. Axle along x. */
export function skinTyre(g: THREE.BufferGeometry, r: number, w: number): THREE.BufferGeometry {
  const p = g.attributes.position as THREE.BufferAttribute, uv = g.attributes.uv as THREE.BufferAttribute;
  const out = new Float32Array(p.count * 2), h = w / 2;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), rad = Math.hypot(p.getY(i), p.getZ(i)), around = uv.getX(i);
    const wall = Math.abs(x) > h - 0.02 && rad < r - 0.04;
    const m = wall ? toRegion(around, Math.min(1, Math.max(0, (rad - r * 0.55) / (r * 0.4))), TYRE_WALL) : toRegion(around, (x + h) / w, TREAD);
    out[i * 2] = m[0]; out[i * 2 + 1] = m[1];
  }
  g.setAttribute('uv', new THREE.BufferAttribute(out, 2));
  return g;
}

/** The atlas for one kart: its colour and race number. Not shared: freed with the race. */
export function liveryTexture(color: string, label: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  const t = followAnisotropy(new THREE.CanvasTexture(c));
  t.colorSpace = THREE.SRGBColorSpace;
  paintLivery(g, color, label);
  // The numbers use the web font: if it isn't in yet, paint again once it is.
  const fonts = ['italic 800 20px "Barlow Condensed"', 'italic 700 20px "Barlow Condensed"'];
  if (typeof document.fonts?.check === 'function' && !fonts.every((f) => document.fonts.check(f))) {
    Promise.all(fonts.map((f) => document.fonts.load(f))).then(() => { paintLivery(g, color, label); t.needsUpdate = true; }, () => {});
  }
  return t;
}

function paintLivery(g: CanvasRenderingContext2D, color: string, label: string) {
  const rnd = makeRng(label.length * 97 + color.length);
  const base = new THREE.Color(color), dark = '#' + base.clone().multiplyScalar(0.45).getHexString(), trim = '#f2f0ea';
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, S, S);

  // Livery panel (vertex colour is white here, so these are the real colours): body colour, twin stripes, number.
  g.fillStyle = color; g.fillRect(0, 0, 256, 256);
  g.fillStyle = trim; g.fillRect(84, 0, 26, 256); g.fillRect(146, 0, 26, 256);
  g.fillStyle = dark; g.fillRect(110, 0, 36, 256);
  const number = (cx: number, cy: number, rr: number) => {
    g.fillStyle = trim; g.beginPath(); g.arc(cx, cy, rr, 0, Math.PI * 2); g.fill();
    g.lineWidth = rr * 0.14; g.strokeStyle = dark; g.stroke();
    g.fillStyle = '#15161c'; g.font = `italic 800 ${Math.round(rr * (label.length > 1 ? 1.05 : 1.35))}px "Barlow Condensed", system-ui, sans-serif`;
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(label, cx, cy + rr * 0.06);
  };
  number(128, 150, 54);
  number(320, 64, 56); // roundel

  // Carbon weave: alternating light and dark twill blocks.
  for (let y = 0; y < 128; y += 8) for (let x = 384; x < 512; x += 8) {
    const on = ((x >> 3) + (y >> 3)) % 2 === 0;
    const gr = g.createLinearGradient(x, y, x + (on ? 8 : 0), y + (on ? 0 : 8));
    gr.addColorStop(0, on ? '#3b3f48' : '#23262d'); gr.addColorStop(1, on ? '#1d2026' : '#30343c');
    g.fillStyle = gr; g.fillRect(x, y, 8, 8);
  }
  // Brushed metal: fine horizontal streaks.
  g.fillStyle = '#c3c9d3'; g.fillRect(256, 128, 128, 128);
  for (let i = 0; i < 220; i++) { g.fillStyle = rnd() < 0.5 ? '#d9dee6' : '#a9b0bb'; g.fillRect(256, 128 + rnd() * 128, 128, rnd() < 0.8 ? 1 : 2); }

  // Tyre wall: black rubber, a raised ring and lettering three times round.
  g.fillStyle = '#1e1e24'; g.fillRect(0, 256, 512, 64);
  g.fillStyle = '#34343c'; g.fillRect(0, 300, 512, 3);
  g.fillStyle = '#d9d9de'; g.font = 'italic 700 26px "Barlow Condensed", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let k = 0; k < 3; k++) g.fillText('TILT RACING  R-SPEC', 85 + k * 171, 280);
  // Tread: chevron blocks.
  g.fillStyle = '#26252e'; g.fillRect(0, 320, 512, 64);
  g.strokeStyle = '#121218'; g.lineWidth = 5;
  for (let x = -16; x < 528; x += 16) { g.beginPath(); g.moveTo(x, 324); g.lineTo(x + 10, 352); g.lineTo(x, 380); g.stroke(); }
}

// Each course's look: sky, light, fog, ground textures, liquid (sea, lava or none) and kerb colours.
import type * as THREE from 'three';
import { TEX } from '../textures.ts';

export interface SkyTheme { top: number; mid: number; low: number; sun: number; glow: number; stars: boolean; clouds: number; cloudTint: number }
export interface GroundTheme {
  a: () => THREE.Texture; b: () => THREE.Texture; // a: low ground / by the liquid; b: inland
  liquid: 'sea' | 'lava' | null; liquidX: number; // the liquid lies west of x = liquidX
  hills: number; // height of the rolling ground inland (m)
  blend(x: number, z: number): number; // 0 = a, 1 = b
}
/** The course's colour grade, applied once in the post composite: a tint (multiplied), lift (raises the blacks),
 *  gain (scales the whites), saturation, and bloom strength (snow wants little, the night a lot). */
export interface Grade { tint: number; lift: number; gain: number; sat: number; bloom: number }
export interface Theme {
  id: string; sky: SkyTheme; fog: number; fogDensity: number; grade: Grade;
  /** How dark sun shadows are on High (0 none, 1 only the sky's light left). */
  shadow: number;
  light: { sky: number; ground: number; hemi: number; sun: number; sunI: number };
  ground: GroundTheme; kerb: [string, string];
}

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const patches = (x: number, z: number, k: number) => smooth(-0.3, 0.3, Math.sin(x * k) * Math.cos(z * k * 1.3) + 0.5 * Math.sin((x + z) * k * 2.1));

export const THEMES: Record<string, Theme> = {
  coast: {
    id: 'coast',
    sky: { top: 0x2267b5, mid: 0x6ea9d6, low: 0xcde2ee, sun: 0xffebb3, glow: 1, stars: false, clouds: 1, cloudTint: 0x4a5a70 },
    fog: 0xcde2ee, fogDensity: 0.0019, shadow: 0.85,
    light: { sky: 0xcfe9ff, ground: 0x4a5a58, hemi: 1.0, sun: 0xfff1d6, sunI: 2.5 },
    grade: { tint: 0xfffaf2, lift: 0, gain: 1, sat: 1.12, bloom: 0.8 },
    ground: { a: TEX.sand, b: TEX.grass, liquid: 'sea', liquidX: -42, hills: 2.5, blend: (x) => smooth(-42 + 46, -42 + 70, x) },
    kerb: ['#c23a2a', '#efeadf'],
  },
  battery: {
    id: 'battery',
    sky: { top: 0x05071c, mid: 0x161a44, low: 0x3b2a6e, sun: 0xcfe0ff, glow: 0.5, stars: true, clouds: 0.3, cloudTint: 0x1a1640 },
    fog: 0x2b2452, fogDensity: 0.0022, shadow: 0.7,
    light: { sky: 0x7080d0, ground: 0x221a36, hemi: 0.95, sun: 0xb8c8ff, sunI: 1.5 },
    grade: { tint: 0xf4f2ff, lift: 0.015, gain: 1.06, sat: 1.15, bloom: 1.1 },
    ground: { a: TEX.pavement, b: TEX.grass, liquid: null, liquidX: 0, hills: 0.8, blend: (x, z) => patches(x, z, 0.012) * 0.8 },
    kerb: ['#ffd23a', '#1d1b2e'],
  },
  snowglobe: {
    id: 'snowglobe',
    sky: { top: 0x7fb0e6, mid: 0xc4dcf4, low: 0xeef5fc, sun: 0xfff6e0, glow: 0.7, stars: false, clouds: 1, cloudTint: 0x8090b0 },
    fog: 0xe2ecf7, fogDensity: 0.0027, shadow: 0.75,
    light: { sky: 0xe8f2ff, ground: 0x6c7c94, hemi: 1.0, sun: 0xfff6ea, sunI: 2.15 },
    grade: { tint: 0xf2f6ff, lift: 0, gain: 0.93, sat: 1.08, bloom: 0.4 },
    ground: { a: TEX.snowPack, b: TEX.snow, liquid: null, liquidX: 0, hills: 7, blend: (x, z) => patches(x, z, 0.02) },
    kerb: ['#c23a2a', '#f4f6f8'],
  },
  gearworks: {
    id: 'gearworks',
    sky: { top: 0x2a1222, mid: 0x7a2e2a, low: 0xe8823e, sun: 0xffb060, glow: 1.4, stars: false, clouds: 0.6, cloudTint: 0x3a2020 },
    fog: 0x6e3a30, fogDensity: 0.0024, shadow: 0.85,
    light: { sky: 0xffb08a, ground: 0x2a2030, hemi: 0.9, sun: 0xffc68a, sunI: 2.4 },
    grade: { tint: 0xf2f2fa, lift: 0, gain: 1, sat: 1.0, bloom: 0.9 },
    ground: { a: TEX.ash, b: TEX.rock, liquid: 'lava', liquidX: -34, hills: 8, blend: (x, z) => patches(x, z, 0.015) },
    kerb: ['#ffc61a', '#1d1b2e'],
  },
};
/** The Drag Strip runs through Battery Boulevard's neon city at night (same look, same city props). */
THEMES.dragstrip = THEMES.battery;

// Each course's look: sky, light, fog, ground textures, liquid (sea, lava or none) and kerb colours.
import type * as THREE from 'three';
import { TEX } from '../textures.ts';

export interface SkyTheme { top: number; mid: number; low: number; sun: number; glow: number; stars: boolean; clouds: number; cloudTint: number; faces: boolean }
export interface GroundTheme {
  a: () => THREE.Texture; b: () => THREE.Texture; // a: low ground / by the liquid; b: inland
  liquid: 'sea' | 'lava' | null; liquidX: number; // the liquid lies west of x = liquidX
  hills: number; // height of the rolling ground inland (m)
  blend(x: number, z: number): number; // 0 = a, 1 = b
}
export interface Theme {
  id: string; sky: SkyTheme; fog: number; fogDensity: number;
  light: { sky: number; ground: number; hemi: number; sun: number; sunI: number };
  ground: GroundTheme; kerb: [string, string];
}

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const patches = (x: number, z: number, k: number) => smooth(-0.3, 0.3, Math.sin(x * k) * Math.cos(z * k * 1.3) + 0.5 * Math.sin((x + z) * k * 2.1));

export const THEMES: Record<string, Theme> = {
  coast: {
    id: 'coast',
    sky: { top: 0x2b85ed, mid: 0x78c2fa, low: 0xd2efff, sun: 0xffebb3, glow: 1, stars: false, clouds: 1, cloudTint: 0x4a5a70, faces: true },
    fog: 0xd2efff, fogDensity: 0.0019,
    light: { sky: 0xcfe9ff, ground: 0x7a9a5a, hemi: 1.5, sun: 0xfff1d6, sunI: 2.1 },
    ground: { a: TEX.sand, b: TEX.grass, liquid: 'sea', liquidX: -42, hills: 2.5, blend: (x) => smooth(-42 + 46, -42 + 70, x) },
    kerb: ['#e53b2c', '#f6f2e8'],
  },
  battery: {
    id: 'battery',
    sky: { top: 0x05071c, mid: 0x161a44, low: 0x3b2a6e, sun: 0xcfe0ff, glow: 0.5, stars: true, clouds: 0.3, cloudTint: 0x1a1640, faces: false },
    fog: 0x2b2452, fogDensity: 0.0022,
    light: { sky: 0x7080d0, ground: 0x302040, hemi: 1.25, sun: 0xb8c8ff, sunI: 1.25 },
    ground: { a: TEX.pavement, b: TEX.grass, liquid: null, liquidX: 0, hills: 0.8, blend: (x, z) => patches(x, z, 0.012) * 0.8 },
    kerb: ['#ffd23a', '#1d1b2e'],
  },
  snowglobe: {
    id: 'snowglobe',
    sky: { top: 0x7fb0e6, mid: 0xc4dcf4, low: 0xeef5fc, sun: 0xfff6e0, glow: 0.7, stars: false, clouds: 1, cloudTint: 0x8090b0, faces: true },
    fog: 0xe2ecf7, fogDensity: 0.0027,
    light: { sky: 0xe8f2ff, ground: 0x9fb2c8, hemi: 1.55, sun: 0xfff6ea, sunI: 1.8 },
    ground: { a: TEX.snowPack, b: TEX.snow, liquid: null, liquidX: 0, hills: 7, blend: (x, z) => patches(x, z, 0.02) },
    kerb: ['#e53b2c', '#ffffff'],
  },
  gearworks: {
    id: 'gearworks',
    sky: { top: 0x2a1222, mid: 0x7a2e2a, low: 0xe8823e, sun: 0xffb060, glow: 1.4, stars: false, clouds: 0.6, cloudTint: 0x3a2020, faces: false },
    fog: 0x6e3a30, fogDensity: 0.0024,
    light: { sky: 0xffb08a, ground: 0x3a2228, hemi: 1.35, sun: 0xffc68a, sunI: 2.0 },
    ground: { a: TEX.ash, b: TEX.rock, liquid: 'lava', liquidX: -60, hills: 8, blend: (x, z) => patches(x, z, 0.015) },
    kerb: ['#ffc61a', '#1d1b2e'],
  },
};

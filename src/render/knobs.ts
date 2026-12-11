// Look knobs the ?tune=1 panel shows as sliders. Render modules register their live values here (a plain list,
// nothing loaded); the panel itself and its library are only downloaded under ?tune=1.

export interface Knob { folder: string; name: string; obj: object; key: string; min: number; max: number; step?: number; color?: boolean }
export const KNOBS: Knob[] = [];

/** Add a slider (or a colour picker with color: true) for obj[key] under a folder. */
export function knob(folder: string, name: string, obj: object, key: string, min = 0, max = 1, step?: number) {
  add({ folder, name, obj, key, min, max, step });
}
/** Add a colour picker for obj[key] (a THREE.Color or a hex number). */
export function knobColor(folder: string, name: string, obj: object, key: string) {
  add({ folder, name, obj, key, min: 0, max: 0, color: true });
}
/** Same folder and name again (a rebuilt world) replaces the old entry. */
function add(k: Knob) {
  const i = KNOBS.findIndex((o) => o.folder === k.folder && o.name === k.name);
  if (i >= 0) KNOBS[i] = k; else KNOBS.push(k);
}

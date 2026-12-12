// Look knobs the ?tune=1 panel shows as sliders. Render modules register their live values here (a plain list,
// nothing loaded); the panel itself and its library are only downloaded under ?tune=1.

export interface Knob { folder: string; name: string; obj: object; key: string; min: number; max: number; step?: number }
export const KNOBS: Knob[] = [];

/** Add a slider for obj[key] under a folder. */
export function knob(folder: string, name: string, obj: object, key: string, min = 0, max = 1, step?: number) {
  add({ folder, name, obj, key, min, max, step });
}
/** Same folder and name again (a rebuilt world) replaces the old entry. */
function add(k: Knob) {
  const i = KNOBS.findIndex((o) => o.folder === k.folder && o.name === k.name);
  if (i >= 0) KNOBS[i] = k; else KNOBS.push(k);
}

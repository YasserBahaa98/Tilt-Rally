// ?tune=1: a lil-gui panel of look knobs and a frame overlay (draw calls, triangles, frame time). Loaded with a dynamic
// import, so the shipped game never downloads it. Spector.js (one-frame GPU capture) loads only when its button is pressed.
import GUI from 'lil-gui';
import type * as THREE from 'three';
import { KNOBS } from '../render/knobs.ts';

export function mountTune(renderer: THREE.WebGLRenderer) {
  const gui = new GUI({ title: 'Tune (?tune=1)' });
  const folders = new Map<string, GUI>();
  for (const k of KNOBS) {
    let f = folders.get(k.folder);
    if (!f) { f = gui.addFolder(k.folder); folders.set(k.folder, f); }
    (k.color ? f.addColor(k.obj as Record<string, unknown>, k.key) : f.add(k.obj as Record<string, unknown>, k.key, k.min, k.max, k.step)).name(k.name).listen();
  }

  const info = { ms: 0, fps: 0, calls: 0, triangles: 0, programs: 0, textures: 0 };
  const frame = gui.addFolder('Frame');
  for (const key of Object.keys(info) as (keyof typeof info)[]) frame.add(info, key).disable().listen();
  frame.add({ capture: () => void spector() }, 'capture').name('Capture a frame (Spector)');

  let last = performance.now(), n = 0, sum = 0;
  const tick = (now: number) => {
    sum += now - last; last = now; n++;
    if (n >= 30) {
      info.ms = +(sum / n).toFixed(2); info.fps = Math.round(1000 / (sum / n));
      info.calls = renderer.info.render.calls; info.triangles = renderer.info.render.triangles;
      info.programs = renderer.info.programs?.length ?? 0; info.textures = renderer.info.memory.textures;
      n = 0; sum = 0;
    }
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);

  async function spector() {
    const { Spector } = (await import('spectorjs')) as unknown as { Spector: new () => { displayUI(): void; captureCanvas(c: HTMLCanvasElement): void } };
    const s = new Spector();
    s.displayUI();
    s.captureCanvas(renderer.domElement);
  }
  return gui;
}

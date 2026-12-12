// ?stats: frame time (average and 99th percentile over the last 5 s), draw calls and triangles.
// Also published on window.__perf so a script can read it during a performance check.
import type * as THREE from 'three';

export function makeStats(root: HTMLElement, renderer: THREE.WebGLRenderer) {
  const box = document.createElement('div');
  box.style.cssText = 'position:absolute;left:8px;bottom:8px;padding:6px 10px;background:#000a;font:600 13px ui-monospace,monospace;white-space:pre;z-index:9;will-change:transform';
  root.append(box);
  const times: number[] = [];
  // Every frame over 35 ms, with what the renderer held then: a rise in programs or textures points at a mid-race compile or upload.
  const stalls: { t: number; ms: number; programs: number; textures: number; geometries: number; notes: string }[] = [];
  const notes: string[] = [];
  let shown = 0, max = 0;
  const gl = renderer.getContext();
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const gpu = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : 'unknown GPU';

  return {
    /** Tag the next frame (e.g. a quality step), so a stall can be matched to its cause. */
    note(text: string) { notes.push(text); },
    /** Forget the worst frame and the stall log (call at GO, so loading hitches don't count). */
    reset() { max = 0; stalls.length = 0; },
    /** Call once per frame with the time since the previous frame (ms). */
    frame(ms: number, now: number) {
      times.push(ms);
      if (times.length > 600) times.shift();
      if (ms > max) max = ms;
      if (ms > 35 && stalls.length < 100) {
        const { memory, programs } = renderer.info;
        stalls.push({ t: Math.round(now), ms: Math.round(ms), programs: programs?.length ?? 0, textures: memory.textures, geometries: memory.geometries, notes: notes.join(' ') });
      }
      notes.length = 0;
      if (now - shown < 500) return;
      shown = now;
      const sorted = [...times].sort((a, b) => a - b);
      const avg = times.reduce((a, b) => a + b, 0) / times.length;
      const p99 = sorted[Math.floor(sorted.length * 0.99)] ?? 0;
      const { calls, triangles } = renderer.info.render;
      const perf = { avg, p99, max, stalls, slow: times.filter((t) => t > 20).length, calls, triangles, gpu, frames: times.length, w: innerWidth, h: innerHeight };
      Object.assign(window, { __perf: perf });
      box.textContent = `${avg.toFixed(1)} ms avg  ${p99.toFixed(1)} ms p99  (${(1000 / avg).toFixed(0)} fps)\n${calls} calls  ${(triangles / 1000).toFixed(0)}k tris  ${innerWidth}x${innerHeight}\n${gpu}`;
    },
  };
}

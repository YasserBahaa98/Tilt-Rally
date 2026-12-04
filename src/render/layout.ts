export interface Rect { x: number; y: number; w: number; h: number } // CSS px, top-left origin

/** Split the screen for n players: 1 full, 2 stacked (wide views), 3-4 in a 2x2, 5-6 in a 3x2. Row-major. */
export function layout(n: number, w: number, h: number): Rect[] {
  const [cols, rows] = n <= 1 ? [1, 1] : n === 2 ? [1, 2] : n <= 4 ? [2, 2] : [3, 2];
  const rects: Rect[] = [];
  for (let i = 0; i < Math.max(1, Math.min(n, 6)); i++) {
    const c = i % cols, r = Math.floor(i / cols);
    const x = Math.round((c * w) / cols), y = Math.round((r * h) / rows);
    rects.push({ x, y, w: Math.round(((c + 1) * w) / cols) - x, h: Math.round(((r + 1) * h) / rows) - y });
  }
  return rects;
}

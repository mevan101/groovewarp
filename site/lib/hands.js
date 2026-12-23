// Reads hand shapes from the 21 points that the tracker finds on a hand. Points are in pixels.
const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const TIPS = [4, 8, 12, 16, 20];
export const middle = (...p) => ({ x: p.reduce((s, q) => s + q.x, 0) / p.length, y: p.reduce((s, q) => s + q.y, 0) / p.length });
export const palmOf = (h) => middle(h[0], h[5], h[17]);
export const palmSize = (h) => Math.max(1, far(h[0], h[9]));

export function shapeOf(h) {
  const size = palmSize(h), up = [8, 12, 16, 20].map((t) => far(h[t], h[0]) > far(h[t - 2], h[0]) * 1.12);
  const n = up.filter(Boolean).length, thumb = far(h[4], h[17]) > far(h[2], h[17]) * 1.15;
  if (n && far(h[4], h[8]) < size * 0.32) return 'pinch';
  if (n === 4) return 'open';
  if (up[0] && up[1] && n === 2) return 'peace';
  if (up[0] && n === 1) return 'point';
  // Thumb up: well above the knuckles, with the other fingers folded.
  if (!n && thumb && h[4].y < Math.min(h[5].y, h[9].y) - size * 0.35) return 'thumb';
  return n ? 'other' : 'fist';
}

// The four corners of a frame made with both hands: thumb and first finger of each, in drawing order.
export function windowOf(a, b) {
  const [l, r] = palmOf(a).x < palmOf(b).x ? [a, b] : [b, a];
  const side = (h) => (h[8].y < h[4].y ? [h[8], h[4]] : [h[4], h[8]]), [lt, lb] = side(l), [rt, rb] = side(r);
  return [lt, rt, rb, lb];
}
export const areaOf = (p) => Math.abs(p.reduce((s, q, i) => { const n = p[(i + 1) % p.length]; return s + q.x * n.y - n.x * q.y; }, 0)) / 2;

// Says yes once when a shape has been held for a while, then waits until it is let go.
export class Hold {
  constructor(seconds) { this.need = seconds; this.since = null; this.done = false; }
  see(on, now) {
    if (!on) { this.gone ??= now; if (now - this.gone > 0.25) { this.since = null; this.done = false; } return false; }
    this.gone = null; this.since ??= now;
    if (this.done || now - this.since < this.need) return false;
    return (this.done = true);
  }
}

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

// Fills in the shape of a hand from its points, a little wider than the hand itself.
export function handShape(g, h) {
  const size = palmSize(h), way = { x: h[0].x - h[9].x, y: h[0].y - h[9].y };
  g.lineCap = g.lineJoin = 'round';
  g.beginPath(); [0, 1, 5, 9, 13, 17].forEach((k) => g.lineTo(h[k].x, h[k].y)); g.closePath(); g.fill(); g.lineWidth = size * 0.3; g.stroke();
  g.beginPath(); for (const k of [1, 5, 9, 13, 17]) { g.moveTo(h[k].x, h[k].y); for (let i = 1; i < 4; i++) g.lineTo(h[k + i].x, h[k + i].y); } g.lineWidth = size * 0.27; g.stroke();
  g.beginPath(); g.moveTo(h[0].x, h[0].y); g.lineTo(h[0].x + way.x * 0.35, h[0].y + way.y * 0.35); g.lineWidth = size * 0.5; g.stroke();
}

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

// ---- Finding and following ----
const boxOf = (h) => { const x = h.map((p) => p.x), y = h.map((p) => p.y); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)]; };
const same = (a, b) => far(palmOf(a), palmOf(b)) < 0.8 * Math.max(palmSize(a), palmSize(b));
// Not a hand after all: mostly outside the picture, folded to nothing, or far too big for it.
export const isHand = (h, W, H) => h.filter((p) => p.x > 0 && p.y > 0 && p.x < W && p.y < H).length > 13 && palmSize(h) > Math.min(W, H) * 0.012 && palmSize(h) < Math.max(W, H) * 0.7;
// Where a closer look may find a face: around the last one, and at the top of whoever takes up most of the picture. In pixels: [x, y, side].
export function faceSpots({ w, h, data }, last, [W, H]) {
  const spots = [], k = W / w;
  if (last) { const s = Math.abs(last[454].x - last[234].x) * 3.2; spots.push([last[1].x - s / 2, last[1].y - s / 2, s]); }
  const big = groups(w, h, (i) => data[i] > 127).list.reduce((a, g) => (g && (!a || g.n > a.n) ? g : a), null);
  if (big && big.n > w * h * 0.01) {
    let sum = 0, n = 0; const end = Math.min(big.y1, big.y0 + Math.max(4, (big.y1 - big.y0) * 0.2));
    for (let y = big.y0; y <= end; y++) for (let x = big.x0; x <= big.x1; x++) if (data[y * w + x] > 127) { sum += x; n++; }
    const s = Math.max(big.x1 - big.x0, (big.y1 - big.y0) * 0.6) * k; spots.push([(sum / Math.max(1, n)) * k - s / 2, big.y0 * k - s * 0.15, s]);
  }
  return spots;
}
// Adds newly found hands to the ones there are, leaving out any that were found twice.
export const joinHands = (hands, more) => more.reduce((all, h) => (all.length < 2 && !all.some((o) => same(o, h)) ? [...all, h] : all), hands.slice(0, 2));

// Groups of touching dots for which `on` is true: how many, their edges, and which group each dot is in.
export function groups(w, h, on) {
  const label = new Int32Array(w * h), stack = [], list = [null];
  for (let i = 0; i < w * h; i++) {
    if (label[i] || !on(i)) continue;
    const id = list.length, g = { n: 0, x0: w, y0: h, x1: 0, y1: 0 }; list.push(g); label[i] = id; stack.push(i);
    while (stack.length) {
      const k = stack.pop(), x = k % w, y = (k - x) / w; g.n++; g.x0 = Math.min(g.x0, x); g.x1 = Math.max(g.x1, x); g.y0 = Math.min(g.y0, y); g.y1 = Math.max(g.y1, y);
      for (const j of [x ? k - 1 : -1, x < w - 1 ? k + 1 : -1, k - w, k + w]) if (j >= 0 && j < w * h && !label[j] && on(j)) { label[j] = id; stack.push(j); }
    }
  }
  return { label, list };
}
const HAIR = 1, BODY = 2, FACE = 3;
// The outline without things that were taken for people: every group needs some skin or hair in it.
export function onlyPeople({ w, h, data, kind, simple = false }, face = null) {
  const { label, list } = groups(w, h, (i) => data[i] > 90), alive = new Float32Array(list.length), out = new Uint8ClampedArray(data);
  for (let i = 0; i < out.length; i++) if (label[i] && (kind[i] === BODY || kind[i] === FACE || kind[i] === HAIR)) alive[label[i]]++;
  const most = Math.max(0, ...list.map((g) => g?.n || 0)), keep = list.map((g, k) => g && (simple ? g.n > most * 0.12 : alive[k] > Math.max(12, g.n * 0.02) && g.n > most * 0.04));
  for (let i = 0; i < out.length; i++) if (label[i] && !keep[label[i]]) out[i] = 0;
  // Holes in the middle of someone are filled, unless it is quite sure that it sees the room through them (under an arm, say).
  const gaps = groups(w, h, (i) => out[i] <= 90), doubt = new Float32Array(gaps.list.length);
  for (let i = 0; i < out.length; i++) if (gaps.label[i]) doubt[gaps.label[i]] += data[i];
  const fill = gaps.list.map((g, k) => g && g.x0 > 0 && g.y0 > 0 && g.x1 < w - 1 && g.y1 < h - 1 && g.n < w * h * 0.08 && (doubt[k] / g.n > 14 || g.n < w * h * 0.0015));
  // Close to the camera there is a body under the face all the way down, so gaps there that only touch the bottom edge are filled too.
  // `face` is [left, top, right, bottom] in dots.
  if (face && face[3] - face[1] > h * 0.14) gaps.list.forEach((g, k) => { if (g && g.x0 > 0 && g.y0 > face[3] - (face[3] - face[1]) * 0.1 && g.x1 < w - 1 && g.n < w * h * 0.25) fill[k] = true; });
  for (let i = 0; i < out.length; i++) if (fill[gaps.label[i]]) out[i] = 255;
  // A chest that was partly missed is made whole: under a near face, as wide as two faces, where most of it was found already.
  if (face && face[3] - face[1] > h * 0.14) {
    const mid = (face[0] + face[2]) / 2, wide = face[2] - face[0], box = [Math.max(0, mid - wide), face[3] + wide * 0.45, Math.min(w, mid + wide), Math.min(h, face[3] + wide * 3)].map(Math.round); let n = 0, all = 0;
    for (let y = box[1]; y < box[3]; y++) for (let x = box[0]; x < box[2]; x++) { all++; if (out[y * w + x] > 90) n++; }
    if (all && n / all > 0.45) for (let y = box[1]; y < box[3]; y++) for (let x = box[0]; x < box[2]; x++) out[y * w + x] = 255;
  }
  return out;
}
// Squares of the picture (left, top, side) where a hand is likely but none was found: where one was a moment ago, at the size that worked, then bare skin.
// `room` is how much is taken in around the skin.
export function missingHands({ w, h, kind }, hands, before, [W, H], room = 1.6) {
  const kx = W / w, ky = H / h, near = hands.map(boxOf), spots = [], least = Math.min(W, H) * 0.12 * room;
  const square = (x0, y0, x1, y1, more) => { const s = Math.min(Math.max(W, H), Math.max(least, Math.max(x1 - x0, y1 - y0) * more)); return [(x0 + x1) / 2 - s / 2, (y0 + y1) / 2 - s / 2, s]; };
  const known = (x0, y0, x1, y1) => near.some((b) => Math.min(x1, b[2]) - Math.max(x0, b[0]) > 0.4 * (x1 - x0) && Math.min(y1, b[3]) - Math.max(y0, b[1]) > 0.4 * (y1 - y0));
  for (const { hand, side } of before) { const b = boxOf(hand), s = side || square(...b, 1.9)[2]; if (!known(...b)) spots.push([(b[0] + b[2]) / 2 - s / 2, (b[1] + b[3]) / 2 - s / 2, s]); }
  const skin = groups(w, h, (i) => kind[i] === BODY).list.filter((g) => g && g.n > w * h * 0.0008).sort((a, b) => b.n - a.n).slice(0, 4);
  for (const g of skin) {
    const b = [g.x0 * kx, g.y0 * ky, (g.x1 + 1) * kx, (g.y1 + 1) * ky], [x, y, s] = square(...b, room);
    if (!known(...b) && !spots.some((p) => Math.hypot(p[0] + p[2] / 2 - x - s / 2, p[1] + p[2] / 2 - y - s / 2) < s * 0.35)) spots.push([x, y, s]);
  }
  return spots;
}

// Steadies points without making them late: still things are smoothed a lot, quick ones hardly at all.
const steady = (last, now, dt, size) => now.map((p, i) => {
  const o = last.points[i], v = last.speed[i], vx = (p.x - o.x) / dt, vy = (p.y - o.y) / dt, a = 1 / (1 + 1 / (6.283 * 1.5 * dt)); v.x += (vx - v.x) * a; v.y += (vy - v.y) * a;
  const cut = 1.8 + 3.2 * (Math.hypot(v.x, v.y) / size), k = 1 / (1 + 1 / (6.283 * cut * dt));
  return { x: o.x + (p.x - o.x) * k, y: o.y + (p.y - o.y) * k, z: o.z + (p.z - o.z) * k };
});
const start = (points, at) => ({ points, at, speed: points.map(() => ({ x: 0, y: 0 })) });
// Keeps each hand the same hand from look to look, and holds on for a moment when one is missed.
export class Follow {
  constructor(hold = 0.3) { this.hold = hold; this.known = []; this.last = null; }
  hands(found, now) {
    this.gap = (this.gap || 0) * 0.7 + Math.min(0.4, now - (this.before ?? now)) * 0.3; this.before = now; const hold = Math.max(this.hold, 2.5 * this.gap); // a slow device looks less often
    const left = [...found], next = [];
    for (const t of this.known) {
      const size = palmSize(t.points), reach = size * (2.5 + 6 * (now - t.at)); let best = -1, d = reach;
      left.forEach((h, i) => { const e = far(palmOf(h), palmOf(t.points)); if (e < d) { d = e; best = i; } });
      if (best >= 0) { const [h] = left.splice(best, 1); t.points = steady(t, h, Math.max(0.008, now - t.at), size); t.at = now; t.sure = true; next.push(t); }
      else if (now - t.at < hold) next.push(t);
    }
    for (const h of left) next.push({ ...start(h, now), sure: !this.onNeck(palmOf(h)) });
    this.known = next.sort((a, b) => b.sure - a.sure || b.at - a.at).slice(0, 2);
    return this.known.filter((t) => t.sure).map((t) => t.points);
  }
  // Creases on a neck can look like a hand for a moment, so one that turns up there has to be seen twice.
  onNeck(p) {
    const f = this.last?.points; if (!f) return false; const dx = f[152].x - f[10].x, dy = f[152].y - f[10].y, l = dx * dx + dy * dy, x = p.x - f[152].x, y = p.y - f[152].y;
    const down = (x * dx + y * dy) / l, side = Math.abs(x * dy - y * dx) / l; return down > -0.15 && down < 0.9 && side < 0.5;
  }
  face(found, now) {
    const t = this.last;
    if (!found) { if (t && now - t.at > Math.max(this.hold, 2.5 * (this.gap || 0))) this.last = null; return this.last?.points || null; }
    if (!t) this.last = start(found, now);
    else { const size = Math.max(1, far(found[10], found[152])) / 2; if (far(found[1], t.points[1]) > size) this.last = start(found, now); else { t.points = steady(t, found, Math.max(0.008, now - t.at), size); t.at = now; } }
    return this.last.points;
  }
}

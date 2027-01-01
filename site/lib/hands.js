// Reads hand shapes from the 21 points that the tracker finds on a hand. Points are in pixels.
const far = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export const TIPS = [4, 8, 12, 16, 20];
export const middle = (...p) => ({ x: p.reduce((s, q) => s + q.x, 0) / p.length, y: p.reduce((s, q) => s + q.y, 0) / p.length });
export const palmOf = (h) => middle(h[0], h[5], h[17]);
// From the wrist to the middle knuckle, or across the knuckles when the hand leans towards the camera and looks shorter than it is.
export const palmSize = (h) => Math.max(1, far(h[0], h[9]), far(h[5], h[17]) * 1.2);
// The tracker also says where each point is in space (`w`, in metres). Read that way, a hand means the same when it leans or turns.
const inSpace = (a, b) => (a.w && b.w ? Math.hypot(a.w[0] - b.w[0], a.w[1] - b.w[1], a.w[2] - b.w[2]) : far(a, b));
// Which way a hand points, from the wrist through the knuckles, as a step of length 1. With z below 0 it points at the camera.
export function pointing(h) {
  const m = [5, 9, 13, 17], v = h[0].w ? [0, 1, 2].map((k) => m.reduce((s, n) => s + h[n].w[k], 0) / 4 - h[0].w[k]) : [middle(...m.map((n) => h[n])).x - h[0].x, middle(...m.map((n) => h[n])).y - h[0].y, 0], l = Math.hypot(...v) || 1;
  return { x: v[0] / l, y: v[1] / l, z: v[2] / l };
}

export function shapeOf(h) {
  const far = inSpace, size = Math.max(1e-6, far(h[0], h[9])), up = [8, 12, 16, 20].map((t) => far(h[t], h[0]) > far(h[t - 2], h[0]) * 1.12);
  const n = up.filter(Boolean).length, thumb = far(h[4], h[17]) > far(h[2], h[17]) * 1.15;
  if (far(h[4], h[8]) < size * 0.32 && far(h[8], h[0]) > far(h[6], h[0]) * 0.95 && (n || far(h[8], h[0]) > size * 1.15)) return 'pinch';
  if (n === 4) return 'open';
  if (up[0] && up[1] && n === 2) return 'peace';
  if (up[0] && up[3] && n === 2) return 'horns'; // first and little finger
  if (up[0] && n === 1) return 'point';
  // Thumb up: well above the knuckles, with the other fingers folded.
  if (!n && thumb && h[4].y < Math.min(h[5].y, h[9].y) - palmSize(h) * 0.35) return 'thumb';
  return n ? 'other' : 'fist';
}

// Two hands making a heart: thumbs together below, first fingers curving inward to meet above, and knuckles forming the wider sides.
export function isHeart(a, b) {
  const size = Math.max(palmSize(a), palmSize(b)), thumbs = middle(a[4], b[4]), tips = middle(a[8], b[8]);
  const thumbGap = far(a[4], b[4]), tipGap = far(a[8], b[8]), knuckleGap = far(a[5], b[5]);
  return thumbGap < size * 0.42 && tipGap < size * 0.45 && thumbs.y - tips.y > size * 0.55 && far(a[0], b[0]) > size * 0.9 && knuckleGap > size * 0.9 && knuckleGap > tipGap * 1.4;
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

// One odd look in between doesn't change a sign: a new one has to be seen twice running. A slow device looks too seldom to wait for that.
export class Signs {
  constructor() { this.was = new Map(); }
  see(hands, now) {
    const slow = now - (this.at ?? now) > 0.09; this.at = now;
    const next = new Map();
    const out = hands.map((h, i) => {
      const key = h.id ?? i, cur = shapeOf(h), t = this.was.get(key);
      const entry = !t || slow || cur === t.is || cur === t.next ? { is: cur } : { is: t.is, next: cur };
      next.set(key, entry);
      return entry.is;
    });
    this.was = next;
    return out;
  }
}

// Says yes once when a shape has been held for a while, then waits until it is let go.
export class Hold {
  constructor(seconds) { this.need = seconds; this.since = null; this.done = false; this.gone = null; }
  reset() { this.since = null; this.done = false; this.gone = null; }
  see(on, now) {
    if (!on) { this.gone ??= now; if (now - this.gone > 0.25) { this.since = null; this.done = false; } return false; }
    this.gone = null; this.since ??= now;
    if (this.done || now - this.since < this.need) return false;
    return (this.done = true);
  }
}

// The window between two hands. Stretching it wide steps through it, and bringing the hands together closes it again.
export class Doorway {
  constructor() { this.open = false; this.reset(); }
  reset() { this.least = Infinity; this.since = null; this.count = 0; this.apart = false; this.near = null; this.last = null; this.lost = null; }
  set(open, now) { this.open = open; this.at = now; this.reset(); return true; }
  // How far the hands are apart, as a part of what counts as wide: by their own size, so it also works from across the room and on an upright phone.
  static reach(a, b, W, H) {
    const p = windowOf(a, b), x = p.map((q) => q.x), size = Math.max(palmSize(a), palmSize(b));
    return Math.max(far(palmOf(a), palmOf(b)) / (4.4 * size), (Math.max(...x) - Math.min(...x)) / (W * (W > H ? 0.58 : 0.82)), Math.sqrt(areaOf(p) / (W * H) / 0.25));
  }
  // Says yes when it has just opened or closed.
  see(hands, W, H, now) {
    if (hands.length < 2) {
      // Hands that were being pulled apart and then left the picture at its edge were on their way.
      const l = this.last; if (!this.open && l && l.reach > 0.72 && l.reach > this.least * 1.12 && l.edge && now - l.at < 0.5) return this.set(true, now);
      if (l && now - l.at > 0.7) this.reset(); this.near = null; return false;
    }
    const [a, b] = hands, size = Math.max(palmSize(a), palmSize(b)), gap = far(palmOf(a), palmOf(b)) / size, reach = Doorway.reach(a, b, W, H);
    this.last = { at: now, reach, edge: hands.some((h) => h.some((p) => p.x < W * 0.04 || p.x > W * 0.96 || p.y < H * 0.03)) };
    if (!this.open) {
      this.least = Math.min(this.least, reach); if (reach < 1) { this.count = 0; this.since = null; return false; }
      this.since ??= now; this.count++;
      return this.count >= 2 && (reach > this.least * 1.25 || now - this.since > 0.8) ? this.set(true, now) : false;
    }
    if (gap > 2.6) this.apart = true;
    const close = this.apart && gap < 1.5 && now - this.at > 1.2 && middle(palmOf(a), palmOf(b)).y < H * 0.8; if (!close) { this.near = null; return false; }
    this.near ??= now; return now - this.near > 0.35 ? this.set(false, now) : false;
  }
}

// Two hands directly move the world behind the person. Moving both hands pans it,
// spreading them zooms in, and turning the line between them tilts it.
export class WorldView {
  constructor() { this.reset(); }
  reset() { this.x = 0; this.y = 0; this.zoom = 1; this.turn = 0; this.grab = null; this.last = null; this.pausedUntil = 0; }
  value() { return [this.x, this.y, this.zoom, this.turn]; }
  clamp() {
    this.zoom = Math.max(0.65, Math.min(3.5, this.zoom));
    this.turn = Math.max(-0.75, Math.min(0.75, this.turn));
    const room = Math.max(0.35, (1 - 1 / this.zoom) * 0.5 + 0.25);
    this.x = Math.max(-room, Math.min(room, this.x));
    this.y = Math.max(-room, Math.min(room, this.y));
    return this.value();
  }
  nudge(dx, dy, dz = 1, dt = 0, now = null, aspect = 1) {
    this.grab = null;
    if (now != null) this.pausedUntil = now + 0.8;
    else if (typeof performance !== 'undefined') this.pausedUntil = performance.now() / 1000 + 0.8;
    this.zoom *= dz;
    const c = Math.cos(-this.turn), s = Math.sin(-this.turn), ax = dx * aspect;
    this.x -= (ax * c - dy * s) / aspect / this.zoom;
    this.y -= (ax * s + dy * c) / this.zoom;
    this.turn += dt;
    return this.clamp();
  }
  see(hands, W, H, now) {
    if (hands.length < 2 || now < this.pausedUntil) { if (this.last != null && now - this.last > 0.3) this.grab = null; return this.value(); }
    let pa = palmOf(hands[0]), pb = palmOf(hands[1]);
    if (!this.grab || this.last == null || now - this.last > 0.3) {
      if (pa.x > pb.x) [pa, pb] = [pb, pa];
      const center = middle(pa, pb), span = Math.max(1, far(pa, pb)), angle = Math.atan2(pb.y - pa.y, pb.x - pa.x);
      this.grab = { center, span, angle, x: this.x, y: this.y, zoom: this.zoom, turn: this.turn, pa, pb };
      this.last = now; return this.value();
    }
    const g = this.grab;
    if (far(pa, g.pb) + far(pb, g.pa) < far(pa, g.pa) + far(pb, g.pb)) [pa, pb] = [pb, pa];
    g.pa = pa; g.pb = pb;
    const center = middle(pa, pb), span = Math.max(1, far(pa, pb)), angle = Math.atan2(pb.y - pa.y, pb.x - pa.x);
    const dt = Math.max(0.001, now - this.last), wrap = (r) => Math.atan2(Math.sin(r), Math.cos(r));
    const zoom = Math.max(0.65, Math.min(3.5, (g.zoom * span) / g.span)), turn = Math.max(-0.75, Math.min(0.75, g.turn + wrap(angle - g.angle)));
    const aspect = W / H, ax = ((center.x - g.center.x) / W) * aspect, dy = (center.y - g.center.y) / H, c = Math.cos(-turn), s = Math.sin(-turn);
    const room = Math.max(0.35, (1 - 1 / zoom) * 0.5 + 0.25), tx = Math.max(-room, Math.min(room, g.x - (ax * c - dy * s) / aspect / zoom)), ty = Math.max(-room, Math.min(room, g.y - (ax * s + dy * c) / zoom));
    const calm = 1 - Math.exp(-dt * 14);
    this.x += (tx - this.x) * calm; this.y += (ty - this.y) * calm; this.zoom += (zoom - this.zoom) * calm; this.turn += (turn - this.turn) * calm;
    this.last = now; return this.value();
  }
}

// ---- Finding and following ----
// Not a hand after all: mostly outside the picture, folded to nothing, or far too big for it.
export const isHand = (h, W, H) => h.filter((p) => p.x > 0 && p.y > 0 && p.x < W && p.y < H).length > 13 && palmSize(h) > Math.min(W, H) * 0.012 && palmSize(h) < Math.max(W, H) * 0.7;
// Where a closer look may find a face: around the last one, and at the top of whoever takes up most of the picture. In pixels: [x, y, side].
export function faceSpots({ w, h, data }, last, [W, H]) {
  const spots = [], kx = W / w, ky = H / h;
  if (last) { const s = Math.abs(last[454].x - last[234].x) * 3.2; spots.push([last[1].x - s / 2, last[1].y - s / 2, s]); }
  const big = groups(w, h, (i) => data[i] > 127).list.reduce((a, g) => (g && (!a || g.n > a.n) ? g : a), null);
  if (big && big.n > w * h * 0.01) {
    let sum = 0, n = 0; const end = Math.min(big.y1, big.y0 + Math.max(4, (big.y1 - big.y0) * 0.2));
    for (let y = big.y0; y <= end; y++) for (let x = big.x0; x <= big.x1; x++) if (data[y * w + x] > 127) { sum += x; n++; }
    const s = Math.max((big.x1 - big.x0) * kx, (big.y1 - big.y0) * ky * 0.6); spots.push([(sum / Math.max(1, n)) * kx - s / 2, big.y0 * ky - s * 0.15, s]);
  }
  return spots;
}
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
  if (face && face[3] - face[1] > h * 0.14) gaps.list.forEach((g, k) => { if (g && g.x0 > 0 && g.y0 > face[3] - (face[3] - face[1]) * 0.1 && g.x1 < w - 1 && g.n < w * h * 0.08) fill[k] = true; });
  for (let i = 0; i < out.length; i++) if (fill[gaps.label[i]]) out[i] = 255;
  // A chest that was partly missed is joined between its visible sides. Do not fill the
  // whole rectangle: that turns the room beside someone's shoulders into part of them.
  if (face && face[3] - face[1] > h * 0.14) {
    const mid = (face[0] + face[2]) / 2, wide = face[2] - face[0], box = [Math.max(0, mid - wide), face[3] + wide * 0.45, Math.min(w, mid + wide), Math.min(h, face[3] + wide * 3)].map(Math.round); let n = 0, all = 0;
    for (let y = box[1]; y < box[3]; y++) for (let x = box[0]; x < box[2]; x++) { all++; if (out[y * w + x] > 90) n++; }
    if (all && n / all > 0.45) for (let y = box[1]; y < box[3]; y++) {
      let left = box[2], right = box[0], seen = 0;
      for (let x = box[0]; x < box[2]; x++) if (out[y * w + x] > 90) { left = Math.min(left, x); right = Math.max(right, x); seen++; }
      if (seen > (box[2] - box[0]) * 0.2) for (let x = left; x <= right; x++) out[y * w + x] = Math.max(out[y * w + x], data[y * w + x], 180);
    }
  }
  return out;
}
// The part of the picture to look for hands in: `want` (left, top, width, height) with some room, or null for the whole picture.
// The last part is kept while everyone still fits in it and it isn't far too big.
export function steadyFrame(last, want, W, H) {
  if (!want) return null; const [x, y, w, h] = want;
  if (last && x >= last[0] - 1 && y >= last[1] - 1 && x + w <= last[0] + last[2] + 1 && y + h <= last[1] + last[3] + 1 && w * h > last[2] * last[3] * 0.4) return last;
  const px = w * 0.16, py = h * 0.12, l = Math.max(0, x - px), t = Math.max(0, y - py), r = Math.min(W, x + w + px), b = Math.min(H, y + h + py);
  return (r - l) * (b - t) > W * H * 0.8 ? null : [l, t, r - l, b - t];
}

// Steadies points without making them late: still things are smoothed a lot, quick ones hardly at all.
const steady = (last, now, dt, size) => now.map((p, i) => {
  const o = last.points[i], v = last.speed[i], vx = (p.x - o.x) / dt, vy = (p.y - o.y) / dt, a = 1 / (1 + 1 / (6.283 * 1.5 * dt)); v.x += (vx - v.x) * a; v.y += (vy - v.y) * a;
  const cut = 1.8 + 3.2 * (Math.hypot(v.x, v.y) / size), k = Math.max(Math.min(1, dt * 5), 1 / (1 + 1 / (6.283 * cut * dt))); // with few looks a second, waiting shows more than shaking
  return { x: o.x + (p.x - o.x) * k, y: o.y + (p.y - o.y) * k, z: (o.z || 0) + ((p.z || 0) - (o.z || 0)) * k, ...(p.w && { w: o.w ? [0, 1, 2].map((j) => o.w[j] + (p.w[j] - o.w[j]) * k) : p.w }) };
});
const start = (points, at, id = null) => ({ id, points: id != null ? Object.assign([...points], { id }) : points, at, speed: points.map(() => ({ x: 0, y: 0 })) });
// Keeps each hand the same hand from look to look, and holds on for a moment when one is missed.
export class Follow {
  constructor(hold = 0.3) { this.hold = hold; this.known = []; this.last = null; this.nextId = 1; }
  hands(found, now) {
    this.gap = (this.gap || 0) * 0.7 + Math.min(0.4, now - (this.before ?? now)) * 0.3; this.before = now; const hold = Math.max(this.hold, 2.5 * this.gap); // a slow device looks less often
    const left = [...found], next = [];
    const pair = found.length === 2 && Math.min(palmSize(found[0]), palmSize(found[1])) / Math.max(palmSize(found[0]), palmSize(found[1])) > 0.6;
    if (this.known.length === 2 && left.length === 2) {
      const [t0, t1] = this.known, [h0, h1] = left;
      const d00 = far(palmOf(h0), palmOf(t0.points)), d11 = far(palmOf(h1), palmOf(t1.points));
      const d01 = far(palmOf(h1), palmOf(t0.points)), d10 = far(palmOf(h0), palmOf(t1.points));
      if (d01 + d10 < d00 + d11) left.reverse();
    }
    for (const t of this.known) {
      const size = palmSize(t.points), reach = size * (2.5 + 6 * (now - t.at)); let best = -1, d = reach;
      left.forEach((h, i) => { const e = far(palmOf(h), palmOf(t.points)); if (e < d) { d = e; best = i; } });
      if (best >= 0) { const [h] = left.splice(best, 1); t.points = Object.assign(steady(t, h, Math.max(0.008, now - t.at), size), { id: t.id }); t.at = now; t.sure ||= pair || !this.onNeck(palmOf(h)) || far(palmOf(h), t.from) > size * 0.5; next.push(t); }
      else if (now - t.at < hold) next.push(t);
    }
    for (const h of left) next.push({ ...start(h, now, this.nextId++), from: palmOf(h), sure: pair || !this.onNeck(palmOf(h)) });
    if (next.length > 2) { const keep = new Set([...next].sort((a, b) => b.sure - a.sure || b.at - a.at).slice(0, 2)); this.known = next.filter((t) => keep.has(t)); }
    else this.known = next;
    return this.known.filter((t) => t.sure).map((t) => t.points);
  }
  // Creases on a neck can look like a hand, so one that turns up there only counts once it has moved.
  onNeck(p) {
    const f = this.last?.points; if (!f) return false; const dx = f[152].x - f[10].x, dy = f[152].y - f[10].y, l = dx * dx + dy * dy; if (l < 1) return false;
    const x = p.x - f[152].x, y = p.y - f[152].y;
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

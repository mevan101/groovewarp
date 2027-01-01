// Works out how the camera moves and where the walls of the visitor's own room end, so another time can be laid over it and stay put.
// Places in the picture are measured from its middle, in picture heights. A move is [a, b, x, y]: turn and grow by (a, b), then shift.
export const KINDS = ['wall', 'floor', 'ceiling', 'open', 'things', 'picture', 'plant', 'lamp'];
export const STILL = [1, 0, 0, 0];
export const go = ([a, b, x, y], [u, v]) => [a * u - b * v + x, b * u + a * v + y];
export const join = (m, n) => [m[0] * n[0] - m[1] * n[1], m[1] * n[0] + m[0] * n[1], ...go(m, [n[2], n[3]])]; // first n, then m
export const undo = ([a, b, x, y]) => { const d = a * a + b * b || 1, p = a / d, q = -b / d; return [p, q, -(p * x - q * y), -(q * x + p * y)]; };

const half = (g, w, h) => { const W = w >> 1, H = h >> 1, o = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * 2 * w + x * 2; o[y * W + x] = (g[i] + g[i + 1] + g[i + w] + g[i + w + 1]) / 4; } return o; };
const levels = (g, w, h) => { const out = [{ g, w, h }]; while (out.length < 3) { const l = out.at(-1); out.push({ g: half(l.g, l.w, l.h), w: l.w >> 1, h: l.h >> 1 }); } return out; };
const read = ({ g, w, h }, x, y) => { x = Math.min(w - 1.001, Math.max(0, x)); y = Math.min(h - 1.001, Math.max(0, y)); const i = x | 0, j = y | 0, u = x - i, v = y - j, k = j * w + i; return (g[k] * (1 - u) + g[k + 1] * u) * (1 - v) + (g[k + w] * (1 - u) + g[k + w + 1] * u) * v; };

// The move that takes most of the pairs [from, to] along, and how many agree.
export function agree(pairs, near) {
  const fit = (list) => {
    let n = 0, ax = 0, ay = 0, bx = 0, by = 0; for (const [p, q] of list) { n++; ax += p[0]; ay += p[1]; bx += q[0]; by += q[1]; } ax /= n; ay /= n; bx /= n; by /= n;
    let c = 0, s = 0, d = 0; for (const [p, q] of list) { const u = p[0] - ax, v = p[1] - ay, U = q[0] - bx, V = q[1] - by; c += u * U + v * V; s += u * V - v * U; d += u * u + v * v; }
    const a = d > 1e-9 ? c / d : 1, b = d > 1e-9 ? s / d : 0; return [a, b, bx - a * ax + b * ay, by - b * ax - a * ay];
  };
  const inside = (m) => pairs.filter(([p, q]) => { const r = go(m, p); return Math.hypot(r[0] - q[0], r[1] - q[1]) < near; });
  let best = []; const n = pairs.length;
  for (let k = 0; k < Math.min(90, n * n); k++) { const i = (k * 7) % n, j = (i + 1 + ((k * 13) >> 2) % Math.max(1, n - 1)) % n; if (i === j) continue; const got = inside(fit([pairs[i], pairs[j]])); if (got.length > best.length) best = got; }
  if (best.length < 2) return { move: STILL, n: 0 };
  best = inside(fit(best)); return best.length < 2 ? { move: STILL, n: 0 } : { move: fit(best), n: best.length };
}

// Follows the room behind the people. Every picture is compared with the same earlier one for as long as the two overlap well, so a
// camera that stands still never drifts, and a very slow turn still counts. `at` takes a point of the newest picture to where it was in the first one.
export class Motion {
  constructor() { this.at = STILL; this.key = null; this.moved = STILL; }
  // grey: the picture as numbers from 0 to 255. busy(x, y) says, in parts of the picture, whether somebody is there: people move by themselves.
  see(grey, w, h, busy = () => false) {
    const now = levels(Float32Array.from(grey), w, h), W = now[2].w, H = now[2].h, people = Uint8Array.from({ length: W * H }, (_, i) => busy(((i % W) + 0.5) / W, (Math.floor(i / W) + 0.5) / H)), before = this.at, key = this.key;
    const start = () => { this.missed = 0; this.key = { was: now, people, at: this.at, move: STILL }; this.moved = join(undo(before), this.at); return this.at; };
    this.sure = false; if (!key || key.was[0].w !== w || key.was[0].h !== h) return start();
    const was = key.was, S = 4, L = 3, dot = (x, y) => Math.min(H - 1, Math.max(0, Math.floor(y * H))) * W + Math.min(W - 1, Math.max(0, Math.floor(x * W))), then = (x, y) => key.people[dot(x, y)], today = (x, y) => people[dot(x, y)];
    // First a rough guess: the shift that fits best on a very small copy.
    const A = was[2], B = now[2], X = Math.round(A.w * 0.3), Y = Math.round(A.h * 0.3); let guess = [0, 0], least = Infinity;
    for (let dy = -Y; dy <= Y; dy++) for (let dx = -X; dx <= X; dx++) {
      let sum = 0, n = 0; for (let y = Math.max(0, -dy); y < Math.min(A.h, A.h - dy); y++) for (let x = Math.max(0, -dx); x < Math.min(A.w, A.w - dx); x++) { if (key.people[y * W + x] || people[(y + dy) * W + x + dx]) continue; sum += Math.abs(A.g[y * A.w + x] - B.g[(y + dy) * A.w + x + dx]); n++; }
      const e = n > A.w * A.h * 0.12 ? sum / n + 0.02 * Math.hypot(dx - key.move[2] * A.h, dy - key.move[3] * A.h) : Infinity; if (e < least) { least = e; guess = [dx, dy]; }
    }
    // Then small squares with something to hold on to, each followed on its own.
    const pairs = [], cx = 12, cy = 7, top = was[0];
    for (let j = 0; j < cy; j++) for (let i = 0; i < cx; i++) {
      let at = null, most = 90; const x0 = Math.floor(((i + 0.1) * w) / cx), x1 = ((i + 0.9) * w) / cx, y0 = Math.floor(((j + 0.1) * h) / cy), y1 = ((j + 0.9) * h) / cy;
      for (let y = y0; y < y1; y += 2) for (let x = x0; x < x1; x += 2) {
        if (x < S + 1 || y < S + 1 || x > w - S - 2 || y > h - S - 2) continue; let xx = 0, yy = 0, xy = 0;
        for (let v = -2; v <= 2; v += 2) for (let u = -2; u <= 2; u += 2) { const k = (y + v) * w + x + u, gx = top.g[k + 1] - top.g[k - 1], gy = top.g[k + w] - top.g[k - w]; xx += gx * gx; yy += gy * gy; xy += gx * gy; }
        const e = (xx + yy) / 2 - Math.sqrt(((xx - yy) / 2) ** 2 + xy * xy); if (e > most) { most = e; at = [x, y]; }
      }
      if (!at || [-6, 0, 6].some((d) => then((at[0] + d) / w, at[1] / h) || then(at[0] / w, (at[1] + d) / h))) continue;
      let [dx, dy] = guess, ok = true;
      for (let l = L - 1; l >= 0 && ok; l--) {
        const P = was[l], Q = now[l], k = 2 ** l, px = (at[0] + 0.5) / k - 0.5, py = (at[1] + 0.5) / k - 0.5; if (l < L - 1) { dx *= 2; dy *= 2; }
        let xx = 0.001, yy = 0.001, xy = 0; const gs = [], r = l === 2 ? 2 : S;
        for (let v = -r; v <= r; v++) for (let u = -r; u <= r; u++) { const gx = (read(P, px + u + 1, py + v) - read(P, px + u - 1, py + v)) / 2, gy = (read(P, px + u, py + v + 1) - read(P, px + u, py + v - 1)) / 2; gs.push([u, v, gx, gy, read(P, px + u, py + v)]); xx += gx * gx; yy += gy * gy; xy += gx * gy; }
        const det = xx * yy - xy * xy; if (det < 1) { ok = l > 0; continue; }
        const X0 = dx, Y0 = dy;
        for (let t = 0; t < 7; t++) { let ex = 0, ey = 0; for (const [u, v, gx, gy, c] of gs) { const e = c - read(Q, px + dx + u, py + dy + v); ex += gx * e; ey += gy * e; } const sx = (yy * ex - xy * ey) / det, sy = (xx * ey - xy * ex) / det; dx += sx; dy += sy; if (Math.hypot(sx, sy) < 0.01) break; }
        if (Math.hypot(dx - X0, dy - Y0) > 6) ok = false;
        if (ok && l === 0) { let e = 0; for (const [u, v, , , c] of gs) e += Math.abs(c - read(Q, px + dx + u, py + dy + v)); if (e / gs.length > 14) ok = false; }
      }
      const X = at[0] + dx, Y = at[1] + dy; if (ok && X > 0 && Y > 0 && X < w && Y < h && !today(X / w, Y / h)) pairs.push([[(at[0] + 0.5) / h - w / h / 2, (at[1] + 0.5) / h - 0.5], [(X + 0.5) / h - w / h / 2, (Y + 0.5) / h - 0.5]]);
    }
    const lost = () => ((this.missed = (this.missed || 0) + 1) > 2 ? start() : this.at); if (pairs.length < 5) return lost();
    const { move, n } = agree(pairs, 0.9 / h), size = Math.hypot(move[0], move[1]); if (n < Math.max(5, pairs.length * 0.4) || size < 0.6 || size > 1.6) return lost();
    // The plainest move that explains what was seen: none at all, then a shift, and only then a turn or a step closer too.
    const off = (m) => pairs.map(([p, q]) => { const r = go(m, p); return Math.hypot(r[0] - q[0], r[1] - q[1]) * h; }).sort((a, b) => a - b), typical = (m) => { const d = off(m).slice(0, n); return d.reduce((a, b) => a + b, 0) / n; };
    const good = pairs.filter(([p, q]) => { const r = go(move, p); return Math.hypot(r[0] - q[0], r[1] - q[1]) < 0.9 / h; }), mid = (k) => good.map(([p, q]) => q[k] - p[k]).sort((a, b) => a - b)[good.length >> 1], shift = [1, 0, mid(0), mid(1)], full = typical(move);
    const best = typical(STILL) < full + 0.06 ? STILL : typical(shift) < full + 0.05 ? shift : move;
    this.sure = true; this.missed = 0; key.move = best; this.at = join(key.at, undo(best)); this.moved = join(undo(before), this.at);
    if (Math.hypot(best[2], best[3]) > 0.24 || Math.abs(size - 1) > 0.12 || Math.abs(best[1]) > 0.1) return start();
    return this.at;
  }
}

// A plain, evenly lit wall is easily taken for the sky or a big window, and would then get distant lights instead of the walls of the place.
// So when most of what is upright looks "open", it counts as wall. A window in a wall stays a window. `was`: how much that held last time.
export function plainWall({ w, h, kinds }, was = null, n = 8) {
  let wall = 0, open = 0; for (let i = 0; i < w * h; i++) { wall += kinds[i * n]; open += kinds[i * n + 3]; }
  const part = open / (wall + open + 1), k = Math.min(1, Math.max(0, (part - 0.4) / 0.2)), now = was == null ? k : was + (k - was) * 0.5;
  if (now > 0.01) for (let i = 0; i < w * h; i++) { const o = kinds[i * n + 3], move = o * now; kinds[i * n] = Math.min(255, kinds[i * n] + move); kinds[i * n + 3] = o - move; }
  return now;
}

// Where the walls meet the floor and the ceiling: { floor: [height at the middle, slope], ceiling: … }, null for what can't be seen.
// `kinds` holds one number per dot and kind, in the order of KINDS.
export function edges({ w, h, kinds }, n = 8) {
  const A = w && h ? null : 1, is = (x, y, k) => kinds[(y * w + x) * n + k]; if (A) return { floor: null, ceiling: null };
  const find = (k, down) => {
    const spots = []; let seen = 0;
    for (let x = 1; x < w - 1; x++) {
      let best = null; for (let s = 1; s < h - 3; s++) {
        const y = down ? s : h - 1 - s, up = down ? -1 : 1;
        // Wall on one side and floor (or ceiling) on the other, two dots deep.
        const a = is(x, y + (up > 0 ? 1 : -1), 0) + (y + 2 * up >= 0 && y + 2 * up < h ? is(x, y + 2 * up, 0) : 0), b = is(x, y, k) + (y - up >= 0 && y - up < h ? is(x, y - up, k) : 0);
        if (a > 230 && b > 230 && (!best || a + b > best[1])) best = [y, a + b];
      }
      for (let y = 0; y < h; y++) if (is(x, y, k) > 127) seen++;
      if (best) spots.push([(x + 0.5) / w, (best[0] + (down ? 0 : 1)) / h]);
    }
    if (spots.length < w * 0.1 || seen < w * h * 0.015) return null;
    let line = null, most = 0;
    for (let i = 0; i < spots.length; i++) for (let j = i + 4; j < spots.length; j += 3) { const m = (spots[j][1] - spots[i][1]) / (spots[j][0] - spots[i][0]); if (Math.abs(m) > 0.5) continue; const c = spots[i][1] - m * spots[i][0], got = spots.filter(([x, y]) => Math.abs(y - m * x - c) < 0.025).length - Math.abs(m) * 4; if (got > most) { most = got; line = [m, c]; } }
    if (!line || most < Math.max(4, spots.length * 0.3)) return null;
    return [line[0] * 0.5 + line[1] - 0.5, line[0]]; // height at the middle of the picture, from its middle; slope per picture width
  };
  return { floor: find(1, true), ceiling: find(2, false) };
}

// Lays a place over the room so that its floor starts where the real one does, and keeps it there while the camera moves.
export class Anchor {
  constructor() { this.line = null; this.top = null; this.now = null; }
  // `at`: the camera's move when this look was taken. `wide`: the picture's width in heights.
  see({ floor, ceiling }, at, wide) {
    const put = (old, l) => { if (!l) return old; const a = go(at, [-wide / 4, l[0] - l[1] / 4]), b = go(at, [wide / 4, l[0] + l[1] / 4]), m = (b[1] - a[1]) / (b[0] - a[0] || 1), c = a[1] - m * a[0]; return old ? [old[0] + (c - old[0]) * 0.25, old[1] + (m - old[1]) * 0.25] : [c, m]; };
    this.line = put(this.line, floor); this.top = put(this.top, ceiling);
  }
  // [scale, height in the place, slope, shift] that it is going to. pc, pf: where the ceiling ends and the floor begins in the place.
  goal([pc, pf]) {
    const wall = pf - pc, { line, top } = this;
    if (line && top && line[0] - top[0] > 0.15) return { s: Math.min(1.25, Math.max(0.5, wall / (line[0] - top[0]))), from: line[0], to: pf, slope: line[1] * 0.7 };
    if (line) return { s: Math.min(0.95, Math.max(0.55, wall / (line[0] + 0.5))), from: line[0], to: pf, slope: line[1] * 0.7 };
    if (top) return { s: Math.min(0.95, Math.max(0.55, wall * 1.1)), from: top[0], to: pc, slope: top[1] * 0.7 };
    return { s: Math.min(0.95, wall * 0.94), from: 0, to: (pc + pf) / 2, slope: 0 };
  }
  // From a point of the picture, [across, down] in parts, to a point of the place: six numbers for x = m0 u + m1 v + m2, y = m3 u + m4 v + m5.
  lay(place, at, wide, dt = 1, shape = 16 / 9) {
    const g = this.goal(place), key = place.join(), k = this.key !== key || !this.now ? 1 : Math.min(1, dt * 2.2); this.key = key;
    this.now = this.now && k < 1 ? { s: this.now.s + (g.s - this.now.s) * k, lift: this.now.lift + (g.to - g.from * g.s - this.now.lift) * k, slope: this.now.slope + (g.slope - this.now.slope) * k } : { s: g.s, lift: g.to - g.from * g.s, slope: g.slope };
    const { s, lift, slope } = this.now, spot = (u, v) => { const [x, y] = go(at, [(u - 0.5) * wide, v - 0.5]); return [0.5 + (x * s) / shape, lift + (y - slope * x) * s]; };
    const o = spot(0, 0), x = spot(1, 0), y = spot(0, 1); return [x[0] - o[0], y[0] - o[0], o[0], x[1] - o[1], y[1] - o[1], o[1]];
  }
}
// From a point of the newest picture to the same spot of the room in an older one, both in parts of the picture.
export function between(at, then, wide) {
  const m = join(undo(then), at), spot = (u, v) => { const [x, y] = go(m, [(u - 0.5) * wide, v - 0.5]); return [x / wide + 0.5, y + 0.5]; }, o = spot(0, 0), x = spot(1, 0), y = spot(0, 1);
  return [x[0] - o[0], y[0] - o[0], o[0], x[1] - o[1], y[1] - o[1], o[1]];
}
// Where the ceiling ends and the floor begins in each place.
export const LINES = { arena: [0.02, 0.76], ballroom: [0.02, 0.68], barn: [0.13, 0.77], beach: [0, 0.7], bedroom: [0.2, 0.8], block: [0, 0.73], cellar: [0.17, 0.79], church: [0.02, 0.7], club: [0.2, 0.75], concerthall: [0.02, 0.75], diner: [0.23, 0.73], disco: [0.02, 0.72], festival: [0, 0.7], garden: [0, 0.72], lounge: [0.18, 0.77], neon: [0, 0.72], palace: [0.13, 0.7], parking: [0.3, 0.66], pub: [0.23, 0.81], rooftop: [0, 0.73], studio: [0, 0.73], theatre: [0, 0.76], town: [0, 0.62], warehouse: [0.04, 0.72] };

// Works out how a head is turned from the 478 points that the face finder gives, so hats and glasses can sit on it.
// Everything worn is measured in centimetres on Google's reference face (wardrobe/face.bin). Plain sums only.
export function readFace(buffer) {
  const [n, m] = new Uint16Array(buffer, 0, 2), at = 4, v = new Int16Array(buffer, at, n * 3);
  return { points: Array.from({ length: n }, (_, i) => [v[i * 3] / 1000, v[i * 3 + 1] / 1000, v[i * 3 + 2] / 1000]), triangles: new Uint16Array(buffer, at + n * 6, m) };
}
// Parts of a face that don't move when someone talks or laughs count most.
const FIRM = { 10: 1, 151: 1, 9: 1, 8: 1, 168: 2, 6: 2, 197: 1, 195: 1, 5: 1, 4: 1, 33: 2, 133: 2, 362: 2, 263: 2, 127: 2, 356: 2, 234: 2, 454: 2, 93: 1, 323: 1, 21: 1, 251: 1, 54: 1, 284: 1, 103: 1, 332: 1, 67: 1, 297: 1, 109: 1, 338: 1, 162: 2, 389: 2, 116: 1, 345: 1, 117: 1, 346: 1, 50: 0.5, 280: 0.5, 152: 0.3, 98: 0.5, 327: 0.5 };
const PICKED = Object.entries(FIRM).map(([i, w]) => [Number(i), w]);

// The size, turn and position that lay the reference face over this one (Horn's method). Points are in pixels, y down,
// and z away from the camera. Returns null if they can't be a face.
export function poseOf(face, points) {
  let all = 0; const a = [0, 0, 0], b = [0, 0, 0], q = (p) => [p.x, -p.y, -p.z];
  for (const [i, w] of PICKED) { const m = face.points[i], p = q(points[i]); all += w; for (let k = 0; k < 3; k++) { a[k] += w * m[k]; b[k] += w * p[k]; } }
  for (let k = 0; k < 3; k++) { a[k] /= all; b[k] /= all; }
  const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]]; let size = 0;
  for (const [i, w] of PICKED) { const m = face.points[i], p = q(points[i]); for (let r = 0; r < 3; r++) { size += w * (m[r] - a[r]) ** 2; for (let c = 0; c < 3; c++) M[r][c] += w * (m[r] - a[r]) * (p[c] - b[c]); } }
  const [[xx, xy, xz], [yx, yy, yz], [zx, zy, zz]] = M;
  const N = [[xx + yy + zz, yz - zy, zx - xz, xy - yx], [yz - zy, xx - yy - zz, xy + yx, zx + xz], [zx - xz, xy + yx, yy - xx - zz, yz + zy], [xy - yx, zx + xz, yz + zy, zz - xx - yy]];
  const lift = Math.sqrt(N.flat().reduce((s, v) => s + v * v, 0)); let v = [1, 0.01, 0.02, 0.01];
  for (let n = 0; n < 80; n++) { const u = N.map((r, i) => r.reduce((s, x, j) => s + x * v[j], 0) + lift * v[i]), l = Math.hypot(...u); if (!l) return null; v = u.map((x) => x / l); }
  const turn = matrixOf(v); let scale = 0;
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) scale += M[c][r] * turn[r][c];
  scale /= size; if (!(scale > 0.2)) return null;
  const middle = times(turn, a).map((x) => x * scale);
  return { q: v, turn, scale, x: b[0] - middle[0], y: -(b[1] - middle[1]), shift: null };
}
export const matrixOf = ([w, x, y, z]) => [[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]];
export const times = (m, p) => m.map((r) => r[0] * p[0] + r[1] * p[1] + r[2] * p[2]);
// Where a point of the reference face lands in the picture. `far` is how many centimetres away the camera is.
export function project(pose, p, far = 1e6) { const [x, y, z] = times(pose.turn, p), k = (far / (far - z + 3)) * pose.scale; return { x: pose.x + x * k, y: pose.y - y * k }; }
export const distance = (pose, w, h) => Math.min(400, Math.max(32, (1.15 * Math.max(w, h)) / pose.scale));

// No two faces have the same proportions, so each kind of thing is nudged to where that part of this face really is.
const SPOTS = { eyes: [33, 133, 362, 263, 168], brow: [10, 109, 338, 67, 297], lip: [164, 0, 37, 267], jaw: [152, 148, 377] };
export function nudges(face, pose, points, far) {
  return Object.fromEntries(Object.entries(SPOTS).map(([k, list]) => { let x = 0, y = 0; for (const i of list) { const p = project(pose, face.points[i], far); x += points[i].x - p.x; y += points[i].y - p.y; } return [k, [x / list.length, y / list.length]]; }));
}

// Follows several faces from picture to picture and keeps each one's number, so nobody swaps hats half way through.
export class Faces {
  constructor(hold = 0.45) { this.hold = hold; this.known = []; this.count = 0; }
  forget() { this.known = []; }
  // `found`: lists of points. `now`: seconds. Returns [{ id, points, show }], where `show` fades out when a face is lost.
  see(found, now) {
    const left = [...found], next = [], mid = (p) => p[168], wide = (p) => Math.max(1, Math.hypot(p[454].x - p[234].x, p[454].y - p[234].y, p[10].y - p[152].y, p[10].x - p[152].x));
    for (const f of this.known) {
      let best = -1, near = wide(f.points) * (1 + 4 * Math.min(0.5, now - f.at));
      left.forEach((p, i) => { const d = Math.hypot(mid(p).x - mid(f.points).x, mid(p).y - mid(f.points).y); if (d < near) { near = d; best = i; } });
      // Now and then a face comes out far too big, small or tilted. Heads don't change like that from one picture to the next,
      // so it is only believed when it keeps saying so.
      if (best >= 0 && now - f.at < 0.12 && (f.odd || 0) < 4) { const p = left[best], k = wide(p) / wide(f.points), roll = (q) => Math.atan2(q[454].y - q[234].y, q[454].x - q[234].x), d = Math.abs(roll(p) - roll(f.points)); if (k < 0.72 || k > 1.39 || Math.min(d, 6.2832 - d) > 0.7) { left.splice(best, 1); f.odd = (f.odd || 0) + 1; next.push(f); continue; } }
      if (best >= 0) { const [p] = left.splice(best, 1); f.odd = 0; f.points = calm(f, p, Math.max(0.008, now - f.at), wide(p)); f.at = now; next.push(f); } else if (now - f.at < this.hold) next.push(f);
    }
    // A face that was lost and one that was just found in the same spot belong to one person: only the new one stays.
    const clash = (a, b) => Math.hypot(mid(a).x - mid(b).x, mid(a).y - mid(b).y) < 0.75 * Math.max(wide(a), wide(b));
    for (let i = left.length - 1; i >= 0; i--) if (next.some((f) => f.at === now && clash(f.points, left[i])) || left.some((q, k) => k < i && clash(q, left[i]))) left.splice(i, 1);
    for (let i = next.length - 1; i >= 0; i--) if (next[i].at !== now) { const k = left.findIndex((p) => clash(next[i].points, p)), over = next.some((f) => f.at === now && clash(f.points, next[i].points)); if (k >= 0) Object.assign(next[i], { points: left.splice(k, 1)[0], at: now, pace: 0 }); else if (over) next.splice(i, 1); }
    for (const p of left.sort((a, b) => mid(a).x - mid(b).x)) if (next.length < 6) next.push({ id: this.count++, points: p, at: now, pace: 0 });
    this.known = next;
    return next.map((f) => ({ id: f.id, points: f.points, seen: f.at === now, show: Math.min(1, Math.max(0, 1 - (now - f.at - this.hold * 0.55) / (this.hold * 0.45))) }));
  }
}
// Knows people again after a cut by the colours of their clothes and hair, so the same person keeps the same hat.
export class Cast {
  constructor(near = 58) { this.near = near; this.people = []; this.ids = new Map(); this.backs = new Set(); }
  cut() { this.ids.clear(); }
  // `id`: the number from Faces. `signs`: a few colour values. `here`: the people already seen in this picture. `back`: only the back
  // of the head shows. That can be a mistake, such as a raised arm, so a face goes to someone whose face is known before it goes to one of those.
  who(id, signs, here = [], back = false) {
    if (this.ids.has(id)) return this.ids.get(id);
    const taken = new Set(here), nearest = (ok) => { let best = -1, near = this.near; this.people.forEach((p, i) => { const d = Math.sqrt(p.reduce((s, v, k) => s + (v - signs[k]) ** 2, 0) / 2); if (!taken.has(i) && ok(i) && d < near) { near = d; best = i; } }); return best; };
    let best = nearest((i) => !this.backs.has(i)); if (best < 0) best = nearest((i) => this.backs.has(i));
    if (best < 0) { best = this.people.push(signs) - 1; if (back) this.backs.add(best); } if (!back) this.backs.delete(best);
    this.ids.set(id, best); return best;
  }
}
// Still heads are smoothed a lot, quick ones hardly at all, so nothing trembles and nothing trails behind.
function calm(f, now, dt, size) {
  let vx = 0, vy = 0; const n = 24; for (let k = 0; k < n; k++) { const i = PICKED[k][0]; vx += (now[i].x - f.points[i].x) / dt / n; vy += (now[i].y - f.points[i].y) / dt / n; }
  const v = Math.hypot(vx, vy) / size; f.pace = f.pace * 0.4 + v * 0.6; const k = 1 / (1 + 1 / (6.283 * (3.2 + 14 * Math.max(v, f.pace)) * dt));
  return now.map((p, i) => { const o = f.points[i]; return { x: o.x + (p.x - o.x) * k, y: o.y + (p.y - o.y) * k, z: o.z + (p.z - o.z) * k * 0.7 }; });
}

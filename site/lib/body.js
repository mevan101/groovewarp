// Works out where everybody's body is, so that clothes can be drawn on it: where the neck meets the chest, how big someone is
// in the picture and which way they lean. A face says it best. Whoever turns away is followed by their outline. Plain sums only.
import { distance, project } from './pose.js';
import { headSpots } from './plan.js';

// From the way a head is turned (see poseOf). A body leans and turns less than the head on it.
export function bodyOf(pose, w, h) {
  const m = pose.turn, up = Math.atan2(m[0][1], m[1][1]), lean = Math.max(-0.5, Math.min(0.5, up * 0.3)), top = project(pose, [0, -9, -5], distance(pose, w, h)), cm = pose.scale;
  return { x: top.x - Math.sin(lean) * 8.5 * cm, y: top.y + Math.cos(lean) * 8.5 * cm, cm, lean, turn: Math.max(-0.75, Math.min(0.75, m[0][2] * 0.6)) };
}
// Where the outline of one person is around a body: the top of the head, the middle of the chest and how much is there.
function shapeAt({ x, y, cm }, mask, side, [W, H]) {
  const kx = side / W, ky = side / H, x0 = Math.max(0, Math.floor((x - 24 * cm) * kx)), x1 = Math.min(side - 1, Math.ceil((x + 24 * cm) * kx)); let sum = 0, n = 0, all = 0, top = null;
  for (let j = Math.max(0, Math.floor((y + 2 * cm) * ky)); j <= Math.min(side - 1, (y + 34 * cm) * ky); j++) for (let i = x0; i <= x1; i++) { all++; if (mask[j * side + i] > 127) { sum += i; n++; } }
  const a = Math.max(0, Math.floor((x - 7 * cm) * kx)), b = Math.min(side - 1, Math.ceil((x + 7 * cm) * kx));
  for (let j = Math.max(0, Math.floor((y - 52 * cm) * ky)); j < Math.min(side, y * ky) && top == null; j++) { let on = 0; for (let i = a; i <= b; i++) if (mask[j * side + i] > 127) on++; if (on > (b - a) * 0.3) top = j / ky; }
  return { mid: n ? sum / n / kx : null, top, full: all ? n / all : 0 };
}
// Skin or cloth on the legs: 'bare', 'covered', or '' when they can't be seen.
export function legsOf({ x, y, cm }, mask, worn, side, [W, H]) {
  const kx = side / W, ky = side / H; let body = 0, cloth = 0;
  for (let j = Math.floor((y + 82 * cm) * ky); j <= (y + 112 * cm) * ky; j++) for (let i = Math.max(0, Math.floor((x - 22 * cm) * kx)); i <= Math.min(side - 1, (x + 22 * cm) * kx); i++) if (j >= 0 && j < side && mask[j * side + i] > 127) { body++; if (worn[j * side + i] > 110) cloth++; }
  return body < 24 || body < 60 * cm * cm * kx * ky ? '' : cloth / body > 0.5 ? 'covered' : 'bare';
}

export class Bodies {
  constructor() { this.known = []; this.next = 100; this.maybe = []; }
  cut() { this.known = []; this.maybe = []; }
  // `people`: [{ who, pose, seen }], where `seen` says that the face was found in this very picture. `mask` and `worn`: the outlines.
  // Returns [{ who, x, y, cm, lean, turn, legs, show }], with `legs` as they are in this picture. Whoever has no face gets a number from `name(head)`.
  see(people, { person, worn }, side, size, now, name = () => this.next++) {
    const first = !this.known.length, dt = Math.max(0.01, now - (this.at ?? now - 0.033)); this.at = now;
    for (const p of people) {
      if (!p.pose) continue; const to = bodyOf(p.pose, ...size); let b = this.known.find((k) => k.who === p.who);
      if (!b) { // someone who was only known by their outline turns round
        b = this.known.find((k) => !k.face && Math.hypot(k.x - to.x, k.y - to.y) < 26 * to.cm); if (b) { b.who = p.who; b.face = true; }
      }
      if (!b) { b = { ...to, who: p.who, face: true, from: first ? -9 : now }; this.known.push(b); }
      if (p.seen) {
        // A nod shouldn't move the shirt, so small moves are smoothed a lot and big ones hardly at all.
        const far = Math.hypot(to.x - b.x, to.y - b.y) / b.cm, pace = far / dt, k = b.lost == null ? 1 - Math.exp(-dt * (2.5 + pace * 0.42)) : 0.5; for (const v of ['x', 'y']) b[v] += (to[v] - b[v]) * k;
        const slow = 1 - Math.exp(-dt * 4); for (const v of ['cm', 'lean', 'turn']) b[v] += (to[v] - b[v]) * slow; b.lost = null; b.at = now; b.shape = shapeAt(b, person, side, size); b.done = true;
      }
    }
    for (const b of this.known) if (!b.done) { // turned away, or a hand in front: go along with the outline
      const s = shapeAt(b, person, side, size), o = b.shape; b.lost ??= now;
      if (s.mid != null && o?.mid != null && Math.abs(s.mid - o.mid) < 12 * b.cm) b.x += s.mid - o.mid; if (s.top != null && o?.top != null && Math.abs(s.top - o.top) < 10 * b.cm) b.y += s.top - o.top;
      b.turn *= Math.exp(-dt * 2); b.shape = s; b.gone = s.full < 0.3 ? (b.gone ?? now) : null;
    }
    this.known = this.known.filter((b) => { b.done = false; return !(b.gone != null && now - b.gone > 0.25); });
    // People with their back to the camera are found by the top of their outline.
    for (const [x, y, s] of headSpots(person, side, size)) {
      const cm = s / 2 / 23, b = { x, y: y + 0.45 * (s / 2) + 6 * cm, cm, lean: 0, turn: 0 }; if (this.known.some((k) => Math.abs(k.x - b.x) < 30 * Math.max(k.cm, cm) && Math.abs(k.y - b.y) < 60 * Math.max(k.cm, cm)) || this.known.length > 5) continue;
      const shape = shapeAt(b, person, side, size); if (shape.full < 0.45) continue;
      // A raised arm can look like a head for a moment, so whoever comes in later has to stay for a bit first.
      if (!first) { let m = this.maybe.find((q) => Math.hypot(q.x - b.x, q.y - b.y) < 20 * cm); if (!m) this.maybe.push(m = { since: now }); Object.assign(m, { x: b.x, y: b.y, last: now }); if (now - m.since < 0.4) continue; }
      this.known.push({ ...b, shape, who: name([x, y, s]), face: false, from: first ? -9 : now, lost: now });
    }
    this.maybe = this.maybe.filter((m) => now - m.last < 0.15);
    return this.known.map((b) => ({ who: b.who, x: b.x, y: b.y, cm: b.cm, lean: b.lean, turn: b.turn, legs: legsOf(b, person, worn || person, side, size), show: Math.min(1, Math.max(0, (now - b.from) / 0.2)) * (b.gone != null ? Math.max(0, 1 - (now - b.gone) / 0.25) : 1) }));
  }
}

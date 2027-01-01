// Powers for the hands: webs, fire, lightning, music magic and comic words. What is thrown sticks to the room, also when the camera moves.
import { TIPS, middle, palmOf, palmSize, pointing } from './lib/hands.js';
import { drawOrb, glowLine, light } from './effects.js';

const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), mix = (a, b, k) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
const chance = (seed) => { const s = Math.sin(seed * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
const any = (list) => list[Math.floor(Math.random() * list.length)];
const WORDS = ['BOOM!', 'WHAM!', 'ZAP!', 'POW!', 'KRAK!', 'BAM!', 'ZOOM!', 'WOW!'];
// Which way the hand points: from the wrist through the middle of the knuckles.
const aim = (h) => { const m = middle(h[5], h[17]), d = gap(m, h[0]) || 1; return { x: (m.x - h[0].x) / d, y: (m.y - h[0].y) / d }; };
// A colour like #ff8800 as three numbers from 0 to 1.
const mixOf = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);
// Web shooter aim: along the index+pinky horns, falling back to wrist-to-knuckles.
const webAim = (h) => { const m = middle(h[8], h[20]), d = gap(m, h[0]); return d > 1 ? { x: (m.x - h[0].x) / d, y: (m.y - h[0].y) / d } : aim(h); };

// A jagged line between two points, with a few side arms.
export function bolt(from, to, seed, rough = 0.18) {
  let line = [from, to], r = gap(from, to) * rough;
  for (let k = 0; k < 5; k++) { const next = [line[0]]; for (let i = 1; i < line.length; i++) { const a = line[i - 1], b = line[i], d = gap(a, b) || 1, w = (chance(seed + k * 31 + i * 7.3) - 0.5) * 2 * r; next.push({ x: (a.x + b.x) / 2 - ((b.y - a.y) / d) * w, y: (a.y + b.y) / 2 + ((b.x - a.x) / d) * w }, b); } line = next; r *= 0.52; }
  return line;
}

export class Powers {
  // `flow` makes real flames and mist (see flow.js). Without it there are simpler ones. `lights` is what shines on the people.
  constructor() { this.flow = null; this.lights = []; this.clear(); }
  clear() { this.webs = []; this.flames = []; this.balls = []; this.rings = []; this.words = []; this.strikes = []; this.flow?.clear(); this.held = [{}, {}]; this.shake = 0; }
  // What each hand did before. Prefer persistent hand IDs when present, falling back to proximity matching.
  mine(hands) {
    const free = [...this.held], out = [];
    for (const h of hands) {
      const p = palmOf(h), byId = h.id != null ? free.findIndex((m) => m.id === h.id) : -1;
      if (byId >= 0) { out.push(free.splice(byId, 1)[0]); continue; }
      const reach = palmSize(h) * 4;
      free.sort((a, b) => (a.at && a.id == null ? gap(a.at, p) : 1e6) - (b.at && b.id == null ? gap(b.at, p) : 1e6));
      const pick = free[0];
      if (pick && (!pick.at || (pick.id == null && gap(pick.at, p) < reach))) { free.shift(); pick.id = h.id ?? null; out.push(pick); }
      else { const slot = free.findIndex((m) => !m.at), m = slot >= 0 ? free.splice(slot, 1)[0] : {}; m.id = h.id ?? null; out.push(m); }
    }
    return out;
  }
  // `stick` turns a point of the picture into a point of the room, and `find` turns it back.
  see(mode, hands, shapes, { u, now, W, H, colours, stick }) {
    const mine = this.mine(hands);
    hands.forEach((h, i) => {
      const me = mine[i], p = palmOf(h), size = palmSize(h), shape = shapes[i], since = now - (me.t ?? now), v = me.at && since > 0 && since < 0.6 ? { x: (p.x - me.at.x) / since, y: (p.y - me.at.y) / since } : { x: 0, y: 0 };
      me.speed = me.speed ? mix(me.speed, v, 0.5) : v; const fast = Math.hypot(me.speed.x, me.speed.y) / size;
      if (mode === 'web' && shape === 'horns' && me.shape !== 'horns' && now - (me.shot ?? -9) > 0.25) {
        const d = fast > 4 ? { x: me.speed.x / (fast * size), y: me.speed.y / (fast * size) } : webAim(h);
        const from = middle(h[0], p), near = Math.max(0, -pointing(h).z - 0.55) / 0.45; let far = size * (7.5 - 6 * near); // aimed at the camera, it lands on the glass: close by, and big
        const inX = d.x > 0 ? (W * 0.94 - from.x) / d.x : d.x < 0 ? (W * 0.06 - from.x) / d.x : 1e9, inY = d.y > 0 ? (H * 0.93 - from.y) / d.y : d.y < 0 ? (H * 0.07 - from.y) / d.y : 1e9;
        far = Math.max(0, Math.min(Math.max(size * (1.8 - 1.3 * near), far), inX, inY));
        const spot = { x: from.x + d.x * far, y: from.y + d.y * far }; me.shot = now; me.web = { at: now, to: stick(spot), size: (size / H) * (1 + 1.8 * near), seed: Math.random() * 1000, hand: me, held: true }; this.webs.push(me.web); if (this.webs.length > 14) this.webs.shift(); this.shake = 0.28;
      }
      if (me.web && shape !== 'horns' && shape !== 'other') { me.web.held = false; me.web.let = now; me.web.last = { ...middle(h[0], p) }; me.web = null; }
      if (shape === 'fist') me.fist ??= now;
      if (shape === 'open' && me.fist != null) {
        const power = Math.min(1, (now - me.fist) / 1.0); me.fist = null;
        if (mode === 'fire' && power > 0.12) { const d = fast > 2.5 ? { x: me.speed.x / (fast * size), y: me.speed.y / (fast * size) } : aim(h); this.balls.push({ x: p.x, y: p.y, vx: d.x * 940 * u, vy: d.y * 940 * u, r: size * (0.38 + 0.55 * power), grow: 1 + 3 * Math.max(0, -pointing(h).z), age: 0 }); this.shake = 0.55 * power; }
        if (mode === 'bolt' && power > 0.12) { this.strikes.push({ at: now, x: p.x, y: p.y, hand: me, seed: Math.random() * 1000, power }); this.shake = Math.max(0.45, power); }
        if (mode === 'magic' && power > 0.12) this.rings.push({ x: p.x, y: p.y, size, age: 0, colour: any(colours) });
      }
      if (shape !== 'fist' && shape !== 'open' && shape !== 'other') me.fist = null;
      if (mode === 'comic' && ((fast > 9 && (shape === 'fist' || shape === 'open') && now - (me.said ?? -9) > 0.7) || (shape === 'open' && me.shape === 'fist' && now - (me.said ?? -9) > 0.5))) { me.said = now; this.words.push({ at: now, spot: stick({ x: Math.min(W * 0.86, Math.max(W * 0.14, p.x + me.speed.x * 0.06)), y: Math.min(H * 0.86, Math.max(H * 0.14, p.y - size * 1.4)) }), text: any(WORDS), turn: (Math.random() - 0.5) * 0.5, colour: any(['#ffe14d', '#ff4f6d', '#3fd8ff', '#8dff6a']), size: Math.max(size * 1.1, 46 * u) }); if (this.words.length > 6) this.words.shift(); this.shake = 0.8; }
      Object.assign(me, { at: p, t: now, hand: h, shape: shape === 'other' ? me.shape : shape });
    });
    // A hand that is gone lets go of its web.
    for (const m of this.held) if (!mine.includes(m) || !hands.length) { if (m.web && now - m.t > 0.5) { m.web.held = false; m.web.let = now; m.web.last = { ...m.hand[0] }; m.web = null; } if (now - (m.t ?? now) > 0.8) { m.id = null; m.at = null; m.shape = null; m.fist = null; } }
  }

  // ---- Webs ----
  strand(g, a, b, u, slack = 0, width = 1, alpha = 1) {
    const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 + slack }; g.save(); g.lineCap = 'round'; g.globalAlpha = alpha;
    for (const [c, w] of [['rgba(10,14,30,.5)', 6], ['#dfe9f7', 3.2], ['#ffffff', 1.3]]) { g.strokeStyle = c; g.lineWidth = w * u * width; g.beginPath(); g.moveTo(a.x, a.y); g.quadraticCurveTo(m.x, m.y, b.x, b.y); g.stroke(); }
    // Two thinner threads wind around it.
    g.strokeStyle = '#fff'; g.lineWidth = 0.9 * u * width; const d = gap(a, b) || 1, n = Math.max(4, Math.round(d / (16 * u))), nx = -(b.y - a.y) / d, ny = (b.x - a.x) / d;
    for (const s of [1, -1]) { g.beginPath(); for (let i = 0; i <= n; i++) { const k = i / n, w = Math.sin(k * n * 0.9) * 3.4 * u * s * width, x = (1 - k) ** 2 * a.x + 2 * k * (1 - k) * m.x + k * k * b.x, y = (1 - k) ** 2 * a.y + 2 * k * (1 - k) * m.y + k * k * b.y; g.lineTo(x + nx * w, y + ny * w); } g.stroke(); }
    g.restore();
  }
  // Where a web lands: spokes of different lengths, sagging silk threads, and anchor droplets at the tips.
  splat(g, p, r, seed, u, grown, alpha) {
    const n = 12, ends = Array.from({ length: n }, (_, i) => { const a = (i / n) * 6.283 + (chance(seed + i) - 0.5) * 0.42, d = r * (0.65 + 0.58 * chance(seed + i * 3.7)) * grown; return { x: Math.cos(a) * d, y: Math.sin(a) * d }; });
    g.save(); g.translate(p.x, p.y); g.globalAlpha = alpha; g.lineCap = 'round';
    for (const [c, w] of [['rgba(10,14,30,.48)', 3.6], ['#dfe9f7', 2.0], ['#fff', 1.1]]) {
      g.strokeStyle = c; g.lineWidth = w * u; g.beginPath(); ends.forEach((e) => { g.moveTo(0, 0); g.lineTo(e.x, e.y); }); g.stroke();
      g.lineWidth = w * 0.62 * u; g.beginPath(); for (const k of [0.18, 0.36, 0.56, 0.78]) ends.forEach((e, i) => { const f = ends[(i + 1) % n], a = { x: e.x * k, y: e.y * k }, b = { x: f.x * k, y: f.y * k }; g.moveTo(a.x, a.y); g.quadraticCurveTo((a.x + b.x) * 0.42, (a.y + b.y) * 0.42, b.x, b.y); }); g.stroke();
    }
    g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, 4.8 * u, 0, 7);
    ends.forEach((e, i) => { if (i % 2 === 0) { g.moveTo(e.x + 2.2 * u, e.y); g.arc(e.x, e.y, 2.2 * u, 0, 7); } });
    g.fill(); g.restore();
  }
  // A net between two open hands.
  net(g, a, b, u) {
    const rows = TIPS.map((t) => [a[t], b[t]]); g.save(); g.lineCap = 'round';
    for (const [c, w] of [['rgba(10,14,30,.4)', 4], ['#fff', 1.7]]) {
      g.strokeStyle = c; g.lineWidth = w * u; g.beginPath(); const line = rows.map(([p, q]) => Array.from({ length: 9 }, (_, i) => { const k = i / 8, m = mix(p, q, k); return { x: m.x, y: m.y + Math.sin(k * Math.PI) * gap(p, q) * 0.05 }; }));
      for (const l of line) l.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); for (let r = 1; r < line.length; r++) for (let i = 1; i < 8; i++) { const p = line[r - 1][i], q = line[r][i]; g.moveTo(p.x, p.y); g.quadraticCurveTo((p.x + q.x) / 2 + (i - 4) * 3 * u, (p.y + q.y) / 2, q.x, q.y); } g.stroke();
    }
    g.restore();
  }

  // ---- Magic circles, lying in the plane of the hand ----
  circle(g, h, { u, now, colours, pulse, years }) {
    const c = palmOf(h), up = { x: h[9].x - h[0].x, y: h[9].y - h[0].y }, side = { x: (h[5].x - h[17].x) / 0.78, y: (h[5].y - h[17].y) / 0.78 }, size = palmSize(h), flat = Math.abs(up.x * side.y - up.y * side.x) / (size * size); if (flat < 0.05) return;
    const line = (points, colour, w) => { g.strokeStyle = colour; g.lineWidth = w; g.beginPath(); points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.stroke(); }, turn = (n, r, a) => Array.from({ length: n }, (_, i) => [Math.cos(a + (i / n) * 6.2832) * r, Math.sin(a + (i / n) * 6.2832) * r]);
    g.save(); g.globalCompositeOperation = 'lighter'; light(g, c.x, c.y, size * (2.6 + 0.4 * pulse), colours[0], 0.42 + 0.22 * pulse);
    g.transform(side.x, side.y, -up.x, -up.y, c.x, c.y); const w = 0.032 * (1 + 0.5 * pulse), t = now * 0.85;
    for (const [k, a] of [[3.2, 0.16], [1, 0.96]]) {
      g.globalAlpha = a; for (const [r, m] of [[1.66, 1], [1.52, 0.5], [1.14, 0.82], [0.54, 0.65], [0.22, 0.5]]) { g.strokeStyle = colours[0]; g.lineWidth = w * m * k; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); }
      line(turn(4, 1.14, t), colours[1], w * 0.82 * k); line(turn(4, 1.14, -t), colours[1], w * 0.82 * k); line(turn(3, 1.52, t * 0.6), colours[2], w * 0.62 * k); line(turn(3, 1.52, t * 0.6 + 1.047), colours[2], w * 0.62 * k);
      g.lineWidth = w * 0.62 * k; g.strokeStyle = colours[0]; g.beginPath(); for (let i = 0; i < 48; i++) { const q = (i / 48) * 6.2832 - t * 0.5, r = i % 4 ? 1.6 : 1.54; g.moveTo(Math.cos(q) * r, Math.sin(q) * r); g.lineTo(Math.cos(q) * 1.66, Math.sin(q) * 1.66); } g.stroke();
    }
    // The signs on it are notes and the years of the scene. Drawn at 20px scaled by 0.01 so browsers don't clamp sub-1px fonts.
    g.fillStyle = '#fff'; g.font = '600 20px Archivo Black, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; const signs = ['\u266A', years, '\u266B', '\u2669', years, '\u266C'], flip = side.x * -up.y - side.y * -up.x < 0 ? -1 : 1;
    signs.forEach((s, i) => { g.save(); g.rotate((i / signs.length) * 6.2832 - t * 0.5); g.translate(0, -1.33); g.scale(flip * 0.01, 0.01); g.fillText(s, 0, 0); g.restore(); }); g.restore();
    if (Math.random() < 0.85) { const a = Math.random() * 6.283, x = Math.cos(a) * 1.66, y = Math.sin(a) * 1.66; this.flames.push({ x: c.x + side.x * x - up.x * y, y: c.y + side.y * x - up.y * y, vx: (-side.x * y - up.x * x) * 1.8, vy: (-side.y * y - up.y * x) * 1.8, r: 5.5 * u, life: 0.72, full: 0.72, colour: any(colours) }); }
  }

  // Everything that moves, every picture.
  draw(mode, g, hands, shapes, o) {
    const { u, dt, now, W, H, colours, pulse, find, amount } = o, flow = this.flow; this.lights = []; this.shake = Math.max(0, this.shake - dt * 2.4);
    if (mode === 'web') {
      this.webs = this.webs.filter((w) => now - w.at < 14);
      for (const w of this.webs) {
        const to = find(w.to), age = Math.max(0, now - w.at), fly = Math.min(1, age / 0.14), alpha = Math.min(1, (14 - age) / 2);
        if (w.held && w.hand.hand) { const from = middle(w.hand.hand[0], palmOf(w.hand.hand)), twang = fly >= 1 && age < 0.45 ? Math.sin((age - 0.14) * 42) * Math.exp(-(age - 0.14) * 10) * 14 * u : Math.sin(fly * 3.14) * 16 * u; this.strand(g, from, mix(from, to, fly), u, twang, 1.2); }
        else if (w.let && now - w.let < 0.9) { const k = Math.max(0, (now - w.let) / 0.9), from = mix(w.last, { x: to.x, y: Math.min(H, to.y + gap(w.last, to)) }, k * k); this.strand(g, from, to, u, 60 * u * k, 1 - k * 0.4, 1 - k); }
        if (fly >= 1) {
          this.splat(g, to, w.size * H * 1.6, w.seed, u, Math.min(1, (age - 0.14) / 0.11), alpha);
          if (age < 0.34) light(g, to.x, to.y, (1 - (age - 0.14) / 0.2) * 55 * u, '#ffffff', 0.65);
        }
      }
      if (hands.length === 2 && shapes.every((s) => s === 'open')) this.net(g, ...hands, u);
    }
    if (mode === 'fire') {
      const mine = this.mine(hands);
      hands.forEach((h, i) => {
        const size = palmSize(h), fist = shapes[i] === 'fist', n = dt * (fist ? 150 : 75) * amount, c = palmOf(h), sp = mine[i]?.speed || { x: 0, y: 0 };
        this.lights.push({ x: c.x, y: c.y, r: size * (fist ? 7 : 5), colour: '#ff8a2a', power: (fist ? 0.9 : 0.55) * (0.85 + 0.15 * Math.sin(now * 23 + i) * Math.sin(now * 13)) });
        if (flow) {
          // It burns along the whole hand, the more the longer the fist is held, and is dragged along when the hand moves.
          const held = fist ? Math.min(1, (now - (mine[i]?.fist ?? now)) / 1.0) : 0, all = fist ? [5, 6, 9, 10, 13, 14, 17, 18, 0] : [4, 8, 12, 16, 20, 7, 11, 15, 19];
          for (const k of all) { const q = h[k], tip = !fist && TIPS.includes(k); flow.add(q.x + (Math.random() - 0.5) * size * 0.16, q.y, size * (fist ? 0.3 + 0.16 * held : tip ? 0.24 : 0.16), (sp.x * 5 + (Math.random() - 0.5) * size * 14) * dt, (sp.y * 5 - size * 9) * dt, [dt * 0.5, 0, 0], dt * amount * (fist ? 2 + 1.6 * held : tip ? 16 : 8)); }
          for (let k = Math.floor(dt * (fist ? 26 : 9) * amount + Math.random()); k > 0; k--) { const q = h[any(all)]; this.flames.push({ x: q.x, y: q.y, vx: sp.x * 0.25 + (Math.random() - 0.5) * 170 * u, vy: sp.y * 0.2 - (130 + Math.random() * 260) * u, r: (1.6 + Math.random() * 2) * u, life: 0.5 + Math.random() * 0.7, full: 1, ember: true }); }
          return;
        }
        light(g, c.x, c.y, size * (fist ? 2.8 : 1.9), '#ff7a1f', fist ? 0.38 : 0.22);
        light(g, c.x, c.y, size * (fist ? 1.1 : 0.7), '#fff0b0', fist ? 0.35 : 0.18);
        for (let k = Math.floor(n + Math.random()); k > 0; k--) {
          const p = fist ? h[any([3, 5, 6, 9, 10, 13, 14, 17, 18])] : h[any(TIPS)];
          const ember = Math.random() < 0.2;
          this.flames.push({ x: p.x + (Math.random() - 0.5) * size * 0.4, y: p.y + (Math.random() - 0.5) * size * 0.3, vx: sp.x * 0.18 + (Math.random() - 0.5) * (ember ? 90 : 45) * u, vy: sp.y * 0.12 + (-140 - Math.random() * (ember ? 240 : 180)) * u, r: ember ? 4 * u : size * (fist ? 0.44 : 0.22) * (0.6 + Math.random() * 0.7), life: 0.5 + Math.random() * 0.38, full: 0.88, fire: true });
        }
      });
      this.balls = this.balls.filter((b) => { b.age += dt; b.x += b.vx * dt; b.y += b.vy * dt; const out = b.x < 0 || b.y < 0 || b.x > W || b.y > H || b.age > 0.75;
        if (flow) {
          const r = b.r * (1 + (b.grow - 1) * b.age), x = Math.min(W, Math.max(0, b.x)), y = Math.min(H, Math.max(0, b.y)); this.lights.push({ x, y, r: r * 7, colour: '#ffa040', power: 1 });
          if (!out) { for (let k = 0; k < 4; k++) flow.add(x - b.vx * dt * k * 0.25, y - b.vy * dt * k * 0.25, r * 0.8, b.vx * dt * 5, b.vy * dt * 5, [dt * 0.6, 0, 0], dt * 3 * amount); return true; }
          // Where it lands it bursts to all sides.
          for (let k = 0; k < 14; k++) { const a = (k / 14) * 6.283; flow.add(x + Math.cos(a) * r * 0.7, y + Math.sin(a) * r * 0.7, r * 0.75, Math.cos(a) * H * 1.5, Math.sin(a) * H * 1.5, [0.1, 0, 0], 0.24 * amount); }
          for (let k = 0; k < 46 * amount; k++) { const a = Math.random() * 6.283, v = (160 + Math.random() * 620) * u; this.flames.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, r: (1.6 + Math.random() * 2.6) * u, life: 0.5 + Math.random() * 0.8, full: 1, ember: true }); }
          this.shake = Math.max(this.shake, 0.75); return false;
        } for (let k = 0; k < (out ? 70 : 6) * amount; k++) { const a = Math.random() * 6.283, v = out ? (140 + Math.random() * 440) * u : 45 * u; this.flames.push({ x: Math.min(W, Math.max(0, b.x)) + (Math.random() - 0.5) * b.r, y: Math.min(H, Math.max(0, b.y)) + (Math.random() - 0.5) * b.r, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 65 * u, r: b.r * (0.4 + Math.random() * 0.5), life: 0.5 + Math.random() * 0.4, full: 0.9, fire: true }); } if (out) this.shake = Math.max(this.shake, 0.75); else { light(g, b.x, b.y, b.r * 3.2, '#ff8a2a', 0.65); light(g, b.x, b.y, b.r * 1.4, '#fff4c4', 0.95); } return !out; });
    }
    if (mode === 'bolt') {
      const beat = Math.floor(now * 16), [c0, c1] = colours;
      const close = hands.length === 2 && !shapes.includes('fist') && gap(palmOf(hands[0]), palmOf(hands[1])) <= Math.max(palmSize(hands[0]), palmSize(hands[1])) * 9;
      hands.forEach((h, i) => {
        const size = palmSize(h), c = palmOf(h); light(g, c.x, c.y, size * 2, c0, 0.45); this.lights.push({ x: c.x, y: c.y, r: size * 6, colour: c0, power: shapes[i] === 'fist' ? 0.85 : 0.35 + 0.4 * chance(beat + i) });
        if (shapes[i] === 'fist') { for (let k = 0; k < 5; k++) { const a = chance(beat + k * 9 + i) * 6.283, r = size * 1.65; glowLine(g, bolt({ x: c.x + Math.cos(a) * r, y: c.y + Math.sin(a) * r }, c, beat + k, 0.3), k % 2 ? c1 : c0, 0.8 * u); } light(g, c.x, c.y, size * (0.85 + 0.2 * Math.sin(now * 11)), '#ffffff', 0.55); }
        else if (!close) TIPS.forEach((t, k) => {
          const d = gap(h[t], h[0]) || 1, r = size * (1.5 + 2.3 * chance(beat + k * 5 + i)), a = Math.atan2(h[t].y - h[0].y, h[t].x - h[0].x) + (chance(beat + k * 3) - 0.5) * 0.9;
          if (d > size * 0.9) {
            const main = bolt(h[t], { x: h[t].x + Math.cos(a) * r, y: h[t].y + Math.sin(a) * r }, beat + k * 17 + i, 0.24);
            glowLine(g, main, k % 2 ? c1 : c0, 0.85 * u);
            if (k % 2 === 0 && main.length > 16) { const mid = main[16], ba = a + (chance(beat + k) - 0.5) * 1.2; glowLine(g, bolt(mid, { x: mid.x + Math.cos(ba) * r * 0.48, y: mid.y + Math.sin(ba) * r * 0.48 }, beat + k * 41, 0.25), '#ffffff', 0.4 * u); }
            light(g, h[t].x, h[t].y, 14 * u, c0, 0.7);
          }
        });
      });
      if (close) TIPS.forEach((t, k) => {
        const arc = bolt(hands[0][t], hands[1][t], beat + k * 11, 0.14);
        glowLine(g, arc, k % 2 ? c1 : c0, (1.1 + 0.8 * pulse) * u);
        if (k % 2) glowLine(g, bolt(hands[0][t], hands[1][TIPS[4 - k]], beat + k * 23, 0.2), '#ffffff', 0.45 * u);
        if (Math.random() < dt * 20 * amount) { const mid = arc[16]; this.flames.push({ x: mid.x, y: mid.y, vx: (Math.random() - 0.5) * 180 * u, vy: (Math.random() - 0.5) * 180 * u, r: 4.5 * u, life: 0.25, full: 0.25, colour: '#ffffff' }); }
      });
      this.strikes = this.strikes.filter((s) => now - s.at < 0.5);
      for (const s of this.strikes) this.lights.push({ x: (s.hand.at || s).x, y: (s.hand.at || s).y, r: H * 1.3, colour: '#dfe9ff', power: 1.2 * s.power * Math.max(0, 1 - (now - s.at) / 0.5) });
      for (const s of this.strikes) { const k = Math.max(0, (now - s.at) / 0.5), seed = s.seed + Math.floor(k * 7), end = s.hand.at || s, top = { x: end.x + (chance(s.seed) - 0.5) * W * 0.4, y: -10 }; g.save(); g.globalAlpha = 1 - k; const l = bolt(top, end, seed, 0.16); glowLine(g, l, c0, 4.5 * u * s.power * (1 - k) + u); for (const i of [6, 13, 20]) glowLine(g, bolt(l[i], { x: l[i].x + (chance(seed + i) - 0.5) * W * 0.4, y: l[i].y + H * 0.22 }, seed + i, 0.22), c1, 1.2 * u); { const glow = g.createLinearGradient(0, 0, 0, H * 0.7); glow.addColorStop(0, c0); glow.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = 0.22 * s.power * (1 - k); g.fillStyle = glow; g.fillRect(0, 0, W, H * 0.7); } g.restore(); light(g, end.x, end.y, 190 * u * (1 - k), c0, 0.8 * (1 - k)); }
    }
    if (mode === 'magic') {
      const mine = this.mine(hands);
      hands.forEach((h, i) => {
        const c = palmOf(h), size = palmSize(h), sp = mine[i]?.speed || { x: 0, y: 0 }; this.lights.push({ x: c.x, y: c.y, r: size * 6, colour: colours[0], power: 0.4 + 0.3 * pulse });
        // Mist in the colours of the circle streams off its rim.
        if (flow) for (let k = 0; k < 5; k++) { const a = now * 2.1 + k * 1.2566, x = c.x + Math.cos(a) * size * 1.55, y = c.y + Math.sin(a) * size * 1.55, m = mixOf(colours[k % colours.length]).map((v) => v * dt * 5 * amount); flow.add(x, y, size * 0.26, -Math.sin(a) * size * 1.5 + sp.x * dt * 5, Math.cos(a) * size * 1.5 + sp.y * dt * 5, m); }
      });
      hands.forEach((h, i) => { if (shapes[i] !== 'fist') this.circle(g, h, o); else { const c = palmOf(h); light(g, c.x, c.y, palmSize(h) * (1.3 + 0.25 * Math.sin(now * 12)), colours[0], 0.85); } });
      if (hands.length === 2 && shapes.every((s) => s !== 'fist')) {
        const a = palmOf(hands[0]), b = palmOf(hands[1]);
        glowLine(g, bolt(a, b, Math.floor(now * 10), 0.08), colours[1], (1.2 + 0.7 * pulse) * u);
        light(g, (a.x + b.x) / 2, (a.y + b.y) / 2, (28 + 18 * pulse) * u, colours[0], 0.75);
      }
      this.rings = this.rings.filter((r) => (r.age += dt) < 0.8); for (const r of this.rings) { const k = r.age / 0.8; g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 1 - k; g.strokeStyle = r.colour; for (const w of [16, 5]) { g.lineWidth = w * u * (1 - k); g.beginPath(); g.arc(r.x, r.y, r.size * (1 + 7 * Math.sqrt(k)), 0, 7); g.stroke(); } g.restore(); }
    }
    if (mode === 'comic') {
      this.words = this.words.filter((w) => now - w.at < 1.5);
      for (const w of this.words) {
        const p = find(w.spot), k = Math.max(0, now - w.at), s = Math.min(1, k / 0.1) * (1 + 0.25 * Math.exp(-k * 9) * Math.sin(k * 40)), a = Math.min(1, (1.5 - k) / 0.25); g.save(); g.translate(p.x, p.y); g.rotate(w.turn); g.scale(s, s); g.globalAlpha = a;
        const n = 15, r = w.size * 2; g.beginPath(); for (let i = 0; i < n * 2; i++) { const q = (i / (n * 2)) * 6.2832, d = i % 2 ? r * 0.66 : r * (0.92 + 0.3 * chance(i + w.at)); g.lineTo(Math.cos(q) * d * 1.3, Math.sin(q) * d * 0.8); } g.closePath();
        g.fillStyle = '#12121c'; g.save(); g.translate(7 * u, 8 * u); g.fill(); g.restore(); g.fillStyle = w.colour; g.fill(); g.lineJoin = 'round'; g.strokeStyle = '#12121c'; g.lineWidth = 6 * u; g.stroke();
        g.font = `${w.size * 0.95}px "Archivo Black", Impact, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = w.size * 0.24; g.strokeText(w.text, 0, 0, r * 2); g.fillStyle = '#fff'; g.fillText(w.text, 0, 0, r * 2); g.restore();
      }
    }
    // Flames start faint, so the hand stays in view, and go from yellow over orange to dark red while they rise and shrink.
    if (flow && (mode === 'fire' || mode === 'magic') && flow.step(W, H, { dt, time: now, fire: mode === 'fire', rise: mode === 'fire' ? 1 : 0.35 })) { g.save(); g.imageSmoothingQuality = 'high'; if (mode === 'magic') g.globalCompositeOperation = 'lighter'; g.drawImage(flow.canvas, 0, 0, W, H); g.restore(); }
    if (this.flames.length > 900) this.flames.splice(0, this.flames.length - 900);
    this.flames = this.flames.filter((f) => (f.life -= dt) > 0); g.save(); g.globalCompositeOperation = 'lighter';
    for (const f of this.flames) {
      // Glowing specks leave a short streak, slow down and drift.
      if (f.ember) { const k = Math.min(1, f.life / 0.5), x = f.x, y = f.y; f.vx = f.vx * (1 - 1.9 * dt) + Math.sin(now * 7 + f.r * 40) * 160 * u * dt; f.vy = f.vy * (1 - 1.9 * dt) - 60 * u * dt; f.x += f.vx * dt; f.y += f.vy * dt; g.globalAlpha = k; g.strokeStyle = k > 0.6 ? '#ffd98a' : '#ff7a1f'; g.lineWidth = f.r; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - f.vx * 0.012, y - f.vy * 0.012); g.lineTo(f.x, f.y); g.stroke(); continue; }
      f.x += f.vx * dt + (f.fire ? Math.sin(now * 9 + f.y * 0.03) * 30 * u * dt : 0); f.y += f.vy * dt; const k = f.life / f.full; drawOrb(g, f.x, f.y, f.r * (f.fire ? 0.55 + 1.15 * k : 2.4), f.fire ? (k > 0.72 ? '#ffe484' : k > 0.42 ? '#ff8a1f' : '#d62a0c') : f.colour, f.fire ? 0.42 * Math.min(1, (1 - k) * 4 + 0.1) * Math.min(1, k * 2.2) : k);
    }
    g.restore();
  }
}

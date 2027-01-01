// The moving things drawn over the live picture: light between fingers, sparks, drawings and what goes on faces.
import { TIPS, palmOf, palmSize, middle } from './lib/hands.js';

export const PALETTES = { neon: ['#ff4fa3', '#3fd8ff', '#ffc845', '#8dff6a', '#b58cff'], gold: ['#ffd76a', '#ffb52e', '#fff0b8', '#e8932a', '#ffe08f'], ice: ['#8fe9ff', '#4fb4ff', '#d8f6ff', '#6f8bff', '#b7e0ff'], fire: ['#ff5a1f', '#ffb02e', '#ff2e4d', '#ffe06a', '#ff7f3f'], white: ['#ffffff', '#fff3dd', '#e6f1ff', '#ffffff', '#fdf6ff'] };
let thick = 1, glow = 1;
export const glowLine = (g, points, colour, width) => {
  if (points.length < 2) return;
  width *= thick;
  g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = colour; g.beginPath();
  points.forEach((p, i) => { const q = points[i + 1]; if (!i) g.moveTo(p.x, p.y); else if (q) g.quadraticCurveTo(p.x, p.y, (p.x + q.x) / 2, (p.y + q.y) / 2); else g.lineTo(p.x, p.y); });
  const passes = glow > 0.02 ? [[8, 0.09 * glow], [3.2, 0.28 * glow], [1.35, 0.92]] : [[1.35, 0.92]];
  for (const [k, a] of passes) { g.globalAlpha = Math.min(1, a); g.lineWidth = width * k; g.stroke(); }
  g.globalAlpha = 0.85; g.strokeStyle = '#fff'; g.lineWidth = width * 0.42; g.stroke(); g.restore();
};
const gap = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const orbs = new Map();
// A soft round light, painted once for each colour.
const fullHex = (c) => (c.length === 4 && c[0] === '#' ? `#${c[1]}${c[1]}${c[2]}${c[2]}${c[3]}${c[3]}` : c);
const orb = (colour) => { const hex = fullHex(colour); if (!orbs.has(hex)) { const c = Object.assign(document.createElement('canvas'), { width: 128, height: 128 }), g = c.getContext('2d'), f = g.createRadialGradient(64, 64, 0, 64, 64, 64); f.addColorStop(0, '#fff'); f.addColorStop(0.16, hex); f.addColorStop(0.42, `${hex}66`); f.addColorStop(1, `${hex}00`); g.fillStyle = f; g.fillRect(0, 0, 128, 128); if (orbs.size > 80) orbs.clear(); orbs.set(hex, c); } return orbs.get(hex); };
export const drawOrb = (g, x, y, r, colour, alpha = 1) => { g.globalAlpha = Math.min(1, Math.max(0, alpha)); g.drawImage(orb(colour), x - r, y - r, r * 2, r * 2); };
export const light = (g, x, y, r, colour, alpha = 1) => { g.save(); g.globalCompositeOperation = 'lighter'; drawOrb(g, x, y, r, colour, alpha); g.restore(); };
const BONES = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [5, 9, 10, 11, 12], [9, 13, 14, 15, 16], [13, 17, 18, 19, 20], [0, 17]];
const SCALE = [220, 261.6, 293.7, 329.6, 440, 523.3, 587.3, 659.3];
const NOTE_NAMES = ['A3', 'C4', 'D4', 'E4', 'A4', 'C5', 'D5', 'E5'];

export class Effects {
  constructor() { this.bits = []; this.ink = []; this.pens = new Map(); this.was = new Map(); this.lastPos = new Map(); this.rings = []; this.echoes = []; this.down = new Set(); this.trails = []; }
  set({ thickness = 1, glowing = 1 }) { thick = thickness; glow = glowing; }
  spark(x, y, vx, vy, colour, life = 1, size = 1, kind = 'dot', text = null) { if (this.bits.length < 1100) this.bits.push({ x, y, vx, vy, colour, life, full: life, size, kind, text, spin: Math.random() * 6 }); }

  // The frame of the time window: a neon tube with bright corners.
  edge(g, p, { u, colours, pulse, time }) {
    p.forEach((q, i) => glowLine(g, [q, p[(i + 1) % 4]], colours[i % colours.length], (1.7 + 1.3 * pulse) * u));
    p.forEach((q, i) => { const n = p[(i + 1) % 4], k = (time * 0.6 + i * 0.25) % 1; light(g, q.x, q.y, (24 + 18 * pulse) * u, colours[i % colours.length], glow); light(g, q.x + (n.x - q.x) * k, q.y + (n.y - q.y) * k, 18 * u, colours[(i + 1) % colours.length], glow); });
  }
  // Threads of light from each fingertip to the same one on the other hand. They shake with the music.
  strings(g, [a, b], { u, time, pulse, colours }) {
    TIPS.forEach((t, i) => {
      const p = a[t], q = b[t], dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1, shake = (0.6 + 3.2 * pulse) * u * Math.min(3, d / (60 * u));
      const line = Array.from({ length: 25 }, (_, k) => { const s = k / 24, w = Math.sin(s * Math.PI) * shake * Math.sin(s * (9 + i * 3) + time * (13 + i * 2)); return { x: p.x + dx * s - (dy / d) * w, y: p.y + dy * s + (dx / d) * w }; });
      glowLine(g, line, colours[i % colours.length], 1.5 * u);
      for (const [v, s] of [[p, 0], [q, 1]]) light(g, v.x, v.y, (15 + 12 * pulse) * u * Math.sqrt(thick), colours[(i + s) % colours.length], 0.8 * glow);
      const bead = line[Math.floor(((time * 0.9 + i * 0.21) % 1) * 24)]; light(g, bead.x, bead.y, 17 * u, colours[(i + 2) % colours.length], glow); // a bead of light runs along each one
    });
  }
  // One hand alone gets threads between its own fingertips.
  web(g, hand, { u, colours }) { for (let i = 0; i < 4; i++) glowLine(g, [hand[TIPS[i]], hand[TIPS[i + 1]]], colours[i % colours.length], 1.2 * u); }

  // A ball of energy held between two hands. Pull them apart to make it grow. One open hand holds a small one.
  ball(g, hands, shapes, { u, time, pulse, colours, dt, amount }, lights = null) {
    const two = hands.length === 2, spots = two ? [middle(palmOf(hands[0]), palmOf(hands[1]))] : hands.filter((_, i) => shapes[i] === 'open').map((h) => { const c = palmOf(h); return { x: c.x, y: c.y - palmSize(h) * 1.5 }; });
    for (const c of spots) {
      const r = (two ? Math.max(26 * u, Math.min(190 * u, (gap(palmOf(hands[0]), palmOf(hands[1])) - palmSize(hands[0])) * 0.36)) : palmSize(hands[0]) * 0.55) * (1 + 0.13 * pulse);
      if (lights) lights.push({ x: c.x, y: c.y, r: r * 5.5, colour: colours[0], power: 0.65 + 0.25 * pulse });
      light(g, c.x, c.y, r * 2.5, colours[0], 0.42 * glow);
      light(g, c.x, c.y, r * 1.25, colours[1], 0.55);
      light(g, c.x, c.y, r * 0.52, '#ffffff', 0.85);
      for (let k = 0; k < 5; k++) { // plasma rings turning in 3D around the core
        const tilt = k * 1.256 + time * (0.75 + k * 0.15), flat = Math.abs(Math.sin(time * (0.95 + k * 0.22) + k * 2)) * 0.82 + 0.12, s = Math.sin(tilt), q = Math.cos(tilt);
        glowLine(g, Array.from({ length: 33 }, (_, i) => { const a = (i / 32) * 6.2832, w = r * (0.92 + 0.08 * Math.sin(a * 6 + time * 10 + k)); const x = Math.cos(a) * w, y = Math.sin(a) * w * flat; return { x: c.x + x * q - y * s, y: c.y + x * s + y * q }; }), colours[k % colours.length], (k === 4 ? 0.38 : 0.58) * u);
      }
      // Plasma arcs to each fingertip.
      if (two) for (const h of hands) for (const t of TIPS) { const p = h[t], d = gap(p, c); glowLine(g, Array.from({ length: 8 }, (_, i) => { const s = i / 7, j = i && i < 7 ? d * 0.07 * (Math.random() - 0.5) * 2 : 0; return { x: p.x + (c.x - p.x) * s + j, y: p.y + (c.y - p.y) * s - j }; }), colours[t % colours.length], 0.65 * u); }
      if (Math.random() < dt * 45 * amount) { const a = Math.random() * 6.283; this.spark(c.x + Math.cos(a) * r, c.y + Math.sin(a) * r, Math.cos(a) * 145 * u, Math.sin(a) * 145 * u, colours[Math.floor(Math.random() * colours.length)], 0.82); }
    }
  }

  // Touching the thumb with each finger plays a note: four on each hand.
  touch(g, hands, { u, colours, time }, play) {
    const down = new Set(), W = g.canvas.width;
    hands.forEach((h) => {
      const right = hands.length === 2 ? palmOf(h).x > palmOf(hands.find((o) => o !== h)).x : palmOf(h).x > W / 2;
      TIPS.slice(1).forEach((t, i) => {
        const id = (right ? 4 : 0) + i, near = gap(h[4], h[t]) / palmSize(h), c = colours[id % colours.length], on = near < (this.down.has(id) ? 0.48 : 0.36);
        light(g, h[t].x, h[t].y, (on ? 42 : 22) * u, c, on ? 1 : 0.85);
        if (near < 1.2) glowLine(g, [h[4], h[t]], c, (on ? 2.4 : 0.75) * u * (1.25 - near));
        g.save(); g.font = `600 ${Math.round((on ? 15 : 12) * u)}px sans-serif`; g.textAlign = 'center'; g.textBaseline = 'bottom'; g.fillStyle = on ? '#fff' : c; g.globalAlpha = on ? 0.95 : 0.75; g.fillText(NOTE_NAMES[id], h[t].x, h[t].y - (on ? 18 : 13) * u); g.restore();
        if (on) { down.add(id); if (!this.down.has(id)) { const m = middle(h[4], h[t]); this.rings.push({ ...m, age: 0, colour: c }); this.spark(h[t].x, h[t].y, (Math.random() - 0.5) * 40 * u, -170 * u, c, 1.5, 1.25, 'note'); play(SCALE[id]); } }
      });
      light(g, h[4].x, h[4].y, 26 * u, '#ffffff', 0.75 + 0.2 * Math.sin(time * 5));
    });
    this.down = down;
  }

  // What the computer sees: boxes and numbers on every joint, joined by lines, as in a tracking monitor.
  scan(g, hands, face, { u, colours, pulse, time, amount }) {
    const spots = hands.flatMap((h) => [...TIPS, 0].map((t) => h[t])); if (face) spots.push(...[33, 263, 1, 61, 291, 10, 152].map((i) => face[i]));
    g.save(); g.lineWidth = 1.3 * u * thick; g.font = `${17 * u}px VT323, monospace`; g.textBaseline = 'bottom';
    const reach = 210 * u * Math.sqrt(amount);
    spots.forEach((p, i) => { for (const q of spots.slice(i + 1)) { const d = gap(p, q); if (d < reach) { g.globalAlpha = (1 - d / reach) * 0.75; g.strokeStyle = colours[i % colours.length]; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke(); } } });
    g.globalAlpha = 1;
    spots.forEach((p, i) => { const s = (13 + 7 * Math.sin(i * 2.1) + 7 * pulse) * u, c = colours[i % colours.length]; g.strokeStyle = c; g.strokeRect(p.x - s, p.y - s, s * 2, s * 2); g.fillStyle = '#fff'; g.fillRect(p.x - 1.5 * u, p.y - 1.5 * u, 3 * u, 3 * u); g.fillStyle = c; g.fillText(`${Math.round(p.x)} ${Math.round(p.y)}`, p.x - s, p.y - s - 2 * u); });
    for (const h of hands) for (const line of BONES) { g.strokeStyle = '#fff'; g.globalAlpha = 0.55; g.beginPath(); line.forEach((k, i) => (i ? g.lineTo(h[k].x, h[k].y) : g.moveTo(h[k].x, h[k].y))); g.stroke(); }
    if (face) { const xs = face.map((p) => p.x), ys = face.map((p) => p.y), x = Math.min(...xs) - 12 * u, y = Math.min(...ys) - 12 * u, w = Math.max(...xs) - x + 12 * u, h = Math.max(...ys) - y + 12 * u, L = w * 0.18; g.globalAlpha = 1; g.strokeStyle = colours[1]; g.lineWidth = 2.4 * u * thick; g.beginPath(); for (const [a, b, i, j] of [[x, y, 1, 1], [x + w, y, -1, 1], [x, y + h, 1, -1], [x + w, y + h, -1, -1]]) { g.moveTo(a + i * L, b); g.lineTo(a, b); g.lineTo(a, b + j * L); } g.stroke(); const sweep = y + h * (0.5 + 0.5 * Math.sin(time * 1.7)); g.globalAlpha = 0.5; g.beginPath(); g.moveTo(x, sweep); g.lineTo(x + w, sweep); g.stroke(); }
    g.restore();
  }

  // Coloured shadows of where you just were, like long exposure on a dance floor. Takes one picture for each look.
  remember(picture, mask, colours) {
    const w = Math.round(picture.width / 2), h = Math.round(picture.height / 2);
    const c = this.echoes.length > 11 ? this.echoes.shift() : document.createElement('canvas');
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const g = c.getContext('2d');
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, w, h);
    g.drawImage(mask, 0, 0, w, h); g.globalCompositeOperation = 'source-in'; g.drawImage(picture, 0, 0, w, h);
    g.globalCompositeOperation = 'source-atop'; g.globalAlpha = 0.72; g.fillStyle = colours[(this.turn = (this.turn || 0) + 1) % colours.length]; g.fillRect(0, 0, w, h);
    this.echoes.push(c);
  }
  trail(g, { pulse, amount }) {
    if (this.echoes.length < 3) return;
    const now = this.echoes.at(-1), all = this.all ||= document.createElement('canvas'), a = all.getContext('2d');
    if (all.width !== now.width || all.height !== now.height) { all.width = now.width; all.height = now.height; }
    a.globalCompositeOperation = 'source-over'; a.globalAlpha = 1; a.clearRect(0, 0, all.width, all.height);
    a.globalCompositeOperation = 'lighter'; const list = this.echoes.slice(0, -1);
    list.forEach((e, i) => { const k = (i + 1) / list.length; a.globalAlpha = Math.min(0.95, k * k * (0.48 + 0.35 * pulse) * amount); a.drawImage(e, 0, 0); });
    a.globalCompositeOperation = 'destination-out'; a.globalAlpha = 1; a.drawImage(now, 0, 0); // never on top of you
    g.save(); g.globalCompositeOperation = 'screen'; g.drawImage(all, 0, 0, g.canvas.width, g.canvas.height); g.restore();
  }

  sparks(hands, shapes, { u, colours, pulse, dt, amount = 1, fresh = true }, g = null) {
    if (!(this.was instanceof Map)) this.was = new Map(Array.isArray(this.was) ? this.was.map((v, i) => [i, v]) : []);
    if (!(this.lastPos instanceof Map)) this.lastPos = new Map();
    const alive = new Set();
    hands.forEach((h, i) => {
      const key = h.id ?? i; alive.add(key);
      const c = palmOf(h), r = palmSize(h), was = this.was.get(key), prev = this.lastPos.get(key);
      let vx = prev?.vx || 0, vy = prev?.vy || 0;
      if (fresh) {
        const span = prev ? Math.max(0.016, dt) : 0;
        vx = prev && span ? Math.max(-600 * u, Math.min(600 * u, (c.x - prev.x) / span)) : 0;
        vy = prev && span ? Math.max(-600 * u, Math.min(600 * u, (c.y - prev.y) / span)) : 0;
        this.lastPos.set(key, { x: c.x, y: c.y, vx, vy });
      }
      const speed = Math.hypot(vx, vy) / (u || 1);
      const pick = () => colours[Math.floor(Math.random() * colours.length)];
      if (shapes[i] === 'open' || (shapes[i] !== 'fist' && speed > 220)) {
        const boost = 1 + Math.min(2.2, speed / 260);
        for (const t of TIPS) {
          if (g && shapes[i] === 'open') light(g, h[t].x, h[t].y, (16 + 10 * pulse) * u, colours[t % colours.length], 0.75 * glow);
          if (Math.random() < dt * 42 * amount * boost) this.spark(h[t].x, h[t].y, vx * 0.28 + (Math.random() - 0.5) * 90 * u, vy * 0.28 + (-100 - Math.random() * 140) * u, pick(), 0.95, (1 + pulse * 0.8), Math.random() < 0.35 ? 'star' : 'dot');
        }
        // Opening a fist throws everything out with a bright shockwave ring.
        if (was === 'fist' && shapes[i] === 'open') {
          this.rings.push({ x: c.x, y: c.y, age: 0, colour: pick() });
          for (let k = 0; k < 105 * amount; k++) { const a = Math.random() * 6.283, v = (180 + Math.random() * 520) * u; this.spark(c.x, c.y, Math.cos(a) * v + vx * 0.25, Math.sin(a) * v - 90 * u + vy * 0.25, pick(), 1.45, 1.65, ['dot', 'star', 'paper'][k % 3]); }
        }
      } else if (shapes[i] === 'fist') {
        if (g) light(g, c.x, c.y, r * (1.2 + 0.25 * pulse), colours[i % colours.length], 0.55 * glow);
        if (Math.random() < dt * 75 * amount) {
          const a = Math.random() * 6.283, d = r * 2.1; this.spark(c.x + Math.cos(a) * d, c.y + Math.sin(a) * d, -Math.cos(a) * d * 2.6, -Math.sin(a) * d * 2.6, pick(), 0.42, 1.1, 'dot');
        }
      }
      if (shapes[i] !== 'other') this.was.set(key, shapes[i]);
    });
    for (const k of this.was.keys()) if (!alive.has(k)) this.was.delete(k);
    for (const k of this.lastPos.keys()) if (!alive.has(k)) this.lastPos.delete(k);
  }

  // Show glowing pen tips when pointing/pinching so air-drawing feels accurate.
  cursor(g, hands, shapes, { u, colours, pulse }) {
    hands.forEach((h, i) => {
      if (shapes[i] !== 'point' && shapes[i] !== 'pinch') return;
      const p = shapes[i] === 'pinch' ? middle(h[4], h[8]) : h[8], c = colours[this.ink.length % colours.length];
      light(g, p.x, p.y, (18 + 8 * pulse) * u, c, 0.9);
      g.save(); g.fillStyle = '#fff'; g.beginPath(); g.arc(p.x, p.y, 4 * u * thick, 0, 7); g.fill(); g.restore();
    });
  }

  // A pointing finger or a pinch draws. A fist wipes it all away.
  draw(hands, shapes, { u, colours, time }) {
    const drawing = new Set(), gap = Math.min(0.6, Math.max(0.01, time - (this.drew ?? time))), reach = (130 + 1600 * gap) * u; this.drew = time;
    hands.forEach((h, i) => {
      const key = h.id ?? i;
      if (shapes[i] === 'fist') { this.ink = []; this.pens.clear(); return; }
      if (shapes[i] !== 'point' && shapes[i] !== 'pinch') { this.pens.delete(key); return; }
      const p = shapes[i] === 'pinch' ? middle(h[4], h[8]) : h[8];
      const away = (l) => Math.hypot(l.points.at(-1).x - p.x, l.points.at(-1).y - p.y);
      let line = this.pens.get(key);
      if (line && (!line.points.length || away(line) >= reach || drawing.has(line))) line = null;
      if (!line && h.id == null) line = [...this.pens.values()].filter((l) => !drawing.has(l) && l.points.length > 0 && away(l) < reach).sort((a, b) => away(a) - away(b))[0];
      if (!line) { line = { points: [], colour: colours[this.ink.length % colours.length] }; this.ink.push(line); if (this.ink.length > 60) this.ink.shift(); }
      const last = line.points.at(-1);
      if (!last || Math.hypot(p.x - last.x, p.y - last.y) > 1.5 * u) line.points.push({ x: p.x, y: p.y });
      if (line.points.length > 600) line.points.shift();
      drawing.add(line);
      line.seen = time;
      this.pens.set(key, line);
    });
    for (const [k, l] of this.pens) if (!drawing.has(l) && time - l.seen >= 0.35) this.pens.delete(k);
  }

  // Drawings, sparks and notes move every picture, even between two looks at the hands.
  move(g, { u, dt, pulse, time, fade }) {
    if (fade) {
      this.ink = this.ink.filter((l) => { if (time - l.seen > fade) l.points.splice(0, Math.ceil(l.points.length * dt * 3) + 1); return l.points.length > 1 || time - l.seen < 0.3; });
      for (const [k, l] of this.pens) if (!l.points.length || !this.ink.includes(l)) this.pens.delete(k);
    }
    this.rings = this.rings.filter((r) => (r.age += dt) < 0.7);
    for (const r of this.rings) { const k = r.age / 0.7; g.save(); g.globalCompositeOperation = 'lighter'; g.globalAlpha = 1 - k; g.strokeStyle = r.colour; g.lineWidth = 6 * u * (1 - k) * thick; g.beginPath(); g.arc(r.x, r.y, (18 + 120 * Math.sqrt(k)) * u, 0, 7); g.stroke(); g.restore(); light(g, r.x, r.y, (60 * (1 - k) + 10) * u, r.colour, 1 - k); }
    for (const l of this.ink) if (l.points.length > 1) glowLine(g, l.points, l.colour, (2.1 + pulse) * u);
    g.save(); g.globalCompositeOperation = 'lighter';
    this.bits = this.bits.filter((b) => (b.life -= dt) > 0);
    for (const b of this.bits) {
      b.x += b.vx * dt; b.y += b.vy * dt; b.vx *= 1 - 1.2 * dt; b.vy += (b.kind === 'note' || b.kind === 'heart' ? -20 : 190) * u * dt; b.spin += dt * 5;
      const a = Math.min(1, (b.life / b.full) * 1.6), r = 3.4 * u * b.size; g.fillStyle = b.colour; g.globalAlpha = a;
      if (b.kind === 'dot') {
        const spd = Math.hypot(b.vx, b.vy);
        if (spd > 130 * u) {
          g.lineCap = 'round'; g.strokeStyle = b.colour; g.lineWidth = r * 1.1;
          g.beginPath(); g.moveTo(b.x - b.vx * 0.026, b.y - b.vy * 0.026); g.lineTo(b.x, b.y); g.stroke();
          g.strokeStyle = '#fff'; g.lineWidth = r * 0.45; g.stroke();
        }
        g.drawImage(orb(b.colour), b.x - r * 3.6, b.y - r * 3.6, r * 7.2, r * 7.2);
      }
      else if (b.kind === 'note' || b.kind === 'heart') { g.drawImage(orb(b.colour), b.x - r * 5, b.y - r * 5, r * 10, r * 10); g.globalCompositeOperation = 'source-over'; g.font = `${r * 8}px sans-serif`; g.textAlign = 'center'; g.fillText(b.text || '\u266B\uFE0E', b.x + Math.sin(b.spin) * 5 * u, b.y); g.globalCompositeOperation = 'lighter'; }
      else { g.save(); g.translate(b.x, b.y); g.rotate(b.spin); if (b.kind === 'paper') g.fillRect(-r * 1.5, -r * 0.8, r * 3, r * 1.6 * Math.abs(Math.cos(b.spin))); else { g.beginPath(); for (let k = 0; k < 8; k++) { const q = k % 2 ? r * 0.6 : r * 2.4; g.lineTo(Math.cos(k * 0.785) * q, Math.sin(k * 0.785) * q); } g.closePath(); g.fill(); } g.restore(); }
    }
    g.restore();
  }

  // Notes fly out of an open mouth.
  sing(face, { u, dt, colours, mouth = 'notes' }) {
    if (mouth === 'none') return;
    const open = Math.hypot(face[13].x - face[14].x, face[13].y - face[14].y) / (Math.hypot(face[78].x - face[308].x, face[78].y - face[308].y) || 1);
    this.next = (this.next || 0) - dt;
    if (open < 0.34 || this.next > 0) return;
    this.next = 0.16; const m = middle(face[13], face[14]);
    this.spark(m.x, m.y, (Math.random() - 0.5) * 240 * u, (-140 - Math.random() * 120) * u, colours[Math.floor(Math.random() * colours.length)], 1.7, 1.1, { hearts: 'heart', fire: 'star' }[mouth] || 'note', mouth === 'hearts' ? '\u2665\uFE0E' : null);
    if (mouth === 'fire') { this.next = 0.03; }
  }

  // Every point the tracker sees on the face, with the eyes, brows, irises and lips picked out.
  mesh(g, face, { u, colours, pulse, facePower: k = 0.8 }) {
    if (!this.net) return;
    u *= Math.min(1.6, Math.hypot(face[234].x - face[454].x, face[234].y - face[454].y) / (300 * u)); // finer lines on a smaller face
    const stroke = (list, colour, width, alpha) => { g.strokeStyle = colour; g.lineWidth = width * u; g.globalAlpha = alpha; g.beginPath(); for (const [a, b] of list) if (face[a] && face[b]) { g.moveTo(face[a].x, face[a].y); g.lineTo(face[b].x, face[b].y); } g.stroke(); };
    g.save(); g.lineCap = 'round'; g.globalCompositeOperation = 'lighter';
    stroke(this.net.TESSELATION, colours[0], 0.6, (0.16 + 0.3 * pulse) * k * 1.3);
    for (const [n, c] of [['FACE_OVAL', 0], ['LEFT_EYE', 1], ['RIGHT_EYE', 1], ['LEFT_EYEBROW', 2], ['RIGHT_EYEBROW', 2], ['LIPS', 3]]) {
      stroke(this.net[n], colours[c % colours.length], 4.2, k * 0.25);
      stroke(this.net[n], colours[c % colours.length], 1.7, k);
    }
    if (face.length > 468) for (const c of [468, 473]) { const r = Math.hypot(face[c].x - face[c + 1].x, face[c].y - face[c + 1].y); g.strokeStyle = '#fff'; g.beginPath(); g.arc(face[c].x, face[c].y, r, 0, 7); g.stroke(); }
    g.restore();
  }

  // The face covered in little 3D-lit disco-ball mirrors, batched into 6 fill passes instead of 850+ individual draws.
  mirror(g, face, { colours, pulse, time, facePower: k }) {
    if (!this.net) return;
    const T = this.net.TESSELATION; g.save();
    const l1x = Math.cos(time * 1.4), l1y = Math.sin(time * 0.9) * 0.6, l1z = 0.7;
    const l2x = -Math.sin(time * 1.1), l2y = -0.5, l2z = 0.7;
    const buckets = [
      { fill: '#5c6377', alpha: 0.45 * k, tris: [] },
      { fill: '#8892aa', alpha: 0.62 * k, tris: [] },
      { fill: colours[0], alpha: 0.68 * k, tris: [] },
      { fill: colours[1 % colours.length], alpha: 0.72 * k, tris: [] },
      { fill: colours[2 % colours.length], alpha: 0.74 * k, tris: [] },
      { fill: '#ffffff', alpha: 0.96 * k, tris: [] },
    ];
    for (let i = 0; i + 2 < T.length; i += 3) {
      const ia = T[i][0], ib = T[i][1];
      const ic = T[i + 1][0] !== ia && T[i + 1][0] !== ib ? T[i + 1][0]
        : T[i + 1][1] !== ia && T[i + 1][1] !== ib ? T[i + 1][1]
        : T[i + 2][0] !== ia && T[i + 2][0] !== ib ? T[i + 2][0] : T[i + 2][1];
      if (ic === ia || ic === ib) continue;
      const a = face[ia], b = face[ib], c = face[ic]; if (!a || !b || !c) continue;
      const ux = b.x - a.x, uy = b.y - a.y, uz = ((b.z || 0) - (a.z || 0)) * 180, vx = c.x - a.x, vy = c.y - a.y, vz = ((c.z || 0) - (a.z || 0)) * 180;
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, n = Math.hypot(nx, ny, nz) || 1;
      const d1 = Math.max(0, (nx * l1x + ny * l1y + Math.abs(nz) * l1z) / n), d2 = Math.max(0, (nx * l2x + ny * l2y + Math.abs(nz) * l2z) / n);
      const spec = Math.max(d1 ** 5, d2 ** 5);
      const idx = spec > 0.76 - 0.14 * pulse ? 5 : d1 > d2 && d1 > 0.48 ? 2 + (i % 2) : d2 > 0.45 ? 4 : Math.max(d1, d2) > 0.3 ? 1 : 0;
      buckets[idx].tris.push(a, b, c);
    }
    for (const { fill, alpha, tris } of buckets) {
      if (!tris.length) continue;
      g.globalAlpha = alpha; g.fillStyle = fill; g.beginPath();
      for (let j = 0; j < tris.length; j += 3) { g.moveTo(tris[j].x, tris[j].y); g.lineTo(tris[j + 1].x, tris[j + 1].y); g.lineTo(tris[j + 2].x, tris[j + 2].y); g.closePath(); }
      g.fill();
    }
    this.features(g, face, '#ffffff', 1.0, k * 0.85); g.restore();
  }
  features(g, face, colour, width, alpha) {
    if (!this.net) return;
    const s = Math.hypot(face[234].x - face[454].x, face[234].y - face[454].y) / 300; g.save(); g.globalAlpha = alpha; g.strokeStyle = colour; g.lineWidth = width * 1.8 * s; g.lineCap = 'round'; g.beginPath();
    for (const n of ['LEFT_EYE', 'RIGHT_EYE', 'LEFT_EYEBROW', 'RIGHT_EYEBROW', 'LIPS']) for (const [a, b] of this.net[n]) if (face[a] && face[b]) { g.moveTo(face[a].x, face[a].y); g.lineTo(face[b].x, face[b].y); } g.stroke(); g.restore();
  }
  // Lips, eyes and brows as neon tubes, with stripes on the cheeks.
  neon(g, face, { colours, pulse, facePower: k }) {
    const s = Math.hypot(face[234].x - face[454].x, face[234].y - face[454].y) / 300, tube = (list, c, w) => glowLine(g, list.map((i) => face[i]), c, w * s * (0.7 + 0.6 * k) * (1 + 0.3 * pulse) / Math.sqrt(thick));
    g.save(); const [a, b, c, d] = colours;
    for (const l of [[61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291], [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291]]) tube(l, a, 1.7);
    for (const l of [[70, 63, 105, 66, 107], [336, 296, 334, 293, 300]]) tube(l, b, 1.9);
    for (const l of [[33, 161, 160, 159, 158, 157, 133, 153, 145, 163, 33], [263, 388, 387, 386, 385, 384, 362, 380, 374, 390, 263]]) tube(l, c, 1.1);
    for (const l of [[116, 50, 36], [123, 187, 205], [345, 280, 266], [352, 411, 425]]) tube(l, d, 1.7);
    tube([10, 151, 9, 8], a, 1.2); g.restore();
  }
  // Specks that stay on the skin and twinkle.
  glitter(g, face, { colours, time, pulse, facePower: k }) {
    const s = Math.hypot(face[234].x - face[454].x, face[234].y - face[454].y) / 300, zones = [116, 117, 118, 119, 50, 101, 36, 205, 187, 123, 111, 31, 345, 346, 347, 348, 280, 330, 266, 425, 411, 352, 340, 261, 156, 70, 46, 383, 300, 276];
    g.save();
    zones.forEach((z, i) => { for (let j = 0; j < 3; j++) { const p = face[z], a = i * 2.4 + j * 2.1, r = (4 + 8 * ((i * 7 + j * 5) % 9) / 9) * s, x = p.x + Math.cos(a) * r, y = p.y + Math.sin(a) * r, t = 0.5 + 0.5 * Math.sin(time * (2 + (i % 5)) + i * 3 + j * 2), z2 = (1.6 + 3.4 * t * t + 2 * pulse * (j === 0)) * s; g.globalAlpha = (0.35 + 0.65 * t) * k; g.fillStyle = t > 0.8 ? '#fff' : colours[(i + j) % colours.length]; g.beginPath(); for (let q = 0; q < 8; q++) { const w = q % 2 ? z2 * 0.35 : z2 * 1.3; g.lineTo(x + Math.cos(q * 0.785) * w, y + Math.sin(q * 0.785) * w); } g.fill(); if (t > 0.9) light(g, x, y, 11 * s, '#ffffff', 0.7 * k); } });
    g.restore();
  }

  clear() { this.bits = []; this.rings = []; this.echoes = []; this.down.clear(); this.ink = []; this.pens.clear(); this.was.clear(); this.lastPos.clear(); this.drew = null; }
}

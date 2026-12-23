// The moving things drawn over the live picture: light between fingers, sparks, drawings and what goes on faces.
import { TIPS, palmOf, palmSize, middle } from './lib/hands.js';

const glowLine = (g, points, colour, width) => {
  g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = g.lineJoin = 'round'; g.strokeStyle = colour;
  const path = () => { g.beginPath(); points.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); };
  for (const [k, a] of [[6, 0.12], [3, 0.25], [1.3, 0.9]]) { g.globalAlpha = a; g.lineWidth = width * k; path(); g.stroke(); }
  g.globalAlpha = 0.95; g.strokeStyle = '#fff'; g.lineWidth = width * 0.5; path(); g.stroke(); g.restore();
};

export class Effects {
  constructor() { this.bits = []; this.ink = []; this.pens = new Map(); this.was = []; }
  spark(x, y, vx, vy, colour, life = 1, size = 1, kind = 'dot') { if (this.bits.length < 700) this.bits.push({ x, y, vx, vy, colour, life, full: life, size, kind, spin: Math.random() * 6 }); }

  // Threads of light from each fingertip to the same one on the other hand. They shake with the music.
  strings(g, [a, b], { u, time, pulse, colours }) {
    TIPS.forEach((t, i) => {
      const p = a[t], q = b[t], dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1, shake = (0.6 + 3.2 * pulse) * u * Math.min(3, d / (60 * u));
      const line = Array.from({ length: 25 }, (_, k) => { const s = k / 24, w = Math.sin(s * Math.PI) * shake * Math.sin(s * (9 + i * 3) + time * (13 + i * 2)); return { x: p.x + dx * s - (dy / d) * w, y: p.y + dy * s + (dx / d) * w }; });
      glowLine(g, line, colours[i % colours.length], 1.5 * u);
    });
  }
  // One hand alone gets threads between its own fingertips.
  web(g, hand, { u, colours }) { for (let i = 0; i < 4; i++) glowLine(g, [hand[TIPS[i]], hand[TIPS[i + 1]]], colours[i % colours.length], 1.2 * u); }

  sparks(hands, shapes, { u, colours, pulse, dt }) {
    hands.forEach((h, i) => {
      const c = palmOf(h), r = palmSize(h), was = this.was[i];
      const pick = () => colours[Math.floor(Math.random() * colours.length)];
      if (shapes[i] === 'open') {
        for (const t of TIPS) if (Math.random() < dt * 34) this.spark(h[t].x, h[t].y, (Math.random() - 0.5) * 60 * u, (-90 - Math.random() * 120) * u, pick(), 0.9, 1 + pulse, Math.random() < 0.3 ? 'star' : 'dot');
        // Opening a fist throws everything out.
        if (was === 'fist') for (let k = 0; k < 90; k++) { const a = Math.random() * 6.283, v = (160 + Math.random() * 480) * u; this.spark(c.x, c.y, Math.cos(a) * v, Math.sin(a) * v - 80 * u, pick(), 1.4, 1.6, ['dot', 'star', 'paper'][k % 3]); }
      } else if (shapes[i] === 'fist' && Math.random() < dt * 60) {
        const a = Math.random() * 6.283, d = r * 1.9; this.spark(c.x + Math.cos(a) * d, c.y + Math.sin(a) * d, -Math.cos(a) * d * 2.4, -Math.sin(a) * d * 2.4, pick(), 0.4, 1, 'dot');
      }
      if (shapes[i] !== 'other') this.was[i] = shapes[i];
    });
  }

  // A pointing finger or a pinch draws. A fist wipes it all away.
  draw(hands, shapes, { u, colours, time }) {
    const drawing = new Set();
    hands.forEach((h, i) => {
      if (shapes[i] === 'fist') { this.ink = []; this.pens.clear(); return; }
      if (shapes[i] !== 'point' && shapes[i] !== 'pinch') return;
      const p = shapes[i] === 'pinch' ? middle(h[4], h[8]) : h[8];
      // The same hand can change place in the list, so carry on the line that ended nearest.
      let line = [...this.pens.values()].find((l) => !drawing.has(l) && Math.hypot(l.points.at(-1).x - p.x, l.points.at(-1).y - p.y) < 130 * u);
      if (!line) { line = { points: [], colour: colours[this.ink.length % colours.length] }; this.ink.push(line); if (this.ink.length > 60) this.ink.shift(); }
      const last = line.points.at(-1), s = last ? { x: last.x + (p.x - last.x) * 0.55, y: last.y + (p.y - last.y) * 0.55 } : { x: p.x, y: p.y };
      if (!last || Math.hypot(s.x - last.x, s.y - last.y) > 1.5 * u) line.points.push(s);
      if (line.points.length > 600) line.points.shift();
      drawing.add(line);
      line.seen = time;
    });
    this.pens = new Map(this.ink.filter((l) => time - l.seen < 0.35).map((l) => [l, l]));
  }

  // Drawings, sparks and notes move every picture, even between two looks at the hands.
  move(g, { u, dt, pulse }) {
    for (const l of this.ink) if (l.points.length > 1) glowLine(g, l.points, l.colour, (2.1 + pulse) * u);
    g.save(); g.globalCompositeOperation = 'lighter';
    this.bits = this.bits.filter((b) => (b.life -= dt) > 0);
    for (const b of this.bits) {
      b.x += b.vx * dt; b.y += b.vy * dt; b.vx *= 1 - 1.2 * dt; b.vy += (b.kind === 'note' ? -20 : 190) * u * dt; b.spin += dt * 5;
      const a = Math.min(1, (b.life / b.full) * 1.6), r = 3.4 * u * b.size; g.fillStyle = b.colour; g.globalAlpha = a;
      if (b.kind === 'dot') { g.beginPath(); g.arc(b.x, b.y, r, 0, 7); g.fill(); g.globalAlpha = a * 0.25; g.beginPath(); g.arc(b.x, b.y, r * 2.6, 0, 7); g.fill(); }
      else if (b.kind === 'note') { g.globalCompositeOperation = 'source-over'; g.font = `${r * 8}px sans-serif`; g.textAlign = 'center'; g.shadowColor = b.colour; g.shadowBlur = r * 2; g.fillText('\u266B\uFE0E', b.x + Math.sin(b.spin) * 5 * u, b.y); g.shadowBlur = 0; g.globalCompositeOperation = 'lighter'; }
      else { g.save(); g.translate(b.x, b.y); g.rotate(b.spin); if (b.kind === 'paper') g.fillRect(-r * 1.5, -r * 0.8, r * 3, r * 1.6 * Math.abs(Math.cos(b.spin))); else { g.beginPath(); for (let k = 0; k < 8; k++) { const q = k % 2 ? r * 0.6 : r * 2.4; g.lineTo(Math.cos(k * 0.785) * q, Math.sin(k * 0.785) * q); } g.closePath(); g.fill(); } g.restore(); }
    }
    g.restore();
  }

  // Notes fly out of an open mouth.
  sing(face, { u, dt, colours }) {
    const open = Math.hypot(face[13].x - face[14].x, face[13].y - face[14].y) / (Math.hypot(face[78].x - face[308].x, face[78].y - face[308].y) || 1);
    this.next = (this.next || 0) - dt;
    if (open < 0.34 || this.next > 0) return;
    this.next = 0.16; const m = middle(face[13], face[14]);
    this.spark(m.x, m.y, (Math.random() - 0.5) * 240 * u, (-140 - Math.random() * 120) * u, colours[Math.floor(Math.random() * colours.length)], 1.7, 1.1, 'note');
  }

  // Every point the tracker sees on the face, with the eyes, brows, irises and lips picked out.
  mesh(g, face, { u, colours, pulse }) {
    u *= Math.min(1.6, Math.hypot(face[234].x - face[454].x, face[234].y - face[454].y) / (300 * u)); // finer lines on a smaller face
    const W = window, stroke = (list, colour, width, alpha) => { g.strokeStyle = colour; g.lineWidth = width * u; g.globalAlpha = alpha; g.beginPath(); for (const [a, b] of list) if (face[a] && face[b]) { g.moveTo(face[a].x, face[a].y); g.lineTo(face[b].x, face[b].y); } g.stroke(); };
    g.save(); g.lineCap = 'round'; g.globalCompositeOperation = 'lighter';
    stroke(W.FACEMESH_TESSELATION, colours[0], 0.6, 0.16 + 0.3 * pulse);
    g.shadowColor = colours[1]; g.shadowBlur = 8 * u;
    for (const [n, c] of [['FACE_OVAL', 0], ['LEFT_EYE', 1], ['RIGHT_EYE', 1], ['LEFT_EYEBROW', 2], ['RIGHT_EYEBROW', 2], ['LIPS', 3]]) stroke(W[`FACEMESH_${n}`], colours[c % colours.length], 1.7, 0.85);
    if (face.length > 468) for (const c of [468, 473]) { const r = Math.hypot(face[c].x - face[c + 1].x, face[c].y - face[c + 1].y); g.strokeStyle = '#fff'; g.beginPath(); g.arc(face[c].x, face[c].y, r, 0, 7); g.stroke(); }
    g.restore();
  }

  // Glasses people wore in each decade, held to the face by the corners of the eyes.
  glasses(g, face, decade) {
    const a = face[33], b = face[263], d = Math.hypot(b.x - a.x, b.y - a.y), eye = d * 0.35;
    const styles = {
      1920: ['round', '#2a2320', 'rgba(255,255,255,.08)', 0.05], 1930: ['round', '#b08d4a', 'rgba(255,255,255,.08)', 0.045], 1940: ['round', '#4a3222', 'rgba(255,255,255,.08)', 0.08],
      1950: ['cat', '#c2283c', 'rgba(20,20,30,.45)', 0.1], 1960: ['round', '#f4f0e6', 'rgba(15,15,20,.78)', 0.14], 1970: ['drop', '#d9a441', 'rgba(190,95,20,.55)', 0.045],
      1980: ['bars', '#ff3d9a', 'rgba(0,0,0,0)', 0.1], 1990: ['oval', '#22252b', 'rgba(70,20,110,.6)', 0.05], 2000: ['wide', '#c9d3e6', 'rgba(70,130,220,.5)', 0.04], 2010: ['square', '#15161a', 'rgba(255,255,255,.06)', 0.12], 2020: ['narrow', '#101114', 'rgba(5,5,8,.88)', 0.06],
    };
    const [kind, frame, glass, thick] = styles[decade] || styles[1970];
    g.save(); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2); g.rotate(Math.atan2(b.y - a.y, b.x - a.x));
    g.lineWidth = thick * d; g.strokeStyle = frame; g.lineJoin = 'round';
    for (const s of [-1, 1]) {
      const x = s * d * 0.33, w = eye, p = new Path2D();
      if (kind === 'round') p.arc(x, 0, w * 0.82, 0, 7);
      else if (kind === 'oval') p.ellipse(x, 0, w * 0.82, w * 0.5, 0, 0, 7);
      else if (kind === 'drop') { p.moveTo(x - w * 0.85, -w * 0.5); p.quadraticCurveTo(x, -w * 0.72, x + w * 0.85, -w * 0.5); p.quadraticCurveTo(x + w * 0.95, w * 0.5, x + s * w * 0.15, w * 0.95); p.quadraticCurveTo(x - w * 0.95, w * 0.6, x - w * 0.85, -w * 0.5); }
      else if (kind === 'cat') { p.moveTo(x - s * w * 0.8, -w * 0.4); p.lineTo(x + s * w * 1.2, -w * 0.85); p.quadraticCurveTo(x + s * w * 0.9, w * 0.6, x, w * 0.6); p.quadraticCurveTo(x - s * w * 0.8, w * 0.5, x - s * w * 0.8, -w * 0.4); }
      else { const hh = { bars: 0.62, wide: 0.5, square: 0.62, narrow: 0.34 }[kind] * w, ww = (kind === 'wide' ? 0.98 : 0.88) * w; p.roundRect(x - ww, -hh, ww * 2, hh * 2, hh * 0.35); }
      g.fillStyle = glass; g.fill(p); g.stroke(p);
      if (kind === 'bars') for (let k = -2; k <= 2; k++) { g.beginPath(); g.moveTo(x - w * 0.85, k * w * 0.23); g.lineTo(x + w * 0.85, k * w * 0.23); g.lineWidth = thick * d * 0.62; g.stroke(); g.lineWidth = thick * d; }
      // The arm towards the ear.
      g.beginPath(); g.moveTo(x + s * w * 0.84, -w * 0.22); g.lineTo(s * d * 0.78, -w * 0.2); g.stroke();
    }
    g.beginPath(); g.moveTo(-d * 0.33 + eye * 0.8, -eye * 0.2); g.quadraticCurveTo(0, -eye * 0.42, d * 0.33 - eye * 0.8, -eye * 0.2); g.stroke();
    g.restore();
  }
  clear() { this.bits = []; this.ink = []; this.pens.clear(); }
}

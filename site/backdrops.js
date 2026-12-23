// The places people are put in, drawn by hand in code: no stock photos and nothing to license.
// Each drawing has two versions (`beat` 0 and 1) with different lights on, which swap in time with the music.
const RULES = [
  ['disco', /mirror ball|superclub|VIP booth|light-up/], ['diner', /diner|cafe|coffee|corner pub/],
  ['lasers', /laser|warehouse|LED walls|strobe|industrial|concrete venue|white backlight/],
  ['neon', /neon (tubes|seaside)|neon-lit seaside|arcade|violet|purple|LED strips|parking garage/],
  ['barn', /barn|honky|roadhouse|garage|bare bulbs|wood-walled/],
  ['pop', /silver|pastel studio|shopping mall|television music|studio with satin/],
  ['home', /living room|basement with band|cabin|studio lounge/],
  ['mod', /checkerboard floor|low stage/],
  ['stage', /curtain|stage|orchestra|theatrical|cabaret|cellar|concert/],
  ['field', /field|park|garden|lawn|barbecue|fairground|mustard/],
  ['ballroom', /ball ?room|dance hall|wedding hall|palace/],
  ['street', /./],
];
export const placeFor = (scene) => RULES.find(([, r]) => r.test(scene.setting))[0];

// The same "random" layout every time, so the two versions line up.
const dice = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

const kit = (g, w, h) => {
  const u = Math.min(w, h) / 100, sky = (...stops) => band(0, h, ...stops);
  function band(y0, y1, ...stops) {
    const f = g.createLinearGradient(0, y0, 0, y1);
    stops.forEach((c, i) => f.addColorStop(i / (stops.length - 1), c));
    g.fillStyle = f; g.fillRect(0, y0, w, y1 - y0);
  }
  const box = (x, y, ww, hh, c) => { g.fillStyle = c; g.fillRect(x, y, ww, hh); };
  const shape = (c, ...p) => { g.fillStyle = c; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
  const disc = (x, y, r, c) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
  const line = (c, t, ...p) => { g.strokeStyle = c; g.lineWidth = t; g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
  const add = (f) => { g.save(); g.globalCompositeOperation = 'lighter'; f(); g.restore(); };
  const glow = (x, y, r, rgb, a = 0.6) => add(() => {
    const f = g.createRadialGradient(x, y, 0, x, y, r);
    f.addColorStop(0, `rgba(${rgb},${a})`); f.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = f; g.fillRect(x - r, y - r, 2 * r, 2 * r);
  });
  const beam = (x, y, tx, spread, rgb, a = 0.35, ty = h) => add(() => {
    const f = g.createLinearGradient(x, y, tx, ty);
    f.addColorStop(0, `rgba(${rgb},${a})`); f.addColorStop(1, `rgba(${rgb},0)`);
    shape(f, [x, y], [tx - spread, ty], [tx + spread, ty]);
  });
  const neon = (rgb, t, ...p) => add(() => { for (const [k, a] of [[7, 0.1], [4, 0.18], [2, 0.35]]) line(`rgba(${rgb},${a})`, t * k, ...p); line('#fff', t * 0.8, ...p); });
  // A tiled floor running away from the camera. `tile(column, row)` gives its colour.
  const floor = (top, cols, rows, tile) => {
    const y = (r) => top + (h - top) * (r / rows) ** 1.9, x = (c, r) => w / 2 + (c - cols / 2) * (w / cols) * (0.75 + 1.7 * (r / rows) ** 1.9);
    for (let r = 0; r < rows; r++) for (let c = -cols; c < cols * 2; c++) shape(tile(c, r), [x(c, r), y(r)], [x(c + 1, r), y(r)], [x(c + 1, r + 1) + 1, y(r + 1) + 1], [x(c, r + 1), y(r + 1) + 1]);
  };
  const bulbs = (x0, y0, x1, y1, sag, n, rgb, beat) => {
    const at = (t) => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t + sag * 4 * t * (1 - t)];
    line('rgba(20,15,10,.8)', u * 0.35, ...Array.from({ length: 25 }, (_, i) => at(i / 24)));
    for (let i = 0; i <= n; i++) { const [x, y] = at(i / n), on = i % 2 === beat; glow(x, y, u * (on ? 8 : 4), rgb, on ? 0.75 : 0.35); disc(x, y + u * 0.4, u * 0.9, on ? '#fffbe6' : '#ffe2a0'); }
  };
  return { u, sky, band, box, shape, disc, line, add, glow, beam, neon, floor, bulbs };
};

const PLACES = {
  ballroom(g, w, h, beat, k) {
    k.sky('#3a2417', '#8a5a2c', '#5b3519');
    const n = Math.max(3, Math.round(w / h * 4)), a = w / n, top = h * 0.17, base = h * 0.7;
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * a;
      k.shape('#d9a95a', [x - a * 0.36, base], [x - a * 0.36, top + a * 0.3], [x - a * 0.2, top + a * 0.1], [x, top], [x + a * 0.2, top + a * 0.1], [x + a * 0.36, top + a * 0.3], [x + a * 0.36, base]);
      k.shape(i % 2 ? '#57201d' : '#6d2a24', [x - a * 0.31, base], [x - a * 0.31, top + a * 0.32], [x - a * 0.17, top + a * 0.14], [x, top + a * 0.05], [x + a * 0.17, top + a * 0.14], [x + a * 0.31, top + a * 0.32], [x + a * 0.31, base]);
      for (let f = -4; f <= 4; f++) k.line('rgba(240,196,110,.55)', k.u * 0.35, [x, top + a * 0.62], [x + Math.sin(f * 0.33) * a * 0.27, top + a * 0.62 - Math.cos(f * 0.33) * a * 0.4]);
    }
    for (let i = 0; i <= n; i++) { const on = i % 2 === beat; k.box(i * a - k.u * 1.2, top + a * 0.35, k.u * 2.4, base, '#e9bf74'); k.glow(i * a, h * 0.36, k.u * 24, '255,205,120', on ? 0.75 : 0.4); k.disc(i * a, h * 0.36, k.u * 3, '#fff3cf'); }
    k.floor(base, 10, 9, (c, r) => ((c + r) % 2 ? '#a8713a' : '#8c5929'));
    k.glow(w / 2, base, w * 0.5, '255,200,120', 0.25);
  },
  diner(g, w, h, beat, k) {
    k.sky('#7fd0c4', '#a9e2d6', '#f7efe0');
    const base = h * 0.68, ww = w * 0.84, x0 = w * 0.08, y0 = h * 0.2, hh = h * 0.27;
    k.box(x0 - k.u * 2, y0 - k.u * 2, ww + k.u * 4, hh + k.u * 4, '#eef4f2'); k.band(0, 0.01, '#000', '#000');
    g.save(); g.beginPath(); g.rect(x0, y0, ww, hh); g.clip(); k.band(y0, y0 + hh, '#23315f', '#e0708a', '#ffc27a'); k.box(0, y0 + hh * 0.8, w, hh, '#30365a'); g.restore();
    for (let i = 1; i < 4; i++) k.box(x0 + (ww * i) / 4 - k.u, y0, k.u * 2, hh, '#eef4f2');
    const sign = beat ? '255,70,110' : '90,220,255', other = beat ? '90,220,255' : '255,70,110';
    k.neon(sign, k.u * 0.8, [w * 0.05, h * 0.1], [w * 0.95, h * 0.1]); k.neon(other, k.u * 0.8, [w * 0.05, h * 0.135], [w * 0.95, h * 0.135]);
    const seats = Math.max(2, Math.round(w / h * 3));
    for (let i = 0; i < seats; i++) { const s = w / seats, x = i * s + s * 0.08; for (let j = 0; j < 6; j++) k.box(x + (j * s * 0.84) / 6, h * 0.52, s * 0.84 / 6 - k.u * 0.4, base - h * 0.52, j % 2 ? '#c8303d' : '#dd4450'); k.box(x, h * 0.505, s * 0.84, k.u * 2, '#fff'); }
    k.floor(base, 9, 8, (c, r) => ((c + r) % 2 ? '#1c1f24' : '#f4f1ea'));
    k.glow(w / 2, h * 0.12, w * 0.5, sign, 0.22);
  },
  mod(g, w, h, beat, k) {
    k.sky('#f2ede0', '#e9dfc9');
    const colours = beat ? ['#e4572e', '#17141a', '#f3a712', '#f2ede0'] : ['#f3a712', '#f2ede0', '#e4572e', '#17141a'];
    const s = Math.max(w, h) * 0.36;
    for (const [x, y] of [[w * 0.18, h * 0.28], [w * 0.86, h * 0.36], [w * 0.52, h * 0.02]]) for (let i = 0; i < 7; i++) k.disc(x, y, s * (1 - i / 7) * 0.72, colours[i % 4]);
    k.box(0, h * 0.62, w, h * 0.08, '#17141a'); k.box(0, h * 0.615, w, k.u * 1.4, '#f2ede0');
    k.floor(h * 0.7, 10, 8, (c, r) => ((c + r) % 2 ? '#17141a' : '#f4f0e6'));
    k.beam(w * (beat ? 0.2 : 0.8), 0, w * 0.5, w * 0.3, '255,240,200', 0.3);
  },
  stage(g, w, h, beat, k) {
    k.sky('#2a0508', '#7c0f1d', '#3b060d');
    const n = Math.round(w / k.u / 5);
    for (let i = 0; i < n; i++) { const x = (i * w) / n, f = g.createLinearGradient(x, 0, x + w / n, 0); f.addColorStop(0, '#4e0913'); f.addColorStop(0.45, '#c52436'); f.addColorStop(1, '#5a0a16'); g.fillStyle = f; g.fillRect(x, 0, w / n + 1, h * 0.7); }
    for (let i = 0; i < 6; i++) { const s = w / 6, x = (i + 0.5) * s; g.fillStyle = '#7d1220'; g.beginPath(); g.ellipse(x, 0, s * 0.62, h * 0.15, 0, 0, Math.PI); g.fill(); k.line('#e4b45c', k.u, ...Array.from({ length: 13 }, (_, j) => { const t = (j / 12) * Math.PI; return [x + Math.cos(t) * s * 0.62, Math.sin(t) * h * 0.15]; })); }
    k.band(h * 0.7, h, '#8a5a30', '#3c2412'); for (let i = 1; i < 7; i++) k.line('rgba(30,15,5,.5)', k.u * 0.3, [0, h * (0.7 + 0.3 * (i / 7) ** 1.7)], [w, h * (0.7 + 0.3 * (i / 7) ** 1.7)]);
    for (let i = 0; i < 9; i++) { const x = ((i + 0.5) * w) / 9, on = i % 2 === beat; k.glow(x, h * 0.7, k.u * 12, '255,220,150', on ? 0.8 : 0.3); k.disc(x, h * 0.7, k.u * 1.5, '#fff6d8'); }
    k.beam(w * (beat ? 0.15 : 0.85), -h * 0.05, w / 2, w * 0.34, '255,240,205', 0.55); k.beam(w * (beat ? 0.8 : 0.2), -h * 0.05, w * 0.5, w * 0.2, '255,180,150', 0.25);
  },
  disco(g, w, h, beat, k) {
    k.sky('#170a2c', '#3b1152', '#5b1a4e');
    const r = dice(7), hues = ['255,70,150', '255,170,40', '90,120,255', '60,220,190'];
    for (let i = 0; i < 90; i++) { const x = r() * w, y = r() * h * 0.66, on = (i + beat) % 2; k.glow(x, y, k.u * (on ? 5 : 3), hues[i % 4], on ? 0.75 : 0.25); }
    const bx = w * 0.5, by = h * 0.15, br = k.u * 14;
    for (let i = 0; i < 8; i++) k.beam(bx, by, w * (i / 7) * 1.4 - w * 0.2, w * 0.05, hues[(i + beat) % 4], 0.4, h * 0.8);
    k.line('#999', k.u * 0.4, [bx, 0], [bx, by]); k.disc(bx, by, br, '#8b8fa8');
    g.save(); g.beginPath(); g.arc(bx, by, br, 0, 7); g.clip();
    const s = br / 6; for (let a = -7; a < 7; a++) for (let b = -7; b < 7; b++) { const v = 110 + 145 * r(); k.box(bx + a * s, by + b * s, s * 0.9, s * 0.9, `rgb(${v},${v},${Math.min(255, v + 25)})`); if ((a * 3 + b * 5 + beat * 4) % 9 === 0) k.box(bx + a * s, by + b * s, s * 0.9, s * 0.9, '#fff'); }
    g.restore(); k.glow(bx - br * 0.3, by - br * 0.3, br * 2, '255,255,255', 0.35);
    const tiles = ['#ff3d8b', '#ffb01f', '#3f6bff', '#1fd1a5', '#c23bff'];
    k.floor(h * 0.68, 8, 7, (c, q) => tiles[(((c * 2 + q * 3 + beat * 2) % 5) + 5) % 5]);
    k.floor(h * 0.68, 8, 7, (c, q) => ((c + q + beat) % 2 ? 'rgba(10,0,30,.55)' : 'rgba(255,255,255,.08)'));
  },
  home(g, w, h, beat, k) {
    k.box(0, 0, w, h, '#8a4a20');
    const s = k.u * 17;
    for (let y = -1; y * s * 0.86 < h * 0.72; y++) for (let x = -1; x * s < w + s; x++) { const cx = x * s + (y % 2 ? s / 2 : 0), cy = y * s * 0.86; k.disc(cx, cy, s * 0.49, '#d9822b'); k.disc(cx, cy, s * 0.36, '#f0c05a'); k.disc(cx, cy, s * 0.23, '#8a3f1c'); k.disc(cx, cy, s * 0.1, '#f0c05a'); }
    k.box(0, h * 0.7, w, h * 0.3, '#7b4a22'); for (let i = 0; i < 260; i++) { const r = dice(i + 3), x = r() * w; r(); const y = h * 0.71 + r() * h * 0.29; k.line(i % 2 ? '#96602f' : '#643a19', k.u * 0.6, [x, y], [x + k.u * 2, y - k.u * 2]); }
    k.box(w * 0.08, h * 0.54, w * 0.6, h * 0.13, '#5d6b2e'); k.box(w * 0.05, h * 0.6, w * 0.66, h * 0.13, '#6f7f38'); k.box(w * 0.03, h * 0.57, w * 0.07, h * 0.16, '#525f28'); k.box(w * 0.66, h * 0.57, w * 0.07, h * 0.16, '#525f28');
    k.box(w * 0.86, h * 0.42, k.u, h * 0.32, '#3a2413'); k.shape('#ffe0a0', [w * 0.86 - k.u * 8, h * 0.43], [w * 0.86 - k.u * 5, h * 0.33], [w * 0.86 + k.u * 6, h * 0.33], [w * 0.86 + k.u * 9, h * 0.43]);
    k.glow(w * 0.86, h * 0.4, k.u * 60, '255,190,90', beat ? 0.6 : 0.45);
  },
  neon(g, w, h, beat, k) {
    k.sky('#0a0520', '#2a0a4a', '#7a1a6a');
    const y = h * 0.62, sun = k.u * 27, cx = w / 2, cy = y - k.u * 11, f = g.createLinearGradient(0, cy - sun, 0, cy + sun);
    f.addColorStop(0, '#ffd34d'); f.addColorStop(0.55, '#ff4f8b'); f.addColorStop(1, '#b01fd0');
    k.glow(cx, cy, sun * 2, '255,80,160', beat ? 0.5 : 0.35); k.disc(cx, cy, sun, f);
    for (let i = 0; i < 6; i++) k.box(0, cy + sun * (0.08 + i * 0.16), w, sun * (0.025 + i * 0.014), '#3f0f58');
    k.box(0, y, w, h, '#12062e');
    const a = beat ? '40,230,255' : '255,60,200', b = beat ? '255,60,200' : '40,230,255';
    for (let i = -12; i <= 12; i++) k.add(() => k.line(`rgba(${a},.7)`, k.u * 0.5, [cx + i * w * 0.05, y], [cx + i * w * 0.3, h]));
    for (let i = 0; i < 9; i++) { const yy = y + (h - y) * (i / 8) ** 2; k.add(() => k.line(`rgba(${a},.7)`, k.u * 0.5, [0, yy], [w, yy])); }
    for (const [x, d] of [[0.06, 1], [0.94, -1]]) { k.neon(b, k.u * 0.9, [w * x, h * 0.08], [w * x, h * 0.6], [w * (x + d * 0.09), h * 0.6]); k.neon(a, k.u * 0.9, [w * (x + d * 0.045), h * 0.14], [w * (x + d * 0.045), h * 0.52]); }
  },
  lasers(g, w, h, beat, k) {
    k.sky('#04070f', '#0b1626', '#101d2c');
    for (let i = 0; i < 8; i++) k.box((i * w) / 8, 0, k.u * 1.4, h * 0.7, '#152436'); k.box(0, h * 0.1, w, k.u * 2, '#1b2d42'); k.box(0, h * 0.15, w, k.u, '#1b2d42');
    k.box(0, h * 0.7, w, h, '#0a121d');
    const c = ['60,255,120', '255,50,90', '70,130,255'], o = beat ? 0.12 : -0.12;
    for (let i = 0; i < 12; i++) { const left = i % 2, x = w * (left ? 0.12 : 0.88), t = w * ((i / 11) * 1.3 - 0.15 + o); k.add(() => { for (const [q, z] of [[5, 0.12], [2, 0.35], [0.6, 1]]) k.line(`rgba(${c[(i + beat) % 3]},${z})`, k.u * q * 0.5, [x, h * 0.12], [t, h * 0.92]); }); }
    for (let i = 0; i < 5; i++) k.beam((w * (i + 0.5)) / 5, h * 0.1, w * ((i + 0.5) / 5 + o), w * 0.1, i % 2 === beat ? '150,190,255' : '80,110,190', 0.4);
    k.glow(w / 2, h * 0.7, w * 0.6, '90,150,255', 0.25);
    const r = dice(11); for (let i = 0; i < w / k.u / 4; i++) { const x = r() * w, q = k.u * (3 + r() * 1.5), y = h * 0.72 + r() * h * 0.05; k.disc(x, y, q, '#03060b'); k.box(x - q * 1.5, y + q * 0.6, q * 3, h, '#03060b'); }
  },
  barn(g, w, h, beat, k) {
    const n = Math.round(w / k.u / 9), r = dice(5), base = h * 0.72;
    k.box(0, 0, w, base, '#3c2210');
    for (let i = 0; i < n; i++) { const v = r() * 22; k.box((i * w) / n, 0, w / n - k.u * 0.5, base, `rgb(${112 + v},${68 + v},${36 + v * 0.7})`); for (let j = 0; j < 4; j++) { const x = (i + r()) * (w / n); k.line('rgba(50,25,10,.35)', k.u * 0.25, [x, r() * base], [x, r() * base]); } }
    k.box(0, h * 0.3, w, k.u * 5, '#5a3419'); k.shape('#5a3419', [w * 0.08, base], [w * 0.13, base], [w * 0.42, h * 0.3], [w * 0.37, h * 0.3]); k.shape('#5a3419', [w * 0.92, base], [w * 0.87, base], [w * 0.58, h * 0.3], [w * 0.63, h * 0.3]);
    k.band(base, h, '#8d6236', '#4d3118'); for (let i = 1; i < 7; i++) k.line('rgba(40,20,8,.6)', k.u * 0.4, [0, base + (h - base) * (i / 7) ** 1.7], [w, base + (h - base) * (i / 7) ** 1.7]);
    k.bulbs(-w * 0.05, h * 0.05, w * 0.55, h * 0.08, h * 0.09, 8, '255,190,90', beat); k.bulbs(w * 0.45, h * 0.08, w * 1.05, h * 0.04, h * 0.1, 8, '255,190,90', 1 - beat); k.bulbs(-w * 0.05, h * 0.2, w * 1.05, h * 0.18, h * 0.12, 13, '255,190,90', beat);
    k.glow(w / 2, h * 0.3, w * 0.7, '255,170,80', 0.22);
  },
  pop(g, w, h, beat, k) {
    k.sky(beat ? '#8fd3ff' : '#ffb3dc', '#e9e4ff', beat ? '#ffb3dc' : '#8fd3ff');
    const r = dice(23);
    for (let i = 0; i < 16; i++) { const x = r() * w, y = r() * h * 0.7, q = k.u * (5 + r() * 15), f = g.createRadialGradient(x - q * 0.35, y - q * 0.4, q * 0.05, x, y, q); f.addColorStop(0, '#fff'); f.addColorStop(0.35, i % 2 ? '#cfe6ff' : '#ffd9ef'); f.addColorStop(0.85, i % 2 ? '#7fa9e6' : '#e58cc0'); f.addColorStop(1, '#dfe9ff'); k.disc(x, y, q, f); }
    for (let i = 0; i < 4; i++) k.add(() => k.line('rgba(255,255,255,.35)', k.u * 1.4, [0, h * (0.15 + i * 0.14)], [w, h * (0.08 + i * 0.14)]));
    k.band(h * 0.72, h, '#ffffff', '#b9c6e8', '#8d9bc9'); k.glow(w * (beat ? 0.3 : 0.7), h * 0.76, k.u * 45, '255,255,255', 0.35);
  },
  field(g, w, h, beat, k) {
    k.sky('#5f8fc4', '#f6c58a', '#f7dba0'); k.glow(w * 0.72, h * 0.4, k.u * 70, '255,200,110', 0.45); k.disc(w * 0.72, h * 0.4, k.u * 7, '#fff6d6');
    const hill = (y, a, f, c) => k.shape(c, [0, h], ...Array.from({ length: 41 }, (_, i) => [(i / 40) * w, h * (y + a * Math.sin(i / 40 * f + y * 9))]), [w, h]);
    hill(0.5, 0.035, 7, '#8a9a76'); hill(0.57, 0.03, 9, '#6f8a4c');
    for (const [x, s, c] of [[0.14, 15, '#f1e3c4'], [0.36, 10, '#d9764a'], [0.9, 13, '#e9c16a']]) { const y = h * 0.67, q = k.u * s; k.shape(c, [w * x - q, y], [w * x, y - q * 1.15], [w * x + q, y]); k.shape('rgba(70,40,20,.55)', [w * x - q * 0.2, y], [w * x, y - q * 0.8], [w * x + q * 0.2, y]); }
    hill(0.67, 0.012, 11, '#7f9a45');
    const r = dice(9); for (let i = 0; i < 380; i++) { const x = r() * w, d = r(), y = h * (0.7 + 0.32 * d); k.line(i % 3 ? '#5f7a30' : '#a4b854', k.u * (0.2 + 0.4 * d), [x, y], [x + k.u * (r() - 0.5) * 3, y - k.u * (2 + 6 * d)]); }
    k.bulbs(-w * 0.05, h * 0.12, w * 1.05, h * 0.08, h * 0.12, 13, '255,215,130', beat);
  },
  street(g, w, h, beat, k) {
    k.sky('#27335e', '#b8617a', '#ffb36b');
    const r = dice(31), y = h * 0.68;
    for (const [c, top, n, lit] of [['#5d4468', 0.24, 9, 0.25], ['#2f2643', 0.32, 6, 0.5]]) for (let i = 0; i < n; i++) {
      const x = ((i - 0.15) * w) / n, bw = (w / n) * 1.12, t = h * (top + r() * 0.2); k.box(x, t, bw, y - t, c);
      const s = k.u * 4; for (let a = x + s * 0.6; a < x + bw - s; a += s) for (let b = t + s * 0.7; b < y - s; b += s * 1.25) { const v = r(); if (v < lit) k.box(a, b, s * 0.5, s * 0.7, v < lit / 2 && beat ? '#ffe9a8' : '#ffc45e'); }
    }
    k.band(y, h, '#4a3a4a', '#1f1a28'); k.box(0, y, w, k.u * 2.4, '#77647a');
    k.bulbs(-w * 0.05, h * 0.16, w * 1.05, h * 0.22, h * 0.1, 12, '255,200,110', beat); k.bulbs(-w * 0.05, h * 0.3, w * 1.05, h * 0.2, h * 0.12, 12, '255,200,110', 1 - beat);
    k.glow(w * 0.5, y, w * 0.6, '255,170,90', 0.3);
  },
};
export const PLACE_NAMES = Object.keys(PLACES);
export const PLACE_LABELS = {
  ballroom: 'a ballroom', diner: 'a diner', mod: 'a sixties club', stage: 'a theatre stage', disco: 'a disco', home: 'a seventies living room',
  neon: 'a neon horizon', lasers: 'a rave', barn: 'a barn dance', pop: 'a pop video set', field: 'a festival field', street: 'a city street at dusk',
};
// The page takes these on: a dark ground, a panel, and the colour of the lights.
export const PLACE_COLOURS = {
  ballroom: ['#1c110a', '#2e1d11', '#ffc766'], diner: ['#0e2326', '#17363a', '#ff8094'], mod: ['#17141a', '#29242e', '#f3a712'], stage: ['#1c0508', '#321015', '#ffcf87'],
  disco: ['#140920', '#261338', '#ff72b6'], home: ['#1f1209', '#362113', '#f5b04c'], neon: ['#0c0620', '#1d1038', '#52e3ff'], lasers: ['#060b14', '#121f30', '#74f59a'],
  barn: ['#1b1008', '#302011', '#ffbe5c'], pop: ['#1a1830', '#2c2a4c', '#ffb3dc'], field: ['#11190f', '#21301c', '#ffd982'], street: ['#17132a', '#29233f', '#ffb878'],
};

export function drawPlace(canvas, name, beat = 0) {
  const g = canvas.getContext('2d');
  g.clearRect(0, 0, canvas.width, canvas.height);
  PLACES[name](g, canvas.width, canvas.height, beat, kit(g, canvas.width, canvas.height));
}

// Drawn at half size on purpose: a slightly soft background makes people stand out, as in a real lens.
export async function placePicture(w, h, name, beat) {
  const c = Object.assign(document.createElement('canvas'), { width: Math.round(w / 2), height: Math.round(h / 2) });
  drawPlace(c, name, beat);
  const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
  return new Uint8Array(await blob.arrayBuffer());
}

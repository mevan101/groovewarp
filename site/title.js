// Draws the title and the frame around the picture. Drawing them in the page means any alphabet works.
export const FONT = { silent: 'Limelight', technicolor: 'Pacifico', sixties: 'Shrikhand', seventies: 'Shrikhand', vhs: 'VT323', camcorder: 'VT323', digicam: 'VT323', filtered: 'Archivo Black', clean: 'Archivo Black' };
// Some music has lettering of its own, whatever the decade.
const LETTERS = [['Rye', /country|western|bluegrass|honky|corrido|norte|ranchera|outlaw/i], ['Monoton', /disco|synth|new wave|italo|city pop|roller|eurodance|vapor/i], ['Permanent Marker', /punk|grunge|hip.?hop|metal|hardcore|skate|riot|garage rock|emo|drill|grime/i], ['Righteous', /soul|funk|motown|afrobeat|r&b|reggae|highlife|samba|salsa/i], ['Press Start 2P', /arcade|electro\b|techno|house|rave|trance|chiptune|game/i], ['Bungee Inline', /swing|big band|mambo|cha.?cha|rumba|cabaret|musical/i], ['Pacifico', /surf|doo.?wop|rock 'n' roll|rockabilly|bossa|beach|yacht/i]];
export const fontOf = (scene) => LETTERS.find(([, m]) => m.test(`${scene.label} ${scene.id}`))?.[0] || FONT[scene.look] || 'Shrikhand';
const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

// Lettering made of thin lines can't be read when it's small, so words and small print get a plainer one that goes with it.
const PLAINER = { Monoton: 'Righteous', 'Bungee Inline': 'Archivo Black' };
export const smallFont = (font) => PLAINER[font] || font;
export const loadTitle = (scene, year = '1977') => Promise.all([...new Set([fontOf(scene), 'VT323'])].map((f) => document.fonts.load(`100px "${f}"`, String(year))));
export const loadFont = (name) => Promise.all([name, smallFont(name)].map((f) => document.fonts.load(`100px "${f}"`, '1977 Abc')));

// Splits long words of the visitor's own over a few lines, as evenly as possible.
function split(g, text, max) {
  const words = text.split(/\s+/); let best = null;
  for (let n = 1; n <= 4 && !best; n++) { const goal = g.measureText(text).width / n, rows = ['']; for (const w of words) { const next = `${rows.at(-1)} ${w}`.trim(); if (rows.at(-1) && rows.length < n && g.measureText(next).width > goal * 1.08) rows.push(w); else rows[rows.length - 1] = next; } if (rows.every((r) => g.measureText(r).width <= max) || n === 4) best = rows; }
  return best;
}
// How big each lettering is next to the others, and how it is painted.
const SCALE = { VT323: 1.4, Monoton: 0.86, 'Press Start 2P': 0.62, Pacifico: 0.95, 'Bungee Inline': 0.86, Rye: 0.9 }, NEON = new Set(['Monoton', 'Bungee Inline', 'Press Start 2P']);
export function drawTitle(w, h, { main, small = '', font, colour = '#fff8e7', size = 1, at = 'top', x0 = 0.5, x1 = 0.5, inset = 0 }) {
  const c = canvas(w, h), g = c.getContext('2d'), tape = font === 'VT323', set = (s) => { g.font = `${s}px "${font}", "Avenir Next", "Segoe UI", sans-serif`; };
  const year = /^\d{4}$/.test(main), beside = at === 'left' || at === 'right', split2 = at === 'sides' && year, room = split2 ? [Math.min(x0, 1 - x1) - 0.05, 0.62] : beside ? [(at === 'left' ? x0 : 1 - x1) - 0.08, 0.7] : [0.88, 1], k = SCALE[font] || 1;
  let big = Math.min(w, h) * 0.215 * k * size * (main.length > 6 && !beside ? 0.5 : 1) * (at === 'behind' ? 1.7 : split2 ? 1.55 : beside && year ? 1.75 : 1); set(big);
  const rows = (split2 || beside) && year ? [main.slice(0, 2), main.slice(2)] : split(g, main, w * room[0]), wide = Math.max(...rows.map((r) => g.measureText(r).width)); if (wide > w * room[0]) { big *= (w * room[0]) / wide; set(big); }
  const lead = big * (beside && year ? 0.92 : 0.98), tall = lead * rows.length + (small ? big * 0.55 : 0), cx = beside ? w * (at === 'left' ? x0 / 2 : (1 + x1) / 2) : w / 2;
  let y = ({ top: h * (0.085 + inset), behind: h * ((w > h ? 0.09 : 0.13) + inset), middle: (h - tall) / 2, low: h * (0.93 - inset) - tall }[at] ?? (h * 0.92 - tall) / 2) + big * 0.8;
  g.textAlign = 'center'; g.lineJoin = 'round';
  const put = (text, x, yy, s) => {
    set(s); g.save();
    if (font === 'Shrikhand') { g.shadowColor = 'rgba(0,0,0,.55)'; g.shadowBlur = s * 0.12; g.fillStyle = 'rgba(0,0,0,.5)'; for (let k = 5; k > 0; k--) g.fillText(text, x + k * s * 0.011, yy + k * s * 0.013); g.shadowBlur = 0; } // carved, like a seventies record sleeve
    else if (tape) { g.globalCompositeOperation = 'lighter'; g.fillStyle = 'rgba(255,40,90,.75)'; g.fillText(text, x - s * 0.018, yy); g.fillStyle = 'rgba(30,150,255,.75)'; g.fillText(text, x + s * 0.018, yy); g.globalCompositeOperation = 'source-over'; g.shadowColor = 'rgba(0,0,0,.7)'; g.shadowBlur = s * 0.08; }
    else if (NEON.has(font)) { g.shadowColor = colour === '#fff8e7' ? '#ff3fa4' : colour; for (const b of [0.34, 0.14]) { g.shadowBlur = s * b; g.fillStyle = colour; g.fillText(text, x, yy); } g.shadowBlur = s * 0.05; } // lit from inside
    else { g.shadowColor = 'rgba(0,0,0,.6)'; g.shadowBlur = s * 0.16; g.shadowOffsetY = s * 0.03; }
    g.fillStyle = colour; g.fillText(text, x, yy); g.restore();
  };
  if (split2) { put(rows[0], (w * x0) / 2, h * 0.5 + big * 0.33, big); put(rows[1], (w * (1 + x1)) / 2, h * 0.5 + big * 0.33, big); y = h * 0.5 + big * 0.33 + lead; } else for (const r of rows) { put(r, cx, y, big); y += lead; }
  // Some letterings have such narrow gaps that words run together.
  if (small) { let s = Math.min(w, h) * 0.066 * size * k ** 0.5; set(s); small = small.replace(/ /g, ' '.repeat(Math.max(1, Math.min(4, Math.round((s * 0.38) / (g.measureText(' ').width || s)))))); s *= Math.min(1, (w * (beside ? room[0] : 0.86)) / g.measureText(small).width); put(small, split2 ? w / 2 : cx, split2 ? h * (0.93 - inset) : y - lead + big * 0.2 + s * 1.25, s); }
  return c;
}

// One line of the visitor's own words, with the ones that were sung already lit up.
export function drawWords(w, h, { words, lit, style = 'karaoke', font, colour = '#ffe14d', at = 'low', size = 1, inset = 0 }) {
  const c = canvas(w, h), g = c.getContext('2d'), u = Math.min(w, h), k = { karaoke: 0.09, box: 0.076, type: 0.1, big: 0.17 }[style] * size * (SCALE[smallFont(font)] || 1) ** 0.7; let s = u * k;
  const face = style === 'type' ? 'VT323' : smallFont(font), set = () => { g.font = `${s}px "${face}", "Avenir Next", "Segoe UI", sans-serif`; }, shown = style === 'big' ? words.slice(Math.max(0, lit - 1), Math.max(1, lit)) : words; set();
  let rows; for (let n = 0; n < 6; n++) { // smaller until it takes no more than three rows
    rows = [[]]; let x = 0; const gap = Math.max(s * 0.3, g.measureText(' ').width); for (const [i, t] of shown.entries()) { const ww = g.measureText(t).width; if (x && x + ww > w * 0.86) { rows.push([]); x = 0; } rows.at(-1).push({ t, i, x, ww }); x += ww + gap; } if (rows.length <= 3 && rows.every((r) => r.at(-1).x + r.at(-1).ww <= w * 0.9)) break; s *= 0.86; set();
  }
  const lead = s * 1.3, tall = rows.length * lead; let y = { low: h * (0.92 - inset) - tall, middle: (h - tall) / 2, top: h * (0.07 + inset) }[at] + s * 0.98; g.lineJoin = 'round'; g.textBaseline = 'alphabetic';
  for (const r of rows) {
    const wide = r.at(-1).x + r.at(-1).ww, left = (w - wide) / 2;
    if (style === 'box') { g.fillStyle = 'rgba(8,6,12,.78)'; g.beginPath(); g.roundRect(left - s * 0.45, y - s * 1.02, wide + s * 0.9, lead, s * 0.18); g.fill(); }
    for (const { t, i, x } of r) {
      const on = style === 'big' || i < lit; if (style === 'type' && !on) continue; g.save();
      if (style !== 'box') { g.shadowColor = 'rgba(0,0,0,.75)'; g.shadowBlur = s * 0.14; g.strokeStyle = 'rgba(0,0,0,.8)'; g.lineWidth = s * 0.14; g.strokeText(t, left + x, y); g.shadowBlur = 0; }
      g.fillStyle = on ? colour : style === 'box' ? 'rgba(255,255,255,.72)' : '#fff'; g.fillText(t, left + x, y); g.restore();
    }
    if (style === 'type' && lit > 0) { const last = r.filter((q) => q.i < lit).at(-1); if (last && last.i === lit - 1) { g.fillStyle = colour; g.fillRect(left + last.x + last.ww + s * 0.12, y - s * 0.62, s * 0.36, s * 0.7); } }
    y += lead;
  }
  return c;
}

export function drawFrame(w, h, kind, year) {
  const c = canvas(w, h), g = c.getContext('2d'), u = Math.min(w, h), hole = (x, y, ww, hh, r) => { g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.roundRect(x, y, ww, hh, r); g.fill(); g.globalCompositeOperation = 'source-over'; };
  const all = (f) => { g.fillStyle = f; g.fillRect(0, 0, w, h); };
  if (kind === 'cinema') { const b = Math.max(h * 0.08, (h - w / 2.39) / 2 * (w > h ? 1 : 0.35)); g.fillStyle = '#000'; g.fillRect(0, 0, w, b); g.fillRect(0, h - b, w, b); }
  if (kind === 'film') {
    all('#0b0908'); const s = u * 0.085, n = Math.round(h / (u * 0.13)), step = h / n; hole(s, u * 0.02, w - s * 2, h - u * 0.04, u * 0.035);
    for (let i = 0; i < n; i++) for (const x of [s * 0.24, w - s * 0.76]) { g.fillStyle = '#e9dfc9'; g.beginPath(); g.roundRect(x, i * step + step * 0.26, s * 0.52, step * 0.48, u * 0.009); g.fill(); }
  }
  if (kind === 'tv') {
    const f = g.createLinearGradient(0, 0, 0, h); f.addColorStop(0, '#5b3a1e'); f.addColorStop(0.5, '#3b2412'); f.addColorStop(1, '#25160a'); all(f);
    const b = u * 0.07, base = u * 0.16; g.fillStyle = '#17110c'; g.beginPath(); g.roundRect(b * 0.55, b * 0.55, w - b * 1.1, h - b - base * 0.82, u * 0.1); g.fill(); hole(b, b, w - b * 2, h - b - base, u * 0.09);
    for (const [i, x] of [w - u * 0.13, w - u * 0.27].entries()) { g.fillStyle = '#c9b48a'; g.beginPath(); g.arc(x, h - base * 0.44, u * 0.036, 0, 7); g.fill(); g.strokeStyle = '#2a1a0c'; g.lineWidth = u * 0.008; g.beginPath(); g.moveTo(x, h - base * 0.44); g.lineTo(x + Math.cos(i * 2 - 2) * u * 0.03, h - base * 0.44 + Math.sin(i * 2 - 2) * u * 0.03); g.stroke(); }
    g.strokeStyle = '#120b06'; g.lineWidth = u * 0.007; for (let k = 0; k < 5; k++) { g.beginPath(); g.moveTo(u * 0.1, h - base * 0.66 + k * u * 0.018); g.lineTo(w - u * 0.42, h - base * 0.66 + k * u * 0.018); g.stroke(); }
    const shine = g.createLinearGradient(0, b, w * 0.6, h * 0.6); shine.addColorStop(0, 'rgba(255,255,255,.17)'); shine.addColorStop(0.35, 'rgba(255,255,255,.02)'); shine.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = shine; g.beginPath(); g.roundRect(b, b, w - b * 2, h - b - base, u * 0.09); g.fill();
  }
  if (kind === 'polaroid') { all('#f4f0e6'); const b = u * 0.06, low = Math.min(h * 0.17, u * 0.22); hole(b, b, w - b * 2, h - b - low, u * 0.006); g.fillStyle = '#3a3a44'; g.textAlign = 'center'; g.font = `${low * 0.42}px "Segoe Print", "Bradley Hand", "Comic Sans MS", cursive`; g.fillText(year, w / 2, h - low * 0.36); }
  if (kind === 'camera') {
    g.strokeStyle = g.fillStyle = '#fff'; g.lineWidth = u * 0.006; const m = u * 0.055, L = u * 0.075; g.shadowColor = 'rgba(0,0,0,.8)'; g.shadowBlur = u * 0.008;
    for (const [x, y, a, b] of [[m, m, 1, 1], [w - m, m, -1, 1], [m, h - m, 1, -1], [w - m, h - m, -1, -1]]) { g.beginPath(); g.moveTo(x + a * L, y); g.lineTo(x, y); g.lineTo(x, y + b * L); g.stroke(); }
    g.font = `${u * 0.07}px VT323, monospace`; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText('PLAY', m * 1.7, m * 2.3); const pw = g.measureText('PLAY ').width; g.beginPath(); g.moveTo(m * 1.7 + pw, m * 1.95); g.lineTo(m * 1.7 + pw + u * 0.034, m * 2.32); g.lineTo(m * 1.7 + pw, m * 2.69); g.fill();
    g.textAlign = 'right'; g.fillText('SP', w - m * 1.7, m * 2.3); g.textAlign = 'left'; g.fillText(`AUG 14 ${year}`, m * 1.7, h - m * 2.2);
  }
  return c;
}

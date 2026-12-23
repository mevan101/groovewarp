// How footage from each period looked, as numbers for the renderer in stage.js.
// lift/top: how grey black gets and how dim white gets. dark/mid/light: colour added to the shadows, middle and highlights.
// lines: scan lines. shift: colour bleeding sideways, in thousandths of the width. mono: 1 is black and white.
const look = (o) => ({ sat: 1, contrast: 1, lift: 0, top: 1, dark: [0, 0, 0], mid: [0, 0, 0], light: [0, 0, 0], blur: 0, grain: 0, edge: 0, lines: 0, shift: 0, flicker: 0, mono: 0, ...o });
export const LOOKS = {
  silent: look({ mono: 1, contrast: 1.22, lift: 0.03, top: 0.96, dark: [0.04, 0.01, -0.04], mid: [0.05, 0.015, -0.05], blur: 0.7, grain: 0.13, edge: 0.6, flicker: 0.05 }),
  technicolor: look({ sat: 1.4, contrast: 1.1, dark: [0.02, 0, 0.02], mid: [0.03, -0.005, -0.01], light: [0.02, 0.01, -0.05], blur: 0.35, grain: 0.05, edge: 0.35 }),
  sixties: look({ sat: 1.15, lift: 0.05, top: 0.97, dark: [0, 0.01, 0.03], mid: [0.035, 0.015, -0.05], blur: 0.4, grain: 0.07, edge: 0.4 }),
  seventies: look({ sat: 1.12, contrast: 1.04, lift: 0.045, top: 0.98, dark: [0.03, 0, 0], mid: [0.05, 0.015, -0.05], light: [0.03, 0.01, -0.09], blur: 0.5, grain: 0.075, edge: 0.45 }),
  vhs: look({ sat: 1.35, contrast: 1.06, blur: 1.1, grain: 0.07, lines: 0.16, shift: 3.2, edge: 0.15 }),
  camcorder: look({ sat: 0.95, contrast: 1.08, mid: [0, 0.015, 0.02], blur: 0.7, grain: 0.05, lines: 0.07, shift: 1.3, edge: 0.1 }),
  digicam: look({ sat: 1.2, contrast: 1.16, mid: [0, 0, 0.03], light: [0, 0, 0.02], blur: -0.6, grain: 0.035 }),
  filtered: look({ sat: 1.08, lift: 0.07, top: 0.97, dark: [0, 0, 0.04], light: [0.04, 0.01, -0.03], edge: 0.3, grain: 0.015 }),
  clean: look({ sat: 1.06, contrast: 1.03 }),
};

// The scene's film look, or the one picked instead, with the visitor's own changes on top.
export function gradeOf(look, f) {
  const a = LOOKS.clean, b = LOOKS[f.look === 'scene' ? look : f.look] || a, k = f.strength / 100, mix = (x, y) => (Array.isArray(x) ? x.map((v, i) => v + (y[i] - v) * k) : x + (y - x) * k);
  const g = Object.fromEntries(Object.keys(a).map((n) => [n, mix(a[n], b[n])])), w = f.warm / 50;
  g.sat *= 1 + f.colour / 100; g.contrast *= 1 + f.contrast / 100; g.grain *= f.grain / 100; g.edge = Math.min(1.6, g.edge * (f.edge / 100) + Math.max(0, f.edge - 100) / 300);
  if (f.grain > 100) g.grain += (f.grain - 100) / 2500;
  g.mid = [g.mid[0] + 0.09 * w, g.mid[1] + 0.015 * w, g.mid[2] - 0.11 * w];
  return { ...g, bright: f.bright / 100 };
}

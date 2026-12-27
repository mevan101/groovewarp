// Draws the little pictures of shirts, suits and dresses: site/wardrobe/cloth.webp, 8 to a row, in the order of CLOTHS.
// Run it with the site served: node scripts/serve.js & node scripts/cloth.mjs (needs Playwright).
import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch(), page = await browser.newPage();
await page.goto(`${process.env.SITE || 'http://localhost:4100/'}live.html`);
const url = await page.evaluate(async () => {
  const [{ Stage }, { Tailor }, { CLOTHS }] = await Promise.all([import('./stage.js'), import('./tailor.js'), import('./lib/wardrobe.js')]);
  const W = 168, H = 132, z = 4, make = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }), ids = Object.keys(CLOTHS), sheet = make(W * 8, H * 4), out = sheet.getContext('2d'); out.imageSmoothingQuality = 'high';
  const stage = new Stage(make(2, 2)), tailor = new Tailor(stage); stage.size(W * z, H * z);
  for (const [n, id] of ids.entries()) {
    const c = make(W * z, H * z), g = c.getContext('2d'), dress = CLOTHS[id].legs === false, jacket = CLOTHS[id].legs === true, cm = (H * z) / (dress ? 92 : 74), x0 = (W * z) / 2, y0 = 5 * cm, at = (x, y) => [x0 + x * cm, y0 + y * cm];
    // Half of the shape, from the neck down, and then the other half.
    const half = [[6.5, -3], [9, -1.2], [20, 3.2], [23.5, 7], jacket ? [31, 40] : [31, 24], jacket ? [25, 43] : [23.8, 27], jacket ? [21.5, 22] : [20.6, 17], [19.4, 32], ...(dress ? [[18, 42], [23, 62], [28, 84]] : [[20, 50], [21, 66]])], line = [...half, ...half.map(([x, y]) => [-x, y]).reverse()];
    const path = (pen) => { pen.beginPath(); pen.moveTo(...at(0, -0.5)); for (const [x, y] of line) pen.lineTo(...at(x, y)); pen.closePath(); };
    g.fillStyle = '#9a9a9a'; g.fillRect(0, 0, c.width, c.height); g.save(); path(g); g.clip();
    const light = g.createLinearGradient(x0 - 30 * cm, 0, x0 + 30 * cm, 0); for (const [k, v] of [[0, 92], [0.2, 150], [0.42, 172], [0.7, 146], [1, 84]]) light.addColorStop(k, `rgb(${v},${v},${v})`); g.fillStyle = light; g.fillRect(0, 0, c.width, c.height);
    g.filter = `blur(${1.1 * cm}px)`; g.lineWidth = 1.6 * cm; for (const [a, b, d, e, o] of [[19, 14, 8, 24, -0.3], [-19, 14, -9, 25, -0.3], [16, 40, 4, 46, -0.22], [-16, 41, -3, 47, -0.22], [12, 28, 6, 40, 0.22], [-13, 29, -7, 41, 0.22], [22, 10, 27, 26, -0.2], [-22, 10, -27, 26, -0.2], ...(dress ? [[7, 46, 11, 84, -0.3], [-8, 46, -13, 84, -0.3], [0, 48, 1, 84, 0.25]] : [])]) { g.strokeStyle = o < 0 ? `rgba(0,0,0,${-o})` : `rgba(255,255,255,${o})`; g.beginPath(); g.moveTo(...at(a, b)); g.lineTo(...at(d, e)); g.stroke(); }
    g.restore();
    const mask = make(512, 512), m = mask.getContext('2d'); m.scale(512 / c.width, 512 / c.height); m.fillStyle = '#ff0'; path(m); m.fill();
    stage.picture(c); stage.people(mask, false); tailor.draw(stage.t.frame, stage.masks[0].tex, c.width, c.height, [{ x: x0, y: y0, cm, lean: 0, turn: 0, show: 1, level: 1, cloth: { id, colour: '' }, waist: 43 }], 1);
    const px = new Uint8Array(c.width * c.height * 4), gl = stage.g; gl.bindFramebuffer(gl.FRAMEBUFFER, tailor.out.fb); gl.readPixels(0, 0, c.width, c.height, gl.RGBA, gl.UNSIGNED_BYTE, px); for (let i = 3; i < px.length; i += 4) px[i] = 255;
    const got = make(c.width, c.height), pen = got.getContext('2d'); pen.putImageData(new ImageData(new Uint8ClampedArray(px), c.width, c.height), 0, 0); pen.globalCompositeOperation = 'destination-in'; path(pen); pen.fill();
    out.drawImage(got, (n % 8) * W, Math.floor(n / 8) * H, W, H);
  }
  return sheet.toDataURL('image/webp', 0.86);
});
writeFileSync(new URL('../site/wardrobe/cloth.webp', import.meta.url), Buffer.from(url.split(',')[1], 'base64')); await browser.close();

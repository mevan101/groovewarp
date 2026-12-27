// Draws the little pictures of the clothes: site/wardrobe/items.webp, 8 to a row, in the order of ITEMS.
// Run it with the site served: node scripts/serve.js & node scripts/items.mjs (needs Playwright, and Pillow in python3).
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const { chromium } = createRequire(import.meta.url)('playwright'), browser = await chromium.launch(), page = await browser.newPage(), base = process.env.SITE || 'http://localhost:4100/';
await page.route('**/__items.html', (r) => r.fulfill({ contentType: 'text/html', body: '<!doctype html><body>' })); await page.goto(`${base}__items.html`);
const url = await page.evaluate(async () => {
  const { Stage } = await import('/stage.js'), { Dresser } = await import('/dress.js'), { ITEMS } = await import('/lib/wardrobe.js'), { readFace } = await import('/lib/pose.js');
  const face = readFace(await (await fetch('/wardrobe/face.bin')).arrayBuffer()), W = 1100, H = 1100, k = 18, ids = Object.keys(ITEMS).filter((id) => ITEMS[id].slot !== 'body'), cell = [168, 132], sheet = Object.assign(document.createElement('canvas'), { width: 8 * cell[0], height: Math.ceil(ids.length / 8) * cell[1] }), pen = sheet.getContext('2d');
  const stage = new Stage(document.createElement('canvas')), blank = Object.assign(document.createElement('canvas'), { width: W, height: H }), g = stage.g; blank.getContext('2d'); stage.dresser = new Dresser(stage); await stage.dresser.load(ids); pen.imageSmoothingQuality = 'high';
  ids.forEach((id, n) => {
    const { slot } = ITEMS[id], a = slot === 'neck' || slot === 'lip' ? 0.12 : 0.5, b = slot === 'head' ? 0.14 : 0.03, sa = Math.sin(a), ca = Math.cos(a), sb = Math.sin(b), cb = Math.cos(b);
    const points = face.points.map(([x, y, z]) => { const X = x * ca + z * sa, Z = -x * sa + z * ca, Y = y * cb - Z * sb, Q = y * sb + Z * cb; return { x: W / 2 + X * k, y: H * (slot === 'neck' ? 0.25 : 0.62) - Y * k, z: -Q * k }; });
    stage.picture(blank); stage.dress([{ points, show: 1, light: { left: [1, 1, 1], right: [0.8, 0.8, 0.8], warm: [1, 1, 1], level: 1.08 }, wear: [{ id, colour: '' }] }]);
    const fb = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, fb); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, stage.dressed, 0); const d = new Uint8Array(W * H * 4); g.readPixels(0, 0, W, H, g.RGBA, g.UNSIGNED_BYTE, d);
    const img = new ImageData(W, H); let x0 = W, x1 = 0, y0 = H, y1 = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const s = (y * W + x) * 4, al = d[s + 3]; if (!al) continue; const to = s; for (let c = 0; c < 3; c++) img.data[to + c] = Math.min(255, (d[s + c] * 255) / al); img.data[to + 3] = al; if (al > 20) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } }
    const c = Object.assign(document.createElement('canvas'), { width: W, height: H }); c.getContext('2d').putImageData(img, 0, 0); const w = x1 - x0 + 1, h = y1 - y0 + 1, z = Math.min((cell[0] - 26) / w, (cell[1] - 22) / h, 1.1);
    pen.drawImage(c, x0, y0, w, h, (n % 8) * cell[0] + (cell[0] - w * z) / 2, Math.floor(n / 8) * cell[1] + (cell[1] - h * z) / 2, w * z, h * z);
  });
  return sheet.toDataURL('image/png');
});
await browser.close();
const png = join(mkdtempSync(join(tmpdir(), 'items-')), 'items.png'); writeFileSync(png, Buffer.from(url.split(',')[1], 'base64'));
console.log(execFileSync('python3', ['-c', `from PIL import Image; import os; i = Image.open('${png}'); i.save('site/wardrobe/items.webp', quality=88, method=6); print(i.size, os.path.getsize('site/wardrobe/items.webp'))`]).toString());

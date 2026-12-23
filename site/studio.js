// Finds the people, their clothes and their faces in the pictures of a video, with Google's MediaPipe on the visitor's
// device. It normally runs beside the page (see look-worker.js). look.js does the same job for the live camera.
import { FaceLandmarker, ImageSegmenter } from './vendor/vision/vision.js';
import { toolbox, surface, softwareOnly } from './look.js';
import { closeUps, dropSpecks, headSpots } from './lib/plan.js';

const SIDE = 256, OUT = 512;
// `care`: 'best' always uses the detailed person finder, 'quick' the small one. Otherwise it depends on how fast this device is.
export async function openStudio(care = 'auto') {
  const { make, end } = await toolbox(), small = surface(SIDE, SIDE), near = surface(256, 256), g = small.getContext('2d', { willReadFrequently: true });
  const finder = (name, delegate) => make(ImageSegmenter, `${name}.tflite`, delegate, { runningMode: 'IMAGE', outputConfidenceMasks: true, outputCategoryMask: false });
  const open = async (delegate) => ({ delegate, people: await finder('selfie_multiclass_256x256', delegate), face: await make(FaceLandmarker, 'face_landmarker.task', delegate, { runningMode: 'IMAGE', numFaces: 4, minFaceDetectionConfidence: 0.45, minFacePresenceConfidence: 0.5 }) });
  let eyes = null, boxes = [], count = 0;
  const shut = () => { end(eyes?.people); end(eyes?.face); eyes = null; };
  if (!softwareOnly()) try { eyes = await open('GPU'); } catch (e) { console.warn(e); shut(); }
  eyes ||= await open('CPU');

  // How sure it is that each dot of one part of the picture is a person, and that it is clothes.
  const ask = (picture, [x, y, w, h]) => {
    g.drawImage(picture, x * picture.width, y * picture.height, w * picture.width, h * picture.height, 0, 0, SIDE, SIDE);
    const r = eyes.people.segment(small);
    try {
      const m = r.confidenceMasks, first = m[0].getAsFloat32Array().slice(); if (m.length > 1) return { back: first, worn: m[4].getAsFloat32Array().slice() };
      for (let i = 0; i < first.length; i++) first[i] = 1 - first[i]; return { back: first, worn: null }; // the small one only knows people
    } finally { r.close(); }
  };
  // Lays one answer over the whole picture. Answers are poor along a part's own edges, so those fade into what was there.
  const lay = (all, a, [x, y, w, h], whole) => {
    const x0 = Math.max(0, Math.floor(x * OUT)), x1 = Math.min(OUT, Math.ceil((x + w) * OUT)), y0 = Math.max(0, Math.floor(y * OUT)), y1 = Math.min(OUT, Math.ceil((y + h) * OUT));
    for (let j = y0; j < y1; j++) {
      const v = Math.min(SIDE - 1.001, Math.max(0, ((j + 0.5) / OUT - y) / h * SIDE - 0.5)), v0 = Math.floor(v), fv = v - v0, ey = Math.min(y > 0 ? v / 12 : 1, y + h < 0.99 ? (SIDE - v) / 12 : 1);
      for (let i = x0; i < x1; i++) {
        const u = Math.min(SIDE - 1.001, Math.max(0, ((i + 0.5) / OUT - x) / w * SIDE - 0.5)), u0 = Math.floor(u), fu = u - u0, k = v0 * SIDE + u0, right = u0 < SIDE - 1 ? 1 : 0, low = v0 < SIDE - 1 ? SIDE : 0;
        const mix = (d) => (d[k] * (1 - fu) + d[k + right] * fu) * (1 - fv) + (d[k + low] * (1 - fu) + d[k + low + right] * fu) * fv, e = whole ? 1 : Math.min(1, ey, x > 0 ? u / 12 : 1, x + w < 0.99 ? (SIDE - u) / 12 : 1), n = (j * OUT + i) * 2;
        const p = 1 - mix(a.back), c = a.worn ? mix(a.worn) : 0; all[n] = whole ? p : all[n] * (1 - e) + p * e; all[n + 1] = whole ? c : all[n + 1] * (1 - e) + c * e;
      }
    }
  };
  const inPixels = (list, x, y, w, h) => list.map((p) => ({ x: x + p.x * w, y: y + p.y * h, z: p.z * w }));
  // Everyone's face. Small ones are found by looking closer at the top of each person, and at where one just was.
  const faces = (picture, mask, last) => {
    const W = picture.width, H = picture.height, list = eyes.face.detect(picture).faceLandmarks.map((f) => inPixels(f, 0, 0, W, H)), has = (x, y, s) => list.some((f) => Math.abs(f[1].x - x) < s / 2 && Math.abs(f[1].y - y) < s / 2);
    for (const [x, y, s] of [...last.map((f) => { const s = Math.hypot(f[454].x - f[234].x, f[10].y - f[152].y) * 2; return [f[1].x, f[1].y, s]; }), ...headSpots(mask, OUT, [W, H])].slice(0, 6)) {
      if (list.length >= 4 || s < 24 || has(x, y, s * 0.6)) continue;
      const c = near.getContext('2d'); c.fillStyle = '#777'; c.fillRect(0, 0, 256, 256); c.drawImage(picture, x - s / 2, y - s / 2, s, s, 0, 0, 256, 256);
      for (const f of eyes.face.detect(near).faceLandmarks.map((f) => inPixels(f, x - s / 2, y - s / 2, s, s))) if (!has(f[1].x, f[1].y, Math.abs(f[454].x - f[234].x))) list.push(f);
    }
    return list.filter((f) => Math.abs(f[454].x - f[234].x) + Math.abs(f[10].y - f[152].y) > 24);
  };
  // The detailed finder needs graphics hardware to be quick. Without it, a small one does the job in a tenth of the time.
  const pace = () => { let t = 0; for (let i = 0; i < 3; i++) { const a = performance.now(); eyes.people.segment(small).close(); t = performance.now() - a; } return t; };
  const lighten = async () => { if (care === 'quick' || (care !== 'best' && pace() > 110)) { end(eyes.people); eyes.people = await finder('selfie_segmenter', eyes.delegate); } };
  g.fillRect(0, 0, SIDE, SIDE); await lighten();
  // Now and then a whole person is missed in a picture, or a sheet of paper counts as part of them. Nobody shrinks or grows
  // that much from one picture to the next, so for a moment the last outline is trusted more.
  let tracks = [], last = { person: [], worn: [] }; const shares = (a, b) => Math.max(0, Math.min(a[0] + a[2], b[0] + b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[1] + a[3], b[1] + b[3]) - Math.max(a[1], b[1])) / (a[2] * a[3]), same = (a, b) => Math.max(shares(a, b), shares(b, a)) > 0.62; // of two people side by side, neither box holds most of the other
  // Spots where someone was stay on the list after a look that missed them, until a second's worth of closer looks finds nobody.
  const lost = new WeakMap(), joined = (now, keep, looked = false) => [...now, ...(keep ? boxes : []).filter((b) => { if (now.some((n) => same(b, n))) return false; if (looked) lost.set(b, (lost.get(b) || 0) + 1); return !(lost.get(b) > 24); })].slice(0, 5);
  const settle = (person, worn) => {
    const R = 7, near = [[0, 0], [R, 0], [-R, 0], [0, R], [0, -R], [5, 5], [-5, 5], [5, -5], [-5, -5]], old = last.person, left = [...boxes], next = [];
    const each = (b, f) => { const x0 = Math.floor(b[0] * OUT), x1 = Math.min(OUT, Math.ceil((b[0] + b[2]) * OUT)), y0 = Math.floor(b[1] * OUT), y1 = Math.min(OUT, Math.ceil((b[1] + b[3]) * OUT)); for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) f(y * OUT + x, x, y); };
    const sizeIn = (b) => { let n = 0; each(b, (i) => { if (person[i] > 127) n++; }); return n; };
    for (const t of tracks) {
      const at = left.findIndex((b) => same(t.box, b)), box = at < 0 ? t.box : left.splice(at, 1)[0], size = sizeIn(box), odd = t.seen > 2 && t.held < 10 ? size / t.usual : 1;
      if (odd < 0.7) { each(t.box, (i) => { if (old[i] > person[i]) { person[i] = old[i]; worn[i] = last.worn[i]; } }); next.push({ ...t, held: t.held + 1 }); }
      else if (odd > 1.3) { each(box, (i, x, y) => { if (person[i] > 40 && !near.some(([a, c]) => x + a >= 0 && x + a < OUT && y + c >= 0 && y + c < OUT && old[i + a + c * OUT] > 127)) person[i] = 0; }); next.push({ ...t, box, held: t.held + 1 }); }
      else if (size > 80) next.push({ box, usual: t.held < 10 ? t.usual * 0.75 + size * 0.25 : size, seen: t.seen + 1, held: 0 });
    }
    tracks = [...next, ...left.map((box) => ({ box, usual: sizeIn(box), seen: 1, held: 0 }))].slice(0, 8);
  };
  let before = [];
  // `parts`: which parts of the picture to look at one by one, for people further away. `follow`: this picture comes right
  // after the last one, so one closer look at where everyone just was is enough. `only`: just look at that one part.
  function look(picture, { parts = [], follow = false, wantFaces = false, only = null } = {}) {
    const all = new Float32Array(OUT * OUT * 2);
    if (only) { lay(all, ask(picture, only), only, false); const person = new Uint8ClampedArray(OUT * OUT); for (let i = 0; i < person.length; i++) person[i] = all[i * 2] * 255; return { mask: { w: OUT, h: OUT, person } }; }
    count = follow ? count + 1 : 0;
    if (!follow || !boxes.length || count % 8 === 0) {
      lay(all, ask(picture, [0, 0, 1, 1]), [0, 0, 1, 1], true);
      for (const p of parts) { const more = new Float32Array(all.length); lay(more, ask(picture, p), p, false); for (let i = 0; i < all.length; i++) all[i] = Math.max(all[i], more[i]); }
      const sure = new Uint8Array(OUT * OUT); for (let i = 0; i < sure.length; i++) sure[i] = all[i * 2] * 255; boxes = joined(closeUps(sure, OUT), follow);
    }
    for (const b of boxes) lay(all, ask(picture, b), b, false);
    const person = new Uint8ClampedArray(OUT * OUT), worn = new Uint8ClampedArray(OUT * OUT); for (let i = 0; i < person.length; i++) { person[i] = all[i * 2] * 255; worn[i] = all[i * 2 + 1] * 255; }
    dropSpecks(person, OUT, OUT, 0.06);
    if (follow) settle(person, worn); else { tracks = []; settle(person, worn); } last = { person: person.slice(), worn: worn.slice() }; // copies, because these are handed over to the page
    // Everyone is followed. Someone who can't be seen for a moment is still looked for in the same spot.
    if (boxes.length) { const now = closeUps(person, OUT); for (const b of now) lost.delete(b); boxes = joined(now, true, true); }
    if (!follow) before = []; const found = wantFaces ? faces(picture, person, before) : null; if (found) before = found;
    return { mask: { w: OUT, h: OUT, person, worn }, faces: found };
  }
  // Some graphics hardware only fails once there is something to see. Then it carries on without it.
  return async (picture, o) => { try { return look(picture, o); } catch (e) { if (eyes?.delegate !== 'GPU') throw e; console.warn(e); shut(); eyes = await open('CPU'); await lighten(); boxes = []; return look(picture, { ...o, follow: false }); } };
}

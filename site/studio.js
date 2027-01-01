// Finds the people, their clothes and their faces in the pictures of a video, with Google's MediaPipe on the visitor's
// device. It normally runs beside the page (see look-worker.js). look.js does the same job for the live camera.
import { FaceLandmarker, ImageSegmenter } from './vendor/vision/vision.js';
import { toolbox, surface, softwareOnly } from './look.js';
import { agree, closeUps, dropSpecks, headSpots } from './lib/plan.js';

const SIDE = 256, OUT = 512;
// `care`: 'best' always uses the detailed person finder, 'quick' the small one. Otherwise it depends on how fast this device is.
export async function openStudio(care = 'auto') {
  const { make, end } = await toolbox(), small = surface(SIDE, SIDE), near = surface(256, 256), g = small.getContext('2d', { willReadFrequently: true });
  const finder = (name, delegate) => make(ImageSegmenter, `${name}.tflite`, delegate, { runningMode: 'IMAGE', outputConfidenceMasks: true, outputCategoryMask: false });
  const open = async (delegate) => ({ delegate, people: await finder('selfie_multiclass_256x256', delegate), face: await make(FaceLandmarker, 'face_landmarker.task', delegate, { runningMode: 'IMAGE', numFaces: 4, minFaceDetectionConfidence: 0.45, minFacePresenceConfidence: 0.5 }) });
  let eyes = null, boxes = [], count = 0;
  const shut = () => { end(eyes?.people); end(eyes?.cloth); end(eyes?.second); end(eyes?.face); eyes = null; };
  if (!softwareOnly()) try { eyes = await open('GPU'); } catch (e) { console.warn(e); shut(); }
  eyes ||= await open('CPU');

  // How sure it is that each dot of one part of the picture is a person, and that it is clothes: whatever isn't skin, face or
  // hair. Asking for clothes themselves leaves holes in busy or badly lit ones.
  const ask = (picture, [x, y, w, h]) => {
    g.drawImage(picture, x * picture.width, y * picture.height, w * picture.width, h * picture.height, 0, 0, SIDE, SIDE);
    const r = eyes.people.segment(small);
    try {
      const m = r.confidenceMasks, first = m[0].getAsFloat32Array().slice(); if (m.length > 1) { const [hair, skin, face] = [1, 2, 3].map((k) => m[k].getAsFloat32Array()), worn = new Float32Array(first.length); for (let i = 0; i < worn.length; i++) worn[i] = Math.max(0, 1 - 1.15 * (hair[i] + skin[i] + face[i])); 
        // Each finder misses things that the other one sees, such as a white dress in front of a white wall, so both are asked.
        if (eyes.second) { const also = eyes.second.segment(small), n = also.confidenceMasks[0].getAsFloat32Array(), two = new Float32Array(n.length), alive = new Float32Array(n.length); for (let i = 0; i < n.length; i++) { first[i] = 1 - first[i]; alive[i] = hair[i] + skin[i] + face[i]; two[i] = Math.min(1, Math.max(0, (n[i] - 0.3) / 0.35)); } also.close(); const sum = agree(first, two, SIDE, alive); for (let i = 0; i < n.length; i++) first[i] = 1 - sum[i]; }
        return { back: first, worn }; }
      for (let i = 0; i < first.length; i++) first[i] = 1 - first[i]; return { back: first, worn: null }; // the small one only knows people
    } finally { r.close(); }
  };
  // Lays one answer over the whole picture. Answers are poor along a part's own edges, so those fade into what was there.
  const lay = (all, a, [x, y, w, h], whole) => {
    const x0 = Math.max(0, Math.floor(x * OUT)), x1 = Math.min(OUT, Math.ceil((x + w) * OUT)), y0 = Math.max(0, Math.floor(y * OUT)), y1 = Math.min(OUT, Math.ceil((y + h) * OUT));
    const back = a.back, worn = a.worn, invW = SIDE / w, invH = SIDE / h;
    for (let j = y0; j < y1; j++) {
      const v = Math.min(SIDE - 1.001, Math.max(0, ((j + 0.5) / OUT - y) * invH - 0.5)), v0 = v | 0, fv = v - v0, iv = 1 - fv;
      const ey = Math.min(y > 0 ? v / 12 : 1, y + h < 0.99 ? (SIDE - v) / 12 : 1), row = v0 * SIDE, low = v0 < SIDE - 1 ? SIDE : 0, rowOut = j * OUT;
      for (let i = x0; i < x1; i++) {
        const u = Math.min(SIDE - 1.001, Math.max(0, ((i + 0.5) / OUT - x) * invW - 0.5)), u0 = u | 0, fu = u - u0, iu = 1 - fu;
        const k = row + u0, kr = k + (u0 < SIDE - 1 ? 1 : 0), kl = k + low, klr = kr + low;
        const b = (back[k] * iu + back[kr] * fu) * iv + (back[kl] * iu + back[klr] * fu) * fv;
        const c = worn ? (worn[k] * iu + worn[kr] * fu) * iv + (worn[kl] * iu + worn[klr] * fu) * fv : 0;
        const p = 1 - b, n = (rowOut + i) * 2;
        if (whole) { all[n] = p; all[n + 1] = c; }
        else { const e = Math.min(1, ey, x > 0 ? u / 12 : 1, x + w < 0.99 ? (SIDE - u) / 12 : 1), ie = 1 - e; all[n] = all[n] * ie + p * e; all[n + 1] = all[n + 1] * ie + c * e; }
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
  // It is the only one that knows clothes, so it stays around for those and has a look now and then.
  const lighten = async () => { if (care === 'quick' || (care !== 'best' && pace() > 110)) { eyes.cloth = eyes.people; eyes.people = await finder('selfie_segmenter', eyes.delegate); } else eyes.second = await finder('selfie_segmenter', eyes.delegate); };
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
  // On a device that can't ask the detailed finder for every picture, it gets a look every few pictures. In between, what it knew
  // better about people and clothes is kept, wherever the picture still looks the same. `all` is what the small one just said.
  let sewn = null;
  const PX = 256, tiny = surface(PX, PX), sight = (picture) => { const t = tiny.getContext('2d', { willReadFrequently: true }); t.drawImage(picture, 0, 0, PX, PX); return t.getImageData(0, 0, PX, PX).data; };
  const detail = (picture, all, fresh) => {
    const list = boxes.length ? boxes : [[0, 0, 1, 1]], pair = (b) => sewn.boxes.find((o) => same(o, b)), px = sight(picture);
    if (fresh || !sewn || sewn.age >= 3 || sewn.boxes.length !== list.length) {
      const was = all.slice(), quick = eyes.people; Object.assign(eyes, { people: eyes.cloth, second: quick }); try { for (const b of list) lay(all, ask(picture, b), b, b[2] === 1 && b[3] === 1); } finally { Object.assign(eyes, { people: quick, second: null }); }
      const worn = new Float32Array(OUT * OUT), better = new Float32Array(OUT * OUT); for (let i = 0; i < worn.length; i++) { worn[i] = all[i * 2 + 1]; better[i] = all[i * 2] - was[i * 2]; } sewn = { worn, better, px, boxes: list, age: 0 };
      sewn.dyes = list.map((b) => { const sum = [0, 0, 0]; let n = 0; for (let y = Math.floor(b[1] * PX); y < Math.min(PX, (b[1] + b[3]) * PX); y++) for (let x = Math.floor(b[0] * PX); x < Math.min(PX, (b[0] + b[2]) * PX); x++) if (worn[Math.floor((y + 0.5) * OUT / PX) * OUT + Math.floor((x + 0.5) * OUT / PX)] > 0.85) { const k = (y * PX + x) * 4; for (let c = 0; c < 3; c++) sum[c] += px[k + c]; n++; } return n ? sum.map((v) => v / n) : null; }); return;
    }
    sewn.age++;
    // The colour of everybody's cheeks tells a hand that moves in front of a shirt from the shirt.
    const tone = (i) => { const y = px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11 + 12; return [px[i] / y, px[i + 2] / y]; }, spot = (p) => (Math.min(PX - 1, Math.max(0, Math.floor((p.y / picture.height) * PX))) * PX + Math.min(PX - 1, Math.max(0, Math.floor((p.x / picture.width) * PX)))) * 4;
    const middle = (l) => l.sort((a, b) => a - b)[1], cheeks = before.map((f) => { const at = [50, 280, 151].map((k) => spot(f[k])), t = at.map(tone); return { x: f[1].x / picture.width, t: [0, 1].map((k) => middle(t.map((c) => c[k]))), rgb: [0, 1, 2].map((k) => middle(at.map((i) => px[i + k]))) }; }), far = (k, c) => Math.hypot(px[k] - c[0], px[k + 1] - c[1], px[k + 2] - c[2]);
    for (const b of list) {
      const o = pair(b) || b, dye = sewn.dyes[sewn.boxes.indexOf(o)], kx = o[2] / b[2], ky = o[3] / b[3], x1 = Math.min(OUT, Math.ceil((b[0] + b[2]) * OUT)), y1 = Math.min(OUT, Math.ceil((b[1] + b[3]) * OUT)), mid = b[0] + b[2] / 2, cheek = cheeks.reduce((a, c) => (!a || Math.abs(c.x - mid) < Math.abs(a.x - mid) ? c : a), null);
      for (let y = Math.floor(b[1] * OUT); y < y1; y++) for (let x = Math.floor(b[0] * OUT); x < x1; x++) {
        const i = y * OUT + x, k = ((y * PX / OUT | 0) * PX + (x * PX / OUT | 0)) * 4, moved = Math.abs(px[k] - sewn.px[k]) + Math.abs(px[k + 1] - sewn.px[k + 1]) + Math.abs(px[k + 2] - sewn.px[k + 2]) > 48;
        if (!moved) all[i * 2] = Math.min(1, Math.max(0, all[i * 2] + sewn.better[i])); if (all[i * 2] < 0.15) { all[i * 2 + 1] = 0; continue; }
        let worn = sewn.worn[Math.min(OUT - 1, Math.max(0, Math.round((y / OUT - b[1]) * ky * OUT + o[1] * OUT))) * OUT + Math.min(OUT - 1, Math.max(0, Math.round((x / OUT - b[0]) * kx * OUT + o[0] * OUT)))] || 0;
        if (moved && worn > 0.3 && cheek && dye) { const t = tone(k); if (far(k, cheek.rgb) < far(k, dye) * 0.6 && Math.abs(t[0] - cheek.t[0]) < 0.1 && Math.abs(t[1] - cheek.t[1]) < 0.1) worn = 0; }
        all[i * 2 + 1] = Math.max(all[i * 2 + 1], worn);
      }
    }
  };
  let before = [];
  // `parts`: which parts of the picture to look at one by one, for people further away. `follow`: this picture comes right
  // after the last one, so one closer look at where everyone just was is enough. `only`: just look at that one part.
  function look(picture, { parts = [], follow = false, wantFaces = false, wantClothes = false, only = null } = {}) {
    const all = new Float32Array(OUT * OUT * 2);
    if (only) { lay(all, ask(picture, only), only, false); const person = new Uint8ClampedArray(OUT * OUT); for (let i = 0; i < person.length; i++) person[i] = all[i * 2] * 255; return { mask: { w: OUT, h: OUT, person } }; }
    count = follow ? count + 1 : 0;
    if (!follow || !boxes.length || count % 8 === 0) {
      lay(all, ask(picture, [0, 0, 1, 1]), [0, 0, 1, 1], true);
      for (const p of parts) { const more = new Float32Array(all.length); lay(more, ask(picture, p), p, false); for (let i = 0; i < all.length; i++) all[i] = Math.max(all[i], more[i]); }
      const sure = new Uint8Array(OUT * OUT); for (let i = 0; i < sure.length; i++) sure[i] = all[i * 2] * 255; boxes = joined(closeUps(sure, OUT), follow);
    }
    for (const b of boxes) lay(all, ask(picture, b), b, false);
    if (eyes.cloth && wantClothes) detail(picture, all, !follow);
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

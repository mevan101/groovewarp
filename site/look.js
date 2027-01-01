// Finds hands, a face and people in one picture with Google's MediaPipe, on the visitor's device.
// It normally runs beside the page (see look-worker.js), so the page never has to wait for it.
import { HandLandmarker, FaceLandmarker, ImageSegmenter } from './vendor/vision/vision.js';
import { Follow, faceSpots, isHand, onlyPeople, steadyFrame } from './lib/hands.js';

const at = (f) => new URL(f, import.meta.url).href;
// Beside the page the browser only takes scripts written as modules; on the page itself, only the other kind.
const kind = typeof WorkerGlobalScope !== 'undefined' ? 'module_internal' : 'internal';
const FILES = { wasmLoaderPath: at(`./vendor/vision/vision_wasm_${kind}.js`), wasmBinaryPath: at(`./vendor/vision/vision_wasm_${kind}.wasm`) };
export const surface = (w, h) => { if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h); return Object.assign(document.createElement('canvas'), { width: w, height: h }); };
// The mask is worked out at this many dots along the longer side.
const MASK = 320, CLOSE = 416, NEAR = 320;

// The lines between face points, as pairs. In the whole net, three in a row make a triangle.
export const MESH = Object.fromEntries(['TESSELATION', 'FACE_OVAL', 'LEFT_EYE', 'RIGHT_EYE', 'LEFT_EYEBROW', 'RIGHT_EYEBROW', 'LIPS'].map((n) => [n, FaceLandmarker[`FACE_LANDMARKS_${n}`].map((l) => [l.start, l.end])]));

// Some devices only pretend to have graphics hardware. That is slower, and can stop the trackers.
export const softwareOnly = () => { try { const g = surface(1, 1).getContext('webgl2'), x = g.getExtension('WEBGL_debug_renderer_info'); const name = g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER); g.getExtension('WEBGL_lose_context')?.loseContext(); return /swiftshader|llvmpipe|software|basic render/i.test(name); } catch { return true; } };
// The files behind the finders, with their sizes. The browser keeps them, so another visit starts at once, also without a connection.
export const SIZES = { 'models/hand_landmarker.task': 7819105, 'models/face_landmarker.task': 3758596, 'models/selfie_segmenter.tflite': 249537, 'models/selfie_multiclass_256x256.tflite': 16371837, 'models/room.tflite': 4647817, 'vendor/vision/vision_wasm_module_internal.wasm': 11153641 };
const got = {}, coming = {};
// How much of these files has arrived, from 0 to 1.
const share = (names) => names.reduce((s, n) => s + Math.min(got[n] || 0, SIZES[n]), 0) / names.reduce((s, n) => s + SIZES[n], 0);
async function fetchFile(name, tell) {
  const url = at(`./${name}`), shelf = await self.caches?.open('groovewarp-finders').catch(() => null);
  const kept = await shelf?.match(url).then((r) => r?.arrayBuffer()).catch(() => null); if (kept?.byteLength === SIZES[name]) { got[name] = SIZES[name]; return new Uint8Array(kept); }
  const r = await fetch(url, shelf ? { cache: 'no-store' } : {}); if (!r.ok) throw new Error(`${name}: ${r.status}`);
  const out = new Uint8Array(SIZES[name]), from = r.body.getReader(); let n = 0;
  for (;;) { const { done, value } = await from.read(); if (done) break; if (n + value.length > out.length) throw new Error(`${name} is too long`); out.set(value, n); n += value.length; got[name] = n; tell?.(); }
  if (n !== out.length) throw new Error(`${name} was cut off`);
  shelf?.put(url, new Response(out.slice())).catch(() => {}); // a full disk is no reason to stop
  return out;
}
const grab = (name, tell) => (coming[name] ||= fetchFile(name, tell).finally(() => { delete coming[name]; }));
// The engine under the finders is only prepared once for all of them.
let engine = null;
const shared = async () => { const code = await (engine ||= grab('vendor/vision/vision_wasm_module_internal.wasm').then((b) => WebAssembly.compile(b)).catch((e) => { engine = null; throw e; })); return { instantiateWasm: (imports, ok) => { WebAssembly.instantiate(code, imports).then((i) => ok(i, code)); return {}; } }; };

// How to start and end a finder.
export async function toolbox() {
  // A module only runs once, and the library throws its starter away after each use, so it is handed back here.
  const starter = kind === 'module_internal' ? (await import(FILES.wasmLoaderPath)).default : null;
  // Every finder needs its own link to the graphics chip. Beside the page a browser allows only four at once and silently
  // cuts off the oldest, which then finds nothing or stops. So there are never more than four, and each is ended here.
  // Some browsers have loose canvases that can't use the graphics chip, so on the page an ordinary one is handed over.
  const link = () => (typeof document === 'undefined' ? surface(1, 1) : document.createElement('canvas'));
  const unlink = (c) => c?.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
  const make = async (Kind, model, delegate, o) => { const modelAssetBuffer = await grab(`models/${model}`); if (starter) { self.ModuleFactory = starter; self.Module = await shared(); } const canvas = link(), t = await Kind.createFromOptions(FILES, { canvas, baseOptions: { modelAssetBuffer, delegate }, ...o }); return Object.assign(t, { link: canvas }); };
  const end = (t) => { if (!t) return; try { t.close(); } catch { /* it had already stopped */ } try { unlink(t.link); } catch { /* already gone */ } };
  return { make, end };
}

// `known` is what this device turned out to do best on an earlier visit, and `tell` hears how much has arrived.
export async function openEyes(known = {}, tell = () => {}) {
  // Everything that is needed to begin comes at the same time. The big person finder follows later.
  const first = ['models/hand_landmarker.task', 'models/face_landmarker.task', 'models/selfie_segmenter.tflite', ...(kind === 'module_internal' ? ['vendor/vision/vision_wasm_module_internal.wasm'] : [])], said = () => tell(share(first));
  for (const n of first) (n.endsWith('.wasm') ? (engine ||= grab(n, said).then((b) => WebAssembly.compile(b)).catch((e) => { engine = null; throw e; })) : grab(n, said)).catch(() => {});
  const { make, end } = await toolbox();
  const small = { a: surface(2, 2), b: surface(NEAR, NEAR), c: surface(16, 16), d: surface(2, 2), e: surface(2, 2), f: surface(2, 2) };
  const all = async (delegate) => ({
    delegate,
    // This one follows hands from picture to picture, which holds on to fists, quick hands and hands far away much better than finding them anew each time.
    // It has to be fairly sure, or necks and arms are taken for hands.
    hands: await make(HandLandmarker, 'hand_landmarker.task', delegate, { runningMode: 'VIDEO', numHands: 2, minHandDetectionConfidence: 0.4, minHandPresenceConfidence: 0.55, minTrackingConfidence: 0.5 }),
    face: await make(FaceLandmarker, 'face_landmarker.task', delegate, { runningMode: 'VIDEO', numFaces: 1, minFaceDetectionConfidence: 0.4, minFacePresenceConfidence: 0.45 }),
    people: await make(ImageSegmenter, 'selfie_segmenter.tflite', delegate, { runningMode: 'VIDEO', outputConfidenceMasks: true, outputCategoryMask: false }), simple: true,
  });
  let clock = 0, eyes, looks = 0, gain = 0, cost = 0, faces = [], mask = null, lastFace = null, zone = null, held = null, frame = null;
  const tick = () => (clock = Math.max(clock + 1, Math.round(performance.now())));
  const shut = (e) => { for (const k of ['hands', 'face', 'people', 'second']) end(e?.[k]); };
  const fit = (picture, side) => { const k = Math.min(1, side / Math.max(picture.width, picture.height)); return [Math.round(picture.width * k), Math.round(picture.height * k)]; };

  // Everyone in the picture, as one number per dot, and what kind of thing each dot is.
  const people = (whole) => {
    // Someone further away is looked at closer, or their arms and legs would be only a few dots wide. Now and then the whole picture is checked for others.
    const part = zone && !eyes.simple && looks % 8 ? zone : null, picture = part ? { width: part[2], height: part[3] } : whole;
    const [w, h] = fit(picture, MASK); if (small.a.width !== w || small.a.height !== h) { small.a.width = w; small.a.height = h; }
    small.a.getContext('2d', { willReadFrequently: true }).drawImage(whole, part ? part[0] : 0, part ? part[1] : 0, picture.width, picture.height, 0, 0, w, h);
    const r = eyes.people.segmentForVideo(small.a, tick());
    try {
      // The quick model sees the cropped picture too. Put its mask back in whole-picture
      // coordinates just like the detailed model, or a close look gets stretched over the frame.
      if (eyes.simple) return stay(spread(simple(r.confidenceMasks[0], picture, part), part, whole));
      const back = r.confidenceMasks[0], sure = back.getAsFloat32Array(), kind = r.categoryMask.getAsUint8Array().slice(), data = new Uint8ClampedArray(sure.length);
      for (let i = 0; i < data.length; i++) data[i] = (1 - sure[i]) * 255;
      // Each finder misses things that the other one sees, so what the small one is sure of is added without dragging background halos in.
      const also = eyes.second?.segmentForVideo(small.a, tick());
      if (also) { const m = also.confidenceMasks[0].getAsFloat32Array(); for (let i = 0; i < data.length; i++) if (m[i] > 0.35 && (data[i] > 35 || m[i] > 0.65)) data[i] = Math.max(data[i], Math.min(1, (m[i] - 0.35) / 0.35) * 255); also.close(); }
      return stay(spread({ w: back.width, h: back.height, data, kind }, part, whole));
    } finally { r.close(); }
  };
  // Puts a closer look back where it belongs in the whole picture at a fixed resolution so outline canvases never thrash size.
  const spread = (m, part, whole) => {
    if (!part) return m; const [w, h] = fit(whole, MASK), kx = w / whole.width, ky = h / whole.height, out = { w, h, data: new Uint8ClampedArray(w * h), kind: new Uint8Array(w * h) };
    for (let y = Math.max(0, Math.ceil(part[1] * ky)); y < Math.min(h, (part[1] + part[3]) * ky); y++) for (let x = Math.max(0, Math.ceil(part[0] * kx)); x < Math.min(w, (part[0] + part[2]) * kx); x++) {
      const i = Math.min(m.h - 1, Math.floor(((y / ky - part[1]) / part[3]) * m.h)) * m.w + Math.min(m.w - 1, Math.floor(((x / kx - part[0]) / part[2]) * m.w)); out.data[y * w + x] = m.data[i]; out.kind[y * w + x] = m.kind[i];
    }
    return out;
  };
  // Non-recursive temporal persistence: stores the raw mask before blending so moving limbs never leave long ghost trails.
  const stay = (m) => {
    const now = performance.now() / 1000, keep = held ? Math.exp((held.at - now) * 5.5) : 0, raw = m.data.slice();
    if (keep > 0.2) {
      if (held.w === m.w && held.h === m.h) {
        for (let i = 0; i < m.data.length; i++) if (held.data[i] > 140 && m.data[i] > 24 && m.data[i] < held.data[i]) m.data[i] = Math.max(m.data[i], held.data[i] * keep);
      } else {
        const kx = held.w / m.w, ky = held.h / m.h;
        for (let y = 0; y < m.h; y++) {
          const hy = Math.min(held.h - 1, Math.floor(y * ky)) * held.w, my = y * m.w;
          for (let x = 0; x < m.w; x++) {
            const hi = hy + Math.min(held.w - 1, Math.floor(x * kx)), mi = my + x;
            if (held.data[hi] > 140 && m.data[mi] > 24 && m.data[mi] < held.data[hi]) m.data[mi] = Math.max(m.data[mi], held.data[hi] * keep);
          }
        }
      }
    }
    held = { at: now, w: m.w, h: m.h, data: raw }; return m;
  };
  // Where to look closer next time: around everyone and any tracked hands, with room for arms. Null when they fill most of the picture.
  const around = ({ w, h, data }, W, H, tracked = []) => {
    let x0 = w, x1 = 0, y0 = h, y1 = 0, n = 0; for (let i = 0; i < data.length; i++) if (data[i] > 127) { const x = i % w, y = (i - x) / w; n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (n < w * h * 0.002) return null;
    const kx = w / W, ky = h / H;
    for (const hand of tracked) for (const p of hand) { const x = p.x * kx, y = p.y * ky; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const tall = y1 - y0 + 1, wide = x1 - x0 + 1, px = Math.max(tall * 0.3, wide * 0.25), py = tall * 0.14, b = [Math.max(0, x0 - px), Math.max(0, y0 - py), Math.min(w, x1 + px), Math.min(h, y1 + py)], k = W / w;
    return ((b[2] - b[0]) * (b[3] - b[1])) / (w * h) < 0.62 ? [b[0] * k, b[1] * k, (b[2] - b[0]) * k, (b[3] - b[1]) * k] : null;
  };
  // The small person finder doesn't say what is skin, so that is judged by the colour of the person's own cheeks.
  const simple = (m, picture, part) => {
    const sure = m.getAsFloat32Array(), w = m.width, h = m.height, data = new Uint8ClampedArray(sure.length), kind = new Uint8Array(sure.length), f = follow.last?.points;
    for (let i = 0; i < data.length; i++) { const k = Math.min(1, Math.max(0, (sure[i] - 0.12) / 0.5)); data[i] = 255 * k * k * (3 - 2 * k); } // it is often unsure about sleeves
    if (f && small.a.width === w) {
      const px = small.a.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data, ox = part?.[0] || 0, oy = part?.[1] || 0, kx = w / picture.width, ky = h / picture.height;
      const point = (p) => [Math.min(w - 1, Math.max(0, Math.round((p.x - ox) * kx))), Math.min(h - 1, Math.max(0, Math.round((p.y - oy) * ky)))];
      const tone = (i) => { const [r, g, b] = [px[i * 4], px[i * 4 + 1], px[i * 4 + 2]], y = r * 0.3 + g * 0.59 + b * 0.11 + 12; return [r / y, b / y]; };
      const cheek = [50, 280, 151].map((n) => { const [x, y] = point(f[n]); return tone(y * w + x); }), mine = [0, 1].map((n) => cheek.map((c) => c[n]).sort((a, b) => a - b)[1]);
      const [a, b, c, d] = [f[234], f[454], f[10], f[152]].map(point), [x0, x1, y0, y1] = [a[0], b[0], c[1], d[1]], edge = Math.abs(x1 - x0) * 0.2;
      // Hair is what is beside the head, and whatever has the colour of the spot just above the forehead.
      const over = Math.round(y0 - (y1 - y0) * 0.12) * w + Math.round((x0 + x1) / 2), hair = over >= 0 && over < data.length && data[over] > 120 ? [px[over * 4], px[over * 4 + 1], px[over * 4 + 2]] : null;
      for (let i = 0; i < data.length; i++) if (data[i] > 60) { const x = i % w, y = (i - x) / w, t = tone(i); kind[i] = x > Math.min(x0, x1) - edge && x < Math.max(x0, x1) + edge && y > y0 - edge && y < y1 + edge * 2 ? 3 : Math.abs(t[0] - mine[0]) < 0.13 && Math.abs(t[1] - mine[1]) < 0.13 ? 2 : (y < y1 + edge && x > Math.min(x0, x1) - edge * 4 && x < Math.max(x0, x1) + edge * 4) || (hair && Math.hypot(px[i * 4] - hair[0], px[i * 4 + 1] - hair[1], px[i * 4 + 2] - hair[2]) < 26 && y < y1 + (y1 - y0) * 1.2) ? 1 : 0; }
    }
    return { w, h, data, kind, simple: true };
  };
  // When even the brightest parts are dark, the trackers get a brighter copy. The picture on the page stays as it is.
  const brighten = (picture) => {
    // While it counts as dark, or has only just begun, every look checks again: cameras start with a black picture, and a room that
    // is brightened by mistake hides everybody in it.
    if (gain || looks < 12 || looks % 6 === 0) { const g = small.c.getContext('2d', { willReadFrequently: true }); g.drawImage(picture, 0, 0, 16, 16); const d = g.getImageData(0, 0, 16, 16).data; const l = Array.from({ length: 256 }, (_, i) => d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11).sort((a, b) => a - b)[230]; const was = gain, edge = (n) => (was >= n ? 1.12 : 1); gain = l < 42 * edge(2) ? 2 : l < 84 * edge(1) ? 1 : 0; }
    if (!gain) return picture;
    if (small.d.width !== picture.width || small.d.height !== picture.height) { small.d.width = picture.width; small.d.height = picture.height; }
    const g = small.d.getContext('2d'); g.globalCompositeOperation = 'copy'; g.drawImage(picture, 0, 0); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < gain; i++) g.drawImage(small.d, 0, 0);
    return small.d;
  };
  const inPixels = (list, x, y, w, h) => list.map((p) => ({ x: x + p.x * w, y: y + p.y * h, z: p.z * w }));
  const handsIn = (picture, x, y, w, h) => { const r = eyes.hands.detectForVideo(picture, tick()); return r.landmarks.map((l, n) => inPixels(l, x, y, w, h).map((p, i) => { const q = r.worldLandmarks[n]?.[i]; return q ? { ...p, w: [q.x, q.y, q.z] } : p; })); };
  const closer = (picture, x, y, s) => { const g = small.b.getContext('2d'); g.fillStyle = '#777'; g.fillRect(0, 0, NEAR, NEAR); g.drawImage(picture, x, y, s, s, 0, 0, NEAR, NEAR); };
  const follow = new Follow();

  function look(picture, wantFace = true) {
    const began = performance.now(), W = picture.width, H = picture.height, seen = brighten(picture);
    // A slow device takes turns with the face, unless something is drawn on it ('always'), which would slip off. Hands and the outline are worked out for every picture.
    const slow = cost > 90;
    mask = people(seen);
    // Someone further away is looked at closer. When full-frame, downscale to 640px so MediaPipe doesn't upload/resize 1280x720 every frame.
    frame = steadyFrame(frame, zone, W, H);
    const crop = frame || [0, 0, W, H];
    const [pw, ph] = fit({ width: crop[2], height: crop[3] }, 640);
    let part = seen;
    if (frame || pw < W || ph < H) {
      if (small.e.width !== pw || small.e.height !== ph) { small.e.width = pw; small.e.height = ph; }
      small.e.getContext('2d').drawImage(seen, ...crop, 0, 0, pw, ph);
      part = small.e;
    }
    let hands = handsIn(part, ...crop).filter((h) => isHand(h, W, H));
    // If a cropped view missed hands that stretched outside the body box, check the whole picture (downscaled).
    if (frame && !hands.length && looks % 3 === 0) {
      const [fw, fh] = fit(seen, 640);
      if (small.e.width !== fw || small.e.height !== fh) { small.e.width = fw; small.e.height = fh; }
      small.e.getContext('2d').drawImage(seen, 0, 0, W, H, 0, 0, fw, fh);
      hands = handsIn(small.e, 0, 0, W, H).filter((h) => isHand(h, W, H));
      if (hands.length) frame = null;
    }
    let ranFace = false;
    if (!wantFace) faces = [];
    else if (wantFace === 'always' || !faces.length || (slow ? looks % 4 === 1 : looks % 3 === 1)) {
      ranFace = true;
      const see = (from, x, y, w, h) => eyes.face.detectForVideo(from, tick()).faceLandmarks.map((f) => inPixels(f, x, y, w, h));
      let faceSource = !frame && part !== seen ? part : seen;
      if (faceSource === seen && Math.max(W, H) > 640) {
        const [fw, fh] = fit(seen, 640);
        if (small.f.width !== fw || small.f.height !== fh) { small.f.width = fw; small.f.height = fh; }
        small.f.getContext('2d').drawImage(seen, 0, 0, W, H, 0, 0, fw, fh);
        faceSource = small.f;
      }
      faces = see(faceSource, 0, 0, W, H);
      // Small faces are found by looking closer.
      if (!faces.length) for (const [x, y, s] of faceSpots(mask, lastFace, [W, H])) { if (s < 16) continue; closer(seen, x, y, s); faces = see(small.b, x, y, s, s); if (faces.length) break; }
      lastFace = faces[0] || lastFace;
    }
    const now = performance.now(), took = now - began; if (++looks > 3) cost = cost ? cost * 0.85 + took * 0.15 : took;
    const face = !wantFace ? follow.face(null, now / 1000) : ranFace ? follow.face(faces[0] || null, now / 1000) : follow.last?.points || null;
    const k = mask.w / W, edges = face && [Math.min(face[234].x, face[454].x) * k, face[10].y * k, Math.max(face[234].x, face[454].x) * k, face[152].y * k];
    const data = onlyPeople(mask, edges), worn = new Uint8ClampedArray(data.length); for (let i = 0; i < worn.length; i++) { const c = mask.kind[i]; worn[i] = (eyes.simple ? (c === 1 || c === 2 || c === 3) : c !== 4) ? 0 : data[i]; } // clothes only (never background k===0 in multiclass)
    const trackedHands = follow.hands(hands, now / 1000);
    const outline = { w: mask.w, h: mask.h, data, worn }; zone = around(outline, W, H, trackedHands);
    return { hands: trackedHands, face, mask: outline, took, dark: gain, on: eyes.delegate + (eyes.simple ? ' small' : '') };
  }

  // Graphics hardware is usually far quicker, but not everywhere, so both are timed once and the better one stays. The next visit goes straight to it.
  const blank = surface(640, 360); blank.getContext('2d').fillRect(0, 0, 640, 360);
  const time = () => { let best = Infinity; for (let i = 0; i < 3; i++) { const t = performance.now(); eyes.face.detectForVideo(blank, tick()); eyes.hands.detectForVideo(blank, tick()); if (i) best = Math.min(best, performance.now() - t); } return best; };
  const start = async () => {
    if (known.delegate) try { eyes = await all(known.delegate); eyes.hands.detectForVideo(blank, tick()); return; } catch (e) { console.warn(e); shut(eyes); eyes = null; known = {}; }
    let quick = Infinity;
    if (!softwareOnly()) try { eyes = await all('GPU'); quick = time(); } catch (e) { console.warn(e); shut(eyes); eyes = null; }
    if (quick <= 70) return;
    const had = eyes; shut(had); eyes = null;
    try { eyes = await all('CPU'); if (had && time() > quick) { shut(eyes); eyes = null; } } catch (e) { shut(eyes); eyes = null; if (!had) throw e; }
    eyes ||= await all('GPU');
  };
  await start();
  // The detailed person finder also tells hair, skin and clothes apart. It is big, so it joins once everything runs, if the device is quick enough for it.
  const grow = async () => {
    const mine = eyes; if (known.small || !mine.simple) return known.small = true;
    const best = await make(ImageSegmenter, 'selfie_multiclass_256x256.tflite', mine.delegate, { runningMode: 'VIDEO', outputConfidenceMasks: true, outputCategoryMask: true });
    let took = Infinity; for (let i = 0; i < 3; i++) { const t = performance.now(); best.segmentForVideo(blank, tick()).close(); if (i) took = Math.min(took, performance.now() - t); await new Promise((r) => setTimeout(r)); } // hands go on in between
    if (took >= 75 || eyes !== mine) { end(best); known.small = eyes === mine; return known.small; }
    // Both together see the most, but only the quickest devices have time for that.
    const little = mine.people; Object.assign(mine, { people: best, simple: false }); if (took < 45) mine.second = little; else end(little); return false;
  };
  // Some graphics hardware only fails once there is something to see. Then it carries on without it.
  const safely = async (picture, wantFace) => {
    try { return look(picture, wantFace); } catch (e) {
      if (eyes.delegate !== 'GPU') throw e;
      console.warn(e); shut(eyes); known.small = true;
      eyes = await all('CPU'); mask = null; faces = []; lastFace = null; zone = null; held = null; frame = null; cost = 0; looks = 0;
      return { ...look(picture, wantFace), fallback: 'CPU' };
    }
  };
  return Object.assign(safely, { mesh: MESH, delegate: eyes.delegate, grow, close: () => shut(eyes) });
}

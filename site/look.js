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
// How to start and end a finder.
export async function toolbox() {
  // A module only runs once, and the library throws its starter away after each use, so it is handed back here.
  const starter = kind === 'module_internal' ? (await import(FILES.wasmLoaderPath)).default : null;
  // Every finder needs its own link to the graphics chip. Beside the page a browser allows only four at once and silently
  // cuts off the oldest, which then finds nothing or stops. So there are never more than four, and each is ended here.
  // Some browsers have loose canvases that can't use the graphics chip, so on the page an ordinary one is handed over.
  const link = () => (typeof document === 'undefined' ? surface(1, 1) : document.createElement('canvas'));
  const unlink = (c) => c?.getContext('webgl2')?.getExtension('WEBGL_lose_context')?.loseContext();
  const make = async (Kind, model, delegate, o) => { if (starter) self.ModuleFactory = starter; const canvas = link(), t = await Kind.createFromOptions(FILES, { canvas, baseOptions: { modelAssetPath: at(`./models/${model}`), delegate }, ...o }); return Object.assign(t, { link: canvas }); };
  const end = (t) => { if (!t) return; try { t.close(); } catch { /* it had already stopped */ } try { unlink(t.link); } catch { /* already gone */ } };
  return { make, end };
}

export async function openEyes() {
  const { make, end } = await toolbox();
  const small = { a: surface(2, 2), b: surface(NEAR, NEAR), c: surface(16, 16), d: surface(2, 2), e: surface(2, 2) };
  const all = async (delegate) => ({
    delegate,
    // This one follows hands from picture to picture, which holds on to fists, quick hands and hands far away much better than finding them anew each time.
    // It has to be fairly sure, or necks and arms are taken for hands.
    hands: await make(HandLandmarker, 'hand_landmarker.task', delegate, { runningMode: 'VIDEO', numHands: 2, minHandDetectionConfidence: 0.4, minHandPresenceConfidence: 0.55, minTrackingConfidence: 0.5 }),
    face: await make(FaceLandmarker, 'face_landmarker.task', delegate, { runningMode: 'IMAGE', numFaces: 1, minFaceDetectionConfidence: 0.4, minFacePresenceConfidence: 0.45 }),
    people: await make(ImageSegmenter, 'selfie_multiclass_256x256.tflite', delegate, { runningMode: 'VIDEO', outputConfidenceMasks: true, outputCategoryMask: true }),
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
    small.a.getContext('2d').drawImage(whole, part ? part[0] : 0, part ? part[1] : 0, picture.width, picture.height, 0, 0, w, h);
    const r = eyes.people.segmentForVideo(small.a, tick());
    try {
      // The quick model sees the cropped picture too. Put its mask back in whole-picture
      // coordinates just like the detailed model, or a close look gets stretched over the frame.
      if (eyes.simple) return stay(spread(simple(r.confidenceMasks[0], picture, part), part, whole));
      const back = r.confidenceMasks[0], sure = back.getAsFloat32Array(), kind = r.categoryMask.getAsUint8Array().slice(), data = new Uint8ClampedArray(sure.length);
      for (let i = 0; i < data.length; i++) data[i] = (1 - sure[i]) * 255;
      // Each finder misses things that the other one sees, so what the small one is sure of is added.
      const also = eyes.second?.segmentForVideo(small.a, tick());
      if (also) { const m = also.confidenceMasks[0].getAsFloat32Array(); for (let i = 0; i < data.length; i++) if (m[i] > 0.25) data[i] = Math.max(data[i], Math.min(1, (m[i] - 0.25) / 0.35) * 255); also.close(); }
      return stay(spread({ w: back.width, h: back.height, data, kind }, part, whole));
    } finally { r.close(); }
  };
  // Puts a closer look back where it belongs in the whole picture.
  const spread = (m, part, whole) => {
    if (!part) return m; const [w, h] = fit(whole, CLOSE), kx = w / whole.width, ky = h / whole.height, out = { w, h, data: new Uint8ClampedArray(w * h), kind: new Uint8Array(w * h) };
    for (let y = Math.max(0, Math.ceil(part[1] * ky)); y < Math.min(h, (part[1] + part[3]) * ky); y++) for (let x = Math.max(0, Math.ceil(part[0] * kx)); x < Math.min(w, (part[0] + part[2]) * kx); x++) {
      const i = Math.min(m.h - 1, Math.floor(((y / ky - part[1]) / part[3]) * m.h)) * m.w + Math.min(m.w - 1, Math.floor(((x / kx - part[0]) / part[2]) * m.w)); out.data[y * w + x] = m.data[i]; out.kind[y * w + x] = m.kind[i];
    }
    return out;
  };
  // Once a dot is known to be somebody, it takes a look that is quite sure of the room to lose it again. One doubtful look isn't enough.
  const stay = (m) => {
    const now = performance.now() / 1000, keep = held ? Math.exp((held.at - now) * 6) : 0; // for a moment, however often it looks
    if (keep > 0.3 && held.w === m.w && held.h === m.h) for (let i = 0; i < m.data.length; i++) if (held.data[i] > 120 && m.data[i] > 14 && m.data[i] < held.data[i]) m.data[i] = Math.max(m.data[i], held.data[i] * keep);
    held = { at: now, w: m.w, h: m.h, data: m.data.slice() }; return m;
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
      const px = small.a.getContext('2d').getImageData(0, 0, w, h).data, ox = part?.[0] || 0, oy = part?.[1] || 0, kx = w / picture.width, ky = h / picture.height;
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
    if (looks % 12 === 0) { const g = small.c.getContext('2d', { willReadFrequently: true }); g.drawImage(picture, 0, 0, 16, 16); const d = g.getImageData(0, 0, 16, 16).data; const l = Array.from({ length: 256 }, (_, i) => d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11).sort((a, b) => a - b)[230]; gain = l < 42 ? 2 : l < 84 ? 1 : 0; }
    if (!gain) return picture;
    if (small.d.width !== picture.width || small.d.height !== picture.height) { small.d.width = picture.width; small.d.height = picture.height; }
    const g = small.d.getContext('2d'); g.globalCompositeOperation = 'copy'; g.drawImage(picture, 0, 0); g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < gain; i++) g.drawImage(small.d, 0, 0);
    return small.d;
  };
  const inPixels = (list, x, y, w, h) => list.map((p) => ({ x: x + p.x * w, y: y + p.y * h, z: p.z * w }));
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
    let hands = eyes.hands.detectForVideo(part, tick()).landmarks.map((l) => inPixels(l, ...crop)).filter((h) => isHand(h, W, H));
    // If a cropped view missed hands that stretched outside the body box, check the whole picture (downscaled).
    if (frame && !hands.length && looks % 3 === 0) {
      const [fw, fh] = fit(seen, 640);
      if (small.e.width !== fw || small.e.height !== fh) { small.e.width = fw; small.e.height = fh; }
      small.e.getContext('2d').drawImage(seen, 0, 0, W, H, 0, 0, fw, fh);
      hands = eyes.hands.detectForVideo(small.e, tick()).landmarks.map((l) => inPixels(l, 0, 0, W, H)).filter((h) => isHand(h, W, H));
      if (hands.length) frame = null;
    }
    if (!wantFace) faces = [];
    else if (wantFace === 'always' || !faces.length || (slow ? looks % 4 === 1 : looks % 3 === 1)) {
      const see = (from, x, y, w, h) => eyes.face.detect(from).faceLandmarks.map((f) => inPixels(f, x, y, w, h));
      const faceSource = !frame && part !== seen ? part : seen;
      faces = see(faceSource, 0, 0, W, H);
      // Small faces are found by looking closer.
      if (!faces.length) for (const [x, y, s] of faceSpots(mask, lastFace, [W, H])) { if (s < 16) continue; closer(seen, x, y, s); faces = see(small.b, x, y, s, s); if (faces.length) break; }
      lastFace = faces[0] || lastFace;
    }
    const now = performance.now(), took = now - began; if (++looks > 3) cost = cost ? cost * 0.85 + took * 0.15 : took;
    const face = follow.face(faces[0] || null, now / 1000), k = mask.w / W, edges = face && [Math.min(face[234].x, face[454].x) * k, face[10].y * k, Math.max(face[234].x, face[454].x) * k, face[152].y * k];
    const data = onlyPeople(mask, edges), worn = new Uint8ClampedArray(data.length); for (let i = 0; i < worn.length; i++) { const k = mask.kind[i]; worn[i] = k === 1 || k === 2 || k === 3 ? 0 : data[i]; } // clothes: whatever of them isn't hair, skin or face
    const trackedHands = follow.hands(hands, now / 1000);
    const outline = { w: mask.w, h: mask.h, data, worn }; zone = around(outline, W, H, trackedHands);
    return { hands: trackedHands, face, mask: outline, took, dark: gain, on: eyes.delegate + (eyes.simple ? ' small' : '') };
  }

  // Graphics hardware is usually far quicker, but not everywhere, so both are timed and the better one stays.
  const time = () => { const c = surface(640, 360), best = [Infinity, Infinity]; c.getContext('2d').fillRect(0, 0, 640, 360); for (let i = 0; i < 3; i++) { const t = performance.now(); eyes.people.segmentForVideo(c, tick()).close(); const m = performance.now(); eyes.face.detect(c); eyes.hands.detectForVideo(c, tick()); if (i) { best[0] = Math.min(best[0], m - t); best[1] = Math.min(best[1], performance.now() - t); } } eyes.outline = best[0]; return best[1]; };
  let quick = Infinity;
  if (!softwareOnly()) try { eyes = await all('GPU'); quick = time(); } catch (e) { console.warn(e); shut(eyes); eyes = null; }
  if (quick > 70) {
    const had = eyes; shut(had); eyes = null;
    try { eyes = await all('CPU'); if (time() > quick) { shut(eyes); eyes = null; } } catch (e) { shut(eyes); eyes = null; if (!had) throw e; }
    if (!eyes) { eyes = await all('GPU'); time(); }
  }
  // Where the detailed person finder is slow, a much smaller one takes over; only run both on fast hardware.
  const lighten = async () => {
    const slow = eyes.outline >= 75; if (slow) end(eyes.people);
    if (!slow && eyes.outline >= 45) return;
    const quick = await make(ImageSegmenter, 'selfie_segmenter.tflite', eyes.delegate, { runningMode: 'VIDEO', outputConfidenceMasks: true, outputCategoryMask: false });
    if (slow) Object.assign(eyes, { people: quick, simple: true }); else eyes.second = quick;
  };
  await lighten();
  // Some graphics hardware only fails once there is something to see. Then it carries on without it.
  const safely = async (picture, wantFace) => {
    try { return look(picture, wantFace); } catch (e) {
      if (eyes.delegate !== 'GPU') throw e;
      console.warn(e); shut(eyes);
      eyes = await all('CPU'); time(); await lighten(); mask = null; faces = []; lastFace = null; zone = null; held = null; frame = null; cost = 0; looks = 0;
      return look(picture, wantFace);
    }
  };
  return Object.assign(safely, { mesh: MESH });
}

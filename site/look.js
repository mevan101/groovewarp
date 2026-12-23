// Finds hands, a face and people in one picture with Google's MediaPipe, on the visitor's device.
// It normally runs beside the page (see look-worker.js), so the page never has to wait for it.
import { HandLandmarker, FaceLandmarker, ImageSegmenter } from './vendor/vision/vision.js';
import { Follow, faceSpots, isHand, joinHands, missingHands, onlyPeople } from './lib/hands.js';

const at = (f) => new URL(f, import.meta.url).href;
// Beside the page the browser only takes scripts written as modules; on the page itself, only the other kind.
const kind = typeof WorkerGlobalScope !== 'undefined' ? 'module_internal' : 'internal';
const FILES = { wasmLoaderPath: at(`./vendor/vision/vision_wasm_${kind}.js`), wasmBinaryPath: at(`./vendor/vision/vision_wasm_${kind}.wasm`) };
export const surface = (w, h) => { if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h); return Object.assign(document.createElement('canvas'), { width: w, height: h }); };
// The mask is worked out at this many dots along the longer side.
const MASK = 320, NEAR = 320;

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
  const small = { a: surface(2, 2), b: surface(NEAR, NEAR), c: surface(16, 16), d: surface(2, 2) };
  const all = async (delegate) => ({
    delegate,
    hands: await make(HandLandmarker, 'hand_landmarker.task', delegate, { runningMode: 'IMAGE', numHands: 2, minHandDetectionConfidence: 0.35, minHandPresenceConfidence: 0.5 }),
    face: await make(FaceLandmarker, 'face_landmarker.task', delegate, { runningMode: 'IMAGE', numFaces: 1, minFaceDetectionConfidence: 0.4, minFacePresenceConfidence: 0.45 }),
    people: await make(ImageSegmenter, 'selfie_multiclass_256x256.tflite', delegate, { runningMode: 'VIDEO', outputConfidenceMasks: true, outputCategoryMask: true }),
  });
  let clock = 0, eyes, looks = 0, gain = 0, cost = 0, faces = [], mask = null, lastHands = [], lastFace = null;
  const tick = () => (clock = Math.max(clock + 1, Math.round(performance.now())));
  const shut = (e) => { for (const k of ['hands', 'face', 'people', 'second']) end(e?.[k]); };
  const fit = (picture, side) => { const k = Math.min(1, side / Math.max(picture.width, picture.height)); return [Math.round(picture.width * k), Math.round(picture.height * k)]; };

  // Everyone in the picture, as one number per dot, and what kind of thing each dot is.
  const people = (picture) => {
    const [w, h] = fit(picture, MASK); if (small.a.width !== w || small.a.height !== h) { small.a.width = w; small.a.height = h; }
    small.a.getContext('2d').drawImage(picture, 0, 0, w, h);
    const r = eyes.people.segmentForVideo(small.a, tick());
    try {
      if (eyes.simple) return simple(r.confidenceMasks[0], picture);
      const back = r.confidenceMasks[0], sure = back.getAsFloat32Array(), kind = r.categoryMask.getAsUint8Array().slice(), data = new Uint8ClampedArray(sure.length);
      for (let i = 0; i < data.length; i++) data[i] = (1 - sure[i]) * 255;
      // Each finder misses things that the other one sees, so what the small one is sure of is added.
      const also = eyes.second?.segmentForVideo(small.a, tick());
      if (also) { const m = also.confidenceMasks[0].getAsFloat32Array(); for (let i = 0; i < data.length; i++) if (m[i] > 0.6) data[i] = Math.max(data[i], Math.min(1, (m[i] - 0.6) / 0.25) * 255); also.close(); }
      return { w: back.width, h: back.height, data, kind };
    } finally { r.close(); }
  };
  // The small person finder doesn't say what is skin, so that is judged by the colour of the person's own cheeks.
  const simple = (m, picture) => {
    const sure = m.getAsFloat32Array(), w = m.width, h = m.height, data = new Uint8ClampedArray(sure.length), kind = new Uint8Array(sure.length), f = follow.last?.points;
    for (let i = 0; i < data.length; i++) { const k = Math.min(1, Math.max(0, (sure[i] - 0.12) / 0.5)); data[i] = 255 * k * k * (3 - 2 * k); } // it is often unsure about sleeves
    if (f && small.a.width === w) {
      const px = small.a.getContext('2d').getImageData(0, 0, w, h).data, k = w / picture.width, tone = (i) => { const [r, g, b] = [px[i * 4], px[i * 4 + 1], px[i * 4 + 2]], y = r * 0.3 + g * 0.59 + b * 0.11 + 12; return [r / y, b / y]; };
      const cheek = [50, 280, 151].map((n) => tone(Math.min(h - 1, Math.max(0, Math.round(f[n].y * k))) * w + Math.min(w - 1, Math.max(0, Math.round(f[n].x * k))))), mine = [0, 1].map((n) => cheek.map((c) => c[n]).sort((a, b) => a - b)[1]);
      const [x0, x1, y0, y1] = [f[234].x, f[454].x, f[10].y, f[152].y].map((v) => v * k), edge = Math.abs(x1 - x0) * 0.2;
      for (let i = 0; i < data.length; i++) if (data[i] > 60) { const x = i % w, y = (i - x) / w, t = tone(i); kind[i] = x > Math.min(x0, x1) - edge && x < Math.max(x0, x1) + edge && y > y0 - edge && y < y1 + edge * 2 ? 3 : Math.abs(t[0] - mine[0]) < 0.13 && Math.abs(t[1] - mine[1]) < 0.13 ? 2 : 0; }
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
    // A slow device takes turns with the face. Hands and the outline are worked out for every picture.
    const slow = cost > 90;
    mask = people(seen);
    const findHands = (from, x, y, w, h) => eyes.hands.detect(from).landmarks.map((l) => ({ hand: inPixels(l, x, y, w, h), side: from === small.b ? w : 0 })).filter((f) => isHand(f.hand, W, H));
    let known = findHands(seen, 0, 0, W, H);
    // Hands that are small or at an odd angle are found by looking again, closer: where one just was, and where there is skin but no hand yet.
    if (known.length < 2) {
      const all = missingHands(mask, known.map((k) => k.hand), lastHands, [W, H], [1.6, 2.6, 2, 3.4][looks % 4]), n = slow && !lastHands.length ? 1 : 2, from = lastHands.length ? 0 : (looks >> 2) % Math.max(1, all.length), found = [];
      for (const [x, y, s] of [...all.slice(from), ...all.slice(0, from)].slice(0, n)) { closer(seen, x, y, s); found.push(...findHands(small.b, x, y, s, s)); }
      const both = joinHands(known.map((k) => k.hand), found.map((k) => k.hand)); known = [...known, ...found].filter((k) => both.includes(k.hand));
    }
    lastHands = known; const hands = known.map((k) => k.hand);
    if (wantFace && (!slow || looks % 2 === 1 || !faces.length)) {
      const see = (from, x, y, w, h) => eyes.face.detect(from).faceLandmarks.map((f) => inPixels(f, x, y, w, h));
      faces = see(seen, 0, 0, W, H);
      // Small faces are found by looking closer.
      if (!faces.length) for (const [x, y, s] of faceSpots(mask, lastFace, [W, H])) { closer(seen, x, y, s); faces = see(small.b, x, y, s, s); if (faces.length) break; }
      lastFace = faces[0] || lastFace;
    }
    const now = performance.now(), took = now - began; if (++looks > 3) cost = cost ? cost * 0.85 + took * 0.15 : took;
    const face = follow.face(faces[0] || null, now / 1000), k = mask.w / W, frame = face && [Math.min(face[234].x, face[454].x) * k, face[10].y * k, Math.max(face[234].x, face[454].x) * k, face[152].y * k];
    return { hands: follow.hands(hands, now / 1000), face, mask: { w: mask.w, h: mask.h, data: onlyPeople(mask, frame) }, took, on: eyes.delegate + (eyes.simple ? ' small' : '') };
  }

  // Graphics hardware is usually far quicker, but not everywhere, so both are timed and the better one stays.
  const time = () => { const c = surface(640, 360), best = [Infinity, Infinity]; c.getContext('2d').fillRect(0, 0, 640, 360); for (let i = 0; i < 3; i++) { const t = performance.now(); eyes.people.segmentForVideo(c, tick()).close(); const m = performance.now(); eyes.face.detect(c); eyes.hands.detect(c); if (i) { best[0] = Math.min(best[0], m - t); best[1] = Math.min(best[1], performance.now() - t); } } eyes.outline = best[0]; return best[1]; };
  let quick = Infinity;
  if (!softwareOnly()) try { eyes = await all('GPU'); quick = time(); } catch (e) { console.warn(e); shut(eyes); eyes = null; }
  if (quick > 70) {
    const had = eyes; shut(had); eyes = null;
    try { eyes = await all('CPU'); if (time() > quick) { shut(eyes); eyes = null; } } catch (e) { shut(eyes); eyes = null; if (!had) throw e; }
    if (!eyes) { eyes = await all('GPU'); time(); }
  }
  // Where the detailed person finder is slow, a much smaller one takes over.
  const lighten = async () => {
    const slow = eyes.outline >= 100; if (slow) end(eyes.people);
    const quick = await make(ImageSegmenter, 'selfie_segmenter.tflite', eyes.delegate, { runningMode: 'VIDEO', outputConfidenceMasks: true, outputCategoryMask: false });
    if (slow) Object.assign(eyes, { people: quick, simple: true }); else eyes.second = quick;
  };
  await lighten();
  // Some graphics hardware only fails once there is something to see. Then it carries on without it.
  const safely = async (picture, wantFace) => {
    try { return look(picture, wantFace); } catch (e) {
      if (eyes.delegate !== 'GPU') throw e;
      console.warn(e); shut(eyes);
      eyes = await all('CPU'); time(); await lighten(); mask = null; faces = []; lastHands = []; lastFace = null; cost = 0; looks = 0;
      return look(picture, wantFace);
    }
  };
  return Object.assign(safely, { mesh: MESH });
}

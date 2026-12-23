// Follows both hands and the face with Google's MediaPipe, on the visitor's device.
import { findPeople } from './people.js';

const script = (src) => new Promise((ok, no) => document.head.append(Object.assign(document.createElement('script'), { src, onload: ok, onerror: () => no(new Error("Couldn't load the tracker. Check your connection and try again.")) })));
async function load(folder, name, options) {
  const at = (f) => new URL(`./vendor/${folder}/${f}`, import.meta.url).href;
  await script(at(`${folder}.js`));
  const t = new window[name]({ locateFile: at }); t.setOptions(options);
  let last; t.onResults((r) => { last = r; });
  await t.initialize();
  return { set: (o) => t.setOptions(o), async see(image) { await t.send({ image }); return last; } };
}
// Tracking can blink for a look or two. Carrying on with the last answer keeps the effects steady.
const steady = (looks) => { let kept = [], missed = 0; return (now) => { if (now.length >= kept.length || ++missed > looks) { kept = now; missed = 0; } return kept; }; };

export async function startTracker() {
  // One after another: they share names while they start.
  const hands = await load('hands', 'Hands', { maxNumHands: 2, modelComplexity: 1, minDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
  const faces = await load('face_mesh', 'FaceMesh', { maxNumFaces: 1, refineLandmarks: true, minDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
  const keepHands = steady(2), keepFace = steady(2);
  let looks = 0, cost = 0, light = false, face = [];
  return async (canvas) => {
    const began = performance.now(), px = (list) => list.map((p) => ({ x: p.x * canvas.width, y: p.y * canvas.height, z: p.z * canvas.width }));
    const h = keepHands(((await hands.see(canvas))?.multiHandLandmarks || []).map(px));
    // A slow device looks at the face every other time.
    if (cost < 80 || looks % 2 === 0) face = keepFace(((await faces.see(canvas))?.multiFaceLandmarks || []).map(px));
    const mask = await findPeople(canvas).catch(() => null), took = performance.now() - began;
    if (++looks > 3) cost = cost ? cost * 0.9 + took * 0.1 : took; // the first looks also warm things up
    if (!light && looks > 15 && cost > 110) { light = true; hands.set({ modelComplexity: 0 }); }
    return { hands: h, face: face[0] || null, mask };
  };
}

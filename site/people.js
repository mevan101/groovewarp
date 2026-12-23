// Finds the people in a picture with Google's MediaPipe, on the visitor's device.
import { dropSpecks } from './lib/plan.js';
const at = (f) => new URL(`./vendor/people/${f}`, import.meta.url).href;
const SIDE = 256;
const canvas = () => Object.assign(document.createElement('canvas'), { width: SIDE, height: SIDE });
let ready = null, turn = Promise.resolve();

const load = () => (ready ||= (async () => {
  await new Promise((ok, no) => document.head.append(Object.assign(document.createElement('script'), { src: at('selfie_segmentation.js'), onload: ok, onerror: () => no(new Error('missing')) })));
  const finder = new window.SelfieSegmentation({ locateFile: at });
  finder.setOptions({ modelSelection: 0, selfieMode: false });
  const small = canvas(), out = canvas(), from = small.getContext('2d'), to = out.getContext('2d', { willReadFrequently: true });
  let mask; finder.onResults((r) => { mask = r.segmentationMask; });
  await finder.initialize();
  return async (picture, parts) => {
    to.clearRect(0, 0, SIDE, SIDE);
    for (const [x, y, w, h] of [[0, 0, 1, 1], ...parts]) {
      from.drawImage(picture, x * picture.width, y * picture.height, w * picture.width, h * picture.height, 0, 0, SIDE, SIDE);
      await finder.send({ image: small });
      // Answers are poor along a part's own edges, so leave those out unless the picture ends there too.
      const l = x > 0 ? x + w * 0.04 : 0, t = y > 0 ? y + h * 0.04 : 0, rr = x + w < 0.99 ? x + w * 0.96 : 1, b = y + h < 0.99 ? y + h * 0.96 : 1;
      to.save(); to.beginPath(); to.rect(l * SIDE, t * SIDE, (rr - l) * SIDE, (b - t) * SIDE); to.clip();
      to.drawImage(mask, x * SIDE, y * SIDE, w * SIDE, h * SIDE); to.restore();
    }
    const pic = to.getImageData(0, 0, SIDE, SIDE); if (dropSpecks(pic.data, SIDE, SIDE)) to.putImageData(pic, 0, 0);
    return out;
  };
})().catch((e) => { ready = null; console.warn(e); throw new Error("Couldn't start the tool that finds people. Choose 'Where I filmed them' instead."); }));

// Overlapping parts of a picture. People further away are found by looking at these one at a time.
export const partsOf = (w, h) => [0, 0.25].flatMap((b) => [0, 0.25, 0.5].map((a) => (w >= h ? [a, b, 0.5, 0.75] : [b, a, 0.75, 0.5])));

// Returns a square canvas that is solid where a person is. It is reused by the next call.
export function findPeople(picture, parts = []) {
  const job = turn.then(async () => (await load())(picture, parts));
  turn = job.catch(() => {});
  return job;
}
export const readMask = (mask) => { const { data } = mask.getContext('2d').getImageData(0, 0, SIDE, SIDE), out = new Uint8Array(SIDE * SIDE); for (let i = 0; i < out.length; i++) out[i] = data[i * 4 + 3]; return out; };
export const MASK_SIZE = [SIDE, SIDE];

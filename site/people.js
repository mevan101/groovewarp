// Finds the people in a picture with Google's MediaPipe, on the visitor's device.
import { closeUp, dropSpecks } from './lib/plan.js';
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
  const bits = canvas().getContext('2d', { willReadFrequently: true });
  // How sure it is that each spot of one part of the picture is a person, laid out over the whole picture.
  const ask = async (picture, [x, y, w, h]) => {
    from.drawImage(picture, x * picture.width, y * picture.height, w * picture.width, h * picture.height, 0, 0, SIDE, SIDE);
    await finder.send({ image: small });
    // Answers are poor along a part's own edges, so leave those out unless the picture ends there too.
    const l = Math.round((x > 0 ? x + w * 0.04 : 0) * SIDE), t = Math.round((y > 0 ? y + h * 0.04 : 0) * SIDE), r = Math.round((x + w < 0.99 ? x + w * 0.96 : 1) * SIDE), b = Math.round((y + h < 0.99 ? y + h * 0.96 : 1) * SIDE);
    bits.clearRect(0, 0, SIDE, SIDE); bits.imageSmoothingQuality = 'high'; bits.drawImage(mask, x * SIDE, y * SIDE, w * SIDE, h * SIDE);
    return { l, t, r, b, data: bits.getImageData(0, 0, SIDE, SIDE).data };
  };
  return async (picture, parts, closer) => {
    const sure = new Uint8Array(SIDE * SIDE), over = (a, f) => { for (let j = a.t; j < a.b; j++) for (let i = a.l; i < a.r; i++) { const k = j * SIDE + i; sure[k] = f(sure[k], a.data[k * 4 + 3]); } };
    for (const p of [[0, 0, 1, 1], ...parts]) over(await ask(picture, p), Math.max);
    // People who are small in the picture get one closer look, which is sharper and mostly replaces the first answer.
    const near = parts.length && closer ? closeUp(sure, SIDE) : null;
    if (near) over(await ask(picture, near), (a, b) => Math.max(b, a * 0.35 + b * 0.65));
    const pic = to.createImageData(SIDE, SIDE); for (let k = 0; k < sure.length; k++) { pic.data[k * 4] = 255; pic.data[k * 4 + 3] = sure[k]; }
    dropSpecks(pic.data, SIDE, SIDE); to.putImageData(pic, 0, 0);
    return out;
  };
})().catch((e) => { ready = null; console.warn(e); throw new Error("Couldn't start the tool that finds people. Choose 'Where I filmed them' instead."); }));

// Overlapping parts of a picture. People further away are found by looking at these one at a time.
export const partsOf = (w, h) => [0, 0.25].flatMap((b) => [0, 0.25, 0.5].map((a) => (w >= h ? [a, b, 0.5, 0.75] : [b, a, 0.75, 0.5])));

// Returns a square canvas that is solid where a person is. It is reused by the next call. Without `closer`, it shows what
// the parts find by themselves, which is how the useful ones are chosen.
export function findPeople(picture, parts = [], closer = true) {
  const job = turn.then(async () => (await load())(picture, parts, closer));
  turn = job.catch(() => {});
  return job;
}
export const readMask = (mask) => { const { data } = mask.getContext('2d').getImageData(0, 0, SIDE, SIDE), out = new Uint8Array(SIDE * SIDE); for (let i = 0; i < out.length; i++) out[i] = data[i * 4 + 3]; return out; };
export const MASK_SIZE = [SIDE, SIDE];

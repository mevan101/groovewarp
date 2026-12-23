// Finds the people in a picture with Google's MediaPipe, on the visitor's device.
const at = (f) => new URL(`./vendor/people/${f}`, import.meta.url).href;
const SIDE = 256;
const canvas = () => Object.assign(document.createElement('canvas'), { width: SIDE, height: SIDE });
let ready = null, turn = Promise.resolve();

const load = () => (ready ||= (async () => {
  await new Promise((ok, no) => document.head.append(Object.assign(document.createElement('script'), { src: at('selfie_segmentation.js'), onload: ok, onerror: () => no(new Error('missing')) })));
  const finder = new window.SelfieSegmentation({ locateFile: at });
  finder.setOptions({ modelSelection: 0, selfieMode: false });
  const small = canvas(), out = canvas(), from = small.getContext('2d'), to = out.getContext('2d', { willReadFrequently: true });
  finder.onResults((r) => { to.clearRect(0, 0, SIDE, SIDE); to.drawImage(r.segmentationMask, 0, 0, SIDE, SIDE); });
  await finder.initialize();
  return async (picture) => { from.drawImage(picture, 0, 0, SIDE, SIDE); await finder.send({ image: small }); return out; };
})().catch((e) => { ready = null; console.warn(e); throw new Error("Couldn't start the tool that finds people. Choose 'Where I filmed them' instead."); }));

// Returns a square canvas that is solid where a person is. It is reused by the next call.
export function findPeople(picture) {
  const job = turn.then(async () => (await load())(picture));
  turn = job.catch(() => {});
  return job;
}
export const readMask = (mask) => { const { data } = mask.getContext('2d').getImageData(0, 0, SIDE, SIDE), out = new Uint8Array(SIDE * SIDE); for (let i = 0; i < out.length; i++) out[i] = data[i * 4 + 3]; return out; };
export const MASK_SIZE = [SIDE, SIDE];

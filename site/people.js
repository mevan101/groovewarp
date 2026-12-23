// Finds the people in small pictures with Google's MediaPipe, on the visitor's device.
const at = (f) => new URL(`./vendor/people/${f}`, import.meta.url).href;
let ready = null, turn = Promise.resolve();

const load = () => (ready ||= (async () => {
  await new Promise((ok, no) => document.head.append(Object.assign(document.createElement('script'), { src: at('selfie_segmentation.js'), onload: ok, onerror: () => no(new Error('missing')) })));
  const finder = new window.SelfieSegmentation({ locateFile: at });
  finder.setOptions({ modelSelection: 0, selfieMode: false });
  let mask;
  finder.onResults((r) => { mask = r.segmentationMask; });
  await finder.initialize();
  return async (picture) => { await finder.send({ image: picture }); return mask; };
})().catch((e) => { ready = null; console.warn(e); throw new Error("Couldn't start the tool that finds people. Choose your own place instead."); }));

// `rgba` holds pictures of w by h one after another. Returns one byte per pixel: 255 where a person is.
export function findPeople(rgba, w, h) {
  const job = turn.then(async () => {
    const find = await load();
    const canvas = () => Object.assign(document.createElement('canvas'), { width: w, height: h });
    const from = canvas().getContext('2d'), to = canvas().getContext('2d', { willReadFrequently: true });
    const n = w * h, count = rgba.length / n / 4, out = new Uint8Array(n * count), before = new Float32Array(n);
    for (let f = 0; f < count; f++) {
      from.putImageData(new ImageData(new Uint8ClampedArray(rgba.buffer, rgba.byteOffset + f * n * 4, n * 4), w, h), 0, 0);
      const mask = await find(from.canvas);
      to.clearRect(0, 0, w, h);
      to.drawImage(mask, 0, 0, w, h);
      const { data } = to.getImageData(0, 0, w, h);
      for (let i = 0; i < n; i++) {
        // A little of the frame before calms flickering edges.
        const v = f ? 0.8 * data[i * 4 + 3] + 0.2 * before[i] : data[i * 4 + 3];
        before[i] = v;
        const t = Math.min(1, Math.max(0, (v / 255 - 0.4) / 0.45));
        out[f * n + i] = 255 * t * t * (3 - 2 * t);
      }
    }
    return out;
  });
  turn = job.catch(() => {});
  return job;
}

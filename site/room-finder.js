// Tells walls, floor, ceiling, windows, furniture, pictures, plants and lamps apart in one picture, on the visitor's device.
import { ImageSegmenter } from './vendor/vision/vision.js';
import { plainWall } from './lib/room.js';
import { softwareOnly, surface, toolbox } from './look.js';

const ACROSS = 256;
export async function openRoom() {
  const { make, end } = await toolbox(), o = { runningMode: 'VIDEO', outputConfidenceMasks: true, outputCategoryMask: false }, small = surface(2, 2);
  let clock = 0, plain = null, eyes, delegate = softwareOnly() ? 'CPU' : 'GPU';
  const open = async () => { eyes = await make(ImageSegmenter, 'room.tflite', delegate, o); };
  try { await open(); } catch (e) { if (delegate === 'CPU') throw e; delegate = 'CPU'; await open(); }
  const look = (picture) => {
    const began = performance.now(), k = ACROSS / Math.max(picture.width, picture.height), w = Math.round((picture.width * k) / 2) * 2, h = Math.round((picture.height * k) / 2) * 2;
    if (small.width !== w || small.height !== h) { small.width = w; small.height = h; }
    small.getContext('2d').drawImage(picture, 0, 0, w, h);
    const r = eyes.segmentForVideo(small, (clock = Math.max(clock + 1, Math.round(began))));
    try {
      const all = r.confidenceMasks, W = all[0].width, H = all[0].height, x = W >> 1, y = H >> 1, kinds = new Uint8Array(x * y * 8);
      for (let n = 0; n < 8; n++) { const m = all[n].getAsFloat32Array(); for (let j = 0; j < y; j++) for (let i = 0; i < x; i++) kinds[(j * x + i) * 8 + n] = 255 * m[(j * 2 + 1) * W + i * 2 + 1]; }
      plain = plainWall({ w: x, h: y, kinds }, plain);
      return { w: x, h: y, kinds, took: performance.now() - began };
    } finally { r.close(); }
  };
  return async (picture) => { try { return look(picture); } catch (e) { if (delegate === 'CPU') throw e; end(eyes); delegate = 'CPU'; await open(); return look(picture); } };
}

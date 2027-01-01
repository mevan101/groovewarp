// Finds the beat of a whole song off the main thread so playback and camera tracking never stutter.
import { findBeats } from './lib/beats.js';

self.onmessage = ({ data }) => {
  try {
    self.postMessage({ id: data.id, result: findBeats(data.pcm) });
  } catch (e) {
    self.postMessage({ id: data.id, error: e?.message || String(e) });
  }
};

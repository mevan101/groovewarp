// Finds the beat of what the microphone hears. It remembers twenty seconds of sound, and only while it is listening.
import { RATE, Tempo } from './lib/beats.js';

const tempo = new Tempo(), KEEP = 20 * RATE;
let heard = new Float32Array(KEEP), n = 0, spare = 0, since = 0;
onmessage = ({ data: { pcm, at, rate } }) => {
  const step = rate / RATE, half = Math.max(1, Math.round(step)), out = [];
  for (let x = spare; ; x += step) {
    const i = Math.floor(x); if (i + half > pcm.length) { spare = Math.max(0, x - pcm.length); break; }
    let s = 0; for (let k = 0; k < half; k++) s += pcm[i + k]; out.push(s / half);
  }
  if (n + out.length > KEEP) { const go = n + out.length - KEEP; heard.copyWithin(0, go, n); n -= go; }
  heard.set(out, n); n += out.length; since += out.length;
  if (since < 2 * RATE) return;
  since = 0; let loud = 0; for (let i = Math.max(0, n - 2 * RATE); i < n; i += 5) loud += heard[i] ** 2; loud = Math.sqrt(loud / ((2 * RATE) / 5));
  const known = loud > 0.0004 && tempo.hear(heard.subarray(0, n), at + pcm.length / rate); if (loud <= 0.0004) tempo.clear();
  postMessage({ bpm: known ? tempo.bpm : 0, beat: tempo.beat, seconds: n / RATE, quiet: loud <= 0.0004 });
};

// Tempo and beat grid from raw audio: spectral flux, autocorrelation for tempo, then a comb fit
// for exact period and phase. Assumes a steady tempo inside the chosen window.
export const RATE = 22050;
const N = 1024;
const HOP = 256;
const HZ = RATE / HOP;

function fftMag(re, im) {
  for (let i = 1, j = 0; i < N; i++) {
    let bit = N >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) [re[i], re[j]] = [re[j], re[i]];
  }
  for (let len = 2; len <= N; len <<= 1) {
    const a = (-2 * Math.PI) / len;
    for (let k = 0; k < len / 2; k++) {
      const wr = Math.cos(a * k), wi = Math.sin(a * k);
      for (let i = k; i < N; i += len) {
        const j = i + len / 2;
        const xr = re[j] * wr - im[j] * wi, xi = re[j] * wi + im[j] * wr;
        re[j] = re[i] - xr; im[j] = im[i] - xi; re[i] += xr; im[i] += xi;
      }
    }
  }
}

function onsetEnvelope(pcm) {
  const frames = Math.max(0, Math.floor((pcm.length - N) / HOP));
  const env = new Float32Array(frames);
  const win = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
  let prev = new Float32Array(N / 2);
  for (let f = 0; f < frames; f++) {
    const re = new Float32Array(N), im = new Float32Array(N), mag = new Float32Array(N / 2);
    for (let i = 0; i < N; i++) re[i] = pcm[f * HOP + i] * win[i];
    fftMag(re, im);
    let flux = 0;
    for (let b = 1; b < N / 2; b++) {
      mag[b] = Math.log1p(20 * Math.hypot(re[b], im[b]));
      flux += Math.max(0, mag[b] - prev[b]);
    }
    env[f] = f ? flux : 0;
    prev = mag;
  }
  // Remove the slow-moving average so only hits remain.
  const w = Math.round(HZ * 0.4);
  const out = new Float32Array(frames);
  let sum = 0;
  for (let i = 0; i < frames + w; i++) {
    if (i < frames) sum += env[i];
    if (i > 2 * w) sum -= env[i - 2 * w - 1];
    if (i >= w) out[i - w] = Math.max(0, env[i - w] - sum / (2 * w + 1));
  }
  return out;
}

const at = (e, x) => {
  const i = Math.floor(x), f = x - i;
  return i + 1 < e.length ? e[i] * (1 - f) + e[i + 1] * f : 0;
};

// `around` is a tempo that is known already, so only the exact speed and the place of the beats are looked for.
function beatsIn(env, around = 0) {
  // A steady tone still leaves a little dust in the sound. Real hits are far louder than that.
  if (env.length < HZ * 2 || !env.some((x) => x >= 1)) return { bpm: null, beats: [], sure: 0 };
  let best = { score: -1, lag: (60 * HZ) / around };
  for (let lag = Math.floor((HZ * 60) / 200); !around && lag <= Math.ceil((HZ * 60) / 55); lag++) {
    let c = 0;
    for (let i = 0; i + lag < env.length; i++) c += env[i] * env[i + lag];
    const bpm = (60 * HZ) / lag;
    const score = (c / (env.length - lag)) * Math.exp(-0.5 * (Math.log2(bpm / 115) / 0.7) ** 2);
    if (score > best.score) best = { score, lag };
  }
  let fit = { score: -1 };
  const slack = around ? 0.008 : 0.03;
  for (let p = best.lag * (1 - slack); p <= best.lag * (1 + slack); p += 0.02) {
    for (let ph = 0; ph < p; ph += 1) {
      let sum = 0, n = 0;
      for (let x = ph; x < env.length; x += p, n++) sum += at(env, x);
      if (sum / n > fit.score) fit = { score: sum / n, p, ph };
    }
  }
  const beats = [];
  // A frame reacts once a hit enters the window's weighted centre.
  for (let x = fit.ph; x < env.length; x += fit.p) beats.push((x * HOP + N / 2) / RATE);
  // `sure` is how much more happens on the beats than in between: about 2 for noise and talking, 3 and up for music.
  return { bpm: Math.round((600 * HZ) / fit.p) / 10, beats, sure: fit.score / (env.reduce((a, b) => a + b, 0) / env.length) };
}
export const findBeats = (pcm) => beatsIn(onsetEnvelope(pcm));

// Follows music that plays in the room. A few seconds of noise or talking can look like a beat, so a strong beat is
// trusted early and a weak one only after twenty seconds. It lets go once the music stops.
export class Tempo {
  constructor() { this.clear(); }
  clear() { this.bpm = 0; this.beat = 0; this.lost = 0; this.other = 0; this.off = false; }
  // `pcm` holds the last seconds, up to 20, and ended at `end`. Tells whether the beat is known.
  hear(pcm, end) {
    const long = pcm.length / RATE, need = long > 18 ? 2.2 : long > 13 ? 2.5 : 3.4; if (long < 6) return !!this.bpm;
    const env = onsetEnvelope(pcm), got = beatsIn(env);
    // Half and double speed fit the same music, so it doesn't jump between them. Another song has to show twice.
    const news = got.sure > need && ![1, 2, 0.5].some((k) => Math.abs(got.bpm / this.bpm / k - 1) < 0.04); this.other = news ? this.other + 1 : 0;
    if (news && (!this.bpm || this.other > 1)) { this.clear(); this.bpm = got.bpm; }
    if (!this.bpm) return false;
    // The place of the beats comes from the last eight seconds, because live music drifts.
    const n = Math.min(env.length, Math.round(HZ * 8)), late = env.subarray(env.length - n), fit = beatsIn(late, this.bpm);
    this.lost = fit.sure < 1.7 ? this.lost + 1 : 0; if (this.lost > 3) { this.clear(); return false; }
    if (this.lost) return true;
    this.bpm += (fit.bpm - this.bpm) * 0.3;
    const gap = 60 / this.bpm, beat = end - long + ((env.length - n) * HOP) / RATE + fit.beats.at(-1), on = this.beat + Math.round((beat - this.beat) / gap) * gap, away = beat - on;
    // A small difference is evened out. A big one has to show twice as well.
    const big = this.beat && Math.abs(away) > gap * 0.15; this.beat = !this.beat || (big && this.off) ? beat : big ? on : on + away * 0.5; this.off = !!big && !this.off;
    return true;
  }
}

// The loudest stretch is usually the chorus.
export function loudestStart(pcm, seconds) {
  const step = RATE / 2;
  const e = [];
  for (let i = 0; i + step <= pcm.length; i += step) {
    let s = 0;
    for (let k = i; k < i + step; k += 4) s += pcm[k] * pcm[k];
    e.push(s);
  }
  const w = Math.round(seconds * 2);
  if (e.length <= w) return 0;
  let sum = e.slice(0, w).reduce((a, b) => a + b, 0), top = sum, start = 0;
  for (let i = w; i < e.length; i++) {
    sum += e[i] - e[i - w];
    if (sum > top * 1.001) { top = sum; start = i - w + 1; }
  }
  return start / 2;
}

// Plans the video: which moments to use, when to cut, when to go back in time and where people stand.
// Plain sums only, so the tests can run it anywhere.
import { findBeats, loudestStart, RATE } from './beats.js';

export const FPS = 30, MAX_SECONDS = 60, MAX_CLIPS = 10;

// Turn beat times (relative to clip start) into source frame ranges, in story order,
// spread over the whole source video.
export function planCuts(sourceDur, clipDur, beats, beatsPerCut) {
  const total = Math.round(clipDur * FPS);
  const srcTotal = Math.floor(sourceDur * FPS);
  const marks = beatsPerCut
    ? beats.filter((_, i) => i % beatsPerCut === 0).map((t) => Math.round(t * FPS)).filter((f) => f >= 10 && f <= total - 10)
    : [];
  const edges = [0, ...marks, total];
  const slack = Math.max(0, srcTotal - total);
  const n = edges.length - 1;
  return edges.slice(0, -1).map((from, i) => {
    const shift = n > 1 ? Math.round((slack * i) / (n - 1)) : 0;
    return { start: from + shift, end: edges[i + 1] + shift };
  });
}

// Several clips, in the order given. Every clip gets an equal turn, or a turn that matches its
// length when an equal one would run past the end of a short clip.
export function planShots(durations, clipDur, beats, beatsPerCut) {
  const k = durations.length;
  if (k === 1) return [planCuts(durations[0], clipDur, beats, beatsPerCut)];
  const total = Math.round(clipDur * FPS);
  const have = durations.map((d) => Math.floor(d * FPS));
  const sum = have.reduce((a, b) => a + b, 0);
  const marks = (beatsPerCut ? beats.filter((_, i) => i % beatsPerCut === 0) : beats).map((t) => Math.round(t * FPS));
  const snap = (f) => marks.reduce((best, m) => (Math.abs(m - f) < Math.abs(best - f) ? m : best), marks[0] ?? f);
  const lengths = (e) => e.slice(1).map((x, i) => x - e[i]);
  const fits = (e) => lengths(e).every((n, i) => n >= 10 && n <= have[i]);
  const equal = Array.from({ length: k + 1 }, (_, i) => Math.round((total * i) / k));
  let seen = 0;
  const byLength = [0, ...have.map((n) => Math.floor((total * (seen += n)) / sum))];
  const onBeat = (e) => e.map((f, i) => (i && i < k ? snap(f) : f));
  const edges = [onBeat(equal), equal, onBeat(byLength), byLength].find(fits) || byLength;
  return durations.map((d, i) => planCuts(d, (edges[i + 1] - edges[i]) / FPS,
    beats.map((t) => t - edges[i] / FPS), beatsPerCut));
}

export const SHAPES = { original: null, tall: [720, 1280], square: [960, 960], wide: [1280, 720] };

// The frame size for a video that keeps its own shape: at most 1280 on the long side, even numbers.
export function fitSize([w, h]) {
  const k = Math.min(1, 1280 / Math.max(w, h));
  return [w, h].map((n) => Math.max(2, Math.round((n * k) / 2) * 2));
}

// The moment to go back in time: the strong beat closest to three seconds in.
export function pickReveal(duration, beats, beatsPerCut) {
  const aim = Math.min(3, duration * 0.35);
  const strong = beats.filter((t, i) => i % (beatsPerCut || 4) === 0 && t >= 0.8 && t <= duration - 1);
  return strong.reduce((best, t) => (best == null || Math.abs(t - aim) < Math.abs(best - aim) ? t : best), null) ?? aim;
}

// Without a song, `bpm` alone sets the beat. `mono(sound, rate)` gives one channel at a low rate.
export async function makePlan({ durations, song = null, mono, bpm, seconds, songStart = null, beatsPerCut, reveal }) {
  if (durations.some((d) => d < 2)) throw new Error('Each video needs to be at least 2 seconds long.');
  let duration = Math.min(seconds, MAX_SECONDS, durations.reduce((a, b) => a + b, 0)), start = 0, beats;
  if (song) {
    const pcm = await mono(song, RATE), songDur = pcm.length / RATE;
    duration = Math.min(duration, songDur);
    if (duration < 2) throw new Error('The song needs to be at least 2 seconds long.');
    start = Math.max(0, Math.min(songStart ?? loudestStart(pcm, duration), songDur - duration));
    // A few seconds are too short to hear a tempo in, so listen a little further.
    ({ bpm, beats } = findBeats(pcm.subarray(Math.floor(start * RATE), Math.floor((start + Math.max(duration, 15)) * RATE)))); beats = beats.filter((t) => t < duration);
    // Start right on a beat when there is room, so the first cut lands with the music.
    if (beats.length && start + beats[0] + duration <= songDur) {
      const lead = beats[0];
      start += lead;
      beats = beats.map((t) => t - lead);
    }
  } else {
    if (!(bpm >= 40 && bpm <= 240)) throw new Error('Set a tempo between 40 and 240 beats per minute.');
    beats = Array.from({ length: Math.ceil((duration * bpm) / 60) }, (_, i) => (i * 60) / bpm);
  }
  duration = Math.floor(duration * FPS) / FPS;
  const shots = planShots(durations, duration, beats, beatsPerCut);
  return { duration, bpm, beats, shots, count: shots.flat().length, songStart: song ? start : null, revealAt: reveal ? Math.round(pickReveal(duration, beats, beatsPerCut) * FPS) / FPS : null };
}

const TITLE_SECONDS = 3.5;
// What is going on at one time of the video. `since` is how long the current shot has been running.
export function momentAt({ beats, revealAt }, time, since = 1) {
  const t = time + 1e-4, from = revealAt ?? 0, old = t >= from;
  let b = -1; while (b + 1 < beats.length && beats[b + 1] <= t) b++;
  const age = old ? time - from - 0.15 : -1, ramp = (v, d) => Math.min(1, Math.max(0, v / d));
  return {
    old, beat: Math.max(0, b) % 2, pulse: b < 0 ? 0 : Math.exp(-5 * (t - beats[b])),
    title: age < 0 ? 0 : Math.min(ramp(age, 0.3), ramp(TITLE_SECONDS - age, 0.4)),
    white: revealAt != null && old ? 1 - ramp(time - from, 0.35) : 0,
    zoom: old ? 1 + 0.035 * Math.exp(-5 * since) : 1, since: old ? since : null,
  };
}

// The people finder sometimes picks out a lamp or a picture on the wall as well. Takes away anything that isn't joined to
// someone and is small next to the biggest person. `rgba` holds the mask in its see-through channel. Returns how many went.
export function dropSpecks(rgba, w, h) {
  const label = new Int32Array(w * h), stack = [], sizes = [0];
  for (let i = 0; i < w * h; i++) {
    if (label[i] || rgba[i * 4 + 3] < 40) continue;
    const id = sizes.length; let n = 0; label[i] = id; stack.push(i);
    while (stack.length) { const k = stack.pop(), x = k % w; n++; for (const j of [x ? k - 1 : -1, x < w - 1 ? k + 1 : -1, k - w, k + w]) if (j >= 0 && j < w * h && !label[j] && rgba[j * 4 + 3] >= 40) { label[j] = id; stack.push(j); } }
    sizes.push(n);
  }
  const most = Math.max(...sizes), gone = sizes.map((n) => n > 0 && n < most * 0.12);
  if (!gone.some(Boolean)) return 0;
  for (let i = 0; i < w * h; i++) if (gone[label[i]]) rgba[i * 4 + 3] = 0;
  return gone.filter(Boolean).length;
}

// The part of a picture to look at again more closely: everyone who was found, with some room around them.
// Nothing if nobody was, or if they already fill most of the picture.
export function closeUp(mask, side) {
  let x0 = side, x1 = -1, y0 = side, y1 = -1;
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) if (mask[y * side + x] > 127) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (x1 < 0) return null;
  const more = 0.14 * Math.max(x1 - x0, y1 - y0) + 4, a = Math.max(0, x0 - more) / side, b = Math.max(0, y0 - more) / side, c = Math.min(side, x1 + 1 + more) / side, d = Math.min(side, y1 + 1 + more) / side;
  return (c - a) * (d - b) > 0.7 ? null : [a, b, c - a, d - b];
}

// Where the people are in a set of masks, as parts of the picture, or null if there is nobody.
export function whereabouts(mask, [w, h]) {
  let x0 = w, x1 = -1, y0 = h, y1 = -1, count = 0;
  const cols = new Uint32Array(w), rows = new Uint32Array(h), n = mask.length / (w * h);
  for (let i = 0; i < mask.length; i++) if (mask[i] > 127) { cols[i % w]++; rows[Math.floor(i / w) % h]++; count++; }
  if (!count || count < 0.006 * mask.length) return null;
  cols.forEach((c, x) => { if (c > 0.01 * h * n) { x0 = Math.min(x0, x); x1 = x; } });
  rows.forEach((c, y) => { if (c > 0.01 * w * n) { y0 = Math.min(y0, y); y1 = y; } });
  return { x0: x0 / w, x1: (x1 + 1) / w, y0: y0 / h, y1: (y1 + 1) / h };
}

// How tall the people are, as a part of the picture. Very small ones are too rough to cut out.
export const TOO_SMALL = 0.3;
export function tallness(mask, [w, h]) {
  const cols = new Uint32Array(w); for (let i = 0; i < mask.length; i++) if (mask[i] > 127) cols[i % w]++;
  return cols.reduce((a, b) => Math.max(a, b), 0) / h;
}

// Moves shots with nobody in them to the nearest moment that has someone. `seen` lists {t, area} looks at the clip.
export function towardsPeople(cuts, seconds, seen) {
  const most = Math.max(0, ...seen.map((s) => s.area)), good = seen.filter((s) => s.area > 0.3 * most), end = Math.floor(seconds * FPS);
  if (!good.length || good.length === seen.length) return cuts;
  const near = (list, t) => list.reduce((a, b) => (Math.abs(b.t - t) < Math.abs(a.t - t) ? b : a));
  return cuts.map((c) => {
    const n = c.end - c.start, mid = (c.start + c.end) / 2 / FPS;
    if (good.includes(near(seen, mid))) return c;
    const start = Math.round(Math.max(0, Math.min(end - n, near(good, mid).t * FPS - n / 2)));
    return { start, end: start + n };
  });
}

// Stands the people on the floor of the new place, as big as fits without cutting anyone off.
export function standIn([W, H], [w, h], box) {
  const fit = Math.min(W / w, H / h), cover = Math.max(W / w, H / h);
  // In a close-up the head touches the top of the clip, so the clip has to fill the frame.
  const k = box.y0 < 0.02 ? cover : Math.max(fit, Math.min(cover, (1.1 * W) / ((box.x1 - box.x0) * w), (0.9 * H) / ((box.y1 - box.y0) * h)));
  const sw = Math.round((w * k) / 2) * 2, sh = Math.round((h * k) / 2) * 2;
  let x = W / 2 - ((box.x0 + box.x1) / 2) * sw;
  // Someone cut off by the edge of the clip has to stay at the edge.
  if (sw >= W) x = Math.min(0, Math.max(W - sw, x));
  else if (box.x0 < 0.02 && box.x1 < 0.98) x = 0;
  else if (box.x1 > 0.98 && box.x0 > 0.02) x = W - sw;
  else x = Math.min(W - sw, Math.max(0, x));
  return { w: sw, h: sh, x: Math.round(x), y: sh > H ? Math.round(Math.min(0, Math.max(H - sh, 0.07 * H - box.y0 * sh))) : H - sh };
}

// The whole picture, as big as fits. In a finished video it jumps forward a little on every cut.
export function fitBox([W, H], [w, h], zoom = 1) {
  const fits = Math.min(W / w, H / h), k = (Math.abs(w / h - W / H) < 0.01 ? Math.max(W / w, H / h) : fits) * zoom;
  return { w: w * k, h: h * k, x: (W - w * k) / 2, y: (H - h * k) / 2 };
}
// Where the title goes when it's left to us: big and behind the people if their heads leave room for it, lower down if
// their faces are right at the top, and near the top when nobody was cut out.
export function titleSpot([W, H], frameSize, box, fx) {
  if (fx.titleAt !== 'auto') return fx.titleAt === 'behind' && !box ? 'top' : fx.titleAt;
  if (!box) return 'top';
  const p = standIn([W, H], frameSize, box), z = fx.size / 100, head = (p.y + p.h - (1 - box.y0) * p.h * z) / H + fx.y / 100;
  return head > 0.15 ? 'behind' : 'low';
}

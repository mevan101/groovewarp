// Plans the video: which moments to use, when to cut, when to go back in time and where people stand.
// Plain sums only, so the tests can run it anywhere.
import { findBeats, loudestStart, RATE } from './beats.js';

export const FPS = 30, MAX_SECONDS = 60, MAX_CLIPS = 20;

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

const even = (n) => Math.max(2, Math.round(n / 2) * 2);
// The size of the finished video. `quality` is the shorter side: 720 or 1080. Small clips are made bigger, so the lettering
// and the place around people are always sharp.
const SHAPES = { tall: [9, 16], square: [1, 1], wide: [16, 9] };
export function outSize(shape, clip, quality = 720) {
  const [w, h] = SHAPES[shape] || clip, k = quality / Math.min(w, h), long = Math.max(w, h) * k, most = quality * 2.2;
  return shape === 'square' && quality === 720 ? [960, 960] : [w, h].map((n) => even(n * k * Math.min(1, most / long)));
}
// The size a clip is read at: never bigger than it is, and never more than is needed.
export function fitSize([w, h], most = 1280) { const k = Math.min(1, most / Math.max(w, h)); return [even(w * k), even(h * k)]; }

// The moment to go back in time: a strong beat after a short look at today.
export function pickReveal(duration, beats, beatsPerCut) {
  const aim = Math.min(1.1, duration * 0.14), most = Math.max(0.7, Math.min(1.6, duration * 0.2));
  const strong = beats.filter((t) => t >= 0.4 && t <= most);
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

const TITLE_SECONDS = 3.2;
// How long the circle takes that opens from today into the past.
export const WARP = 0.55;
// What is going on at one time of the video. `since` is how long the current shot has been running.
export const titleTime = (duration = 60) => Math.min(TITLE_SECONDS, Math.max(1.9, duration * 0.28));
export function momentAt({ beats, revealAt, duration }, time, since = 1) {
  const t = time + 1e-4, from = revealAt ?? 0, old = t >= from;
  let b = -1; while (b + 1 < beats.length && beats[b + 1] <= t) b++;
  const age = old ? time - from - 0.15 : -1, ramp = (v, d) => Math.min(1, Math.max(0, v / d)), stay = titleTime(duration);
  return {
    old, beat: Math.max(0, b) % 2, pulse: b < 0 ? 0 : Math.exp(-5 * (t - beats[b])),
    title: age < 0 ? 0 : Math.min(ramp(age, 0.3), ramp(stay - age, 0.4)),
    since: old ? since : null, warp: revealAt != null && old && time - from < WARP ? (time - from) / WARP : 1, age,
  };
}

// The people finder sometimes picks out a lamp or a picture on the wall as well. Takes away anything that isn't joined to
// someone and is small next to the biggest person. Returns how many went.
// Puts together what two finders say about the same picture, dot by dot from 0 to 1. Where both see somebody, there is somebody.
// What only one of them sees counts if it lies in between or behind that, like a white dress against a white wall. It doesn't
// if it only sticks to it somewhere, like a table, a chair or a bright patch of wall. `alive`: how sure it is of hair and skin there.
export function agree(one, two, side, alive = null) {
  const n = side * side, R = 3, out = new Float32Array(n), core = new Uint8Array(n), row = new Uint8Array(n), seen = new Uint8Array(n), stack = [];
  for (let i = 0; i < n; i++) out[i] = Math.max(one[i], two[i]);
  const both = (i) => Math.min(one[i], two[i]) > 0.5;
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) if (both(y * side + x)) for (let k = Math.max(0, x - R); k <= Math.min(side - 1, x + R); k++) row[y * side + k] = 1;
  for (let x = 0; x < side; x++) for (let y = 0; y < side; y++) if (row[y * side + x]) for (let k = Math.max(0, y - R); k <= Math.min(side - 1, y + R); k++) core[k * side + x] = 1;
  for (let i = 0; i < n; i++) {
    if (seen[i] || core[i] || out[i] <= 0.3) continue; const all = [i]; let held = 0, open = 0, skin = 0; seen[i] = 1; stack.push(i);
    while (stack.length) { const k = stack.pop(), x = k % side; if (alive?.[k] > 0.5) skin++; for (const [d, ok] of [[-1, x > 0], [1, x < side - 1], [-side, k >= side], [side, k < n - side]]) { if (!ok) continue; const j = k + d; if (core[j]) held++; else if (out[j] <= 0.3) open++; else if (!seen[j]) { seen[j] = 1; stack.push(j); all.push(j); } } }
    if (held < open && !(skin > 6 && skin > all.length * 0.04)) for (const k of all) out[k] = Math.min(one[k], two[k], 0.3);
  }
  return out;
}
export function dropSpecks(mask, w, h, least = 0.12) {
  const label = new Int32Array(w * h), stack = [], sizes = [0];
  for (let i = 0; i < w * h; i++) {
    if (label[i] || mask[i] < 40) continue;
    const id = sizes.length; let n = 0; label[i] = id; stack.push(i);
    while (stack.length) { const k = stack.pop(), x = k % w; n++; for (const j of [x ? k - 1 : -1, x < w - 1 ? k + 1 : -1, k - w, k + w]) if (j >= 0 && j < w * h && !label[j] && mask[j] >= 40) { label[j] = id; stack.push(j); } }
    sizes.push(n);
  }
  const most = Math.max(...sizes), gone = sizes.map((n) => n > 0 && n < most * least);
  if (!gone.some(Boolean)) return 0;
  for (let i = 0; i < w * h; i++) if (gone[label[i]]) mask[i] = 0;
  return gone.filter(Boolean).length;
}

// Overlapping parts of a picture. People further away are found by looking at these one at a time.
export const partsOf = (w, h) => [0, 0.25].flatMap((b) => [0, 0.25, 0.5].map((a) => (w >= h ? [a, b, 0.5, 0.75] : [b, a, 0.75, 0.5])));

// How far down the picture the feet of the biggest person are, or 0 when they can't be seen: someone who sits, is cut off
// by a table or runs out of the picture has no feet to stand on the floor with.
export function footing(mask, side, [W, H]) {
  const label = new Uint8Array(side * side), stack = []; let best = null;
  for (let i = 0; i < mask.length; i += 5) {
    if (label[i] || mask[i] < 128) continue; const g = { n: 0, x0: side, x1: 0, y0: side, y1: 0 }; label[i] = 1; stack.push(i);
    while (stack.length) { const k = stack.pop(), x = k % side, y = (k - x) / side; g.n++; if (x < g.x0) g.x0 = x; if (x > g.x1) g.x1 = x; if (y < g.y0) g.y0 = y; if (y > g.y1) g.y1 = y; for (const j of [x ? k - 1 : -1, x < side - 1 ? k + 1 : -1, k - side, k + side]) if (j >= 0 && j < mask.length && !label[j] && mask[j] > 127) { label[j] = 1; stack.push(j); } }
    if (!best || g.n > best.n) best = g;
  }
  if (!best || best.y1 > 0.975 * side || best.n < mask.length * 0.006) return 0;
  return ((best.y1 - best.y0) * H) > 2.3 * (best.x1 - best.x0) * W ? (best.y1 + 1) / side : 0;
}

// The parts of a picture to look at again more closely: everyone who was found, with some room around them, people who
// touch or overlap together. Nothing if nobody was found, or if they already fill most of the picture.
export function closeUps(mask, side, most = 4) {
  const label = new Uint8Array(side * side), stack = []; let list = [];
  for (let i = 0; i < mask.length; i += 3) {
    if (label[i] || mask[i] < 128) continue; const g = { n: 0, x0: side, x1: 0, y0: side, y1: 0 }; label[i] = 1; stack.push(i);
    while (stack.length) { const k = stack.pop(), x = k % side, y = (k - x) / side; g.n++; if (x < g.x0) g.x0 = x; if (x > g.x1) g.x1 = x; if (y < g.y0) g.y0 = y; if (y > g.y1) g.y1 = y; for (const j of [x ? k - 1 : -1, x < side - 1 ? k + 1 : -1, k - side, k + side]) if (j >= 0 && j < mask.length && !label[j] && mask[j] > 127) { label[j] = 1; stack.push(j); } }
    if (g.n > mask.length * 0.0012) list.push(g);
  }
  if (!list.length) return [];
  const join = (a, b) => ({ x0: Math.min(a.x0, b.x0), x1: Math.max(a.x1, b.x1), y0: Math.min(a.y0, b.y0), y1: Math.max(a.y1, b.y1) }), size = (g) => (g.x1 - g.x0 + 1) * (g.y1 - g.y0 + 1);
  // Joins the two that lose least by it, as long as they overlap or there are too many.
  for (;;) {
    let best = null; for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) { const loss = size(join(list[i], list[j])) / (size(list[i]) + size(list[j])); if (!best || loss < best.loss) best = { loss, i, j }; }
    if (!best || (list.length <= most && best.loss > 1.12)) break; const both = join(list[best.i], list[best.j]); list = list.filter((_, k) => k !== best.i && k !== best.j); list.push(both);
  }
  const boxes = list.map((g) => { const more = 0.14 * Math.max(g.x1 - g.x0, g.y1 - g.y0) + 4, a = Math.max(0, g.x0 - more) / side, b = Math.max(0, g.y0 - more) / side; return [a, b, Math.min(side, g.x1 + 1 + more) / side - a, Math.min(side, g.y1 + 1 + more) / side - b]; });
  return boxes.length === 1 && boxes[0][2] * boxes[0][3] > 0.7 ? [] : boxes;
}

// Squares of the picture where a head is likely: the top of everyone who was found. In pixels: [middle x, middle y, side].
export function headSpots(mask, side, [W, H]) {
  const label = new Int32Array(side * side), stack = [], spots = [], kx = W / side, ky = H / side;
  for (let i = 0; i < mask.length; i += 3) {
    if (label[i] || mask[i] < 128) continue; const id = spots.length + 1, g = { n: 0, x0: side, y0: side, x1: 0, y1: 0 }; label[i] = id; stack.push(i);
    while (stack.length) { const k = stack.pop(), x = k % side, y = (k - x) / side; g.n++; g.x0 = Math.min(g.x0, x); g.x1 = Math.max(g.x1, x); g.y0 = Math.min(g.y0, y); g.y1 = Math.max(g.y1, y); for (const j of [x ? k - 1 : -1, x < side - 1 ? k + 1 : -1, k - side, k + side]) if (j >= 0 && j < mask.length && !label[j] && mask[j] > 127) { label[j] = id; stack.push(j); } }
    g.id = id; spots.push(g);
  }
  return spots.filter((g) => g.n > mask.length * 0.004).sort((a, b) => b.n - a.n).slice(0, 4).flatMap((g) => {
    // People who touch count as one, so every peak along the top is a likely head.
    const top = []; for (let x = g.x0; x <= g.x1; x++) { let y = g.y0; while (y <= g.y1 && label[y * side + x] !== g.id) y++; top.push(y); }
    const high = (g.y1 - g.y0) * ky, r = Math.max(2, Math.round((high * 0.09) / kx)), out = [];
    // How big the head under a peak is: a head is about as far down as it is wide where the neck begins.
    const head = (x, y) => { for (let d = 3; d < g.y1 - y; d++) { const row = (y + d) * side; let l = x, r = x; if (label[row + x] !== g.id) continue; while (l > g.x0 && label[row + l - 1] === g.id) l--; while (r < g.x1 && label[row + r + 1] === g.id) r++; if ((r - l + 1) * kx <= d * ky * 1.02) return Math.min(d * ky, high * 0.55); } return high * 0.3; };
    for (let i = 0; i < top.length; i++) { const y = top[i]; if (y > g.y1 || y * ky > g.y0 * ky + high * 0.4) continue; let peak = true; for (let j = Math.max(0, i - r); j <= Math.min(top.length - 1, i + r); j++) if (top[j] < y || (top[j] === y && j < i)) { peak = false; break; } if (peak) { let end = i; while (end + 1 < top.length && top[end + 1] === y) end++; const x = g.x0 + Math.round((i + end) / 2), d = head(x, y); out.push([x * kx, y * ky + d * 0.55, d * 2, y]); } }
    return out.sort((a, b) => a[3] - b[3]).slice(0, 3).map(([x, y, s]) => [x, y, s]);
  });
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

// Each person who stands apart from the others the whole time, from left to right, or an empty list. `mask`: one look or more,
// joined. `span` is the part of the picture, from side to side, with that person and nobody else.
export function soloists(mask, side) {
  const n = mask.length / (side * side), cols = new Uint32Array(side), list = []; for (let i = 0; i < mask.length; i++) if (mask[i] > 127) cols[i % side]++;
  for (let x = 0, from = -1, gap = 0; x <= side; x++) {
    if (x < side && cols[x] > 0.02 * side * n) { if (from < 0) from = x; gap = 0; } else if (from >= 0 && (++gap > side * 0.015 || x === side)) { list.push([from, x - gap + 1]); from = -1; }
  }
  const out = list.map(([x0, x1]) => { const rows = new Uint32Array(side); let all = 0; for (let i = 0; i < mask.length; i++) { const x = i % side; if (mask[i] > 127 && x >= x0 && x < x1) { rows[Math.floor(i / side) % side]++; all++; } }
    const on = [...rows.keys()].filter((y) => rows[y] > 0.015 * side * n); return { x0: x0 / side, x1: x1 / side, y0: on[0] / side, y1: (on.at(-1) + 1) / side, all }; }).filter((b) => b.y1 - b.y0 > 0.15 && b.all > 0.008 * mask.length);
  return out.length > 1 ? out.map(({ x0, x1, y0, y1 }, i) => ({ x0, x1, y0, y1, span: [i ? (out[i - 1].x1 + x0) / 2 : 0, i < out.length - 1 ? (x1 + out[i + 1].x0) / 2 : 1] })) : [];
}
// A group that would be small in the finished video, because everyone has to fit in side by side.
export const crowded = ({ box, solos = [] }, size, frameSize) => !!box && solos.length > 1 && ((box.y1 - box.y0) * standIn(size, frameSize, box).h) / size[1] < 0.55;
// Who a shot is about. A crowded group takes turns: one person after another, then everyone, unless a table cuts them off.
export const turnOf = (n, look, size, frameSize) => { const all = [...(look.solos || []), ...(look.box?.adrift ? [] : [look.box])]; return crowded(look, size, frameSize) ? all[n % all.length] : look.box; };
// Only the part of a mask with that one person.
export function onlyIn(mask, side, [a, b]) { const out = mask.slice(), x0 = Math.round(a * side), x1 = Math.round(b * side); for (let y = 0; y < side; y++) { out.fill(0, y * side, y * side + x0); out.fill(0, y * side + x1, (y + 1) * side); } return out; }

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

// Stands the people on the floor of the new place, as big as fits without cutting anyone off. `box.adrift`: they are cut off by
// something in the clip, such as a table, so that edge goes to the bottom of the picture.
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
  return { w: sw, h: sh, x: Math.round(x), y: box.adrift ? Math.round(H - box.y1 * sh) : sh > H ? Math.round(Math.min(0, Math.max(H - sh, 0.07 * H - box.y0 * sh))) : H - sh };
}

// The picture as it was filmed, in a frame of another shape: as close as it can be with everyone still in it, like a phone
// would have filmed it. Without anyone to keep in, the whole picture.
export function reframe([W, H], [w, h], box) {
  if (!box) return fitBox([W, H], [w, h]); const fit = Math.min(W / w, H / h), cover = Math.max(W / w, H / h), k = Math.max(fit, Math.min(cover, W / ((box.x1 - box.x0) * 1.08 * w), H / ((box.y1 - box.y0) * 1.04 * h)));
  const at = (size, all, a, b) => (all <= size + 0.5 ? (size - all) / 2 : Math.min(0, Math.max(size - all, size / 2 - ((a + b) / 2) * all))); return { w: w * k, h: h * k, x: at(W, w * k, box.x0, box.x1), y: at(H, h * k, box.y0, box.y1) };
}
// The same, but without ever leaving bars: the clip fills the frame, with `box` as near to the middle as its edges allow.
export function filled([W, H], [w, h], box) {
  const k = Math.max(W / w, H / h), at = (size, all, a, b) => Math.min(0, Math.max(size - all, size / 2 - ((a + b) / 2) * all)); return { w: w * k, h: h * k, x: at(W, w * k, box?.x0 ?? 0, box?.x1 ?? 1), y: at(H, h * k, box?.y0 ?? 0, box?.y1 ?? 1) };
}
// Who such a shot is about: everyone if they fit side by side, and otherwise one person after another.
export function inTurn(n, { box, solos = [], best }, [W, H], [w, h]) {
  const k = Math.max(W / w, H / h), one = !box || (box.x1 - box.x0) * w * k <= W * 1.02 ? box : solos.length ? solos[n % solos.length] : best?.box || box;
  return one && { x0: one.x0, x1: one.x1, y0: one.y0, y1: one.y1 };
}
// The whole picture, as big as fits.
export function fitBox([W, H], [w, h]) {
  const fits = Math.min(W / w, H / h), k = Math.abs(w / h - W / H) < 0.01 ? Math.max(W / w, H / h) : fits;
  return { w: w * k, h: h * k, x: (W - w * k) / 2, y: (H - h * k) / 2 };
}

// ---- Framing: the camera comes closer and goes back again from shot to shot, like in a real music video ----
const PATTERNS = { mixed: [0, 1, 0.35, 2, 0, 0.6, 1.4], wide: [0], close: [1, 2, 1.5, 2] };
// `box`: where the people are in the clip. `placed`: where the clip goes, in pixels. `sharp`: how many dots of the finished
// video each dot of the clip already covers. Returns how much closer to go, around which point, and where that point ends up.
export function framing(n, style, box, placed, [W, H], sharp = 1) {
  const list = PATTERNS[style] || PATTERNS.mixed, step = list[n % list.length]; if (!box || (!step && !box.span)) return null;
  const top = (placed.y + box.y0 * placed.h) / H, low = (placed.y + box.y1 * placed.h) / H, x = (placed.x + ((box.x0 + box.x1) / 2) * placed.w) / W, tall = Math.min(1, low) - Math.max(0, top), wide = ((box.x1 - box.x0) * placed.w) / W;
  if (tall <= 0) return null;
  // Someone seen from head to toe can come much closer than someone who already fills the picture. Never so close that it looks soft.
  const head = Math.max(0, top) + tall * (low < 0.985 || tall > 0.8 ? 0.1 : 0.28), alone = box.span ? 0.62 / tall : 1; // one person out of a group fills the picture
  const near = Math.min(Math.max(alone, 1 + step * (tall > 0.55 && wide < 0.45 ? 0.42 : 0.13)), Math.max(1, (box.span ? 3.4 : 2.4) / sharp), wide > 0.75 ? 1.12 : Math.max(1.12, 1.04 / wide)); if (near < 1.03) return null;
  const side = n % 2 ? 0.035 : -0.035;
  const eye = Math.min(0.44, Math.max(head, 0.3 + 0.06 * near)); // where the head goes, unless that would show an edge that has to stay out of sight
  return { zoom: near, from: [x, head], to: [x + (0.5 - x) * Math.min(1, near - 0.75) + side * (near - 1) * 2, box.adrift ? Math.max(eye, 1.005 - (low - head) * near) : eye] };
}

// ---- Words ----
// Where the title goes when it's left to us: half on each side of someone in the middle, stacked in the empty side when they
// stand to one side, big and behind them if it stays readable, and otherwise low, where it never covers a face.
// `placed`: where the clip goes, if people stay in the room they were filmed in.
export function titleSpot([W, H], frameSize, box, fx, solos, placed = null) {
  if (placed) fx = { ...fx, size: 100, x: 0, y: 0 };
  const year = fx.titleKind === 'year' || fx.titleKind === 'song', p = placed || (box && standIn([W, H], frameSize, box)), z = fx.size / 100;
  if (fx.titleAt !== 'auto') return { at: fx.titleAt === 'behind' && !box ? 'top' : fx.titleAt };
  if (!box || (!placed && W < H * 0.9 && crowded({ box, solos }, [W, H], frameSize))) return { at: 'low' };
  const mid = p.x + p.w / 2 + (fx.x / 100) * W, x0 = (mid + (box.x0 - 0.5) * p.w * z) / W, x1 = (mid + (box.x1 - 0.5) * p.w * z) / W, head = (p.y + p.h - (1 - box.y0) * p.h * z) / H + fx.y / 100, left = x0 - 0.03, right = 0.97 - x1;
  if (W >= H * 0.9) {
    if (year && left > 0.2 && right > 0.2 && Math.min(left, right) > 0.6 * Math.max(left, right)) return { at: 'sides', x0, x1 };
    if (Math.max(left, right) > 0.32) return { at: left > right ? 'left' : 'right', x0, x1 };
  }
  return { at: head > 0.24 ? 'behind' : 'low' };
}

// The visitor's own lines, one after the other, each starting on a beat. `every`: beats per line, or 0 to share the video out.
// Returns [{ words, from, to, times }]: when each line shows and when each of its words lights up.
export function timeWords(text, { beats, duration, revealAt }, every = 0) {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 40), begin = (revealAt ?? 0) + (revealAt == null ? 0 : 0.35), marks = beats.filter((t) => t >= begin && t < duration - 0.3); if (!lines.length) return [];
  const snap = (t) => marks.reduce((a, b) => (Math.abs(b - t) < Math.abs(a - t) ? b : a), marks[0] ?? t), starts = [];
  for (let i = 0; i < lines.length; i++) { const t = every ? marks[i * every] : lines.length > marks.length ? begin + ((duration - begin) * i) / lines.length : snap(begin + ((duration - begin) * i) / lines.length); if (t == null || t >= duration - 0.3) break; if (!starts.length || t > starts.at(-1)) starts.push(t); }
  const step = marks.length > 1 ? marks[1] - marks[0] : 0.5;
  return starts.map((from, i) => {
    const to = Math.min(duration, starts[i + 1] ?? (every ? from + every * step : duration)), words = lines[i].split(/\s+/), inside = marks.filter((t) => t >= from - 0.01 && t < to - 0.1), half = inside.flatMap((t, k) => [t, t + ((inside[k + 1] ?? t + step) - t) / 2]).filter((t) => t < to - 0.05), pool = inside.length >= words.length ? inside : half.length >= words.length ? half : null;
    return { words, from, to, times: words.map((_, k) => (pool ? pool[Math.min(k, pool.length - 1)] : from + ((to - from) * 0.75 * k) / words.length)) };
  });
}
// Which line shows at a time, and how many of its words are lit.
export const wordsAt = (lines, time) => { const l = lines.find((x) => time >= x.from - 1e-3 && time < x.to); return l && { line: l, lit: l.times.filter((t) => t <= time + 1e-3).length }; };

// ---- Trimming ----
export const lengthOf = (c) => (c.photo ? MAX_SECONDS : c.to - c.from);

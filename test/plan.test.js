import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { agree, closeUps, crowded, dropSpecks, fitBox, fitSize, footing, framing, headSpots, makePlan, momentAt, onlyIn, outSize, pickReveal, reframe, soloists, standIn, tallness, timeWords, titleSpot, titleTime, towardsPeople, turnOf, whereabouts, wordsAt } from '../site/lib/plan.js';
import { click, dir, ff, pcm } from './helpers.js';

const base = { durations: [14], seconds: 8, beatsPerCut: 4, reveal: false };

test('a song sets the tempo, the cuts and where it starts', async () => {
  const f = join(dir, 'song.wav'); ff('-f', 'lavfi', '-i', click(112, 0.2), f);
  const sound = pcm(f), p = await makePlan({ ...base, song: {}, mono: async () => sound });
  assert.ok(Math.abs(p.bpm - 112) < 1 && p.count >= 3, `${p.bpm} ${p.count}`);
  assert.equal(p.duration, 8);
  assert.ok(p.beats[0] < 0.02, 'starts on a beat');
  await assert.rejects(makePlan({ ...base, song: {}, mono: async () => sound.subarray(0, 22050) }), /song needs/);
});

test('without a song the tapped tempo does it', async () => {
  const p = await makePlan({ ...base, bpm: 120 });
  assert.deepEqual([p.count, p.songStart, p.duration], [4, null, 8]);
  await assert.rejects(makePlan(base), /tempo/);
  await assert.rejects(makePlan({ ...base, bpm: 120, durations: [1.5] }), /2 seconds/);
  assert.equal((await makePlan({ ...base, bpm: 120, seconds: 600, durations: [300] })).duration, 60);
});

test('starts as today, then goes back on a beat with the title', async () => {
  const p = await makePlan({ ...base, bpm: 120, reveal: true });
  assert.equal(p.revealAt, 1);
  assert.ok(pickReveal(3, [], 4) < 1.6, 'most of a short video is in the past');
  const before = momentAt(p, 0.9), at = momentAt(p, 1.001), half = momentAt(p, 1.25), after = momentAt(p, 2), late = momentAt(p, 1 + titleTime(8) + 0.5);
  assert.deepEqual([before.old, before.title], [false, 0]);
  assert.ok(at.old && at.warp < 0.05 && half.warp > 0.2 && half.warp < 0.9, 'the past opens up from the middle');
  assert.deepEqual([after.title, after.warp, late.title], [1, 1, 0]);
});

test('the opening is short, however long the video is', () => {
  for (const d of [3, 5, 8, 15, 60]) for (const gap of [0.35, 0.5, 0.8]) { const beats = Array.from({ length: 200 }, (_, i) => i * gap), at = pickReveal(d, beats, 4); assert.ok(at >= 0.4 && at <= 1.6 && at <= Math.max(0.7, d * 0.2) + 1e-9, `${d} ${gap} ${at}`); }
});

test('a wide clip in a tall video comes close enough to fill it, with everyone still in it', () => {
  const one = reframe([720, 1280], [1280, 720], { x0: 0.6, x1: 0.75, y0: 0.2, y1: 1 }); assert.ok(one.h >= 1279 && one.x <= 0 && one.x + one.w >= 720 && one.x + 0.6 * one.w >= 0 && one.x + 0.75 * one.w <= 720);
  const many = reframe([720, 1280], [1280, 720], { x0: 0.05, x1: 0.95, y0: 0.2, y1: 1 }); assert.ok(many.x + 0.05 * many.w >= -1 && many.x + 0.95 * many.w <= 721);
  assert.deepEqual(reframe([720, 1280], [720, 1280], { x0: 0.1, x1: 0.9, y0: 0, y1: 1 }), { w: 720, h: 1280, x: 0, y: 0 }); assert.deepEqual(reframe([720, 1280], [1280, 720], null).w, 720);
});

test('the lights swap on every beat', async () => {
  const p = await makePlan({ ...base, bpm: 60 });
  assert.deepEqual([0.5, 1.5, 2.5, 3.5].map((t) => momentAt(p, t).beat), [0, 1, 0, 1]);
  assert.ok(momentAt(p, 2).pulse > 0.99 && momentAt(p, 2.9).pulse < 0.05);
});

test('people keep their size in the same shape and fill a new one', () => {
  const box = { x0: 0.4, x1: 0.6, y0: 0.2, y1: 1 };
  assert.deepEqual(standIn([1280, 720], [1280, 720], box), { w: 1280, h: 720, x: 0, y: 0 });
  const p = standIn([720, 1280], [1280, 720], box);
  assert.equal(p.y + p.h, 1280);
  assert.ok(p.x + box.x0 * p.w >= 0 && p.x + box.x1 * p.w <= 720, 'nobody is cut off');
  assert.ok(p.h > 720);
  assert.equal(standIn([720, 1280], [1280, 720], { ...box, y0: 0 }).h, 1280, 'a close-up fills the height');
  assert.equal(whereabouts(new Uint8Array(100), [10, 10]), null);
  const m = new Uint8Array(100); for (const i of [44, 45, 54, 55]) m[i] = 255;
  assert.deepEqual(whereabouts(m, [10, 10]), { x0: 0.4, x1: 0.6, y0: 0.4, y1: 0.6 });
  const auto = { titleAt: 'auto', titleKind: 'year', size: 100, x: 0, y: 0 }, spot = (b, fx = auto) => titleSpot([1280, 720], [1280, 720], b, fx).at;
  assert.equal(spot({ ...box, x0: 0.35, x1: 0.65 }), 'sides');
  assert.equal(spot({ ...box, x0: 0.02, x1: 0.4 }), 'right');
  assert.equal(spot({ ...box, x0: 0.6, x1: 0.98 }), 'left');
  assert.equal(spot({ ...box, x0: 0.05, x1: 0.95, y0: 0.05 }), 'low', 'never over a face');
  assert.equal(spot({ ...box, x0: 0.05, x1: 0.95, y0: 0.4 }), 'behind');
  assert.equal(spot(null, { ...auto, titleAt: 'behind' }), 'top');
  assert.equal(spot(null), 'low');
});

test('shots move to moments with people in them', () => {
  const seen = [[1, 0], [3, 900], [5, 1000], [7, 0], [9, 0]].map(([t, area]) => ({ t, area })), cuts = [{ start: 0, end: 60 }, { start: 120, end: 180 }, { start: 240, end: 300 }];
  assert.deepEqual(towardsPeople(cuts, 10, seen), [{ start: 60, end: 120 }, { start: 120, end: 180 }, { start: 120, end: 180 }]);
  assert.equal(towardsPeople(cuts, 10, seen.map((s) => ({ ...s, area: 0 }))), cuts, 'nobody anywhere');
  const m = new Uint8Array(100); m[44] = m[54] = 255; assert.equal(tallness(m, [10, 10]), 0.2);
});

test('pictures that keep their background are never cropped', () => {
  assert.deepEqual(fitSize([3840, 2160]), [1280, 720]);
  assert.deepEqual(fitSize([101, 77]), [102, 78]);
  const b = fitBox([720, 1280], [1280, 720]);
  assert.deepEqual([b.w, Math.round(b.h), Math.round(b.y)], [720, 405, 438]);
});

test('small clips still make a full size video', () => {
  assert.deepEqual([outSize('original', [320, 568]), outSize('original', [1920, 1080], 1080), outSize('tall', [640, 480]), outSize('wide', [100, 100], 1080)], [[720, 1278], [1920, 1080], [720, 1280], [1920, 1080]]);
});

const side = 100, person = (...boxes) => { const m = new Uint8Array(side * side); for (const [x, y, w, h] of boxes) for (let j = y; j < y + h; j++) m.fill(255, j * side + x, j * side + x + w); return m; };
test('a lamp that was taken for a person goes, people stay', () => {
  const m = person([5, 20, 20, 70], [50, 40, 12, 45], [80, 5, 5, 5]);
  dropSpecks(m, side, side);
  assert.deepEqual([[10, 40], [55, 50], [82, 7]].map(([x, y]) => m[y * side + x]), [255, 255, 0]);
});

test('everyone who is small gets a closer look of their own', () => {
  const two = closeUps(person([10, 40, 10, 40], [70, 40, 10, 40]), side);
  assert.equal(two.length, 2);
  assert.ok(two.some(([x, , w]) => x <= 0.1 && x + w >= 0.2) && two.some(([x, , w]) => x <= 0.7 && x + w >= 0.8));
  assert.equal(closeUps(person(), side).length, 0);
  const heads = headSpots(person([10, 40, 14, 55], [70, 40, 14, 55]), side, [1280, 720]);
  for (const x of [0.17, 0.77]) assert.ok(heads.some(([a, b, s]) => Math.abs(a - x * 1280) < s / 3 && Math.abs(b - 0.45 * 720) < s / 2), `a square around the head at ${x}: ${JSON.stringify(heads)}`);
});

test('only people who can be seen down to their feet stand on the floor', () => {
  assert.ok(footing(person([40, 20, 10, 60]), side, [1280, 720]) > 0.5);
  assert.equal(footing(person([30, 30, 40, 70]), side, [1280, 720]), 0, 'cut off by the picture');
});

test('a group that would be tiny is filmed one by one', () => {
  const m = person([5, 40, 12, 40], [45, 45, 10, 35], [80, 40, 12, 40]), solos = soloists(m, side), look = { box: whereabouts(m, [side, side]), solos };
  assert.equal(solos.length, 3); assert.ok(solos[1].span[0] > 0.17 && solos[1].span[1] < 0.8);
  const one = onlyIn(m, side, solos[1].span); assert.deepEqual([10, 50, 85].map((x) => one[50 * side + x]), [0, 255, 0]);
  assert.deepEqual([crowded(look, [720, 1280], [1280, 720]), crowded({ ...look, solos: [] }, [720, 1280], [1280, 720])], [true, false]);
  assert.deepEqual([0, 1, 2, 3, 4].map((n) => turnOf(n, look, [720, 1280], [1280, 720])), [...solos, look.box, solos[0]]);
  assert.equal(soloists(person([5, 40, 50, 40]), side).length, 0);
  assert.equal(titleSpot([720, 1280], [1280, 720], look.box, { titleAt: 'auto', titleKind: 'year', size: 100, x: 0, y: 0 }, solos).at, 'low');
});

test('the camera comes closer from shot to shot, and puts the edge where a table cut someone off out of sight', () => {
  const box = { x0: 0.4, x1: 0.6, y0: 0.2, y1: 0.75 }, placed = { x: 0, y: 0, w: 1280, h: 720 }, S = [1280, 720];
  assert.equal(framing(0, 'mixed', box, placed, S), null);
  assert.ok(framing(3, 'mixed', box, placed, S).zoom > framing(2, 'mixed', box, placed, S).zoom);
  assert.equal(framing(3, 'wide', box, placed, S), null);
  const cut = { ...box, adrift: true }, p = standIn(S, S, cut); assert.ok(Math.abs(p.y + cut.y1 * p.h - 720) < 2, 'the cut-off edge is at the bottom of the picture');
  const alone = framing(0, 'mixed', { ...cut, span: [0, 0.7] }, p, S, 0.5); assert.ok(alone.zoom >= 1.12, 'one of a group fills the picture');
  assert.ok(((p.y + cut.y1 * p.h) / 720 - alone.from[1]) * alone.zoom + alone.to[1] > 0.99, 'and the edge stays out of sight');
  assert.ok(framing(3, 'close', box, placed, S, 2).zoom <= 1.2, 'a small clip is not blown up');
});

test('words light up one by one on the beat, and start after the way back in time', async () => {
  const p = await makePlan({ ...base, bpm: 120, reveal: true }), lines = timeWords('We were young\n\nWe were loud', p, 4);
  assert.deepEqual(lines.map((l) => l.words.join(' ')), ['We were young', 'We were loud']);
  assert.ok(lines[0].from >= p.revealAt - 0.01 && lines[1].from >= lines[0].to - 0.01);
  const at = (t) => wordsAt(lines, t); assert.equal(at(0.5), undefined);
  assert.ok(at(lines[0].from).lit >= 1 && at(lines[0].to - 0.01).lit === 3);
  assert.deepEqual(timeWords('  \n', p), []);
});

test('two people finders: gaps in a person are filled, but a table or a chair does not become part of them', () => {
  const N = 64, box = (list) => { const m = new Float32Array(N * N); for (const [x0, y0, x1, y1, v = 1] of list) for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) m[y * N + x] = v; return m; }, at = (m, x, y) => m[y * N + x];
  // Both see a person. One misses a big print on the chest, the other takes a table for a part of them.
  const one = box([[24, 10, 40, 60], [28, 26, 36, 38, 0]]), two = box([[24, 10, 40, 60], [40, 44, 62, 52]]), sum = agree(one, two, N);
  assert.ok(at(sum, 32, 32) > 0.9, 'the print is part of them'); assert.ok(at(sum, 55, 48) < 0.35, 'the table is not'); assert.ok(at(sum, 30, 20) > 0.9);
  // Someone that only one of them can see counts if there is skin.
  const far = box([[4, 20, 12, 44]]), skin = box([[6, 20, 10, 26]]);
  assert.ok(at(agree(far, box([]), N, skin), 8, 30) > 0.9); assert.ok(at(agree(far, box([]), N, box([])), 8, 30) < 0.35);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { fitBox, fitSize, makePlan, momentAt, pickReveal, standIn, tallness, titleSpot, dropSpecks, closeUp, towardsPeople, whereabouts } from '../site/lib/plan.js';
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

test('starts as today, then goes back on a beat with a flash and the title', async () => {
  const p = await makePlan({ ...base, bpm: 120, reveal: true });
  assert.equal(p.revealAt, 2);
  assert.equal(pickReveal(3, [], 4), 3 * 0.35);
  const before = momentAt(p, 1.9), at = momentAt(p, 2), after = momentAt(p, 3), late = momentAt(p, 6.5);
  assert.deepEqual([before.old, before.title, before.white], [false, 0, 0]);
  assert.deepEqual([at.old, at.white > 0.9], [true, true]);
  assert.deepEqual([after.title, after.white, late.title], [1, 0, 0]);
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
  const auto = { titleAt: 'auto', size: 100, y: 0 };
  assert.equal(titleSpot([1280, 720], [1280, 720], { ...box, y0: 0.05 }, auto), 'low');
  assert.equal(titleSpot([1280, 720], [1280, 720], { ...box, y0: 0.4 }, auto), 'behind');
  assert.equal(titleSpot([1280, 720], [1280, 720], null, { ...auto, titleAt: 'behind' }), 'top');
  assert.equal(titleSpot([1280, 720], [1280, 720], null, auto), 'top');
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

test('a lamp that was taken for a person goes, people stay', () => {
  const w = 60, h = 40, m = new Uint8Array(w * h * 4), box = (x, y, a, b) => { for (let j = y; j < y + b; j++) for (let i = x; i < x + a; i++) m[(j * w + i) * 4 + 3] = 255; };
  box(5, 5, 14, 30); box(30, 15, 8, 20); box(50, 2, 5, 3);
  assert.equal(dropSpecks(m, w, h), 1);
  assert.deepEqual([[10, 10], [33, 20], [52, 3]].map(([x, y]) => m[(y * w + x) * 4 + 3]), [255, 255, 0]);
  assert.equal(dropSpecks(m, w, h), 0);
});

test('a closer look goes around everyone, and only when they are small', () => {
  const m = new Uint8Array(100 * 100), box = (x, y, a, b) => { for (let j = y; j < y + b; j++) m.fill(255, j * 100 + x, j * 100 + x + a); };
  assert.equal(closeUp(m, 100), null);
  box(20, 40, 10, 40); box(50, 40, 10, 40);
  const [x, y, w, h] = closeUp(m, 100);
  assert.ok(x < 0.2 && y < 0.4 && x + w > 0.6 && y + h > 0.8 && w < 0.7);
  m.fill(255); assert.equal(closeUp(m, 100), null);
});

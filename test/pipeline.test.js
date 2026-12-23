import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { readFile } from 'node:fs/promises';
import { pickReveal, planPieces, standIn, whereabouts } from '../site/lib/render.js';
import { transform } from '../site/lib/pipeline.js';
import { dir, ff, video, song, tools, info, colour } from './helpers.js';

const base = { dir, videos: [video], song, look: 'seventies', seconds: 8, songStart: null, beatsPerCut: 4 };
const make = (o, s) => transform({ ...base, ...o }, tools, s);

test('film look render, end to end', async () => {
  const seen = [];
  const r = await make({}, (_, p) => seen.push(p));
  const p = await info(r.out);
  assert.ok(p.hasAudio && Math.abs(p.duration - 8) < 0.1, String(p.duration));
  assert.ok(r.cuts >= 3 && Math.abs(r.bpm - 112) < 1);
  assert.deepEqual(seen, [...seen].sort((a, b) => a - b), 'progress only goes up');
});

test('keeps original sound when uncut, with or without the song', async () => {
  assert.equal((await make({ beatsPerCut: 0, originalVolume: 0.4 })).cuts, 1);
  assert.ok((await info((await make({ beatsPerCut: 0, originalVolume: 0.4, silent: true, seconds: 3 })).out)).hasAudio);
});

test('no song file: cuts follow the tapped tempo and the video is silent', async () => {
  const r = await make({ song: null, bpm: 120 });
  const p = await info(r.out);
  assert.ok(!p.hasAudio && Math.abs(p.duration - 8) < 0.1);
  assert.deepEqual([r.cuts, r.songStart], [4, null]);
  await assert.rejects(make({ song: null }), /tempo/);
  assert.ok(!(await info((await make({ silent: true, seconds: 3 })).out)).hasAudio);
});

test('starts as today, then goes back on a beat with the title', async () => {
  const grey = join(dir, 'grey.mp4'), title = join(dir, 'red.png');
  ff('-f', 'lavfi', '-i', 'color=0x808080:s=320x240:r=30:d=8', '-pix_fmt', 'yuv420p', grey);
  ff('-f', 'lavfi', '-i', 'color=red:s=320x240:d=1', '-frames:v', '1', title);
  let asked;
  const r = await make({ videos: [grey], song: null, bpm: 120, reveal: true, look: 'clean', caption: (w, h) => { asked = [w, h]; return readFile(title); } });
  assert.deepEqual(asked, [320, 240]);
  assert.ok(r.reveal === 2 || r.reveal === 4, String(r.reveal));
  const [before, during, later] = [r.reveal - 0.5, r.reveal + 1.5, 7.5].map((t) => colour(r.out, t));
  assert.ok(Math.abs(before[0] - before[1]) < 6, `untouched before: ${before}`);
  assert.ok(during[0] > during[1] + 100, `title after: ${during}`);
  assert.ok(Math.abs(later[0] - later[1]) < 6, `title gone: ${later}`);
  assert.equal(pickReveal(10, [], 4), 3);
});

test('several clips of different shapes become one vertical video', async () => {
  const tall = join(dir, 'tall.mp4');
  ff('-f', 'lavfi', '-i', 'testsrc=s=360x640:r=24:d=3', '-pix_fmt', 'yuv420p', tall);
  const p = await info((await make({ videos: [video, tall], shape: 'tall', seconds: 7 })).out);
  assert.deepEqual(p.size, [720, 1280]);
  assert.ok(Math.abs(p.duration - 7) < 0.1, String(p.duration));
  assert.deepEqual((await info((await make({ videos: [video, tall], seconds: 4 })).out)).size, [640, 360]);
});

test('pieces cover every frame once and change at the right moment', () => {
  const shots = [[{ start: 0, end: 100 }, { start: 200, end: 230 }], [{ start: 5, end: 170 }]];
  const pieces = planPieces(shots, 45, 2);
  let at = 0;
  for (const p of pieces) { assert.equal(p.at, at); assert.ok(p.frames > 0 && p.frames <= 45); assert.equal(p.old, p.at >= 60); at += p.frames; }
  assert.equal(at, 295);
  assert.deepEqual(pieces.filter((p) => p.flash).map((p) => p.at), [60]);
  assert.ok(planPieces(shots, 45).every((p) => p.old && !p.flash));
});

test('upright phone video stored sideways stays upright', async () => {
  const side = join(dir, 'side.mp4');
  ff('-display_rotation', '90', '-i', video, '-c', 'copy', side);
  assert.deepEqual((await info(side)).size, [360, 640]);
  assert.deepEqual((await info((await make({ videos: [side], seconds: 2 })).out)).size, [360, 640]);
});

test('people move to a new place whose lights change on the beat', async () => {
  const flat = (c) => async (w, h) => { const f = join(dir, `${c}.png`); ff('-f', 'lavfi', '-i', `color=${c}:s=${w}x${h}`, '-frames:v', '1', f); return tools.read(f); };
  const [red, blue] = [flat('red'), flat('blue')];
  const r = await make({ videos: [video], song: null, bpm: 60, seconds: 4, shape: 'tall', look: 'clean', place: (w, h, beat) => (beat ? blue : red)(w, h) });
  assert.equal(r.placed, 1);
  assert.deepEqual((await info(r.out)).size, [720, 1280]);
  const corner = (t) => { const f = join(dir, 'corner.mp4'); ff('-i', r.out, '-vf', 'crop=80:80:0:0', f); return colour(f, t); };
  const [a, b] = [corner(0.5), corner(1.5)];
  assert.ok(a[0] > a[2] + 60 && b[2] > b[0] + 60, `${a} ${b}`);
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
});

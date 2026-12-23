import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { readFile } from 'node:fs/promises';
import { pickReveal, planPieces } from '../site/lib/render.js';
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
  const r = await make({ videos: [grey], song: null, bpm: 120, reveal: true, look: 'clean', caption: (...s) => { asked = s; return readFile(title); } });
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

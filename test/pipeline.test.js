import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { SCENES } from '../src/eras.js';
import { probe } from '../src/ffmpeg.js';
import { transform } from '../src/pipeline.js';
import { dir, ff, video, song } from './helpers.js';

const base = { dir, videos: [video], song, scene: SCENES[7], seconds: 8, songStart: null, beatsPerCut: 4, originalVolume: 0 };

test('film look render, end to end', async () => {
  const r = await transform(base);
  const p = await probe(r.out);
  assert.ok(p.hasAudio && Math.abs(p.duration - 8) < 0.1, String(p.duration));
  assert.ok(r.cuts >= 3 && Math.abs(r.bpm - 112) < 1);
});

test('keeps original sound when uncut', async () => {
  assert.equal((await transform({ ...base, beatsPerCut: 0, originalVolume: 0.4 })).cuts, 1);
});

test('several clips of different shapes become one vertical video', async () => {
  const tall = join(dir, 'tall.mp4');
  ff('-f', 'lavfi', '-i', 'testsrc=s=360x640:r=24:d=3', '-pix_fmt', 'yuv420p', tall);
  const r = await transform({ ...base, videos: [video, tall], shape: 'tall', seconds: 7 });
  const p = await probe(r.out);
  assert.deepEqual(p.size, [720, 1280]);
  assert.ok(Math.abs(p.duration - 7) < 0.1, String(p.duration));
  const same = await probe((await transform({ ...base, videos: [video, tall], seconds: 4 })).out);
  assert.deepEqual(same.size, [640, 360]);
});

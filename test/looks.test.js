import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { LOOKS } from '../src/looks.js';
import { probe, finish } from '../src/ffmpeg.js';
import { dir, video, song } from './helpers.js';

test('every look renders', async () => {
  for (const look of Object.keys(LOOKS)) {
    const out = join(dir, `${look}.mp4`);
    await finish({ video, song, out, look, songStart: 0, duration: 1 });
    assert.ok(Math.abs((await probe(out)).duration - 1) < 0.1);
  }
});

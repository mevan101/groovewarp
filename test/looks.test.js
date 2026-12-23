import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { LOOKS } from '../site/lib/looks.js';
import { pieceArgs } from '../site/lib/render.js';
import { dir, video, tools, info } from './helpers.js';

test('every look renders', async () => {
  const src = await info(video);
  for (const look of Object.keys(LOOKS)) {
    const out = join(dir, `${look}.mp4`);
    await tools.run(pieceArgs({ src: video, info: src, piece: { from: 0, frames: 30, at: 0, old: true }, size: [640, 360], look, out }));
    assert.ok(Math.abs((await info(out)).duration - 1) < 0.1);
  }
});

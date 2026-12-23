import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { LOOKS } from '../site/lib/looks.js';
import { finishArgs } from '../site/lib/render.js';
import { dir, video, song, tools, info } from './helpers.js';

test('every look renders', async () => {
  for (const look of Object.keys(LOOKS)) {
    const out = join(dir, `${look}.mp4`);
    await tools.run(finishArgs({ video, song, out, look, duration: 1 }));
    assert.ok(Math.abs((await info(out)).duration - 1) < 0.1);
  }
});

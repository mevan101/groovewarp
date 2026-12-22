import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { readFileSync } from 'node:fs';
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

test('AI restyle follows the Runway API, and survives a blip', async () => {
  const seen = [];
  let polls = 0;
  const srv = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = Buffer.concat(chunks);
    seen.push({ path: `${req.method} ${req.url}`, h: req.headers, body });
    const u = `http://localhost:${srv.address().port}`;
    const send = (j, s = 200) => { res.writeHead(s); res.end(JSON.stringify(j)); };
    if (req.url === '/v1/uploads') return send({ uploadUrl: `${u}/bucket`, fields: { key: 'abc' }, runwayUri: 'runway://clip' });
    if (req.url === '/bucket') return send({}, 201);
    if (req.url === '/v1/video_to_video') return send({ id: 'task1' });
    if (req.url === '/out.mp4') return res.end(readFileSync(video));
    return [() => send({}, 502), () => send({ status: 'RUNNING' }), () => send({ status: 'SUCCEEDED', output: [`${u}/out.mp4`] })][polls++]();
  }).listen(0);
  process.env.RUNWAY_BASE_URL = `http://localhost:${srv.address().port}`;
  process.env.RUNWAYML_API_SECRET = 'test';
  const r = await transform({ ...base, ai: true, promptText: 'hello' }, () => {}, { pollMs: 5 });
  srv.close();
  assert.ok(Math.abs((await probe(r.out)).duration - 8) < 0.1);
  const edit = seen.find((s) => s.path === 'POST /v1/video_to_video');
  assert.deepEqual(JSON.parse(edit.body), { model: 'aleph2', videoUri: 'runway://clip', promptText: 'hello' });
  assert.equal(edit.h['x-runway-version'], '2024-11-06');
  const up = seen.find((s) => s.path === 'POST /bucket');
  assert.ok(up.body.includes('name="key"') && up.body.includes('ftyp') && !up.h.authorization);
  assert.equal(seen.filter((s) => s.path === 'POST /v1/video_to_video').length, 1);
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

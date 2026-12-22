import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { dir, video, song } from './helpers.js';

const PORT = 4177, data = join(dir, 'data');
process.env.PUBLIC_ORIGIN = 'https://site.test';
const { allow, sweep, LIMITS } = await import('../src/public.js');
const { lookupSongShared } = await import('../src/song.js');
mkdirSync(join(data, 'uploads'), { recursive: true });
writeFileSync(join(data, 'uploads', 'leftover'), 'x');
const srv = spawn('node', ['src/server.js'], { env: { ...process.env, PORT, DATA_DIR: data, TRUST_PROXY: '1', RUNWAYML_API_SECRET: 'secret' }, stdio: ['ignore', 'pipe', 'inherit'] });
after(() => srv.kill());
await new Promise((r) => srv.stdout.once('data', r));

const call = (method, path, { body, cookie, headers = {} } = {}) => new Promise((resolve, reject) => {
  const raw = body && !Buffer.isBuffer(body) ? JSON.stringify(body) : body;
  const q = http.request({ port: PORT, method, path, headers: { host: 'site.test', ...(raw && { 'content-length': Buffer.byteLength(raw) }), ...(cookie && { cookie }), ...headers } }, async (res) => {
    const c = []; for await (const x of res) c.push(x);
    const b = Buffer.concat(c); let j; try { j = JSON.parse(b); } catch {}
    resolve({ status: res.statusCode, headers: res.headers, j, size: b.length });
  });
  q.on('error', reject); q.end(raw);
});
const visit = async () => (await call('GET', '/api/config')).headers['set-cookie'][0].split(';')[0];

test('public site: private files, no paid AI, cleanup', async () => {
  assert.ok(!readdirSync(join(data, 'uploads')).includes('leftover'));
  const [ann, bob] = [await visit(), await visit()];
  assert.notEqual(ann, bob);
  assert.equal((await call('GET', '/api/config')).j.ai, false, 'the owner key must stay unused');
  assert.equal((await call('GET', '/', { headers: { host: 'evil.test' } })).status, 403);
  assert.equal((await call('POST', '/api/forget', { body: {}, cookie: ann, headers: { origin: 'https://evil.test' } })).status, 403);
  const v = (await call('POST', '/api/upload?kind=video', { body: readFileSync(video), cookie: ann })).j.id;
  const s = (await call('POST', '/api/upload?kind=song', { body: readFileSync(song), cookie: ann })).j.id;
  const job = { videos: [v], song: s, scene: 'disco-70s', seconds: 2, beatsPerCut: 4, rights: true };
  const go = (b, cookie) => call('POST', '/api/jobs', { body: b, cookie });
  assert.equal((await go(job, bob)).status, 404);
  assert.equal((await go({ ...job, rights: false }, ann)).status, 400);
  assert.equal((await go({ ...job, ai: true, consent: true }, ann)).status, 400);
  const { j: { id } } = await go(job, ann);
  assert.equal((await go(job, ann)).status, 429, 'one at a time per visitor');
  let st;
  do { await new Promise((r) => setTimeout(r, 200)); st = (await call('GET', `/api/jobs/${id}`, { cookie: ann })).j; } while (st.state === 'working');
  assert.equal(st.state, 'done');
  assert.ok(!('sid' in st));
  assert.equal((await call('GET', `/result/${id}`, { cookie: bob })).status, 404);
  assert.equal((await call('GET', `/api/jobs/${id}`, { cookie: bob })).status, 404);
  assert.ok((await call('GET', `/result/${id}`, { cookie: ann })).size > 1000);
  assert.deepEqual(readdirSync(join(data, 'jobs', id)), ['final.mp4']);
  await call('POST', '/api/forget', { body: {}, cookie: ann });
  assert.deepEqual([readdirSync(join(data, 'uploads')), readdirSync(join(data, 'jobs'))], [[], []]);
  assert.equal((await call('POST', '/api/upload?kind=video', { cookie: ann, headers: { 'content-length': 999 * 1024 ** 2 } })).status, 413);
});

test('hourly limits reset, and old files go but busy ones stay', async () => {
  for (let i = 0; i < 3; i++) allow('x', 3, 1000);
  assert.throws(() => allow('x', 3, 2000), { status: 429 });
  allow('x', 3, 3_700_000);
  for (const f of ['old', 'busy']) writeFileSync(join(data, 'uploads', f), 'x');
  await sweep(data, new Set(['busy']), Date.now() + LIMITS.keepMs + 5000);
  assert.deepEqual(readdirSync(join(data, 'uploads')), ['busy']);
});

test('song lookups take turns and repeats are free', async () => {
  const at = [];
  const look = async () => { at.push(Date.now()); return {}; };
  await Promise.all([lookupSongShared('a', '', look, 100), lookupSongShared('A', '', look, 100), lookupSongShared('b', '', look, 100)]);
  assert.equal(at.length, 2);
  assert.ok(at[1] - at[0] >= 95);
});

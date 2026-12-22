import http from 'node:http';
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, rm, stat, readFile, readdir } from 'node:fs/promises';
import { pipeline as pipe } from 'node:stream/promises';
import { randomUUID } from 'node:crypto';
import { PUBLIC, LIMITS, allow, visitor, clientIp, owns, claim, sweep, forget, reserve } from './public.js';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCENES, getScene, pickScene, buildPrompt, describeScene, GUARD, PROMPT_LIMIT } from './eras.js';
import { lookupSongShared } from './song.js';
import { probe, SHAPES } from './ffmpeg.js';
import { transform, MAX_SECONDS } from './pipeline.js';
import { hasKey as keySet, CENTS_PER_SECOND, MIN_CENTS } from './runway.js';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DATA = process.env.DATA_DIR || join(ROOT, 'data');
// Until visitors can pay, a public site must not spend the owner's Runway balance.
const hasKey = () => keySet() && !PUBLIC;
const ID = /^[0-9a-f-]{36}$/;
const jobs = new Map();
let queue = Promise.resolve(); // one render at a time
let waiting = 0;

const STATIC = { '/': ['index.html', 'text/html'], '/app.js': ['app.js', 'text/javascript'], '/style.css': ['style.css', 'text/css'] };
const bad = (msg, status = 400) => Object.assign(new Error(msg), { status });
const json = (res, body, status = 200) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body)); };

async function readJson(req) {
  let s = '';
  for await (const c of req) if ((s += c).length > 20_000) throw bad('Request too large.', 413);
  try { return JSON.parse(s); } catch { throw bad('Bad request.'); }
}

async function upload(req, kind, sid) {
  if (!['video', 'song'].includes(kind)) throw bad('Unknown upload type.');
  const id = randomUUID();
  const file = join(DATA, 'uploads', id);
  let size = 0;
  const release = await reserve(DATA, Number(req.headers['content-length']) || LIMITS.uploadBytes);
  try {
    await pipe(req, async function* (src) {
      for await (const c of src) {
        if ((size += c.length) > LIMITS.uploadBytes) throw bad(`Files can be up to ${LIMITS.uploadBytes / 1024 ** 2} MB.`, 413);
        yield c;
      }
    }, createWriteStream(file));
    const info = await probe(file).catch(() => null);
    if (!info || (kind === 'video' ? !info.hasVideo : !info.hasAudio)) throw bad(kind === 'video' ? "That file isn't a video I can read." : 'That file has no sound I can read.');
    if (info.duration > LIMITS.mediaSeconds) throw bad(`Files can be up to ${LIMITS.mediaSeconds / 60} minutes long.`, 413);
    if (kind === 'video' && info.pixels > LIMITS.pixels) throw bad('Videos can be up to 4K.', 413);
    claim(sid, 'uploads', id);
    return { id, duration: info.duration, title: info.tags.title || '', artist: info.tags.artist || '' };
  } catch (e) { await rm(file, { force: true }); throw e; }
  finally { release(); }
}

const num = (v, lo, hi, name) => {
  if (typeof v !== 'number' || !(v >= lo && v <= hi)) throw bad(`${name} must be between ${lo} and ${hi}.`);
  return v;
};

async function startJob(b, sid, ip) {
  const scene = getScene(b.scene);
  if (!scene) throw bad('Pick a scene first.');
  const vids = b.videos;
  if (!Array.isArray(vids) || !vids.length || ![...vids, b.song].every((i) => typeof i === 'string' && ID.test(i))) throw bad('Add a video and a song first.');
  if (vids.length > LIMITS.clips) throw bad(`Use up to ${LIMITS.clips} videos at a time.`);
  const ids = [...vids, b.song];
  if (!ids.every((i) => owns(sid, i))) throw bad('That upload is gone. Add the file again.', 404);
  if (PUBLIC && b.rights !== true) throw bad('Confirm that you may use this video and song.');
  const files = ids.map((i) => join(DATA, 'uploads', i));
  for (const f of files) await stat(f).catch(() => { throw bad('That upload is gone. Add the file again.', 404); });
  const ai = b.ai === true;
  const opts = {
    scene, ai, videos: files.slice(0, -1), song: files.at(-1),
    shape: Object.hasOwn(SHAPES, b.shape) ? b.shape : 'original',
    seconds: num(b.seconds, 2, MAX_SECONDS, 'Length'),
    songStart: b.songStart == null ? null : num(b.songStart, 0, 36_000, 'Song start'),
    beatsPerCut: [0, 2, 4, 8].includes(b.beatsPerCut) ? b.beatsPerCut : 4,
    originalVolume: num(b.originalVolume ?? 0, 0, 1, 'Original sound'),
  };
  if (ai) {
    if (!hasKey()) throw bad('Changing clothes needs a Runway API key. Add RUNWAYML_API_SECRET to .env and restart.');
    if (b.consent !== true) throw bad('Confirm that everyone in the video is an adult who agreed to this.');
    const text = String(b.prompt || '').trim() || buildPrompt(scene);
    opts.promptText = `${text} ${GUARD}`;
    if (opts.promptText.length > PROMPT_LIMIT) throw bad(`The instructions are ${opts.promptText.length - PROMPT_LIMIT} characters too long.`);
  }
  if (PUBLIC) {
    if ([...jobs.values()].some((j) => j.sid === sid && j.state === 'working')) throw bad('Your last video is still being made.', 429);
    if (waiting >= LIMITS.queue) throw bad('Too many videos are being made right now. Try again in a few minutes.', 503);
    allow(`job ${ip}`, LIMITS.jobsPerHour);
  }
  const id = randomUUID();
  opts.dir = join(DATA, 'jobs', id);
  await mkdir(opts.dir, { recursive: true });
  const job = { sid, files: ids, state: 'working', status: 'Waiting for another video to finish' };
  jobs.set(id, job);
  claim(sid, 'jobs', id);
  waiting++;
  queue = queue.then(async () => {
    try {
      const r = await transform(opts, (s) => { job.status = s; });
      Object.assign(job, { state: 'done', bpm: r.bpm, cuts: r.cuts, duration: r.duration, songStart: r.songStart, url: `/result/${id}` });
    } catch (e) {
      console.error(e);
      Object.assign(job, { state: 'failed', error: PUBLIC && !e.friendly ? "That video couldn't be made. Try another file or a shorter length." : e.message });
    } finally {
      waiting--;
      job.ended = Date.now();
      if (PUBLIC) for (const f of await readdir(opts.dir)) if (f !== 'final.mp4') await rm(join(opts.dir, f), { force: true });
    }
  });
  return { id };
}

async function sendVideo(req, res, id) {
  const file = join(DATA, 'jobs', id, 'final.mp4');
  const { size } = await stat(file).catch(() => { throw bad('Not found.', 404); });
  const m = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
  const head = { 'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes' };
  const start = m ? Number(m[1]) : 0;
  const end = m && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  if (start > end) { res.writeHead(416, { 'Content-Range': `bytes */${size}` }); return res.end(); }
  if (m) head['Content-Range'] = `bytes ${start}-${end}/${size}`;
  res.writeHead(m ? 206 : 200, { ...head, 'Content-Length': end - start + 1 });
  await pipe(createReadStream(file, { start, end }), res).catch(() => {}); // the browser hung up
}

async function route(req, res) {
  if (req.url === '/healthz') return json(res, { ok: true });
  // On your own computer, only this computer's page may call the app. In public, only the site's own page.
  const host = req.headers.host || '';
  if (PUBLIC ? host !== PUBLIC.host : !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) throw bad(PUBLIC ? 'Wrong address.' : 'Open this app at localhost.', 403);
  if (req.headers.origin && req.headers.origin !== (PUBLIC ? PUBLIC.origin : `http://${host}`)) throw bad('Blocked.', 403);
  const url = new URL(req.url, `http://${host}`);
  const key = `${req.method} ${url.pathname}`;
  const sid = visitor(req, res);
  const ip = clientIp(req);
  if (req.method === 'GET' && STATIC[url.pathname]) {
    const [name, type] = STATIC[url.pathname];
    res.writeHead(200, { 'Content-Type': `${type}; charset=utf-8`, 'Cache-Control': 'no-cache' });
    return res.end(await readFile(join(ROOT, 'public', name)));
  }
  if (key === 'GET /api/config') {
    return json(res, { ai: hasKey(), public: !!PUBLIC, keepMinutes: LIMITS.keepMs / 60_000, centsPerSecond: CENTS_PER_SECOND, minCents: MIN_CENTS, maxSeconds: MAX_SECONDS, maxClips: LIMITS.clips, promptRoom: PROMPT_LIMIT - GUARD.length - 1, guard: GUARD,
      scenes: SCENES.map(({ match, ...x }) => x) });
  }
  if (key === 'POST /api/upload') {
    allow(`upload ${ip}`, LIMITS.uploadsPerHour);
    return json(res, await upload(req, url.searchParams.get('kind'), sid));
  }
  if (key === 'POST /api/forget') {
    if ([...jobs.values()].some((j) => j.sid === sid && j.state === 'working')) throw bad('Wait for your video to finish, then delete.', 409);
    await forget(DATA, sid);
    for (const [id, j] of jobs) if (j.sid === sid) jobs.delete(id);
    return json(res, { ok: true });
  }
  if (key === 'POST /api/song') {
    allow(`song ${ip}`, LIMITS.lookupsPerHour);
    const { title = '', artist = '' } = await readJson(req);
    if (typeof title !== 'string' || typeof artist !== 'string' || !title.trim()) throw bad('Type a song title.');
    const hit = await lookupSongShared(title.trim().slice(0, 150), artist.trim().slice(0, 150)).catch((e) => { throw bad(`${e.message} Pick the scene yourself below.`, 502); });
    if (!hit) throw bad("Couldn't find that song. Pick the scene yourself below.", 404);
    const scene = pickScene(hit.year, hit.genres);
    return json(res, { ...hit, scene: scene.id, matched: !!scene.match });
  }
  if (key === 'POST /api/prompt') {
    const b = await readJson(req);
    const scene = getScene(b.scene);
    if (!scene) throw bad('Pick a scene first.');
    const want = { year: Number(b.year) || undefined, place: String(b.place || ''), changeSetting: b.changeSetting !== false, changeHair: b.changeHair !== false };
    return json(res, { prompt: buildPrompt(scene, want), description: describeScene(scene, want) });
  }
  if (key === 'POST /api/jobs') return json(res, await startJob(await readJson(req), sid, ip), 202);
  const [, kind, id] = /^\/(api\/jobs|result)\/([^/]+)$/.exec(url.pathname) || [];
  if (req.method === 'GET' && ID.test(id || '') && owns(sid, id)) {
    if (kind === 'result') return sendVideo(req, res, id);
    const job = jobs.get(id);
    if (job) {
      const { sid: _, files, ended, ...shown } = job;
      return json(res, shown);
    }
  }
  throw bad('Not found.', 404);
}

function secure(res) {
  res.setHeader('Content-Security-Policy', "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  if (PUBLIC) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
}

async function clearOld() {
  for (const d of ['uploads', 'jobs']) {
    const dir = join(DATA, d);
    await mkdir(dir, { recursive: true });
    if (d === 'uploads') for (const f of await readdir(dir)) {
      if (Date.now() - (await stat(join(dir, f))).mtimeMs > 864e5) await rm(join(dir, f));
    }
  }
}

if (PUBLIC) {
  // Ownership lives in memory, so after a restart nobody can claim leftover files.
  for (const d of ['uploads', 'jobs']) await rm(join(DATA, d), { recursive: true, force: true });
  setInterval(() => {
    const busy = new Set([...jobs].filter(([, j]) => j.state === 'working').flatMap(([id, j]) => [id, ...j.files]));
    for (const [id, j] of jobs) if (j.ended && Date.now() - j.ended > LIMITS.keepMs) jobs.delete(id);
    sweep(DATA, busy).catch(console.error);
  }, 60_000).unref();
}
await clearOld();
const port = Number(process.env.PORT) || 4100;
http.createServer((req, res) => (secure(res), route(req, res).catch((e) => {
  if (!e.status) console.error(e);
  if (res.headersSent) return res.destroy();
  json(res, { error: e.status ? e.message : 'Something went wrong. Check the terminal.' }, e.status || 500);
}))).listen(port, PUBLIC ? '0.0.0.0' : '127.0.0.1', () => console.log(`Groovewarp is running at ${PUBLIC ? PUBLIC.origin : `http://localhost:${port}`}`));

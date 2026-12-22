// Everything that makes it safe for strangers to use the app. Public mode is on when
// PUBLIC_ORIGIN is set. State is in memory, so run a single copy of the app.
import { randomUUID } from 'node:crypto';
import { readdir, rm, stat, statfs } from 'node:fs/promises';
import { join } from 'node:path';

export const PUBLIC = process.env.PUBLIC_ORIGIN ? new URL(process.env.PUBLIC_ORIGIN) : null;
const MB = 1024 ** 2;
export const LIMITS = PUBLIC
  ? { clips: 5, uploadBytes: 200 * MB, mediaSeconds: 600, pixels: 4096 * 2304, uploadsPerHour: 30, jobsPerHour: 10, lookupsPerHour: 60, queue: 10, keepMs: 3600_000, spareBytes: 1024 * MB }
  : { clips: 10, uploadBytes: 1024 * MB, mediaSeconds: 36_000, pixels: Infinity, uploadsPerHour: Infinity, jobsPerHour: Infinity, lookupsPerHour: Infinity, queue: Infinity, keepMs: 864e5, spareBytes: 0 };

const err = (msg, status) => Object.assign(new Error(msg), { status });

const hits = new Map();
export function allow(key, max, now = Date.now()) {
  if (max === Infinity) return;
  const recent = (hits.get(key) || []).filter((t) => now - t < 3600_000);
  if (recent.length >= max) throw err("You've reached the limit for this hour. Try again later.", 429);
  recent.push(now);
  hits.set(key, recent);
}

export function clientIp(req) {
  // The proxy adds the real address last; anything before it could be made up by the visitor.
  const fwd = process.env.TRUST_PROXY === '1' && req.headers['x-forwarded-for'];
  return fwd ? fwd.split(',').at(-1).trim() : req.socket.remoteAddress;
}

export function visitor(req, res) {
  if (!PUBLIC) return 'local';
  const old = /(?:^|; )__Host-sid=([0-9a-f-]{36})(?:;|$)/.exec(req.headers.cookie || '')?.[1];
  if (old) return old;
  const sid = randomUUID();
  res.setHeader('Set-Cookie', `__Host-sid=${sid}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=86400`);
  return sid;
}

const owners = new Map(); // file or job id -> { sid, dir }
export const claim = (sid, dir, id) => { owners.set(id, { sid, dir }); };
export const owns = (sid, id) => !PUBLIC || owners.get(id)?.sid === sid;

// Counts uploads still in progress, so many at once can't fill the disk together.
let reserved = 0;
export async function reserve(data, bytes) {
  if (!PUBLIC) return () => {};
  if (bytes > LIMITS.uploadBytes) throw err(`Files can be up to ${LIMITS.uploadBytes / MB} MB.`, 413);
  reserved += bytes;
  const release = () => { reserved -= bytes; };
  const fs = await statfs(data);
  if (fs.bavail * fs.bsize < reserved + LIMITS.spareBytes) { release(); throw err('The site is full right now. Try again in an hour.', 503); }
  return release;
}

export async function forget(data, sid) {
  for (const [id, o] of owners) {
    if (o.sid !== sid) continue;
    await rm(join(data, o.dir, id), { recursive: true, force: true });
    owners.delete(id);
  }
}

export async function sweep(data, busy, now = Date.now()) {
  for (const [k, v] of hits) if (now - v.at(-1) > 3600_000) hits.delete(k);
  for (const dir of ['uploads', 'jobs']) {
    for (const id of await readdir(join(data, dir))) {
      if (busy.has(id)) continue;
      const s = await stat(join(data, dir, id)).catch(() => null);
      if (!s || now - s.mtimeMs <= LIMITS.keepMs) continue;
      await rm(join(data, dir, id), { recursive: true, force: true });
      owners.delete(id);
    }
  }
}

// Runs ffmpeg inside the page, so videos never leave the visitor's device.
import { FFmpeg } from './vendor/ffmpeg/index.js';
import { transform, inspect } from './lib/pipeline.js';
import { SHAPES, pieceArgs, fitSize, smallArgs, smallSize, whereabouts, titleLow } from './lib/render.js';
import { findPeople } from './people.js';

const at = (f) => new URL(`./vendor/ffmpeg/${f}`, import.meta.url).href;
// Several copies of ffmpeg share the work. Phones have less memory, so they get fewer.
const HELPERS = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || navigator.maxTouchPoints > 1 || navigator.deviceMemory <= 4 ? 2 : Math.max(1, Math.min(4, navigator.hardwareConcurrency || 2));

async function start(files) {
  const ff = new FFmpeg();
  let log = [];
  ff.on('log', ({ message }) => { log = [...log, message].slice(-4); });
  await ff.load({ coreURL: at('ffmpeg-core.js'), wasmURL: at('ffmpeg-core.wasm') });
  await ff.createDir('/in');
  // Mounting reads the files piece by piece, so big phone videos don't have to fit in memory.
  await ff.mount('WORKERFS', { blobs: files.map((data, i) => ({ name: `f${i}`, data })) }, '/in');
  return {
    async run(args) {
      if (!await ff.exec(['-hide_banner', '-loglevel', 'error', '-nostdin', '-y', ...args])) return;
      console.warn(log.join('\n'));
      throw new Error("That video couldn't be made. Try another file or a shorter length.");
    },
    async probe(args) {
      if (await ff.ffprobe([...args, '-o', '/probe.json'])) throw new Error("Couldn't read that file. Try another one.");
      return ff.readFile('/probe.json', 'utf8');
    },
    read: (p) => ff.readFile(p),
    write: (p, bytes) => ff.writeFile(p, bytes),
    remove: (p) => ff.deleteFile(p),
    stop: () => ff.terminate(),
  };
}
const names = (files) => files.map((_, i) => `/in/f${i}`);

export async function look(file) {
  const ff = await start([file]);
  try { return await inspect(ff, '/in/f0'); } finally { ff.stop(); }
}

let running = null;
async function attempt({ videos, song, ...opts }, onStatus, helpers) {
  const files = [...videos, ...(song ? [song] : [])], paths = names(files);
  // A fresh set for every video: it starts with clean memory and gives it all back at the end.
  const team = [];
  const job = running = { stopped: false, stop() { this.stopped = true; team.forEach((t) => t.stop()); } };
  const join = async () => {
    const t = await start(files);
    if (job.stopped) { t.stop(); throw new Error('Stopped.'); }
    team.push(t);
    return t;
  };
  try {
    const lead = await join();
    const tools = { ...lead, findPeople, async runAll(jobs, onDone) {
      let next = 0;
      const work = async (t) => {
        const has = new Set();
        while (next < jobs.length) {
          const i = next++, { before, after, args, uses, out } = jobs[i];
          if (t !== lead) for (const u of uses) if (!has.has(u)) { has.add(u); await t.write(u, await lead.read(u)); }
          await before?.(t);
          await t.run(args);
          await after?.(t);
          if (t !== lead) { await lead.write(out, await t.read(out)); await t.remove(out); }
          onDone(i);
        }
      };
      const extra = Array.from({ length: Math.min(helpers, jobs.length) - 1 }, async () => work(await join()));
      await Promise.all([work(lead), ...extra]);
    } };
    const r = await transform({ ...opts, dir: '', videos: paths.slice(0, videos.length), song: song ? paths.at(-1) : null }, tools, (...a) => job.stopped || onStatus(...a));
    return { ...r, file: new File([await lead.read(r.out)], 'groovewarp.mp4', { type: 'video/mp4' }) };
  } finally {
    job.over = job.stopped;
    job.stop();
  }
}

export async function render(opts, onStatus) {
  let job;
  try { const p = attempt(opts, onStatus, HELPERS); job = running; return await p; }
  catch (e) {
    // Running out of memory is the likeliest failure, so try once more with a single helper.
    if (HELPERS === 1 || job?.over) throw e;
    return await attempt(opts, onStatus, 1);
  } finally { running = null; }
}
export const cancel = () => running?.stop();

// A moment from the middle of a clip that can be shown in any scene within a second.
let still = null;
export async function openPreview(file, info) {
  still?.then((s) => s.stop()).catch(() => {});
  still = start([file]).then(async (ff) => {
    const size = fitSize(info.size), from = Math.floor(info.duration * 15);
    const args = pieceArgs({ src: '/in/f0', info, piece: { from, frames: 1, at: 0, old: false }, size, out: '' });
    await ff.run([...args.slice(0, args.indexOf('-c:v')), '/still.png']);
    let people = null;
    return { ...ff, info: { size }, people: () => (people ||= (async () => {
      await ff.run(smallArgs({ src: '/still.png', info: { size }, from: 0, frames: 1, out: '/small' }));
      const s = smallSize(size), mask = await findPeople(await ff.read('/small'), ...s);
      const box = whereabouts(mask, s); // before writing, which hands the mask over for good
      await ff.write('/mask', mask);
      return box;
    })().catch((e) => { people = null; throw e; })) };
  });
  await still;
}
// The same picture the finished video would have, at half the size.
export async function preview({ look, shape, caption, place }) {
  const s = await still;
  if (!s) return null;
  const size = (SHAPES[shape] || s.info.size).map((n) => Math.round(n / 4) * 2);
  const box = place ? await s.people() : null;
  if (box) for (const b of [0, 1]) await s.write(`/place${b}.png`, await place(...size, b));
  if (caption) await s.write('/title.png', await caption(...size, titleLow(size, s.info, box)));
  const args = pieceArgs({
    src: '/still.png', info: s.info, piece: { from: 0, frames: 1, at: 30, old: !!look }, size, look, title: caption ? '/title.png' : null,
    stand: box && { mask: '/mask', box, places: ['/place0.png', '/place1.png'], beats: [] }, out: '',
  });
  await s.run([...args.slice(0, args.indexOf('-c:v')), '/look.png']);
  return { size, nobody: !!place && !box, url: URL.createObjectURL(new Blob([await s.read('/look.png')], { type: 'image/png' })) };
}

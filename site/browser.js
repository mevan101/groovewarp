// Runs ffmpeg inside the page, so videos never leave the visitor's device.
import { FFmpeg } from './vendor/ffmpeg/index.js';
import { transform, inspect } from './lib/pipeline.js';

const at = (f) => new URL(`./vendor/ffmpeg/${f}`, import.meta.url).href;
let current = null;

// A fresh copy for every job: it starts with clean memory and gives it all back at the end.
async function withFiles(files, work) {
  const ff = new FFmpeg();
  let log = [], progress = null;
  ff.on('log', ({ message }) => { log = [...log, message].slice(-4); });
  ff.on('progress', ({ time }) => progress?.(time / 1e6));
  try {
    await ff.load({ coreURL: at('ffmpeg-core.js'), wasmURL: at('ffmpeg-core.wasm') });
    await ff.createDir('/in');
    // Mounting reads the files piece by piece, so big phone videos don't have to fit in memory.
    await ff.mount('WORKERFS', { blobs: files.map((data, i) => ({ name: `f${i}`, data })) }, '/in');
    const tools = {
      async run(args, seconds, onProgress) {
        progress = seconds && onProgress ? (t) => onProgress(Math.min(1, Math.max(0, t / seconds))) : null;
        const code = await ff.exec(['-hide_banner', '-loglevel', 'error', '-nostdin', '-y', ...args]);
        progress = null;
        if (code) { console.error(log.join('\n')); throw new Error("That video couldn't be made. Try another file or a shorter length."); }
      },
      async probe(args) {
        if (await ff.ffprobe([...args, '-o', '/probe.json'])) throw new Error("Couldn't read that file. Try another one.");
        return ff.readFile('/probe.json', 'utf8');
      },
      read: (p) => ff.readFile(p),
      write: (p, bytes) => ff.writeFile(p, bytes),
    };
    return await work(tools, files.map((_, i) => `/in/f${i}`), ff);
  } finally { ff.terminate(); }
}

export const look = (file) => withFiles([file], (tools, [path]) => inspect(tools, path));

export const render = ({ videos, song, ...opts }, onStatus) => withFiles([...videos, ...(song ? [song] : [])], async (tools, paths, ff) => {
  current = ff;
  try {
    const r = await transform({ ...opts, dir: '', videos: paths.slice(0, videos.length), song: song ? paths.at(-1) : null }, tools, onStatus);
    return { ...r, file: new File([await tools.read(r.out)], 'groovewarp.mp4', { type: 'video/mp4' }) };
  } finally { current = null; }
});
export const cancel = () => current?.terminate();

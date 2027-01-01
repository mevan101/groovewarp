// Turns a file the browser can't read into one it can, with ffmpeg built for browsers. Slow, so it's the last resort.
import { FFmpeg } from './vendor/ffmpeg/index.js';
const at = (f) => new URL(`./vendor/ffmpeg/${f}`, import.meta.url).href;

export async function convert(file, kind, { signal } = {}) {
  if (file.size > 300 * 1024 * 1024) throw new Error('That file is too large to convert in the browser (max 300 MB).');
  const ff = new FFmpeg();
  const onAbort = () => { try { ff.terminate(); } catch { /* already closed */ } };
  signal?.addEventListener('abort', onAbort, { once: true });
  try {
    if (signal?.aborted) throw new Error('Conversion cancelled.');
    await ff.load({ coreURL: at('ffmpeg-core.js'), wasmURL: at('ffmpeg-core.wasm') });
    await ff.createDir('/in');
    // Mounting reads the file piece by piece, so it doesn't have to fit in memory.
    await ff.mount('WORKERFS', { blobs: [{ name: 'f', data: file }] }, '/in');
    const common = ['-hide_banner', '-loglevel', 'error', '-nostdin', '-protocol_whitelist', 'file', '-i', '/in/f'];
    const args = kind === 'song' ? ['-vn', '-t', '900', '-c:a', 'pcm_s16le', '/out.wav']
      : ['-t', '90', '-vf', "scale='if(gt(iw,ih),min(960,iw),-2)':'if(gt(iw,ih),-2,min(960,ih))',scale=trunc(iw/2)*2:trunc(ih/2)*2,fps=30,format=yuv420p", '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '20', '-c:a', 'aac', '/out.mp4'];
    if (await ff.exec([...common, ...args])) throw new Error("Couldn't read that file. Try another one.");
    const out = args.at(-1);
    return new File([await ff.readFile(out)], file.name, { type: kind === 'song' ? 'audio/wav' : 'video/mp4' });
  } catch (e) { throw new Error(signal?.aborted ? 'Conversion cancelled.' : "Couldn't read that file. Try another one.", { cause: e }); } finally { signal?.removeEventListener('abort', onAbort); ff.terminate(); }
}

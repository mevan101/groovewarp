import { spawn } from 'node:child_process';
import { LOOKS } from './looks.js';

export const FPS = 30;
const SAFE_IN = ['-protocol_whitelist', 'file'];

function run(cmd, args) {
  return new Promise((resolve, reject) => {
    // A crafted file must not be able to hold up the queue forever.
    const p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], timeout: cmd === 'ffprobe' ? 20_000 : 600_000, killSignal: 'SIGKILL' });
    const out = [];
    let err = '';
    p.stdout.on('data', (d) => out.push(d));
    p.stderr.on('data', (d) => { err = (err + d).slice(-4000); });
    p.on('error', (e) => reject(e.code === 'ENOENT' ? new Error(`${cmd} is not installed. Install ffmpeg and restart.`) : e));
    p.on('close', (c) => (c === 0 ? resolve(Buffer.concat(out)) : reject(new Error(`${cmd} failed: ${err.trim().split('\n').slice(-3).join(' ')}`))));
  });
}
const ffmpeg = (args) => run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-nostdin', '-y', ...args]);

export async function probe(file) {
  const j = JSON.parse(await run('ffprobe', ['-v', 'error', ...SAFE_IN, '-of', 'json', '-show_format', '-show_streams', file]));
  const video = j.streams.find((s) => s.codec_type === 'video' && !s.disposition?.attached_pic);
  return {
    duration: Number(video?.duration || j.format.duration) || 0,
    hasVideo: !!video,
    hasAudio: j.streams.some((s) => s.codec_type === 'audio'),
    size: [video?.width || 0, video?.height || 0],
    pixels: (video?.width || 0) * (video?.height || 0),
    transfer: video?.color_transfer,
    tags: Object.fromEntries(Object.entries(j.format.tags || {}).map(([k, v]) => [k.toLowerCase(), v])),
  };
}

export async function decodePcm(file, rate) {
  const b = await ffmpeg([...SAFE_IN, '-i', file, '-map', '0:a:0', '-t', '900', '-ac', '1', '-ar', String(rate), '-f', 'f32le', '-']);
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length - (b.length % 4))));
}

// Turn beat times (relative to clip start) into source frame ranges, in story order,
// spread over the whole source video.
export function planCuts(sourceDur, clipDur, beats, beatsPerCut) {
  const total = Math.round(clipDur * FPS);
  const srcTotal = Math.floor(sourceDur * FPS);
  const marks = beatsPerCut
    ? beats.filter((_, i) => i % beatsPerCut === 0).map((t) => Math.round(t * FPS)).filter((f) => f >= 10 && f <= total - 10)
    : [];
  const edges = [0, ...marks, total];
  const slack = Math.max(0, srcTotal - total);
  const n = edges.length - 1;
  return edges.slice(0, -1).map((from, i) => {
    const shift = n > 1 ? Math.round((slack * i) / (n - 1)) : 0;
    return { start: from + shift, end: edges[i + 1] + shift };
  });
}

// Several clips, in the order given. Every clip gets an equal turn, or a turn that matches its
// length when an equal one would run past the end of a short clip.
export function planShots(durations, clipDur, beats, beatsPerCut) {
  const k = durations.length;
  if (k === 1) return [planCuts(durations[0], clipDur, beats, beatsPerCut)];
  const total = Math.round(clipDur * FPS);
  const have = durations.map((d) => Math.floor(d * FPS));
  const sum = have.reduce((a, b) => a + b, 0);
  const marks = (beatsPerCut ? beats.filter((_, i) => i % beatsPerCut === 0) : beats).map((t) => Math.round(t * FPS));
  const snap = (f) => marks.reduce((best, m) => (Math.abs(m - f) < Math.abs(best - f) ? m : best), marks[0] ?? f);
  const lengths = (e) => e.slice(1).map((x, i) => x - e[i]);
  const fits = (e) => lengths(e).every((n, i) => n >= 10 && n <= have[i]);
  const equal = Array.from({ length: k + 1 }, (_, i) => Math.round((total * i) / k));
  let seen = 0;
  const byLength = [0, ...have.map((n) => Math.floor((total * (seen += n)) / sum))];
  const onBeat = (e) => e.map((f, i) => (i && i < k ? snap(f) : f));
  const edges = [onBeat(equal), equal, onBeat(byLength), byLength].find(fits) || byLength;
  return durations.map((d, i) => planCuts(d, (edges[i + 1] - edges[i]) / FPS,
    beats.map((t) => t - edges[i] / FPS), beatsPerCut));
}

export const SHAPES = { original: null, tall: [720, 1280], square: [960, 960], wide: [1280, 720] };

export async function joinClips(files, out) {
  await ffmpeg([...files.flatMap((f) => [...SAFE_IN, '-i', f]), '-filter_complex', `${files.map((_, i) => `[${i}:v]`).join('')}concat=n=${files.length}[v]`,
    '-map', '[v]', '-c:v', 'libx264', '-preset', 'fast', '-crf', '16', '-movflags', '+faststart', out]);
}

export async function assemble(src, out, cuts, info, size) {
  const pick = cuts.map((c) => `between(n,${c.start},${c.end - 1})`).join('+');
  const hdr = ['arib-std-b67', 'smpte2084'].includes(info.transfer)
    ? ['zscale=t=linear:npl=100', 'format=gbrpf32le', 'zscale=p=bt709', 'tonemap=hable:desat=0', 'zscale=t=bt709:m=bt709:r=tv'] : [];
  const vf = [`fps=${FPS}`, `select='${pick}'`, `setpts=N/${FPS}/TB`,
    ...(size ? [] : ["scale='if(gte(iw,ih),min(1280,iw),-2)':'if(gte(iw,ih),-2,min(1280,ih))'", 'crop=trunc(iw/2)*2:trunc(ih/2)*2']), ...hdr, 'format=yuv420p'].join(',');
  // Never crop people out: the whole picture stays, over a blurred copy that fills the frame.
  const wh = size?.join(':');
  const graph = size ? `[0:v:0]${vf},setsar=1,split[a][b];[a]scale=${wh}:force_original_aspect_ratio=increase,crop=${wh},gblur=sigma=30,eq=brightness=-0.08[bg];[b]scale=${wh}:force_original_aspect_ratio=decrease[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2,setsar=1,format=yuv420p[v]` : `[0:v:0]${vf},setsar=1[v]`;
  await ffmpeg([...SAFE_IN, '-i', src, '-filter_complex', graph, '-map', '[v]', '-an', '-r', String(FPS), '-c:v', 'libx264', '-preset', 'fast', '-crf', '16', '-movflags', '+faststart', out]);
}

export async function finish({ video, song, original, out, look, songStart, duration, originalVolume = 0 }) {
  const fade = Math.min(1, duration / 4);
  const args = [...SAFE_IN, '-i', video, '-ss', String(songStart), '-t', String(duration), ...SAFE_IN, '-i', song];
  let audio = `[1:a:0]aresample=48000,apad,atrim=0:${duration},afade=t=in:d=0.05,afade=t=out:st=${duration - fade}:d=${fade}`;
  if (original && originalVolume > 0) {
    args.push(...SAFE_IN, '-i', original);
    audio += `[m];[2:a:0]aresample=48000,volume=${originalVolume},apad,atrim=0:${duration}[o];[m][o]amix=inputs=2:normalize=0,alimiter=limit=0.95`;
  }
  const filter = `[0:v]fps=${FPS},${LOOKS[look].join(',')},format=yuv420p[v];${audio}[a]`;
  await ffmpeg([...args, '-filter_complex', filter, '-map', '[v]', '-map', '[a]', '-t', String(duration),
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', out]);
}

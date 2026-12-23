// Everything ffmpeg is asked to do, as plain argument lists. The page runs them with ffmpeg built
// for browsers; the tests run them with the ffmpeg on your computer.
import { LOOKS } from './looks.js';

export const FPS = 30;
const SAFE_IN = ['-protocol_whitelist', 'file'];
const QUICK = ['-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '12']; // for files we throw away

// Film grain is slow to compress. In a browser this is about 3 times faster than the "veryfast"
// preset, for a similar file size and quality.
const FINAL = ['-c:v', 'libx264', '-preset', 'ultrafast', '-x264-params', 'cabac=1', '-crf', '25'];

export const probeArgs = (file) => ['-v', 'error', ...SAFE_IN, '-of', 'json', '-show_format', '-show_streams', file];
export function readProbe(text) {
  const j = JSON.parse(text);
  const video = j.streams.find((s) => s.codec_type === 'video' && !s.disposition?.attached_pic);
  return {
    duration: Number(video?.duration || j.format.duration) || 0,
    hasVideo: !!video,
    hasAudio: j.streams.some((s) => s.codec_type === 'audio'),
    size: [video?.width || 0, video?.height || 0],
    transfer: video?.color_transfer,
    tags: Object.fromEntries(Object.entries(j.format.tags || {}).map(([k, v]) => [k.toLowerCase(), v])),
  };
}
export const pcmArgs = (file, out, rate) => [...SAFE_IN, '-i', file, '-map', '0:a:0', '-t', '900', '-ac', '1', '-ar', String(rate), '-f', 'f32le', out];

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

export const joinArgs = (files, out) => [...files.flatMap((f) => [...SAFE_IN, '-i', f]),
  '-filter_complex', `${files.map((_, i) => `[${i}:v]`).join('')}concat=n=${files.length}[v]`, '-map', '[v]', ...QUICK, out];

export function assembleArgs(src, out, cuts, info, size) {
  const pick = cuts.map((c) => `between(n,${c.start},${c.end - 1})`).join('+');
  const hdr = ['arib-std-b67', 'smpte2084'].includes(info.transfer)
    ? ['zscale=t=linear:npl=100', 'format=gbrpf32le', 'zscale=p=bt709', 'tonemap=hable:desat=0', 'zscale=t=bt709:m=bt709:r=tv'] : [];
  const vf = [`fps=${FPS}`, `select='${pick}'`, `setpts=N/${FPS}/TB`,
    // Shrink first: everything after this is much quicker on a smaller picture.
    "scale='if(gte(iw,ih),min(1280,iw),-2)':'if(gte(iw,ih),-2,min(1280,ih))'", 'crop=trunc(iw/2)*2:trunc(ih/2)*2', ...hdr, 'format=yuv420p'].join(',');
  // Never crop people out: the whole picture stays, over a blurred copy that fills the frame.
  const wh = size?.join(':'), small = size?.map((n) => n / 4).join(':');
  const graph = size ? `[0:v:0]${vf},setsar=1,split[a][b];[a]scale=${small}:force_original_aspect_ratio=increase,crop=${small},gblur=sigma=7,eq=brightness=-0.08,scale=${wh}[bg];[b]scale=${wh}:force_original_aspect_ratio=decrease[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2,setsar=1,format=yuv420p[v]` : `[0:v:0]${vf},setsar=1[v]`;
  return [...SAFE_IN, '-i', src, '-filter_complex', graph, '-map', '[v]', '-an', '-r', String(FPS), ...QUICK, out];
}

// The moment to go back in time: the strong beat closest to three seconds in.
export function pickReveal(duration, beats, beatsPerCut) {
  const aim = Math.min(3, duration * 0.35);
  const strong = beats.filter((t, i) => i % (beatsPerCut || 4) === 0 && t >= 0.8 && t <= duration - 1);
  return strong.reduce((best, t) => (best == null || Math.abs(t - aim) < Math.abs(best - aim) ? t : best), null) ?? aim;
}

// `song` and `original` are optional: without either, the video is silent.
// `reveal` is when the untouched picture turns into the period look, or null for the look throughout.
export function finishArgs({ video, song, original, caption, out, look, songStart = 0, duration, originalVolume = 0, reveal = null }) {
  const inputs = [['-i', video]];
  const add = (...a) => inputs.push(a) - 1;
  const graph = [];
  let styled = `[0:v]fps=${FPS}`;
  if (reveal != null) { graph.push(`${styled},split[now][old]`); styled = '[old]null'; }
  styled += `,${LOOKS[look].join(',')},format=yuv420p`;
  if (caption) {
    const from = (reveal ?? 0) + 0.15, to = Math.min(from + 3.5, duration);
    const n = add('-loop', '1', '-framerate', String(FPS), '-t', String(duration), '-i', caption);
    graph.push(`[${n}:v]format=rgba,fade=t=in:st=${from}:d=0.3:alpha=1,fade=t=out:st=${to - 0.4}:d=0.4:alpha=1[title]`, `${styled}[pic]`);
    styled = '[pic][title]overlay=0:0,format=yuv420p'; // after the look, so it stays bright
  }
  if (reveal == null) graph.push(`${styled}[v]`);
  else graph.push(`${styled},fade=t=in:st=${reveal}:d=0.3:c=white[then]`, `[then][now]overlay=0:0:enable='lt(t,${reveal})',format=yuv420p[v]`);

  const sounds = [];
  if (song) {
    const n = add('-ss', String(songStart), '-t', String(duration), ...SAFE_IN, '-i', song), fade = Math.min(1, duration / 4);
    sounds.push(`[${n}:a:0]aresample=48000,apad,atrim=0:${duration},afade=t=in:d=0.05,afade=t=out:st=${duration - fade}:d=${fade}`);
  }
  if (original && originalVolume > 0) {
    const n = add(...SAFE_IN, '-i', original);
    sounds.push(`[${n}:a:0]aresample=48000,volume=${originalVolume},apad,atrim=0:${duration}`);
  }
  if (sounds.length === 1) graph.push(`${sounds[0]}[a]`);
  if (sounds.length === 2) graph.push(`${sounds[0]}[m]`, `${sounds[1]}[o]`, '[m][o]amix=inputs=2:normalize=0,alimiter=limit=0.95[a]');
  return [...inputs.flat(), '-filter_complex', graph.join(';'), '-map', '[v]', ...(sounds.length ? ['-map', '[a]', '-c:a', 'aac', '-b:a', '192k'] : ['-an']),
    '-t', String(duration), ...FINAL, '-movflags', '+faststart', out];
}

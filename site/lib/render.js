// Everything ffmpeg is asked to do, as plain argument lists. The page runs them with ffmpeg built
// for browsers; the tests run them with the ffmpeg on your computer.
import { LOOKS } from './looks.js';

export const FPS = 30;
const SAFE_IN = ['-protocol_whitelist', 'file'];
// Film grain is slow to compress. In a browser this is about 3 times faster than the "veryfast"
// preset, for a similar file size and quality.
const FINAL = ['-c:v', 'libx264', '-preset', 'ultrafast', '-x264-params', 'cabac=1', '-crf', '25'];

export const probeArgs = (file) => ['-v', 'error', ...SAFE_IN, '-of', 'json', '-show_format', '-show_streams', file];
export function readProbe(text) {
  const j = JSON.parse(text);
  const video = j.streams.find((s) => s.codec_type === 'video' && !s.disposition?.attached_pic);
  // Phones often store upright video sideways with a note to turn it.
  const turned = Math.abs(video?.side_data_list?.find((s) => s.rotation != null)?.rotation || 0) % 180 === 90;
  const [n, d] = (video?.sample_aspect_ratio || '1:1').split(':').map(Number);
  const size = [Math.round((video?.width || 0) * (n > 0 && d > 0 ? n / d : 1)), video?.height || 0];
  return {
    duration: Number(video?.duration || j.format.duration) || 0,
    hasVideo: !!video,
    hasAudio: j.streams.some((s) => s.codec_type === 'audio'),
    size: turned ? size.reverse() : size,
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

// The frame size for a video that keeps its own shape: at most 1280 on the long side, even numbers.
export function fitSize([w, h]) {
  const k = Math.min(1, 1280 / Math.max(w, h));
  return [w, h].map((n) => Math.max(2, Math.round((n * k) / 2) * 2));
}

// The moment to go back in time: the strong beat closest to three seconds in.
export function pickReveal(duration, beats, beatsPerCut) {
  const aim = Math.min(3, duration * 0.35);
  const strong = beats.filter((t, i) => i % (beatsPerCut || 4) === 0 && t >= 0.8 && t <= duration - 1);
  return strong.reduce((best, t) => (best == null || Math.abs(t - aim) < Math.abs(best - aim) ? t : best), null) ?? aim;
}

const TITLE_SECONDS = 3.5;
const HDR = ['arib-std-b67', 'smpte2084'];

// Splits the shots into short pieces that can be made at the same time and in any order.
// Each knows its place in its clip (`from`) and in the finished video (`at`), in frames.
export function planPieces(shots, longest, reveal = null) {
  const flip = reveal == null ? 0 : Math.round(reveal * FPS);
  const pieces = [];
  let at = 0;
  shots.forEach((cuts, clip) => cuts.forEach(({ start, end }) => {
    const total = end - start;
    const stops = [0, total];
    if (flip > at && flip < at + total) stops.push(flip - at);
    stops.sort((a, b) => a - b);
    for (let i = 1; i < stops.length; i++) {
      const len = stops[i] - stops[i - 1], n = Math.ceil(len / longest);
      for (let k = 0; k < n; k++) {
        const a = stops[i - 1] + Math.round((len * k) / n), b = stops[i - 1] + Math.round((len * (k + 1)) / n);
        pieces.push({ clip, from: start + a, frames: b - a, at: at + a, old: at + a >= flip, flash: reveal != null && at + a === flip });
      }
    }
    at += total;
  }));
  return pieces;
}

// Never crop people out: the whole picture stays, over a blurred copy that fills the frame.
function fill([w, h], [iw, ih]) {
  if (Math.abs(iw / ih - w / h) < 0.01) return `scale=${w}:${h}`;
  const small = `${Math.round(w / 8) * 2}:${Math.round(h / 8) * 2}`;
  return `split[a][b];[a]scale=${small}:force_original_aspect_ratio=increase,crop=${small},gblur=sigma=7,eq=brightness=-0.08,scale=${w}:${h},setsar=1[bg];`
    + `[b]scale=${w}:${h}:force_original_aspect_ratio=decrease,setsar=1[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2`;
}

// Small copies of the pictures, big enough to find people in.
export const smallSize = (size) => { const k = 256 / Math.max(...size); return size.map((n) => Math.max(2, Math.round((n * k) / 2) * 2)); };
export function smallArgs({ src, info, from, frames, out }) {
  return [...SAFE_IN, '-ss', (from / FPS).toFixed(4), '-i', src, '-an', '-vf', `fps=${FPS}:start_time=0,tpad=stop=-1:stop_mode=clone,trim=end_frame=${frames},scale=${smallSize(info.size).join(':')},format=rgba`,
    '-frames:v', String(frames), '-f', 'rawvideo', out];
}

// Where the people are in a set of masks, as parts of the picture, or null if there is nobody.
export function whereabouts(mask, [w, h]) {
  let x0 = w, x1 = -1, y0 = h, y1 = -1, count = 0;
  const cols = new Uint32Array(w), rows = new Uint32Array(h), n = mask.length / (w * h);
  for (let i = 0; i < mask.length; i++) if (mask[i] > 127) { cols[i % w]++; rows[Math.floor(i / w) % h]++; count++; }
  if (!count || count < 0.012 * mask.length) return null;
  cols.forEach((c, x) => { if (c > 0.01 * h * n) { x0 = Math.min(x0, x); x1 = x; } });
  rows.forEach((c, y) => { if (c > 0.01 * w * n) { y0 = Math.min(y0, y); y1 = y; } });
  return { x0: x0 / w, x1: (x1 + 1) / w, y0: y0 / h, y1: (y1 + 1) / h };
}

// Stands the people on the floor of the new place, as big as fits without cutting anyone off.
export function standIn([W, H], [w, h], box) {
  const fit = Math.min(W / w, H / h), cover = Math.max(W / w, H / h);
  // In a close-up the head touches the top of the clip, so the clip has to fill the frame.
  const k = box.y0 < 0.02 ? cover : Math.max(fit, Math.min(cover, (1.1 * W) / ((box.x1 - box.x0) * w), (0.9 * H) / ((box.y1 - box.y0) * h)));
  const sw = Math.round((w * k) / 2) * 2, sh = Math.round((h * k) / 2) * 2;
  let x = W / 2 - ((box.x0 + box.x1) / 2) * sw;
  // Someone cut off by the edge of the clip has to stay at the edge.
  if (sw >= W) x = Math.min(0, Math.max(W - sw, x));
  else if (box.x0 < 0.02 && box.x1 < 0.98) x = 0;
  else if (box.x1 > 0.98 && box.x0 > 0.02) x = W - sw;
  else x = Math.min(W - sw, Math.max(0, x));
  return { w: sw, h: sh, x: Math.round(x), y: sh > H ? Math.round(Math.min(0, Math.max(H - sh, 0.07 * H - box.y0 * sh))) : H - sh };
}

// The title goes near the top, or lower down when that is where the faces are.
export const titleLow = (size, info, box) => { if (!box) return false; const p = standIn(size, fitSize(info.size), box); return p.y + box.y0 * p.h < 0.34 * size[1]; };

// `stand` puts the people somewhere else: { mask, box, places: [picture, picture], beats }.
// The two pictures of the place have different lights on and swap on every beat.
export function pieceArgs({ src, info, piece, size, look, title, titleAt = 0, stand = null, out }) {
  const { from, frames, at, old, flash } = piece;
  // Shrink first: everything after this is much quicker on a smaller picture.
  const [w, h] = fitSize(info.size);
  const hdr = HDR.includes(info.transfer) ? ['zscale=t=linear:npl=100', 'format=gbrpf32le', 'zscale=p=bt709', 'tonemap=hable:desat=0', 'zscale=t=bt709:m=bt709:r=tv'] : [];
  // A clip can end a frame early, so its last frame is held if needed.
  const base = [`fps=${FPS}:start_time=0`, `tpad=stop=-1:stop_mode=clone`, `trim=end_frame=${frames}`, `scale=${w}:${h}`, ...hdr, 'format=yuv420p', 'setsar=1'];
  const film = old ? [...LOOKS[look], 'format=yuv420p'] : [];
  const inputs = [...SAFE_IN, '-ss', (from / FPS).toFixed(4), '-i', src];
  let graph, next = 1;
  if (stand && old) {
    const p = standIn(size, [w, h], stand.box), [W, H] = size;
    inputs.push('-f', 'rawvideo', '-pix_fmt', 'gray', '-s', smallSize(info.size).join('x'), '-r', String(FPS), '-i', stand.mask);
    for (const f of stand.places) inputs.push('-loop', '1', '-framerate', String(FPS), '-i', f);
    next = 4;
    const t0 = at / FPS, t1 = t0 + frames / FPS, on = [];
    stand.beats.forEach((b, i) => { const end = stand.beats[i + 1] ?? Infinity; if (i % 2 && b < t1 && end > t0) on.push(`between(t,${(b - t0 - 0.001).toFixed(3)},${(Math.min(end, t1 + 1) - t0 - 0.002).toFixed(3)})`); });
    graph = `[0:v:0]${base.join(',')},scale=${p.w}:${p.h}[who];[1:v]scale=${p.w}:${p.h}:flags=bicubic,format=gray,setpts=PTS-STARTPTS[mask];[who][mask]alphamerge[cut];`
      + `[2:v]scale=${W}:${H},format=yuv420p,setsar=1[one];[3:v]scale=${W}:${H},format=yuv420p[two];[one][two]overlay=enable='${on.join('+') || 0}'[place];`
      + `[place][cut]overlay=${p.x}:${p.y}:shortest=1,${['format=yuv420p', ...film].join(',')}`;
  } else graph = `[0:v:0]${[...base, fill(size, [w, h]), 'format=yuv420p', ...film].join(',')}`;
  const start = at / FPS - titleAt, end = start + frames / FPS;
  if (title && old && end > 0 && start < TITLE_SECONDS) {
    inputs.push('-loop', '1', '-framerate', String(FPS), '-t', String(TITLE_SECONDS), '-i', title);
    // The title runs on its own clock, so it looks the same however the video was split.
    graph += `[pic];[${next}:v]format=rgba,fade=t=in:st=0:d=0.3:alpha=1,fade=t=out:st=${TITLE_SECONDS - 0.4}:d=0.4:alpha=1,trim=start=${Math.max(0, start).toFixed(4)},setpts=PTS-STARTPTS+${Math.max(0, -start).toFixed(4)}/TB[title];[pic][title]overlay=0:0:eof_action=pass,format=yuv420p`;
  }
  if (flash) graph += ',fade=t=in:st=0:d=0.3:c=white';
  return [...inputs, '-filter_complex', `${graph},setsar=1[v]`, '-map', '[v]', '-an', '-frames:v', String(frames), '-r', String(FPS), ...FINAL, out];
}

// Puts the pieces together without compressing them again, and adds the sound.
// `song` and `original` are optional: without either, the video is silent.
export const listOf = (files) => files.map((f) => `file '${f}'\n`).join('');
export function joinArgs({ list, song, original, out, songStart = 0, duration, originalVolume = 0 }) {
  const inputs = [['-f', 'concat', '-safe', '0', '-i', list]];
  const add = (...a) => inputs.push(a) - 1;
  const graph = [];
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
  return [...inputs.flat(), ...(sounds.length ? ['-filter_complex', graph.join(';'), '-map', '0:v', '-map', '[a]', '-c:a', 'aac', '-b:a', '192k'] : ['-map', '0:v', '-an']),
    '-c:v', 'copy', '-t', String(duration), '-movflags', '+faststart', out];
}

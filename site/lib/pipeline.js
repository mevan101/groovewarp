import { FPS, SHAPES, probeArgs, readProbe, pcmArgs, planShots, fitSize, pickReveal, planPieces, pieceArgs, smallArgs, smallSize, whereabouts, titleLow, listOf, joinArgs } from './render.js';
import { findBeats, loudestStart, RATE } from './beats.js';

export const MAX_SECONDS = 60, MAX_CLIPS = 10;

// `tools` runs ffmpeg: run(args), probe(args), read(path), write(path, bytes), and
// runAll(jobs, onDone), which may make several pieces at once. A job is { before, args, uses, out };
// `before` runs first and gets the tools of whoever does the job.
// `findPeople(rgba, width, height)` returns a mask for each picture.
export const inspect = async (tools, file) => readProbe(await tools.probe(probeArgs(file)));

// Without a song file, `bpm` alone sets the beat and the video is silent.
// `caption(width, height, low)` draws the title and returns a PNG. `place(width, height, beat)` draws the
// place to put people in; without it they stay where they were filmed.
export async function transform({ dir, videos, shape = 'original', song, bpm, silent = false, look, seconds, songStart, beatsPerCut, originalVolume = 0, reveal = false, caption, place }, tools, onStatus = () => {}) {
  onStatus('Listening for the beat', 0);
  const vs = [];
  for (const v of videos) vs.push(await inspect(tools, v));
  if (vs.some((v) => !v.hasVideo || v.duration < 2)) throw new Error('Each video needs to be at least 2 seconds long.');
  let duration = Math.min(seconds, MAX_SECONDS, vs.reduce((t, v) => t + v.duration, 0));
  let start = 0, beats;
  if (song) {
    if (!(await inspect(tools, song)).hasAudio) throw new Error('No sound found in the song file.');
    await tools.run(pcmArgs(song, `${dir}/song.pcm`, RATE));
    const raw = await tools.read(`${dir}/song.pcm`);
    const pcm = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length - (raw.length % 4)));
    const songDur = pcm.length / RATE;
    duration = Math.min(duration, songDur);
    if (duration < 2) throw new Error('The song needs to be at least 2 seconds long.');
    start = Math.max(0, Math.min(songStart ?? loudestStart(pcm, duration), songDur - duration));
    ({ bpm, beats } = findBeats(pcm.subarray(Math.floor(start * RATE), Math.floor((start + duration) * RATE))));
    // Start right on a beat when there is room, so the first cut lands with the music.
    if (beats.length && start + beats[0] + duration <= songDur) {
      const lead = beats[0];
      start += lead;
      beats = beats.map((t) => t - lead);
    }
  } else {
    if (!(bpm >= 40 && bpm <= 240)) throw new Error('Set a tempo between 40 and 240 beats per minute.');
    beats = Array.from({ length: Math.ceil((duration * bpm) / 60) }, (_, i) => (i * 60) / bpm);
  }
  duration = Math.floor(duration * FPS) / FPS;

  const shots = planShots(vs.map((v) => v.duration), duration, beats, beatsPerCut);
  const count = shots.flat().length;
  const size = SHAPES[shape] || fitSize(vs[0].size);
  const revealAt = reveal ? Math.round(pickReveal(duration, beats, beatsPerCut) * FPS) / FPS : null;

  const pieces = planPieces(shots, 45, revealAt);
  const maskOf = (i) => `${dir}/mask${i}`;
  // Looks at a few moments of every clip to see where people are, so they keep one size and spot.
  async function findStands() {
    if (!place) return [];
    onStatus('Finding the people', 0.02);
    const places = [`${dir}/place0.png`, `${dir}/place1.png`];
    for (const beat of [0, 1]) await tools.write(places[beat], await place(...size, beat));
    const found = [];
    for (const [clip, info] of vs.entries()) {
      const mine = pieces.filter((p) => p.clip === clip && p.old);
      const some = mine.filter((_, i) => i % Math.ceil(mine.length / 6) === 0);
      const s = smallSize(info.size), n = s[0] * s[1] * 4, pics = new Uint8Array(n * some.length);
      for (const [i, p] of some.entries()) { await tools.run(smallArgs({ src: videos[clip], info, from: p.from + (p.frames >> 1), frames: 1, out: `${dir}/few` })); pics.set(await tools.read(`${dir}/few`), n * i); }
      const box = some.length ? whereabouts(await tools.findPeople(pics, ...s), s) : null;
      found.push(box && { box, places, beats });
    }
    return found;
  }
  const standsFor = (piece) => (piece.old && stands[piece.clip]) || null;
  const stands = await findStands();
  let title = null;
  const first = pieces.find((p) => p.old)?.clip ?? 0;
  if (caption) await tools.write(title = `${dir}/title.png`, await caption(...size, titleLow(size, vs[first], stands[first]?.box)));
  onStatus('Going back in time', 0.05);
  const files = pieces.map((_, i) => `${dir}/piece${i}.mp4`);
  const frames = pieces.reduce((n, p) => n + p.frames, 0);
  let ready = 0;
  await tools.runAll(pieces.map((piece, i) => ({
    uses: [title, ...(standsFor(piece)?.places || [])].filter(Boolean), out: files[i],
    before: standsFor(piece) && (async (t) => {
      const small = `${dir}/small${i}`;
      await t.run(smallArgs({ src: videos[piece.clip], info: vs[piece.clip], ...piece, out: small }));
      await t.write(maskOf(i), await tools.findPeople(await t.read(small), ...smallSize(vs[piece.clip].size)));
      await t.remove(small);
    }),
    after: standsFor(piece) && ((t) => t.remove(maskOf(i))),
    args: pieceArgs({ stand: standsFor(piece) && { ...standsFor(piece), mask: maskOf(i) }, src: videos[piece.clip], info: vs[piece.clip], piece, size, look, title, titleAt: (revealAt ?? 0) + 0.15, out: files[i] }),
  })), (i) => onStatus('Going back in time', 0.05 + (0.9 * (ready += pieces[i].frames)) / frames));

  onStatus('Putting it together', 0.96);
  const out = `${dir}/final.mp4`;
  await tools.write(`${dir}/list.txt`, new TextEncoder().encode(listOf(files)));
  await tools.run(joinArgs({
    list: `${dir}/list.txt`, song: silent ? null : song, original: vs[0].hasAudio && count === 1 ? videos[0] : null,
    out, songStart: start, duration, originalVolume,
  }));
  return { out, bpm, cuts: count, duration, songStart: song ? start : null, reveal: revealAt, size, placed: stands.filter(Boolean).length };
}

import { FPS, SHAPES, probeArgs, readProbe, pcmArgs, planShots, assembleArgs, joinArgs, pickReveal, finishArgs } from './render.js';
import { findBeats, loudestStart, RATE } from './beats.js';

export const MAX_SECONDS = 60, MAX_CLIPS = 10;

// `tools` runs ffmpeg: run(args, seconds, onProgress), probe(args), read(path), write(path, bytes).
export const inspect = async (tools, file) => readProbe(await tools.probe(probeArgs(file)));

// Without a song file, `bpm` alone sets the beat and the video is silent.
// `caption(width, height)` draws the title and returns a PNG.
export async function transform({ dir, videos, shape = 'original', song, bpm, silent = false, look, seconds, songStart, beatsPerCut, originalVolume = 0, reveal = false, caption }, tools, onStatus = () => {}) {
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
  const clip = `${dir}/clip.mp4`;
  let size = SHAPES[shape];
  const parts = videos.map((_, i) => (videos.length === 1 ? clip : `${dir}/part${i}.mp4`));
  for (const [i, v] of videos.entries()) {
    const frames = shots[i].reduce((n, c) => n + c.end - c.start, 0);
    const step = (p) => onStatus('Cutting to the beat', 0.05 + (0.25 * (i + p)) / videos.length);
    step(0);
    await tools.run(assembleArgs(v, parts[i], shots[i], vs[i], size), frames / FPS, step);
    // With no shape chosen, the other clips take the shape of the first one.
    size ||= (await inspect(tools, parts[i])).size;
  }
  if (videos.length > 1) await tools.run(joinArgs(parts, clip));

  onStatus('Going back in time', 0.35);
  const revealAt = reveal ? pickReveal(duration, beats, beatsPerCut) : null;
  let title = null;
  if (caption) await tools.write(title = `${dir}/title.png`, await caption(...size));
  const out = `${dir}/final.mp4`;
  await tools.run(finishArgs({
    video: clip, song: silent ? null : song, original: vs[0].hasAudio && count === 1 ? videos[0] : null,
    caption: title, out, look, songStart: start, duration, originalVolume, reveal: revealAt,
  }), duration, (p) => onStatus('Going back in time', 0.35 + 0.65 * p));
  return { out, bpm, cuts: count, duration, songStart: song ? start : null, reveal: revealAt, size };
}

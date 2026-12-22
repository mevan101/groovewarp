import { join } from 'node:path';
import { probe, decodePcm, planShots, assemble, joinClips, finish, SHAPES } from './ffmpeg.js';
import { findBeats, loudestStart, RATE } from './beats.js';
import { restyle } from './runway.js';

const friendly = (m) => Object.assign(new Error(m), { friendly: true });
export const MAX_SECONDS = 30; // Runway's limit for one edit

export async function transform({ dir, videos, shape = 'original', song, scene, seconds, songStart, beatsPerCut, originalVolume, ai, promptText }, onStatus = () => {}, opts = {}) {
  onStatus('Listening for the beat');
  const [a, ...vs] = await Promise.all([song, ...videos].map(probe));
  if (vs.some((v) => !v.hasVideo || v.duration < 2)) throw friendly('Each video needs to be at least 2 seconds long.');
  if (!a.hasAudio) throw friendly('No sound found in the song file.');
  const pcm = await decodePcm(song, RATE);
  const songDur = pcm.length / RATE;
  let duration = Math.min(seconds, MAX_SECONDS, vs.reduce((t, v) => t + v.duration, 0), songDur);
  if (duration < 2) throw friendly('The song needs to be at least 2 seconds long.');
  let start = songStart ?? loudestStart(pcm, duration);
  start = Math.max(0, Math.min(start, songDur - duration));
  const slice = pcm.subarray(Math.floor(start * RATE), Math.floor((start + duration) * RATE));
  const { bpm, beats: found } = findBeats(slice);
  let beats = found;
  // Start right on a beat when there is room, so the first cut lands with the music.
  if (beats.length && start + beats[0] + duration <= songDur) {
    const lead = beats[0];
    start += lead;
    beats = beats.map((t) => t - lead);
  }
  duration = Math.floor(duration * 30) / 30;

  onStatus('Cutting to the beat');
  const shots = planShots(vs.map((v) => v.duration), duration, beats, beatsPerCut);
  const count = shots.flat().length;
  const clip = join(dir, 'clip.mp4');
  let size = SHAPES[shape];
  if (videos.length === 1) await assemble(videos[0], clip, shots[0], vs[0], size);
  else {
    const parts = [];
    for (const [i, v] of videos.entries()) {
      parts.push(join(dir, `part${i}.mp4`));
      await assemble(v, parts[i], shots[i], vs[i], size);
      // With no shape chosen, the other clips take the shape of the first one.
      size ||= (await probe(parts[0])).size;
    }
    await joinClips(parts, clip);
  }

  let styled = clip;
  if (ai) {
    styled = join(dir, 'restyled.mp4');
    await restyle(clip, promptText, styled, onStatus, opts.pollMs);
  }
  onStatus('Adding the film look and the song');
  const out = join(dir, 'final.mp4');
  await finish({ video: styled, song, original: vs[0].hasAudio && count === 1 ? videos[0] : null, out, look: scene.look, songStart: start, duration, originalVolume });
  return { out, bpm, cuts: count, duration, songStart: start };
}

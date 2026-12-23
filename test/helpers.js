import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readFile, rm, writeFile } from 'node:fs/promises';
import { inspect } from '../site/lib/pipeline.js';
import { RATE } from '../site/lib/beats.js';

export const dir = mkdtempSync(join(tmpdir(), 'groovewarp-'));
export const ff = (...a) => execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...a]);
export const video = join(dir, 'in.mp4'), song = join(dir, 'song.wav');
ff('-f', 'lavfi', '-i', 'testsrc2=s=640x360:r=25:d=14', '-f', 'lavfi', '-i', 'sine=300:d=14', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-shortest', video);
export const click = (bpm, off) => `aevalsrc='0.8*exp(-40*mod(t-${off}+10*${60 / bpm},${60 / bpm}))*sin(2*PI*90*t)+0.05*sin(2*PI*440*t)':s=44100:d=20`;
ff('-f', 'lavfi', '-i', click(112, 0.2), song);
export const pcm = (f) => { const b = execFileSync('ffmpeg', ['-loglevel', 'error', '-i', f, '-ac', '1', '-ar', String(RATE), '-f', 'f32le', '-'], { maxBuffer: 1e9 }); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };

// The same render code as the page, run by this computer's ffmpeg.
export const tools = {
  run: async (args) => { ff('-nostdin', ...args); },
  runAll: async (jobs, onDone) => { for (const [i, j] of jobs.entries()) { await j.before?.(tools); ff('-nostdin', ...j.args); await j.after?.(tools); onDone(i); } },
  remove: (p) => rm(p),
  // Stands in for the real one: a "person" in the middle third, reaching the floor.
  findPeople: async (rgba, w, h) => Uint8Array.from({ length: rgba.length / 4 }, (_, i) => { const x = i % w, y = Math.floor(i / w) % h; return x > w / 3 && x < (2 * w) / 3 && y > h / 4 ? 255 : 0; }),
  probe: async (args) => execFileSync('ffprobe', args, { encoding: 'utf8' }),
  read: (p) => readFile(p),
  write: (p, b) => writeFile(p, b),
};
export const info = (f) => inspect(tools, f);
// Average red, green, blue of the whole picture at one moment.
export const colour = (f, t) => [...execFileSync('ffmpeg', ['-loglevel', 'error', '-ss', String(t), '-i', f, '-frames:v', '1', '-vf', 'scale=1:1:flags=area', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'])];

import { execFileSync } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { RATE } from '../src/beats.js';

export const dir = mkdtempSync(join(tmpdir(), 'groovewarp-'));
export const ff = (...a) => execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...a]);
export const video = join(dir, 'in.mp4'), song = join(dir, 'song.wav');
ff('-f', 'lavfi', '-i', 'testsrc2=s=640x360:r=25:d=14', '-f', 'lavfi', '-i', 'sine=300:d=14', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-shortest', video);
export const click = (bpm, off) => `aevalsrc='0.8*exp(-40*mod(t-${off}+10*${60 / bpm},${60 / bpm}))*sin(2*PI*90*t)+0.05*sin(2*PI*440*t)':s=44100:d=20`;
ff('-f', 'lavfi', '-i', click(112, 0.2), song);
export const pcm = (f) => { const b = execFileSync('ffmpeg', ['-loglevel', 'error', '-i', f, '-ac', '1', '-ar', String(RATE), '-f', 'f32le', '-'], { maxBuffer: 1e9 }); return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };


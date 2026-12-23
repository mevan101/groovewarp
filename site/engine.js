// Turns videos and a song into the finished video, on the visitor's device. The browser's own video
// tools do the reading and saving, so it's quick even on a phone.
import { ALL_FORMATS, AudioBufferSink, AudioBufferSource, BlobSource, BufferTarget, CanvasSink, CanvasSource, Input, Mp4OutputFormat, Output, canEncodeAudio, canEncodeVideo } from './vendor/mediabunny/mediabunny.js';
import { Stage } from './stage.js';
import { findPeople, partsOf, readMask, MASK_SIZE } from './people.js';
import { FPS, SHAPES, fitSize, makePlan, momentAt, standIn, titleLow, whereabouts, fitBox, TOO_SMALL, tallness, towardsPeople } from './lib/plan.js';

const RATE = 48000;
const canvas = (w = 2, h = 2) => Object.assign(document.createElement('canvas'), { width: w, height: h });
export const missing = () => (!window.VideoEncoder || !window.VideoDecoder ? 'This browser is too old to make videos. Update it, or use a recent Chrome or Safari.' : '');

// ---- Reading files ----
async function read(file) {
  const input = new Input({ source: new BlobSource(file), formats: ALL_FORMATS });
  const video = await input.getPrimaryVideoTrack(), audio = await input.getPrimaryAudioTrack();
  const ok = (!video || await video.canDecode()) && (video || audio);
  if (!ok) { input.dispose(); throw new Error('unreadable'); }
  const track = video || audio, start = Math.max(0, await track.getFirstTimestamp());
  const tags = await input.getMetadataTags().catch(() => ({}));
  return {
    file, input, video, audio, start, hasVideo: !!video, hasAudio: !!audio, duration: await track.computeDuration() - start, tags: { title: tags.title, artist: tags.artist },
    size: video && [await video.getDisplayWidth(), await video.getDisplayHeight()],
  };
}
// Older or unusual files are first turned into a common one with ffmpeg, which is much slower.
export async function open(file, onNote = () => {}, kind = 'video') {
  let got = await read(file).catch(() => null);
  if (got && kind === 'video' && !got.hasVideo) return got;
  if (!got) {
    if (file.size > 700e6) throw new Error("This browser can't read that kind of file, and it's too big to convert here. Try another one.");
    onNote("This kind of file needs converting first, which can take a few minutes");
    const { convert } = await import('./convert.js');
    got = await read(await convert(file, kind)).catch(() => { throw new Error("Couldn't read that file. Try another one."); });
  }
  return got;
}
export const close = (clip) => { try { clip?.input.dispose(); } catch { /* already closed */ } };

let ears = null;
export async function hear(clip) {
  if (clip.sound) return clip.sound;
  ears ||= new OfflineAudioContext(2, 1, RATE);
  // The quick way reads the whole file at once, so big videos go the other way.
  if (clip.file.size < 60e6) try { return (clip.sound = await ears.decodeAudioData(await clip.file.arrayBuffer())); } catch { /* try the other way */ }
  if (!clip.audio || !(await clip.audio.canDecode())) throw new Error("Couldn't play the sound in that file. Try another one.");
  const parts = [];
  for await (const p of new AudioBufferSink(clip.audio).buffers()) parts.push(p);
  const first = parts[0].buffer, t0 = parts[0].timestamp, last = parts.at(-1);
  const all = new AudioBuffer({ length: Math.ceil((last.timestamp - t0) * first.sampleRate) + last.buffer.length, numberOfChannels: first.numberOfChannels, sampleRate: first.sampleRate });
  for (const { buffer, timestamp } of parts) for (let c = 0; c < all.numberOfChannels; c++) all.copyToChannel(buffer.getChannelData(Math.min(c, buffer.numberOfChannels - 1)), c, Math.round((timestamp - t0) * all.sampleRate));
  return (clip.sound = all);
}
// One channel at a low rate, for finding the beat.
export async function mono(sound, rate) {
  const ctx = new OfflineAudioContext(1, Math.max(1, Math.floor(sound.duration * rate)), rate), s = ctx.createBufferSource();
  s.buffer = sound; s.connect(ctx.destination); s.start();
  return (await ctx.startRendering()).getChannelData(0);
}

const sinkFor = (clip) => { const [width, height] = fitSize(clip.size); return new CanvasSink(clip.video, { width, height, fit: 'fill', poolSize: 2 }); };

// Where people are over a few moments of a clip, and the best of those moments.
export async function scout(clip, moments) {
  const sink = sinkFor(clip), n = MASK_SIZE[0] * MASK_SIZE[1], seen = [], masks = [], useful = new Map();
  const areaOf = (m) => { let a = 0; for (const v of m) if (v > 127) a++; return a; };
  let best = null, tall = 0;
  for (const t of moments) {
    const got = await sink.getCanvas(clip.start + t);
    if (!got) continue;
    let mask = readMask(await findPeople(got.canvas));
    // Nobody close: look again part by part, and remember which parts had someone.
    if (tallness(mask, MASK_SIZE) < 0.6) for (const part of partsOf(got.canvas.width, got.canvas.height)) {
      const more = readMask(await findPeople(got.canvas, [part])); let fresh = 0;
      for (let k = 0; k < n; k++) if (more[k] > 127 && mask[k] <= 127) fresh++;
      if (fresh > 0.006 * n) { useful.set(String(part), { part, gain: (useful.get(String(part))?.gain || 0) + fresh }); mask = mask.map((v, k) => Math.max(v, more[k])); }
    }
    const box = whereabouts(mask, MASK_SIZE), high = tallness(mask, MASK_SIZE), area = high < TOO_SMALL ? 0 : areaOf(mask);
    tall = Math.max(tall, high); seen.push({ t, area }); masks.push(mask);
    if (box && area && (!best || area > best.area)) best = { t, area, box };
  }
  if (tall < TOO_SMALL) return { box: null, best: null, seen, parts: [] };
  const all = new Uint8Array(n * masks.length); masks.forEach((m, i) => all.set(m, n * i));
  return { box: whereabouts(all, MASK_SIZE), best, seen, parts: [...useful.values()].sort((a, b) => b.gain - a.gain).slice(0, 4).map((x) => x.part) };
}

// Everything a single picture needs: shared by the preview and the finished video.
function paint(stage, { size, frameSize, box, place, scene, moment, title, time }) {
  const cut = !!(place && box && moment.old);
  if (cut) stage.place(`${place.key}${size}`, (b) => place.draw(...size, b));
  if (title) stage.title(title.key, title.canvas);
  stage.draw({ frameSize, box: cut ? standIn(size, frameSize, box) : fitBox(size, frameSize, moment.zoom), cut: cut ? 1 : 0, beat: moment.beat, pulse: moment.pulse, look: moment.old ? scene.look : null, title: title && moment.old ? moment.title : 0, white: moment.white, time });
}

// ---- The preview: one moment of the first clip, with its lights and grain moving ----
export class Preview {
  constructor(el) { this.stage = new Stage(el); this.run = 0; }
  async open(clip) {
    const run = ++this.run; this.ready = false;
    const d = clip.duration, spots = [0.5, 0.25, 0.75, 0.1, 0.9].map((k) => k * d * 0.98);
    let found = null, error = null;
    try { found = await scout(clip, spots); } catch (e) { error = e; }
    const got = await sinkFor(clip).getCanvas(clip.start + (found?.best?.t ?? spots[0]));
    if (run !== this.run) return null;
    if (!got) throw new Error("Couldn't show a picture from that video.");
    this.stage.picture(got.canvas);
    if (found?.best) this.stage.people(await findPeople(got.canvas, found.parts), false);
    Object.assign(this, { ready: true, clip, frameSize: [got.canvas.width, got.canvas.height], box: found?.best?.box || null, error });
    return this;
  }
  show({ scene, place, shape, caption, today, bpm = 100 }) {
    if (!this.ready) return;
    const size = (SHAPES[shape] || this.frameSize).map((n) => Math.round(n / 4) * 2), low = !!place && titleLow(size, this.frameSize, this.box);
    this.stage.size(...size);
    this.ask = { size, frameSize: this.frameSize, box: this.box, place, scene, title: caption && !today ? { key: `${caption.key}${size}${low}`, canvas: caption.draw(...size, low) } : null };
    this.today = today; this.bpm = bpm; this.tick(0);
  }
  tick(time) {
    if (!this.ready || !this.ask) return;
    const beat = (time * this.bpm) / 60, k = beat % 1;
    return this.stage.timed(() => paint(this.stage, { ...this.ask, time, moment: { old: !this.today, beat: Math.floor(beat) % 2, pulse: Math.exp(-5 * k), title: 1, white: 0, zoom: 1 } }));
  }
}

// ---- The finished video ----
let running = null;
export const cancel = () => { if (running) running.stopped = true; };
const breathe = () => new Promise((r) => setTimeout(r));

export async function render({ clips, song, bpm, silent, scene, place, shape, seconds, beatsPerCut, songStart, originalVolume = 0, reveal, caption, soundFor }, onStatus = () => {}) {
  const job = running = { stopped: false };
  const check = () => { if (job.stopped) throw new Error('Stopped.'); };
  onStatus('Listening for the beat', 0);
  const plan = await makePlan({ durations: clips.map((c) => c.duration), song: song && await hear(song), mono, bpm, seconds, songStart, beatsPerCut, reveal });
  check();
  const size = SHAPES[shape] || fitSize(clips[0].size), frames = Math.round(plan.duration * FPS);

  const boxes = [], parts = [];
  if (place) for (const [i, clip] of clips.entries()) {
    onStatus('Finding the people', 0.01 + (0.05 * i) / clips.length);
    // Look through the whole clip first, so no shot lands on an empty moment.
    if (clip.duration > 3) {
      const look = await scout(clip, Array.from({ length: 6 }, (_, k) => ((k + 0.5) / 6) * clip.duration)); check();
      if (!look.box) { boxes.push(null); parts.push([]); continue; }
      plan.shots[i] = towardsPeople(plan.shots[i], clip.duration, look.seen);
    }
    const cuts = plan.shots[i], len = cuts.reduce((n, c) => n + c.end - c.start, 0), times = [];
    for (let k = 0; k < 4; k++) { let at = ((k + 0.5) / 4) * len; for (const c of cuts) { if (at < c.end - c.start) { times.push((c.start + at) / FPS); break; } at -= c.end - c.start; } }
    const found = await scout(clip, times); boxes.push(found.box); parts.push(found.parts); check();
  }

  const stage = new Stage(canvas()); stage.size(...size);
  const out = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
  const rate = Math.round(size[0] * size[1] * 8.5);
  if (!await canEncodeVideo('avc', { width: size[0], height: size[1], bitrate: rate })) throw new Error("This browser can't save videos. Try Chrome, Edge or Safari.");
  // Safari's engine saves pictures taken straight from the graphics chip upside down, so they go through a plain canvas.
  const flat = canvas(...size), pen = flat.getContext('2d', { alpha: false });
  const pictures = new CanvasSource(flat, { codec: 'avc', bitrate: rate, keyFrameInterval: 2 });
  out.addVideoTrack(pictures, { frameRate: FPS });
  const sound = await mix({ plan, song: silent ? null : song, original: clips.length === 1 && plan.count === 1 && clips[0].hasAudio && originalVolume > 0 ? clips[0] : null, originalVolume });
  let voice = null;
  if (sound) {
    if (!await canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: RATE, bitrate: 192e3 })) (await import('./vendor/mediabunny/aac.js')).registerAacEncoder();
    out.addAudioTrack(voice = new AudioBufferSource({ codec: 'aac', bitrate: 192e3 }));
  }
  await out.start();
  try {
    if (voice) { await voice.add(sound); voice.close(); }
    const lows = clips.map((c, i) => titleLow(size, fitSize(c.size), boxes[i]));
    let n = 0;
    for (const [i, cuts] of plan.shots.entries()) {
      const clip = clips[i], sink = sinkFor(clip), frameSize = fitSize(clip.size);
      for (const cut of cuts) {
        const times = Array.from({ length: cut.end - cut.start }, (_, k) => clip.start + (cut.start + k) / FPS);
        let k = 0, last = null;
        for await (const got of sink.canvasesAtTimestamps(times)) {
          check();
          const time = n / FPS, moment = momentAt(plan, time, k / FPS);
          // Clips filmed at fewer pictures a second repeat them, and there's no need to work those out twice.
          if (got && got.timestamp !== last) {
            stage.picture(got.canvas);
            if (place && boxes[i] && moment.old) stage.people(await findPeople(got.canvas, parts[i]), stage.shot === cut);
            if (moment.old) stage.shot = cut;
            last = got.timestamp;
          } else if (place && boxes[i] && moment.old && stage.shot !== cut && got) { stage.people(await findPeople(got.canvas, parts[i]), false); stage.shot = cut; }
          const title = caption && moment.title > 0 ? { key: `${caption.key}${lows[i]}`, canvas: caption.draw(...size, lows[i]) } : null;
          paint(stage, { size, frameSize, box: boxes[i], place, scene, moment, title, time });
          pen.drawImage(stage.canvas, 0, 0);
          await pictures.add(time, 1 / FPS);
          n++; k++;
          if (n % 4 === 0) { onStatus('Going back in time', 0.06 + (0.92 * n) / frames); await breathe(); }
        }
      }
    }
    check();
    onStatus('Saving', 0.99);
    await out.finalize();
  } catch (e) { await out.cancel().catch(() => {}); throw e; } finally { stage.free(); if (running === job) running = null; }
  return { ...plan, size, frames, placed: boxes.filter(Boolean).length, file: new File([out.target.buffer], 'groovewarp.mp4', { type: 'video/mp4' }) };
}

async function mix({ plan, song, original, originalVolume }) {
  if (!song && !original) return null;
  const d = plan.duration, ctx = new OfflineAudioContext(2, Math.round(d * RATE), RATE);
  const add = async (clip, from, shape) => { const s = ctx.createBufferSource(), v = ctx.createGain(); s.buffer = await hear(clip); shape(v.gain); s.connect(v).connect(ctx.destination); s.start(0, from); };
  if (song) await add(song, plan.songStart, (v) => { const fade = Math.min(1, d / 4); v.setValueAtTime(0, 0); v.linearRampToValueAtTime(1, 0.04); v.setValueAtTime(1, d - fade); v.linearRampToValueAtTime(0, d); });
  if (original) await add(original, 0, (v) => { v.value = originalVolume; });
  return ctx.startRendering();
}

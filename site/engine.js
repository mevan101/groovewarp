// Turns videos and a song into the finished video, on the visitor's device. The browser's own video
// tools do the reading and saving, so it's quick even on a phone.
import { ALL_FORMATS, AudioBufferSink, AudioBufferSource, BlobSource, BufferTarget, CanvasSink, CanvasSource, Input, Mp4OutputFormat, Output, canEncodeAudio, canEncodeVideo } from './vendor/mediabunny/mediabunny.js';
import { Stage } from './stage.js';
import { findPeople, partsOf, readMask, MASK_SIZE } from './people.js';
import { DEFAULTS } from './lib/settings.js';
import { FPS, SHAPES, fitSize, makePlan, momentAt, standIn, titleSpot, whereabouts, fitBox, TOO_SMALL, tallness, towardsPeople } from './lib/plan.js';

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
    got = await read(await convert(file, kind)).catch(() => { throw new Error("Couldn't read that file, even after converting it. Try another one."); });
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
  if (!parts.length) throw new Error("Couldn't play the sound in that file. Try another one.");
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
      const more = readMask(await findPeople(got.canvas, [part], false)); let fresh = 0;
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
function paint(stage, { size, frameSize, box, place, scene, moment, title, border, time, fx }) {
  const cut = !!(place && box && moment.old);
  if (cut) stage.place(`${place.key}${size}`, (b) => place.draw(...size, b));
  if (title) stage.still('title', title.key, () => title.canvas);
  if (border) stage.still('border', border.key, () => border.canvas);
  const shown = fx.titleStay === 'always' && moment.old ? 1 : moment.title;
  stage.draw({ frameSize, box: cut ? standIn(size, frameSize, box) : fitBox(size, frameSize, moment.zoom), cut: cut ? 1 : 0, beat: moment.beat, pulse: moment.pulse, since: moment.since, fx, look: moment.old ? scene.look : null, title: title && moment.old ? shown : 0, behind: !!title?.behind, border: !!border, white: moment.white, time });
}

// ---- The preview: two seconds of the first clip, moving, with everything on ----
const LOOP = 24, LOOP_FPS = 12;
export class Preview {
  constructor(el) { this.stage = new Stage(el); this.run = 0; this.shots = []; }
  // The dancer who shows each scene until there is a video: one picture with every step of the dance in it.
  demo(sheet, { cols, count }) {
    this.run++; const w = sheet.width / cols, h = sheet.height / Math.ceil(count / cols);
    this.shots = Array.from({ length: count }, (_, i) => {
      const cell = (c, bg) => { const g = c.getContext('2d'); if (bg) { const f = g.createLinearGradient(0, 0, 0, c.height); f.addColorStop(0, '#c9ccd4'); f.addColorStop(1, '#8d919c'); g.fillStyle = f; g.fillRect(0, 0, c.width, c.height); } g.drawImage(sheet, (i % cols) * w, Math.floor(i / cols) * h, w, h, 0, 0, c.width, c.height); return c; };
      return { picture: cell(canvas(w, h), true), mask: cell(canvas(...MASK_SIZE)) };
    });
    const n = MASK_SIZE[0] * MASK_SIZE[1], all = new Uint8Array(n * count); this.shots.forEach((x, i) => all.set(readMask(x.mask), n * i));
    Object.assign(this, { ready: true, clip: null, frameSize: [w, h], box: whereabouts(all, MASK_SIZE), error: null, at: -1, swing: false });
  }
  async open(clip, onMoving = () => {}) {
    const run = ++this.run; this.ready = false;
    const d = clip.duration, spots = [0.5, 0.25, 0.75, 0.1, 0.9].map((k) => k * d * 0.98), sink = sinkFor(clip);
    let found = null, error = null;
    try { found = await scout(clip, spots); } catch (e) { error = e; }
    const t = found?.best?.t ?? spots[0], got = await sink.getCanvas(clip.start + t);
    if (run !== this.run) return null;
    if (!got) throw new Error("Couldn't show a picture from that video.");
    const keep = (c, k = 1) => { const n = canvas(Math.round(c.width * k), Math.round(c.height * k)); n.getContext('2d').drawImage(c, 0, 0, n.width, n.height); return n; }, k = Math.min(1, 720 / Math.max(got.canvas.width, got.canvas.height));
    const look = async (c) => { const picture = keep(c, k); return { picture, mask: found?.best ? keep(await findPeople(c, found.parts)) : null }; };
    this.shots = [await look(got.canvas)];
    if (run !== this.run) return null;
    Object.assign(this, { ready: true, clip, frameSize: [got.canvas.width, got.canvas.height], box: found?.best?.box || null, error, at: -1, swing: true });
    // The rest of the two seconds follows while the first picture is already showing.
    (async () => {
      const from = clip.start + Math.max(0, Math.min(t - LOOP / LOOP_FPS / 2, d - LOOP / LOOP_FPS - 0.1)), times = Array.from({ length: Math.min(LOOP, Math.floor((d - 0.1) * LOOP_FPS)) }, (_, i) => from + i / LOOP_FPS), all = [];
      for await (const g of sink.canvasesAtTimestamps(times)) { if (run !== this.run) return; if (running) await running.done; if (g) all.push(await look(g.canvas)); await breathe(); }
      if (run === this.run && all.length > 3) { this.shots = all; this.at = -1; onMoving(); }
    })().catch((e) => console.warn(e));
    return this;
  }
  show({ scene, place, shape, caption, border, today, fx = DEFAULTS }) {
    if (!this.ready) return;
    const size = (SHAPES[shape] || this.frameSize).map((n) => Math.round((n * Math.min(1, 1000 / Math.max(...(SHAPES[shape] || this.frameSize)))) / 2) * 2), spot = titleSpot(size, this.frameSize, place && this.box, fx);
    this.stage.size(...size);
    this.ask = { size, frameSize: this.frameSize, box: this.box, place, scene, fx, border: border && !today ? { key: `${border.key}${size}`, canvas: border.draw(...size) } : null, title: caption && !today ? { key: `${caption.key}${size}${spot}`, canvas: caption.draw(...size, spot), behind: spot === 'behind' } : null };
    this.today = today;
  }
  // `music`: { beat, pulse, count } right now. Every eight beats it shows what a cut looks like.
  tick(time, music) {
    if (!this.ready || !this.ask) return 0;
    const n = this.shots.length, k = Math.floor(time * LOOP_FPS), i = this.swing && n > 2 ? n - 1 - Math.abs((k % (2 * n - 2)) - (n - 1)) : k % n;
    if (i !== this.at) { const s = this.shots[i]; this.stage.picture(s.picture); if (s.mask) this.stage.people(s.mask, this.at >= 0); this.at = i; }
    const since = music.count % 8 === 0 && music.count > 0 ? music.age : null;
    return this.stage.timed(() => paint(this.stage, { ...this.ask, time, moment: { old: !this.today, beat: music.beat, pulse: music.pulse, since, title: 1, white: 0, zoom: 1 } }));
  }
}

// Where the finished video would start in a song, and every beat from there, for playing it on the page.
export async function listen(song, { seconds, songStart }) {
  const sound = await hear(song), p = await makePlan({ durations: [60], song: sound, mono, seconds, songStart, beatsPerCut: 4, reveal: false });
  return { sound, start: p.songStart, beats: p.beats, duration: p.duration, bpm: p.bpm };
}

// ---- The finished video ----
let running = null;
export const cancel = () => { if (running) running.stopped = true; };
const breathe = () => new Promise((r) => setTimeout(r));

export async function render(options, onStatus) {
  let finished; const job = running = { stopped: false, done: new Promise((r) => { finished = r; }) };
  try { return await work(job, options, onStatus); } finally { if (running === job) running = null; finished(); }
}
async function work(job, { clips, song, bpm, silent, scene, place, shape, seconds, beatsPerCut, songStart, originalVolume = 0, reveal, caption, border, fx = DEFAULTS }, onStatus = () => {}) {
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
  const rate = Math.max(5e6, Math.round(size[0] * size[1] * 11));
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
    const edge = border ? { key: border.key, canvas: border.draw(...size) } : null;
    const spots = clips.map((c, i) => titleSpot(size, fitSize(c.size), boxes[i], fx));
    let n = 0;
    for (const [i, cuts] of plan.shots.entries()) {
      const clip = clips[i], sink = sinkFor(clip), frameSize = fitSize(clip.size);
      for (const cut of cuts) {
        const times = Array.from({ length: cut.end - cut.start }, (_, k) => clip.start + (cut.start + k) / FPS);
        let k = 0, last = null;
        for await (const got of sink.canvasesAtTimestamps(times)) {
          check();
          const time = n / FPS, moment = momentAt(plan, time, k / FPS); if (cut === plan.shots[0][0]) moment.since = null;
          // Clips filmed at fewer pictures a second repeat them, and there's no need to work those out twice.
          if (got && got.timestamp !== last) {
            stage.picture(got.canvas);
            if (place && boxes[i] && moment.old) stage.people(await findPeople(got.canvas, parts[i]), stage.shot === cut);
            if (moment.old) stage.shot = cut;
            last = got.timestamp;
          } else if (place && boxes[i] && moment.old && stage.shot !== cut && got) { stage.people(await findPeople(got.canvas, parts[i]), false); stage.shot = cut; }
          const title = caption && (moment.title > 0 || fx.titleStay === 'always') ? { key: `${caption.key}${spots[i]}`, canvas: caption.draw(...size, spots[i]), behind: spots[i] === 'behind' } : null;
          paint(stage, { size, frameSize, box: boxes[i], place, scene, moment, title, border: edge, time, fx });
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
  } catch (e) { await out.cancel().catch(() => {}); throw e; } finally { stage.free(); }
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

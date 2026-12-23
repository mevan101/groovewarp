// Turns videos and a song into the finished video, on the visitor's device. The browser's own video
// tools do the reading and saving, so it's quick even on a phone.
import { ALL_FORMATS, AudioBufferSink, AudioBufferSource, BlobSource, BufferTarget, CanvasSink, CanvasSource, Input, Mp4OutputFormat, Output, canEncodeAudio, canEncodeVideo } from './vendor/mediabunny/mediabunny.js';
import { Stage } from './stage.js';
import { startStudio } from './tracker.js';
import { Dresser, lightOn, softly, signsOf } from './dress.js';
import { Faces, Cast } from './lib/pose.js';
import { DEFAULTS } from './lib/settings.js';
import { drawWords } from './title.js';
import { FPS, MAX_SECONDS, TOO_SMALL, fitBox, fitSize, footing, framing, lengthOf, makePlan, momentAt, onlyIn, outSize, partsOf, soloists, standIn, tallness, timeWords, titleSpot, titleTime, towardsPeople, turnOf, whereabouts, wordsAt } from './lib/plan.js';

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
  const duration = await track.computeDuration() - start;
  return {
    file, input, video, audio, start, hasVideo: !!video, hasAudio: !!audio, duration, from: 0, to: duration, tags: { title: tags.title, artist: tags.artist },
    size: video && [await video.getDisplayWidth(), await video.getDisplayHeight()],
  };
}
// A photo is a clip that lasts as long as it's needed.
const PHOTO = /\.(jpe?g|png|webp|gif|avif|heic|heif|bmp)$/i;
async function photo(file) {
  const all = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => { throw new Error("This browser can't open that kind of photo. Save it as a JPG first."); }), [w, h] = fitSize([all.width, all.height], 2400), c = canvas(w, h);
  const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(all, 0, 0, w, h); all.close();
  return { file, photo: c, hasVideo: true, hasAudio: false, start: 0, from: 0, to: MAX_SECONDS, duration: MAX_SECONDS, size: [w, h], tags: {} };
}
// Older or unusual files are first turned into a common one with ffmpeg, which is much slower.
export async function open(file, onNote = () => {}, kind = 'video') {
  if (kind === 'video' && (file.type.startsWith('image/') || PHOTO.test(file.name))) return photo(file);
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
export const close = (clip) => { try { clip?.input?.dispose(); } catch { /* already closed */ } };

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

// Pictures of a clip at any moment. A photo gives the same one every time.
function sinkFor(clip, most = 1280) {
  const [width, height] = fitSize(clip.size, most);
  if (!clip.photo) return new CanvasSink(clip.video, { width, height, fit: 'fill', poolSize: 4 });
  const c = canvas(width, height), g = c.getContext('2d'), got = { canvas: c, timestamp: 0 }; g.imageSmoothingQuality = 'high'; g.drawImage(clip.photo, 0, 0, width, height);
  return { getCanvas: async () => got, async* canvasesAtTimestamps(times) { for (const _ of times) yield got; } };
}
// A row of small pictures from a clip, for the strip where it is trimmed.
export async function strip(clip, count = 8, high = 64) {
  const wide = Math.max(24, Math.round((high * clip.size[0]) / clip.size[1])), all = canvas(wide * (clip.photo ? 1 : count), high), g = all.getContext('2d');
  if (clip.photo) { g.drawImage(clip.photo, 0, 0, wide, high); return all; }
  const sink = new CanvasSink(clip.video, { width: wide, height: high, fit: 'fill', poolSize: 1 }); let i = 0;
  for await (const got of sink.canvasesAtTimestamps(Array.from({ length: count }, (_, k) => clip.start + ((k + 0.5) / count) * clip.duration))) { if (got) g.drawImage(got.canvas, i * wide, 0); i++; }
  return all;
}

// ---- Finding people ----
let finder = null, turn = Promise.resolve();
const SIDE = 512, SQUARE = [SIDE, SIDE];
// One look at a time, in the order they were asked for.
function see(picture, how) {
  const job = turn.then(async () => { finder ||= startStudio().catch((e) => { finder = null; throw e; }); return (await finder)(picture, how); });
  turn = job.catch(() => {}); return job;
}

// Phone footage is often pale. How dark and how strong the people in a picture should be made: [black, strength].
function toneOf(picture, person) {
  const n = 64, c = canvas(n, n), g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(picture, 0, 0, n, n); const d = g.getImageData(0, 0, n, n).data, light = [];
  for (let i = 0; i < n * n; i++) if (person[Math.floor((i % n + 0.5) * SIDE / n) + SIDE * Math.floor((Math.floor(i / n) + 0.5) * SIDE / n)] > 200) light.push((d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 255);
  if (light.length < 20) return [0, 1]; light.sort((a, b) => a - b); const at = (k) => light[Math.floor(k * (light.length - 1))], black = Math.min(0.14, Math.max(0, at(0.03) - 0.03));
  return [black, Math.min(1.28, Math.max(1, 0.9 / Math.max(0.3, at(0.98) - black)))];
}

// Where people are over a few moments of a clip (in seconds from where it is trimmed), and the best of those moments.
export async function scout(clip, moments) {
  const sink = sinkFor(clip), n = SIDE * SIDE, seen = [], masks = [], useful = new Map();
  const areaOf = (m) => { let a = 0; for (const v of m) if (v > 127) a++; return a; };
  let best = null, tall = 0, tone = [0, 1];
  for (const t of clip.photo ? moments.slice(0, 1) : moments) {
    const got = await sink.getCanvas(clip.start + clip.from + t);
    if (!got) continue;
    let mask = (await see(got.canvas)).mask.person;
    // Nobody close: look again part by part, and remember which parts had someone.
    if (tallness(mask, SQUARE) < 0.6) for (const part of partsOf(got.canvas.width, got.canvas.height)) {
      const more = (await see(got.canvas, { only: part })).mask.person; let fresh = 0;
      for (let k = 0; k < n; k++) if (more[k] > 127 && mask[k] <= 127) fresh++;
      if (fresh > 0.006 * n) { useful.set(String(part), { part, gain: (useful.get(String(part))?.gain || 0) + fresh }); mask = mask.map((v, k) => Math.max(v, more[k])); }
    }
    const box = whereabouts(mask, SQUARE), high = tallness(mask, SQUARE), area = high < TOO_SMALL ? 0 : areaOf(mask);
    tall = Math.max(tall, high); seen.push({ t, area }); masks.push(mask);
    if (box && area && (!best || area > best.area)) { best = { t, area, box, mask, wide: [got.canvas.width, got.canvas.height] }; tone = toneOf(got.canvas, mask); }
  }
  if (tall < TOO_SMALL) return { box: null, best: null, seen, parts: [], tone };
  const all = new Uint8Array(n * masks.length); masks.forEach((m, i) => all.set(m, n * i));
  // Anyone who ends before the bottom of the picture without feet is cut off by something, such as a table.
  const cutOff = (box, mask) => !!best && box.y1 < 0.97 && !footing(mask, SIDE, best.wide), solos = soloists(all, SIDE).map((b) => ({ ...b, adrift: cutOff(b, onlyIn(best.mask, SIDE, b.span)) }));
  const box = whereabouts(all, SQUARE), adrift = solos.length ? solos.some((b) => b.adrift) : cutOff(box, best.mask); box.adrift = adrift; best.box.adrift = adrift;
  return { box, solos, adrift, best, seen, tone, parts: [...useful.values()].sort((a, b) => b.gain - a.gain).slice(0, 4).map((x) => x.part) };
}

// Turns the faces found in picture after picture into people who keep their number, their light and so their clothes.
class Crowd {
  constructor() { this.faces = new Faces(); this.cast = new Cast(); this.lights = new Map(); }
  cut() { this.faces.forget(); this.cast.cut(); this.lights.clear(); }
  // `k`: how much smaller the picture that gets dressed is than the one that was looked at.
  see(picture, found, now, k = 1) {
    const { width: w, height: h } = picture, all = this.faces.see(found || [], now), here = all.filter((f) => this.cast.ids.has(f.id)).map((f) => this.cast.ids.get(f.id));
    return all.map(({ id, points, show }) => {
      const who = this.cast.who(id, this.cast.ids.has(id) ? null : signsOf(picture, points, w, h), here); here.push(who);
      const light = softly(this.lights.get(id), lightOn(picture, points, w, h)); this.lights.set(id, light);
      return { who, show, light, points: k === 1 ? points : points.map((p) => ({ x: p.x * k, y: p.y * k, z: p.z * k })) };
    });
  }
}
const within = (p, box, w) => !box?.span || (p.points[1].x / w > box.span[0] && p.points[1].x / w < box.span[1]);
// Everything that anyone in the video could be given to wear. `wear(who)` says what the person with that number wears.
const thingsIn = (wear) => (wear ? [...new Set(Array.from({ length: 8 }, (_, who) => wear(who).map((x) => x.id)).flat())] : []);

// Everything a single picture needs: shared by the preview and the finished video.
function paint(stage, { size, frameSize, box, place, scene, moment, title, border, words, time, fx, shot, feet, tone }) {
  const { old } = moment, cut = !!(place && box && old);
  if (cut) stage.place(`${place.key}${size}`, (b) => place.draw(...size, b));
  if (title && old) stage.still('title', title.key, () => title.canvas);
  if (border && old) stage.still('border', border.key, () => border.canvas);
  if (words && old) stage.still('words', words.key, words.draw);
  stage.draw({
    frameSize, box: cut ? standIn(size, frameSize, box) : fitBox(size, frameSize), cut: cut ? 1 : 0, bare: !old, beat: moment.beat, pulse: moment.pulse, since: moment.since, count: moment.cut || 0, fx, look: old ? scene.look : null,
    title: title && old ? (fx.titleStay === 'always' ? 1 : moment.title) : 0, titleAge: moment.age, behind: title?.spot.at === 'behind', border: !!border, words: !!words && old, wordsPop: words?.pop || 1, time, shot: old ? shot : null, feet, tone,
  });
}
// The visitor's own words at one moment. `line`: { words, from }, `lit`: how many were sung, `age`: seconds since the last one.
const wordsFor = (size, line, lit, age, fx, font, inset) => ({ key: `${size}|${line.words.join(' ')}|${lit}|${fx.wordsStyle}${fx.wordsColour}${fx.wordsAt}${fx.wordsSize}${font}${inset}`, pop: 1 + (fx.wordsStyle === 'big' ? 0.16 : 0.03) * Math.exp(-11 * age), draw: () => drawWords(...size, { words: line.words, lit, style: fx.wordsStyle, font, colour: fx.wordsColour, at: fx.wordsAt, size: fx.wordsSize / 100, inset }) });

// ---- The preview: two seconds of a clip, moving, with everything on ----
const LOOP = 24, LOOP_FPS = 12;
export class Preview {
  constructor(el) { this.stage = new Stage(el); this.run = 0; this.shots = []; this.faces = []; }
  // The dancer who shows each scene until there is a video: one picture with every step of the dance in it.
  demo(sheet, { cols, count }) {
    this.run++; const w = sheet.width / cols, h = sheet.height / Math.ceil(count / cols);
    this.shots = Array.from({ length: count }, (_, i) => {
      const cell = (c, bg) => { const g = c.getContext('2d', { willReadFrequently: !bg }); if (bg) { const f = g.createLinearGradient(0, 0, 0, c.height); f.addColorStop(0, '#c9ccd4'); f.addColorStop(1, '#8d919c'); g.fillStyle = f; g.fillRect(0, 0, c.width, c.height); } g.drawImage(sheet, (i % cols) * w, Math.floor(i / cols) * h, w, h, 0, 0, c.width, c.height); return c; };
      const d = cell(canvas(...SQUARE)).getContext('2d').getImageData(0, 0, ...SQUARE).data, person = new Uint8ClampedArray(SIDE * SIDE); for (let k = 0; k < person.length; k++) person[k] = d[k * 4 + 3];
      return { picture: cell(canvas(w, h), true), mask: { w: SIDE, h: SIDE, person }, people: [], feet: footing(person, SIDE, [w, h]) };
    });
    const n = SIDE * SIDE, all = new Uint8Array(n * count); this.shots.forEach((x, i) => all.set(x.mask.person, n * i));
    Object.assign(this, { ready: true, clip: null, frameSize: [w, h], box: whereabouts(all, SQUARE), tone: [0, 1], error: null, at: -1, first: 0, swing: false, faces: [], solos: [], floating: false });
  }
  async open(clip, onMoving = () => {}) {
    const run = ++this.run; this.ready = false;
    const d = lengthOf(clip), spots = [0.5, 0.25, 0.75, 0.1, 0.9].map((k) => k * d * 0.98), sink = sinkFor(clip);
    let found = null, error = null;
    try { found = await scout(clip, spots); } catch (e) { error = e; }
    const t = found?.best?.t ?? spots[0], got = await sink.getCanvas(clip.start + clip.from + t);
    if (run !== this.run) return null;
    if (!got) throw new Error("Couldn't show a picture from that video.");
    const k = Math.min(1, 960 / Math.max(got.canvas.width, got.canvas.height)), small = (c) => { const n = canvas(Math.round(c.width * k), Math.round(c.height * k)); n.getContext('2d').drawImage(c, 0, 0, n.width, n.height); return n; };
    const look = async (c, crowd, now, follow) => {
      const picture = small(c), r = error ? null : await see(c, { parts: found.parts, follow, wantFaces: true });
      return { picture, mask: found?.best ? r.mask : null, people: r ? crowd.see(picture, r.faces.map((f) => f.map((p) => ({ x: p.x * k, y: p.y * k, z: p.z * k }))), now) : [], feet: r ? footing(r.mask.person, SIDE, [c.width, c.height]) : 0 };
    };
    this.shots = [await look(got.canvas, new Crowd(), 0, false)];
    if (run !== this.run) return null;
    const headsIn = (s) => s.people.filter((p) => p.show === 1).map((p) => ({ who: p.who, x: p.points[1].x, y: p.points[1].y, size: Math.max(20, Math.hypot(p.points[454].x - p.points[234].x, p.points[10].y - p.points[152].y) * 1.5), picture: s.picture }));
    Object.assign(this, { ready: true, clip, frameSize: [got.canvas.width, got.canvas.height], box: found?.best?.box || null, tone: found?.tone || [0, 1], error, at: -1, first: 0, swing: true, faces: headsIn(this.shots[0]), solos: found?.solos || [], floating: !!found?.adrift && found.solos.length > 1 });
    // The rest of the two seconds follows while the first picture is already showing.
    if (!clip.photo) (async () => {
      // The picture that is already showing stays part of it, and is where it starts, so nothing jumps.
      const after = Math.max(0, Math.floor((d - 0.1 - t) * LOOP_FPS)), first = Math.min(Math.floor(t * LOOP_FPS), Math.max(LOOP / 2, LOOP - 1 - after)), times = Array.from({ length: Math.min(LOOP, first + 1 + after) }, (_, i) => clip.start + clip.from + t + (i - first) / LOOP_FPS), all = [], crowd = new Crowd();
      for await (const g of sink.canvasesAtTimestamps(times)) { if (run !== this.run) return; if (running) await running.done; if (g) all.push(await look(g.canvas, crowd, all.length / LOOP_FPS, all.length > 0)); await breathe(); }
      if (run === this.run && all.length > 3) { this.shots = all; this.first = Math.min(first, all.length - 1); this.at = -1; this.faces = headsIn(all.reduce((a, b) => (b.people.length > a.people.length ? b : a))); onMoving(); }
    })().catch((e) => console.warn(e));
    return this;
  }
  // `focus`: what the visitor is working on, so the preview keeps showing it: 'title', 'words' or nothing.
  show({ scene, place, shape, caption, border, today, wear = null, font, inset = 0, focus = '', fx = DEFAULTS }) {
    if (!this.ready) return;
    const full = outSize(shape, this.frameSize), size = full.map((n) => Math.round((n * Math.min(1, 1000 / Math.max(...full))) / 2) * 2), spot = titleSpot(size, this.frameSize, place && this.box, fx, this.solos), key = JSON.stringify(spot);
    this.stage.size(...size);
    const lines = fx.words.split('\n').map((l) => l.trim().split(/\s+/)).filter((l) => l[0]);
    this.ask = { size, frameSize: this.frameSize, box: this.box, place, scene, fx, tone: this.tone, border: border && !today ? { key: `${border.key}${size}`, canvas: border.draw(...size) } : null, title: caption && !today ? { key: `${caption.key}${size}${key}`, canvas: caption.draw(...size, spot), spot } : null };
    this.more = { lines, font, inset, focus }; this.today = today; this.wear = wear;
    const things = this.shots.some((s) => s.people.length) ? thingsIn(wear) : [], fresh = JSON.stringify(wear ? Array.from({ length: 8 }, (_, i) => wear(i)) : 0);
    if (fresh !== this.worn) { this.worn = fresh; this.at = -1; }
    if (things.length) { const d = this.stage.dresser ||= new Dresser(this.stage); if (!d.has(things)) return d.load(things).then(() => { this.at = -1; }); }
  }
  // What the picture on show would look like with other settings, drawn into a small canvas. Call tick() right after.
  sample(fx, border, into) {
    if (!this.ready || !this.ask || this.at < 0) return false; const { size } = this.ask, g = into.getContext('2d'), k = Math.max(into.width / size[0], into.height / size[1]), w = size[0] * k, h = size[1] * k;
    paint(this.stage, { ...this.ask, fx, title: null, words: null, border: border && { key: `${border.key}${size}`, canvas: border.draw(...size) }, shot: null, feet: this.shots[this.at].feet, time: 2, moment: { old: true, beat: 0, pulse: 0.3, since: null, cut: 0, title: 0, age: 9 } });
    g.imageSmoothingQuality = 'high'; g.drawImage(this.stage.canvas, (into.width - w) / 2, (into.height - h) * 0.4, w, h); return true;
  }
  // `music`: { beat, pulse, count, age } right now. Every eight beats it cuts, like the finished video will.
  tick(time, music) {
    if (!this.ready || !this.ask) return 0;
    const n = this.shots.length, k = this.first + Math.floor(time * LOOP_FPS), i = this.swing && n > 2 ? n - 1 - Math.abs((k % (2 * n - 2)) - (n - 1)) : k % n, s = this.shots[i];
    const { lines, font, inset, focus } = this.more, { size, fx, frameSize, place, title } = this.ask, all = this.ask.box, count = Math.max(0, music.count), phrase = Math.floor(count / 8), beat = count % 8, since = count > 7 && beat === 0 ? music.age : null;
    const titled = focus === 'title' || fx.titleStay === 'always' || phrase % 3 === 0 || !all, wide = this.today || focus || (titled && title && title.spot.at !== 'low');
    const box = wide || !place || fx.framing === 'wide' ? all : turnOf(phrase, { box: all, solos: this.solos }, size, frameSize), placed = place && box ? standIn(size, frameSize, box) : fitBox(size, frameSize), shot = wide ? null : framing(phrase, fx.framing, box, placed, size, (placed.w / frameSize[0]) * 0.8), line = lines.length && (focus !== 'title') ? lines[phrase % lines.length] : null;
    if (i !== this.at || box !== this.about) {
      this.stage.picture(s.picture); if (s.mask) this.stage.people(box?.span ? { ...s.mask, person: onlyIn(s.mask.person, SIDE, box.span) } : s.mask, this.at >= 0 && box === this.about); this.at = i; this.about = box;
      if (this.wear && s.people.length) this.stage.dress(s.people.filter((p) => within(p, box, frameSize[0])).map((p) => ({ ...p, wear: this.wear(p.who) })));
    }
    return this.stage.timed(() => paint(this.stage, { ...this.ask, box, time, shot, feet: s.feet, words: line && !this.today && (focus === 'words' || !titled || (title?.spot.at !== 'low' || fx.wordsAt !== 'low')) ? wordsFor(size, { words: line }, Math.min(line.length, beat + 1), beat < line.length ? music.age : 9, fx, font, inset) : null, moment: { old: !this.today, beat: music.beat, pulse: music.pulse, since, cut: phrase, title: titled ? 1 : 0, age: titled && phrase % 3 === 0 && beat === 0 && focus !== 'title' ? music.age : 9 } }));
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

export async function render(options, onStatus, onPicture) {
  let finished; const job = running = { stopped: false, done: new Promise((r) => { finished = r; }) };
  try { return await work(job, options, onStatus, onPicture); } finally { if (running === job) running = null; finished(); }
}
async function work(job, { clips, song, bpm, silent, scene, place, shape, quality = 720, seconds, beatsPerCut, songStart, originalVolume = 0, reveal, caption, border, wear = null, font, inset = 0, fx = DEFAULTS }, onStatus = () => {}, onPicture = () => {}) {
  const check = () => { if (job.stopped) throw new Error('Stopped.'); };
  onStatus('Listening for the beat', 0);
  const plan = await makePlan({ durations: clips.map(lengthOf), song: song && await hear(song), mono, bpm, seconds, songStart, beatsPerCut, reveal });
  check();
  const rateOf = ([w, h]) => Math.round(8e6 * ((w * h) / 921600) ** 0.7), can = async (s) => canEncodeVideo('avc', { width: s[0], height: s[1], bitrate: rateOf(s) });
  let size = outSize(shape, clips[0].size, quality); if (quality > 720 && !await can(size)) size = outSize(shape, clips[0].size, quality = 720);
  if (!await can(size)) throw new Error("This browser can't save videos. Try Chrome, Edge or Safari.");
  const frames = Math.round(plan.duration * FPS), most = quality > 720 ? 1920 : 1280, looks = [], wanted = thingsIn(wear);

  for (const [i, clip] of clips.entries()) {
    onStatus('Finding the people', 0.01 + (0.05 * i) / clips.length);
    const long = lengthOf(clip), none = { box: null, parts: [], tone: [0, 1] };
    try {
      // Look through the whole clip first, so no shot lands on an empty moment.
      let all = null;
      if (long > 3 && !clip.photo) {
        all = await scout(clip, Array.from({ length: 6 }, (_, k) => ((k + 0.5) / 6) * long)); check();
        if (!all.box) { looks.push(none); continue; }
        plan.shots[i] = towardsPeople(plan.shots[i], long, all.seen);
      }
      const cuts = plan.shots[i], len = cuts.reduce((n, c) => n + c.end - c.start, 0), times = [];
      for (let k = 0; k < 4; k++) { let at = ((k + 0.5) / 4) * len; for (const c of cuts) { if (at < c.end - c.start) { times.push((c.start + at) / FPS); break; } at -= c.end - c.start; } }
      looks.push(await scout(clip, times)); check();
    } catch (e) { if (place || job.stopped) throw e; console.warn(e); looks.push(none); } // without a new place it can do without
  }

  const stage = new Stage(canvas()); stage.size(...size);
  if (wanted.length) { stage.dresser = new Dresser(stage); await stage.dresser.load(wanted); }
  const out = new Output({ format: new Mp4OutputFormat({ fastStart: 'in-memory' }), target: new BufferTarget() });
  // Safari's engine saves pictures taken straight from the graphics chip upside down, so they go through a plain canvas.
  const flat = canvas(...size), pen = flat.getContext('2d', { alpha: false });
  const pictures = new CanvasSource(flat, { codec: 'avc', bitrate: rateOf(size), keyFrameInterval: 2 });
  out.addVideoTrack(pictures, { frameRate: FPS });
  const sound = await mix({ plan, clips, song: silent ? null : song, originalVolume });
  let voice = null;
  if (sound) {
    if (!await canEncodeAudio('aac', { numberOfChannels: 2, sampleRate: RATE, bitrate: 192e3 })) (await import('./vendor/mediabunny/aac.js')).registerAacEncoder();
    out.addAudioTrack(voice = new AudioBufferSource({ codec: 'aac', bitrate: 192e3 }));
  }
  await out.start();
  const crowd = new Crowd(), lines = timeWords(fx.words, plan, Number(fx.wordsEvery)), titles = new Map(), titleEnd = fx.titleStay === 'always' ? 1e9 : (plan.revealAt ?? 0) + titleTime(plan.duration), wears = (look) => wanted.length && look.box;
  let poster = null, dressed = new Set();
  try {
    if (voice) { await voice.add(sound); voice.close(); }
    const edge = border ? { key: border.key, canvas: border.draw(...size) } : null;
    const spots = clips.map((c, i) => titleSpot(size, fitSize(c.size, most), place && looks[i].box, fx, looks[i].solos));
    const titleOf = (spot) => { const key = JSON.stringify(spot); if (!titles.has(key)) titles.set(key, { key: caption.key + key, canvas: caption.draw(...size, spot), spot }); return titles.get(key); };
    let n = 0, number = 0;
    for (const [i, cuts] of plan.shots.entries()) {
      const clip = clips[i], look = looks[i], sink = sinkFor(clip, most), frameSize = fitSize(clip.size, most), { parts, tone } = look, cutout = place && look.box;
      for (const cut of cuts) {
        const begin = n, count = cut.end - cut.start, times = Array.from({ length: count }, (_, k) => clip.start + clip.from + (cut.start + k) / FPS), mine = number++;
        const wide = caption && spots[i].at !== 'low' && begin / FPS < titleEnd, box = wide || !place || fx.framing === 'wide' ? look.box : turnOf(mine, look, size, frameSize), placed = cutout ? standIn(size, frameSize, box) : fitBox(size, frameSize);
        const near = wide ? null : framing(mine, fx.framing, box, placed, size, placed.w / frameSize[0]);
        const shot = clip.photo ? (k) => { const z = near || { zoom: 1, from: [0.5, 0.42], to: [0.5, 0.42] }; return { ...z, zoom: z.zoom * (1 + 0.09 * (mine % 2 ? 1 - k / count : k / count)) }; } : () => near; // photos move slowly
        crowd.cut(); let k = 0, last = null, looked = false, waiting = null, feet = 0;
        // The next picture is looked at while this one is being drawn and saved.
        const finish = async (f) => {
          const r = await f.seen; check(); const { moment, time } = f;
          if (f.fresh) stage.picture(f.canvas);
          if (r) {
            if (cutout) stage.people(box.span ? { ...r.mask, person: onlyIn(r.mask.person, SIDE, box.span) } : r.mask, f.follow); const now = cutout ? footing(r.mask.person, SIDE, frameSize) : 0; feet = f.follow && now && feet ? feet * 0.7 + now * 0.3 : now;
            if (r.faces) { const people = crowd.see(f.canvas, r.faces, time); people.forEach((p) => dressed.add(p.who)); stage.dress(people.filter((p) => within(p, cutout && box, frameSize[0])).map((p) => ({ ...p, wear: wear(p.who) }))); }
          }
          const title = caption && (moment.title > 0 || fx.titleStay === 'always') ? titleOf(spots[i]) : null, said = wordsAt(lines, time), words = said && moment.old && !(title && spots[i].at === 'low' && fx.wordsAt === 'low') ? wordsFor(size, said.line, said.lit, said.lit ? time - said.line.times[said.lit - 1] : 9, fx, font, inset) : null;
          const all = { size, frameSize, box, place, scene, title, border: edge, words, time, fx, shot: shot(f.k), feet, tone };
          if (moment.warp < 1) { // a circle opens from today into the past
            paint(stage, { ...all, moment: { ...moment, old: false } }); pen.drawImage(stage.canvas, 0, 0); paint(stage, { ...all, moment });
            const x = box ? placed.x + ((box.x0 + box.x1) / 2) * placed.w : size[0] / 2, y = box ? Math.max(size[1] * 0.25, placed.y + (box.y0 * 0.75 + box.y1 * 0.25) * placed.h) : size[1] / 2, e = moment.warp ** 2 * (3 - 2 * moment.warp), radius = e * Math.hypot(Math.max(x, size[0] - x), Math.max(y, size[1] - y)) * 1.04;
            pen.save(); pen.beginPath(); pen.arc(x, y, radius, 0, 7); pen.clip(); pen.drawImage(stage.canvas, 0, 0); pen.restore();
            pen.save(); pen.globalCompositeOperation = 'lighter'; pen.globalAlpha = 1 - e * 0.6; pen.strokeStyle = '#fff1d0'; pen.shadowColor = '#ff9d3c'; pen.shadowBlur = size[1] * 0.05; pen.lineWidth = Math.max(2, size[1] * 0.012 * (1 - e)); pen.beginPath(); pen.arc(x, y, radius, 0, 7); pen.stroke(); pen.restore();
          } else { paint(stage, { ...all, moment }); pen.drawImage(stage.canvas, 0, 0); }
          if (!poster && (moment.title > 0.99 || n === Math.floor(frames / 2)) && moment.warp === 1 && moment.age > 0.5) poster = await new Promise((ok) => { flat.toBlob(ok, 'image/jpeg', 0.86); });
          if (n % 5 === 0) onPicture(flat);
          await pictures.add(time, 1 / FPS); n++;
          if (n % 4 === 0) { onStatus('Going back in time', 0.06 + (0.92 * n) / frames); await breathe(); }
        };
        for await (const got of sink.canvasesAtTimestamps(times)) {
          check();
          const time = (begin + k) / FPS, moment = { ...momentAt(plan, time, k / FPS), cut: mine }; if (mine === 0) moment.since = null;
          // Clips filmed at fewer pictures a second repeat them, and there's no need to work those out twice.
          const fresh = !!got && got.timestamp !== last, needs = moment.old && got && (cutout || wears(look)) && (fresh || !looked);
          const f = { canvas: got?.canvas, time, moment, k, fresh, follow: looked, seen: needs ? see(got.canvas, { parts, follow: looked, wantFaces: !!wears(look) }) : null }; f.seen?.catch(() => {});
          if (needs) looked = true; if (fresh) last = got.timestamp; k++;
          if (waiting) await finish(waiting); waiting = f;
        }
        if (waiting) await finish(waiting);
      }
    }
    check();
    onStatus('Saving', 0.99);
    await out.finalize();
  } catch (e) { await out.cancel().catch(() => {}); throw e; } finally { stage.free(); }
  return { ...plan, size, frames, poster, dressed: dressed.size, placed: place ? looks.filter((l) => l.box).length : 0, faces: looks.some((l) => l.box), file: new File([out.target.buffer], 'groovewarp.mp4', { type: 'video/mp4' }) };
}

// The song, with as much of the clips' own sound under it as was asked for, cut the same way as the pictures.
async function mix({ plan, clips, song, originalVolume }) {
  const own = originalVolume > 0 ? clips.map((c, i) => [c, plan.shots[i]]).filter(([c]) => c.hasAudio) : [];
  if (!song && !own.length) return null;
  const d = plan.duration, ctx = new OfflineAudioContext(2, Math.round(d * RATE), RATE);
  const add = (buffer, at, from, long, shape) => { const s = ctx.createBufferSource(), v = ctx.createGain(); s.buffer = buffer; shape(v.gain); s.connect(v).connect(ctx.destination); s.start(at, Math.max(0, from), long); };
  if (song) add(await hear(song), 0, plan.songStart, d, (v) => { const fade = Math.min(1, d / 4); v.setValueAtTime(0, 0); v.linearRampToValueAtTime(1, 0.04); v.setValueAtTime(1, d - fade); v.linearRampToValueAtTime(0, d); });
  let at = 0; const starts = plan.shots.map((cuts) => cuts.map((c) => { const t = at; at += (c.end - c.start) / FPS; return t; }));
  for (const [clip, cuts] of own) {
    const buffer = await hear(clip).catch(() => null); if (!buffer) continue;
    cuts.forEach((c, k) => { const t = starts[clips.indexOf(clip)][k], long = (c.end - c.start) / FPS; add(buffer, t, clip.from + c.start / FPS, long, (v) => { v.setValueAtTime(0, t); v.linearRampToValueAtTime(originalVolume, t + 0.02); v.setValueAtTime(originalVolume, t + long - 0.03); v.linearRampToValueAtTime(0, t + long); }); });
  }
  return ctx.startRendering();
}

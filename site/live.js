// The live camera: the same places and film looks as the videos, driven by hands and faces.
import { SCENES } from './lib/eras.js';
import { findBeats, RATE } from './lib/beats.js';
import { Hold, areaOf, shapeOf, windowOf } from './lib/hands.js';
import { drawPlace, placeFor, placePicture, PLACE_COLOURS } from './backdrops.js';
import { Stage } from './stage.js';
import { Effects } from './effects.js';
import { startTracker } from './tracker.js';
import { drawTitle, loadTitle } from './title.js';

const $ = (id) => document.getElementById(id);
const canvas = (w = 2, h = 2) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const MODES = [
  ['window', 'Time window', 'Make a frame with both hands: thumbs and first fingers. Stretch it wide to step through.'],
  ['strings', 'Light strings', 'Show both hands with your fingers spread, then pull them apart.'],
  ['sparks', 'Sparks', 'Close your fist, then open it.'],
  ['draw', 'Draw in the air', 'Point with one finger to draw. Make a fist to wipe it.'],
];
const HUES = ['#ff4fa3', '#3fd8ff', '#ffc845', '#8dff6a', '#b58cff'];
const state = { mode: 'window', scene: SCENES.find((s) => s.id === 'disco-70s'), inside: false, song: null, bpm: 110, beats: null, title: null };
const view = $('show'), pen = view.getContext('2d', { alpha: false }), cam = canvas(), seen = canvas(), video = Object.assign(document.createElement('video'), { muted: true, playsInline: true, loop: true });
let stage, track, mirrored = true, found = { hands: [], face: null, mask: null }, shapes = [], fresh = 0;
const fx = new Effects(), peace = new Hold(0.6), thumb = new Hold(0.8);
const say = (el, t, bad = false) => { el.textContent = t; el.classList.toggle('bad', bad); };

// ---- Choosing ----
$('modes').replaceChildren(...MODES.map(([id, name]) => {
  const l = document.createElement('label'), i = Object.assign(document.createElement('input'), { type: 'radio', name: 'mode', value: id, checked: id === state.mode });
  i.onchange = () => { state.mode = id; state.inside = false; fx.clear(); hint(); };
  l.append(i, name); return l;
}));
for (const d of [...new Set(SCENES.map((s) => s.decade))]) {
  const g = Object.assign(document.createElement('optgroup'), { label: `${d}s` });
  g.append(...SCENES.filter((s) => s.decade === d).map((s) => new Option(s.label, s.id))); $('era').append(g);
}
function setScene(scene, announce = true) {
  state.scene = scene; $('era').value = scene.id;
  const c = PLACE_COLOURS[placeFor(scene)], root = document.documentElement.style;
  ['--bg', '--panel', '--lamp'].forEach((n, i) => root.setProperty(n, c[i]));
  loadTitle(scene.look, scene.decade).then(() => { if (announce && state.scene === scene) state.title = { at: performance.now() / 1000, canvas: null }; });
  if (!stage) { const w = Math.round(view.width / 2), h = Math.round(view.height / 2), p = canvas(w, h); drawPlace(p, placeFor(scene), 0); pen.drawImage(p, 0, 0, view.width, view.height); }
}
$('era').onchange = () => setScene(SCENES.find((s) => s.id === $('era').value));
const nextDecade = () => { const list = [...new Set(SCENES.map((s) => s.decade))], d = list[(list.indexOf(state.scene.decade) + 1) % list.length]; setScene(SCENES.find((s) => s.decade === d)); };
setScene(state.scene, false);

function hint(text) {
  const t = text ?? (found.hands.length >= (['window', 'strings'].includes(state.mode) ? 2 : 1) ? '' : MODES.find((m) => m[0] === state.mode)[2]);
  $('hint').hidden = !t || !track; if ($('hint').textContent !== t) $('hint').textContent = t;
}

// ---- Starting ----
async function begin(open) {
  const buttons = $('gate').querySelectorAll('button, input'); buttons.forEach((b) => { b.disabled = true; });
  try {
    await open();
    say($('gateNote'), 'Getting the hand and face tracker. The first time is up to 30 MB.');
    await video.play();
    const k = Math.min(1, 960 / Math.max(video.videoWidth, video.videoHeight)), size = [video.videoWidth, video.videoHeight].map((n) => Math.round((n * k) / 2) * 2);
    for (const c of [cam, seen, view]) [c.width, c.height] = size;
    stage ||= new Stage(canvas()); stage.size(...size); stage.keys = {};
    track ||= await startTracker();
    $('gate').hidden = true; $('record').disabled = !window.MediaRecorder; hint();
    if (!looping) { looping = true; watch(); requestAnimationFrame(show); }
  } catch (e) {
    const why = { NotAllowedError: 'The camera is blocked. Allow it for this site in your browser settings, then try again.', NotFoundError: 'No camera found. You can use a video instead.', NotReadableError: 'Another app is using the camera. Close it and try again.' }[e.name];
    say($('gateNote'), why || e.message || "Couldn't start. Try again.", true);
  } finally { buttons.forEach((b) => { b.disabled = false; }); }
}
$('camera').onclick = () => begin(async () => {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("This browser can't use the camera here. Open the page in Chrome or Safari.");
  video.srcObject = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } });
  mirrored = true;
});
$('file').onchange = (e) => e.target.files[0] && begin(async () => {
  video.srcObject = null; video.src = URL.createObjectURL(e.target.files[0]); mirrored = false;
  await new Promise((ok, no) => { video.onloadeddata = ok; video.onerror = () => no(new Error("This browser can't play that video. Try another one.")); });
});

// ---- Watching: as often as the device can, separately from drawing ----
let looping = false;
async function watch() {
  for (;;) {
    if (document.hidden || video.readyState < 2) { await new Promise((r) => setTimeout(r, 120)); continue; }
    const g = cam.getContext('2d');
    g.setTransform(mirrored ? -1 : 1, 0, 0, 1, mirrored ? cam.width : 0, 0); g.drawImage(video, 0, 0, cam.width, cam.height); g.setTransform(1, 0, 0, 1, 0, 0);
    try { found = await track(cam); } catch (e) { console.warn(e); await new Promise((r) => setTimeout(r, 300)); continue; }
    shapes = found.hands.map(shapeOf); fresh++;
    // Keep the very picture that was looked at, so outlines and people stay together.
    seen.getContext('2d').drawImage(cam, 0, 0); stage.picture(seen); if (found.mask) stage.people(found.mask);
    act(performance.now() / 1000); hint();
    await new Promise((r) => setTimeout(r));
  }
}
function act(now) {
  if (peace.see(shapes.includes('peace') && state.mode !== 'draw', now)) nextDecade();
  if (thumb.see(shapes.includes('thumb'), now) && !$('record').disabled) toggleRecord();
  if (state.mode === 'window' && found.hands.length === 2) {
    const part = areaOf(windowOf(...found.hands)) / (view.width * view.height);
    if (!state.inside && part > 0.36) { state.inside = true; state.flash = now; state.title = { at: now }; }
    // Bringing the hands together closes it again.
    else if (state.inside && part < 0.03) { state.inside = false; state.flash = now; }
  }
}

// ---- Drawing ----
let before = 0, next = 0;
function show(ms) {
  requestAnimationFrame(show);
  if (!fresh || document.hidden || ms < next) return;
  const now = ms / 1000, dt = Math.min(0.1, now - before); before = now;
  const W = view.width, H = view.height, u = Math.min(W, H) / 540, { beat, pulse } = musicNow(now), o = { u, dt, pulse, time: now, colours: HUES };
  const place = placeFor(state.scene), today = state.mode === 'window' && !state.inside;
  stage.place(`${place}${W}x${H}`, (b) => placePicture(W, H, place, b));
  const cost = stage.timed(() => stage.draw({ frameSize: [W, H], box: { x: 0, y: 0, w: W, h: H }, cut: found.mask ? 1 : 0, beat, pulse, look: state.scene.look, time: now }));
  // Slow graphics get fewer pictures, which leaves time for following the hands.
  next = cost > 12 ? ms + cost * 3 : 0;
  if (today) {
    pen.drawImage(seen, 0, 0);
    if (found.hands.length === 2) {
      const p = windowOf(...found.hands), path = new Path2D(); p.forEach((q, i) => (i ? path.lineTo(q.x, q.y) : path.moveTo(q.x, q.y))); path.closePath();
      pen.save(); pen.clip(path); pen.drawImage(stage.canvas, 0, 0); pen.restore();
      pen.save(); pen.shadowColor = HUES[beat]; pen.shadowBlur = (14 + 22 * pulse) * u; pen.strokeStyle = '#fff'; pen.lineWidth = (3 + 2 * pulse) * u; pen.stroke(path); pen.restore();
    }
  } else pen.drawImage(stage.canvas, 0, 0);
  if (found.face) {
    if ($('face').value === 'mesh') fx.mesh(pen, found.face, o);
    if ($('face').value === 'glasses') fx.glasses(pen, found.face, state.scene.decade);
    fx.sing(found.face, o);
  }
  if (state.mode === 'strings') { if (found.hands.length === 2) fx.strings(pen, found.hands, o); else found.hands.forEach((h) => fx.web(pen, h, o)); }
  if (state.mode === 'sparks') fx.sparks(found.hands, shapes, o);
  if (state.mode === 'draw' && show.last !== fresh) fx.draw(found.hands, shapes, o);
  show.last = fresh;
  fx.move(pen, o);
  if (state.title) {
    const age = now - state.title.at, a = Math.min(1, age / 0.2, (2.2 - age) / 0.4);
    if (a <= 0 && age > 1) state.title = null;
    else if (a > 0) { state.title.canvas ||= drawTitle(W, H, state.scene.look, `${state.scene.decade}s`, state.scene.label); pen.globalAlpha = a; pen.drawImage(state.title.canvas, 0, 0); pen.globalAlpha = 1; }
  }
  const white = 1 - (now - (state.flash ?? -9)) / 0.35;
  if (white > 0) { pen.globalAlpha = white; pen.fillStyle = '#fff'; pen.fillRect(0, 0, W, H); pen.globalAlpha = 1; }
}

// ---- Music ----
let ctx = null, player = null, out = null, startedAt = 0;
const audio = () => { ctx ||= new (window.AudioContext || window.webkitAudioContext)(); out ||= ctx.createMediaStreamDestination(); ctx.resume(); return ctx; };
function musicNow(now) {
  if (state.beats && player) {
    const t = (ctx.currentTime - startedAt) % state.song.duration, b = state.beats; let i = 0, j = b.length;
    while (i < j) { const m = (i + j) >> 1; if (b[m] <= t) i = m + 1; else j = m; }
    if (i) return { beat: (i - 1) % 2, pulse: Math.exp(-5 * (t - b[i - 1])) };
  }
  const t = (now * state.bpm) / 60; return { beat: Math.floor(t) % 2, pulse: 0.7 * Math.exp(-5 * (t % 1)) };
}
$('song').onchange = async (e) => {
  const file = e.target.files[0]; if (!file) return;
  audio(); say($('songNote'), 'Listening for the beat');
  try {
    const sound = await ctx.decodeAudioData(await file.arrayBuffer());
    const off = new OfflineAudioContext(1, Math.floor(Math.min(600, sound.duration) * RATE), RATE), s = off.createBufferSource(); s.buffer = sound; s.connect(off.destination); s.start();
    const { bpm, beats } = findBeats((await off.startRendering()).getChannelData(0));
    player?.stop(); player = ctx.createBufferSource(); player.buffer = sound; player.loop = true; player.connect(ctx.destination); player.connect(out); player.start(); startedAt = ctx.currentTime;
    Object.assign(state, { song: sound, beats, bpm }); say($('songNote'), `Playing ${file.name}, ${Math.round(bpm)} beats per minute.`);
  } catch { say($('songNote'), "Couldn't play that file. Try an MP3, M4A or WAV.", true); }
};

// ---- Recording ----
let recorder = null;
function toggleRecord() {
  if (recorder) { recorder.stop(); return; }
  const type = ['video/mp4;codecs=avc1.42E01E,mp4a.40.2', 'video/mp4;codecs=avc1.42E01E,opus', 'video/mp4;codecs=avc1.42E01E', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t)), stream = view.captureStream(30);
  if (player) out.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
  const parts = [], began = performance.now();
  const r = recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 7e6 });
  const tick = setInterval(() => { const s = (performance.now() - began) / 1000; $('clock').textContent = `0:${String(Math.min(59, Math.floor(s))).padStart(2, '0')}`; if (s >= 60) r.stop(); }, 250);
  r.ondataavailable = (e) => e.data.size && parts.push(e.data);
  r.onstop = () => {
    clearInterval(tick); recorder = null; $('clock').hidden = true; $('record').textContent = 'Record'; $('record').classList.remove('on');
    const ext = type.includes('mp4') ? 'mp4' : 'webm', file = new File(parts, `groovewarp-live.${ext}`, { type: type.split(';')[0] });
    if ($('take').src) URL.revokeObjectURL($('take').src);
    $('take').src = $('save').href = URL.createObjectURL(file); $('save').download = file.name; $('done').hidden = false;
    $('share').hidden = !navigator.canShare?.({ files: [file] }); $('share').onclick = () => navigator.share({ files: [file] }).catch(() => {});
  };
  r.start(500); $('clock').textContent = '0:00'; $('clock').hidden = false; $('record').textContent = 'Stop recording'; $('record').classList.add('on');
}
$('record').onclick = toggleRecord;

// Until this file has loaded, a tap would be lost.
$('camera').disabled = $('file').disabled = false;

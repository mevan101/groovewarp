// The live camera: the same places and film looks as the videos, driven by hands and faces.
import { SCENES } from './lib/eras.js';
import { TRACKS, LICENCES, trackUrl } from './lib/music.js';
import { PRESETS, tidy, usePreset } from './lib/settings.js';
import { findBeats, RATE } from './lib/beats.js';
import { Hold, areaOf, handShape, shapeOf, windowOf } from './lib/hands.js';
import { placeFor, getPlace, ownPlace, thumbUrl, PLACE_NAMES, PLACE_LABELS, PLACE_COLOURS } from './backdrops.js';
import { PLAIN, outfit, tidyWear } from './lib/wardrobe.js';
import { buildControls, buildPresets, buildTabs, buildWardrobe, card, naked } from './controls.js';
import { Dresser, lightOn, softly } from './dress.js';
import { Stage, motion } from './stage.js';
import { Effects, PALETTES } from './effects.js';
import { startTracker } from './tracker.js';
import { drawTitle, drawFrame, loadTitle, fontOf } from './title.js';
import { hand } from './take.js';

const $ = (id) => document.getElementById(id);
const canvas = (w = 2, h = 2) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const MODES = [
  ['window', 'Time window', 'Make a frame with both hands: thumbs and first fingers. Stretch it wide to step through.', 2],
  ['ball', 'Energy ball', 'Hold both hands up and pull them apart.', 1],
  ['strings', 'Light strings', 'Show both hands with your fingers spread, then pull them apart.', 2],
  ['touch', 'Finger piano', 'Touch your thumb with each finger to play a note.', 1],
  ['trail', 'Colour trails', 'Move! Your shadows follow in colour.', 0],
  ['scan', 'Tracking', 'Show your hands and face.', 1],
  ['sparks', 'Sparks', 'Close your fist, then open it.', 1],
  ['draw', 'Draw in the air', 'Point with one finger to draw. Make a fist to wipe it.', 1],
];
const stored = (name = 'live-settings') => { try { return JSON.parse(localStorage.getItem(name)); } catch { return null; } };
// The people stay where they are, so the light stays on their fingers. The camera stays still for the same reason.
const FIXED = { size: 100, x: 0, y: 0, move: 'none' };
const state = { mode: 'window', scene: SCENES.find((s) => s.id === 'disco-70s'), place: 'scene', set: null, inside: false, track: null, song: null, bpm: 110, beats: null, title: null, wear: tidyWear(stored('live-wear'))[0], mix: 0, fx: { ...tidy(stored()), ...FIXED } };
const view = $('show'), pen = view.getContext('2d', { alpha: false }), cam = canvas(), seen = canvas(), outline = canvas(), layer = canvas(), video = Object.assign(document.createElement('video'), { muted: true, playsInline: true, loop: true });
let stage, track, mirrored = true, facing = 'user', found = { hands: [], face: null, mask: null }, shapes = [], fresh = 0, seenAt = 0;
const fx = new Effects(), peace = new Hold(0.6), thumb = new Hold(0.8);
const say = (el, t, bad = false) => { el.textContent = t; el.classList.toggle('bad', bad); };

// ---- Choosing ----
$('modes').replaceChildren(...MODES.map(([id, name]) => {
  const l = card('mode', id, name, null, id === state.mode, () => { state.mode = id; state.inside = false; fx.clear(); hint(); }), c = canvas(264, 148);
  l.className = ''; l.prepend(c); drawMode(c, id); return l;
}));
// A small picture of each effect, made with the effect itself and a drawn pair of hands.
function drawMode(c, id) {
  const e = new Effects(), g = c.getContext('2d'), colours = PALETTES.neon, o = { u: 0.42, time: 1.3, pulse: 0.5, dt: 0.4, colours, amount: 1, facePower: 1 };
  const hand = (x, y, m, open = 1) => { const h = [[0, 0]]; [[-0.55, -0.35, -0.3], [-0.3, -1, -0.12], [-0.05, -1.08, 0], [0.18, -1, 0.1], [0.4, -0.85, 0.22]].forEach(([a, b, lean]) => { for (let k = 0; k < 4; k++) h.push([a + lean * k * open, b - k * 0.3 * open]); }); return h.map(([a, b]) => ({ x: x + a * m * 26, y: y + b * 26 })); };
  const two = [hand(62, 128, -1), hand(202, 128, 1)];
  g.fillStyle = '#0b0710'; g.fillRect(0, 0, c.width, c.height);
  if (id === 'window') { const i = new Image(); i.onload = () => { const p = new Path2D('M62 26 L206 20 L200 96 L70 92 Z'); g.save(); g.clip(p); g.drawImage(i, 40, 8, 190, 107); g.restore(); g.shadowColor = colours[0]; g.shadowBlur = 16; g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke(p); }; i.src = thumbUrl('disco'); }
  if (id === 'ball') e.ball(g, [hand(34, 120, -1), hand(230, 120, 1)], ['open', 'open'], o);
  if (id === 'strings') e.strings(g, two, o);
  if (id === 'touch') { const h = hand(132, 128, 1); h[4] = { ...h[8] }; e.touch(g, [h], o, () => {}); e.rings.forEach((r) => { r.age = 0.1; }); e.move(g, { ...o, dt: 0.05 }); }
  if (id === 'trail') [0, 1, 2, 3, 4].forEach((k) => { g.save(); g.globalCompositeOperation = 'screen'; g.globalAlpha = 0.3 + k * 0.17; g.strokeStyle = g.fillStyle = k === 4 ? '#fff' : colours[k]; g.lineWidth = 15; g.lineCap = g.lineJoin = 'round'; g.translate(70 + k * 30, 0); g.beginPath(); g.arc(0, 26, 13, 0, 7); g.fill(); g.stroke(new Path2D('M0 52 V84 M0 56 L-24 40 M0 56 L26 26 M0 84 L-15 124 M0 84 L17 124')); g.restore(); });
  if (id === 'scan') e.scan(g, two, null, { ...o, u: 0.7 });
  if (id === 'sparks') { e.was = ['fist']; e.sparks([hand(132, 112, 1)], ['open'], { ...o, dt: 0 }); for (let k = 0; k < 5; k++) { g.fillStyle = 'rgba(11,7,16,.35)'; g.fillRect(0, 0, c.width, c.height); e.move(g, { ...o, dt: 0.045 }); } }
  if (id === 'draw') { e.ink = [{ points: Array.from({ length: 60 }, (_, k) => { const a = (k / 59) * 6.283; return { x: 132 + 3.1 * 16 * Math.sin(a) ** 3, y: 58 - 3.1 * (13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a)) }; }), colour: colours[0], seen: 0 }]; e.move(g, { ...o, u: 0.9 }); }
}
for (const d of [...new Set(SCENES.map((s) => s.decade))]) {
  const g = Object.assign(document.createElement('optgroup'), { label: `${d}s` });
  g.append(...SCENES.filter((s) => s.decade === d).map((s) => new Option(s.label, s.id))); $('era').append(g);
}
const placeName = () => (state.place === 'scene' ? placeFor(state.scene) : state.place === 'own' ? null : state.place);
let placing = 0;
async function loadPlace() {
  const run = ++placing, name = placeName();
  try { const p = name && await getPlace(name, view.width, view.height); if (run === placing) { state.set = p; if (!stage) poster(); } } catch (e) { if (run === placing) hint(e.message); }
}
// Before the camera starts, the page shows the place you would step into.
const poster = () => { if (state.set) pen.drawImage(state.set.draw(view.width, view.height, 0), 0, 0); };
function setScene(scene, announce = true) {
  state.scene = scene; $('era').value = scene.id;
  const c = PLACE_COLOURS[placeFor(scene)], root = document.documentElement.style;
  ['--bg', '--panel', '--lamp'].forEach((n, i) => root.setProperty(n, c[i]));
  $('places').querySelector('label').style.backgroundImage = `url(${thumbUrl(placeFor(scene))})`;
  dressUp(); loadTitle(scene, scene.decade).then(() => { if (announce && state.scene === scene) state.title = { at: performance.now() / 1000, canvas: null }; });
  loadPlace();
}
$('era').onchange = () => setScene(SCENES.find((s) => s.id === $('era').value));
const nextDecade = () => { const list = [...new Set(SCENES.map((s) => s.decade))], d = list[(list.indexOf(state.scene.decade) + 1) % list.length]; setScene(SCENES.find((s) => s.decade === d)); };
const pickPlace = (v) => { state.place = v; loadPlace(); };
$('places').append(card('where', 'scene', 'Suits the scene', thumbUrl('disco'), true, pickPlace), card('where', 'own', 'Where I am', null, false, pickPlace), ...PLACE_NAMES.map((n) => card('where', n, PLACE_LABELS[n].replace(/^an? /, '').replace(/^./, (x) => x.toUpperCase()), thumbUrl(n), false, pickPlace)));
buildTabs($('tabs'), (id) => { state.tab = id; hint(); });
const shows = []; let saving = 0;
function setFx(change) {
  state.fx = { ...state.fx, ...change, ...FIXED }; shows.forEach((f) => f());
  for (const b of $('presets').children) b.setAttribute('aria-pressed', JSON.stringify({ ...usePreset(state.fx, b.textContent), ...FIXED }) === JSON.stringify(state.fx));
  clearTimeout(saving); saving = setTimeout(() => { try { localStorage.setItem('live-settings', JSON.stringify(state.fx)); } catch { /* private mode */ } }, 400);
}
for (const r of document.querySelectorAll('[data-group]')) shows.push(buildControls(r, r.dataset.group, () => state.fx, (id, v) => setFx({ [id]: v }), ['size', 'x', 'y', 'move', 'cutStyle']));
buildPresets($('presets'), Object.keys(PRESETS), (n) => setFx(usePreset(state.fx, n)));
// ---- Clothes of the time ----
const slots = buildWardrobe($('slots'), (change) => { state.wear = { ...state.wear, ...change }; dressUp(); try { localStorage.setItem('live-wear', JSON.stringify([state.wear])); } catch { /* private mode */ } });
let worn = [], light = null;
$('shuffle').onclick = () => { if (naked(state.wear)) state.wear = { ...PLAIN }; else state.mix++; dressUp(); };
// Works out what to put on, and fetches it. Until it is there, the old clothes stay on.
let fitting = 0;
async function dressUp() {
  const run = ++fitting, year = state.scene.decade, next = outfit(state.scene, year + 5, 0, state.wear, state.mix);
  slots({ scene: state.scene, year: year + 5, choice: state.wear, mix: state.mix });
  if (stage && next.length) try { await (stage.dresser ||= new Dresser(stage)).load(next.map((w) => w.id)); } catch (e) { if (run === fitting) hint(e.message); return; }
  if (run === fitting) worn = next;
}
// Puts them on whoever is in the picture that was just handed to the stage.
function putOn(picture) {
  if (!found.face || !worn.length || !stage.dresser) { light = null; return; }
  light = softly(light, lightOn(picture, found.face, picture.width, picture.height));
  stage.dress([{ points: found.face, show: 1, light, wear: worn }], found.hands);
}

setFx({}); setScene(state.scene, false);

// Each tip goes away after a few seconds, so it doesn't sit in front of anyone's hands.
let tip = '', tipAt = 0;
function hint(text) {
  const mode = MODES.find((m) => m[0] === state.mode), t = text ?? (alone && placeName() ? 'Step closer, so the camera can see you.' : found.hands.length >= mode[3] ? '' : mode[2]);
  if (t && t !== tip) { tip = t; tipAt = performance.now(); }
  $('hint').hidden = !t || !track || (!alone && performance.now() - tipAt > 6000); if ($('hint').textContent !== t) $('hint').textContent = t;
}

// ---- Starting ----
async function begin(open) {
  const buttons = $('gate').querySelectorAll('button, input'); buttons.forEach((b) => { b.disabled = true; });
  try {
    await open();
    say($('gateNote'), 'Getting the hand and face tracker. The first time is up to 45 MB, so Wi-Fi is best.');
    await video.play();
    const k = Math.min(1, 1280 / Math.max(video.videoWidth, video.videoHeight)), size = [video.videoWidth, video.videoHeight].map((n) => Math.round((n * k) / 2) * 2);
    for (const c of [cam, seen, view, layer]) [c.width, c.height] = size;
    stage ||= new Stage(canvas()); stage.size(...size); stage.keys = {}; await loadPlace(); poster(); dressUp();
    track ||= await startTracker(); fx.net = track.mesh;
    $('gate').hidden = true; $('photo').disabled = false; $('record').disabled = !window.MediaRecorder; $('flip').hidden = !video.srcObject; hint();
    if (!looping) { looping = true; watch(); requestAnimationFrame(show); }
  } catch (e) {
    const why = { NotAllowedError: 'The camera is blocked. Allow it for this site in your browser settings, then try again.', NotFoundError: 'No camera found. You can use a video instead.', NotReadableError: 'Another app is using the camera. Close it and try again.' }[e.name];
    $('gate').hidden = false; say($('gateNote'), why || e.message || "Couldn't start. Try again.", true);
  } finally { buttons.forEach((b) => { b.disabled = false; }); }
}
const useCamera = () => begin(async () => {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("This browser can't use the camera here. Open the page in Chrome or Safari.");
  video.srcObject?.getTracks().forEach((t) => t.stop());
  video.srcObject = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } });
  mirrored = facing === 'user';
  // Phones that can will keep the picture in focus.
  const lens = video.srcObject.getVideoTracks()[0]; if (lens.getCapabilities?.().focusMode?.includes('continuous')) lens.applyConstraints({ advanced: [{ focusMode: 'continuous' }] }).catch(() => {});
});
$('camera').onclick = useCamera;
$('flip').onclick = () => { if (recorder) return; facing = facing === 'user' ? 'environment' : 'user'; useCamera(); };
$('file').onchange = (e) => e.target.files[0] && begin(async () => {
  video.srcObject = null; video.src = URL.createObjectURL(e.target.files[0]); mirrored = false;
  await new Promise((ok, no) => { video.onloadeddata = ok; video.onerror = () => no(new Error("This browser can't play that video. Try another one.")); });
});

// ---- Watching: as often as the device can, separately from drawing ----
let looping = false, alone = false, metAt = 0;
const film = (c) => { const g = c.getContext('2d'); g.setTransform(mirrored ? -1 : 1, 0, 0, 1, mirrored ? c.width : 0, 0); g.drawImage(video, 0, 0, c.width, c.height); g.setTransform(1, 0, 0, 1, 0, 0); };
// The outline of everyone, with every tracked hand and face added, so the background can never cover those.
function trace({ mask, hands, face }) {
  if (outline.width !== mask.w || outline.height !== mask.h) { outline.width = mask.w; outline.height = mask.h; }
  const g = outline.getContext('2d'), pic = g.createImageData(mask.w, mask.h); let n = 0;
  for (let i = 0; i < mask.data.length; i++) { pic.data[i * 4] = 255; pic.data[i * 4 + 3] = mask.data[i]; if (mask.data[i] > 127) n++; }
  alone = n < mask.data.length * 0.014 && !hands.length && !face; if (!alone) metAt = performance.now();
  g.putImageData(pic, 0, 0); g.save(); g.scale(mask.w / cam.width, mask.h / cam.height); g.fillStyle = g.strokeStyle = '#f00';
  hands.forEach((h) => handShape(g, h));
  if (face) { g.beginPath(); OVAL.forEach((k) => g.lineTo(face[k].x, face[k].y)); g.closePath(); g.fill(); g.lineWidth = Math.abs(face[454].x - face[234].x) * 0.08; g.lineJoin = 'round'; g.stroke(); }
  g.restore();
}
const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
async function watch() {
  for (;;) {
    if (document.hidden || video.readyState < 2) { await new Promise((r) => setTimeout(r, 120)); continue; }
    film(cam);
    try { found = await track(cam, state.fx.face !== 'none' || state.fx.mouth !== 'none' || worn.length > 0 || !!placeName()); } catch (e) { console.warn(e); await new Promise((r) => setTimeout(r, 300)); continue; }
    shapes = found.hands.map(shapeOf); trace(found); fresh++;
    // Keep the very picture that was looked at, so outlines and people stay together.
    seen.getContext('2d').drawImage(cam, 0, 0); stage.picture(seen); putOn(seen); stage.people(outline, true, 0.1); seenAt = fresh;
    if (state.mode === 'trail') fx.remember(seen, outline, hues(performance.now() / 1000));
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
const hex = (h) => { const f = (n) => { const k = (n + h * 12) % 12; return Math.round(255 * (0.6 - 0.4 * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); }; return `#${f(0)}${f(8)}${f(4)}`; };
// The moving rainbow takes 30 steps, so the soft lights can be reused.
const hues = (now) => (state.fx.palette === 'rainbow' ? [0, 1, 2, 3, 4].map((i) => hex((Math.floor(now * 6 + i * 6) % 30) / 30)) : state.fx.palette === 'scene' ? [PLACE_COLOURS[placeFor(state.scene)][2], '#ffffff', PLACE_COLOURS[placeFor(state.scene)][2], '#ffe9c9', PLACE_COLOURS[placeFor(state.scene)][2]] : PALETTES[state.fx.palette]);
let before = 0, next = 0, usual = 0;
function show(ms) {
  requestAnimationFrame(show);
  if (!fresh || document.hidden || ms < next) return;
  const f = state.fx, now = ms / 1000, dt = Math.min(0.1, now - before); before = now;
  const W = view.width, H = view.height, u = Math.min(W, H) / 540, { beat, pulse } = musicNow(now), colours = hues(now), o = { u, dt, pulse, time: now, colours, amount: f.amount / 100, facePower: f.facePower / 100, mouth: f.mouth, fade: { slow: 10, fast: 2 }[f.fade] };
  // While the visitor picks clothes, a place or a look, the whole picture shows them, not only the window.
  const picking = ['clothes', 'place', 'look'].includes(state.tab) && found.hands.length < 2 && !recorder, today = state.mode === 'window' && !state.inside && !picking, used = today ? { ...f, beat: 'none', frame: 'none' } : player ? f : { ...f, beat: 'none' }; // the picture only jumps to music that is playing
  fx.set({ thickness: f.thick / 100, glowing: f.glow / 100 });
  if (state.set) stage.place(`${state.set.key}|${W}x${H}`, (b) => state.set.draw(W, H, b));
  if (used.frame !== 'none') stage.still('border', `${f.frame}${W}${H}${state.scene.decade}`, () => drawFrame(W, H, f.frame, state.scene.decade));
  // With nothing to cut out, the camera's newest picture is shown. Otherwise it is the one the outline belongs to.
  // If nobody can be made out for a moment, the camera is shown as it is: better the room than nobody at all.
  const lost = alone && performance.now() - metAt > 700, cut = found.mask && state.set && placeName() && !lost ? 1 : 0;
  // On a slow device that one is shown too, or everything drawn on a face or hand would trail behind it.
  const late = found.took > 90, newest = late ? seen : layer;
  if ((!cut || today) && !late) film(layer); else if (today) layer.getContext('2d').drawImage(seen, 0, 0, layer.width, layer.height);
  if (!cut) { stage.picture(newest); putOn(newest); seenAt = 0; } else if (!seenAt) { stage.picture(seen); putOn(seen); seenAt = fresh; }
  const cost = stage.timed(() => stage.draw({ frameSize: [W, H], box: { x: 0, y: 0, w: W, h: H }, cut, firm: 0.72 - 0.0055 * f.reach, sharp: f.sharp / 100, beat, pulse, fx: used, look: state.scene.look, border: used.frame !== 'none', time: now }));
  // Slow graphics get fewer pictures, which leaves time for following the hands. One slow picture must not hold up the next for long.
  next = cost > 12 ? ms + cost + Math.min(900, 2 * Math.min(cost, usual)) : 0; usual = cost;
  pen.setTransform(1, 0, 0, 1, 0, 0);
  if (today) {
    pen.drawImage(layer, 0, 0);
    if (found.hands.length === 2) {
      const p = windowOf(...found.hands), path = new Path2D(); p.forEach((q, i) => (i ? path.lineTo(q.x, q.y) : path.moveTo(q.x, q.y))); path.closePath();
      pen.save(); pen.clip(path); pen.drawImage(stage.canvas, 0, 0); pen.restore();
      fx.edge(pen, p, o);
    }
  } else pen.drawImage(stage.canvas, 0, 0);
  // Everything drawn on top moves with the picture under it.
  const m = motion(used, { time: now % 60, pulse, beat }); pen.save(); pen.translate(W / 2, H / 2); if (m.flip) pen.scale(-1, 1); pen.rotate(m.turn); pen.scale(m.zoom, m.zoom); pen.translate(-W / 2 - m.slide[0] * W, -H / 2 + m.slide[1] * H);
  if (state.mode === 'trail') fx.trail(pen, o);
  if (found.face) {
    // A hand in front of the face stays in front of what is drawn on it.
    const g = layer.getContext('2d'); g.clearRect(0, 0, W, H);
    if (['mesh', 'mirror', 'neon', 'glitter'].includes(f.face)) fx[f.face](g, found.face, o);
    if (f.face !== 'none') { g.save(); g.globalCompositeOperation = 'destination-out'; found.hands.forEach((h) => handShape(g, h)); g.restore(); pen.drawImage(layer, 0, 0); }
    fx.sing(found.face, o);
  }
  if (state.mode === 'strings') { if (found.hands.length === 2) fx.strings(pen, found.hands, o); else found.hands.forEach((h) => fx.web(pen, h, o)); }
  if (state.mode === 'ball') fx.ball(pen, found.hands, shapes, o);
  if (state.mode === 'touch') fx.touch(pen, found.hands, o, note);
  if (state.mode === 'scan') fx.scan(pen, found.hands, found.face, o);
  if (state.mode === 'sparks') fx.sparks(found.hands, shapes, o);
  if (state.mode === 'draw' && show.last !== fresh) fx.draw(found.hands, shapes, o);
  show.last = fresh;
  fx.move(pen, o); pen.restore();
  if (state.title) {
    const age = now - state.title.at, a = Math.min(1, age / 0.2, (2.2 - age) / 0.4);
    if (a <= 0 && age > 1) state.title = null;
    else if (a > 0) { state.title.canvas ||= drawTitle(W, H, { main: `${state.scene.decade}s`, small: state.scene.label, font: fontOf(state.scene) }); pen.globalAlpha = a; pen.drawImage(state.title.canvas, 0, 0); pen.globalAlpha = 1; }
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
let playing = 0;
async function playSong(get, name, credit) {
  const run = ++playing; audio(); player?.stop(); player = null; state.beats = null; state.track = credit || null; say($('songNote'), 'Listening for the beat');
  try {
    const sound = await ctx.decodeAudioData(await get());
    const off = new OfflineAudioContext(1, Math.floor(Math.min(600, sound.duration) * RATE), RATE), s = off.createBufferSource(); s.buffer = sound; s.connect(off.destination); s.start();
    const { bpm, beats } = findBeats((await off.startRendering()).getChannelData(0));
    if (run !== playing) return;
    player = ctx.createBufferSource(); player.buffer = sound; player.loop = true; player.connect(ctx.destination); player.connect(out); player.start(); startedAt = ctx.currentTime;
    Object.assign(state, { song: sound, beats, bpm }); say($('songNote'), `Playing ${name}, ${Math.round(bpm)} beats per minute.`);
  } catch (e) { if (run === playing) say($('songNote'), e.message?.startsWith("Couldn't") ? e.message : "Couldn't play that file. Try an MP3, M4A or WAV.", true); }
}
for (const d of [...new Set(TRACKS.map((t) => Math.floor(t.year / 10) * 10))]) { const g = Object.assign(document.createElement('optgroup'), { label: `${d}s` }); g.append(...TRACKS.filter((t) => Math.floor(t.year / 10) * 10 === d).map((t) => new Option(`${t.title}, ${t.kind.toLowerCase()}`, t.id))); $('track').append(g); }
$('track').onchange = () => {
  const t = TRACKS.find((x) => x.id === $('track').value);
  if (!t) { playing++; player?.stop(); player = null; state.beats = state.track = null; say($('songNote'), ''); return; }
  setScene(SCENES.find((s) => s.id === t.scene)); // the scene goes where the music is from
  playSong(async () => { const r = await fetch(trackUrl(t)).catch(() => null); if (!r?.ok) throw new Error("Couldn't load that track. Check your connection and try again."); return r.arrayBuffer(); }, `${t.title} by ${t.by}`, t);
};
$('song').onchange = (e) => { const file = e.target.files[0]; if (file) { $('track').value = ''; playSong(() => file.arrayBuffer(), file.name); } };
// The finger piano: a soft bell for each note.
function note(pitch) {
  const c = audio(), at = c.currentTime, g = c.createGain(); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.3, at + 0.008); g.gain.exponentialRampToValueAtTime(0.0008, at + 1.3); g.connect(c.destination); g.connect(out);
  for (const [k, v, type] of [[1, 1, 'triangle'], [2, 0.35, 'sine'], [3.01, 0.12, 'sine']]) { const s = c.createOscillator(), a = c.createGain(); s.type = type; s.frequency.value = pitch * k; a.gain.value = v; s.connect(a).connect(g); s.start(at); s.stop(at + 1.4); }
}

// ---- Recording ----
let recorder = null;
function toggleRecord() {
  if (recorder) { recorder.stop(); return; }
  const type = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4;codecs=avc1.42E01F,opus', 'video/mp4;codecs=avc1.42E01F', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm'].find((t) => MediaRecorder.isTypeSupported(t)), stream = view.captureStream(30);
  audio(); if (player || state.mode === 'touch') out.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
  const parts = [], began = performance.now();
  const r = recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 9e6 });
  const tick = setInterval(() => { const s = (performance.now() - began) / 1000; $('clock').textContent = `0:${String(Math.min(59, Math.floor(s))).padStart(2, '0')}`; if (s >= 60) r.stop(); }, 250);
  r.ondataavailable = (e) => e.data.size && parts.push(e.data);
  r.onstop = () => {
    clearInterval(tick); recorder = null; $('clock').hidden = true; $('record').textContent = 'Record'; $('record').classList.remove('on');
    const ext = type.includes('mp4') ? 'mp4' : 'webm', file = new File(parts, `groovewarp-live.${ext}`, { type: type.split(';')[0] });
    if ($('take').src) URL.revokeObjectURL($('take').src);
    $('take').src = $('save').href = URL.createObjectURL(file); $('save').download = file.name; $('done').showModal(); $('take').play().catch(() => {});
    const t = state.track; $('credit').hidden = !t; if (t) $('credit').textContent = `Music: ${t.title} by ${t.by}, ${LICENCES[t.licence]}.${t.licence === 'by' ? ' Copy this line into your post: the maker asks for credit.' : ''}`;
    $('share').hidden = !navigator.canShare?.({ files: [file] }); $('share').onclick = () => navigator.share({ files: [file] }).catch(() => {});
    $('edit').hidden = !window.caches || performance.now() - began < 3000; // the editor needs two seconds of picture
    $('edit').onclick = async () => { if (await hand(file)) location.href = './?take'; else $('edit').textContent = "Couldn't pass it on. Save it first, then add it."; };
  };
  r.start(500); $('clock').textContent = '0:00'; $('clock').hidden = false; $('record').textContent = 'Stop recording'; $('record').classList.add('on');
}
$('record').onclick = toggleRecord;
$('again').onclick = () => $('done').close();
$('done').onclose = () => $('take').pause();
$('photo').onclick = () => view.toBlob((b) => { const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(b), download: 'groovewarp-photo.jpg' }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }, 'image/jpeg', 0.94);

// Until this file has loaded, a tap would be lost.
$('camera').disabled = $('file').disabled = false;

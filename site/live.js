// The live camera: the same places and film looks as the videos, driven by hands and faces.
import { SCENES } from './lib/eras.js';
import { TRACKS, LICENCES, trackUrl } from './lib/music.js';
import { PRESETS, rgb, tidy, usePreset } from './lib/settings.js';
import { findBeats, RATE } from './lib/beats.js';
import { Doorway, Hold, Signs, WorldView, handShape, isHeart, middle, palmSize, windowOf } from './lib/hands.js';
import { Anchor, LINES, Motion, STILL, between, edges, go, undo } from './lib/room.js';
import { placeFor, getPlace, ownPlace, thumbUrl, PLACE_NAMES, PLACE_LABELS, PLACE_COLOURS } from './backdrops.js';
import { ITEMS, PLAIN, outfit, tidyWear } from './lib/wardrobe.js';
import { poseOf } from './lib/pose.js';
import { Bodies } from './lib/body.js';
import { Tailor } from './tailor.js';
import { buildControls, buildPresets, buildTabs, buildWardrobe, card, naked } from './controls.js';
import { Dresser, faceShape, lightOn, softly } from './dress.js';
import { Stage, motion } from './stage.js';
import { Effects, PALETTES, glowLine, light as glowAt } from './effects.js';
import { Powers } from './powers.js';
import { Flow } from './flow.js';
import { startRoom, startTracker } from './tracker.js';
import { Makeover } from './makeover.js';
import { drawTitle, drawFrame, loadTitle, fontOf } from './title.js';
import { hand } from './take.js';
import { hitPicker } from './hit-picker.js';
import { keepAwake } from './awake.js';

const $ = (id) => document.getElementById(id);
const canvas = (w = 2, h = 2) => Object.assign(document.createElement('canvas'), { width: w, height: h });
const MODES = [
  ['window', 'Time window', 'Make a frame with both hands: thumbs and first fingers. Pull it wide to step through, or tap the picture.', 2],
  ['world', 'Time world', 'The background changes to another time. Use two hands to pan, spread to zoom, and turn to tilt.', 0],
  ['web', 'Web shooter', 'Point your first and little finger, with the middle two folded, and a web shoots out. Open both hands for a net.', 1],
  ['fire', 'Fire hands', 'Make a fist to gather fire. Open your hand to throw it.', 1],
  ['bolt', 'Lightning', 'Spread your fingers. Make a fist to charge up, then open it to call the lightning down.', 1],
  ['magic', 'Music magic', 'Hold up an open hand. Make a fist and open it to send out a wave.', 1],
  ['hero', 'Transform', 'Clench a fist to change. Open a hand to change back.', 1],
  ['comic', 'Comic hero', 'Punch, or open a fist quickly.', 1],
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
const state = { mode: 'window', scene: SCENES.find((s) => s.id === 'disco-70s'), place: 'scene', set: null, track: null, song: null, hit: null, ear: null, bpm: 110, beats: null, title: null, wear: tidyWear(stored('live-wear'))[0], mix: 0, fx: { ...tidy(stored()), ...FIXED } };
const view = $('show'), pen = view.getContext('2d', { alpha: false }), cam = canvas(), seen = canvas(), outline = canvas(), layer = canvas(), video = Object.assign(document.createElement('video'), { muted: true, playsInline: true, loop: true });
let stage, track, mirrored = true, facing = 'user', found = { hands: [], face: null, mask: null }, shapes = [], fresh = 0, seenAt = 0;
let tracePic = null;
const signs = new Signs();
const fx = new Effects(), peace = new Hold(0.6), thumb = new Hold(0.8), door = new Doorway(), world = new WorldView(), powers = new Powers(), heart = new Hold(0.55), clench = new Hold(0.28), release = new Hold(0.28), wipe = new Hold(0.35);
const hero = { on: false, power: 0, at: [0.5, 0.35, 0.3, 0] };
let wide = 0, frame = null; // how far the window has opened, from 0 to 1, and its corners when the hands last held it
const say = (el, t, bad = false) => { el.textContent = t; el.classList.toggle('bad', bad); };

// ---- Choosing ----
$('modes').replaceChildren(...MODES.map(([id, name]) => {
  const l = card('mode', id, name, null, id === state.mode, () => { state.mode = id; document.body.dataset.mode = id; door.set(false, 0); wide = 0; world.reset(); frame = null; hero.on = false; clench.reset(); release.reset(); heart.reset(); wipe.reset(); fx.clear(); powers.clear(); shows.forEach((f) => f()); overButtons(); hint(); }), c = canvas(264, 148);
  l.className = ''; l.prepend(c); drawMode(c, id); return l;
}));
// A small picture of each effect, made with the effect itself and a drawn pair of hands.
function drawMode(c, id) {
  const e = new Effects(), g = c.getContext('2d'), colours = PALETTES.neon, o = { u: 0.42, time: 1.3, pulse: 0.5, dt: 0.4, colours, amount: 1, facePower: 1 };
  const hand = (x, y, m, open = 1) => { const h = [[0, 0]]; [[-0.55, -0.35, -0.3], [-0.3, -1, -0.12], [-0.05, -1.08, 0], [0.18, -1, 0.1], [0.4, -0.85, 0.22]].forEach(([a, b, lean]) => { for (let k = 0; k < 4; k++) h.push([a + lean * k * open, b - k * 0.3 * open]); }); return h.map(([a, b]) => ({ x: x + a * m * 26, y: y + b * 26 })); };
  const two = [hand(62, 128, -1), hand(202, 128, 1)], p = new Powers(), po = { u: 0.5, now: 1.3, dt: 0.06, W: 264, H: 148, colours, pulse: 0.5, amount: 1, find: (q) => q, stick: (q) => q, years: '1977' };
  g.fillStyle = '#0b0710'; g.fillRect(0, 0, c.width, c.height);
  if (id === 'world') { const i = new Image(); i.onload = () => { g.save(); g.translate(132, 74); g.rotate(-0.16); g.scale(1.3, 1.3); g.drawImage(i, -132, -74, 264, 148); g.restore(); g.shadowColor = colours[0]; g.shadowBlur = 10; g.strokeStyle = '#fff'; g.lineWidth = 4; g.lineCap = 'round'; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(132 + s * 34, 74); g.lineTo(132 + s * 92, 74); g.moveTo(132 + s * 76, 60); g.lineTo(132 + s * 92, 74); g.lineTo(132 + s * 76, 88); g.stroke(); } }; i.src = thumbUrl('disco'); }
  if (id === 'window') { const i = new Image(); i.onload = () => { const p = new Path2D('M62 26 L206 20 L200 96 L70 92 Z'); g.save(); g.clip(p); g.drawImage(i, 40, 8, 190, 107); g.restore(); g.shadowColor = colours[0]; g.shadowBlur = 16; g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke(p); }; i.src = thumbUrl('disco'); }
  if (id === 'ball') e.ball(g, [hand(34, 120, -1), hand(230, 120, 1)], ['open', 'open'], o);
  if (id === 'strings') e.strings(g, two, o);
  if (id === 'web') { p.splat(g, { x: 196, y: 46 }, 46, 3, 0.8, 1, 1); p.strand(g, { x: 26, y: 150 }, { x: 196, y: 46 }, 0.8, 8, 1.2); }
  if (id === 'fire') { const h = [hand(132, 140, 1, 0.2)]; g.fillStyle = '#3a130a'; g.beginPath(); g.arc(132, 108, 20, 0, 7); g.fill(); for (let k = 0; k < 9; k++) { g.fillStyle = 'rgba(11,7,16,.3)'; g.fillRect(0, 0, c.width, c.height); p.draw('fire', g, h, ['fist'], { ...po, u: 0.62 }); } }
  if (id === 'bolt') p.draw('bolt', g, two, ['open', 'open'], { ...po, u: 0.6 });
  if (id === 'magic') p.circle(g, hand(132, 106, 1).map((q) => ({ x: 132 + (q.x - 132) * 1.5, y: 74 + (q.y - 74) * 1.5 })), po);
  if (id === 'hero') { // someone with both fists up, made of glowing stones
    const body = new Path2D('M108 148 L104 104 L74 110 L58 84 L60 58 A13 13 0 1 1 84 58 L84 78 L106 74 L118 70 A22 25 0 1 1 146 70 L158 74 L180 78 L180 58 A13 13 0 1 1 204 58 L206 84 L190 110 L160 104 L156 148 Z');
    glowAt(g, 132, 80, 120, '#ff6a1f', 0.7); g.fillStyle = '#4a4340'; g.fill(body); g.save(); g.clip(body);
    const at = (i, j) => ({ x: i * 25 + (j % 2) * 12 + 8 * Math.sin(i * 5.1 + j * 2.3), y: j * 21 + 7 * Math.cos(i * 3.7 + j * 4.1) });
    for (let i = 0; i < 12; i++) for (let j = 0; j < 8; j++) { const a = at(i, j); g.fillStyle = ['#5d5550', '#423b38', '#6e655e'][(i * 7 + j * 3) % 3]; g.beginPath(); [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)].forEach((q) => g.lineTo(q.x, q.y)); g.fill(); for (const b of [at(i + 1, j), at(i, j + 1)]) glowLine(g, [a, b], '#ff7a1f', 0.45); }
    g.restore(); for (const x of [123, 141]) glowAt(g, x, 46, 8, '#ffd45e', 1);
  }
  if (id === 'comic') { // dots, speed lines and a word
    g.fillStyle = '#3fd8ff'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = 'rgba(18,18,60,.28)'; for (let i = 0; i < 34; i++) for (let j = 0; j < 20; j++) { g.beginPath(); g.arc(i * 8 + (j % 2) * 4, j * 8, 0.5 + j * 0.16, 0, 7); g.fill(); }
    g.fillStyle = 'rgba(255,255,255,.75)'; for (let i = 0; i < 16; i++) { const a = i * 0.393; g.beginPath(); g.moveTo(132 + Math.cos(a) * 70, 74 + Math.sin(a) * 52); g.lineTo(132 + Math.cos(a - 0.035) * 220, 74 + Math.sin(a - 0.035) * 220); g.lineTo(132 + Math.cos(a + 0.035) * 220, 74 + Math.sin(a + 0.035) * 220); g.fill(); }
    p.words = [{ at: 0.9, spot: { x: 132, y: 74 }, text: 'POW!', turn: -0.12, colour: '#ffe14d', size: 40 }]; p.draw('comic', g, [], [], { ...po, u: 0.7 });
  }
  if (id === 'touch') { const h = hand(132, 128, 1); h[4] = { ...h[8] }; e.touch(g, [h], o, () => {}); e.rings.forEach((r) => { r.age = 0.1; }); e.move(g, { ...o, dt: 0.05 }); }
  if (id === 'trail') [0, 1, 2, 3, 4].forEach((k) => { g.save(); g.globalCompositeOperation = 'screen'; g.globalAlpha = 0.3 + k * 0.17; g.strokeStyle = g.fillStyle = k === 4 ? '#fff' : colours[k]; g.lineWidth = 15; g.lineCap = g.lineJoin = 'round'; g.translate(70 + k * 30, 0); g.beginPath(); g.arc(0, 26, 13, 0, 7); g.fill(); g.stroke(new Path2D('M0 52 V84 M0 56 L-24 40 M0 56 L26 26 M0 84 L-15 124 M0 84 L17 124')); g.restore(); });
  if (id === 'scan') e.scan(g, two, null, { ...o, u: 0.7 });
  if (id === 'sparks') { e.was.set(0, 'fist'); e.sparks([hand(132, 112, 1)], ['open'], { ...o, dt: 0 }); for (let k = 0; k < 5; k++) { g.fillStyle = 'rgba(11,7,16,.35)'; g.fillRect(0, 0, c.width, c.height); e.move(g, { ...o, dt: 0.045 }); } }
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
  try { const p = name && await getPlace(name, view.width, view.height); if (run === placing) { state.set = p; if (!stage) poster(); } } catch (e) { if (run === placing) notice(e.message); }
}
// Before the camera starts, the page shows the place you would step into.
const poster = () => { if (state.set) pen.drawImage(state.set.draw(view.width, view.height, 0), 0, 0); };
let hits = null;
function setScene(scene, announce = true, hit = null) {
  state.hit = hit;
  state.scene = scene; $('era').value = scene.id;
  const c = PLACE_COLOURS[placeFor(scene)], root = document.documentElement.style;
  ['--bg', '--panel', '--lamp'].forEach((n, i) => root.setProperty(n, c[i]));
  $('places').querySelector('label').style.backgroundImage = `url(${thumbUrl(placeFor(scene))})`;
  dressUp(); loadTitle(scene, scene.decade).then(() => { if (announce && state.scene === scene) state.title = { at: performance.now() / 1000, canvas: null }; });
  if (!hit && hits) hits.turn(scene.decade + 5);
  loadPlace();
}
$('era').onchange = () => setScene(SCENES.find((s) => s.id === $('era').value));
const nextDecade = () => { const list = [...new Set(SCENES.map((s) => s.decade))], d = list[(list.indexOf(state.scene.decade) + 1) % list.length]; setScene(SCENES.find((s) => s.decade === d)); };
const pickPlace = (v) => { state.place = v; loadPlace(); };
$('places').append(card('where', 'scene', 'Suits the scene', thumbUrl('disco'), true, pickPlace), card('where', 'own', 'Where I am', null, false, pickPlace), ...PLACE_NAMES.map((n) => card('where', n, PLACE_LABELS[n].replace(/^an? /, '').replace(/^./, (x) => x.toUpperCase()), thumbUrl(n), false, pickPlace)));
// On a phone the controls lie under the picture. Opening a tab makes the picture smaller and keeps it in sight, so every change can be seen.
const phone = matchMedia('(max-width: 980px) and (min-height: 501px), (max-width: 560px)'); let tuned = 0;
new ResizeObserver(() => document.documentElement.style.setProperty('--screen', `${$('screen').offsetHeight}px`)).observe($('screen'));
buildTabs($('tabs'), (id, tapped) => {
  state.tab = id; hint(); if (!tapped || !phone.matches || !looping) return;
  tuned = performance.now(); document.body.classList.add('tuning'); requestAnimationFrame(() => scrollTo({ top: document.querySelector('.panel').getBoundingClientRect().top + scrollY - $('screen').offsetHeight }));
});
addEventListener('scroll', () => { if (scrollY < 4 && performance.now() - tuned > 800) document.body.classList.remove('tuning'); }, { passive: true });
const shows = []; let saving = 0;
function ensureRoom() {
  if (!track || state.fx.way !== 'mine' || room.asked) return;
  room.asked = true; startRoom().then((f) => { room.find = f; });
}
function setFx(change) {
  state.fx = { ...state.fx, ...change, ...FIXED }; shows.forEach((f) => f());
  ensureRoom();
  for (const b of $('presets').children) b.setAttribute('aria-pressed', JSON.stringify({ ...usePreset(state.fx, b.textContent), ...FIXED }) === JSON.stringify(state.fx));
  clearTimeout(saving); saving = setTimeout(() => { try { localStorage.setItem('live-settings', JSON.stringify(state.fx)); } catch { /* private mode */ } }, 400);
}
for (const r of document.querySelectorAll('[data-group]')) shows.push(buildControls(r, r.dataset.group, () => state.fx, (id, v) => setFx({ [id]: v }), ['size', 'x', 'y', 'move', 'cutStyle']));
buildPresets($('presets'), Object.keys(PRESETS), (n) => setFx(usePreset(state.fx, n)));
// ---- Clothes of the time ----
const slots = buildWardrobe($('slots'), (change) => { state.wear = { ...state.wear, ...change }; dressUp(); try { localStorage.setItem('live-wear', JSON.stringify([state.wear])); } catch { /* private mode */ } });
let worn = [], light = null;
const bodies = new Bodies(), isCloth = (w) => ITEMS[w.id].slot === 'body', seenLegs = { bare: 0, covered: 0 }; let legs = '', fitted = null;
$('shuffle').onclick = () => { if (naked(state.wear)) state.wear = { ...PLAIN }; else state.mix++; dressUp(); };
// Works out what to put on, and fetches it. Until it is there, the old clothes stay on.
let fitting = 0;
async function dressUp() {
  const run = ++fitting, year = state.scene.decade, next = outfit(state.scene, year + 5, 0, state.wear, state.mix, legs);
  slots({ scene: state.scene, year: year + 5, choice: state.wear, mix: state.mix });
  if (stage && next.length) try { await (stage.dresser ||= new Dresser(stage)).load(next.filter((w) => !isCloth(w)).map((w) => w.id)); if (next.some(isCloth)) stage.tailor ||= new Tailor(stage); } catch (e) { if (run === fitting) notice(e.message); return; }
  if (run === fitting) worn = next;
}
// Puts them on whoever is in the picture that was just handed to the stage.
function putOn(picture) {
  const { face, hands, mask } = found, cloth = stage.tailor && worn.find(isCloth), now = performance.now() / 1000;
  if ((state.mode === 'hero' && (hero.on || hero.power > 0)) || !worn.length || !stage.dresser || (!face && !bodies.known.length)) { light = null; return; }
  if (face) light = softly(light, lightOn(picture, face, picture.width, picture.height));
  // Clothes hang from where the neck is, which only has to be worked out once for each look.
  if (cloth && mask?.worn && fitted?.found !== found) {
    fitted = { found, list: bodies.see(face ? [{ who: 0, seen: true, pose: poseOf(faceShape(), face) }] : [], squared(mask), 256, [picture.width, picture.height], now, () => 1).filter((b) => b.who === 0) };
    const l = fitted.list[0]?.legs; if (l && seenLegs.bare + seenLegs.covered < 40) { seenLegs[l]++; const sure = seenLegs.bare * 2 > seenLegs.covered ? 'bare' : 'covered'; if (sure !== legs && seenLegs.bare + seenLegs.covered > 7) { legs = sure; dressUp(); } }
  }
  stage.dress(face ? [{ points: face, show: 1, light, wear: worn.filter((w) => !isCloth(w)) }] : [], hands, cloth && fitted ? fitted.list.map((b) => ({ ...b, level: light?.level ?? 0.9, cloth, tie: !worn.some((w) => ITEMS[w.id].slot === 'neck') })) : [], now);
}
// The outlines in a square, which is how the bodies are followed.
function squared({ w, h, data, worn: cloth }) { const n = 256, person = new Uint8Array(n * n), on = new Uint8Array(n * n); for (let y = 0; y < n; y++) { const row = Math.floor(((y + 0.5) / n) * h) * w; for (let x = 0; x < n; x++) { const i = row + Math.floor(((x + 0.5) / n) * w); person[y * n + x] = data[i]; on[y * n + x] = cloth[i]; } } return { person, worn: on }; }

setFx({}); setScene(state.scene, false);

// Each tip goes away after a few seconds, so it doesn't sit in front of anyone's hands.
let tip = '', tipAt = 0, told = '', toldTill = 0;
// Something that went wrong stays long enough to be read, whatever the hands do meanwhile.
function notice(text, seconds = 6) { told = text; toldTill = performance.now() + seconds * 1000; hint(); }
function hint(text) {
  if (!looping) { $('hint').hidden = true; return; } // nothing may lie over the button that starts it
  if (told && performance.now() < toldTill) { $('hint').hidden = false; if ($('hint').textContent !== told) $('hint').textContent = told; return; } told = '';
  if (!track) { $('hint').hidden = false; const t = trouble || (loaded < 1 ? `Getting the hand tracker: ${Math.round(loaded * 100)}%` : 'Starting the hand tracker'); if ($('hint').textContent !== t) $('hint').textContent = t; return; }
  const mode = MODES.find((m) => m[0] === state.mode), t = text ?? (alone && placeName() ? 'Step closer, so the camera can see you.' : found.hands.length >= mode[3] ? '' : mode[2]);
  if (t && t !== tip) { tip = t; tipAt = performance.now(); }
  $('hint').hidden = !t || !track || (!alone && performance.now() - tipAt > 6000); if ($('hint').textContent !== t) $('hint').textContent = t;
}

// ---- Starting ----
let videoUrl = null, starting = 0, loaded = 0, getting = null, trouble = '';
// The tracker is fetched as soon as the page is open, so it is often there before anyone has said yes to the camera.
// On a connection where every megabyte counts it waits for the button.
const getTracker = () => (getting ||= startTracker((k) => { loaded = k; hint(); }).then((t) => {
  track = t; trouble = ''; fx.net = t.mesh; overButtons(); hint();
  ensureRoom(); t.grow(); return t;
}).catch((e) => { getting = null; throw e; }));
if (!navigator.connection?.saveData && navigator.connection?.type !== 'cellular') setTimeout(() => getTracker().catch(() => {}), 200);
// While the camera is on it keeps trying, so a moment without internet doesn't cost the hands for good.
let trying = 0;
const needTracker = () => { clearTimeout(trying); getTracker().catch((e) => { trouble = e.message; hint(); trying = setTimeout(() => { if (looping && !track) needTracker(); }, 6000); }); };
addEventListener('online', () => { if (looping && !track) needTracker(); });
function syncSize() {
  if (recorder || !video.videoWidth || !video.videoHeight) return false;
  const k = Math.min(1, 1280 / Math.max(video.videoWidth, video.videoHeight)), size = [video.videoWidth, video.videoHeight].map((n) => Math.max(2, Math.round((n * k) / 2) * 2));
  if (cam.width === size[0] && cam.height === size[1] && stage?.canvas.width === size[0] && stage?.canvas.height === size[1]) return false;
  for (const c of [cam, seen, view, layer]) [c.width, c.height] = size;
  stage ||= new Stage(canvas()); stage.size(...size); stage.keys = {};
  found = { hands: [], face: null, mask: null }; shapes = []; fresh = seenAt = 0;
  return true;
}
video.addEventListener('resize', () => { if (looping && syncSize()) newRoom(); });
// Stops the camera or the video, and goes back to the start, where either can be picked.
function letGo() { video.srcObject?.getTracks().forEach((t) => t.stop()); video.srcObject = null; video.pause(); video.removeAttribute('src'); if (videoUrl) { URL.revokeObjectURL(videoUrl); videoUrl = null; } }
function turnOff(why = '') {
  starting++; if (recorder) toggleRecord(); letGo(); looping = false; awake.free(); told = ''; if (document.body.classList.contains('full')) fill(false); document.body.classList.remove('tuning');
  for (const b of [...$('gate').querySelectorAll('button, input'), $('flip')]) b.disabled = false;
  $('photo').disabled = $('record').disabled = true; $('flip').hidden = $('off').hidden = true; $('gate').hidden = false; say($('gateNote'), why, !!why); overButtons(); hint(); poster();
}
$('off').onclick = () => turnOff();
let running = false; const awake = keepAwake();
async function begin(open) {
  const run = ++starting, buttons = [...$('gate').querySelectorAll('button, input'), $('flip')]; buttons.forEach((b) => { b.disabled = true; });
  try {
    await open();
    if (run !== starting) { if (!looping) letGo(); return; } // turned off before it had begun
    await video.play();
    if (!video.videoWidth || !video.videoHeight) await new Promise((ok, no) => {
      const t = setTimeout(() => { video.removeEventListener('loadedmetadata', done); no(new Error('Camera took too long to start. Try again.')); }, 10000);
      const done = () => { clearTimeout(t); ok(); };
      video.addEventListener('loadedmetadata', done, { once: true });
    });
    if (run !== starting) return;
    found = { hands: [], face: null, mask: null }; shapes = [];
    syncSize();
    loadPlace(); dressUp(); newRoom(); fresh = seenAt = 0; say($('gateNote'), '');
    // The camera shows right away. The hands join as soon as their tracker is there.
    needTracker(); awake.hold();
    let multiCam = !!video.srcObject;
    if (multiCam && navigator.mediaDevices?.enumerateDevices) {
      try { const cams = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput'); if (cams.length === 1) multiCam = false; } catch { /* keep flip visible */ }
    }
    $('gate').hidden = true; $('off').hidden = false; $('off').textContent = video.srcObject ? 'Turn off' : 'Close'; $('photo').disabled = false; $('record').disabled = !window.MediaRecorder; $('flip').hidden = !multiCam; looping = true; overButtons(); hint(); if (!running) { running = true; watch(); requestAnimationFrame(show); }
  } catch (e) {
    if (run !== starting) return;
    const why = { NotAllowedError: 'The camera is blocked. Allow it for this site in your browser settings, then try again.', NotFoundError: 'No camera found. You can use a video instead.', NotReadableError: 'Another app is using the camera. Close it and try again.' }[e.name];
    turnOff(why || e.message || "Couldn't start. Try again.");
  } finally { if (run === starting) buttons.forEach((b) => { b.disabled = false; }); }
}
const useCamera = (want = facing) => begin(async () => {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("This browser can't use the camera here. Open the page in Chrome or Safari.");
  const old = video.srcObject; video.srcObject = null; old?.getTracks().forEach((t) => t.stop());
  const ask = (mode) => navigator.mediaDevices.getUserMedia({ audio: false, video: mode ? { facingMode: mode, width: { ideal: 1280 }, height: { ideal: 720 }, frameRate: { ideal: 30 } } : true });
  let stream, next = want;
  try {
    stream = await ask(want);
  } catch (e) {
    if (want !== facing && (e.name === 'OverconstrainedError' || e.name === 'NotFoundError')) { next = facing; stream = await ask(facing); }
    else if (e.name === 'OverconstrainedError') stream = await ask(null);
    else throw e;
  }
  if (videoUrl) { URL.revokeObjectURL(videoUrl); videoUrl = null; }
  video.removeAttribute('src');
  video.srcObject = stream;
  const lens = stream.getVideoTracks()[0];
  const actualMode = lens?.getSettings?.().facingMode;
  facing = actualMode || next; mirrored = facing !== 'environment';
  const caps = lens?.getCapabilities?.();
  if (caps) {
    const adv = {};
    if (caps.focusMode?.includes('continuous')) adv.focusMode = 'continuous';
    if (caps.exposureMode?.includes('continuous')) adv.exposureMode = 'continuous';
    if (caps.whiteBalanceMode?.includes('continuous')) adv.whiteBalanceMode = 'continuous';
    if (Object.keys(adv).length) lens.applyConstraints({ advanced: [adv] }).catch(() => {});
  }
  lens?.addEventListener('mute', () => { if (video.srcObject === stream) notice('The camera is paused. Another app may be using it.', 1e6); });
  lens?.addEventListener('unmute', () => { if (video.srcObject === stream) notice('', 0); });
  lens?.addEventListener('ended', () => { if (video.srcObject === stream) turnOff('The camera stopped. Start it again when it is free.'); }, { once: true });
});
$('camera').onclick = () => useCamera(facing);
$('flip').onclick = () => { if (recorder) return; useCamera(facing === 'user' ? 'environment' : 'user'); };
$('file').onchange = (e) => {
  const file = e.target.files[0]; e.target.value = '';
  if (file) begin(async () => {
    video.srcObject?.getTracks().forEach((t) => t.stop());
    video.srcObject = null;
    if (videoUrl) URL.revokeObjectURL(videoUrl);
    videoUrl = URL.createObjectURL(file);
    mirrored = false;
    const play = () => new Promise((ok, no) => {
      const done = () => { video.removeEventListener('loadeddata', done); video.removeEventListener('error', fail); ok(); };
      const fail = () => { video.removeEventListener('loadeddata', done); video.removeEventListener('error', fail); no(new Error("This browser can't play that video. Try another one.")); };
      video.addEventListener('loadeddata', done); video.addEventListener('error', fail); video.src = videoUrl;
    });
    // Some browsers can't play what iPhones film, so that is converted first, as it is for videos.
    try { await play(); } catch { say($('gateNote'), 'This kind of video has to be converted first. That can take a few minutes.'); const { convert } = await import('./convert.js'), made = await convert(file, 'video'); URL.revokeObjectURL(videoUrl); videoUrl = URL.createObjectURL(made); await play(); }
  });
};

// ---- The visitor's own room ----
const room = { find: null, busy: false, last: -9e9, took: 0, run: 0, at: STILL, motion: new Motion(), anchor: new Anchor() }, tiny = canvas(), look = canvas();
// A new camera or video is a new room.
function newRoom() { room.run++; room.motion = new Motion(); room.anchor = new Anchor(); room.at = STILL; room.last = -9e9; if (stage?.makeover) stage.makeover.known = 0; bodies.cut(); fitted = null; seenLegs.bare = seenLegs.covered = 0; }
// How the camera has moved since the last picture. People move by themselves, so the parts with people in them don't count.
function followRoom() {
  const k = 128 / Math.max(cam.width, cam.height), w = Math.round((cam.width * k) / 4) * 4, h = Math.round((cam.height * k) / 4) * 4; if (tiny.width !== w || tiny.height !== h) { tiny.width = w; tiny.height = h; }
  const g = tiny.getContext('2d', { willReadFrequently: true }); g.drawImage(cam, 0, 0, w, h); const d = g.getImageData(0, 0, w, h).data, grey = room.grey?.length === w * h ? room.grey : (room.grey = new Float32Array(w * h)); for (let i = 0; i < grey.length; i++) grey[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11;
  const m = found.mask;
  room.motion.see(grey, w, h, (x, y) => [[0, 0], [0.03, 0], [-0.03, 0], [0, 0.04], [0, -0.04]].some(([a, b]) => m.data[Math.min(m.h - 1, Math.max(0, Math.floor((y + b) * m.h))) * m.w + Math.min(m.w - 1, Math.max(0, Math.floor((x + a) * m.w)))] > 90));
}
// Looks at what is wall, floor and furniture, beside everything else. A still camera needs that less often.
function learnRoom() {
  const now = performance.now(), gap = Math.max(260, room.took * 3) * (Math.hypot(room.motion.moved[2], room.motion.moved[3]) < 0.004 && stage.makeover?.known === 1 ? 3 : 1);
  if (!room.find || room.busy || now - room.last < gap || !placeName() || state.fx.way !== 'mine') return;
  const k = 640 / Math.max(seen.width, seen.height), w = Math.round(seen.width * k), h = Math.round(seen.height * k); if (look.width !== w || look.height !== h) { look.width = w; look.height = h; }
  look.getContext('2d').drawImage(seen, 0, 0, w, h); room.busy = true; const at = room.motion.at, run = room.run, W = view.width, H = view.height;
  room.find(look).then((map) => {
    room.took = map.took; if (run !== room.run || W !== view.width || H !== view.height) return;
    stage.makeover ||= new Makeover(stage); stage.makeover.learn(map, look, between(at, room.at, W / H), 0.45, W, H); room.at = at; room.anchor.see(edges(map), at, W / H);
  }).catch((e) => console.warn(e)).finally(() => { room.busy = false; room.last = performance.now(); });
}
// How the place lies over the room in the picture that is shown now.
function roomNow(dt, now) {
  const name = placeName(), aspect = view.width / view.height, whole = state.fx.way !== 'mine', at = room.motion.at, c = PLACE_COLOURS[name]; stage.makeover ||= new Makeover(stage);
  return whole ? { whole, to: between(at, STILL, aspect), map: between(STILL, STILL, aspect), lines: LINES[name], lamp: rgb(c[2]), deep: rgb(c[0]) }
    : { to: room.anchor.lay(LINES[name], at, aspect, dt), map: between(at, room.at, aspect), lines: LINES[name], lamp: rgb(c[2]), deep: rgb(c[0]), amount: state.fx.change / 100, dt, time: now };
}

// ---- Watching: as often as the device can, separately from drawing ----
let looping = false, alone = false, metAt = 0;
const film = (c) => {
  const g = c.getContext('2d'), vw = video.videoWidth || c.width, vh = video.videoHeight || c.height;
  const k = Math.min(vw / c.width, vh / c.height), sw = c.width * k, sh = c.height * k;
  g.setTransform(mirrored ? -1 : 1, 0, 0, 1, mirrored ? c.width : 0, 0);
  g.drawImage(video, (vw - sw) / 2, (vh - sh) / 2, sw, sh, 0, 0, c.width, c.height);
  g.setTransform(1, 0, 0, 1, 0, 0);
};
// The outline of everyone, with every tracked hand and face added, so the background can never cover those.
function trace({ mask, hands, face }) {
  if (outline.width !== mask.w || outline.height !== mask.h) { outline.width = mask.w; outline.height = mask.h; tracePic = null; }
  const g = outline.getContext('2d'), pic = tracePic ||= g.createImageData(mask.w, mask.h); let n = 0;
  for (let i = 0; i < mask.data.length; i++) { pic.data[i * 4] = 255; pic.data[i * 4 + 1] = mask.worn[i] ? 255 : 0; pic.data[i * 4 + 3] = mask.data[i]; if (mask.data[i] > 127) n++; }
  alone = n < mask.data.length * 0.014 && !hands.length && !face; if (!alone) metAt = performance.now();
  g.putImageData(pic, 0, 0); g.save(); g.scale(mask.w / cam.width, mask.h / cam.height); g.fillStyle = g.strokeStyle = '#f00';
  hands.forEach((h) => handShape(g, h));
  if (face) { g.beginPath(); OVAL.forEach((k) => g.lineTo(face[k].x, face[k].y)); g.closePath(); g.fill(); g.lineWidth = Math.abs(face[454].x - face[234].x) * 0.08; g.lineJoin = 'round'; g.stroke(); }
  g.restore();
}
const OVAL = [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109];
async function watch() {
  // New pictures are counted all the time, so one that came while the last was being looked at is taken at once.
  let count = 0, counted = -1, lastTime = -1, misses = 0, wakeUp = null; const live = !!video.requestVideoFrameCallback;
  const tick = () => { count++; wakeUp?.(); video.requestVideoFrameCallback(tick); }; if (live) video.requestVideoFrameCallback(tick);
  for (;;) {
    if (!looping || !track || document.hidden || video.readyState < 2 || !video.videoWidth || !video.videoHeight || video.srcObject?.getVideoTracks?.()[0]?.muted) { await new Promise((r) => setTimeout(r, 120)); continue; }
    if (syncSize()) newRoom();
    // The same picture twice only costs time. A camera that stops telling about new ones is still looked at now and then.
    if (live && count === counted) { await new Promise((ok) => { const t = setTimeout(ok, 150); wakeUp = () => { clearTimeout(t); ok(); }; }); wakeUp = null; if (count === counted && !video.srcObject) continue; }
    if (!live && !video.srcObject && video.currentTime === lastTime) { await new Promise((ok) => requestAnimationFrame(ok)); continue; }
    counted = count;
    lastTime = video.currentTime;
    film(cam);
    try {
      found = await track(cam, state.fx.face !== 'none' || worn.length > 0 || state.mode === 'hero' || state.mode === 'scan' ? 'always' : state.fx.mouth !== 'none' || !!placeName());
      misses = 0;
    } catch (e) {
      console.warn(e);
      if (++misses >= 2) { misses = 0; track?.close?.(); track = null; getting = null; needTracker(); }
      await new Promise((r) => setTimeout(r, 300)); continue;
    }
    if (!looping) continue;
    try {
    shapes = signs.see(found.hands, performance.now() / 1000); trace(found); fresh++; followRoom(); { const t = performance.now(); if (lookedAt) paced += (1000 / Math.max(1, t - lookedAt) - paced) * 0.12; lookedAt = t; }
    // Keep the very picture that was looked at, so outlines and people stay together.
    seen.getContext('2d').drawImage(cam, 0, 0); stage.picture(seen); stage.people(outline, true, 0.1); putOn(seen); seenAt = fresh;
    learnRoom();
    if (state.mode === 'trail') fx.remember(seen, outline, hues(performance.now() / 1000));
    act(performance.now() / 1000); hint();
    } catch (e) { console.warn(e); } // one picture that goes wrong must not end the following for good
    await new Promise((r) => setTimeout(r));
  }
}
// What the camera sees, in plain words, with what to do about it.
let paced = 0, lookedAt = 0;
function check() {
  if (!$('checking').open || !track) return; const n = found.hands.length, size = n ? Math.max(...found.hands.map(palmSize)) / Math.min(cam.width, cam.height) : 0, pace = Math.round(paced);
  const lines = [
    ['Hands', !n ? 'None yet. Hold them up with your palms to the camera.' : size < 0.05 ? `${n} found, but small. Come a little closer.` : `${n} found`],
    ['Face', found.face ? 'Found' : 'None yet. Face the camera.'],
    ['Light', ['Good', 'A bit dark. A lamp in front of you helps.', 'Dark. Put a lamp in front of you, not behind you.'][found.dark || 0]],
    ['Speed', pace >= 15 ? `Good: ${pace} looks a second` : `${pace} looks a second, so move slowly. Closing other tabs or plugging in the charger helps.`],
    ['Your room', state.fx.way !== 'mine' ? 'Not used' : !room.find ? 'This device can\u2019t tell walls from furniture' : room.took ? 'Walls, floor and furniture found' : 'Still looking'],
  ];
  $('check').replaceChildren(...lines.flatMap(([a, b]) => [Object.assign(document.createElement('dt'), { textContent: a }), Object.assign(document.createElement('dd'), { textContent: b })]));
}
setInterval(check, 700); $('checking').addEventListener('toggle', check);
function act(now) {
  const n = found.hands.length, steering = state.mode === 'world' && n === 2;
  const globalSafe = !steering && !['draw', 'touch', 'web', 'fire', 'bolt', 'magic', 'comic', 'hero'].includes(state.mode);
  if (state.mode === 'window' && door.see(found.hands, view.width, view.height, now)) stepped(now);
  if (globalSafe && peace.see(shapes.includes('peace'), now)) nextDecade();
  if (!steering && state.mode !== 'draw' && state.mode !== 'touch' && thumb.see(shapes.includes('thumb'), now) && !$('record').disabled && !$('done').open) toggleRecord();
  if (state.mode === 'hero') {
    if (clench.see(shapes.includes('fist'), now) && !hero.on) { hero.on = true; seenAt = 0; overButtons(); }
    if (release.see(shapes.includes('open') && !shapes.includes('fist'), now) && hero.on) { hero.on = false; seenAt = 0; overButtons(); }
  }
  // Two hands making a heart send hearts up, unless turned off in Hands settings or steering Time world.
  if (state.fx.hearts === 'off' || steering) heart.reset();
  else if (heart.see(n === 2 && isHeart(...found.hands), now)) hearts();
  powers.see(state.mode, found.hands, shapes, { u: Math.min(view.width, view.height) / 540, now, W: view.width, H: view.height, colours: hues(now), stick });
}
// Through the window, or back. The hands, a tap on the picture and the button all do the same.
function stepped(now) { if (door.open) state.title = { at: now }; overButtons(); }
function step() {
  if (!track || !looping) return; const now = performance.now() / 1000;
  if (state.mode === 'window') { door.set(!door.open, now); stepped(now); }
  if (state.mode === 'world') { world.reset(); frame = null; }
  if (state.mode === 'hero') { hero.on = !hero.on; seenAt = 0; overButtons(); }
}
function hearts() {
  const p = middle(...found.hands.flatMap((h) => [h[4], h[8]])), u = Math.min(view.width, view.height) / 540;
  for (let k = 0; k < 26; k++) { const a = Math.random() * 6.283, v = (60 + Math.random() * 260) * u; fx.spark(p.x, p.y, Math.cos(a) * v, Math.sin(a) * v - 130 * u, ['#ff4f6d', '#ff8fb0', '#ffffff', '#ff2e63'][k % 4], 1.6 + Math.random(), 1 + Math.random() * 1.6, 'heart', '\u2665\uFE0E'); }
}
// What is thrown at the room stays on the same spot of it when the camera moves.
const stick = (p) => go(room.motion.at, [p.x / view.height - view.width / view.height / 2, p.y / view.height - 0.5]);
const findSpot = (w) => { const [x, y] = go(undo(room.motion.at), w); return { x: (x + view.width / view.height / 2) * view.height, y: (y + 0.5) * view.height }; };
// What someone turns into in each place, unless they picked something.
const KINDS = { rock: 1, ice: 2, gold: 3, light: 4, stars: 5, suit: 6 }, SUITS = { neon: 4, warehouse: 4, parking: 4, arena: 4, studio: 2, bedroom: 5, rooftop: 5, garden: 5, festival: 5, beach: 5, ballroom: 3, theatre: 3, concerthall: 3, palace: 3, disco: 3, church: 3 };
function heroNow(dt) {
  hero.power = Math.min(1, Math.max(0, hero.power + (hero.on ? dt : -dt) / 1.1)); const f = found.face, W = view.width, H = view.height;
  if (f) { const at = [f[1].x / W, f[1].y / H, Math.max(0.18, Math.hypot(f[10].x - f[152].x, f[10].y - f[152].y) / H), Math.atan2(f[454].y - f[234].y, f[454].x - f[234].x)]; if (Math.abs(at[3]) > 1.6) at[3] -= Math.sign(at[3]) * Math.PI; hero.at = at; }
  hero.kind = KINDS[state.fx.hero] || SUITS[placeName()] || 1; return state.mode === 'hero' && hero.power > 0 ? { power: hero.power, at: hero.at, kind: hero.kind } : null;
}
function overButtons() {
  $('step').hidden = !['window', 'world', 'hero'].includes(state.mode) || !track || !looping; $('step').textContent = state.mode === 'hero' ? (hero.on ? 'Change back' : 'Transform') : state.mode === 'world' ? 'Reset view' : door.open ? 'Back to today' : 'Step through'; $('full').hidden = !looping; }
$('step').onclick = step;
view.onclick = () => { if (wokeAt && performance.now() - wokeAt < 400) return; if (state.mode !== 'world') step(); };
let drag = null;
// One finger or the mouse moves the world. Two fingers also zoom and turn it.
const fingers = new Map(), grip = () => { const p = [...fingers.values()], q = p[1] || p[0]; return { x: (p[0].x + q.x) / 2, y: (p[0].y + q.y) / 2, far: p[1] ? Math.hypot(q.x - p[0].x, q.y - p[0].y) : 0, turn: p[1] ? Math.atan2(q.y - p[0].y, q.x - p[0].x) : 0 }; };
view.addEventListener('pointerdown', (e) => { if (state.mode !== 'world' || !looping || fingers.size > 1) return; fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); drag = grip(); view.setPointerCapture?.(e.pointerId); });
view.addEventListener('pointermove', (e) => {
  if (!drag || !fingers.has(e.pointerId)) return; fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); const r = view.getBoundingClientRect(), g = grip(), t = g.turn - drag.turn;
  if (r.width && r.height) world.nudge((g.x - drag.x) / r.width, (g.y - drag.y) / r.height, g.far > 20 && drag.far > 20 ? g.far / drag.far : 1, Math.atan2(Math.sin(t), Math.cos(t)), null, r.width / r.height); drag = g;
});
for (const n of ['pointerup', 'pointercancel']) view.addEventListener(n, (e) => { if (fingers.delete(e.pointerId)) drag = fingers.size ? grip() : null; });
view.addEventListener('wheel', (e) => { if (state.mode !== 'world' || !looping) return; e.preventDefault(); world.nudge(0, 0, Math.exp(-e.deltaY * 0.0015)); }, { passive: false });
// The picture on the whole screen. iPhones can't do that for a page, so there it fills the browser window.
function fill(on) {
  document.body.classList.toggle('full', on); $('full').textContent = on ? 'Smaller' : 'Full screen'; wake();
  const d = document, el = d.documentElement; if (on) (el.requestFullscreen || el.webkitRequestFullscreen)?.call(el)?.catch?.(() => {}); else if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen)?.call(d)?.catch?.(() => {});
}
$('full').onclick = () => fill(!document.body.classList.contains('full'));
for (const n of ['fullscreenchange', 'webkitfullscreenchange']) document.addEventListener(n, () => {
  // Going full screen takes the browser a moment. Whoever changed their mind in between is brought back.
  const on = !!(document.fullscreenElement || document.webkitFullscreenElement); if (!on || !document.body.classList.contains('full')) fill(false);
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && document.body.classList.contains('full')) fill(false);
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || $('done').open || e.target.closest?.('input, select, textarea')) return;
  if (e.key === 'f' && track) $('full').click();
  else if (e.key === 'r' && !$('record').disabled) $('record').click();
  else if (e.key === 'p' && !$('photo').disabled) $('photo').click();
  else if (e.key === ' ' && !e.target.closest?.('button, a, summary') && !$('step').hidden) { e.preventDefault(); $('step').click(); }
});
// On the whole screen the buttons go away when nobody touches anything.
let resting = 0, wokeAt = 0; const wake = () => { if (document.body.classList.contains('rest')) wokeAt = performance.now(); document.body.classList.remove('rest'); clearTimeout(resting); resting = setTimeout(() => document.body.classList.add('rest'), 4000); };
for (const n of ['pointermove', 'pointerdown', 'keydown']) document.addEventListener(n, wake, { passive: true });

// ---- Drawing ----
const hex = (h) => { const f = (n) => { const k = (n + h * 12) % 12; return Math.round(255 * (0.6 - 0.4 * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0'); }; return `#${f(0)}${f(8)}${f(4)}`; };
// The moving rainbow takes 30 steps, so the soft lights can be reused.
const hues = (now) => (state.fx.palette === 'rainbow' ? [0, 1, 2, 3, 4].map((i) => hex((Math.floor(now * 6 + i * 6) % 30) / 30)) : state.fx.palette === 'scene' ? [PLACE_COLOURS[placeFor(state.scene)][2], '#ffffff', PLACE_COLOURS[placeFor(state.scene)][2], '#ffe9c9', PLACE_COLOURS[placeFor(state.scene)][2]] : PALETTES[state.fx.palette]);
let before = 0, next = 0, usual = 0, flowing, flowingLoading = false; const lit = canvas();
// Fire and lightning light up the people near them: their light falls only where the outline says somebody is.
function shine(lights, W, H) {
  if (!lights.length || !found.mask) return; const w = 256, h = Math.round((w * H) / W), g = lit.getContext('2d'); if (lit.width !== w || lit.height !== h) { lit.width = w; lit.height = h; }
  g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, w, h); g.globalCompositeOperation = 'lighter';
  for (const l of lights) { const x = (l.x / W) * w, y = (l.y / H) * h, r = Math.max(1, (l.r / W) * w), f = g.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, l.colour); f.addColorStop(0.35, `${l.colour}88`); f.addColorStop(1, `${l.colour}00`); g.globalAlpha = Math.min(1, l.power * 0.75); g.fillStyle = f; g.fillRect(0, 0, w, h); }
  g.globalAlpha = 1; g.globalCompositeOperation = 'destination-in'; g.drawImage(outline, 0, 0, w, h);
  pen.save(); pen.globalCompositeOperation = 'color-dodge'; pen.globalAlpha = 0.14; pen.drawImage(lit, 0, 0, W, H); pen.globalCompositeOperation = 'soft-light'; pen.globalAlpha = 0.6; pen.drawImage(lit, 0, 0, W, H); pen.restore();
}
// Phones take the graphics away after switching apps. Everything that was made with them is made again.
let retry = 0;
function revive(ms) { if (ms < retry) return; retry = ms + 1000; try { const s = new Stage(canvas()); s.size(view.width, view.height); stage = s; if (found.mask) stage.people(outline, true, 0.1); newRoom(); dressUp(); seenAt = 0; } catch { /* not yet */ } }
function show(ms) {
  requestAnimationFrame(show);
  if (!looping || document.hidden || ms < next) return;
  if (stage.lost) { revive(ms); film(view); return; } // the plain camera, until the graphics are back
  if (!fresh) { if (video.readyState > 1) { film(view); } return; } // until the tracker has had its first look
  const f = state.fx, now = ms / 1000, dt = Math.min(0.1, now - before); before = now;
  const W = view.width, H = view.height, u = Math.min(W, H) / 540, { beat, pulse } = musicNow(now), colours = hues(now), o = { u, dt, pulse, time: now, colours, amount: f.amount / 100, facePower: f.facePower / 100, mouth: f.mouth, fade: { slow: 10, fast: 2 }[f.fade] };
  if (state.mode === 'window') wide = Math.min(1, Math.max(0, wide + (door.open ? dt : -dt) / 0.55));
  if (!door.open && !wide && found.hands.length < 2) frame = null;
  // While the visitor picks clothes, a place or a look, the whole picture shows them, not only the window.
  const picking = ['clothes', 'place', 'look'].includes(state.tab) && found.hands.length < 2 && !recorder, today = state.mode === 'window' && wide < 1 && !picking, used = today ? { ...f, beat: 'none', frame: 'none' } : player ? f : { ...f, beat: 'none' }; // the picture only jumps to music that is playing
  fx.set({ thickness: f.thick / 100, glowing: f.glow / 100 });
  if (state.set) stage.place(`${state.set.key}|${W}x${H}`, (b) => state.set.draw(W, H, b));
  if (used.frame !== 'none') stage.still('border', `${f.frame}${W}${H}${state.scene.decade}`, () => drawFrame(W, H, f.frame, state.scene.decade));
  // With nothing to cut out, the camera's newest picture is shown. Otherwise it is the one the outline belongs to.
  // If nobody can be made out for a moment, the camera is shown as it is: better the room than nobody at all.
  // Their own room is changed either way, also when it is empty.
  const lost = alone && performance.now() - metAt > 700 && f.way !== 'mine', cut = found.mask && state.set && placeName() && !lost ? 1 : 0;
  // On a slow device that one is shown too, or everything drawn on a face or hand would trail behind it.
  // So it is with new clothes, which have to lie exactly on the old ones.
  const late = found.took > 45 || !!(stage.tailor && fitted?.list.length && worn.some(isCloth)), newest = late ? seen : layer;
  if ((!cut || today) && !late) film(layer); else if (today) layer.getContext('2d').drawImage(seen, 0, 0, layer.width, layer.height);
  if (!cut) { stage.picture(newest); putOn(newest); seenAt = 0; } else if (!seenAt) { stage.picture(seen); putOn(seen); seenAt = fresh; }
  const worldAt = state.mode === 'world' ? world.see(found.hands, W, H, now) : null;
  const cost = stage.timed(() => stage.draw({ frameSize: [W, H], box: { x: 0, y: 0, w: W, h: H }, cut, firm: 0.72 - 0.0055 * f.reach, sharp: f.sharp / 100, beat, pulse, fx: used, look: state.scene.look, border: used.frame !== 'none', time: now, room: cut ? roomNow(dt, now) : null, hero: heroNow(dt), world: worldAt, drawn: state.mode === 'comic' && f.drawn === 'film' ? 2 : 0 }));
  // Slow graphics get fewer pictures, which leaves time for following the hands. One slow picture must not hold up the next for long.
  next = cost > 12 ? ms + cost + Math.min(900, 2 * Math.min(cost, usual)) : 0; usual = cost;
  pen.setTransform(1, 0, 0, 1, 0, 0);
  if (today) {
    pen.drawImage(layer, 0, 0);
    const two = found.hands.length === 2; if (two && !door.open) frame = windowOf(...found.hands);
    if (two || wide > 0) {
      // Opening, it grows from where the hands held it until it is the whole picture.
      const e = wide * wide * (3 - 2 * wide), out = 40 * u, all = [[-out, -out], [W + out, -out], [W + out, H + out], [-out, H + out]], p = (frame || all.map(() => ({ x: W / 2, y: H / 2 }))).map((q, i) => ({ x: q.x + (all[i][0] - q.x) * e, y: q.y + (all[i][1] - q.y) * e })), path = new Path2D(); p.forEach((q, i) => (i ? path.lineTo(q.x, q.y) : path.moveTo(q.x, q.y))); path.closePath();
      pen.save(); pen.clip(path); pen.drawImage(stage.canvas, 0, 0); pen.restore();
      fx.edge(pen, p, o);
    }
  } else pen.drawImage(stage.canvas, 0, 0);
  if (state.mode === 'world' && found.hands.length === 2) { frame = windowOf(...found.hands); fx.edge(pen, frame, o); }
  // Everything drawn on top moves with the picture under it. A big hit shakes it all.
  const shake = powers.shake; if (shake > 0.02) { pen.drawImage(view, 0, 0, W, H, shake * Math.sin(now * 71) * 14 * u, shake * Math.cos(now * 83) * 12 * u, W, H); }
  const m = motion(used, { time: now % 60, pulse, beat }); pen.save(); pen.translate(W / 2 + shake * Math.sin(now * 71) * 14 * u, H / 2 + shake * Math.cos(now * 83) * 12 * u); if (m.flip) pen.scale(-1, 1); pen.rotate(m.turn); pen.scale(m.zoom, m.zoom); pen.translate(-W / 2 - m.slide[0] * W, -H / 2 + m.slide[1] * H);
  if (state.mode === 'trail') fx.trail(pen, o);
  if (found.face) {
    // A hand in front of the face stays in front of what is drawn on it.
    if (f.face !== 'none') {
      const g = layer.getContext('2d'); g.clearRect(0, 0, W, H);
      if (['mesh', 'mirror', 'neon', 'glitter'].includes(f.face)) fx[f.face](g, found.face, o);
      g.save(); g.globalCompositeOperation = 'destination-out'; found.hands.forEach((h) => handShape(g, h)); g.restore(); pen.drawImage(layer, 0, 0);
    }
    fx.sing(found.face, o);
  }
  if (state.mode === 'strings') { if (found.hands.length === 2) fx.strings(pen, found.hands, o); else found.hands.forEach((h) => fx.web(pen, h, o)); }
  const ballLights = [];
  if (state.mode === 'ball') fx.ball(pen, found.hands, shapes, o, ballLights);
  if (state.mode === 'touch') fx.touch(pen, found.hands, o, note);
  if (state.mode === 'scan') fx.scan(pen, found.hands, found.face, o);
  if (state.mode === 'sparks') fx.sparks(found.hands, shapes, { ...o, fresh: show.last !== fresh }, pen);
  // The rock giant's eyes glow, and clenched fists show a charging aura while transforming.
  if (state.mode === 'hero') {
    if (!hero.on && shapes.includes('fist')) found.hands.forEach((h, i) => { if (shapes[i] === 'fist') { const c = middle(h[0], h[9]); glowAt(pen, c.x, c.y, palmSize(h) * (1.5 + 0.3 * pulse), colours[0], 0.65); } });
    if (hero.kind === 1 && hero.power > 0.5 && found.face) for (const k of [[33, 133, 159, 145], [362, 263, 386, 374]]) { const [a, b, t, l] = k.map((i) => found.face[i]), m = middle(a, b), w = Math.hypot(a.x - b.x, a.y - b.y), wide = Math.min(1, Math.hypot(t.x - l.x, t.y - l.y) / w / 0.2); if (wide > 0.4) { glowAt(pen, m.x, m.y, w * 1.5, '#ff7a1f', 0.75 * hero.power); glowAt(pen, m.x, m.y, w * 0.55, '#fff0b0', hero.power); } }
  }
  if (state.mode === 'fire' || state.mode === 'magic') {
    if (flowing?.g.isContextLost()) { flowing = undefined; powers.flow = null; }
    if (flowing === undefined && !flowingLoading) {
      flowingLoading = true;
      Flow.startAsync(canvas).then((fl) => { flowing = fl; powers.flow = fl; flowingLoading = false; });
    } else if (flowing?.ready) powers.flow = flowing;
  }
  shine(ballLights.length ? [...powers.lights, ...ballLights] : powers.lights, W, H); powers.draw(state.mode, pen, found.hands, shapes, { ...o, now, W, H, find: findSpot, years: `${state.hit?.year || state.scene.decade}` });
  if (state.mode === 'draw') {
    fx.cursor(pen, found.hands, shapes, o);
    if (show.last !== fresh) {
      if (shapes.some((s) => s === 'point' || s === 'pinch')) wipe.reset();
      const canWipe = wipe.see(shapes.includes('fist'), now);
      const drawShapes = canWipe ? shapes : shapes.map((s) => (s === 'fist' ? 'other' : s));
      fx.draw(found.hands, drawShapes, o);
    }
  }
  show.last = fresh;
  fx.move(pen, o); pen.restore();
  if (state.title) {
    const age = now - state.title.at, a = Math.min(1, age / 0.2, (2.2 - age) / 0.4);
    if (a <= 0 && age > 1) state.title = null;
    else if (a > 0) { state.title.canvas ||= drawTitle(W, H, { main: state.hit ? String(state.hit.year) : `${state.scene.decade}s`, small: state.hit ? state.hit.title : state.scene.label, font: fontOf(state.scene) }); pen.globalAlpha = a; pen.drawImage(state.title.canvas, 0, 0); pen.globalAlpha = 1; }
  }
}

// ---- Music ----
let ctx = null, player = null, out = null, startedAt = 0;
const audio = () => { ctx ||= new (window.AudioContext || window.webkitAudioContext)(); out ||= ctx.createMediaStreamDestination(); ctx.resume(); return ctx; };
function musicNow(now) {
  if (state.ear) { const t = Math.max(0, ((now - state.ear.beat) * state.ear.bpm) / 60), age = ((t % 1) * 60) / state.ear.bpm; return { beat: Math.floor(t) % 2, pulse: Math.exp(-5 * age) }; }
  if (state.beats && player) {
    const t = Math.max(0, (ctx.currentTime - startedAt - (ctx.outputLatency || 0))) % state.song.duration, b = state.beats; let i = 0, j = b.length;
    while (i < j) { const m = (i + j) >> 1; if (b[m] <= t) i = m + 1; else j = m; }
    if (i) return { beat: (i - 1) % 2, pulse: Math.exp(-5 * (t - b[i - 1])) };
  }
  const t = (now * state.bpm) / 60; return { beat: Math.floor(t) % 2, pulse: 0.7 * Math.exp(-5 * (t % 1)) };
}
const stopPlayer = () => { try { player?.stop(); player?.disconnect(); } catch { /* already stopped */ } player = null; };
let beatsWorker = null, beatsSeq = 0;
function findBeatsAsync(pcm) {
  if (typeof Worker === 'undefined') return Promise.resolve(findBeats(pcm));
  return new Promise((resolve) => {
    try {
      beatsWorker ||= new Worker(new URL('./beats-worker.js', import.meta.url), { type: 'module' });
      const id = ++beatsSeq, copy = new Float32Array(pcm);
      const onMsg = ({ data }) => { if (data.id !== id) return; cleanup(); resolve(data.error ? findBeats(pcm) : data.result); };
      const onErr = () => { cleanup(); beatsWorker?.terminate(); beatsWorker = null; resolve(findBeats(pcm)); };
      const cleanup = () => { beatsWorker?.removeEventListener('message', onMsg); beatsWorker?.removeEventListener('error', onErr); };
      beatsWorker.addEventListener('message', onMsg);
      beatsWorker.addEventListener('error', onErr);
      beatsWorker.postMessage({ id, pcm: copy }, [copy.buffer]);
    } catch { resolve(findBeats(pcm)); }
  });
}
let playing = 0, songLoading = false;
async function playSong(get, name, credit) {
  const run = ++playing; songLoading = true; audio(); stopPlayer(); state.beats = null; state.track = credit || null; if (credit?.bpm) state.bpm = credit.bpm; say($('songNote'), 'Listening for the beat');
  try {
    const raw = await get();
    if (run !== playing) return;
    const sound = await ctx.decodeAudioData(raw);
    if (run !== playing) return;
    const off = new OfflineAudioContext(1, Math.floor(Math.min(600, sound.duration) * RATE), RATE), s = off.createBufferSource(); s.buffer = sound; s.connect(off.destination); s.start();
    const { bpm, beats } = await findBeatsAsync((await off.startRendering()).getChannelData(0));
    if (run !== playing) return;
    player = ctx.createBufferSource(); player.buffer = sound; player.loop = true; player.connect(ctx.destination); player.connect(out); player.start(); startedAt = ctx.currentTime;
    Object.assign(state, { song: sound, beats: bpm ? beats : null, bpm: bpm || credit?.bpm || 110 }); say($('songNote'), bpm ? `Playing ${name}, ${Math.round(bpm)} beats per minute.` : `Playing ${name}. It has no steady beat, so the lights keep their own time.`);
  } catch (e) { if (run === playing) say($('songNote'), e.message?.startsWith("Couldn't") ? e.message : "Couldn't play that file. Try an MP3, M4A or WAV.", true); }
  finally { if (run === playing) songLoading = false; }
}
for (const d of [...new Set(TRACKS.map((t) => Math.floor(t.year / 10) * 10))]) { const g = Object.assign(document.createElement('optgroup'), { label: `${d}s` }); g.append(...TRACKS.filter((t) => Math.floor(t.year / 10) * 10 === d).map((t) => new Option(`${t.title}, ${t.kind.toLowerCase()}`, t.id))); $('track').append(g); }
$('track').onchange = () => {
  hits.clear();
  const t = TRACKS.find((x) => x.id === $('track').value);
  if (!t) { playing++; songLoading = false; stopPlayer(); state.beats = state.track = null; say($('songNote'), ''); return; }
  setScene(SCENES.find((s) => s.id === t.scene)); // the scene goes where the music is from
  playSong(async () => { const r = await fetch(trackUrl(t)).catch(() => null); if (!r?.ok) throw new Error("Couldn't load that track. Check your connection and try again."); return r.arrayBuffer(); }, `${t.title} by ${t.by}`, t);
};
$('song').onchange = (e) => { const file = e.target.files[0]; e.target.value = ''; if (file) { hits.clear(); $('track').value = ''; playSong(() => file.arrayBuffer(), file.name); } };
// Real hits play out loud somewhere else, and the page follows their beat.
const quiet = () => { playing++; songLoading = false; stopPlayer(); state.beats = state.track = null; $('track').value = ''; say($('songNote'), ''); };
hits = hitPicker($('from-hit'), {
  year: 1979, live: true,
  onPick(h) { state.ear = null; if (!h) return; quiet(); state.bpm = h.bpm || 110; setScene(SCENES.find((s) => s.id === h.scene), true, h); },
  onBeat(x) { if (player) quiet(); state.ear = { bpm: x.bpm, beat: x.beat }; state.bpm = x.bpm; },
  onQuiet() { state.ear = null; },
  onFree(t) { document.querySelector('[name=source][value=track]').click(); $('track').value = t.id; $('track').onchange(); },
  steps(h, links) {
    const line = (text) => Object.assign(document.createElement('p'), { textContent: text });
    return [
      [line('Play it out loud, on a speaker or another device.'), links],
      [line('Let the page listen, so everything moves on its beat.'), ...hits.listener()],
      [line('Record yourself. The recording has no sound. Post it in TikTok or Instagram, and add the song from their own music library. They pay for licences that cover personal posts. A business post needs its own.')],
    ];
  },
});
$('hearing').append(...hits.listener()); hits.show();
$('sources').replaceChildren(...Object.entries({ hit: 'Hits', room: 'Around you', track: 'Free or my own' }).map(([value, text], i) => {
  const l = document.createElement('label'), r = Object.assign(document.createElement('input'), { type: 'radio', name: 'source', value, checked: !i });
  r.onchange = () => { hits.hush(); for (const v of ['hit', 'room', 'track']) $(`from-${v}`).hidden = v !== value; }; l.append(r, text); return l;
}));
// The finger piano: a soft bell for each note.
function note(pitch) {
  const c = audio(), at = c.currentTime, g = c.createGain(); g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.3, at + 0.008); g.gain.exponentialRampToValueAtTime(0.0008, at + 1.3); g.connect(c.destination); g.connect(out);
  for (const [k, v, type] of [[1, 1, 'triangle'], [2, 0.35, 'sine'], [3.01, 0.12, 'sine']]) { const s = c.createOscillator(), a = c.createGain(); s.type = type; s.frequency.value = pitch * k; a.gain.value = v; s.connect(a).connect(g); s.start(at); s.stop(at + 1.4); }
}

// ---- Recording ----
let recorder = null;
function toggleRecord() {
  if (recorder) { if (recorder.state === 'recording') { try { recorder.requestData(); } catch { /* ignore */ } recorder.stop(); } return; }
  const hasAudio = !!(player || songLoading || state.mode === 'touch');
  const candidates = hasAudio
    ? ['video/mp4;codecs=avc1.4d002a,mp4a.40.2', 'video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4;codecs=avc1.42E01F,opus', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm']
    : ['video/mp4;codecs=avc1.4d002a', 'video/mp4;codecs=avc1.42E01F', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];
  const type = candidates.find((t) => MediaRecorder.isTypeSupported(t)), stream = view.captureStream(30);
  if (hasAudio) { audio(); out.stream.getAudioTracks().forEach((t) => stream.addTrack(t)); }
  const parts = [], began = performance.now();
  let r, chosen = type;
  try { r = new MediaRecorder(stream, type ? { mimeType: type, videoBitsPerSecond: 4.5e6 } : { videoBitsPerSecond: 4.5e6 }); }
  catch { chosen = ''; try { r = new MediaRecorder(stream); } catch { stream.getVideoTracks().forEach((t) => t.stop()); notice("Couldn't start recording in this browser."); return; } }
  recorder = r;
  const reset = () => { clearInterval(tick); recorder = null; $('clock').hidden = true; $('record').textContent = 'Record'; $('record').classList.remove('on'); stream.getVideoTracks().forEach((t) => t.stop()); };
  const tick = setInterval(() => { const s = (performance.now() - began) / 1000; $('clock').textContent = `0:${String(Math.min(59, Math.floor(s))).padStart(2, '0')} of 1:00`; if (s >= 60 && r.state === 'recording') r.stop(); }, 250);
  r.ondataavailable = (e) => e.data.size && parts.push(e.data);
  r.onerror = () => { reset(); notice('Recording stopped unexpectedly. Try again.'); };
  r.onstop = () => {
    reset();
    if (!parts.length) { hint('Recording was too short to save. Try holding it a little longer.'); return; }
    const mime = r.mimeType || chosen || 'video/webm', ext = mime.includes('mp4') ? 'mp4' : 'webm', file = new File(parts, `groovewarp-live.${ext}`, { type: mime.split(';')[0] });
    if ($('take').src) URL.revokeObjectURL($('take').src);
    $('take').src = $('save').href = URL.createObjectURL(file); $('save').download = file.name; $('done').showModal(); $('take').play().catch(() => {});
    const t = state.track; $('credit').hidden = !t; if (t) $('credit').textContent = `Music: ${t.title} by ${t.by}, ${LICENCES[t.licence]}.${t.licence === 'by' ? ' Copy this line into your post: the maker asks for credit.' : ''}`;
    $('share').hidden = !navigator.canShare?.({ files: [file] }); $('share').onclick = () => navigator.share({ files: [file] }).catch(() => {});
    $('edit').hidden = !window.caches || performance.now() - began < 3000; // the editor needs two seconds of picture
    $('edit').onclick = async () => { if (await hand(file)) location.href = './?take'; else $('edit').textContent = "Couldn't pass it on. Save it first, then add it."; };
  };
  r.start(2000); $('clock').textContent = '0:00 of 1:00'; $('clock').hidden = false; $('record').textContent = 'Stop recording'; $('record').classList.add('on');
}
$('record').onclick = toggleRecord;
addEventListener('beforeunload', (e) => { if (recorder) e.preventDefault(); }); // leaving now would lose the recording
addEventListener('pagehide', (e) => {
  if (e.persisted) return;
  looping = false; letGo(); awake.dispose(); track?.close?.(); room.find?.close?.(); flowing?.free?.(); beatsWorker?.terminate(); beatsWorker = null;
  if ($('take').src) URL.revokeObjectURL($('take').src);
});
$('fileLabel')?.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (!$('file').disabled) $('file').click(); }
});
$('again').onclick = () => $('done').close();
$('done').onclose = () => $('take').pause();
// On an iPhone a download lands in Files, where few people look. Its own sheet has "Save Image".
const apple = /iP(hone|ad|od)/.test(navigator.userAgent) || (/Mac/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
$('photo').onclick = () => view.toBlob((b) => {
  if (!b) return;
  const file = new File([b], 'groovewarp-photo.jpg', { type: 'image/jpeg' });
  const dl = () => { const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(b), download: file.name }); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
  if (apple && navigator.canShare?.({ files: [file] })) { navigator.share({ files: [file] }).catch((e) => { if (e?.name !== 'AbortError') dl(); }); return; }
  dl();
}, 'image/jpeg', 0.94);

// Until this file has loaded, a tap would be lost.
$('camera').disabled = $('file').disabled = false;

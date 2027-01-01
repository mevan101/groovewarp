import { SCENES, pickScene, describeScene } from './lib/eras.js';
import { STYLES } from './lib/more-scenes.js';
import { TRACKS, LICENCES, trackUrl } from './lib/music.js';
import { DEFAULTS, PRESETS, tidy, usePreset } from './lib/settings.js';
import { ITEMS, PLAIN, outfit, suits, tidyWear } from './lib/wardrobe.js';
import { fetchClothes } from './dress.js';
import { lookupSong } from './lib/song.js';
import { MAX_CLIPS, lengthOf, outSize } from './lib/plan.js';
import { open, close, hear, listen, render, cancel, missing, strip, Preview } from './engine.js';
import { drawTitle, drawFrame, loadTitle, loadFont, fontOf, smallFont } from './title.js';
import { placeFor, getPlace, ownPlace, thumbUrl, PLACE_NAMES, PLACE_LABELS, PLACE_COLOURS } from './backdrops.js';
import { buildControls, buildPresets, buildTabs, buildWardrobe, card, fillRange, itemPicture, naked } from './controls.js';
import { hitPicker } from './hit-picker.js';
import { Player } from './player.js';
import { receive } from './take.js';
import { keepAwake } from './awake.js';

const $ = (id) => document.getElementById(id);
const stored = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };
// What was being made last time, if there was anything. Clips are never kept.
const last = stored('project') || {};
// `source` is where the music comes from: a free track, the visitor's own file, or a beat without sound, tapped or heard.
// `hit`: the song that beat belongs to, if it was picked from the list. `at`: the clip on show.
// `wear`: what everyone wears, then what each person wears instead. `who`: 0 for everyone, or a person's number from 1.
const state = { videos: [], at: 0, song: null, track: null, hit: null, picked: false, source: 'track', scene: null, place: 'scene', shape: 'original', busy: false, uploads: 0, tab: 'music', wear: tidyWear(last.wear), who: 0, mix: 0, fx: tidy(last.fx || stored('settings')) };
// Seconds of work for each second of video, learned from the last one made on this device.
let pace = Number(stored('speed')) || 0; // seconds of work for one second of video, as it went last time
const player = new Player(), awake = keepAwake();

const say = (el, text, bad = false) => { el.textContent = text; el.classList.toggle('bad', bad); };
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const capital = (t) => t[0].toUpperCase() + t.slice(1);
function seg(root, name, options, on) {
  root.replaceChildren(...Object.entries(options).map(([value, text], i) => {
    const l = document.createElement('label'), r = Object.assign(document.createElement('input'), { type: 'radio', name, value, checked: !i });
    r.onchange = () => on(value); l.append(r, text); return l;
  }));
}

const kindOf = (list) => (list.every((v) => v.photo) ? 'photo' : list.some((v) => v.photo) ? 'clip' : 'video');
const many = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
function refresh() {
  const secs = Number($('seconds').value), tap = state.source === 'tap', bpm = Number($('bpm').value), hasTempo = bpm >= 40 && bpm <= 240;
  const longest = tap ? secs : state.source === 'file' ? state.song?.duration ?? secs : 60;
  const real = Math.min(secs, state.videos.length ? state.videos.reduce((t, v) => t + lengthOf(v), 0) : secs, longest);
  $('yearOut').textContent = $('year').value; fillRange($('year')); fillRange($('seconds')); fillRange($('orig'));
  $('secOut').textContent = `${secs} seconds`;
  $('origOut').textContent = `${$('orig').value}%`;
  $('origWrap').hidden = !state.videos.some((v) => v.hasAudio);
  $('soundWrap').hidden = $('startWrap').hidden = tap;
  const noMusic = state.source === 'file' ? !state.song && 'Add your song, or pick a free track.' : tap ? !hasTempo && (state.hit ? 'Let the page hear the beat first, or tap it.' : "Tap the song's beat first.") : !state.track && 'Pick a track.';
  const need = !state.videos.length ? 'Add a video or photo to start.' : noMusic || '';
  $('make').disabled = !!need || state.busy || state.uploads > 0;
  player.bpm = tap && hasTempo ? bpm : state.source === 'track' ? state.track?.bpm || 120 : player.part?.bpm || 120;
  $('play').disabled = state.source === 'tap' || (state.source === 'file' && !state.song);
  if (state.busy || state.uploads) return;
  // Before the first video, how long the preview took says what this device can do.
  const known = pace || (monitor?.speed ? ((monitor.speed * 1.2 + 45) * 30) / 1000 : 2), wait = Math.ceil((real * known * (Number($('quality').value) > 720 ? 1.8 : 1)) / 60);
  say($('status'), need || `${real < secs ? `The video will be ${real.toFixed(1)} seconds, because that's all the video or song you added. ` : ''}Takes roughly ${wait === 1 ? 'a minute' : `${wait} minutes`}${pace || monitor?.speed ? ' on this device' : ', longer on a phone'}.`);
}

// ---- The monitor ----
let monitor = null, wanted = 0;
const placeName = () => (state.place === 'scene' ? placeFor(state.scene) : state.place === 'own' ? null : state.place);
const clip = () => state.videos[state.at] || null;
const shapeNow = () => (state.shape === 'original' && !state.videos.length ? 'wide' : state.shape);
const placeNow = async (quality = 720) => { const name = placeName(); return name && getPlace(name, ...outSize(shapeNow(), state.videos[0]?.size || [1280, 720], quality)); };
const fontNow = () => (state.fx.titleFont === 'scene' ? fontOf(state.scene) : state.fx.titleFont);
const insetNow = () => ({ cinema: 0.07, tv: 0.05, polaroid: 0.04, film: 0.03 })[state.fx.frame] || 0;
// What each person wears, by their number. Nothing at all if everything is off.
const wearNow = () => { const { scene, wear, mix } = state, year = Number($('year').value); return (who, legs) => outfit(scene, year, who, wear[who + 1] || wear[0], mix, legs); };
async function showPreview() {
  if (!monitor?.ready) return;
  const run = ++wanted, today = $('today').getAttribute('aria-pressed') === 'true', scene = state.scene, year = $('year').value, demo = !state.videos.length;
  try {
    const [place] = await Promise.all([placeNow(), loadTitle(scene, year), loadFont(fontNow())]);
    if (run !== wanted || !monitor?.ready) return;
    const dressing = monitor.show({ scene, place, shape: shapeNow(), caption: titleMaker(), border: frameMaker(), today: today && !demo, wear: wearNow(), font: fontNow(), inset: insetNow(), focus: { title: focus, video: 'title' }[state.tab] || '', fx: demo ? { ...state.fx, size: state.fx.size * 0.8 } : state.fx });
    dressing?.catch((e) => say($('previewNote'), e.message, true)); samplesSoon();
    if (dressing && $('previewWrap').classList.contains('wait')) { await Promise.race([dressing.catch(() => {}), new Promise((ok) => { setTimeout(ok, 1500); })]); if (run !== wanted) return; }
    next = 0; // a change shows at once, even on a slow device
    $('previewWrap').classList.remove('wait');
    $('preview').setAttribute('aria-label', demo ? `A dancer in ${PLACE_LABELS[placeName()] || 'the scene you picked'}` : today ? 'A moment from your video as it is today' : `A moment from your video as it would look in ${year}`);
    say($('previewNote'), !place || demo ? '' : monitor.error ? monitor.error.message : !monitor.box ? 'Nobody is close enough to the camera to move, so it keeps its own background.' : monitor.keeping && state.fx.keep === 'auto' ? `Someone here is partly hidden, by a table for example, so your own room changes to ${year} around them. Under Place you can swap it for a new place.` : '', !!monitor.error);
  } catch (e) { if (run === wanted) { $('previewWrap').classList.remove('wait'); say($('previewNote'), e.message, true); } }
}
const newMonitor = () => { const m = new Preview($('preview')); m.onRevived = showPreview; return m; };
let sheet = null;
async function openDemo() {
  $('today').hidden = true;
  sheet ||= (async () => { const i = new Image(); i.src = new URL('./places/dancer.webp', import.meta.url).href; await i.decode(); return i; })();
  try { const i = await sheet; if (state.videos.length || state.uploads) return; monitor ||= newMonitor(); monitor.demo(i, { cols: 6, count: 24 }); await showPreview(); } catch (e) { sheet = null; say($('previewNote'), e.message?.includes('decode') ? "Couldn't load the dancer. Check your connection." : e.message, true); }
}
let shown = null;
async function openPreview() {
  const c = clip(); if (!c) return openDemo();
  shown = c; $('previewWrap').classList.add('wait'); $('today').hidden = false;
  fetchClothes(Array.from({ length: 8 }, (_, i) => i).flatMap((who) => wearNow()(who).map((w) => w.id).filter((id) => ITEMS[id].slot !== 'body'))).catch(() => {}); // so the first look is a dressed one
  say($('previewNote'), c.photo ? 'Finding the people in the photo' : 'Finding the people');
  try {
    monitor ||= newMonitor();
    if (await monitor.open(c, () => { buildWho(); samplesSoon(); refresh(); })) { buildWho(); await showPreview(); }
  } catch (e) { if (shown === c) { $('previewWrap').classList.remove('wait'); say($('previewNote'), e.message, true); } }
}
// ---- One tap styles, each shown on the visitor's own picture ----
let samples = [], sampling = 0;
function samplesSoon() {
  if (state.tab !== 'effects') return;
  clearTimeout(sampling); sampling = setTimeout(() => { samples = [...$('presets').children].map((b) => [b.querySelector('canvas'), usePreset(state.fx, b.textContent)]); }, 250);
}
// Everything moves, unless the visitor asked for less movement. Then it only moves with music they started.
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
let next = 0;
requestAnimationFrame(function step(now) {
  requestAnimationFrame(step);
  if (document.hidden || state.busy || !monitor?.ready || (now < next && !samples.length && !monitor.stage.lost)) return;
  if (samples.length) { const [c, fx] = samples[0]; if (monitor.sample(monitor.clip ? fx : { ...fx, size: fx.size * 0.8 }, frameMaker(fx), c)) samples.shift(); }
  const calm = still && !player.on;
  // A slow device gets fewer pictures a second, so the page stays quick to the touch.
  next = now + Math.max(calm ? 250 : 30, 3 * (monitor.tick(calm ? 0 : now / 1000, calm ? { count: 1, beat: 0, pulse: 0, age: 9 } : player.now(now / 1000)) || 0));
});
// The people can be moved by dragging them, and made bigger with the mouse wheel.
let drag = null;
const movable = () => monitor?.ready && placeName() && monitor.box && !monitor.keeping;
$('preview').onpointerdown = (e) => { if (!movable() || (e.pointerType === 'touch' && !$('preview').classList.contains('grab'))) return; drag = { x: e.clientX, y: e.clientY, fx: { ...state.fx } }; $('preview').setPointerCapture(e.pointerId); };
$('preview').onpointermove = (e) => { if (!drag) return; const r = $('preview').getBoundingClientRect(), hold = (v) => Math.max(-50, Math.min(50, Math.round(v))); setFx({ x: hold(drag.fx.x + ((e.clientX - drag.x) / r.width) * 100), y: hold(drag.fx.y + ((e.clientY - drag.y) / r.height) * 100) }); };
$('preview').onpointerup = $('preview').onpointercancel = () => { drag = null; };
$('preview').addEventListener('wheel', (e) => { if (!movable() || !$('preview').classList.contains('grab')) return; e.preventDefault(); setFx({ size: Math.max(40, Math.min(200, Math.round(state.fx.size - Math.sign(e.deltaY) * 4))) }); }, { passive: false });

const songName = () => (state.source === 'tap' && state.hit ? [state.hit.title, state.hit.by] : state.source === 'track' && state.track ? [state.track.title, state.track.by] : [$('title').value.trim(), $('artist').value.trim()]).filter(Boolean).join(' by ');
function titleMaker() {
  const f = state.fx, year = $('year').value;
  const words = f.titleKind === 'own' ? { main: f.titleText.trim() } : f.titleKind === 'none' ? { main: '' } : { main: year, small: f.titleKind === 'song' ? songName() : '' };
  if (!words.main) return null;
  const o = { ...words, inset: insetNow(), font: fontNow(), colour: f.titleColour, size: f.titleSize / 100 };
  return { key: Object.values(o).join('|'), draw: (w, h, spot) => drawTitle(w, h, { ...o, ...spot }) };
}
const frameMaker = (f = state.fx) => (f.frame === 'none' ? null : { key: `${f.frame}${$('year').value}`, draw: (w, h) => drawFrame(w, h, f.frame, $('year').value) });

// ---- Remembering: undo, redo, and carrying on after the page was closed ----
const FIELDS = ['seconds', 'cut', 'quality', 'orig', 'sound'];
const project = () => ({ fx: state.fx, wear: state.wear, mix: state.mix, year: Number($('year').value), scene: state.scene.id, place: PLACE_NAMES.includes(state.place) || ['scene', 'own'].includes(state.place) ? state.place : 'scene', shape: state.shape, track: state.track?.id, hit: state.hit && { ...state.hit, bpm: Number($('bpm').value) || 0 }, picked: state.picked, reveal: $('reveal').checked, ...Object.fromEntries(FIELDS.map((k) => [k, $(k).value])) });
const past = [], ahead = []; let steady = null, keeping = 0, restoring = false;
// Called after every change. A slider that is still being dragged counts as one change.
function keep() {
  if (restoring || !state.scene) return;
  clearTimeout(keeping); keeping = setTimeout(() => { const now = JSON.stringify(project()); if (now === steady) return; if (steady) past.push(steady); if (past.length > 60) past.shift(); ahead.length = 0; steady = now; store('project', JSON.parse(now)); arrows(); }, 500);
}
const arrows = () => { $('undo').disabled = !past.length; $('redo').disabled = !ahead.length; };
function step(from, to) {
  if (state.busy) return;
  clearTimeout(keeping); const now = JSON.stringify(project()); if (now !== steady && from === past) { past.push(steady); steady = now; } // a change that hadn't settled yet
  if (!from.length) return; to.push(steady); steady = from.pop(); restore(JSON.parse(steady)); store('project', JSON.parse(steady)); arrows();
}
function restore(p) {
  restoring = true;
  try {
    state.fx = tidy(p.fx); state.wear = tidyWear(p.wear); state.mix = Number(p.mix) || 0; state.picked = !!p.picked; state.place = p.place || 'scene'; state.shape = p.shape || 'original';
    if (p.year >= 1920 && p.year <= 2026) $('year').value = p.year;
    for (const k of FIELDS) if (p[k] != null) { $(k).value = p[k]; if (!$(k).value) $(k).selectedIndex = 0; } $('reveal').checked = p.reveal !== false;
    const h = p.hit?.title && p.hit.by && p.hit.year ? p.hit : null;
    if (h) { hits.pick(h); $('title').value = h.title; $('artist').value = h.by; $('bpm').value = h.bpm || ''; useSource('hit'); }
    else if (state.hit) { hits.clear(); useSource('track'); }
    const t = state.picked && TRACKS.find((x) => x.id === p.track); if (t) useTrack(t);
    for (const i of document.querySelectorAll('[name=shape]')) i.checked = i.value === state.shape; for (const i of document.querySelectorAll('[name=where]')) i.checked = i.value === state.place;
    showScenes(SCENES.some((s) => s.id === p.scene) ? p.scene : undefined); buildWho(); setFx({});
  } finally { restoring = false; }
}

// ---- Settings ----
const shows = [];
function setFx(change) {
  state.fx = { ...state.fx, ...change }; shows.forEach((f) => f()); showPreview();
  for (const b of $('presets').children) b.setAttribute('aria-pressed', JSON.stringify(usePreset(state.fx, b.textContent)) === JSON.stringify(state.fx));
  keep();
}

// The whole page moves to the place and time on the dial.
function dress() {
  const place = placeFor(state.scene), root = document.documentElement.style;
  root.setProperty('--year', `"${fontOf(state.scene)}"`); root.setProperty('--small', `"${smallFont(fontOf(state.scene))}"`); loadFont(fontOf(state.scene));
  ['--bg', '--panel', '--lamp'].forEach((n, i) => root.setProperty(n, PLACE_COLOURS[place][i]));
  document.querySelector('meta[name=theme-color]').content = PLACE_COLOURS[place][0];
  const suits = $('places').querySelector('label'); suits.style.backgroundImage = `url(${thumbUrl(place)})`;
}
function buildPlaces() {
  const set = (v) => { state.place = v; showPreview(); keep(); }, make = (v, text, picture) => card('where', v, text, picture, v === state.place, set);
  const mine = document.createElement('label'), file = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', id: 'ownPlace' }), words = document.createElement('span');
  mine.className = 'plain'; words.textContent = 'Use my own picture'; mine.append(file, words);
  file.onchange = async () => {
    if (!file.files[0]) return;
    try {
      const i = new Image(); i.src = URL.createObjectURL(file.files[0]); await i.decode();
      const id = ownPlace(i, `own${Date.now()}`), c = make(id, 'My picture', i.src); $('places').querySelector('.mine')?.remove(); c.classList.add('mine'); mine.after(c); c.querySelector('input').checked = true; state.place = id; words.textContent = 'Use my own picture'; showPreview();
    } catch { words.textContent = "Couldn't read that picture. Try a JPG or PNG."; }
  };
  $('places').replaceChildren(make('scene', 'Suits the scene', thumbUrl('disco')), make('own', 'Where I filmed'), mine, ...PLACE_NAMES.map((n) => make(n, capital(PLACE_LABELS[n].replace(/^an? /, '')), thumbUrl(n))));
}

// ---- The wardrobe ----
const choice = () => state.wear[state.who] || state.wear[0];
function setWear(change) {
  // Something picked for everyone goes for everyone, whatever one person had before.
  if (!state.who) state.wear = [{ ...state.wear[0], ...change }, ...state.wear.slice(1).map((w) => w && { ...w, ...change })];
  else { const all = [...state.wear]; while (all.length <= state.who) all.push(null); all[state.who] = { ...choice(), ...change }; state.wear = all; }
  showWear(); showPreview(); keep();
}
// One circle for each face in the clip, so everyone can wear something else.
function buildWho() {
  const faces = state.videos.length ? monitor?.faces || [] : [], list = [...faces].sort((a, b) => a.x - b.x); if (!list.some((f) => f.who + 1 === state.who)) state.who = 0;
  $('who').hidden = list.length < 2;
  $('who').replaceChildren(...[null, ...list].map((f, i) => {
    const l = document.createElement('label'), r = Object.assign(document.createElement('input'), { type: 'radio', name: 'who', value: f ? f.who + 1 : 0, checked: (f ? f.who + 1 : 0) === state.who }), t = document.createElement('span');
    r.onchange = () => { state.who = Number(r.value); showWear(); }; l.append(r);
    if (f) { const c = Object.assign(document.createElement('canvas'), { width: 96, height: 96 }); c.getContext('2d').drawImage(f.picture, f.x - f.size / 2, f.y - f.size * 0.55, f.size, f.size, 0, 0, 96, 96); l.append(c); } else l.append(Object.assign(document.createElement('em'), { textContent: list.length }));
    t.textContent = f ? `Person ${i}` : 'Everyone'; l.append(t); return l;
  }));
  $('wearNote').textContent = !state.videos.length ? 'Add a clip or photo with a face in it and everyone gets dressed for the year.' : !faces.length ? "No face to dress at this moment of the clip. Anyone who turns to the camera later still gets dressed." : '';
  showWear();
}
const slots = buildWardrobe($('slots'), setWear);
const showWear = () => slots({ scene: state.scene, year: Number($('year').value), who: Math.max(0, state.who - 1), choice: choice(), mix: state.mix });

function describe() {
  $('describe').value = describeScene(state.scene, { year: Number($('year').value), place: $('place').value, changeHair: $('changeHair').checked, changeSetting: $('changeSetting').checked });
}


function showScenes(preferred) {
  const year = Number($('year').value), decade = Math.floor(year / 10) * 10;
  const list = SCENES.filter((s) => s.decade === decade), want = SCENES.find((s) => s.id === preferred);
  if (want && !list.includes(want)) list.unshift(want); // a style borrowed from the next decade
  state.scene = list.find((s) => s.id === (preferred || state.scene?.id)) || list[0];
  $('scenes').replaceChildren(...list.map((s) => {
    const l = document.createElement('label'), t = document.createElement('span');
    const i = Object.assign(document.createElement('input'), { type: 'radio', name: 'scene', value: s.id, checked: s === state.scene });
    i.onchange = () => { state.scene = s; showDetails(); };
    l.style.backgroundImage = `url(${thumbUrl(placeFor(s))})`;
    t.textContent = s.label; t.style.fontFamily = `"${smallFont(fontOf(s))}", sans-serif`; if (['Press Start 2P', 'Limelight'].includes(fontOf(s))) t.className = 'wide';
    const by = suits(s, year), pics = document.createElement('b'); pics.append(...[by.body[0], by.head[0] || by.eyes[0]].filter(Boolean).map(itemPicture)); pics.setAttribute('aria-hidden', 'true');
    l.append(i, pics, t); return l;
  }));
  const on = $('scenes').querySelector(':checked')?.parentElement;
  if (on) $('scenes').scrollLeft = on.offsetLeft - $('scenes').offsetLeft - ($('scenes').clientWidth - on.offsetWidth) / 2;
  showDetails();
}
function showDetails() {
  const s = state.scene;
  $('details').replaceChildren(...[['Clothes', s.wardrobe], ['Hair', s.hair], ['Place', s.setting], ['Crowd', s.crowd]].flatMap(([k, v]) => {
    const t = document.createElement('dt'), d = document.createElement('dd');
    t.textContent = k; d.textContent = capital(v);
    return [t, d];
  }));
  const now = Number($('year').value); if (now !== around && !picking) { around = now; showTracks(); } hits.turn(now);
  // Until someone picks a track, the music follows the dial.
  if (!state.picked) {
    const year = Number($('year').value), near = (t) => Math.abs(t.year - year) + (t.scene === s.id ? -30 : 0) + (t.scene.split('-')[0] === s.id.split('-')[0] ? -8 : 0);
    useTrack(TRACKS.reduce((a, b) => (near(b) < near(a) ? b : a)));
  }
  refresh(); dress(); describe(); showWear(); showPreview(); keep();
}

// ---- Music ----
let songRun = 0;
function useTrack(t) {
  if (state.track === t) return;
  state.track = t; keep(); for (const b of $('tracks').querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset.id === t.id);
  nowPlaying(); if (player.on) startPlaying(350);
}
function nowPlaying(note = '') {
  const [a, b] = state.source === 'track' && state.track ? [state.track.title, state.track.by] : state.source === 'file' && state.song ? [$('title').value.trim() || state.song.file.name, $('artist').value.trim()] : ['', ''];
  const strong = document.createElement('b'); strong.textContent = a;
  $('nowPlaying').replaceChildren(...(note ? [note] : a ? [strong, b ? ` by ${b}` : ''] : state.source === 'tap' ? [state.hit ? hits.free ? 'The real record can play here' : `${state.hit.title} is added later, in the other app` : 'The preview follows the beat you tap'] : ['']));
}
// The song as sound, downloading a free track the first time it is needed.
const fetched = new Map();
async function songNow() {
  if (state.source === 'tap') return null;
  if (state.source === 'file') return state.song;
  const t = state.track;
  if (!fetched.has(t.id)) fetched.set(t.id, (async () => {
    const r = await fetch(trackUrl(t)).catch(() => null); if (!r?.ok) throw new Error("Couldn't load that track. Check your connection and try again.");
    const c = await open(new File([await r.blob()], `${t.id}.mp3`, { type: 'audio/mpeg' }), () => {}, 'song'); await hear(c); c.duration = c.sound.duration; return c;
  })().catch((e) => { fetched.delete(t.id); throw e; }));
  const mine = fetched.get(t.id); fetched.delete(t.id); fetched.set(t.id, mine); // the one in use is kept longest
  if (fetched.size > 4) { const [old] = fetched.keys(); fetched.get(old).then(close, () => {}); fetched.delete(old); }
  return mine;
}
const startOf = () => ($('songStart').value === '' ? null : Number($('songStart').value));
async function startPlaying(delay = 0) {
  const run = ++songRun; player.wake(); $('play').textContent = 'Stop'; $('play').setAttribute('aria-pressed', 'true');
  if (delay) await new Promise((r) => setTimeout(r, delay));
  if (run !== songRun) return;
  try {
    nowPlaying('Loading the music');
    const part = await listen(await songNow(), { seconds: Number($('seconds').value), songStart: startOf() });
    if (run !== songRun) return;
    player.play(part); nowPlaying();
  } catch (e) { if (run === songRun) { stopPlaying(); nowPlaying(e.message); } }
}
function stopPlaying() { songRun++; player.stop(); $('play').textContent = 'Play'; $('play').setAttribute('aria-pressed', 'false'); nowPlaying(); }
const again = () => { if (player.on) startPlaying(300); };
let around = 1979, picking = false; // picking a track moves the dial, and must not shuffle the list under the finger
function showTracks() {
  const words = plain($('trackFind').value).split(' ').filter(Boolean), all = TRACKS.filter((t) => { const text = plain(`${t.title} ${t.by} ${t.kind} ${t.year} ${Math.floor(t.year / 10) * 10}s ${SCENES.find((s) => s.id === t.scene)?.label}`); return words.every((w) => text.includes(w)); });
  if (!words.length) all.sort((a, b) => Math.abs(a.year - around) - Math.abs(b.year - around)); // music from the time on the dial comes first
  $('tracks').replaceChildren(...all.map((t) => {
    const li = document.createElement('li'), b = Object.assign(document.createElement('button'), { type: 'button' }), y = document.createElement('i'), k = document.createElement('small');
    b.dataset.id = t.id; b.setAttribute('aria-pressed', t === state.track); y.textContent = t.year; k.textContent = `${t.by}. ${t.kind}`;
    b.append(y, t.title, k); b.onclick = () => pickTrack(t); li.append(b); return li;
  }));
  if (!all.length) { const li = document.createElement('li'); li.className = 'none'; li.textContent = 'No track matches. Try a broader word, or add your own song.'; $('tracks').append(li); }
}
function pickTrack(t) {
  state.picked = true; const same = state.track === t && player.on; if (same) return stopPlaying();
  useTrack(t); $('year').value = t.year; $('style').value = $('styleNote').textContent = $('found').textContent = ''; picking = true; showScenes(t.scene); picking = false; startPlaying();
}
function useSource(value) {
  // Looking through the hits, the free music goes on until a song is picked.
  state.source = value === 'hit' ? (hits.hit ? 'tap' : 'track') : value; state.hit = value === 'hit' ? hits.hit : null; hits.hush();
  for (const v of ['hit', 'track', 'file', 'tap']) $(`from-${v}`).hidden = v !== value;
  for (const i of document.querySelectorAll('[name=source]')) i.checked = i.value === value;
  stopPlaying(); refresh(); showPreview();
}

// ---- Hits: the song itself is added later, in an app that pays for it ----
const setBpm = (n) => { $('bpm').value = Math.min(240, Math.max(40, Math.round(n * 10) / 10)); refresh(); showPreview(); };
const hits = hitPicker($('from-hit'), {
  year: Number($('year').value),
  onBeat: (x) => { setBpm(x.bpm); for (const o of document.querySelectorAll('.beatNow')) o.textContent = ''; },
  onPick(h) {
    state.hit = h; state.source = h ? 'tap' : 'track'; stopPlaying();
    if (h) {
      state.picked = false; $('bpm').value = h.bpm || 116; $('title').value = h.title; $('artist').value = h.by; $('year').value = h.year; $('style').value = $('styleNote').textContent = $('found').textContent = '';
      picking = true; showScenes(h.scene); picking = false; setFx({ titleKind: 'song' });
    }
    nowPlaying(); refresh();
  },
  onFree(t) { useSource('track'); pickTrack(t); $('tracks').querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest' }); },
  steps(h, links) {
    const button = (text, on, className = 'quiet') => { const b = Object.assign(document.createElement('button'), { type: 'button', textContent: text, className }); b.onclick = on; return b; }, line = (text, className = '') => Object.assign(document.createElement('p'), { textContent: text, className });
    const [hear, heard] = hits.listener(), tap = button('Tap it', tapBeat), row = document.createElement('div'), other = document.createElement('div'); row.className = other.className = 'pair'; row.append(hear, tap);
    other.append(button('I have it as a file', () => useSource('file')), button('Use free music instead', () => useSource('track')));
    return [
      [line(h.bpm ? 'Its beat is set. Not right? Play it out loud on another device, and let the page listen.' : 'Estimated beat (~116 BPM) is set so you can make a video right away. For an exact match, play the song out loud and let the page listen, or tap it.'), line(h.bpm ? `${Math.round(h.bpm)} beats per minute.` : '', 'beatNow'), links, row, heard],
      [line('Make the video. It is cut on that beat, and has no sound.')],
      [line('Post it in TikTok or Instagram, and add the song from their own music library. They pay for licences that cover personal posts. A business post needs its own.')],
      [line('Or go another way:'), other],
    ];
  },
});

// ---- Clips ----
const clipSay = (text, bad = false) => { say($('dropNote'), text, bad); say($('clipNote'), text, bad); };
const PROMISE = $('dropNote').textContent, LIMIT = $('clipNote').textContent;
$('videoDrop').onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('video').click(); } };
let filming = 0;
async function takeClips(list) {
  if (state.busy) return; // the video being made needs its clips as they are
  const room = MAX_CLIPS - state.videos.length, files = [...list].slice(0, Math.max(0, room)); if (!list.length) return;
  if (!files.length) return clipSay(`That's already ${MAX_CLIPS} clips. Remove one first.`, true);
  const run = ++filming, first = !state.videos.length, wrong = [];
  state.uploads++; $('videoDrop').classList.remove('ready'); if (first) $('previewWrap').classList.add('wait'); refresh();
  for (const [i, file] of files.entries()) {
    clipSay(files.length > 1 ? `Reading ${i + 1} of ${files.length}` : 'Reading the file');
    try {
      const got = await open(file, (t) => clipSay(t), 'video');
      if (!got.hasVideo) { close(got); throw new Error("That isn't a video or a photo."); }
      if (got.duration < 2) { close(got); throw new Error("It's shorter than 2 seconds."); }
      state.videos.push(got); if (state.videos.length === 1) { state.at = 0; openPreview(); }
      strip(got, 1, 96).then((c) => { got.thumb = c; showClips(); }, () => {});
    } catch (e) { wrong.push(files.length > 1 ? `${file.name}: ${e.message}` : e.message); }
    showClips();
  }
  state.uploads--; const note = [...wrong, list.length > files.length && `Only ${MAX_CLIPS} fit, so the rest were left out.`].filter(Boolean).join(' ');
  clipSay(note || LIMIT, !!wrong.length); if (!state.videos.length && !note) say($('dropNote'), PROMISE);
  if (run === filming) { showClips(); buildWho(); refresh(); if (!state.videos.length) openDemo(); else if (note) say($('previewNote'), note, true); }
  $('video').value = '';
}
function showClips() {
  const list = state.videos, on = clip(); $('clips').hidden = !list.length; $('videoDrop').classList.toggle('ready', !!list.length);
  const cards = list.map((c, i) => {
    const b = Object.assign(document.createElement('button'), { type: 'button' }), t = document.createElement('span'), name = `${c.photo ? 'Photo' : 'Clip'} ${i + 1}`;
    b.setAttribute('aria-pressed', c === on); b.setAttribute('aria-label', c.photo ? name : `${name}, ${lengthOf(c).toFixed(1)} seconds`); t.textContent = c.photo ? 'Photo' : clock(lengthOf(c));
    if (c.thumb) { const p = Object.assign(document.createElement('canvas'), { width: 96, height: 96 }), k = Math.max(96 / c.thumb.width, 96 / c.thumb.height); p.getContext('2d').drawImage(c.thumb, 48 - (c.thumb.width * k) / 2, 48 - (c.thumb.height * k) / 2, c.thumb.width * k, c.thumb.height * k); b.append(p); }
    b.append(t); b.onclick = () => { if (state.at !== i) { state.at = i; showClips(); openPreview(); } tabs('clips'); }; return b;
  }), more = document.createElement('label'); more.className = 'more-clips'; more.htmlFor = 'video'; more.textContent = 'Add more';
  $('clips').replaceChildren(...cards, more); $('clipEdit').hidden = !on; if (!on) return;
  $('clipName').textContent = `${on.photo ? 'Photo' : 'Clip'} ${state.at + 1} of ${list.length}`; $('trim').hidden = on.photo;
  $('earlier').disabled = state.at === 0; $('later').disabled = state.at === list.length - 1; $('twice').disabled = list.length >= MAX_CLIPS;
  if (!on.photo) for (const k of ['trimFrom', 'trimTo']) { $(k).max = on.duration.toFixed(1); $(k).value = on[k === 'trimFrom' ? 'from' : 'to']; }
  showTrim(); if (!on.photo && !on.film) { on.film = strip(on, 9, 56); on.film.then((c) => { on.reel = c; if (clip() === on) showTrim(); }, () => {}); }
}
function showTrim() {
  const c = clip(); if (c.photo) { $('trimOut').textContent = 'Photos move slowly closer or further away, for as long as their turn lasts.'; return; }
  $('kept').style.left = `${(c.from / c.duration) * 100}%`; $('kept').style.right = `${100 - (c.to / c.duration) * 100}%`; $('trimOut').textContent = `Uses ${c.from.toFixed(1)} to ${c.to.toFixed(1)} of ${c.duration.toFixed(1)} seconds`;
  const f = $('film'), g = f.getContext('2d'); if (c.reel) { f.width = c.reel.width; f.height = c.reel.height; g.drawImage(c.reel, 0, 0); } else { f.width = 9; f.height = 1; }
}
let trimming = 0;
function trim(which) {
  const c = clip(), v = Number($(which).value); if (!c || c.photo) return;
  if (which === 'trimFrom') { c.from = Math.max(0, Math.min(v, c.duration - 2)); c.to = Math.min(c.duration, Math.max(c.to, c.from + 2)); } else { c.to = Math.min(c.duration, Math.max(2, v >= c.duration - 0.11 ? c.duration : v)); c.from = Math.max(0, Math.min(c.from, c.to - 2)); }
  $('trimFrom').value = c.from; $('trimTo').value = c.to; showTrim(); refresh(); clearTimeout(trimming); trimming = setTimeout(() => { showClips(); openPreview(); }, 700);
}
function moveClip(by) { const v = state.videos, to = state.at + by; if (to < 0 || to >= v.length) return; [v[state.at], v[to]] = [v[to], v[state.at]]; state.at = to; showClips(); showPreview(); }
function dropClip() {
  const [c] = state.videos.splice(state.at, 1); if (!state.videos.some((v) => v.file === c.file)) close(c); state.at = Math.max(0, Math.min(state.at, state.videos.length - 1)); state.who = 0;
  showClips(); refresh(); clipSay(LIMIT); if (state.videos.length) openPreview(); else { say($('dropNote'), PROMISE); say($('previewNote'), ''); openDemo(); buildWho(); }
}

let songs = 0;
async function takeSong(files) {
  const file = files[0]; if (!file || state.busy) return;
  const run = ++songs, drop = $('songDrop'), note = drop.querySelector('span');
  state.uploads++; stopPlaying(); close(state.song); state.song = null; drop.classList.remove('ready'); drop.querySelector('b').textContent = file.name; say(note, 'Reading the file'); refresh();
  try {
    const got = await open(file, (t) => say(note, t), 'song');
    if (run !== songs) { close(got); return; }
    if (!got.hasAudio) throw new Error('No sound found in that file.');
    say(note, 'Listening to it'); await hear(got); got.duration = got.sound.duration; state.song = got; nowPlaying();
    drop.classList.add('ready'); say(note, `${clock(got.duration)}. Tap to change`);
    if (!$('title').value && got.tags.title) { $('title').value = got.tags.title; $('artist').value = got.tags.artist || ''; findSong(); }
  } catch (e) { if (run === songs) say(note, e.message, true); } finally { state.uploads--; refresh(); }
}

// ---- Picking a style by name ----
$('styles').append(...STYLES.map((s) => new Option('', s.name)));
function plain(t) { return t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9&]+/g, ' ').trim(); }
function pickStyle(final) {
  const q = plain($('style').value); if (!q) { say($('styleNote'), ''); return; }
  const names = STYLES.map((s) => [plain(s.name), s]), hit = names.find(([n]) => n === q) || (final && (names.find(([n]) => n.startsWith(q)) || names.find(([n]) => n.includes(q))));
  if (hit) { $('year').value = hit[1].year; $('found').textContent = ''; showScenes(hit[1].id); say($('styleNote'), `${hit[1].name}, ${hit[1].year}. Move the dial for another year.`); } else if (final) say($('styleNote'), "That style isn't in the list yet. Try a broader name, or pick a scene under the preview.", true);
}
$('style').oninput = () => pickStyle(false);
$('style').onchange = () => pickStyle(true);

let lookupRun = 0;
async function findSong() {
  const run = ++lookupRun;
  say($('found'), 'Looking it up');
  try {
    const s = await lookupSong($('title').value.trim(), $('artist').value.trim());
    if (run !== lookupRun) return;
    if (!s) throw new Error("Couldn't find that song.");
    const scene = pickScene(s.year, s.genres);
    $('year').value = s.year;
    $('place').value = s.place;
    $('style').value = $('styleNote').textContent = '';
    setFx({ titleKind: 'song' }); showScenes(scene.id); nowPlaying();
    say($('found'), `${s.title} by ${s.artist} ${s.unsure ? `is listed as ${s.year}, but it could be a reissue, so check it` : `came out in ${s.year}`}. ${scene.match ? "Move the dial if that's wrong." : `Its style has no scene of its own in that decade, so everyday clothes are picked. Choose another if it fits better.`}`);
  } catch (e) { if (run === lookupRun) say($('found'), `${e.message} You can set the year and scene yourself.`, true); }
}

const taps = [];
function tapBeat(e) {
  const now = e.timeStamp, b = e.currentTarget; // when the finger landed, even if the page was busy
  if (taps.length && now - taps.at(-1) > 2000) taps.length = 0;
  taps.push(now);
  if (taps.length > 16) taps.shift();
  if (taps.length < 4) { b.textContent = 'Keep tapping'; return; }
  setBpm(Math.round((60_000 * (taps.length - 1)) / (now - taps[0]))); b.textContent = `${$('bpm').value}, keep tapping`;
}

// ---- Surprise me ----
function surprise() {
  const any = (l) => l[Math.floor(Math.random() * l.length)], s = any(SCENES.filter((x) => x !== state.scene)), names = Object.keys(PRESETS);
  state.picked = false; state.place = 'scene'; state.mix = Math.floor(Math.random() * 12); state.wear = [{ ...PLAIN }]; state.who = 0; $('year').value = Math.min(2026, s.decade + Math.floor(Math.random() * 10)); $('style').value = $('styleNote').textContent = $('found').textContent = '';
  for (const i of document.querySelectorAll('[name=where]')) i.checked = i.value === 'scene';
  state.fx = usePreset(state.fx, Math.random() < 0.4 ? names[0] : any(names)); showScenes(s.id); buildWho(); setFx({});
}

let stopped = false;
// Nothing can be changed or taken away while the video is made from it.
const hold = (on) => { for (const e of document.querySelectorAll('.pages, .transport, .strip, .time, #scenes')) e.inert = on; };
async function make() {
  stopPlaying(); hits.hush(); state.busy = true; hold(true); stopped = false; refresh();
  $('stop').hidden = $('bar').hidden = false; $('make').hidden = true;
  $('bar').value = 0; say($('status'), 'Getting ready');
  // Phones stop the work if the screen goes dark.
  awake.hold();
  const began = performance.now(), quality = Number($('quality').value), making = $('making'), pen = making.getContext('2d');
  try {
    const scene = state.scene, year = $('year').value, track = state.source === 'track' ? state.track : null, silent = state.source === 'tap' || $('sound').value === 'later';
    const [song, place] = await Promise.all([songNow(), placeNow(quality), loadTitle(scene, year), loadFont(fontNow())]);
    if (stopped) throw new Error('Stopped.');
    let drawn = 0;
    const r = await render({
      clips: state.videos, song, scene, bpm: Number($('bpm').value), silent, shape: state.shape, quality, seconds: Number($('seconds').value), beatsPerCut: Number($('cut').value),
      songStart: startOf(), originalVolume: Number($('orig').value) / 100, reveal: $('reveal').checked, caption: titleMaker(), border: frameMaker(), place, wear: wearNow(), font: fontNow(), inset: insetNow(), fx: state.fx,
    }, (text, part) => {
      if (stopped) return; $('bar').value = part;
      if (part > 0.08 && !drawn) drawn = performance.now(); const left = drawn && part > 0.12 ? ((performance.now() - drawn) / 1000) * ((1 - part) / (part - 0.08)) : 0;
      say($('status'), `${text}, ${Math.round(part * 100)}%${left > 4 ? `, about ${left > 90 ? `${Math.round(left / 60)} minutes` : `${Math.ceil(left / 5) * 5} seconds`} left` : ''}`);
    }, (picture) => { const k = Math.min(1, 640 / picture.width), w = Math.round(picture.width * k), h = Math.round(picture.height * k); if (making.width !== w || making.height !== h) { making.width = w; making.height = h; } pen.drawImage(picture, 0, 0, w, h); making.hidden = false; });
    if (quality === 720) { pace = (performance.now() - began) / 1000 / r.duration; store('speed', pace.toFixed(2)); }
    for (const u of [$('player').src, $('player').poster]) if (u.startsWith('blob:')) URL.revokeObjectURL(u);
    $('player').poster = r.poster ? URL.createObjectURL(r.poster) : ''; $('player').src = $('save').href = URL.createObjectURL(r.file); $('save').download = `groovewarp-${year}.mp4`;
    $('ready').textContent = `Welcome to ${year}`;
    say($('facts'), [`${Math.round(r.duration)} seconds${r.count > 1 ? `, ${many(r.count, 'shot')} cut to the beat` : ''}.`,
      silent && `It has no sound, and starts on a beat, so ${state.source === 'tap' && state.hit ? `add “${state.hit.title}” by ${state.hit.by} in TikTok or Instagram, and start it` : 'start the song'} ${r.songStart == null ? 'on a strong beat' : `at ${clock(r.songStart)}.${Math.floor((r.songStart % 1) * 10)}`} in the other app.`,
      place && !r.placed && 'Nobody was close enough to the camera to move, so it keeps its own background.'].filter(Boolean).join(' '));
    $('credit').hidden = !track; $('credit').textContent = track ? `Music: ${track.title} by ${track.by}, ${LICENCES[track.licence]}.${track.licence === 'by' ? ' Copy this line into your post: the maker asks for credit.' : ''}` : '';
    const mine = new File([r.file], `groovewarp-${year}.mp4`, { type: 'video/mp4' }); $('share').hidden = !navigator.canShare?.({ files: [mine] });
    $('share').onclick = () => navigator.share({ files: [mine] }).catch(() => {});
    state.busy = false; refresh(); say($('status'), 'Done.');
    $('result').showModal(); $('player').play().catch(() => {});
  } catch (e) {
    state.busy = false; refresh();
    if (!stopped) say($('status'), e.message, true);
  } finally {
    $('stop').hidden = $('bar').hidden = making.hidden = true; $('make').hidden = false;
    hold(false); awake.free();
  }
}

// ---- Putting the page together ----
$('ticks').replaceChildren(...[1920, 1940, 1960, 1980, 2000, 2020].map((y) => {
  const t = Object.assign(document.createElement('span'), { textContent: y });
  t.style.setProperty('--at', (y - 1920) / (2026 - 1920));
  return t;
}));
seg($('shapes'), 'shape', { original: 'As filmed', tall: 'Tall', square: 'Square', wide: 'Wide' }, (v) => { state.shape = v; showPreview(); keep(); });
seg($('sources'), 'source', { hit: 'Famous hits', track: 'Free music', file: 'My song', tap: 'Beat' }, useSource); $('hearing').append(...hits.listener()); hits.show();
// On a phone the controls sit under the preview, so opening a tab also brings it into view.
const panel = document.querySelector('.panel'), phone = matchMedia('(max-width: 980px) and (min-height: 501px), (max-width: 560px)');
new ResizeObserver(() => document.documentElement.style.setProperty('--screen', `${$('previewWrap').offsetHeight}px`)).observe($('previewWrap'));
let focus = 'title'; // on the Words tab: the title or the words on the beat, whichever was touched last
const showTab = buildTabs($('tabs'), (id, tapped) => {
  state.tab = id; $('preview').classList.toggle('grab', id === 'effects'); showPreview();
  if (tapped && phone.matches) scrollTo({ top: panel.getBoundingClientRect().top + scrollY - $('previewWrap').offsetHeight, behavior: still ? 'auto' : 'smooth' });
});
const tabs = (id) => showTab(id);
for (const r of document.querySelectorAll('[data-group]')) { shows.push(buildControls(r, r.dataset.group, () => state.fx, (id, v) => setFx({ [id]: v }))); if (['title', 'words'].includes(r.dataset.group)) r.addEventListener('focusin', () => { if (focus !== r.dataset.group) { focus = r.dataset.group; showPreview(); } }); }
buildPresets($('presets'), Object.keys(PRESETS), (n) => setFx(usePreset(state.fx, n)));
for (const b of $('presets').children) b.prepend(Object.assign(document.createElement('canvas'), { width: 288, height: 162 }));
if (matchMedia('(pointer: fine)').matches && (navigator.hardwareConcurrency || 2) >= 8) $('quality').value = '1080';
buildPlaces(); showTracks();
if (last.scene) restore(last); else { setFx({}); showScenes('disco-70s'); }
buildWho(); showClips(); openDemo(); steady = JSON.stringify(project()); clearTimeout(keeping);
if (missing()) say($('status'), missing(), true);
for (const [k, take, d] of [['video', takeClips, $('previewWrap')], ['song', takeSong, $('songDrop')], ['video', takeClips, $('moreDrop')]]) {
  $(k).onchange = (e) => take(e.target.files);
  const mark = d.id === 'previewWrap' ? $('videoDrop') : d;
  d.ondragover = (e) => { e.preventDefault(); mark.classList.add('over'); };
  d.ondragleave = () => mark.classList.remove('over');
  d.ondrop = (e) => { e.preventDefault(); mark.classList.remove('over'); take(e.dataTransfer.files); };
}
if ($('video').files.length) takeClips($('video').files); if ($('song').files.length) takeSong($('song').files); // chosen before the page had finished loading
if (/[?&]take\b/.test(location.search)) { history.replaceState(null, '', './'); receive().then((f) => f && takeClips([f])); }
$('film-now').onchange = (e) => { takeClips(e.target.files); e.target.value = ''; }; $('filmNow').hidden = !matchMedia('(pointer: coarse)').matches;
for (const k of ['trimFrom', 'trimTo']) $(k).oninput = () => trim(k);
$('earlier').onclick = () => moveClip(-1); $('later').onclick = () => moveClip(1); $('remove').onclick = dropClip;
$('twice').onclick = () => { const c = clip(); state.videos.splice(state.at + 1, 0, { ...c }); state.at++; showClips(); refresh(); };
$('shuffle').onclick = () => { state.mix++; if (naked(choice())) return setWear({ ...PLAIN }); showWear(); showPreview(); keep(); };
$('surprise').onclick = surprise; $('undo').onclick = () => step(past, ahead); $('redo').onclick = () => step(ahead, past);
addEventListener('keydown', (e) => { if (!(e.ctrlKey || e.metaKey) || !/^[zy]$/i.test(e.key) || /^(INPUT|TEXTAREA)$/.test(e.target.tagName) && !/range|radio|checkbox|color/.test(e.target.type)) return; e.preventDefault(); if (e.shiftKey || /y/i.test(e.key)) step(ahead, past); else step(past, ahead); });
$('year').oninput = () => showScenes();
$('trackFind').oninput = showTracks;
$('play').onclick = () => (player.on || $('play').getAttribute('aria-pressed') === 'true' ? stopPlaying() : startPlaying());
$('lookup').onsubmit = (e) => { e.preventDefault(); findSong(); };
$('make').onclick = make;
$('stop').onclick = () => { stopped = true; cancel(); };
$('again').onclick = () => $('result').close();
$('another').onclick = () => { $('result').close(); surprise(); };
$('result').onclose = () => $('player').pause();
$('tap').onclick = tapBeat;
$('today').onclick = () => { const on = $('today').getAttribute('aria-pressed') !== 'true'; $('today').setAttribute('aria-pressed', on); $('today').textContent = on ? 'Show back then' : 'Show today'; showPreview(); };
// Leaving mid-way would throw the work away.
addEventListener('beforeunload', (e) => { if (state.busy) e.preventDefault(); });
$('copy').onclick = async () => {
  $('describe').select();
  let ok = true; try { await navigator.clipboard.writeText($('describe').value); } catch { ok = document.execCommand('copy'); }
  $('copy').textContent = ok ? 'Copied' : 'Press and hold the text to copy it';
  setTimeout(() => { $('copy').textContent = 'Copy description'; }, 2000);
};
for (const id of ['place', 'changeHair', 'changeSetting']) $(id).oninput = describe;
for (const id of ['cut', 'orig', 'bpm', 'sound', 'quality', 'reveal']) $(id).oninput = () => { refresh(); keep(); };
for (const id of ['seconds', 'songStart']) $(id).oninput = () => { refresh(); again(); keep(); };

// Something may have been typed before this file had loaded.
pickStyle(true);

// Until this file has loaded, a tap would be lost.
$('video').disabled = $('song').disabled = false; refresh();

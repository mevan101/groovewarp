import { SCENES, pickScene, describeScene } from './lib/eras.js';
import { STYLES } from './lib/more-scenes.js';
import { TRACKS, LICENCES, trackUrl } from './lib/music.js';
import { PRESETS, tidy, usePreset } from './lib/settings.js';
import { lookupSong } from './lib/song.js';
import { MAX_CLIPS } from './lib/plan.js';
import { open, close, hear, listen, render, cancel, missing, Preview } from './engine.js';
import { drawTitle, drawFrame, loadTitle, loadFont, FONT } from './title.js';
import { placeFor, getPlace, ownPlace, thumbUrl, PLACE_NAMES, PLACE_LABELS, PLACE_COLOURS } from './backdrops.js';
import { buildControls, buildPresets, buildTabs, card, fillRange } from './controls.js';
import { Player } from './player.js';

const $ = (id) => document.getElementById(id);
const stored = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const store = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };
// `source` is where the music comes from: a free track, the visitor's own file, or tapping along.
const state = { videos: [], song: null, track: null, picked: false, source: 'track', scene: null, place: 'scene', shape: 'original', busy: false, uploads: 0, fx: tidy(stored('settings')) };
// Seconds of work for each second of video, learned from the last one made on this device.
let pace = Number(stored('speed')) || 2;
const player = new Player();

const say = (el, text, bad = false) => { el.textContent = text; el.classList.toggle('bad', bad); };
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const capital = (t) => t[0].toUpperCase() + t.slice(1);
function seg(root, name, options, on) {
  root.replaceChildren(...Object.entries(options).map(([value, text], i) => {
    const l = document.createElement('label'), r = Object.assign(document.createElement('input'), { type: 'radio', name, value, checked: !i });
    r.onchange = () => on(value); l.append(r, text); return l;
  }));
}

function refresh() {
  const secs = Number($('seconds').value), tap = state.source === 'tap', bpm = Number($('bpm').value), hasTempo = bpm >= 40 && bpm <= 240;
  const longest = tap ? secs : state.source === 'file' ? state.song?.duration ?? secs : 60;
  const real = Math.min(secs, state.videos.length ? state.videos.reduce((t, v) => t + v.duration, 0) : secs, longest);
  $('yearOut').textContent = $('year').value; fillRange($('year')); fillRange($('seconds')); fillRange($('orig'));
  $('secOut').textContent = `${secs} seconds`;
  $('origOut').textContent = `${$('orig').value}%`;
  $('origWrap').hidden = $('cut').value !== '0' || state.videos.length > 1;
  $('soundWrap').hidden = $('startWrap').hidden = tap;
  const noMusic = state.source === 'file' ? !state.song && 'Add your song, or pick a free track.' : tap ? !hasTempo && "Tap the song's beat first." : !state.track && 'Pick a track.';
  const need = !state.videos.length ? 'Add a video to start.' : noMusic || '';
  $('make').disabled = !!need || state.busy || state.uploads > 0;
  player.bpm = tap && hasTempo ? bpm : state.source === 'track' ? state.track?.bpm || 120 : player.part?.bpm || 120;
  $('play').disabled = state.source === 'tap' || (state.source === 'file' && !state.song);
  if (state.busy || state.uploads) return;
  const wait = Math.ceil((real * pace) / 60);
  say($('status'), need || `${real < secs ? `The video will be ${real.toFixed(1)} seconds, because that's all the video or song you added. ` : ''}Takes roughly ${wait === 1 ? 'a minute' : `${wait} minutes`}, longer on a phone.`);
}

// ---- The monitor ----
let monitor = null, wanted = 0;
const placeName = () => (state.place === 'scene' ? placeFor(state.scene) : state.place === 'own' ? null : state.place);
const sizeOf = (shape) => ({ tall: [720, 1280], square: [960, 960], wide: [1280, 720] })[shape] || state.videos[0]?.size || [1280, 720];
const shapeNow = () => (state.shape === 'original' && !state.videos.length ? 'wide' : state.shape);
const placeNow = async () => { const name = placeName(); return name && getPlace(name, ...sizeOf(shapeNow())); };
async function showPreview() {
  if (!monitor?.ready) return;
  const run = ++wanted, today = $('today').getAttribute('aria-pressed') === 'true', scene = state.scene, year = $('year').value, demo = !state.videos.length;
  try {
    const [place] = await Promise.all([placeNow(), loadTitle(scene.look, year), state.fx.titleFont !== 'scene' && loadFont(state.fx.titleFont)]);
    if (run !== wanted || !monitor?.ready) return;
    monitor.show({ scene, place, shape: shapeNow(), caption: titleMaker(), border: frameMaker(), today: today && !demo, fx: demo ? { ...state.fx, size: state.fx.size * 0.8 } : state.fx });
    next = 0; // a change shows at once, even on a slow device
    $('previewWrap').classList.remove('wait');
    $('preview').setAttribute('aria-label', demo ? `A dancer in ${PLACE_LABELS[placeName()] || 'the scene you picked'}` : today ? 'A moment from your video as it is today' : `A moment from your video as it would look in ${year}`);
    say($('previewNote'), !place || demo ? '' : monitor.error ? monitor.error.message : monitor.box ? '' : 'Nobody is close enough to the camera to move, so it keeps its own background.', !!monitor.error);
  } catch (e) { if (run === wanted) { $('previewWrap').classList.remove('wait'); say($('previewNote'), e.message, true); } }
}
let sheet = null;
async function openDemo() {
  $('today').hidden = true;
  sheet ||= (async () => { const i = new Image(); i.src = new URL('./places/dancer.webp', import.meta.url).href; await i.decode(); return i; })();
  try { const i = await sheet; if (state.videos.length || state.uploads) return; monitor ||= new Preview($('preview')); monitor.demo(i, { cols: 6, count: 24 }); await showPreview(); } catch (e) { sheet = null; say($('previewNote'), e.message?.includes('decode') ? "Couldn't load the dancer. Check your connection." : e.message, true); }
}
async function openPreview(clip) {
  $('previewWrap').classList.add('wait'); $('today').hidden = false;
  say($('previewNote'), 'Finding the people');
  try {
    monitor ||= new Preview($('preview'));
    if (await monitor.open(clip)) await showPreview();
  } catch (e) { $('previewWrap').classList.remove('wait'); say($('previewNote'), e.message, true); }
}
// Everything moves, unless the visitor asked for less movement. Then it only moves with music they started.
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
let next = 0;
requestAnimationFrame(function step(now) {
  requestAnimationFrame(step);
  if (now < next || document.hidden || state.busy || !monitor?.ready) return;
  const calm = still && !player.on;
  // A slow device gets fewer pictures a second, so the page stays quick to the touch.
  next = now + Math.max(calm ? 250 : 30, 3 * (monitor.tick(calm ? 0 : now / 1000, calm ? { count: 1, beat: 0, pulse: 0, age: 9 } : player.now(now / 1000)) || 0));
});
// The people can be moved by dragging them, and made bigger with the mouse wheel.
let drag = null;
const movable = () => monitor?.ready && placeName() && monitor.box;
$('preview').onpointerdown = (e) => { if (!movable() || (e.pointerType === 'touch' && !$('preview').classList.contains('grab'))) return; drag = { x: e.clientX, y: e.clientY, fx: { ...state.fx } }; $('preview').setPointerCapture(e.pointerId); };
$('preview').onpointermove = (e) => { if (!drag) return; const r = $('preview').getBoundingClientRect(), hold = (v) => Math.max(-50, Math.min(50, Math.round(v))); setFx({ x: hold(drag.fx.x + ((e.clientX - drag.x) / r.width) * 100), y: hold(drag.fx.y + ((e.clientY - drag.y) / r.height) * 100) }); };
$('preview').onpointerup = $('preview').onpointercancel = () => { drag = null; };
$('preview').addEventListener('wheel', (e) => { if (!movable() || !$('preview').classList.contains('grab')) return; e.preventDefault(); setFx({ size: Math.max(40, Math.min(200, Math.round(state.fx.size - Math.sign(e.deltaY) * 4))) }); }, { passive: false });

const songName = () => (state.source === 'track' && state.track ? [state.track.title, state.track.by] : [$('title').value.trim(), $('artist').value.trim()]).filter(Boolean).join(' by ');
function titleMaker() {
  const f = state.fx, year = $('year').value, font = f.titleFont === 'scene' ? FONT[state.scene.look] : f.titleFont;
  const words = f.titleKind === 'own' ? { main: f.titleText.trim() } : f.titleKind === 'none' ? { main: '' } : { main: year, small: f.titleKind === 'song' ? songName() : '' };
  if (!words.main) return null;
  const o = { ...words, inset: { cinema: 0.07, tv: 0.05, polaroid: 0.04 }[f.frame] || 0, font, colour: f.titleColour, size: f.titleSize / 100 };
  return { key: Object.values(o).join('|'), draw: (w, h, at) => drawTitle(w, h, { ...o, at }) };
}
const frameMaker = () => (state.fx.frame === 'none' ? null : { key: `${state.fx.frame}${$('year').value}`, draw: (w, h) => drawFrame(w, h, state.fx.frame, $('year').value) });

// ---- Settings ----
const shows = [];
let saving = 0;
function setFx(change) {
  state.fx = { ...state.fx, ...change }; shows.forEach((f) => f()); showPreview();
  for (const b of $('presets').children) b.setAttribute('aria-pressed', JSON.stringify(usePreset(state.fx, b.textContent)) === JSON.stringify(state.fx));
  clearTimeout(saving); saving = setTimeout(() => store('settings', state.fx), 400);
}

// The whole page moves to the place and time on the dial.
function dress() {
  const place = placeFor(state.scene), root = document.documentElement.style;
  root.setProperty('--year', `"${FONT[state.scene.look]}"`);
  ['--bg', '--panel', '--lamp'].forEach((n, i) => root.setProperty(n, PLACE_COLOURS[place][i]));
  document.querySelector('meta[name=theme-color]').content = PLACE_COLOURS[place][0];
  const suits = $('places').querySelector('label'); suits.style.backgroundImage = `url(${thumbUrl(place)})`;
}
function buildPlaces() {
  const set = (v) => { state.place = v; showPreview(); }, make = (v, text, picture) => card('where', v, text, picture, v === state.place, set);
  const mine = document.createElement('label'), file = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*', id: 'ownPlace' }), words = document.createElement('span');
  mine.className = 'plain'; words.textContent = 'Use my own picture'; mine.append(file, words);
  file.onchange = async () => {
    const picked = file.files[0]; file.value = '';
    if (!picked) return;
    try {
      const i = new Image(); i.src = URL.createObjectURL(picked); await i.decode();
      const id = ownPlace(i, `own${Date.now()}`), c = make(id, 'My picture', i.src); $('places').querySelector('.mine')?.remove(); c.classList.add('mine'); mine.after(c); c.querySelector('input').checked = true; state.place = id; words.textContent = 'Use my own picture'; showPreview();
    } catch { words.textContent = "Couldn't read that picture. Try a JPG or PNG."; }
  };
  $('places').replaceChildren(make('scene', 'Suits the scene', thumbUrl('disco')), make('own', 'Where I filmed'), mine, ...PLACE_NAMES.map((n) => make(n, capital(PLACE_LABELS[n].replace(/^an? /, '')), thumbUrl(n))));
}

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
    t.textContent = s.label; l.append(i, t); return l;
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
  const now = Number($('year').value); if (now !== around && !picking) { around = now; showTracks(); }
  // Until someone picks a track, the music follows the dial.
  if (!state.picked) {
    const year = Number($('year').value), near = (t) => Math.abs(t.year - year) + (t.scene === s.id ? -30 : 0) + (t.scene.split('-')[0] === s.id.split('-')[0] ? -8 : 0);
    useTrack(TRACKS.reduce((a, b) => (near(b) < near(a) ? b : a)));
  }
  refresh(); dress(); describe(); showPreview();
}

// ---- Music ----
let songRun = 0;
function useTrack(t) {
  if (state.track === t) return;
  state.track = t; for (const b of $('tracks').querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset.id === t.id);
  nowPlaying(); if (player.on) startPlaying(350);
}
function nowPlaying(note = '') {
  const [a, b] = state.source === 'track' && state.track ? [state.track.title, state.track.by] : state.source === 'file' && state.song ? [$('title').value.trim() || state.song.file.name, $('artist').value.trim()] : ['', ''];
  const strong = document.createElement('b'); strong.textContent = a;
  $('nowPlaying').replaceChildren(...(note ? [note] : a ? [strong, b ? ` by ${b}` : ''] : state.source === 'tap' ? ['The preview follows the beat you tap'] : ['']));
}
// The song as sound, downloading a free track the first time it is needed.
const fetched = new Map();
async function songNow() {
  if (state.source === 'tap') return null;
  if (state.source === 'file') return state.song;
  const t = state.track;
  if (!t) throw new Error('Pick a track.');
  let pending = fetched.get(t.id);
  if (!pending) {
    pending = (async () => {
      const r = await fetch(trackUrl(t)).catch(() => null); if (!r?.ok) throw new Error("Couldn't load that track. Check your connection and try again.");
      const c = await open(new File([await r.blob()], `${t.id}.mp3`, { type: 'audio/mpeg' }), () => {}, 'song'); await hear(c); c.duration = c.sound.duration; return c;
    })();
    fetched.set(t.id, pending);
    pending.catch(() => { if (fetched.get(t.id) === pending) fetched.delete(t.id); });
  }
  fetched.delete(t.id); fetched.set(t.id, pending); // the one in use is kept longest
  if (fetched.size > 4) { const [old] = fetched.keys(); if (old !== t.id) { fetched.get(old).then(close, () => {}); fetched.delete(old); } }
  return pending;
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
  state.source = value; for (const v of ['track', 'file', 'tap']) $(`from-${v}`).hidden = v !== value;
  stopPlaying(); refresh(); showPreview();
}

const latest = {};
async function take(kind, list) {
  const files = [...list].slice(0, kind === 'song' ? 1 : MAX_CLIPS);
  if (!files.length) return;
  const run = (latest[kind] = {});
  const drop = $(`${kind}Drop`), note = drop.querySelector('span');
  state.uploads++;
  if (kind === 'song') { stopPlaying(); close(state.song); state.song = null; } else { state.videos.forEach(close); state.videos = []; if (monitor) monitor.ready = false; $('previewWrap').classList.add('wait'); }
  drop.classList.remove('ready');
  drop.querySelector('b').textContent = files.length > 1 ? `${files.length} videos` : files[0].name;
  say(note, 'Reading the file');
  refresh();
  let failed = false;
  try {
    const done = [];
    for (const [i, file] of files.entries()) {
      if (files.length > 1) say(note, `Reading ${i + 1} of ${files.length}`);
      const got = await open(file, (t) => say(note, t), kind).catch((e) => { throw new Error(files.length > 1 ? `${file.name}: ${e.message}` : e.message); });
      if (run !== latest[kind]) { close(got); return; }
      if (kind === 'song' ? !got.hasAudio : !got.hasVideo) throw new Error(kind === 'song' ? 'No sound found in that file.' : `${file.name} isn't a video.`);
      if (kind === 'video' && got.duration < 2) throw new Error(`${file.name} is shorter than 2 seconds.`);
      if (kind === 'song') { say(note, 'Listening to it'); await hear(got); got.duration = got.sound.duration; }
      done.push(got);
    }
    const j = done[0];
    if (kind === 'song') { state.song = j; nowPlaying(); } else { state.videos = done; openPreview(j); }
    drop.classList.add('ready');
    say(note, clock(done.reduce((t, d) => t + d.duration, 0)) + (kind === 'video' ? `${list.length > files.length ? `, using the first ${files.length}` : ''}. Tap to change` : ''));
    if (kind === 'song' && !$('title').value && j.tags.title) {
      $('title').value = j.tags.title; $('artist').value = j.tags.artist || '';
      findSong();
    }
  } catch (e) { if (run === latest[kind]) { say(note, e.message, true); failed = kind === 'video'; } }
  finally { state.uploads--; refresh(); if (failed) openDemo(); }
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
    const year = Math.min(Number($('year').max), Math.max(Number($('year').min), s.year));
    $('year').value = year;
    $('place').value = s.place;
    $('style').value = $('styleNote').textContent = '';
    setFx({ titleKind: 'song' }); showScenes(scene.id); nowPlaying();
    const listed = year === s.year ? '' : ` The dial only goes from ${$('year').min} to ${$('year').max}, so it is set to ${year}.`;
    say($('found'), `${s.title} by ${s.artist} ${s.unsure ? `is listed as ${s.year}, but it could be a reissue, so check it` : `came out in ${s.year}`}.${listed} ${scene.match ? "Move the dial if that's wrong." : `Its style has no scene of its own in that decade, so everyday clothes are picked. Choose another if it fits better.`}`);
  } catch (e) { if (run === lookupRun) say($('found'), `${e.message} You can set the year and scene yourself.`, true); }
}

const taps = [];
function tapBeat(e) {
  const now = e.timeStamp; // when the finger landed, even if the page was busy
  if (taps.length && now - taps.at(-1) > 2000) taps.length = 0;
  taps.push(now);
  if (taps.length > 16) taps.shift();
  if (taps.length < 4) { $('tap').textContent = 'Keep tapping'; return; }
  $('bpm').value = Math.min(240, Math.max(40, Math.round((60_000 * (taps.length - 1)) / (now - taps[0]))));
  $('tap').textContent = `${$('bpm').value}, keep tapping`;
  refresh();
}

let stopped = false;
async function make() {
  stopPlaying(); state.busy = true; stopped = false; refresh();
  $('stop').hidden = $('bar').hidden = false; $('make').hidden = true;
  $('bar').value = 0; say($('status'), 'Getting ready');
  // Phones stop the work if the screen goes dark.
  const lock = await navigator.wakeLock?.request('screen').catch(() => null);
  const began = performance.now();
  try {
    const scene = state.scene, track = state.source === 'track' ? state.track : null, silent = state.source === 'tap' || $('sound').value === 'later';
    const [song, place] = await Promise.all([songNow(), placeNow(), loadTitle(scene.look, $('year').value), state.fx.titleFont !== 'scene' && loadFont(state.fx.titleFont)]);
    if (stopped) throw new Error('Stopped.');
    const r = await render({
      clips: state.videos, song, scene, bpm: Number($('bpm').value), silent, shape: state.shape, seconds: Number($('seconds').value), beatsPerCut: Number($('cut').value),
      songStart: startOf(), originalVolume: Number($('orig').value) / 100, reveal: $('reveal').checked, caption: titleMaker(), border: frameMaker(), place, fx: state.fx,
    }, (text, part) => { if (!stopped) { say($('status'), text); $('bar').value = part; } });
    pace = (performance.now() - began) / 1000 / r.duration; store('speed', pace.toFixed(2));
    if ($('player').src) URL.revokeObjectURL($('player').src);
    $('player').src = $('save').href = URL.createObjectURL(r.file);
    say($('facts'), capital([r.bpm && `${Math.round(r.bpm)} beats per minute`, r.count > 1 && `${r.count} shots`, !silent && `song from ${clock(r.songStart)}`].filter(Boolean).join(', ') || 'Ready')
      + (silent ? `. The video starts on a beat, so start the song ${r.songStart == null ? 'on a strong beat' : `at ${clock(r.songStart)}.${Math.floor((r.songStart % 1) * 10)}`} in the other app.` : '.')
      + (place && !r.placed ? ' Nobody was close enough to the camera to move, so it keeps its own background.' : ''));
    $('credit').hidden = !track; $('credit').textContent = track ? `Music: ${track.title} by ${track.by}, ${LICENCES[track.licence]}.${track.licence === 'by' ? ' Copy this line into your post: the maker asks for credit.' : ''}` : '';
    $('share').hidden = !navigator.canShare?.({ files: [r.file] });
    $('share').onclick = () => navigator.share({ files: [r.file] }).catch(() => {});
    state.busy = false; refresh(); say($('status'), 'Done.');
    $('result').showModal(); $('player').play().catch(() => {});
  } catch (e) {
    state.busy = false; refresh();
    if (stopped) say($('status'), 'Stopped.');
    else say($('status'), e.message, true);
  } finally {
    $('stop').hidden = $('bar').hidden = true; $('make').hidden = false;
    lock?.release().catch(() => {});
  }
}

// ---- Putting the page together ----
$('ticks').replaceChildren(...[1920, 1940, 1960, 1980, 2000, 2020].map((y) => {
  const t = Object.assign(document.createElement('span'), { textContent: y });
  t.style.setProperty('--at', (y - 1920) / (2026 - 1920));
  return t;
}));
seg($('shapes'), 'shape', { original: 'As filmed', tall: 'Tall', square: 'Square', wide: 'Wide' }, (v) => { state.shape = v; showPreview(); });
seg($('sources'), 'source', { track: 'Free music', file: 'My song', tap: 'Tap a beat' }, useSource);
buildTabs($('tabs'), (id) => $('preview').classList.toggle('grab', id === 'people'));
for (const r of document.querySelectorAll('[data-group]')) shows.push(buildControls(r, r.dataset.group, () => state.fx, (id, v) => setFx({ [id]: v })));
buildPresets($('presets'), Object.keys(PRESETS), (n) => setFx(usePreset(state.fx, n)));
buildPlaces(); showTracks(); setFx({}); showScenes('disco-70s'); openDemo();
if (missing()) say($('status'), missing(), true);
for (const k of ['video', 'song']) {
  $(k).onchange = (e) => { const files = [...e.target.files]; e.target.value = ''; take(k, files); };
  if ($(k).files.length) take(k, $(k).files); // chosen before the page had finished loading
}
for (const [k, d] of [['video', $('previewWrap')], ['song', $('songDrop')]]) {
  d.ondragover = (e) => { e.preventDefault(); $(`${k}Drop`).classList.add('over'); };
  d.ondragleave = () => $(`${k}Drop`).classList.remove('over');
  d.ondrop = (e) => { e.preventDefault(); $(`${k}Drop`).classList.remove('over'); take(k, e.dataTransfer.files); };
}
$('year').oninput = () => showScenes();
$('trackFind').oninput = showTracks;
$('play').onclick = () => (player.on || $('play').getAttribute('aria-pressed') === 'true' ? stopPlaying() : startPlaying());
$('lookup').onsubmit = (e) => { e.preventDefault(); findSong(); };
$('make').onclick = make;
$('stop').onclick = () => { stopped = true; cancel(); };
$('again').onclick = () => $('result').close();
$('result').onclose = () => $('player').pause();
$('tap').onclick = tapBeat;
$('today').onclick = () => { const on = $('today').getAttribute('aria-pressed') !== 'true'; $('today').setAttribute('aria-pressed', on); $('today').textContent = on ? 'Show back then' : 'Show today'; showPreview(); };
// Leaving mid-way would throw the work away.
addEventListener('beforeunload', (e) => { if (state.busy) { e.preventDefault(); e.returnValue = ''; } });
$('copy').onclick = async () => {
  $('describe').select();
  await navigator.clipboard.writeText($('describe').value);
  $('copy').textContent = 'Copied';
  setTimeout(() => { $('copy').textContent = 'Copy description'; }, 2000);
};
for (const id of ['place', 'changeHair', 'changeSetting']) $(id).oninput = describe;
for (const id of ['cut', 'orig', 'bpm', 'sound']) $(id).oninput = refresh;
for (const id of ['seconds', 'songStart']) $(id).oninput = () => { refresh(); again(); };

// Something may have been typed before this file had loaded.
pickStyle(true);

// Until this file has loaded, a tap would be lost.
$('video').disabled = $('song').disabled = false; refresh();

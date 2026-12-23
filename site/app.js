import { SCENES, pickScene, describeScene } from './lib/eras.js';
import { STYLES } from './lib/more-scenes.js';
import { lookupSong } from './lib/song.js';
import { MAX_CLIPS } from './lib/plan.js';
import { open, close, hear, render, cancel, missing, Preview } from './engine.js';
import { drawTitle, loadTitle, FONT } from './title.js';
import { drawPlace, placeFor, placePicture, PLACE_NAMES, PLACE_LABELS, PLACE_COLOURS } from './backdrops.js';

const $ = (id) => document.getElementById(id);
const state = { videos: [], song: null, scene: null, busy: false, uploads: 0 };
// Seconds of work for each second of video, learned from the last one made on this device.
let pace = Number(localStorage.getItem('speed')) || 2;

const say = (el, text, bad = false) => { el.textContent = text; el.classList.toggle('bad', bad); };
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function refresh() {
  $('yearOut').textContent = $('year').value;
  const secs = Number($('seconds').value);
  const real = Math.min(secs, state.videos.length ? state.videos.reduce((t, v) => t + v.duration, 0) : secs, state.song?.duration ?? secs);
  $('secOut').textContent = `${secs} seconds`;
  $('origOut').textContent = `${$('orig').value}%`;
  $('origWrap').hidden = $('cut').value !== '0' || state.videos.length > 1;
  const bpm = Number($('bpm').value), hasTempo = bpm >= 40 && bpm <= 240;
  $('noSong').hidden = !!state.song;
  $('soundWrap').hidden = $('startWrap').hidden = !state.song;
  const need = !state.videos.length ? (state.song || hasTempo ? 'Add a video.' : 'Add a video and a song to start.') : !state.song && !hasTempo ? 'Add the song, or tap its beat.' : '';
  $('make').disabled = !!need || state.busy || state.uploads > 0;
  if (state.busy || state.uploads) return;
  const wait = Math.ceil((real * pace) / 60);
  say($('status'), need || `${real < secs ? `The video will be ${real.toFixed(1)} seconds, because that's all the video or song you added. ` : ''}This takes roughly ${wait === 1 ? 'a minute' : `${wait} minutes`}, longer on a phone.`);
}

let monitor = null;
const placeFrom = (name) => name && { key: name, draw: (w, h, beat) => placePicture(w, h, name, beat) };
async function showPreview() {
  if (!monitor?.ready) return;
  const today = $('today').getAttribute('aria-pressed') === 'true', scene = state.scene, place = placeFrom(placeName()), caption = titleMaker(), year = $('year').value;
  await loadTitle(scene.look, year);
  if (scene !== state.scene || !monitor?.ready) return;
  monitor.show({ scene, place, shape: $('shape').value, caption, today, bpm: Number($('bpm').value) || 100 });
  $('preview').setAttribute('aria-label', today ? 'A moment from your video as it is today' : `A moment from your video as it would look in ${year}`);
  say($('previewNote'), !place ? '' : monitor.error ? monitor.error.message : monitor.box ? '' : "Nobody is close enough to the camera to move, so it keeps its own background.", !!monitor.error);
}
async function openPreview(clip) {
  $('previewWrap').hidden = false;
  $('previewWrap').classList.add('wait');
  say($('previewNote'), 'Finding the people');
  try {
    monitor ||= new Preview($('preview'));
    if (!await monitor.open(clip)) return;
    $('previewWrap').classList.remove('wait');
    await showPreview();
  } catch (e) { say($('previewNote'), e.message, true); }
}
// The lights and the grain move, unless the visitor asked for less movement.
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
let next = 0;
if (!still) requestAnimationFrame(function step(now) {
  requestAnimationFrame(step);
  if (now < next || document.hidden || state.busy || state.uploads || $('previewWrap').hidden) return;
  // A slow device gets fewer pictures a second, so the page stays quick to the touch.
  next = now + Math.max(38, 6 * (monitor?.tick(now / 1000) || 0));
});

// The place to put people in, or null to leave them where they were filmed.
const placeName = () => ({ scene: placeFor(state.scene), own: null })[$('where').value] ?? (PLACE_LABELS[$('where').value] ? $('where').value : null);
function titleMaker() {
  const kind = $('titleKind').value, look = state.scene.look, year = $('year').value;
  const songName = [$('title').value.trim(), $('artist').value.trim()].filter(Boolean).join(' by ');
  return kind === 'none' ? null : { key: [look, year, kind, songName].join('|'), draw: (w, h, low) => drawTitle(w, h, look, year, kind === 'song' ? songName : '', low) };
}

// The whole page moves to the place and time on the dial.
let shown = '';
function dress() {
  const place = placeFor(state.scene), root = document.documentElement.style;
  root.setProperty('--year', `"${FONT[state.scene.look]}"`);
  const own = $('where').options[0];
  own.textContent = `In this scene: ${PLACE_LABELS[place]}`;
  const box = $('hero').getBoundingClientRect(), k = Math.min(1, 1100 / box.width), size = [Math.round(box.width * k), Math.round(box.height * k)];
  if (shown === `${place}${size}`) return;
  shown = `${place}${size}`;
  ['--bg', '--panel', '--lamp'].forEach((n, i) => root.setProperty(n, PLACE_COLOURS[place][i]));
  document.querySelector('meta[name=theme-color]').content = PLACE_COLOURS[place][0];
  for (const beat of [0, 1]) { const c = $(`art${beat}`); [c.width, c.height] = size; drawPlace(c, place, beat); }
}

function describe() {
  $('describe').value = describeScene(state.scene, { year: Number($('year').value), place: $('place').value, changeHair: $('changeHair').checked, changeSetting: $('changeSetting').checked });
}

let allShown = false;
function showScenes(preferred) {
  const year = Number($('year').value);
  const decade = Math.floor(year / 10) * 10;
  const list = SCENES.filter((s) => s.decade === decade), want = SCENES.find((s) => s.id === preferred);
  if (want && !list.includes(want)) list.unshift(want); // a style borrowed from the next decade
  state.scene = list.find((s) => s.id === (preferred || state.scene?.id)) || list[0];
  // Show a handful first, always with the chosen one among them.
  const at = list.indexOf(state.scene); if (at > 5) list.splice(5, 0, ...list.splice(at, 1));
  $('scenes').replaceChildren(...list.map((s) => {
    const l = document.createElement('label');
    const i = Object.assign(document.createElement('input'), { type: 'radio', name: 'scene', value: s.id, checked: s === state.scene });
    i.onchange = () => { state.scene = s; showDetails(); };
    l.append(i, s.label); l.hidden = list.indexOf(s) > 5 && !allShown;
    return l;
  }));
  if (list.length > 6 && !allShown) {
    const more = Object.assign(document.createElement('button'), { type: 'button', className: 'quiet', textContent: `${list.length - 6} more` });
    more.onclick = () => { allShown = true; $('scenes').querySelectorAll('label').forEach((l) => { l.hidden = false; }); $('scenes').querySelectorAll('input')[6].focus(); more.remove(); };
    $('scenes').append(more);
  }
  const on = $('scenes').querySelector(':checked')?.parentElement;
  if (on) $('scenes').scrollLeft = on.offsetLeft - ($('scenes').clientWidth - on.offsetWidth) / 2;
  showDetails();
}
function showDetails() {
  const s = state.scene;
  $('details').replaceChildren(...[['Clothes', s.wardrobe], ['Hair', s.hair], ['Place', s.setting], ['Crowd', s.crowd]].flatMap(([k, v]) => {
    const t = document.createElement('dt'), d = document.createElement('dd');
    t.textContent = k; d.textContent = v[0].toUpperCase() + v.slice(1);
    return [t, d];
  }));
  refresh();
  dress();
  describe();
  showPreview();
}

const latest = {};
async function take(kind, list) {
  const files = [...list].slice(0, kind === 'song' ? 1 : MAX_CLIPS);
  if (!files.length) return;
  const run = (latest[kind] = {});
  const drop = $(`${kind}Drop`), note = drop.querySelector('span');
  state.uploads++;
  if (kind === 'song') { close(state.song); state.song = null; } else { state.videos.forEach(close); state.videos = []; if (monitor) monitor.ready = false; $('previewWrap').hidden = true; }
  drop.classList.remove('ready');
  drop.querySelector('b').textContent = files.length > 1 ? `${files.length} videos` : files[0].name;
  say(note, 'Reading the file');
  refresh();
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
    if (kind === 'song') state.song = j;
    else { state.videos = done; openPreview(j); }
    drop.classList.add('ready');
    say(note, clock(done.reduce((t, d) => t + d.duration, 0)) + (kind === 'video' && list.length > files.length ? `, using the first ${files.length}` : ''));
    if (kind === 'song' && !$('title').value && j.tags.title) {
      $('title').value = j.tags.title; $('artist').value = j.tags.artist || '';
      findSong();
    }
  } catch (e) { if (run === latest[kind]) say(note, e.message, true); }
  finally { state.uploads--; refresh(); }
}

// ---- Picking a style by name ----
$('styles').append(...STYLES.map((s) => new Option('', s.name)));
const plain = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9&]+/g, ' ').trim();
function pickStyle(final) {
  const q = plain($('style').value); if (!q) { say($('styleNote'), ''); return; }
  const names = STYLES.map((s) => [plain(s.name), s]), hit = names.find(([n]) => n === q) || (final && (names.find(([n]) => n.startsWith(q)) || names.find(([n]) => n.includes(q))));
  if (hit) { $('year').value = hit[1].year; $('found').textContent = ''; showScenes(hit[1].id); say($('styleNote'), `${hit[1].name}, ${hit[1].year}. Move the dial for another year.`); } else if (final) say($('styleNote'), "That style isn't in the list yet. Try a broader name, or pick a scene below.", true);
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
    $('titleKind').value = 'song'; $('style').value = $('styleNote').textContent = '';
    showScenes(scene.id);
    say($('found'), `${s.title} by ${s.artist} ${s.unsure ? `is listed as ${s.year}, but it could be a reissue, so check it` : `came out in ${s.year}`}. ${scene.match ? "Move the dial if that's wrong." : `Its style has no scene of its own in that decade, so everyday clothes are picked. Choose another if it fits better.`}`);
  } catch (e) { if (run === lookupRun) say($('found'), `${e.message} You can set the year and scene yourself below.`, true); }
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
  state.busy = true; stopped = false; $('result').hidden = true; refresh();
  $('stop').hidden = $('bar').hidden = false;
  $('bar').value = 0;
  // Phones stop the work if the screen goes dark.
  const lock = await navigator.wakeLock?.request('screen').catch(() => null);
  const began = performance.now();
  try {
    const start = $('songStart').value, scene = state.scene, place = placeName();
    await loadTitle(scene.look, year);
    const r = await render({
      clips: state.videos, song: state.song, scene, bpm: Number($('bpm').value), silent: $('sound').value === 'later',
      shape: $('shape').value, seconds: Number($('seconds').value), beatsPerCut: Number($('cut').value),
      songStart: start === '' ? null : Number(start), originalVolume: Number($('orig').value) / 100, reveal: $('reveal').checked,
      caption: titleMaker(), place: placeFrom(place),
    }, (text, part) => { if (!stopped) { say($('status'), text); $('bar').value = part; } });
    pace = (performance.now() - began) / 1000 / r.duration;
    localStorage.setItem('speed', pace.toFixed(2));
    if ($('player').src) URL.revokeObjectURL($('player').src);
    $('player').src = $('save').href = URL.createObjectURL(r.file);
    const silent = !state.song || $('sound').value === 'later';
    say($('facts'), [r.bpm && `${Math.round(r.bpm)} beats per minute`, r.count > 1 && `${r.count} shots`, !silent && `song from ${clock(r.songStart)}`].filter(Boolean).join(', ')
      + (silent ? `. The video starts on a beat, so start the song ${r.songStart == null ? 'on a strong beat' : `at ${clock(r.songStart)}.${Math.floor((r.songStart % 1) * 10)}`} in the other app.` : '.')
      + (place && !r.placed ? " Nobody was close enough to the camera to move, so it keeps its own background." : ''));
    $('share').hidden = !navigator.canShare?.({ files: [r.file] });
    $('share').onclick = () => navigator.share({ files: [r.file] }).catch(() => {});
    $('result').hidden = false;
    state.busy = false; refresh();
    say($('status'), 'Done.');
    $('result').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  } catch (e) {
    state.busy = false; refresh();
    if (!stopped) say($('status'), e.message, true);
  } finally {
    $('stop').hidden = $('bar').hidden = true;
    lock?.release().catch(() => {});
  }
}

$('ticks').replaceChildren(...[1920, 1940, 1960, 1980, 2000, 2020].map((y) => {
  const t = Object.assign(document.createElement('span'), { textContent: y });
  t.style.setProperty('--at', (y - 1920) / (2026 - 1920));
  return t;
}));
$('where').append(new Option('', 'scene'), new Option('Where I filmed them', 'own'), ...PLACE_NAMES.map((n) => new Option(PLACE_LABELS[n][0].toUpperCase() + PLACE_LABELS[n].slice(1), n)));
showScenes('disco-70s');
if (missing()) say($('status'), missing(), true);
new ResizeObserver(dress).observe($('hero'));
// The lights change on the beat, unless the visitor asked for less movement.
if (!still) setInterval(() => { if (!document.hidden && !state.busy) document.querySelector('.art').classList.toggle('off'); }, 900);
for (const k of ['video', 'song']) {
  $(k).onchange = (e) => take(k, e.target.files);
  if ($(k).files.length) take(k, $(k).files); // chosen before the page had finished loading
  const d = $(`${k}Drop`);
  d.ondragover = (e) => { e.preventDefault(); d.classList.add('over'); };
  d.ondragleave = () => d.classList.remove('over');
  d.ondrop = (e) => { e.preventDefault(); d.classList.remove('over'); take(k, e.dataTransfer.files); };
}
$('year').oninput = () => showScenes();
$('lookup').onsubmit = (e) => { e.preventDefault(); findSong(); };
$('make').onclick = make;
$('stop').onclick = () => { stopped = true; cancel(); };
$('tap').onclick = tapBeat;
$('today').onclick = () => { const on = $('today').getAttribute('aria-pressed') !== 'true'; $('today').setAttribute('aria-pressed', on); $('today').textContent = on ? 'Show back then' : 'Show today'; showPreview(); };
// Leaving mid-way would throw the work away.
addEventListener('beforeunload', (e) => { if (state.busy) e.preventDefault(); });
$('copy').onclick = async () => {
  $('describe').select();
  await navigator.clipboard.writeText($('describe').value);
  $('copy').textContent = 'Copied';
  setTimeout(() => { $('copy').textContent = 'Copy description'; }, 2000);
};
for (const id of ['where', 'shape', 'titleKind']) $(id).onchange = showPreview;
for (const id of ['place', 'changeHair', 'changeSetting']) $(id).oninput = describe;
for (const id of ['seconds', 'cut', 'orig', 'bpm', 'sound']) $(id).oninput = refresh;

// Something may have been typed before this file had loaded.
pickStyle(true);

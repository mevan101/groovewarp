import { SCENES, pickScene, describeScene } from './lib/eras.js';
import { lookupSong } from './lib/song.js';
import { MAX_CLIPS } from './lib/pipeline.js';
import { look, render, cancel, openPreview, preview } from './browser.js';
import { drawTitle } from './title.js';

const $ = (id) => document.getElementById(id);
const state = { videos: [], song: null, scene: null, busy: false, uploads: 0 };
// Seconds of work for each second of video, learned from the last one made on this device.
let pace = Number(localStorage.getItem('pace')) || 3;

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

// Only the newest request matters: turning the dial asks for many.
let wanted = null, drawing = false;
async function showPreview() {
  if (!state.videos.length) { $('previewWrap').hidden = true; return; }
  const today = $('today').getAttribute('aria-pressed') === 'true', scene = state.scene;
  wanted = { name: today ? 'today' : scene.look, year: today ? '' : $('year').value };
  if (drawing) return;
  drawing = true;
  try {
    while (wanted) {
      const { name, year } = wanted;
      wanted = null;
      const got = await preview(name);
      if (!got || !state.videos.length) break;
      const old = $('preview').src;
      Object.assign($('preview'), { src: got.url, width: got.size[0], height: got.size[1], alt: year ? `A moment from your video, filmed as in ${year}` : 'A moment from your video as it is today' });
      if (old) URL.revokeObjectURL(old);
      $('previewWrap').hidden = false;
    }
  } catch { $('previewWrap').hidden = true; } // only an extra: making the video still works
  finally { drawing = false; }
}

function describe() {
  $('describe').value = describeScene(state.scene, { year: Number($('year').value), place: $('place').value, changeHair: $('changeHair').checked, changeSetting: $('changeSetting').checked });
}

function showScenes(preferred) {
  const year = Number($('year').value);
  const decade = Math.floor(year / 10) * 10;
  const list = SCENES.filter((s) => s.decade === decade);
  state.scene = list.find((s) => s.id === (preferred || state.scene?.id)) || list[0];
  $('scenes').replaceChildren(...list.map((s) => {
    const l = document.createElement('label');
    const i = Object.assign(document.createElement('input'), { type: 'radio', name: 'scene', value: s.id, checked: s === state.scene });
    i.onchange = () => { state.scene = s; showDetails(); };
    l.append(i, s.label);
    return l;
  }));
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
  if (kind === 'song') state.song = null; else state.videos = [];
  drop.classList.remove('ready');
  drop.querySelector('b').textContent = files.length > 1 ? `${files.length} videos` : files[0].name;
  say(note, 'Reading the file. The first time takes a little longer.');
  refresh();
  try {
    const done = [];
    for (const [i, file] of files.entries()) {
      if (files.length > 1) say(note, `Reading ${i + 1} of ${files.length}`);
      const got = await look(file).catch((e) => { throw new Error(files.length > 1 ? `${file.name}: ${e.message}` : e.message); });
      if (run !== latest[kind]) return;
      if (kind === 'song' ? !got.hasAudio : !got.hasVideo) throw new Error(kind === 'song' ? 'No sound found in that file.' : `${file.name} isn't a video.`);
      if (kind === 'video' && got.duration < 2) throw new Error(`${file.name} is shorter than 2 seconds.`);
      done.push({ ...got, file });
    }
    const j = done[0];
    if (kind === 'song') state.song = j;
    else { state.videos = done; openPreview(j.file, j).then(showPreview).catch(() => {}); }
    drop.classList.add('ready');
    say(note, clock(done.reduce((t, d) => t + d.duration, 0)) + (kind === 'video' && list.length > files.length ? `, using the first ${files.length}` : ''));
    if (kind === 'song' && !$('title').value && j.tags.title) {
      $('title').value = j.tags.title; $('artist').value = j.tags.artist || '';
      findSong();
    }
  } catch (e) { if (run === latest[kind]) say(note, e.message, true); }
  finally { state.uploads--; refresh(); }
}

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
    $('titleKind').value = 'song';
    showScenes(scene.id);
    say($('found'), `${s.title} by ${s.artist} ${s.unsure ? `is listed as ${s.year}, but it could be a reissue, so check it` : `came out in ${s.year}`}. ${scene.match ? "Move the dial if that's wrong." : `Its style has no scene of its own in that decade, so everyday clothes are picked. Choose another if it fits better.`}`);
  } catch (e) { if (run === lookupRun) say($('found'), `${e.message} You can set the year and scene yourself below.`, true); }
}

const taps = [];
function tapBeat() {
  const now = performance.now();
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
    const start = $('songStart').value, scene = state.scene, year = $('year').value, kind = $('titleKind').value;
    const songName = [$('title').value.trim(), $('artist').value.trim()].filter(Boolean).join(' by ');
    const r = await render({
      videos: state.videos.map((v) => v.file), song: state.song?.file, bpm: Number($('bpm').value), silent: $('sound').value === 'later',
      shape: $('shape').value, look: scene.look, seconds: Number($('seconds').value), beatsPerCut: Number($('cut').value),
      songStart: start === '' ? null : Number(start), originalVolume: Number($('orig').value) / 100, reveal: $('reveal').checked,
      caption: kind === 'none' ? null : (w, h) => drawTitle(w, h, scene.look, year, kind === 'song' ? songName : ''),
    }, (text, part) => { if (!stopped) { say($('status'), text); $('bar').value = part; } });
    pace = (performance.now() - began) / 1000 / r.duration;
    localStorage.setItem('pace', pace.toFixed(2));
    if ($('player').src) URL.revokeObjectURL($('player').src);
    $('player').src = $('save').href = URL.createObjectURL(r.file);
    const silent = !state.song || $('sound').value === 'later';
    say($('facts'), [r.bpm && `${Math.round(r.bpm)} beats per minute`, r.cuts > 1 && `${r.cuts} shots`, !silent && `song from ${clock(r.songStart)}`].filter(Boolean).join(', ')
      + (silent ? `. The video starts on a beat, so start the song ${r.songStart == null ? 'on a strong beat' : `at ${clock(r.songStart)}.${Math.floor((r.songStart % 1) * 10)}`} in the other app.` : '.'));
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
showScenes('disco-70s');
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
for (const id of ['place', 'changeHair', 'changeSetting']) $(id).oninput = describe;
for (const id of ['seconds', 'cut', 'orig', 'bpm', 'sound']) $(id).oninput = refresh;

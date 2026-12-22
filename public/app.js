const $ = (id) => document.getElementById(id);
const state = { videos: [], song: null, scene: null, busy: false, uploads: 0 };
let cfg;

async function api(path, body) {
  const r = await fetch(path, body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json();
  if (!r.ok) throw new Error(j.error);
  return j;
}
const say = (el, text, bad = false) => { el.textContent = text; el.classList.toggle('bad', bad); };
const isAi = () => $('aiMode').checked;
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function refresh() {
  $('yearOut').textContent = $('year').value;
  const secs = Number($('seconds').value);
  const real = Math.min(secs, state.videos.length ? state.videos.reduce((t, v) => t + v.duration, 0) : secs, state.song?.duration ?? secs);
  $('secOut').textContent = `${secs} seconds`;
  $('origOut').textContent = `${$('orig').value}%`;
  $('origWrap').hidden = $('cut').value !== '0' || state.videos.length > 1;
  $('aiOptions').hidden = !isAi();
  const cost = `$${(Math.max(cfg.minCents, Math.ceil(real) * cfg.centsPerSecond) / 100).toFixed(2)}`;
  $('make').textContent = isAi() ? `Make the video, about ${cost}` : 'Make the video';
  const over = $('prompt').value.length - cfg.promptRoom;
  say($('promptHint'), over > 0 ? `${over} characters too long.` : 'Always added: keep faces, bodies and movement as filmed, and keep clothing modest.', over > 0);
  const need = !state.videos.length && !state.song ? 'Add a video and a song to start.' : !state.videos.length ? 'Add a video.' : !state.song ? 'Add the song.'
    : isAi() && over > 0 ? 'Shorten the instructions.' : isAi() && !$('consent').checked ? 'Tick the box above to confirm everyone agreed.'
    : cfg.public && !$('rights').checked ? 'Confirm that you may use the video and song.' : '';
  $('make').disabled = !!need || state.busy || state.uploads > 0;
  if (!state.busy && !state.uploads) say($('status'), need || (real < secs ? `The video will be ${real.toFixed(1)} seconds, because that's all the video or song you added.` : 'Ready.'));
}

let promptRun = 0;
async function writePrompt() {
  const run = ++promptRun;
  const { prompt, description } = await api('/api/prompt', { scene: state.scene.id, year: Number($('year').value), place: $('place').value, changeHair: $('changeHair').checked, changeSetting: $('changeSetting').checked });
  if (run === promptRun) { $('prompt').value = prompt; $('describe').value = description; refresh(); }
}

function showScenes(preferred) {
  const year = Number($('year').value);
  const decade = Math.floor(year / 10) * 10;
  const list = cfg.scenes.filter((s) => s.decade === decade);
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
  writePrompt().catch((e) => say($('status'), e.message, true));
}

const latest = {};
async function take(kind, list) {
  const files = [...list].slice(0, kind === 'song' ? 1 : cfg.maxClips);
  if (!files.length) return;
  const run = (latest[kind] = {});
  const drop = $(`${kind}Drop`), note = drop.querySelector('span');
  state.uploads++;
  if (kind === 'song') state.song = null; else state.videos = [];
  drop.classList.remove('ready');
  drop.querySelector('b').textContent = files.length > 1 ? `${files.length} videos` : files[0].name;
  say(note, 'Reading the file');
  refresh();
  try {
    const done = [];
    for (const [i, file] of files.entries()) {
      if (files.length > 1) say(note, `Reading ${i + 1} of ${files.length}`);
      const r = await fetch(`/api/upload?kind=${kind}`, { method: 'POST', body: file });
      const got = await r.json();
      if (run !== latest[kind]) return;
      if (!r.ok) throw new Error(files.length > 1 ? `${file.name}: ${got.error}` : got.error);
      done.push(got);
    }
    const j = done[0];
    if (kind === 'song') state.song = j; else state.videos = done;
    drop.classList.add('ready');
    say(note, clock(done.reduce((t, d) => t + d.duration, 0)) + (kind === 'video' && list.length > files.length ? `, using the first ${files.length}` : ''));
    if (kind === 'song' && !$('title').value && j.title) {
      $('title').value = j.title; $('artist').value = j.artist;
      findSong();
    }
  } catch (e) { if (run === latest[kind]) say(note, e.message, true); }
  finally { state.uploads--; refresh(); }
}

async function findSong() {
  say($('found'), 'Looking it up');
  try {
    const s = await api('/api/song', { title: $('title').value, artist: $('artist').value });
    $('year').value = s.year;
    $('place').value = s.place;
    showScenes(s.scene);
    say($('found'), `${s.title} by ${s.artist} ${s.unsure ? `is listed as ${s.year}, which may be a reissue date` : `came out in ${s.year}`}. ${s.matched ? "Move the dial if that's wrong." : `Its style has no scene of its own in that decade, so everyday clothes are picked. Choose another if it fits better.`}`);
  } catch (e) { say($('found'), e.message, true); }
}

async function make() {
  state.busy = true; $('result').hidden = true; refresh();
  say($('status'), 'Starting');
  try {
    const start = $('songStart').value;
    const { id } = await api('/api/jobs', {
      videos: state.videos.map((v) => v.id), shape: $('shape').value, song: state.song.id, scene: state.scene.id, seconds: Number($('seconds').value),
      beatsPerCut: Number($('cut').value), songStart: start === '' ? null : Number(start), originalVolume: Number($('orig').value) / 100,
      ai: isAi(), consent: $('consent').checked, rights: $('rights').checked, prompt: $('prompt').value,
    });
    let job;
    do {
      await new Promise((r) => setTimeout(r, 1000));
      job = await api(`/api/jobs/${id}`);
      say($('status'), job.status);
    } while (job.state === 'working');
    if (job.state === 'failed') throw new Error(job.error);
    $('player').src = $('save').href = job.url;
    say($('facts'), [`Song from ${clock(job.songStart)}`, job.bpm && `${Math.round(job.bpm)} beats per minute`, job.cuts > 1 && `${job.cuts} shots`].filter(Boolean).join(', '));
    $('result').hidden = false;
    state.busy = false; refresh();
    say($('status'), 'Done.');
    $('result').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  } catch (e) { state.busy = false; refresh(); say($('status'), e.message, true); }
}

cfg = await api('/api/config');
$('ticks').replaceChildren(...[1920, 1940, 1960, 1980, 2000, 2020].map((y) => {
  const t = Object.assign(document.createElement('span'), { textContent: y });
  t.style.setProperty('--at', (y - 1920) / (2026 - 1920));
  return t;
}));
$('seconds').max = cfg.maxSeconds;
if (cfg.public) {
  $('rightsWrap').hidden = $('privacy').hidden = false;
  $('privacy').querySelector('p').textContent = `Only you can open your files here. They are deleted after ${cfg.keepMinutes} minutes, so save your video.`;
  $('forget').onclick = async () => {
    try { await api('/api/forget', {}); location.reload(); } catch (e) { say($('status'), e.message, true); }
  };
}
if (!cfg.ai) { $('aiMode').disabled = true; $('aiNote').textContent = `Changes clothes, hair and setting. ${cfg.public ? 'Coming later.' : 'Needs a Runway API key: see the README.'}`; }
showScenes('disco-70s');
for (const k of ['video', 'song']) {
  $(k).onchange = (e) => take(k, e.target.files);
  const d = $(`${k}Drop`);
  d.ondragover = (e) => { e.preventDefault(); d.classList.add('over'); };
  d.ondragleave = () => d.classList.remove('over');
  d.ondrop = (e) => { e.preventDefault(); d.classList.remove('over'); take(k, e.dataTransfer.files); };
}
$('year').oninput = () => showScenes();
$('lookup').onsubmit = (e) => { e.preventDefault(); findSong(); };
$('make').onclick = make;
$('copy').onclick = async () => {
  $('describe').select();
  await navigator.clipboard.writeText($('describe').value);
  $('copy').textContent = 'Copied';
  setTimeout(() => { $('copy').textContent = 'Copy description'; }, 2000);
};
for (const id of ['place', 'changeHair', 'changeSetting']) $(id).oninput = writePrompt;
for (const id of ['seconds', 'cut', 'orig', 'prompt', 'consent', 'rights']) $(id).oninput = refresh;
for (const r of document.querySelectorAll('[name=mode]')) r.onchange = refresh;

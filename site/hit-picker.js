// The list of hits, and how to use one without breaking anyone's rights. Both pages use it.
import { listenToRoom } from './ear.js';
import { fillRange } from './controls.js';

const make = (tag, props = {}, ...inside) => { const e = Object.assign(document.createElement(tag), props); e.append(...inside); return e; };
const MOST = 60, FEW = 8;

// `onPick(hit)` when a song is chosen, `onBeat({ bpm, beat })` while the microphone hears it, `onQuiet()` when listening ends.
// `onFree(track)` plays a record that is old enough to be free.
// `steps(hit)` gives what this page says about using it: [text, element or null] for each step.
export function hitPicker(root, { year, onPick, onFree, onBeat, onQuiet = () => {}, steps, live = false }) {
  let hits = null, at = year, hit = null, ear = null, loading = null, whole = false;
  const find = make('input', { type: 'search', placeholder: 'Song, singer or year', autocomplete: 'off' }), dial = make('input', { type: 'range', min: 1920, max: 2024, value: at }), title = make('output'), rest = make('button', { type: 'button', className: 'quiet' }), list = make('ul', { className: 'tracks' }), card = make('div', { className: 'hit', hidden: true });
  // The video page has a year dial of its own, so there this is only a heading.
  const years = make(live ? 'label' : 'p', { className: 'years' }, 'Hits of ', title, ...(live ? [dial] : [])); dial.setAttribute('aria-label', 'Year of the hits'); rest.onclick = () => { whole = true; show(); };
  root.replaceChildren(make('label', { className: 'find' }, 'Find a hit', find), make('p', { className: 'note', textContent: live ? 'A hit sets the year and the scene. Play it out loud, and everything here moves to it.' : 'A hit sets the year, the scene and the speed. You add the real song in TikTok or Instagram afterwards, because this site has no right to copy it. For music that plays right here, pick Free music.' }), card, years, list, rest);

  const row = (h, mixed) => {
    const b = make('button', { type: 'button', className: mixed ? '' : 'plain' }, ...(mixed ? [make('i', { textContent: h.year })] : []), h.title, make('small', { textContent: hits.freeRecord(h) ? `${h.by}. Plays here` : h.by })); b.hit = h; b.setAttribute('aria-pressed', h === hit); b.onclick = () => choose(h); return make('li', {}, b);
  };
  const load = async () => { try { hits ||= await (loading ||= import('./lib/hits.js')); } catch { loading = null; } return hits; };
  async function show() {
    if (!await load()) { list.replaceChildren(make('li', { className: 'none', textContent: "Couldn't load the list. Check your connection and try again." })); return; }
    at = Math.min(hits.LAST, Math.max(hits.FIRST, at)); title.textContent = at; dial.value = at; fillRange(dial);
    const mixed = !!find.value.trim(), all = hits.findHits(find.value, at, MOST), some = whole || all.length <= FEW + 3 ? all : all.slice(0, FEW); if (hit && all.includes(hit) && !some.includes(hit)) some.push(hit);
    list.replaceChildren(...some.map((h) => row(h, mixed))); years.hidden = mixed; rest.hidden = some.length >= all.length; rest.textContent = `Show all ${all.length}`;
    if (!all.length) list.append(make('li', { className: 'none', textContent: "That one isn't in the list. Play it out loud under Beat, or add your own file under My song." }));
    else if (all.length === MOST && rest.hidden) list.append(make('li', { className: 'none', textContent: 'Type more to see fewer.' }));
  }
  function choose(h) { hush(); hit = h; at = h.year; onPick(h); drawCard(); for (const b of list.querySelectorAll('button')) b.setAttribute('aria-pressed', b.hit === h); card.scrollIntoView({ block: 'nearest', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); }
  function drawCard() {
    card.hidden = !hit; if (!hit) return;
    const links = make('p', { className: 'links' }, 'Play it on ', ...Object.entries(hits.playAt(hit)).flatMap(([name, href], i) => [i ? ', ' : '', make('a', { href, target: '_blank', rel: 'noopener noreferrer', textContent: name })]));
    const close = make('button', { type: 'button', className: 'quiet', textContent: 'Pick another' }); close.onclick = () => { hush(); hit = null; card.hidden = true; onPick(null); show(); };
    const free = hits.freeRecord(hit), top = [make('h2', { textContent: hit.title }), make('p', { textContent: `${hit.by}, ${hit.year}` })];
    if (free) { // old enough to belong to everyone, so nothing has to be added later
      const play = make('button', { type: 'button', textContent: free.same ? 'Play the real record here' : 'Play a free record of it here' }); play.onclick = () => { hush(); onFree(free.track); };
      card.replaceChildren(...top, play, make('p', { className: 'note', textContent: `This record is free to use. It is by ${free.track.by}. In the United States, records from 1925 and earlier are in the public domain. Other countries can differ.` }), close); return;
    }
    card.replaceChildren(...top, make('ol', {}, ...steps(hit, links).map((s) => make('li', {}, ...s))),
      make('details', {}, make('summary', { textContent: "Why doesn't it play here?" }), make('p', { textContent: 'The song and the recording belong to the people who made them. Copies, covers and instrumentals need their permission too, and naming the artist is not enough. So this site only knows facts about hits: the title, the singer, the year and the speed.' })), close);
  }

  // The button that listens, with a line that says what it hears.
  function listener() {
    const b = make('button', { type: 'button', textContent: 'Listen for the beat' }), line = make('p', { className: 'note' }); line.setAttribute('role', 'status');
    b.onclick = async () => {
      if (ear) { hush(); return; }
      let mine = null, over = false; const end = () => { over = true; mine?.stop(); if (ear?.end === end) ear = null; b.textContent = 'Listen for the beat'; b.setAttribute('aria-pressed', false); onQuiet(); };
      ear = { end }; b.textContent = 'Stop listening'; b.setAttribute('aria-pressed', true); line.classList.remove('bad'); line.textContent = 'Play the song out loud.';
      try {
        let same = 0, last = 0;
        mine = await listenToRoom((x) => {
          if (over) return; if (!x) { end(); return; }
          if (x.bpm) onBeat(x);
          line.textContent = x.bpm ? `${Math.round(x.bpm)} beats per minute.${live ? ' Everything moves with it now.' : ' Got it.'}` : x.quiet ? 'It hears nothing. Turn the music up, or bring it closer.' : x.seconds < 18 ? 'Listening. This can take 20 seconds.' : "It can't find a clear beat yet. Turn it up, or tap the beat instead.";
          // The video only needs the speed. Live, it keeps following.
          same = x.bpm && Math.abs(x.bpm / last - 1) < 0.01 ? same + 1 : 0; last = x.bpm; if (!live && same >= 2) end();
        });
        if (over) mine.stop();
      } catch (e) { end(); line.textContent = e.message; line.classList.add('bad'); }
    };
    return [b, line];
  }
  function hush() { ear?.end(); }

  let typing = 0; find.oninput = () => { whole = false; clearTimeout(typing); typing = setTimeout(show, 120); };
  dial.oninput = () => { at = Number(dial.value); show(); };
  return {
    listener, hush, redraw: drawCard,
    get hit() { return hit; }, get free() { return hit && hits?.freeRecord(hit); },
    // The year on the page's own dial.
    turn(y) { if (y === at && list.children.length) return; at = y; whole = false; if (!hit || !find.value) show(); },
    // A hit from saved work, which can come before the list is there.
    async pick(h) { hush(); hit = h; if (await load() && hit === h) drawCard(); }, clear() { hush(); hit = null; card.hidden = true; }, show,
  };
}

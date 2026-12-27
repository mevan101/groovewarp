// Builds the sliders, menus and colours for one group of settings, and tells `onChange` when one moves.
import { GROUPS, DEFAULTS } from './lib/settings.js';
import { ITEMS, SLOTS, PLAIN, outfit, suits } from './lib/wardrobe.js';
const make = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const fill = (i) => i.style.setProperty('--done', `${((i.value - i.min) / (i.max - i.min)) * 100}%`);
export const fillRange = fill;

// Turns every .page on the screen into a tab.
export function buildTabs(root, onShow = () => {}) {
  const pages = [...document.querySelectorAll('.page')], tab = (p) => document.getElementById(`tab-${p.id.slice(5)}`);
  root.append(...pages.map((p, i) => {
    const b = make('button', { type: 'button', id: `tab-${p.id.slice(5)}`, textContent: p.dataset.tab, tabIndex: i ? -1 : 0 });
    for (const [k, v] of Object.entries({ role: 'tab', 'aria-selected': !i, 'aria-controls': p.id })) b.setAttribute(k, v);
    p.setAttribute('role', 'tabpanel'); p.setAttribute('aria-labelledby', b.id);
    b.onclick = () => { for (const q of pages) { q.hidden = q !== p; tab(q).setAttribute('aria-selected', q === p); tab(q).tabIndex = q === p ? 0 : -1; } p.parentElement.scrollTop = 0; onShow(p.id.slice(5), true); };
    b.onkeydown = (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { const t = tab(pages[(i + d + pages.length) % pages.length]); t.click(); t.focus(); } };
    return b;
  }));
  return (id) => document.getElementById(`tab-${id}`).click();
}
// One picture to pick from a set.
export function card(name, value, text, picture, checked, on) {
  const r = make('input', { type: 'radio', name, value, checked }), l = make('label', {}, r, make('span', { textContent: text }));
  r.onchange = () => on(value); if (picture) l.style.backgroundImage = `url(${picture})`; else l.className = 'plain'; return l;
}
// The little picture of something to wear, cut out of a sheet with 8 to a row. Shirts, suits and dresses have a sheet of their own.
const NAMES = Object.keys(ITEMS), SHEETS = [NAMES.filter((id) => ITEMS[id].slot !== 'body'), NAMES.filter((id) => ITEMS[id].slot === 'body')];
export function itemPicture(id) { const cloth = ITEMS[id].slot === 'body', n = SHEETS[cloth ? 1 : 0].indexOf(id), e = make('i', { className: cloth ? 'item cloth' : 'item' }); e.style.backgroundPosition = `${((n % 8) / 7) * 100}% ${(Math.floor(n / 8) / (cloth ? 3 : 4)) * 100}%`; return e; }
export const naked = (w) => Object.keys(SLOTS).every((k) => w[k] === 'none');
// A row of things to wear for each part of the body. `set` gets what changed. Returns what shows the rows for a scene and year:
// what suits those comes first, then the rest, nearest years first.
export function buildWardrobe(box, set) {
  const $ = (id) => document.getElementById(id);
  box.replaceChildren(...Object.entries(SLOTS).map(([slot, name]) => {
    const part = make('div'), row = make('div', { className: 'cards wear', id: `slot-${slot}` }); row.setAttribute('role', 'radiogroup'); row.setAttribute('aria-label', name); part.append(make('h2', { textContent: name }), row); return part;
  }));
  let now = PLAIN;
  $('undress').onclick = () => set(naked(now) ? { ...PLAIN } : Object.fromEntries(Object.keys(SLOTS).map((k) => [k, 'none'])));
  $('ownColour').onchange = (e) => set({ colour: e.target.checked ? $('wearColour').value : '' }); $('wearColour').oninput = (e) => set({ colour: e.target.value });
  return ({ scene, year, who = 0, choice, mix = 0 }) => {
    now = choice; const by = suits(scene, year), example = Object.fromEntries(outfit(scene, year, who, now, mix).map((w) => [ITEMS[w.id].slot, w.id]));
    for (const slot of Object.keys(SLOTS)) {
      const away = (id) => { const t = ITEMS[id], k = by[slot].indexOf(id); return k >= 0 ? k - 100 : Math.max(0, t.from - year, year - t.to); };
      const row = $(`slot-${slot}`), ids = NAMES.filter((id) => ITEMS[id].slot === slot).sort((a, b) => away(a) - away(b)), x = row.scrollLeft, key = `${ids}|${example[slot]}`;
      if (row.dataset.key !== key) {
        row.dataset.key = key;
        row.replaceChildren(...[...(slot === 'lip' ? [] : [['scene', 'Suits the scene', example[slot]]]), ['none', slot === 'body' ? 'As filmed' : 'Nothing'], ...ids.map((id) => [id, ITEMS[id].label, id])].map(([v, text, pic]) => {
          const c = card(`wear-${slot}`, v, text, null, false, (got) => set({ [slot]: got })); if (pic) { c.className = ''; c.prepend(itemPicture(pic)); } return c;
        }));
        row.scrollLeft = x;
      }
      for (const i of row.querySelectorAll('input')) i.checked = i.value === now[slot];
    }
    $('ownColour').checked = !!now.colour; $('wearColourWrap').hidden = !now.colour; if (now.colour) $('wearColour').value = now.colour;
    $('undress').textContent = naked(now) ? 'Dress for the scene' : 'As they were';
  };
}
export function buildPresets(root, names, on) { root.append(...names.map((n) => { const b = make('button', { type: 'button', textContent: n }); b.onclick = () => on(n); return b; })); }

export function buildControls(root, group, get, onChange, skip = []) {
  const list = GROUPS[group].filter((c) => !skip.includes(c.id)), parts = list.map((c) => {
    const out = make('output'); let input;
    if (c.options) input = make('select', {}, ...c.options.map(([v, t]) => new Option(t, v)));
    else if (c.colour) input = make('input', { type: 'color' });
    else if (c.lines) input = make('textarea', { maxLength: c.max, rows: 4, placeholder: c.hint || '' });
    else if (c.text) input = make('input', { maxLength: c.max || 60, autocomplete: 'off' });
    else input = make('input', { type: 'range', min: c.min, max: c.max });
    input.id = `fx-${c.id}`;
    const row = make('label', {}, c.label, ...(input.type === 'range' ? [out] : []), input);
    input.oninput = () => { onChange(c.id, typeof c.value === 'number' ? Number(input.value) : input.value); show(); };
    const show = () => {
      const all = get(); if (input.value !== String(all[c.id])) input.value = all[c.id];
      out.textContent = input.value; if (input.type === 'range') fill(input);
      // A control that would do nothing right now stays out of the way.
      row.hidden = (c.id === 'hero' && document.body.dataset.mode !== 'hero') || (c.id === 'change' && all.way !== 'mine') || (c.id === 'blur' && all.way === 'mine' && document.body.classList.contains('live')) || (c.id === 'outlineColour' && all.outline === 'none') || (c.id === 'extraPower' && all.extra === 'none') || (c.id === 'beatPower' && all.beat === 'none') || (c.id === 'facePower' && ['none', 'glasses'].includes(all.face)) || (c.id === 'titleText' && all.titleKind !== 'own') || (group === 'title' && c.id !== 'titleKind' && all.titleKind === 'none') || (group === 'words' && c.id !== 'words' && !all.words.trim());
    };
    return { row, show };
  });
  const reset = make('button', { type: 'button', className: 'quiet', textContent: 'Reset these' });
  reset.onclick = () => { for (const c of list) onChange(c.id, DEFAULTS[c.id]); };
  root.append(...parts.map((p) => p.row), ...(['hero', 'mine'].includes(group) ? [] : [reset]));
  return () => parts.forEach((p) => p.show());
}

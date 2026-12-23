// Builds the sliders, menus and colours for one group of settings, and tells `onChange` when one moves.
import { GROUPS, DEFAULTS } from './lib/settings.js';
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
    b.onclick = () => { for (const q of pages) { q.hidden = q !== p; tab(q).setAttribute('aria-selected', q === p); tab(q).tabIndex = q === p ? 0 : -1; } p.parentElement.scrollTop = 0; onShow(p.id.slice(5)); };
    b.onkeydown = (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { const t = tab(pages[(i + d + pages.length) % pages.length]); t.click(); t.focus(); } };
    return b;
  }));
}
// One picture to pick from a set.
export function card(name, value, text, picture, checked, on) {
  const r = make('input', { type: 'radio', name, value, checked }), l = make('label', {}, r, make('span', { textContent: text }));
  r.onchange = () => on(value); if (picture) l.style.backgroundImage = `url(${picture})`; else l.className = 'plain'; return l;
}
export function buildPresets(root, names, on) { root.append(...names.map((n) => { const b = make('button', { type: 'button', textContent: n }); b.onclick = () => on(n); return b; })); }

export function buildControls(root, group, get, onChange, skip = []) {
  const list = GROUPS[group].filter((c) => !skip.includes(c.id)), parts = list.map((c) => {
    const out = make('output'); let input;
    if (c.options) input = make('select', {}, ...c.options.map(([v, t]) => new Option(t, v)));
    else if (c.colour) input = make('input', { type: 'color' });
    else if (c.text) input = make('input', { maxLength: 60, autocomplete: 'off' });
    else input = make('input', { type: 'range', min: c.min, max: c.max });
    input.id = `fx-${c.id}`;
    const row = make('label', {}, c.label, ...(input.type === 'range' ? [out] : []), input);
    input.oninput = () => { onChange(c.id, typeof c.value === 'number' ? Number(input.value) : input.value); show(); };
    const show = () => {
      const all = get(); if (input.value !== String(all[c.id])) input.value = all[c.id];
      out.textContent = input.value; if (input.type === 'range') fill(input);
      // A control that would do nothing right now stays out of the way.
      row.hidden = (c.id === 'outlineColour' && all.outline === 'none') || (c.id === 'extraPower' && all.extra === 'none') || (c.id === 'beatPower' && all.beat === 'none') || (c.id === 'facePower' && ['none', 'glasses'].includes(all.face)) || (c.id === 'titleText' && all.titleKind !== 'own') || (group === 'title' && c.id !== 'titleKind' && all.titleKind === 'none');
    };
    return { row, show };
  });
  const reset = make('button', { type: 'button', className: 'quiet', textContent: 'Reset these' });
  reset.onclick = () => { for (const c of list) onChange(c.id, DEFAULTS[c.id]); };
  root.append(...parts.map((p) => p.row), reset);
  return () => parts.forEach((p) => p.show());
}

import test from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { TRACKS, LICENCES } from '../site/lib/music.js';
import { DEFAULTS, PRESETS, tidy, usePreset } from '../site/lib/settings.js';
import { placeFor, PLACE_NAMES } from '../site/backdrops.js';
import { SCENES, describeScene, pickScene } from '../site/lib/eras.js';
import { LOOKS } from '../site/lib/looks.js';
import { findBeats, RATE } from '../site/lib/beats.js';
import { planCuts, planShots } from '../site/lib/plan.js';
import { STYLES } from '../site/lib/more-scenes.js';
import { lookupSong } from '../site/lib/song.js';
import { dir, ff, click, pcm } from './helpers.js';

test('every scene has a valid look and a full description', () => {
  for (const s of SCENES) {
    assert.ok(LOOKS[s.look], s.id);
    const d = describeScene(s, { year: 1999, place: 'Lagos' });
    assert.ok(d.includes('1999 in Lagos') && d.includes(s.setting) && !d.includes('undefined'), s.id);
  }
});

test('songs land in the right scene', () => {
  for (const [y, g, id] of [[1977, ['disco', 'pop'], 'disco-70s'], [1977, ['punk'], 'punk-70s'], [1965, ['soul', 'motown'], 'soul-60s'], [1991, ['grunge', 'rock'], 'grunge-90s'],
    [1994, ['Hip-Hop/Rap'], 'hiphop-90s'], [1986, ['Metal'], 'metal-80s'], [2004, ['pop punk', 'emo'], 'emo-00s'], [1973, ['reggae'], 'reggae-70s'], [1973, ['Country'], 'country-70s'], [1964, ['Rock'], 'beat-60s'], [1978, ['Hindi', 'Bollywood'], 'bollywood-70s'], [2012, ['K-Pop', 'Pop'], 'kpop-10s'], [1984, ['J-Pop'], 'citypop-80s'], [1996, ['Pop'], 'pop-90s'],
    [2009, ['Country'], 'country-00s'], [2017, ['Pop Latino'], 'latin-10s'], [1977, ['punk', 'rock', 'new wave', 'art punk', 'progressive rock', 'glam rock', 'art rock'], 'punk-70s'], [1973, ['Rock', 'Worldwide', 'persian'], 'persian-70s'], [1985, ['Polka'], 'everyday-80s'], [1952, ['tango'], 'everyday-50s'], [1992, ['drum and bass'], 'jungle-90s'], [1991, ['zouk'], 'zouk-80s'], [2022, ['Amapiano'], 'amapiano-20s'], [1957, ['Doo Wop'], 'doowop-50s'], [1975, ['Funk', 'soul'], 'funk-70s'], [2021, [], 'everyday-20s'], [1912, ['Jazz'], 'jazz-20s'], [2024, ['Pop'], 'modern-20s']])
    assert.equal(pickScene(y, g).id, id, `${y} ${g}`);
});

test('every listed style opens on its own scene, in the right decade and a fitting place', () => {
  assert.equal(new Set(SCENES.map((s) => s.id)).size, SCENES.length);
  assert.equal(new Set(STYLES.map((s) => s.name)).size, STYLES.length);
  for (const { name, year, id } of STYLES) {
    const s = SCENES.find((x) => x.id === id); assert.ok(s, `${name}: ${id}`);
    assert.equal(s.decade, Math.floor(year / 10) * 10, name);
  }
});

test('several clips all appear and never run past their end', () => {
  const beats = Array.from({ length: 60 }, (_, i) => i * 0.5);
  for (const [durs, len] of [[[20, 20, 20], 12], [[2, 60], 20], [[2.5, 3, 2], 7.5], [[5, 5], 9]]) {
    for (const per of [0, 2, 4]) {
      const shots = planShots(durs, len, beats, per);
      const n = shots.flat().reduce((t, c) => t + c.end - c.start, 0);
      assert.ok(Math.abs(n - len * 30) <= 1, `${durs} ${n}`);
      shots.forEach((s, i) => { assert.ok(s.length); s.forEach((c) => assert.ok(c.start >= 0 && c.end <= durs[i] * 30 && c.end > c.start, JSON.stringify([durs, len, per, s]))); });
    }
  }
});

test('song lookup: first release, exact title, right artist, country clue', async () => {
  const fake = async (u) => {
    if (u.includes('/artist?')) return { artists: [{ id: 'A1', score: 100, name: '竹内', country: 'JP', aliases: [{ name: 'Band' }], tags: [{ name: 'city pop', count: 3 }] }] };
    if (u.includes('/recording?')) {
      assert.ok(decodeURIComponent(u).includes('arid:A1'));
      return { recordings: [{ title: 'Söng', 'first-release-date': '1984-03-25' }, { title: 'Song Two', 'first-release-date': '1971' }] };
    }
    return { results: [{ trackName: 'Song - 2017 Remaster', artistName: 'Band', releaseDate: '2017-01-01', primaryGenreName: 'Pop' }, { trackName: 'Son', artistName: 'Band', releaseDate: '1960' }, { trackName: 'Song', artistName: 'Someone Else', releaseDate: '1950' }] };
  };
  assert.deepEqual(await lookupSong('Song', 'Band', fake, 0), { title: 'Söng', artist: '竹内', year: 1984, genres: ['Pop', 'city pop', 'japanese'], unsure: true, place: 'Japan' });
  const shop = (dates) => async (u) => (u.includes('itunes') ? { results: [{ trackName: 'Song', artistName: 'Band', releaseDate: '1969-01-01' }] }
    : u.includes('/artist?') ? { artists: [] } : { recordings: dates.map((d) => ({ title: 'Song', 'first-release-date': d })) });
  const year = async (dates) => { const { year: y, unsure } = await lookupSong('Song', 'Band', shop(dates), 0); return [y, unsure]; };
  assert.deepEqual(await year(['1983', '1975', '1991']), [1975, false], 'a wrong shop date is ignored');
  assert.deepEqual(await year(['1983']), [1969, true]);
  await assert.rejects(lookupSong('Song', 'Band', async () => { throw new Error('down'); }, 0), /reach/);
});

test('finds tempo and beat positions', () => {
  for (const [bpm, off] of [[112, 0.2], [90, 0.35], [128, 0.1], [140, 0.3]]) {
    const f = join(dir, 'c.wav');
    ff('-f', 'lavfi', '-i', click(bpm, off), f);
    const r = findBeats(pcm(f));
    assert.ok(Math.abs(r.bpm - bpm) < 1, `${bpm} got ${r.bpm}`);
    const period = 60 / bpm;
    for (const b of r.beats) {
      const d = (((b - off) % period) + period) % period;
      assert.ok(Math.min(d, period - d) < 0.05, `${bpm}: beat at ${b} is off by ${d}`);
    }
  }
  assert.equal(findBeats(new Float32Array(RATE * 5)).bpm, null);
  const tone = Float32Array.from({ length: RATE * 5 }, (_, i) => 0.4 * Math.sin((2 * Math.PI * 220 * i) / RATE));
  assert.equal(findBeats(tone).bpm, null, 'a steady tone is not a beat');
});

test('cuts keep the length, stay in order and cover the source', () => {
  const cuts = planCuts(60, 10, Array.from({ length: 20 }, (_, i) => i * 0.5), 4);
  assert.equal(cuts.reduce((n, c) => n + c.end - c.start, 0), 300);
  cuts.slice(1).forEach((c, i) => assert.ok(c.start >= cuts[i].end));
  assert.equal(cuts.at(-1).end, 1800);
});

test('every free track names a real scene from its time, a licence and a credit, and its file is there', () => {
  const credits = readFileSync(new URL('../site/music/CREDITS.md', import.meta.url), 'utf8');
  assert.ok(TRACKS.length >= 50);
  for (const t of TRACKS) {
    const s = SCENES.find((x) => x.id === t.scene);
    assert.ok(s, `${t.id}: ${t.scene}`); assert.equal(s.decade, Math.floor(t.year / 10) * 10, t.id);
    assert.ok(LICENCES[t.licence] && t.bpm > 60 && t.bpm < 180, t.id);
    assert.ok(statSync(new URL(`../site/music/${t.id}.mp3`, import.meta.url)).size > 200_000, t.id);
    assert.ok(credits.includes(`| ${t.title} | ${t.by} |`), `${t.id} has no credit`);
  }
});

test('every scene has a place with all its pictures', () => {
  const used = new Set(SCENES.map(placeFor));
  for (const p of PLACE_NAMES) { assert.ok(used.has(p), p); for (const f of ['small', 'wide-0', 'wide-1', 'tall-0', 'tall-1']) assert.ok(existsSync(new URL(`../site/places/${p}-${f}.webp`, import.meta.url)), `${p}-${f}`); }
});

test('settings survive saving, and wrong ones are put right', () => {
  assert.deepEqual(tidy(null), { ...DEFAULTS });
  for (const name of Object.keys(PRESETS)) { const s = usePreset(DEFAULTS, name); assert.deepEqual(tidy(JSON.parse(JSON.stringify(s))), s, name); }
  const odd = tidy({ size: 9999, look: 'nonsense', outlineColour: 'red', copies: '2', titleText: 'x'.repeat(500) });
  assert.deepEqual([odd.size, odd.look, odd.outlineColour, odd.copies, odd.titleText.length], [200, 'scene', DEFAULTS.outlineColour, 2, 60]);
});

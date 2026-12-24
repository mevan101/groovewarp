// Big songs of every year: only facts about them. The recordings belong to their makers and are not on this site.
import { LIST } from './hit-list.js';
import { TRACKS } from './music.js';

// One line for each year: title ~ who ~ scene ~ beats per minute, if known.
export const HITS = LIST.trim().split('\n').flatMap((line) => line.slice(5).split('|').map((x) => { const [title, by, scene, bpm] = x.split('~'); return { title, by, scene, year: Number(line.slice(0, 4)), bpm: Number(bpm) || 0 }; }));
export const FIRST = HITS[0].year, LAST = HITS.at(-1).year;

const plain = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’.]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
// A record from 1925 or earlier is free in the United States, and some of those play right here.
const OLD = new Map(TRACKS.filter((t) => t.licence === 'pd' && t.year <= 1925).map((t) => [plain(t.title), t]));
export function freeRecord(h) { const track = h.year <= 1926 && OLD.get(plain(h.title)); return track ? { track, same: plain(track.by).includes(plain(h.by)) } : null; }
let index = null;
// The hits of a year, or whatever matches the words: a title, a singer, a year or a decade such as "80s".
export function findHits(text, year, most = 60) {
  const words = plain(text).split(' ').filter(Boolean); if (!words.length) return HITS.filter((h) => h.year === Math.min(LAST, Math.max(FIRST, year)));
  index ||= HITS.map((h) => ` ${plain(`${h.title} ${h.by}`)} ${h.year} ${Math.floor(h.year / 10) * 10}s ${String(Math.floor(h.year / 10) * 10).slice(2)}s`);
  const all = HITS.filter((h, i) => words.every((w) => index[i].includes(` ${w}`)));
  const start = plain(text); return all.sort((a, b) => (plain(b.title) === start) - (plain(a.title) === start) || (plain(b.by) === start) - (plain(a.by) === start) || a.year - b.year).slice(0, most);
}
// Where to play the real thing. These open the other site's own search.
export const playAt = (h) => { const q = encodeURIComponent(`${h.title} ${h.by}`); return { YouTube: `https://www.youtube.com/results?search_query=${q}`, Spotify: `https://open.spotify.com/search/${q}`, 'Apple Music': `https://music.apple.com/search?term=${q}` }; };

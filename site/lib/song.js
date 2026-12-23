// Finds when a song first came out and what scene it belonged to.
const get = async (url) => {
  const r = await fetch(url, { signal: AbortSignal.timeout(10_000) });
  if (!r.ok) throw new Error(`${new URL(url).host} answered ${r.status}`);
  return r.json();
};
const quote = (t) => `"${t.replace(/["\\]/g, ' ')}"`;

// "Song (Live) - 2011 Remaster" and "Söng" both compare equal to "song".
const plain = (s = '') => s.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/[([].*?[)\]]/g, ' ').replace(/ - .*(remaster|version|mix|edit|live|mono|stereo).*$/, ' ').replace(/[^\p{L}\p{N}]+/gu, '');

// Words the scene list understands, for artists whose genre tags don't say where they're from.
const ORIGIN = { KR: 'korean', JP: 'japanese', CN: 'chinese mandopop', TW: 'chinese mandopop', HK: 'cantopop', IR: 'persian', TR: 'turkish', EG: 'egypt arabic', LB: 'lebanese arabic', SA: 'arabic', DZ: 'rai arabic', MA: 'arabic', TN: 'arabic',
  IN: 'indian', PK: 'indian', BD: 'bengali', NG: 'african', GH: 'african', SN: 'african', ML: 'african', CD: 'african', CM: 'african', KE: 'african', ZA: 'african', ET: 'african', BR: 'brazil', FR: 'french', IT: 'italian',
  MX: 'latin mexican', CU: 'latin', CO: 'latin', PR: 'latin', DO: 'latin', PA: 'latin', AR: 'latin', CL: 'latin', PE: 'latin', VE: 'latin' };
const countryName = new Intl.DisplayNames('en', { type: 'region' });

const MB = 'https://musicbrainz.org/ws/2';
const q = encodeURIComponent;
let lastMb = 0;
async function musicbrainz(fetchJson, path, gapMs) {
  // It often answers 503 "busy, try again", so wait a little longer each time.
  for (let tries = 1; ; tries++) {
    await new Promise((r) => setTimeout(r, Math.max(0, lastMb + gapMs * tries - Date.now())));
    lastMb = Date.now();
    try { return await fetchJson(`${MB}/${path}`); }
    catch (e) { if (tries === 5) throw e; }
  }
}
const tagsOf = (x) => [...(x?.tags || [])].filter((t) => t.count > 0).sort((a, b) => b.count - a.count).map((t) => t.name);

export async function lookupSong(title, artist, fetchJson = get, gapMs = 1100) {
  const itunes = fetchJson(`https://itunes.apple.com/search?entity=song&limit=25&term=${q(`${title} ${artist}`)}`).catch((e) => { return null; });
  let who = null, recs = [], reached = false;
  try {
    // Finding the artist first also matches names written in another alphabet.
    if (artist) {
      const { artists = [] } = await musicbrainz(fetchJson, `artist?fmt=json&limit=5&query=${q(quote(artist))}`, gapMs);
      who = artists.find((a) => a.score >= 90) || null;
    }
    const by = who ? ` AND arid:${who.id}` : artist ? ` AND artist:${quote(artist)}` : '';
    const found = await musicbrainz(fetchJson, `recording?fmt=json&limit=100&query=${q(`recording:${quote(title)}${by}`)}`, gapMs);
    reached = true;
    recs = (found.recordings || []).filter((r) => plain(r.title) === plain(title));
    const lead = recs[0]?.['artist-credit']?.[0];
    if (!artist && lead) {
      recs = recs.filter((r) => r['artist-credit']?.[0]?.name === lead.name);
      if (lead.artist?.id) who = await musicbrainz(fetchJson, `artist/${lead.artist.id}?fmt=json&inc=tags`, gapMs);
    }
  } catch (e) { if (!artist && recs.length) reached = true; }
  const it = await itunes;
  if (!reached && !it) throw new Error("Couldn't reach the song databases.");

  const names = [artist, who?.name, ...(who?.aliases || []).map((a) => a.name)].filter(Boolean).map(plain).filter(Boolean);
  const sameArtist = (n) => !names.length || names.some((w) => plain(n).includes(w) || w.includes(plain(n)));
  let tracks = (it?.results || []).filter((t) => plain(t.trackName) === plain(title) && sameArtist(t.artistName));
  if (!names.length && tracks.length) tracks = tracks.filter((t) => t.artistName === tracks[0].artistName);

  // Reissues and remasters carry late dates, so the earliest date is the real one.
  // Shop dates are sometimes too early as well, so they don't count once several recordings agree
  // the song is known.
  const yearsOf = (dates) => dates.map((d) => parseInt(d, 10)).filter((y) => y > 1890);
  const known = yearsOf(recs.map((r) => r['first-release-date']));
  const sure = known.length >= 3;
  const years = sure ? known : [...known, ...yearsOf(tracks.map((t) => t.releaseDate))];
  if (!years.length) {
    if (!reached || !it) throw new Error('The song databases are busy. Try again in a minute.');
    return null;
  }
  const genres = [...new Set([...recs.flatMap(tagsOf), ...tracks.map((t) => t.primaryGenreName), ...tagsOf(who).slice(0, 6)].filter(Boolean))].slice(0, 12);
  const hint = ORIGIN[who?.country];
  return {
    title: recs[0]?.title || tracks[0].trackName,
    artist: who?.name || recs[0]?.['artist-credit']?.[0]?.name || tracks[0].artistName,
    year: Math.min(...years),
    genres: hint ? [...genres, hint] : genres,
    unsure: !sure,
    place: hint ? countryName.of(who.country) : '',
  };
}

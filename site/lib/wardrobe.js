// Everything people can wear, and who wore what when. The models are in wardrobe/ and dress.js puts them on.
// slot: only one thing per slot is worn. sits: the part of the face it is lined up with. base: the colour of the part
// that can be recoloured. from/to: the years it was around.
const it = (slot, label, base, from, to, o = {}) => ({ slot, label, base, from, to, sits: { head: 'brow', eyes: 'eyes', neck: 'jaw', lip: 'lip' }[slot], ...(slot === 'head' ? { grow: 1.05, pivot: [0, 6.6, -2.5] } : {}), ...o });
export const ITEMS = {
  cloche: it('head', 'Cloche hat', [0.42, 0.12, 0.2], 1920, 1934), featherband: it('head', 'Feather headband', [0.08, 0.07, 0.09], 1920, 1930), boater: it('head', 'Straw boater', [0.86, 0.72, 0.46], 1920, 1965),
  tophat: it('head', 'Top hat', [0.045, 0.045, 0.055], 1920, 1945), fedora: it('head', 'Fedora', [0.34, 0.24, 0.17], 1925, 2026), flatcap: it('head', 'Flat cap', [0.36, 0.33, 0.27], 1920, 2026),
  headscarf: it('head', 'Tied headscarf', null, 1940, 1969), pillbox: it('head', 'Pillbox hat', [0.86, 0.42, 0.55], 1955, 1968), cowboy: it('head', 'Cowboy hat', [0.62, 0.45, 0.29], 1935, 2026),
  flowers: it('head', 'Flower crown', null, 1960, 2026), sweatband: it('head', 'Sweatband', null, 1976, 1988), bucket: it('head', 'Bucket hat', [0.16, 0.3, 0.52], 1984, 2026),
  capback: it('head', 'Cap, backwards', [0.1, 0.12, 0.2], 1988, 2010), cap: it('head', 'Baseball cap', [0.75, 0.1, 0.12], 1985, 2026), trucker: it('head', 'Trucker cap', [0.12, 0.2, 0.42], 1999, 2012),
  beanie: it('head', 'Beanie', [0.2, 0.22, 0.27], 1990, 2026), headphones: it('head', 'Big headphones', [0.1, 0.1, 0.11], 1972, 2026),
  round: it('eyes', 'Round tinted', null, 1965, 2026), cateye: it('eyes', 'Cat-eye', [0.62, 0.05, 0.12], 1950, 1966), browline: it('eyes', 'Browline', [0.1, 0.055, 0.03], 1947, 1965), wayfarer: it('eyes', 'Black shades', [0.045, 0.042, 0.045], 1956, 2026),
  oversized: it('eyes', 'Oversized', [0.42, 0.2, 0.07], 1966, 1980), aviator: it('eyes', 'Aviators', [0.93, 0.73, 0.36], 1970, 2026), shutter: it('eyes', 'Shutter shades', [0.95, 0.2, 0.55], 1980, 2015),
  slim: it('eyes', 'Slim shades', [0.045, 0.042, 0.045], 1994, 2026), rimless: it('eyes', 'Rimless tinted', [0.8, 0.8, 0.83], 1998, 2008), thick: it('eyes', 'Thick frames', [0.045, 0.042, 0.045], 1958, 2020),
  pearls: it('neck', 'Long pearls', null, 1920, 2026), bowtie: it('neck', 'Bow tie', [0.62, 0.06, 0.09], 1920, 2026), neckerchief: it('neck', 'Neck scarf', [0.2, 0.42, 0.7], 1935, 1978), medallion: it('neck', 'Medallion', null, 1970, 1982),
  chain: it('neck', 'Gold chain', null, 1980, 2026), choker: it('neck', 'Choker', [0.05, 0.05, 0.06], 1992, 2026),
  pencil: it('lip', 'Pencil', [0.1, 0.07, 0.05], 1925, 1958), handlebar: it('lip', 'Handlebar', [0.2, 0.12, 0.07], 1900, 1930), seventies: it('lip', 'Seventies', [0.17, 0.1, 0.06], 1967, 1984),
  hoops: it('ear', 'Gold hoops', null, 1968, 2026, { sits: 'eyes' }),
};
export const SLOTS = { head: 'On the head', eyes: 'Glasses', neck: 'Around the neck', ear: 'Earrings', lip: 'Moustache' };
export const PLAIN = Object.freeze({ head: 'scene', eyes: 'scene', neck: 'scene', ear: 'scene', lip: 'none', colour: '' });

// The scenes already say what people wore, so what they wear here is read from that.
const WORDS = [
  ['cloche', /cloche/], ['featherband', /flapper|drop-waist beaded|feather boa|beaded evening/], ['boater', /straw hats/], ['tophat', /top hat|white bow ties/], ['fedora', /fedora|trilby|felt hats|wide-brim hats|wide felt|pork-pie|narrow-brim|kangol|church hats/],
  ['flatcap', /flat caps|newsboy/], ['headscarf', /headscar|victory rolls|bandanas/], ['pillbox', /pillbox/], ['cowboy', /cowboy hat|western hat|western shirt|pearl-snap|bolo|rhinestone/], ['flowers', /flowers? (?:in|crown)|crowns?\b|tie-dye|flower garlands|with (?:a |red )?flowers?/],
  ['sweatband', /sweatband|headbands|leotard|leg warmers/], ['bucket', /bucket hat/], ['capback', /fitted caps|new era|baggy|skate/], ['cap', /dad caps|\bcaps\b(?! )|varsity/], ['trucker', /trucker/], ['beanie', /beanie/], ['headphones', /headphone/],
  ['round', /round (?:tinted )?(?:sun)?glasses|tinted glasses|granny/], ['cateye', /cat-eye|full circle skirts|circle skirts|clip-on earrings/], ['browline', /horn-rimmed|slim-cut suits|cardigan/], ['wayfarer', /dark glasses|retro sunglasses|leather jacket|sunglasses at night|black narrow ties/], ['oversized', /oversized sunglasses|big-frame|large sunglasses|star-shaped|platform/],
  ['aviator', /aviator|mirrored sunglasses|wide[- ]collar/], ['shutter', /shutter shades|neon/], ['slim', /tiny sunglasses|wraparound|vinyl|slip dress/], ['rimless', /rimless|tinted sunglasses|velour|low-rise/], ['thick', /thick.{0,12}glasses|skinny jeans|plaid shirts/],
  ['pearls', /pearl (?:neck|ear)|bead (?:strands|necklaces)|beaded necklaces|long bead|sheath dress/], ['bowtie', /bow ties|tuxedo|dinner jacket/], ['neckerchief', /neckerchief|neck scar|kerchief|cravat|sailor/], ['medallion', /medallion|open.{0,14}shirt|wide-collar|halter/], ['chain', /chains|gold jewellery|layered jewellery/], ['choker', /choker/],
  ['hoops', /hoop|door-knocker|gold earrings|big earrings|statement earrings/],
];
// What was usual in each decade, for scenes that don't say.
const USUAL = {
  1920: 'cloche flatcap boater featherband pearls bowtie', 1930: 'fedora cloche flatcap pearls bowtie neckerchief', 1940: 'fedora headscarf flatcap pearls bowtie', 1950: 'headscarf fedora cateye browline wayfarer pearls neckerchief', 1960: 'pillbox headscarf cateye thick wayfarer pearls neckerchief',
  1970: 'fedora flatcap oversized aviator round medallion neckerchief', 1980: 'bucket sweatband wayfarer aviator chain hoops', 1990: 'bucket cap capback slim wayfarer choker chain', 2000: 'trucker cap beanie rimless aviator chain hoops', 2010: 'beanie cap headphones wayfarer round chain choker', 2020: 'bucket cap beanie slim aviator chain choker',
};
// Nobody wears these to a concert hall.
const FORMAL = /tuxedo|gowns?\b|black suits|dark suits|tailcoat|concert black|robes|church|evening/, STREET = new Set('bucket cap capback trucker beanie sweatband headphones slim rimless chain shutter'.split(' '));
const known = new Map();
// The things that suit a scene, by slot, best first. What it says comes first, then what was usual in those years.
export function suits(scene, year = scene.decade) {
  const decade = Math.min(2020, Math.max(1920, Math.floor(year / 10) * 10)), key = `${scene.id}|${decade}`; if (known.has(key)) return known.get(key);
  const text = `${scene.wardrobe}, ${scene.hair}`.toLowerCase(), fits = (id) => !FORMAL.test(text) || !STREET.has(id);
  const said = WORDS.filter(([, r]) => r.test(text)).map(([id]) => id).filter((id) => fits(id) && decade >= ITEMS[id].from - 10 && decade <= ITEMS[id].to), usual = USUAL[decade].split(' ').filter(fits);
  const by = Object.fromEntries(Object.keys(SLOTS).map((slot) => { const a = said.filter((id) => ITEMS[id].slot === slot), b = usual.filter((id) => ITEMS[id].slot === slot && !a.includes(id)); return [slot, slot === 'ear' || a.length > 1 ? [...a, ...(slot === 'ear' ? b : [])] : [...a, ...b].slice(0, 3)]; }));
  known.set(key, by); return by;
}
// What one person wears. `choice` says 'scene', 'none' or an item for each slot. `who` is their number, and `mix` goes up
// each time someone asks for other clothes. Two people next to each other never get the same hat if there is another.
export function outfit(scene, year, who = 0, choice = PLAIN, mix = 0) {
  const by = suits(scene, year), k = who + mix, wear = [];
  for (const slot of Object.keys(SLOTS)) {
    const v = choice[slot] || 'scene', list = by[slot];
    // Everything at once is fancy dress: when it's left to us, some go without glasses, some without anything around the neck and some without a hat.
    const id = v === 'scene' ? (slot === 'lip' || !list.length || (slot === 'eyes' && k % 3 === 1) || (slot === 'neck' && k % 3 === 2) || (slot === 'head' && k % 4 === 3) || (slot === 'ear' && k % 2 === 0) ? null : list[(slot === 'head' ? k : k + (k >> 1)) % list.length]) : v === 'none' ? null : v;
    if (id && ITEMS[id]?.slot === slot) wear.push({ id, colour: choice.colour && ITEMS[id].base ? choice.colour : '' });
  }
  return wear;
}
export function tidyWear(saved) {
  const list = (Array.isArray(saved) ? saved : []).slice(0, 7).map((w) => w && { ...PLAIN, ...Object.fromEntries(Object.keys(SLOTS).filter((s) => ['scene', 'none'].includes(w[s]) || ITEMS[w[s]]?.slot === s).map((s) => [s, w[s]])), colour: /^#[0-9a-f]{6}$/i.test(w.colour) ? w.colour : '' });
  return list[0] ? list : [{ ...PLAIN }];
}

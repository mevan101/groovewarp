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
// The clothes themselves. These aren't models: tailor.js draws the cloth over what people already wear. kind: which of its
// drawings, colours: up to four, the first can be picked. legs: only given to people in trousers (true) or with bare legs (false).
const N = null, WHITE = [0.95, 0.94, 0.91], JEANS = [0.25, 0.35, 0.52];
export const CLOTHS = {
  pinstripe: { kind: 2, legs: true, colours: [[0.2, 0.23, 0.34], WHITE, [0.58, 0.12, 0.16], [0.82, 0.84, 0.92]] }, tweed: { kind: 3, legs: true, colours: [[0.55, 0.44, 0.31], WHITE, [0.24, 0.36, 0.25], [0.26, 0.17, 0.11]] },
  dinner: { kind: 1, legs: true, colours: [[0.085, 0.085, 0.105], WHITE, N, N] }, beads: { kind: 4, legs: false, colours: [[0.1, 0.12, 0.15], [0.95, 0.77, 0.42], [0.12, 0.6, 0.54]] },
  breton: { kind: 19, colours: [WHITE, [0.1, 0.14, 0.3], N, [0.13, 0.16, 0.27]] }, meadow: { kind: 6, colours: [[0.14, 0.18, 0.34], [0.94, 0.72, 0.74], [0.95, 0.92, 0.85], [0.3, 0.52, 0.36]] },
  work: { kind: 24, colours: [[0.42, 0.55, 0.7], WHITE, N, [0.33, 0.27, 0.2]] }, plaid: { kind: 12, colours: [[0.7, 0.13, 0.12], [0.12, 0.13, 0.2], [0.93, 0.86, 0.6]] },
  spots: { kind: 5, colours: [[0.78, 0.08, 0.12], WHITE, [0.07, 0.07, 0.09]] }, varsity: { kind: 20, colours: [[0.12, 0.2, 0.46], [0.93, 0.89, 0.8], [0.95, 0.78, 0.2], WHITE] },
  biker: { kind: 16, colours: [[0.075, 0.07, 0.075], [0.78, 0.78, 0.8], N, WHITE] }, leopard: { kind: 22, colours: [[0.82, 0.6, 0.34], [0.55, 0.33, 0.15], [0.1, 0.06, 0.04]] },
  narrow: { kind: 1, legs: true, colours: [[0.36, 0.38, 0.43], WHITE, [0.06, 0.06, 0.07], N] }, mod: { kind: 17, colours: [[0.95, 0.94, 0.9], [0.88, 0.14, 0.13], [0.98, 0.78, 0.1], [0.06, 0.06, 0.07]] },
  daisies: { kind: 7, colours: [[0.93, 0.36, 0.12], [0.98, 0.83, 0.2], [0.93, 0.2, 0.5], [0.42, 0.62, 0.18]] }, tiedye: { kind: 8, colours: [[0.93, 0.18, 0.4], [0.98, 0.76, 0.12], [0.1, 0.62, 0.62], [0.42, 0.16, 0.62]] },
  curves: { kind: 9, colours: [[0.4, 0.17, 0.07], [0.95, 0.5, 0.1], [0.98, 0.8, 0.42], [0.72, 0.13, 0.08]] }, satin: { kind: 24, colours: [[0.78, 0.47, 0.1], [0.98, 0.86, 0.55], N, [0.1, 0.07, 0.09]] },
  cream: { kind: 1, legs: true, colours: [[0.93, 0.9, 0.82], [0.07, 0.06, 0.08], N, N] }, sequins: { kind: 10, colours: [[0.72, 0.5, 0.16], [1, 0.93, 0.68]] }, silver: { kind: 10, colours: [[0.5, 0.52, 0.6], [1, 1, 1]] },
  shapes: { kind: 11, colours: [[0.96, 0.95, 0.93], [0.98, 0.2, 0.55], [0.05, 0.72, 0.75], [0.98, 0.82, 0.1]] }, acid: { kind: 15, colours: [[0.36, 0.49, 0.68], [0.9, 0.72, 0.4], N, [0.95, 0.25, 0.5]] }, pastel: { kind: 1, colours: [[0.55, 0.82, 0.82], [0.96, 0.62, 0.68], N, N] },
  blocks: { kind: 17, colours: [[0.05, 0.6, 0.6], [0.45, 0.16, 0.62], [0.96, 0.24, 0.55], [0.96, 0.95, 0.95]] }, denim: { kind: 14, colours: [JEANS, [0.88, 0.62, 0.28], N, WHITE] },
  flannel: { kind: 13, colours: [[0.62, 0.1, 0.1], [0.09, 0.09, 0.12], [0.85, 0.8, 0.7], [0.09, 0.09, 0.1]] }, camo: { kind: 21, colours: [[0.46, 0.47, 0.32], [0.23, 0.3, 0.17], [0.32, 0.23, 0.15], [0.1, 0.11, 0.09]] },
  velour: { kind: 18, colours: [[0.9, 0.36, 0.58], [0.97, 0.95, 0.95]] }, galaxy: { kind: 23, colours: [[0.05, 0.05, 0.16], [0.36, 0.12, 0.55], [0.1, 0.45, 0.7], [1, 1, 1]] }, zipped: { kind: 18, colours: [[0.36, 0.37, 0.4], [0.88, 0.88, 0.9]] },
};
const worn = (label, from, to, id) => { ITEMS[id] = { slot: 'body', label, base: CLOTHS[id].colours[0], from, to }; };
for (const [id, label, from, to] of [
  ['pinstripe', 'Pinstripe suit', 1920, 1958], ['tweed', 'Tweed suit', 1920, 1965], ['dinner', 'Dinner suit', 1920, 2026], ['beads', 'Beaded dress', 1920, 1931], ['breton', 'Sailor stripes', 1920, 2026], ['meadow', 'Small flowers', 1930, 2026], ['work', 'Work shirt', 1920, 1975], ['plaid', 'Plaid shirt', 1930, 2026],
  ['spots', 'Polka dots', 1935, 1966], ['varsity', 'Baseball jacket', 1948, 2026], ['biker', 'Leather jacket', 1953, 2026], ['leopard', 'Leopard print', 1950, 2026], ['narrow', 'Slim grey suit', 1958, 1969], ['mod', 'Colour blocks', 1964, 1971], ['daisies', 'Big flowers', 1964, 1975], ['tiedye', 'Tie-dye', 1966, 2026],
  ['curves', 'Seventies shirt', 1968, 1981], ['satin', 'Satin shirt', 1970, 1986], ['cream', 'Cream suit', 1974, 1988], ['sequins', 'Gold sequins', 1974, 2026], ['silver', 'Silver sequins', 1974, 2026], ['shapes', 'Neon shapes', 1982, 1993], ['acid', 'Acid-wash denim', 1984, 1993], ['pastel', 'Pastel suit', 1983, 1992],
  ['blocks', 'Shell jacket', 1984, 2000], ['denim', 'Denim jacket', 1953, 2026], ['flannel', 'Open flannel', 1989, 2026], ['camo', 'Camouflage', 1986, 2026], ['velour', 'Velour tracksuit', 1999, 2010], ['galaxy', 'Galaxy print', 2010, 2018], ['zipped', 'Zipped hoodie', 1996, 2026],
]) worn(label, from, to, id);
export const SLOTS = { body: 'Clothes', head: 'On the head', eyes: 'Glasses', neck: 'Around the neck', ear: 'Earrings', lip: 'Moustache' };
export const PLAIN = Object.freeze({ body: 'scene', head: 'scene', eyes: 'scene', neck: 'scene', ear: 'scene', lip: 'none', colour: '' });

// The scenes already say what people wore, so what they wear here is read from that.
const WORDS = [
  ['pinstripe', /pinstripe|zoot|double-breasted|gangster/], ['beads', /flapper|beaded (?:evening|dress|drop)|drop-waist beaded|sequin(?:ned|ed)? drop/], ['curves', /wide[- ]collar|patterned shirts?|open-collar|flared trousers|polyester/], ['satin', /satin|silk shirts?|ruffled shirts?|shiny shirts?/], ['sequins', /sequin|lam[eé]\b|glitter|gold dress/], ['silver', /silver|metallic|sparkl|rhinestone/],
  ['tiedye', /tie-dye|batik/], ['daisies', /paisley|psychedelic|flower[- ]print|kaftan|bold print|floral shirt/], ['mod', /\bmod\b|shift dress|geometric|colou?r-block/], ['narrow', /slim-cut suits|slim (?:dark |grey |black )?suits|narrow (?:black )?ties|matching suits/], ['tweed', /tweed|check(?:ed)? suits?|waistcoat|three-piece/],
  ['shapes', /neon|bright print|colou?rful print|bold colou?r/], ['acid', /acid[- ]wash|stonewashed/], ['pastel', /pastel|shoulder pads|padded shoulders|rolled sleeves/], ['blocks', /shell suits?|windbreaker|tracksuit|nylon|anorak|puffer/], ['velour', /velour|juicy/], ['zipped', /hoodie|hooded/],
  ['flannel', /flannel|grunge|plaid shirts?|check(?:ed)? shirts? open/], ['plaid', /western shirt|gingham|check(?:ed)? shirts?|cowboy|lumber/], ['biker', /leather jackets?|biker|leather trousers|studded/], ['denim', /denim|jeans/], ['camo', /camo|army|military/], ['leopard', /leopard|animal[- ]print/], ['varsity', /varsity|letterman|baseball jacket|bomber/],
  ['spots', /polka|circle skirts|full skirts/], ['meadow', /floral|tea dress|day dress|print(?:ed)? dress|summer dress|sundress/], ['breton', /strip(?:ed|y)|sailor/], ['galaxy', /galaxy|holographic/], ['cream', /white (?:three-piece )?suits?|cream suits?|linen/], ['dinner', /tuxedo|dinner jacket|tailcoat|black suits|white tie|evening|concert black/], ['work', /work shirts?|overalls|dungarees|plain shirt|boxy shirts/],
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
  1920: 'pinstripe beads tweed cloche flatcap boater featherband pearls bowtie', 1930: 'pinstripe meadow tweed fedora cloche flatcap pearls bowtie neckerchief', 1940: 'pinstripe spots tweed meadow fedora headscarf flatcap pearls bowtie', 1950: 'spots varsity biker plaid headscarf fedora cateye browline wayfarer pearls neckerchief', 1960: 'narrow mod daisies denim pillbox headscarf cateye thick wayfarer pearls neckerchief',
  1970: 'curves satin tiedye denim fedora flatcap oversized aviator round medallion neckerchief', 1980: 'shapes acid pastel blocks bucket sweatband wayfarer aviator chain hoops', 1990: 'flannel blocks denim bucket cap capback slim wayfarer choker chain', 2000: 'velour denim zipped camo trucker cap beanie rimless aviator chain hoops', 2010: 'galaxy denim flannel biker beanie cap headphones wayfarer round chain choker', 2020: 'zipped varsity tiedye denim bucket cap beanie slim aviator chain choker',
};
// Nobody wears these to a concert hall.
const FORMAL = /tuxedo|gowns?\b|black suits|dark suits|tailcoat|concert black|robes|church|evening/, STREET = new Set('bucket cap capback trucker beanie sweatband headphones slim rimless chain shutter flannel camo acid velour zipped blocks shapes tiedye denim varsity biker work plaid leopard'.split(' '));
// Hats that don't go with a suit, and hats that don't go with a beaded dress.
const DRESSY = new Set('cloche featherband headscarf pillbox flowers sweatband'.split(' ')), MANNISH = new Set('fedora flatcap tophat boater cowboy'.split(' '));
const known = new Map();
// The things that suit a scene, by slot, best first. What it says comes first, then what was usual in those years.
export function suits(scene, year = scene.decade) {
  const decade = Math.min(2020, Math.max(1920, Math.floor(year / 10) * 10)), key = `${scene.id}|${decade}`; if (known.has(key)) return known.get(key);
  const text = `${scene.wardrobe}, ${scene.hair}`.toLowerCase(), fits = (id) => !FORMAL.test(text) || !STREET.has(id);
  const said = WORDS.filter(([, r]) => r.test(text)).map(([id]) => id).filter((id) => fits(id) && decade >= ITEMS[id].from - 10 && decade <= ITEMS[id].to), usual = USUAL[decade].split(' ').filter(fits);
  const by = Object.fromEntries(Object.keys(SLOTS).map((slot) => { const a = said.filter((id) => ITEMS[id].slot === slot), b = usual.filter((id) => ITEMS[id].slot === slot && !a.includes(id)); return [slot, slot === 'body' ? [...a, ...b].slice(0, 6) : slot === 'ear' || a.length > 1 ? [...a, ...(slot === 'ear' ? b : [])] : [...a, ...b].slice(0, 3)]; }));
  if (!by.body.length) by.body = ['dinner', 'sequins', 'meadow']; // a church or a concert hall in years when most people wore street clothes
  if (by.body.every((id) => CLOTHS[id].legs)) by.body.push(decade < 1930 ? 'beads' : decade < 1970 ? 'meadow' : 'sequins'); // not everyone is in trousers
  known.set(key, by); return by;
}
// What one person wears. `choice` says 'scene', 'none' or an item for each slot. `who` is their number, and `mix` goes up
// each time someone asks for other clothes. Two people next to each other never get the same hat if there is another.
// `legs`: 'bare' or 'covered' once that has been seen, so nobody gets a tie on a summer dress or a dress on their jeans.
export function outfit(scene, year, who = 0, choice = PLAIN, mix = 0, legs = '') {
  const by = suits(scene, year), k = who + mix, wear = [], fits = (id) => { const l = CLOTHS[id].legs; return l == null || (legs ? l === (legs === 'covered') : l); };
  let suit = null, dress = null;
  for (const slot of Object.keys(SLOTS)) {
    const v = choice[slot] || 'scene', all = by[slot], right = slot === 'body' ? all.filter(fits) : slot === 'head' && (suit || dress) ? all.filter((id) => !(suit ? DRESSY : MANNISH).has(id)) : all, list = right.length || slot === 'head' ? right : all;
    // Everything at once is fancy dress: when it's left to us, some go without glasses, some without anything around the neck and some without a hat.
    let id = v === 'scene' ? (slot === 'lip' || !list.length || (slot === 'eyes' && k % 3 === 1) || (slot === 'neck' && k % 3 === 2) || (slot === 'head' && k % 4 === 3) || (slot === 'ear' && k % 2 === 0) ? null : list[(slot === 'head' || slot === 'body' ? k : k + (k >> 1)) % list.length]) : v === 'none' ? null : v;
    if (slot === 'body') { suit = CLOTHS[id]?.legs && id; dress = CLOTHS[id]?.legs === false && id; }
    // A suit has its own tie. Only a dinner suit gets something else around the neck, and that is a bow tie.
    if (slot === 'neck' && v === 'scene' && suit) id = suit === 'dinner' ? 'bowtie' : null;
    if (id && ITEMS[id]?.slot === slot) wear.push({ id, colour: choice.colour && ITEMS[id].base ? choice.colour : '' });
  }
  return wear;
}
export function tidyWear(saved) {
  const list = (Array.isArray(saved) ? saved : []).slice(0, 7).map((w) => w && { ...PLAIN, ...Object.fromEntries(Object.keys(SLOTS).filter((s) => ['scene', 'none'].includes(w[s]) || ITEMS[w[s]]?.slot === s).map((s) => [s, w[s]])), colour: /^#[0-9a-f]{6}$/i.test(w.colour) ? w.colour : '' });
  return list[0] ? list : [{ ...PLAIN }];
}

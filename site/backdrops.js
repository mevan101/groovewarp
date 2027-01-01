// The places people are put in. Each one is a 3D set built for this site and rendered with Blender (see sets/), so there
// is nothing to license. Every set has two pictures, with different lights on, which fade into each other on the beat.
export const PLACES = {
  // name: [what it's called, page background, panel, colour of the lights]
  disco: ['a disco', '#120718', '#24112f', '#ff6fb5'], ballroom: ['a ballroom', '#1d0e08', '#33190f', '#f2b04e'], cellar: ['a jazz cellar', '#190b06', '#2f170d', '#ff9b4a'], diner: ['a chrome diner', '#0d2523', '#163c38', '#ff6f7c'],
  neon: ['a neon arcade', '#0b0718', '#1a1130', '#33dcff'], arena: ['an arena stage', '#070b1a', '#121a33', '#ffb43c'], club: ['a small club', '#160707', '#2b1111', '#ff6a4c'], warehouse: ['a warehouse with lasers', '#06140f', '#0f2820', '#3bf0a0'],
  theatre: ['a theatre stage', '#1c0508', '#360d13', '#ffc66b'], concerthall: ['a concert hall', '#1c140a', '#33270f', '#f0c36a'], barn: ['a barn dance', '#1a0e05', '#33200e', '#ffb452'], lounge: ['a seventies living room', '#1f0d05', '#3a1c0c', '#ff9a3d'],
  bedroom: ['a bedroom with city lights', '#0d0f24', '#1b1e3f', '#ffb8a0'], block: ['a street party', '#140b14', '#2a1826', '#ffb35c'], beach: ['a beach at sunset', '#240d1b', '#43192e', '#ffa95e'], garden: ['a garden party', '#0a130b', '#162617', '#ffd070'],
  church: ['a church', '#170f09', '#2e2015', '#f3c06b'], palace: ['a palace courtyard', '#1d0c0a', '#381a13', '#ffb545'], rooftop: ['a city rooftop', '#1c0d1e', '#361a37', '#ffa566'], parking: ['a parking garage', '#0a0c12', '#181c27', '#ff4d8d'],
  studio: ['a pop studio', '#26101d', '#451f36', '#ff9fca'], pub: ['a pub', '#190c06', '#30190d', '#ffa64a'], festival: ['a festival', '#1b130b', '#352513', '#ff9d52'], town: ['a sunny town street', '#0d1d2a', '#17334a', '#ffc24d'],
};
export const PLACE_NAMES = Object.keys(PLACES);
export const PLACE_LABELS = Object.fromEntries(PLACE_NAMES.map((n) => [n, PLACES[n][0]]));
export const PLACE_COLOURS = Object.fromEntries(PLACE_NAMES.map((n) => [n, PLACES[n].slice(1)]));

// Which set fits a scene's description. The first match wins.
const RULES = [
  ['disco', /mirror ball|superclub|VIP booth|light-up/], ['parking', /parking garage/], ['church', /church/], ['palace', /palace|marigold|flower garlands|fairy lights and carpets|chandeliers/],
  ['ballroom', /hall with long tables/], ['town', /carnival street|street carnival|food stalls|pastel cars|pavement/],
  ['diner', /diner|food court/], ['pub', /pub\b|cafe|coffee|cocktail bar|tavern/], ['concerthall', /concert hall|opera house|orchestra/],
  ['lounge', /patterned living room|teak|basement with band|wood-panelled|studio lounge|cabin/], ['bedroom', /bedroom|living room|purple room|student basement/],
  ['warehouse', /laser|warehouse|strobe|industrial|concrete venue/], ['festival', /festival|field|fairground|standing stones/], ['neon', /neon tubes|neon-lit|arcade|violet|roller rink|seaside drive/],
  ['studio', /silver|pastel|mall-bright|television|satin curtains/], ['barn', /barn\b|barn-dance|barn dance|honky|roadhouse|wood-walled|rodeo/], ['beach', /seaside|beach|palm garden|pool party/],
  ['rooftop', /rooftop/], ['town', /old-town|village|suburban street|main street|town street|town square|terrace\b|terraced|pavement|railway/], ['garden', /garden|park\b|lawn|backyard|patio|barbecue/],
  ['cellar', /cellar|candle|jazz|low-lit club|small club stage|warm lamps/], ['club', /cramped|garage|bare bulbs|basement club|graffiti|red light|club stage|dim club/], ['arena', /arena|concert stage|coloured spotlights|coloured beams|main stage/],
  ['ballroom', /ball ?room|dance hall|wedding hall/], ['theatre', /curtain|stage|cabaret|theatrical/], ['block', /./],
];
export const placeFor = (scene) => RULES.find(([, r]) => r.test(scene.setting))[0];

export const thumbUrl = (name) => new URL(`./places/${name}-small.webp`, import.meta.url).href;
const cache = new Map();
const fetchPicture = async (src) => { const i = new Image(); i.src = src; await i.decode(); return i; };
// A picture of the visitor's own can be a place too: it has no second set of lights, so both halves are the same.
export function ownPlace(image, id) { cache.set(id, Promise.resolve([image, image])); return id; }
// Loads both pictures of a place, in the shape closest to the one asked for, and returns how to draw them.
export async function getPlace(name, w, h) {
  const own = cache.get(name), key = own ? name : `${name}-${w >= h ? 'wide' : 'tall'}`;
  if (!cache.has(key)) {
    if (cache.size >= 16) {
      for (const k of cache.keys()) if (k.includes('-wide') || k.includes('-tall')) { cache.delete(k); break; }
    }
    cache.set(key, Promise.all([0, 1].map((b) => fetchPicture(new URL(`./places/${key}-${b}.webp`, import.meta.url).href))).catch(() => { cache.delete(key); throw new Error("Couldn't load that place. Check your connection and try again."); }));
  } else {
    const val = cache.get(key); cache.delete(key); cache.set(key, val);
  }
  const two = await cache.get(key);
  return { key: `${key}${w}x${h}`, name, draw: (W, H, beat) => cover(two[beat], W, H) };
}
function cover(image, w, h) {
  const c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d', { alpha: false }), iw = image.naturalWidth || image.width, ih = image.naturalHeight || image.height, k = Math.max(w / iw, h / ih);
  g.imageSmoothingQuality = 'high'; g.drawImage(image, (w - iw * k) / 2, (h - ih * k) * 0.6, iw * k, ih * k); return c;
}

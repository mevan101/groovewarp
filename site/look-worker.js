// Runs the trackers beside the page.
import { openEyes } from './look.js';
// The page's own rules keep it from contacting any other site, but they don't reach in here, so this does.
const get = self.fetch.bind(self);
self.fetch = (what, o) => (new URL(what.url || what, self.location.href).origin === self.location.origin ? get(what, o) : Promise.reject(new Error('Only this site may be contacted.')));
for (const k of ['XMLHttpRequest', 'WebSocket', 'EventSource']) self[k] = undefined;
let look;
self.onmessage = async ({ data }) => {
  try {
    if (data.open) { look = await openEyes(data.open, (loaded) => self.postMessage({ loaded })); self.postMessage({ mesh: look.mesh, delegate: look.delegate }); return; }
    if (data === 'grow') { look.grow().catch(() => null).then((small) => self.postMessage({ grown: small })); return; } // it goes on looking meanwhile
    if (data === 'room') { look = await (await import('./room-finder.js')).openRoom(); self.postMessage({}); return; }
    if (data === 'studio') { look = await (await import('./studio.js')).openStudio(); self.postMessage({}); return; }
    const r = await look(data.picture, data.with); data.picture.close();
    if (data.id != null) r.id = data.id;
    self.postMessage(r, [r.kinds, r.mask?.data, r.mask?.person, r.mask?.worn].filter(Boolean).map((a) => a.buffer));
  } catch (e) { data.picture?.close?.(); self.postMessage({ id: data?.id, error: e?.message || String(e) }); }
};

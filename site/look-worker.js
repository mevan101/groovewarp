// Runs the trackers beside the page.
import { openEyes } from './look.js';
// The page's own rules keep it from contacting any other site, but they don't reach in here, so this does.
const get = self.fetch.bind(self);
self.fetch = (what, o) => (new URL(what.url || what, self.location.href).origin === self.location.origin ? get(what, o) : Promise.reject(new Error('Only this site may be contacted.')));
for (const k of ['XMLHttpRequest', 'WebSocket', 'EventSource']) self[k] = undefined;
let look;
self.onmessage = async ({ data }) => {
  try {
    if (data === 'open') { look = await openEyes(); self.postMessage({ mesh: look.mesh }); return; }
    const r = await look(data.picture, data.face); data.picture.close();
    self.postMessage(r, [r.mask.data.buffer]);
  } catch (e) { data.picture?.close?.(); self.postMessage({ error: e?.message || String(e) }); }
};

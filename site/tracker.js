// Follows both hands, the face and everyone's outline. The work is done in look.js, beside the page where the browser can.
const TROUBLE = "Couldn't load the tracker. Check your connection and try again.";
const roomy = async () => { try { return !!new OffscreenCanvas(1, 1).getContext('webgl2'); } catch { return false; } };

async function beside(kind, tell) {
  const w = new Worker(new URL('./look-worker.js', import.meta.url), { type: 'module' });
  const ask = (m, move) => new Promise((ok, no) => { w.onmessage = ({ data }) => { if ('loaded' in data) tell?.(data.loaded); else if ('grown' in data) w.grown?.(data.grown); else if (data.error) no(new Error(data.error)); else ok(data); }; w.onerror = (e) => { e.preventDefault?.(); no(new Error(e.message || TROUBLE)); }; w.postMessage(m, move); });
  let ready; try { ready = await ask(kind); } catch (e) { w.terminate(); throw e; }
  return Object.assign(async (canvas, how) => { const picture = await createImageBitmap(canvas); return ask({ picture, with: how }, [picture]); }, ready, { grow: () => new Promise((ok) => { w.grown = ok; w.postMessage('grow'); }) });
}
// `tell` hears how much of it has arrived, from 0 to 1. What suits this device best is remembered for the next visit.
export async function startTracker(tell) {
  let known = {}; try { known = JSON.parse(localStorage.getItem('live-device')) || {}; } catch { /* private mode */ }
  const keep = (o) => { try { localStorage.setItem('live-device', JSON.stringify(o)); } catch { /* private mode */ } };
  let look = null;
  if (await roomy()) try { look = await beside({ open: known }, tell); } catch (e) { console.warn(e); }
  if (!look) try { const l = await (await import('./look.js')).openEyes(known, tell); look = Object.assign(async (canvas, face) => l(canvas, face), { mesh: l.mesh, delegate: l.delegate, grow: l.grow }); } catch (e) { console.warn(e); throw new Error(TROUBLE); }
  keep({ ...known, delegate: look.delegate });
  const grow = look.grow; look.grow = async () => { const small = await grow().catch(() => null); if (small != null) keep({ delegate: look.delegate, small }); };
  return look;
}
// What each part of the room is. It works beside the hands, so they never have to wait for it. Without it the page still works.
export async function startRoom() {
  if (await roomy()) try { return await beside('room'); } catch (e) { console.warn(e); }
  return null;
}
// The same for uploaded videos, where it also says what is clothes.
export async function startStudio() {
  if (await roomy()) try { return await beside('studio'); } catch (e) { console.warn(e); }
  try { return await (await import('./studio.js')).openStudio(); } catch (e) { console.warn(e); throw new Error("Couldn't start the tool that finds people. Check your connection, or choose 'Where I filmed' as the place."); }
}

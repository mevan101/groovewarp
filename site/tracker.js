// Follows both hands, the face and everyone's outline. The work is done in look.js, beside the page where the browser can.
const TROUBLE = "Couldn't load the tracker. Check your connection and try again.";
const roomy = async () => { try { return !!new OffscreenCanvas(1, 1).getContext('webgl2'); } catch { return false; } };

async function beside(kind) {
  const w = new Worker(new URL('./look-worker.js', import.meta.url), { type: 'module' });
  const ask = (m, move) => new Promise((ok, no) => { w.onmessage = ({ data }) => (data.error ? no(new Error(data.error)) : ok(data)); w.onerror = (e) => { e.preventDefault?.(); no(new Error(e.message || TROUBLE)); }; w.postMessage(m, move); });
  let ready; try { ready = await ask(kind); } catch (e) { w.terminate(); throw e; }
  return Object.assign(async (canvas, how) => { const picture = await createImageBitmap(canvas); return ask({ picture, with: how }, [picture]); }, ready);
}
export async function startTracker() {
  if (await roomy()) try { return await beside('open'); } catch (e) { console.warn(e); }
  try { const look = await (await import('./look.js')).openEyes(); return Object.assign(async (canvas, face) => look(canvas, face), { mesh: look.mesh }); } catch (e) { console.warn(e); throw new Error(TROUBLE); }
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

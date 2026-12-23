// Follows both hands, the face and everyone's outline. The work is done in look.js, beside the page where the browser can.
const TROUBLE = "Couldn't load the tracker. Check your connection and try again.";
const roomy = async () => { try { return !!new OffscreenCanvas(1, 1).getContext('webgl2'); } catch { return false; } };

async function beside() {
  const w = new Worker(new URL('./look-worker.js', import.meta.url), { type: 'module' });
  const ask = (m, move) => new Promise((ok, no) => { w.onmessage = ({ data }) => (data.error ? no(new Error(data.error)) : ok(data)); w.onerror = (e) => { e.preventDefault?.(); no(new Error(e.message || TROUBLE)); }; w.postMessage(m, move); });
  let ready; try { ready = await ask('open'); } catch (e) { w.terminate(); throw e; }
  return Object.assign(async (canvas, face) => { const picture = await createImageBitmap(canvas); return ask({ picture, face }, [picture]); }, ready);
}
export async function startTracker() {
  if (await roomy()) try { return await beside(); } catch (e) { console.warn(e); }
  try { const look = await (await import('./look.js')).openEyes(); return Object.assign(async (canvas, face) => look(canvas, face), { mesh: look.mesh }); } catch (e) { console.warn(e); throw new Error(TROUBLE); }
}

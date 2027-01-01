// Follows both hands, the face and everyone's outline. The work is done in look.js, beside the page where the browser can.
const TROUBLE = "Couldn't load the hand tracker. Check your connection. It keeps trying by itself.";
const roomy = async () => { try { const g = new OffscreenCanvas(1, 1).getContext('webgl2'); if (!g) return false; g.getExtension('WEBGL_lose_context')?.loseContext(); return true; } catch { return false; } };

async function beside(kind, tell, { ms: frameMs = 25000, kill = false } = {}) {
  const w = new Worker(new URL('./look-worker.js', import.meta.url), { type: 'module' });
  const pending = new Map();
  let seq = 0, initId = null;
  const failAll = (err) => { for (const p of pending.values()) p.no(err); pending.clear(); };
  w.onmessage = ({ data }) => {
    if ('loaded' in data) { pending.get(initId)?.again(); tell?.(data.loaded); }
    else if ('grown' in data) w.grown?.(data.grown);
    else {
      const id = data.id ?? initId, p = pending.get(id);
      if (!p) return;
      pending.delete(id);
      if (data.error) p.no(new Error(data.error)); else p.ok(data);
    }
  };
  w.onerror = (e) => { e.preventDefault?.(); failAll(new Error(e.message || TROUBLE)); };
  const ask = (m, move, ms = frameMs, id = ++seq, killOnTimeout = kill) => new Promise((ok, no) => {
    let timer;
    const again = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        pending.delete(id);
        if (killOnTimeout) try { w.terminate(); } catch { /* already closed */ }
        no(new Error('Tracker timed out.'));
      }, ms);
    };
    again();
    pending.set(id, { again, ok: (v) => { clearTimeout(timer); ok(v); }, no: (e) => { clearTimeout(timer); no(e); } });
    w.postMessage(m, move);
  });
  let ready;
  initId = ++seq;
  try { ready = await ask(kind, undefined, 90000, initId, true); } catch (e) { w.terminate(); throw e; }
  initId = null;
  return Object.assign(async (canvas, how) => { const id = ++seq, picture = await createImageBitmap(canvas); return ask({ id, picture, with: how }, [picture], frameMs, id, kill); }, ready, {
    grow: () => new Promise((ok) => { w.grown = ok; w.postMessage('grow'); }),
    close: () => { failAll(new Error('Tracker closed.')); try { w.terminate(); } catch { /* already closed */ } },
  });
}
// `tell` hears how much of it has arrived, from 0 to 1. What suits this device best is remembered for the next visit.
export async function startTracker(tell) {
  let known = {}; try { known = JSON.parse(localStorage.getItem('live-device')) || {}; } catch { /* private mode */ }
  const keep = (o) => { try { localStorage.setItem('live-device', JSON.stringify(o)); } catch { /* private mode */ } };
  let look = null;
  if (await roomy()) try { look = await beside({ open: known }, tell, { ms: 15000, kill: true }); } catch (e) { console.warn(e); }
  if (!look) try { const l = await (await import('./look.js')).openEyes(known, tell); look = Object.assign(async (canvas, face) => l(canvas, face), { mesh: l.mesh, delegate: l.delegate, grow: l.grow, close: l.close }); } catch (e) { console.warn(e); throw new Error(TROUBLE); }
  keep({ ...known, delegate: look.delegate });
  const raw = look, wrapped = Object.assign(async (canvas, face) => {
    const r = await raw(canvas, face);
    if (r?.fallback === 'CPU') keep({ delegate: 'CPU', small: true });
    return r;
  }, raw);
  const grow = raw.grow; wrapped.grow = async () => { const small = await grow().catch(() => null); if (small != null) keep({ delegate: raw.delegate, small }); };
  return wrapped;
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

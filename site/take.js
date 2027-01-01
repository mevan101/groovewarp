// Passes a recording from the live camera to the video maker. It waits in this browser's own storage and is taken out once.
const PLACE = 'groovewarp-take', NAME = new URL('./take', import.meta.url).href;
export async function hand(file) {
  try { const c = await caches.open(PLACE); await c.put(NAME, new Response(file, { headers: { 'content-type': file.type, 'x-name': file.name } })); return true; } catch { return false; }
}
export async function receive() {
  try {
    const c = await caches.open(PLACE), r = await c.match(NAME); if (!r) return null;
    const blob = await r.blob();
    await caches.delete(PLACE);
    return new File([blob], r.headers.get('x-name') || 'recording.mp4', { type: r.headers.get('content-type') || 'video/mp4' });
  } catch { return null; }
}

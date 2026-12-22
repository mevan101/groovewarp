// Runway Aleph 2.0: edits an existing clip and keeps its motion.
// Docs: https://docs.dev.runwayml.com/api/ (POST /v1/video_to_video)
import { readFile, writeFile } from 'node:fs/promises';

export const CENTS_PER_SECOND = 28; // 28 credits at $0.01, checked December 2026
export const MIN_CENTS = 56;
const base = () => process.env.RUNWAY_BASE_URL || 'https://api.dev.runwayml.com';
export const hasKey = () => !!process.env.RUNWAYML_API_SECRET;

async function api(path, body) {
  const r = await fetch(base() + path, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${process.env.RUNWAYML_API_SECRET}`, 'X-Runway-Version': '2024-11-06', 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(60_000),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) {
    const e = new Error(r.status === 401 ? 'Runway rejected the API key. Check RUNWAYML_API_SECRET.' : `Runway: ${j.error || `error ${r.status}`}`);
    e.status = r.status;
    throw e;
  }
  return j;
}

export async function restyle(file, promptText, out, onStatus = () => {}, pollMs = 6000) {
  onStatus('Uploading the clip to Runway');
  const up = await api('/v1/uploads', { filename: 'clip.mp4', type: 'ephemeral' });
  const form = new FormData();
  for (const [k, v] of Object.entries(up.fields)) form.append(k, v);
  form.append('file', new Blob([await readFile(file)], { type: 'video/mp4' }), 'clip.mp4');
  const sent = await fetch(up.uploadUrl, { method: 'POST', body: form, signal: AbortSignal.timeout(300_000) });
  if (!sent.ok) throw new Error(`Upload to Runway failed (${sent.status}). Nothing was charged; try again.`);

  const { id } = await api('/v1/video_to_video', { model: 'aleph2', videoUri: up.runwayUri, promptText });
  console.log(`Runway task ${id} started`); // lets you find a paid result if this process stops
  const deadline = Date.now() + 30 * 60_000;
  let misses = 0;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, pollMs));
    let t;
    try { t = await api(`/v1/tasks/${id}`); misses = 0; }
    catch (e) {
      // The task is already paid for, so ride out brief network and server trouble.
      if ((e.status && e.status < 500 && e.status !== 429) || ++misses > 10) throw e;
      continue;
    }
    if (t.status === 'SUCCEEDED') {
      const r = await fetch(t.output[0], { signal: AbortSignal.timeout(300_000) });
      if (!r.ok) throw new Error(`Couldn't download the result of Runway task ${id} (${r.status}).`);
      await writeFile(out, Buffer.from(await r.arrayBuffer()));
      return;
    }
    if (t.status === 'FAILED' || t.status === 'CANCELLED') throw new Error(`Runway couldn't restyle this clip: ${t.failure || t.failureCode || 'no reason given'}`);
    onStatus(t.status === 'RUNNING' ? 'Changing clothes and setting' : 'Waiting in line at Runway');
  }
  throw new Error(`Runway took longer than 30 minutes. Look up task ${id} in your Runway account.`);
}

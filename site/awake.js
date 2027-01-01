// Keeps the screen on while the camera runs or a video is being made. Phones would otherwise go dark after half a minute without a touch.
// The browser drops it whenever the page is out of sight, so it is asked for again on coming back.
export function keepAwake() {
  let lock = null, on = false;
  const ask = async () => {
    if (!on || document.hidden || lock) return;
    try {
      const l = await navigator.wakeLock?.request('screen');
      if (!l) return;
      if (on) { lock = l; l.addEventListener('release', () => { if (lock === l) lock = null; }); }
      else l.release().catch(() => {});
    } catch { /* low battery, or not possible here */ }
  };
  document.addEventListener('visibilitychange', ask);
  return {
    hold() { on = true; ask(); },
    free() { on = false; lock?.release().catch(() => {}); lock = null; },
    dispose() { this.free(); document.removeEventListener('visibilitychange', ask); },
  };
}

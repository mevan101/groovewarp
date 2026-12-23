// Plays the part of the song that will be in the video, over and over, and knows where its beats are.
let ctx = null;
export class Player {
  constructor() { this.on = false; this.part = null; this.bpm = 120; this.began = 0; }
  // Has to be called straight from a tap or click, or phones keep the sound off.
  wake() { ctx ||= new (window.AudioContext || window.webkitAudioContext)(); return ctx.resume(); }
  play(part) {
    this.stop(); this.part = part; this.on = true;
    const s = this.source = ctx.createBufferSource(); s.buffer = part.sound; s.loop = true; s.loopStart = part.start; s.loopEnd = part.start + part.duration;
    s.connect(ctx.destination); this.began = ctx.currentTime + 0.06; s.start(this.began, part.start);
  }
  stop() { this.on = false; try { this.source?.stop(); } catch { /* never started */ } this.source = null; }
  // The beat right now. With nothing playing, a steady one at the song's speed.
  now(seconds) {
    if (this.on && this.part.beats.length) {
      const { beats, duration } = this.part, t = Math.max(0, ctx.currentTime - this.began - (ctx.outputLatency || 0)) % duration;
      let b = -1; while (b + 1 < beats.length && beats[b + 1] <= t) b++;
      const age = b < 0 ? 9 : t - beats[b]; return { count: b, beat: Math.max(0, b) % 2, age, pulse: Math.exp(-5 * age) };
    }
    const k = (seconds * this.bpm) / 60, count = Math.floor(k), age = ((k - count) * 60) / this.bpm; return { count, beat: count % 2, age, pulse: Math.exp(-5 * age) };
  }
}

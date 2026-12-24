// Hands the sound from the microphone on in small pieces. Nothing is kept here.
registerProcessor('ear', class extends AudioWorkletProcessor {
  constructor() { super(); this.piece = new Float32Array(2048); this.n = 0; this.at = 0; }
  process([input]) {
    const sound = input[0]; if (!sound) return true;
    if (!this.n) this.at = currentTime;
    this.piece.set(sound, this.n); this.n += sound.length;
    if (this.n >= this.piece.length) { this.port.postMessage({ pcm: this.piece, at: this.at }, [this.piece.buffer]); this.piece = new Float32Array(2048); this.n = 0; }
    return true;
  }
});

// Listens to music that plays in the room, only to know its speed and where its beats are.
// The sound stays on this device, is never saved, and is gone as soon as it stops listening.
export async function listenToRoom(onBeat) {
  if (!navigator.mediaDevices?.getUserMedia || !window.AudioWorkletNode) throw new Error("This browser can't listen here. Try Chrome or Safari.");
  const ctx = new (window.AudioContext || window.webkitAudioContext)(); ctx.resume(); let stream, worker;
  const stop = () => { stream?.getTracks().forEach((t) => t.stop()); worker?.terminate(); if (ctx.state !== 'closed') ctx.close(); };
  try {
    // Clean-up made for phone calls takes the music out, so it is switched off.
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    await ctx.audioWorklet.addModule(new URL('ear-worklet.js', import.meta.url));
    worker = new Worker(new URL('ear-worker.js', import.meta.url), { type: 'module' });
    const ear = new AudioWorkletNode(ctx, 'ear', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: 'explicit' }), mute = ctx.createGain(); mute.gain.value = 0;
    ctx.createMediaStreamSource(stream).connect(ear).connect(mute).connect(ctx.destination); // some browsers only run what leads to the speaker
    let late = null; // smoothed offset between the sound's clock and the page's
    ear.port.onmessage = ({ data }) => {
      const sample = performance.now() / 1000 - data.at - data.pcm.length / ctx.sampleRate;
      late = late == null ? sample : late * 0.9 + sample * 0.1;
      worker.postMessage({ ...data, rate: ctx.sampleRate }, [data.pcm.buffer]);
    };
    worker.onmessage = ({ data }) => onBeat({ ...data, beat: data.beat + (late || 0) });
    worker.onerror = () => { stop(); onBeat(null); };
    stream.getAudioTracks()[0].onended = () => { stop(); onBeat(null); };
  } catch (e) {
    stop(); throw new Error(e.name === 'NotAllowedError' ? 'The microphone is not allowed. Allow it for this site in your browser.' : e.name === 'NotFoundError' ? 'This device has no microphone switched on.' : "Couldn't use the microphone. Close other apps that use it, and try again.");
  }
  return { stop };
}

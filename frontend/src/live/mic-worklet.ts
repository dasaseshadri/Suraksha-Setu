// Mic capture for Gemini Live: getUserMedia with echo cancellation, an AudioWorklet that downsamples to 16 kHz Int16 LE,
// and 640-sample (40 ms) chunks handed to the caller as base64.
import processorUrl from './mic-processor.js?worker&url';

export interface Mic { stop(): void }

const b64 = (buf: ArrayBuffer): string => {
  const bytes = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};

/** Ask for the microphone. Throws when the family says no (or there is none): the caller maps that to `mic_denied`. */
export const getMicStream = () =>
  navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });

/** Start streaming an already-granted stream. `onChunk` gets base64 PCM16 at 16 kHz, 640 samples per call. */
export async function startMic(stream: MediaStream, onChunk: (base64: string) => void): Promise<Mic> {
  const ctx = new AudioContext();                         // native rate; the worklet does the downsampling
  await ctx.audioWorklet.addModule(processorUrl);
  const src = ctx.createMediaStreamSource(stream);
  const node = new AudioWorkletNode(ctx, 'mic-processor', { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1 });
  node.port.onmessage = e => onChunk(b64(e.data as ArrayBuffer));
  const mute = ctx.createGain();                          // some browsers only pull a worklet that reaches the destination
  mute.gain.value = 0;
  src.connect(node).connect(mute).connect(ctx.destination);
  if (ctx.state === 'suspended') await ctx.resume().catch(() => {});
  return {
    stop() {
      node.port.onmessage = null;
      stream.getTracks().forEach(t => t.stop());
      void ctx.close().catch(() => {});
    },
  };
}

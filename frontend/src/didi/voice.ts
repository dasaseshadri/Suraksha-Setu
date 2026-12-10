// Didi's voice. Demo clips (and later Gemini Live audio) play through ONE analyser, which is what moves her mouth.
import LINES from '../data/voice-lines.json';

export type Clip = keyof typeof LINES;

let ctx: AudioContext | null = null;
let analyser: AnalyserNode | null = null;
const buf = new Map<Clip, Promise<AudioBuffer>>();
const timeData = new Float32Array(1024);
const freqData = new Uint8Array(512);
let current: { src: AudioBufferSourceNode; finish: () => void } | null = null;
const PCM_RATE = 24000;                                   // Gemini Live output: 24 kHz mono Int16 LE
const pcmSources = new Set<AudioBufferSourceNode>();      // live chunks scheduled or playing
let pcmNext = 0;                                          // ctx time at which the next live chunk starts

export async function initAudio(): Promise<void> {
  if (ctx) return;
  ctx = new AudioContext();
  analyser = ctx.createAnalyser();
  analyser.fftSize = 1024;
  analyser.smoothingTimeConstant = 0.5;
  analyser.connect(ctx.destination);
}

const load = (name: Clip) => {
  if (!buf.has(name)) buf.set(name, fetch(`/assets/voice/${name}.mp3`).then(r => r.arrayBuffer()).then(b => ctx!.decodeAudioData(b)));
  return buf.get(name)!;
};

/** Preload clips the next beat will need, so a line starts on cue. */
export function preload(...names: Clip[]): void { void initAudio().then(() => names.forEach(load)); }

/** Stop whatever Didi is saying (a new line, or the family tapping elsewhere). */
export function hush(): void { current?.src.stop(); current?.finish(); }

/** Play a clip. Didi's lines drive her mouth and replace each other; number clips (`didi: false`) are the card speaking. */
export async function play(name: Clip, { didi = true } = {}): Promise<void> {
  await initAudio();
  if (ctx!.state === 'suspended') await ctx!.resume().catch(() => {});
  const audio = await load(name);
  if (didi) hush();
  return new Promise(resolve => {
    const src = ctx!.createBufferSource();
    src.buffer = audio;
    src.connect(didi ? analyser! : ctx!.destination);
    let done = false;
    const finish = () => { if (done) return; done = true; if (current?.src === src) current = null; resolve(); };
    if (didi) current = { src, finish };
    src.onended = finish;
    // A suspended context (autoplay policy, busy device) never fires onended; the story must not stall on it.
    setTimeout(finish, (audio.duration + 0.4) * 1000);
    src.start();
  });
}

/** Gemini Live audio: queue a base64 24 kHz Int16 chunk back to back, through the SAME analyser, so her mouth follows it. */
export function pushPcm(base64: string): void {
  if (!ctx || !analyser) return;                          // session.start() calls initAudio() first, inside the tap
  if (ctx.state === 'suspended') void ctx.resume().catch(() => {});
  const bin = atob(base64);
  const n = bin.length >> 1;
  if (n === 0) return;
  const samples = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const v = bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8);
    samples[i] = (v << 16 >> 16) / 32768;                 // sign-extend the 16-bit sample
  }
  if (current) hush();                                    // a live chunk replaces a demo clip that is still playing
  const audio = ctx.createBuffer(1, n, PCM_RATE);
  audio.copyToChannel(samples, 0);
  const src = ctx.createBufferSource();
  src.buffer = audio;
  src.connect(analyser);
  src.onended = () => pcmSources.delete(src);
  const at = Math.max(ctx.currentTime + 0.025, pcmNext);
  pcmNext = at + audio.duration;
  pcmSources.add(src);
  src.start(at);
}

/** Barge-in or a guard trip: stop every scheduled live chunk. */
export function flushPcm(): void {
  for (const src of pcmSources) { src.onended = null; try { src.stop(); } catch { /* not started yet */ } }
  pcmSources.clear();
  pcmNext = 0;
}

/** Seconds of live audio still queued (0 when drained). */
export const pcmRemaining = () => (ctx && pcmSources.size ? Math.max(0, pcmNext - ctx.currentTime) : 0);

/** True while one of Didi's own lines, or live audio, is playing. */
export const speaking = () => current !== null || pcmSources.size > 0;

export interface Levels { rms: number; low: number; high: number }

/** Read the analyser on the PLAYING node: loudness and the two spectral bands lip sync needs (APP_INTEGRATION.md). */
export function levels(out: Levels): void {
  if ((!current && !pcmSources.size) || !analyser || !ctx) { out.rms = 0; out.low = 0; out.high = 0; return; }
  analyser.getFloatTimeDomainData(timeData);
  let sum = 0;
  for (const v of timeData) sum += v * v;
  out.rms = Math.sqrt(sum / timeData.length);
  analyser.getByteFrequencyData(freqData);
  const hz = ctx.sampleRate / analyser.fftSize;
  const band = (a: number, b: number) => {
    let s = 0, n = 0;
    for (let i = Math.round(a / hz); i <= Math.round(b / hz); i++) { s += freqData[i]; n++; }
    return n ? s / n / 255 : 0;
  };
  out.low = band(200, 800);
  out.high = band(1500, 4000);
}

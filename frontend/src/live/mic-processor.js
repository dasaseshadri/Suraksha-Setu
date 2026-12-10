// AudioWorklet: native-rate mic samples in, 16 kHz Int16 LE chunks of 320 samples (20 ms) out.
// Plain JS on purpose: AudioWorkletGlobalScope types are not in the DOM lib. Loaded by mic-worklet.ts.
const OUT_RATE = 16000, CHUNK = 320;

class MicProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.ratio = sampleRate / OUT_RATE;      // input samples per output sample
    this.out = new Int16Array(CHUNK);
    this.n = 0;
    this.acc = 0; this.count = 0;            // box-filter accumulator for the output sample being built
    this.pos = 0;                            // input samples consumed toward the current output sample
  }

  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (!ch) return true;
    for (let i = 0; i < ch.length; i++) {
      this.acc += ch[i]; this.count++; this.pos++;
      if (this.pos >= this.ratio) {
        this.pos -= this.ratio;
        const v = Math.max(-1, Math.min(1, this.acc / this.count));
        this.out[this.n++] = v < 0 ? v * 32768 : v * 32767;
        this.acc = 0; this.count = 0;
        if (this.n === CHUNK) {
          this.port.postMessage(this.out.buffer, [this.out.buffer]);
          this.out = new Int16Array(CHUNK); this.n = 0;
        }
      }
    }
    return true;
  }
}
registerProcessor('mic-processor', MicProcessor);

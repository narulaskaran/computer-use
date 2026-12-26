declare const sampleRate: number;
declare class AudioWorkletProcessor {
  port: MessagePort;
}
declare function registerProcessor(name: string, processor: typeof PCM): void;
class PCM extends AudioWorkletProcessor {
  declare chunk: Int16Array<ArrayBuffer>;
  declare offset: number;
  declare port;

  constructor() {
    super();
    // Send 20 ms blocks at the AudioContext's native rate for this provider.
    this.chunk = new Int16Array(sampleRate / 50);
    this.offset = 0;
  }
  process(inputs: Float32Array[][]) {
    for (const sample of inputs[0][0] || []) {
      this.chunk[this.offset++] = Math.max(-1, Math.min(1, sample)) * 32767;
      if (this.offset === this.chunk.length) {
        this.port.postMessage(this.chunk.buffer);
        this.offset = 0;
      }
    }
    return true;
  }
}
registerProcessor("pcm", PCM);

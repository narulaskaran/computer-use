// The voice shape: a mountain ridge that rises with the real microphone level.
const hash = (n) => {
  const s = Math.sin(n * 127.1) * 43758.5453;
  return s - Math.floor(s);
};
const noise = (x) => {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return hash(i) * (1 - u) + hash(i + 1) * u;
};
function ridge(x, seed) {
  let value = 0;
  let size = 0.56;
  let rate = 1;
  for (let octave = 0; octave < 6; octave++) {
    value +=
      size * (1 - Math.abs(2 * noise(x * rate + seed + octave * 17) - 1));
    size *= 0.46;
    rate *= 2.07;
  }
  return value;
}
function drawWave(canvas, level, time, cache?) {
  const ratio = Math.min(2, devicePixelRatio) || 1;
  const { clientWidth: width, clientHeight: height } = canvas;
  if (!width) return;
  if (canvas.width !== Math.round(width * ratio)) {
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }
  const context = cache?.context ?? canvas.getContext("2d");
  if (cache) cache.context = context;
  let colors = cache?.colors;
  if (!colors) {
    const style = getComputedStyle(canvas);
    colors = [
      style.getPropertyValue("--color-ice"),
      style.getPropertyValue("--color-text"),
    ];
    if (cache) cache.colors = colors;
  }
  let edges = cache?.width === width ? cache.edges : null;
  if (!edges) {
    edges = new Float64Array(Math.floor(width / 2) + 1);
    for (let i = 0; i < edges.length; i++)
      edges[i] = Math.sin((Math.PI * (i * 2)) / width);
    if (cache) {
      cache.width = width;
      cache.edges = edges;
    }
  }
  context.setTransform(ratio, 0, 0, ratio, 0, 0);
  context.clearRect(0, 0, width, height);
  const base = height - 1.5;
  for (const [layer, alpha, pace, stretch] of [
    [0, 0.35, 1.7, 1.12],
    [1, 0.95, 1, 0.85],
  ] as const) {
    context.beginPath();
    context.moveTo(0, base);
    for (let x = 0, i = 0; x <= width; x += 2, i++) {
      const edge = edges[i];
      const peak = ridge((x / width) * 4.5 + time / (900 * pace), 5 + pace * 9);
      context.lineTo(
        x,
        base - edge * (2 + peak * (4 + level * 19) * (height / 26)) * stretch,
      );
    }
    context.lineTo(width, base);
    context.closePath();
    context.globalAlpha = alpha;
    context.fillStyle = colors[layer];
    context.fill();
  }
  context.globalAlpha = 1;
}
// Draws only while the canvas is on screen. Levels arrive with the audio.
class Wave {
  declare canvas;
  declare level: number;
  declare target: number;
  declare still;
  declare frame: number;
  declare cache;

  constructor(canvas) {
    this.canvas = canvas;
    this.level = this.target = 0;
    this.still = matchMedia("(prefers-reduced-motion: reduce)");
    this.cache = {};
  }
  set(level) {
    this.target = Math.max(0, Math.min(1, level));
  }
  start() {
    if (this.frame) return;
    this.cache.colors = null;
    const step = (time) => {
      this.level += (this.target - this.level) * 0.22;
      drawWave(
        this.canvas,
        this.level,
        this.still.matches ? 0 : time,
        this.cache,
      );
      this.frame = requestAnimationFrame(step);
    };
    this.frame = requestAnimationFrame(step);
  }
  stop() {
    cancelAnimationFrame(this.frame);
    this.frame = null;
    this.level = this.target = 0;
  }
}
// A view can start between samples of a larger buffer. Only its own complete
// PCM16 samples belong to the microphone block.
function measureAudio(bytes) {
  const view = ArrayBuffer.isView(bytes)
    ? new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    : new DataView(bytes);
  const count = Math.floor(view.byteLength / 2);
  let power = 0;
  for (let i = 0; i < count; i++) power += view.getInt16(2 * i, true) ** 2;
  const mean = count ? power / count : 0;
  // Speech sits between about -50 and -15 dB. Map that range to the ridge.
  const db = 10 * Math.log10(mean / 2 ** 30 + 1e-9);
  return { mean, level: Math.max(0, Math.min(1, (db + 52) / 36)) };
}
function loudness(bytes) {
  return measureAudio(bytes).level;
}
if (typeof module !== "undefined")
  module.exports = { loudness, measureAudio, ridge };

export type { Wave, loudness, ridge, hash };

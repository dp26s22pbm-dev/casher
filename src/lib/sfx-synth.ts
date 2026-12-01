/**
 * Bodega sounds built with the Web Audio API, so the app ships no extra audio files.
 * Each function schedules its sound on the given context and routes it to `out`.
 */

const jitter = (amount: number) => 1 + (Math.random() * 2 - 1) * amount;

/** A struck-metal tone: sine partials with a fast attack and exponential decay. */
function ring(ctx: AudioContext, out: AudioNode, at: number, freq: number, decay: number, level: number, partials: number[] = [1, 2.76, 5.4]) {
  partials.forEach((ratio, i) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value = freq * ratio;
    const peak = level / (i + 1);
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(peak, at + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, at + decay / (i + 1));
    osc.connect(gain).connect(out);
    osc.start(at);
    osc.stop(at + decay + 0.05);
  });
}

/** A short burst of filtered noise, used for clicks, thumps, and the drawer sliding. */
function noise(ctx: AudioContext, out: AudioNode, at: number, duration: number, level: number, filter: { type: BiquadFilterType; from: number; to?: number; q?: number }) {
  const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const biquad = ctx.createBiquadFilter();
  biquad.type = filter.type;
  biquad.Q.value = filter.q ?? 1;
  biquad.frequency.setValueAtTime(filter.from, at);
  if (filter.to) biquad.frequency.exponentialRampToValueAtTime(filter.to, at + duration);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(level, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
  src.connect(biquad).connect(gain).connect(out);
  src.start(at);
}

/** A low sine that drops in pitch quickly: the thud of the drawer hitting its stop. */
function thump(ctx: AudioContext, out: AudioNode, at: number, level: number) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(140, at);
  osc.frequency.exponentialRampToValueAtTime(48, at + 0.12);
  gain.gain.setValueAtTime(level, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.16);
  osc.connect(gain).connect(out);
  osc.start(at);
  osc.stop(at + 0.2);
}

/**
 * The bell on a shop door. Three variants:
 * 0: a rattle of small bells, 1: a two-note ding-dong, 2: a three-note rising chime.
 * Returns the sound's length in seconds.
 */
export function playDoorChime(ctx: AudioContext, out: AudioNode, variant: number): number {
  const t = ctx.currentTime + 0.02;
  const v = jitter(0.15);
  if (variant === 0) {
    let at = t;
    for (let i = 0; i < 7; i++) {
      ring(ctx, out, at, (2600 + Math.random() * 900) * jitter(0.03), 0.35 + Math.random() * 0.2, 0.16 * v, [1, 2.4, 3.9]);
      at += 0.04 + Math.random() * 0.07;
    }
    return 1.1;
  }
  if (variant === 1) {
    ring(ctx, out, t, 880, 0.9, 0.3 * v);
    ring(ctx, out, t + 0.42, 698, 1.2, 0.3 * v);
    return 1.7;
  }
  ring(ctx, out, t, 659, 0.7, 0.26 * v);
  ring(ctx, out, t + 0.16, 784, 0.7, 0.26 * v);
  ring(ctx, out, t + 0.32, 1047, 1.1, 0.28 * v);
  return 1.5;
}

/** The register drawer opening: a key click, the drawer sliding out, then the bell. */
export function playRegisterOpen(ctx: AudioContext, out: AudioNode): number {
  const t = ctx.currentTime + 0.02;
  const v = jitter(0.12);
  noise(ctx, out, t, 0.03, 0.5 * v, { type: "highpass", from: 2500 });
  noise(ctx, out, t + 0.05, 0.28, 0.22 * v, { type: "bandpass", from: 500, to: 1800, q: 0.8 });
  thump(ctx, out, t + 0.3, 0.45 * v);
  ring(ctx, out, t + 0.3, 2637, 1.0, 0.24 * v, [1, 1.5, 2.01, 4.1]);
  return 1.4;
}

/** The drawer being pushed shut: a short slide and a hard thud. */
export function playRegisterClose(ctx: AudioContext, out: AudioNode): number {
  const t = ctx.currentTime + 0.02;
  const v = jitter(0.12);
  noise(ctx, out, t, 0.2, 0.2 * v, { type: "bandpass", from: 1600, to: 450, q: 0.8 });
  thump(ctx, out, t + 0.2, 0.6 * v);
  noise(ctx, out, t + 0.2, 0.05, 0.3 * v, { type: "lowpass", from: 1800 });
  return 0.6;
}

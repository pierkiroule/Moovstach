export const BANDS = Object.freeze({bass: [20, 160], mid: [160, 2000], treble: [2000, 12000]});
const clamp01 = value => Math.max(0, Math.min(1, value));

// FFT magnitudes arrive in decibels. Each band is averaged as energy so a
// single loud harmonic does not saturate a whole register.
export function bandLevels(frequencies, sampleRate, fftSize, {floor = -78, ceiling = -18} = {}) {
  if (!(sampleRate > 0) || !(fftSize > 0) || !frequencies?.length) throw new RangeError('Spectre audio invalide.');
  const binHz = sampleRate / fftSize;
  const levels = {};
  for (const [name, [low, high]] of Object.entries(BANDS)) {
    const start = Math.max(1, Math.floor(low / binHz));
    const end = Math.min(frequencies.length - 1, Math.ceil(high / binHz));
    let energy = 0, count = 0;
    for (let i = start; i <= end; i++) {
      const linear = 10 ** (frequencies[i] / 20);
      energy += linear * linear;
      count++;
    }
    const decibels = count ? 10 * Math.log10(energy / count + 1e-12) : floor;
    levels[name] = clamp01((decibels - floor) / (ceiling - floor));
  }
  return levels;
}

// Waveform bytes are unsigned 8-bit around 128.
export function levelFromWaveform(bytes) {
  if (!bytes?.length) return 0;
  let sum = 0;
  for (let i = 0; i < bytes.length; i++) {
    const centered = (bytes[i] - 128) / 128;
    sum += centered * centered;
  }
  return clamp01(Math.sqrt(sum / bytes.length));
}

export function smoothLevel(previous, next, rate = .35) {
  const amount = clamp01(rate);
  return previous + (clamp01(next) - previous) * amount;
}

// One reaction curve for the whole scene: the dream matter follows the low
// register, the painted actors breathe with the overall level.
export function reactivityGain(sample, amount = 0) {
  const depth = clamp01(amount);
  const bass = clamp01(sample?.bass ?? 0);
  const level = clamp01(sample?.level ?? 0);
  return {
    binder: 1 + depth * .55 * bass,
    pulse: 1 + depth * .06 * level + depth * .04 * bass,
  };
}

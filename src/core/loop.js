import {wrap} from './math.js';

export function phaseAt(elapsedMs, durationMs) {
  if (!Number.isFinite(elapsedMs) || !Number.isFinite(durationMs) || durationMs <= 0) {
    throw new RangeError('Invalid loop time or duration');
  }
  return wrap(elapsedMs, durationMs) / durationMs;
}

// Explicit timestamps make the clock independent of RAF, browser and renderer.
export class LoopClock {
  #duration; #elapsed = 0; #startedAt = null;
  constructor(durationMs = 8000) {
    phaseAt(0, durationMs);
    this.#duration = durationMs;
  }
  get durationMs() { return this.#duration; }
  get playing() { return this.#startedAt !== null; }
  elapsed(now) {
    if (!Number.isFinite(now)) throw new RangeError('Invalid timestamp');
    return this.#elapsed + (this.playing ? now - this.#startedAt : 0);
  }
  phase(now) { return phaseAt(this.elapsed(now), this.#duration); }
  play(now) {
    this.elapsed(now);
    if (!this.playing) this.#startedAt = now;
  }
  pause(now) {
    this.#elapsed = this.elapsed(now);
    this.#startedAt = null;
  }
  seek(phase, now) {
    if (!Number.isFinite(phase)) throw new RangeError('Invalid phase');
    this.elapsed(now);
    this.#elapsed = wrap(phase) * this.#duration;
    if (this.playing) this.#startedAt = now;
  }
  setDuration(durationMs, now) {
    phaseAt(0, durationMs);
    const phase = this.phase(now);
    this.#duration = durationMs;
    this.seek(phase, now);
  }
}

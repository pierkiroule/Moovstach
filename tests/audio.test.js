import test from 'node:test';
import assert from 'node:assert/strict';
import {bandLevels, levelFromWaveform, smoothLevel, reactivityGain} from '../src/audio/reactivity.js';

const fftSize = 1024, sampleRate = 44100;
const spectrum = () => new Float32Array(fftSize / 2).fill(-100);
const binHz = sampleRate / fftSize;
const bin = hz => Math.round(hz / binHz);

test('a low tone feeds bass only and a high tone feeds treble', () => {
  const low = spectrum(); low[bin(80)] = -10;
  const bass = bandLevels(low, sampleRate, fftSize);
  assert.ok(bass.bass > .5, `bass ${bass.bass}`);
  assert.ok(bass.mid < .05 && bass.treble < .05);

  const high = spectrum(); high[bin(6000)] = -10;
  const treble = bandLevels(high, sampleRate, fftSize);
  assert.ok(treble.treble > .5, `treble ${treble.treble}`);
  assert.ok(treble.bass < .05);
});

test('silence is zero, loudness is bounded and monotonic', () => {
  const silent = bandLevels(spectrum(), sampleRate, fftSize);
  assert.deepEqual(silent, {bass: 0, mid: 0, treble: 0});
  const quiet = spectrum(), loud = spectrum();
  quiet[bin(500)] = -50; loud[bin(500)] = -20;
  assert.ok(bandLevels(loud, sampleRate, fftSize).mid > bandLevels(quiet, sampleRate, fftSize).mid);
  for (const value of Object.values(bandLevels(loud, sampleRate, fftSize))) assert.ok(value >= 0 && value <= 1);
  assert.throws(() => bandLevels(spectrum(), 0, fftSize), /invalide/);
});

test('waveform level is zero for silence and one for full scale', () => {
  assert.equal(levelFromWaveform(new Uint8Array(64).fill(128)), 0);
  assert.equal(levelFromWaveform(new Uint8Array(64).fill(255)), 127 / 128);
  assert.ok(Math.abs(levelFromWaveform(new Uint8Array(64).fill(192)) - .5) < 1e-9);
});

test('smoothing converges without overshoot and stays bounded', () => {
  let level = 0;
  for (let i = 0; i < 200; i++) level = smoothLevel(level, 1);
  assert.ok(level > .99 && level <= 1);
  assert.equal(smoothLevel(.5, 5, 1), 1);
  assert.equal(smoothLevel(.5, -3, 1), 0);
  assert.equal(smoothLevel(.4, .8, 0), .4);
});

test('reactivity is inert at zero and bounded when active', () => {
  const sample = {level: 1, bass: 1, mid: .5, treble: .2};
  assert.deepEqual(reactivityGain(sample, 0), {binder: 1, pulse: 1});
  const gain = reactivityGain(sample, 1);
  assert.equal(gain.binder, 1.55);
  assert.ok(gain.pulse > 1 && gain.pulse < 1.12);
  assert.equal(reactivityGain({level: 9, bass: -2}, 1).pulse, 1.06);
});

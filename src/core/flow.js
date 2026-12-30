import {encodeBytes, decodeBytes} from './base64.js';

// A flow is a tiny vector field, not a simulation. Every cell holds a bounded
// direction in [-1,1]; the shader turns it into a periodic UV offset, so the
// matter breathes in and out and the loop closes exactly on itself.
export const MAX_FLOW = 128;
export const DEFAULT_FLOW = 64;

const cache = new WeakMap();

export function createFlow(w = DEFAULT_FLOW, h = DEFAULT_FLOW) {
  if (!Number.isSafeInteger(w) || !Number.isSafeInteger(h) || w < 1 || h < 1) throw new TypeError('Invalid flow size');
  if (w > MAX_FLOW || h > MAX_FLOW) throw new RangeError('Flow too large');
  const data = new Uint8Array(w * h * 2).fill(128);
  return {w, h, data: encodeBytes(data)};
}

export function flowBytes(flow) {
  if (!flow) return null;
  let bytes = cache.get(flow);
  if (!bytes) {
    bytes = decodeBytes(flow.data);
    if (bytes.length !== flow.w * flow.h * 2) throw new TypeError('Flow payload does not match its size');
    cache.set(flow, bytes);
  }
  return bytes;
}

const clamp = value => Math.max(-1, Math.min(1, value));

// The brush nudges cells towards the gesture direction with a radial falloff.
// Coordinates are normalised, so the same stroke works at any resolution.
export function paintFlow(flow, dabs) {
  if (!flow) throw new TypeError('Flow required');
  const bytes = flowBytes(flow);
  for (const dab of dabs) {
    const radius = Math.max(.01, dab.r ?? .12);
    const amount = Math.max(0, Math.min(1, dab.amount ?? .5));
    const x0 = Math.max(0, Math.floor((dab.x - radius) * flow.w));
    const x1 = Math.min(flow.w - 1, Math.ceil((dab.x + radius) * flow.w));
    const y0 = Math.max(0, Math.floor((dab.y - radius) * flow.h));
    const y1 = Math.min(flow.h - 1, Math.ceil((dab.y + radius) * flow.h));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const u = (x + .5) / flow.w, v = (y + .5) / flow.h;
        const distance = Math.hypot(u - dab.x, v - dab.y) / radius;
        if (distance >= 1) continue;
        // Parabolic bulge: the centre of the brush saturates, the rim barely moves.
        const weight = (1 - distance * distance) * amount;
        const i = (y * flow.w + x) * 2;
        const dx = (bytes[i] - 128) / 127, dy = (bytes[i + 1] - 128) / 127;
        const nextX = clamp(dx + (clamp(dab.dx ?? 0) - dx) * weight);
        const nextY = clamp(dy + (clamp(dab.dy ?? 0) - dy) * weight);
        bytes[i] = 128 + Math.round(nextX * 127);
        bytes[i + 1] = 128 + Math.round(nextY * 127);
      }
    }
  }
  flow.version = (flow.version ?? 0) + 1;
  return flow;
}

export function flushFlow(flow) {
  if (!flow) return flow;
  flow.data = encodeBytes(flowBytes(flow));
  return flow;
}

// Bilinear sample in [-1,1]; outside the field (or without one) there is no flow.
export function flowAt(flow, u, v) {
  if (!flow) return {x: 0, y: 0};
  const bytes = flowBytes(flow);
  const x = Math.min(flow.w - 1, Math.max(0, u * flow.w - .5));
  const y = Math.min(flow.h - 1, Math.max(0, v * flow.h - .5));
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const x1 = Math.min(flow.w - 1, x0 + 1), y1 = Math.min(flow.h - 1, y0 + 1);
  const fx = x - x0, fy = y - y0;
  const read = (px, py, channel) => (bytes[(py * flow.w + px) * 2 + channel] - 128) / 127;
  const mix = channel => {
    const a = read(x0, y0, channel) * (1 - fx) + read(x1, y0, channel) * fx;
    const b = read(x0, y1, channel) * (1 - fx) + read(x1, y1, channel) * fx;
    return a * (1 - fy) + b * fy;
  };
  return {x: mix(0), y: mix(1)};
}

// Periodic displacement: zero at phase 0 and 1, so an exported loop is seamless.
export function flowOffset(flow, u, v, phase, amplitude = .04) {
  const vector = flowAt(flow, u, v);
  const raw = Math.sin(2 * Math.PI * phase);
  // Snap the seam so the exported loop really ends where it started.
  const swing = Math.abs(raw) < 1e-9 ? 0 : raw;
  return {x: vector.x * amplitude * swing, y: vector.y * amplitude * swing};
}

export function flowEmpty(flow) {
  if (!flow) return true;
  const bytes = flowBytes(flow);
  for (let i = 0; i < bytes.length; i++) if (bytes[i] !== 128) return false;
  return true;
}

export function validateFlowField(flow) {
  if (flow === undefined || flow === null) return;
  if (!flow || typeof flow !== 'object' || Array.isArray(flow)) throw new TypeError('Invalid flow');
  if (!Number.isSafeInteger(flow.w) || !Number.isSafeInteger(flow.h) || flow.w < 1 || flow.h < 1
    || flow.w > MAX_FLOW || flow.h > MAX_FLOW) throw new TypeError('Invalid flow size');
  if (typeof flow.data !== 'string' || !flow.data.length) throw new TypeError('Invalid flow data');
  if (flowBytes(flow).length !== flow.w * flow.h * 2) throw new TypeError('Invalid flow payload');
}

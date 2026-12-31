const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const LOOKUP = new Uint8Array(128).fill(255);
for (let i = 0; i < ALPHABET.length; i++) LOOKUP[ALPHABET.charCodeAt(i)] = i;
LOOKUP['='.charCodeAt(0)] = 0;

// Pure base64 so masks persist identically in Node and in the browser,
// without btoa/Buffer and without touching the DOM.
export function encodeBytes(bytes) {
  if (!(bytes instanceof Uint8Array)) throw new TypeError('Bytes required');
  if(typeof bytes.toBase64==='function')return bytes.toBase64();
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i], b = bytes[i + 1], c = bytes[i + 2];
    out += ALPHABET[a >> 2];
    out += ALPHABET[((a & 3) << 4) | ((b ?? 0) >> 4)];
    out += b === undefined ? '=' : ALPHABET[((b & 15) << 2) | ((c ?? 0) >> 6)];
    out += c === undefined ? '=' : ALPHABET[c & 63];
  }
  return out;
}

export function decodeBytes(text) {
  if (typeof text !== 'string') throw new TypeError('Base64 string required');
  if (text.length % 4) throw new TypeError('Invalid base64 length');
  if(typeof Uint8Array.fromBase64==='function')return Uint8Array.fromBase64(text);
  const pad = text.endsWith('==') ? 2 : text.endsWith('=') ? 1 : 0;
  const out = new Uint8Array((text.length / 4) * 3 - pad);
  let o = 0;
  for (let i = 0; i < text.length; i += 4) {
    const c0 = LOOKUP[text.charCodeAt(i)], c1 = LOOKUP[text.charCodeAt(i + 1)];
    const c2 = LOOKUP[text.charCodeAt(i + 2)], c3 = LOOKUP[text.charCodeAt(i + 3)];
    if ([c0, c1, c2, c3].some(v => v === 255)) throw new TypeError('Invalid base64 character');
    out[o++] = (c0 << 2) | (c1 >> 4);
    if (o < out.length) out[o++] = ((c1 & 15) << 4) | (c2 >> 2);
    if (o < out.length) out[o++] = ((c2 & 3) << 6) | c3;
  }
  return out;
}

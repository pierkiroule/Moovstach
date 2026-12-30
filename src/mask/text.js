import {maskFromBytes} from '../core/actor.js';
import {graphemes, textLines} from '../core/typography.js';

// Typography is a stencil, not a new engine: the letters are rasterised once
// into the same alpha mask the lasso produces, then everything else (cut,
// erase, clone, group, flow) applies unchanged.
export const TEXT_FONTS = Object.freeze([
  {id: 'serif', label: 'Serif', stack: 'Georgia, "Times New Roman", serif'},
  {id: 'sans', label: 'Sans', stack: '"Helvetica Neue", Helvetica, Arial, sans-serif'},
  {id: 'mono', label: 'Mono', stack: '"Courier New", Courier, monospace'},
  {id: 'slab', label: 'Slab', stack: 'Rockwell, "Courier Bold", Georgia, serif'},
]);

export const textFont = id => (TEXT_FONTS.find(font => font.id === id) ?? TEXT_FONTS[0]);
export const fontCss = (id, size) => `700 ${Math.max(1, size)}px ${textFont(id).stack}`;

function layout(ctx, text, fontSize, fontId) {
  const lines = textLines(text);
  ctx.font = fontCss(fontId, fontSize);
  const lineHeight = fontSize * 1.2;
  const top = -((lines.length - 1) * lineHeight) / 2;
  return lines.map((line, index) => {
    const width = ctx.measureText(line).width;
    const y = top + index * lineHeight;
    const pieces = [];
    let x = -width / 2;
    for (const part of graphemes(line)) {
      const pieceWidth = ctx.measureText(part).width;
      pieces.push({text: part, x, y, width: pieceWidth});
      x += pieceWidth;
    }
    return {text: line, width, x: -width / 2, y, pieces};
  });
}

let measurer;
// Legibility first: a word too wide for the matter is shrunk, never clipped.
export function fitFontSize({text, font = 'serif', size, width, height, marginX = .92, marginY = .9}) {
  measurer ??= document.createElement('canvas').getContext('2d');
  const measure = value => {
    measurer.font = fontCss(font, value);
    const lines = textLines(text);
    const widest = lines.reduce((widest, line) => Math.max(widest, measurer.measureText(line).width), 0);
    return {widest, blockHeight: lines.length * value * 1.2};
  };
  let fitted = Math.max(1, size);
  const first = measure(fitted);
  if (first.widest > width * marginX) fitted *= (width * marginX) / first.widest;
  const second = measure(fitted);
  if (second.blockHeight > height * marginY) fitted *= (height * marginY) / second.blockHeight;
  return Math.max(1, fitted);
}

function alphaMask(ctx, width, height) {
  const data = ctx.getImageData(0, 0, width, height).data;
  const bytes = new Uint8Array(width * height);
  for (let i = 0; i < bytes.length; i++) bytes[i] = data[i * 4 + 3];
  return maskFromBytes(width, height, bytes);
}

// `transform` places the block centre in mask pixels; the mask keeps the
// photograph's aspect ratio so it can be sampled with the same UVs.
export function textMask({text, font = 'serif', fontSize, transform, width, height, perGrapheme = false}) {
  if (!(width > 0) || !(height > 0)) throw new TypeError('Invalid mask size');
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', {willReadFrequently: true});
  const {x = width / 2, y = height / 2, rotation = 0, scale = 1} = transform ?? {};
  const size = fitFontSize({text, font, size: fontSize ?? height * .3, width, height});

  const place = () => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.translate(x, y);
    ctx.rotate(rotation);
    ctx.scale(scale, scale);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.font = fontCss(font, size);
  };

  // One layout pass gives both the block mask and the per-grapheme offsets,
  // so separations follow the typeset advance widths instead of naive splits.
  place();
  const lines = layout(ctx, text, size, font);

  place();
  for (const line of lines) ctx.fillText(line.text, line.x, line.y);
  const mask = alphaMask(ctx, width, height);

  const pieces = [];
  if (perGrapheme) {
    for (const line of lines) {
      for (const piece of line.pieces) {
        if (!piece.text.trim()) continue;
        place();
        ctx.fillText(piece.text, piece.x, piece.y);
        pieces.push({text: piece.text, mask: alphaMask(ctx, width, height)});
      }
    }
  }
  return {mask, pieces, lines: lines.length};
}

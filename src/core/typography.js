// Typography is only another way to produce a mask, so the text logic stays
// pure: segmentation and line layout, no canvas, no DOM.

let segmenter;

// Grapheme clusters, never UTF-16 units: "É", "👍🏽" and combining marks each
// stay one unit, so a separated letter is a letter and not half a code point.
export function graphemes(text) {
  const value = String(text ?? '');
  if (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function') {
    segmenter ??= new Intl.Segmenter(undefined, {granularity: 'grapheme'});
    return [...segmenter.segment(value)].map(part => part.segment).filter(part => part !== '\n' && part !== '\r');
  }
  return [...value].filter(part => part !== '\n' && part !== '\r');
}

// Lines are kept exactly as typed: spaces, empty lines and accents survive.
export function textLines(text) {
  return String(text ?? '').replace(/\r\n?/g, '\n').split('\n');
}

export function textIsEmpty(text) {
  return !String(text ?? '').replace(/\s/g, '').length;
}

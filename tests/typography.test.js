import test from 'node:test';
import assert from 'node:assert/strict';
import {graphemes, textLines, textIsEmpty} from '../src/core/index.js';

test('graphemes keep accents and emoji clusters whole', () => {
  assert.deepEqual(graphemes('Été'), ['É', 't', 'é']);
  const combining = graphemes('e\u0301');
  assert.equal(combining.length, 1, 'combining accent is one grapheme');
  assert.equal(combining[0].normalize('NFC'), 'é');
  assert.deepEqual(graphemes('A👍🏽'), ['A', '👍🏽'], 'skin tone stays with the emoji');
  assert.deepEqual(graphemes(''), []);
  assert.deepEqual(graphemes('a\nb'), ['a', 'b'], 'line breaks are not letters');
});

test('lines keep spaces, accents and empty lines as typed', () => {
  assert.deepEqual(textLines('deux  mots'), ['deux  mots']);
  assert.deepEqual(textLines('a\r\nb\n\nc'), ['a', 'b', '', 'c']);
  assert.deepEqual(textLines('  '), ['  ']);
  assert.equal(textIsEmpty(' \n\t'), true);
  assert.equal(textIsEmpty(' rêve '), false);
});

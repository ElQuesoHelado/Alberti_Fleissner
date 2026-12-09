import test from 'node:test';
import assert from 'node:assert/strict';
import { ALGORITHMS, EXAMPLES, encodeText, checkReference } from '../web/algorithms.js';

const abc = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';
const results = { sha256: abc, 'sha512-256': '53048e2681941ef99b2e29b76b4c7dabe4c2d0c634fc6d46e0e2f13107e7af23' };

test('las seis variantes se identifican por separado, incluso con la misma longitud', () => {
  assert.equal(ALGORITHMS.length, 6);
  assert.equal(new Set(ALGORITHMS.map(item => item.id)).size, 6);
  assert.equal(checkReference('sha256', results['sha512-256'], results).state, 'different');
  assert.equal(checkReference('sha512-256', results['sha512-256'], results).state, 'match');
});

test('UTF-8 conserva símbolos, tildes, emojis y alfabetos de otros idiomas', () => {
  for (const value of [...Object.values(EXAMPLES), '中文 日本語 العربية', '@#$%&*<>[]{}', '👩🏽‍💻', 'a\0b']) {
    assert.deepEqual([...encodeText(value)], [...Buffer.from(value, 'utf8')]);
    assert.equal(new TextDecoder().decode(encodeText(value)), value);
  }
  assert.equal(encodeText(EXAMPLES.emoji).length, 9);
});

test('no recorta espacios ni normaliza Unicode ni añade saltos de línea', () => {
  assert.equal(encodeText('').length, 0);
  assert.equal(encodeText('abc').length, 3);
  assert.equal(encodeText(' abc \n').length, 6);
  assert.notDeepEqual(encodeText('é'), encodeText('e\u0301'));
  assert.notDeepEqual(encodeText('abc\n'), encodeText('abc\r\n'));
});

test('la referencia admite mayúsculas y espacios exteriores', () => {
  assert.equal(checkReference('sha256', `  ${abc.toUpperCase()}\n`, results).state, 'match');
});

test('distingue referencia vacía, inválida, pendiente y diferente', () => {
  assert.equal(checkReference('sha256', '  ', null).state, 'empty');
  assert.equal(checkReference('sha256', 'xyz', results).state, 'invalid');
  assert.equal(checkReference('sha256', 'g'.repeat(64), results).state, 'invalid');
  assert.equal(checkReference('sha256', abc.slice(1), results).state, 'invalid');
  assert.equal(checkReference('sha256', abc, null).state, 'waiting');
  assert.equal(checkReference('sha256', '0'.repeat(64), results).state, 'different');
});

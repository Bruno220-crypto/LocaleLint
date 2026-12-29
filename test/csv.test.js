'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const { parse, stringify, CsvError } = require('../src/csv.js');

test('preserves a UTF-8 signature, whitespace, empty cells and multiline text', () => {
  const text = '\uFEFFKey,Source,de\r\nhi,"Hey, ""Mira""\r\n!", Hallo \r\n,Back,\r\n';
  const result = parse(text);
  assert.deepEqual(result, {
    rows: [
      ['Key', 'Source', 'de'],
      ['hi', 'Hey, "Mira"\r\n!', ' Hallo '],
      ['', 'Back', ''],
    ],
    lines: [1, 2, 4], bom: true, newline: '\r\n',
  });
  assert.equal(stringify(result.rows, result), text);
});

test('tracks physical lines across mixed newline styles and ignores only truly blank lines', () => {
  const text = '\n\r\nSource,de\r\n\r"one\ntwo\rthree\r\nfour",ja\r\n""\n \n,\nshort\ra,b,c,';
  const result = parse(text);
  assert.deepEqual(result.rows, [
    ['Source', 'de'], ['one\ntwo\rthree\r\nfour', 'ja'], [''], [' '],
    ['', ''], ['short'], ['a', 'b', 'c', ''],
  ]);
  assert.deepEqual(result.lines, [3, 5, 9, 10, 11, 12, 13]);
  assert.equal(result.newline, '\n');
});

test('uses the first record separator outside quotes and defaults to CRLF', () => {
  assert.equal(parse('"a\rb\nc"\r\nd').newline, '\r\n');
  assert.equal(parse('a\rb').newline, '\r');
  assert.equal(parse('"a\nb"').newline, '\r\n');
  assert.equal(stringify([[''], ['a', ''], ['"']]), '""\r\na,\r\n""""\r\n');
  assert.deepEqual(parse('x,y,').rows, [['x', 'y', '']]);
});

test('reports invalid CSV at the offending physical line or the opening quote', () => {
  for (const [text, line, pattern] of [
    ['', 1, /no records/],
    ['\uFEFF\r\n\n', 1, /no records/],
    ['a\n"b\nc"\nd"e', 4, /Unexpected quote/],
    ['a\nb,"c\nd', 2, /Unclosed/],
    ['a\r\n"b\nc"x', 3, /closing quote/],
    ['a\nb\0', 2, /NUL/],
    ['a,"b\r\nc\0"', 2, /NUL/],
    ['"""', 1, /Unclosed/],
  ]) {
    assert.throws(() => parse(text), error => {
      assert.ok(error instanceof CsvError);
      assert.equal(error.line, line);
      assert.match(error.message, pattern);
      return true;
    });
  }
});

test('round-trips combinations of reserved characters and Unicode without normalization', () => {
  const cells = ['', ',', '"', '""', '\r', '\r\n', '\n', ',",', '  ', '\uFEFF', '遊ぶ', '🎲', 'e\u0301'];
  const rows = cells.flatMap(left => [[left], ...cells.map(right => [left, right, left + right])]);
  for (const newline of ['\r\n', '\n', '\r']) {
    for (const bom of [false, true]) {
      const csv = stringify(rows, { newline, bom });
      assert.ok(csv.endsWith(newline));
      const parsed = parse(csv);
      assert.deepEqual(parsed.rows, rows);
      assert.equal(parsed.bom, bom);
      assert.equal(parsed.newline, newline);
    }
  }
  assert.deepEqual(parse(stringify([['\uFEFFSource']])).rows, [['\uFEFFSource']]);
});

test('rejects invalid input types, NUL and nonstandard line endings when writing', () => {
  assert.throws(() => parse(null), TypeError);
  assert.throws(() => stringify([[]]), TypeError);
  assert.throws(() => stringify([[null]]), TypeError);
  assert.throws(() => stringify([['a\0b']]), TypeError);
  assert.throws(() => stringify([['a']], { newline: ';' }), TypeError);
});

test('exposes the browser API without CommonJS or a network connection', () => {
  const sandbox = {};
  vm.runInNewContext(readFileSync(require.resolve('../src/csv.js'), 'utf8'), sandbox);
  const browser = sandbox.LocaleCSV;
  assert.equal(browser.stringify(browser.parse('a,"b,b"').rows), 'a,"b,b"\r\n');
  assert.throws(() => browser.parse('"'), browser.CsvError);
});

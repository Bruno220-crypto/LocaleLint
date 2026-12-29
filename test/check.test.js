'use strict';

const assert = require('node:assert/strict');
const { test } = require('node:test');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const { CsvError } = require('../src/csv.js');
const { analyze, parameters } = require('../src/check.js');

function diagnostics(result) {
  return result.issues.map(i => [i.code, i.severity, i.line, i.column]);
}

test('a source-only table needs no keys, context, examples or translations', () => {
  const result = analyze('Source\nBack\nBACK\nback\n');
  assert.equal(result.sourceIndex, 0);
  assert.equal(result.keyIndex, undefined);
  assert.equal(result.contextIndex, undefined);
  assert.deepEqual(result.locales, []);
  assert.deepEqual(result.coverage, []);
  assert.deepEqual(result.issues, []);
});

test('empty keys are reusable and matching is case sensitive, even for special property names', () => {
  const result = analyze('Source,Key\nA,\nB,\nC,  \nD,  \nE,back\nF,Back\nG,__proto__\nH,__proto__');
  assert.deepEqual(diagnostics(result), [['duplicate-key', 'error', 9, 'Key']]);
  assert.equal(result.issues[0].key, '__proto__');
  assert.equal(result.issues[0].first, 8);
});

test('only identical Source and Context pairs collide, independent of Examples and Location', () => {
  const result = analyze([
    'Key,Source,Context,Example,Location',
    'b1,Back,Menu,Button,Frame', 'b2,Back,Player,Body,Mesh',
    'b3,Back,menu,Button,Frame', 'b4,Back,Menu,Another note,Label',
    'b5,Back,Menu,,', 'b6,Back,,,', 'b7,Back,,,',
  ].join('\n'));
  assert.deepEqual(result.locales, []);
  assert.deepEqual(result.issues.map(i => [i.code, i.column, i.line, i.first]), [
    ['duplicate-source', 'Context', 5, 2],
    ['duplicate-source', 'Context', 6, 2],
    ['duplicate-source', 'Context', 8, 7],
  ]);
  assert.deepEqual(diagnostics(analyze('Source\nBack\nBack')), [['duplicate-source', 'error', 3, 'Source']]);
});

test('diagnostics track physical lines and editor indexes after blank and multiline records', () => {
  const result = analyze('\r\nKey,Source,de\r\nx,"a\r\nb",A\r\n\r\nx,"a\r\nb",\r\n');
  assert.deepEqual(result.lines, [2, 3, 6]);
  assert.deepEqual(result.issues.map(i => [i.code, i.line, i.row, i.col, i.first]), [
    ['duplicate-key', 6, 2, 0, 3], ['duplicate-source', 6, 2, 1, 3], ['missing', 6, 2, 2, undefined],
  ]);
});

test('header errors carry the first actual line and normalized names must be unique', () => {
  for (const [header, pattern] of [
    ['Key,de', /Missing Source/], ['Source,,fr', /Column 2/],
    ['Source, SOURCE ', /Duplicate column/], ['Source,pt_BR,PT-br', /Duplicate column/],
  ]) {
    assert.throws(() => analyze('\n\n' + header), error => {
      assert.ok(error instanceof CsvError);
      assert.equal(error.line, 3);
      assert.match(error.message, pattern);
      return true;
    });
  }
});

test('wrong record widths identify the row without inventing missing target cells', () => {
  const result = analyze('Source,fr,de\nPlay,Jouer\nQuit,Quitter,Beenden,extra');
  assert.deepEqual(diagnostics(result), [['width', 'error', 2, ''], ['width', 'error', 3, '']]);
  assert.deepEqual(result.issues.map(i => [i.expected, i.actual, i.col]), [[3, 2, -1], [3, 4, -1]]);
  assert.deepEqual(result.coverage, [{ locale: 'fr', filled: 2, total: 2 }, { locale: 'de', filled: 1, total: 2 }]);
});

test('blank sources do not trigger duplicate, missing or parameter comparison noise', () => {
  const result = analyze('Key,Source,de\nx, ,\ny,,{Player}\nz,,\nw,Start,   ');
  assert.deepEqual(diagnostics(result), [
    ['source', 'error', 2, 'Source'], ['source', 'error', 3, 'Source'],
    ['source', 'error', 4, 'Source'], ['missing', 'warning', 5, 'de'],
  ]);
});

test('locale filters fold case and underscores, keep header order, and leave source checks active', () => {
  const input = ' Key ,SOURCE,pt_BR,fr,zh-Hant-TW,Location\nx,Play,Jogar,,玩,Menu\nx,Exit,Sair,{oops},退出,Menu';
  const result = analyze(input, { locales: ['zh-hant-tw', 'PT-br', 'pt_BR'] });
  assert.deepEqual(result.locales, ['pt_BR', 'zh-Hant-TW']);
  assert.deepEqual(result.coverage, [
    { locale: 'pt_BR', filled: 2, total: 2 }, { locale: 'zh-Hant-TW', filled: 2, total: 2 },
  ]);
  assert.deepEqual(result.issues.map(i => i.code), ['duplicate-key']);
  assert.deepEqual(analyze(input).issues.filter(i => i.locale === 'fr').map(i => i.code), ['missing', 'parameters']);
  assert.throws(() => analyze(input, { locales: ['es'] }), /No translation column.*es/);
  assert.throws(() => analyze(input, { locales: ['key'] }), CsvError);
});

test('named and numbered parameters may be reordered, with repeated tokens intact', () => {
  const result = analyze([
    'Source,de', '{Player_Name} scored {score:int} for {Player_Name},{score:int} für {Player_Name} von {Player_Name}',
    '${1:num} and {2:int} gems,{2:int} Edelsteine und ${1:num}',
  ].join('\n'));
  assert.deepEqual(result.issues, []);
});

test('a changed name is an error with exact missing and extra tokens', () => {
  const result = analyze('Source,es\n{name} {coins:int} {coins:int},{Name} {coins:int} {bonus}');
  assert.deepEqual(diagnostics(result), [['parameters', 'error', 2, 'es']]);
  assert.deepEqual(result.issues[0].missing, ['{name}', '{coins:int}']);
  assert.deepEqual(result.issues[0].extra, ['{Name}', '{bonus}']);
});

test('format changes or token repetition without name changes are review warnings', () => {
  const result = analyze('Source,fr\n{1:fixed},{1:num}\n{n} {n},{n}\n{name},{name} {name}');
  assert.deepEqual(result.issues.map(i => [i.code, i.severity, i.missing, i.extra]), [
    ['parameter-variant', 'warning', ['{1:fixed}'], ['{1:num}']],
    ['parameter-variant', 'warning', ['{n}'], []],
    ['parameter-variant', 'warning', [], ['{name}']],
  ]);
});

test('named and numbered parameters mixed in one cell are errors in either language', () => {
  const result = analyze('Source,de\n{Player} {1:int},{1:int} {Player}');
  assert.deepEqual(diagnostics(result), [['mixed', 'error', 2, 'Source'], ['mixed', 'error', 2, 'de']]);
  assert.deepEqual(result.issues.map(i => i.locale), ['', 'de']);
});

test('supported format specifiers are case sensitive and unknown tokens identify the cell', () => {
  const formats = ['int', 'fixed', 'num', 'HEX', 'hex', 'datetime', 'iso8601', 'shorttime', 'shortdatetime', 'shortdate', 'translate'];
  const tokens = formats.map(format => '{x:' + format + '}');
  assert.deepEqual(parameters(tokens.join(' ')), { tokens, unknown: '', mixed: false, braces: false });
  const result = analyze('Source,de\n{x:Hex},{x:Hex}');
  assert.deepEqual(diagnostics(result), [['format', 'warning', 2, 'Source'], ['format', 'warning', 2, 'de']]);
  assert.deepEqual(result.issues.map(i => i.token), ['{x:Hex}', '{x:Hex}']);
});

test('broken source braces warn and suppress unreliable parameter comparisons', () => {
  const result = analyze('Source,de\nHello {name,Hallo {name}\nText,Text }');
  assert.deepEqual(diagnostics(result), [['braces', 'warning', 2, 'Source'], ['braces', 'warning', 3, 'de']]);
});

test('header-only files report an empty table with zero target entries', () => {
  const result = analyze('\nSource,de\n');
  assert.deepEqual(diagnostics(result), [['empty-table', 'warning', 2, '']]);
  assert.deepEqual(result.coverage, [{ locale: 'de', filled: 0, total: 0 }]);
});

test('entry limit counts data rows only, excluding header and blank lines', () => {
  const atLimit = 'Source\n\n' + Array.from({ length: 10_000 }, (_, i) => String(i)).join('\n');
  assert.deepEqual(analyze(atLimit).issues, []);
  assert.deepEqual(diagnostics(analyze(atLimit + '\nextra')), [['entry-limit', 'error', 1, '']]);
});

test('upload size uses UTF-8 bytes including BOM and accepts exactly 2,000,000 bytes', () => {
  const prefix = '\uFEFFSource\n';
  const atLimit = prefix + '遊'.repeat((2_000_000 - Buffer.byteLength(prefix) - 1) / 3) + 'x';
  assert.equal(Buffer.byteLength(atLimit, 'utf8'), 2_000_000);
  assert.deepEqual(analyze(atLimit).issues, []);
  assert.deepEqual(diagnostics(analyze(atLimit + 'x')), [['file-size', 'warning', 1, '']]);
});

test('classic browser scripts produce the same diagnostic data as CommonJS', () => {
  const sandbox = vm.createContext({ TextEncoder });
  for (const path of ['../src/csv.js', '../src/check.js']) {
    vm.runInContext(readFileSync(require.resolve(path), 'utf8'), sandbox);
  }
  const input = 'Key,Source,de\nwin,Victory {name},Sieg {Name}\nend,Exit,';
  assert.equal(JSON.stringify(sandbox.LocaleLint.analyze(input)), JSON.stringify(analyze(input)));
});

'use strict';

const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const { mkdtempSync, readFileSync, rmdirSync, unlinkSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const test = require('node:test');

const cli = join(__dirname, '..', 'bin', 'localelint.js');
const header = 'Key,Context,Example,Source,de,fr\r\n';
const valid = header + 'start,,,Play,Spielen,Jouer\r\n';
const missing = header + 'start,,,Play,Spielen,\r\n';

function run(args, input = '', cwd = __dirname) {
  const result = spawnSync(process.execPath, [cli, ...args], {
    input, cwd, encoding: 'utf8', timeout: 10000, windowsHide: true,
  });
  assert.ifError(result.error);
  assert.equal(result.signal, null);
  return result;
}

test('help explains stdin and exit codes', () => {
  const result = run(['--help']);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /standard input/);
  assert.match(result.stdout, /Exit codes/);
  assert.equal(result.stderr, '');
});

test('invalid arguments fail with code 2 before checking a file', () => {
  for (const args of [[], ['one', 'two'], ['--unknown'], ['-', '--locales'], ['-', '--locales=de,,fr']]) {
    const result = run(args);
    assert.equal(result.status, 2);
    assert.equal(result.stdout, '');
    assert.match(result.stderr, /localelint:/);
  }
});

test('missing files and argument errors are machine-readable in JSON mode', () => {
  for (const arg of ['no-such-directory/absent.csv', '--typo']) {
    const result = run([arg, '--json']);
    assert.equal(result.status, 2);
    assert.ok(JSON.parse(result.stdout).error.message);
    assert.equal(result.stderr, '');
  }
});

test('invalid UTF-8 is rejected instead of inserting replacement characters', () => {
  const result = run(['-'], Buffer.from([0xc3, 0x28]));
  assert.equal(result.status, 2);
  assert.match(result.stderr, /UTF-8/);
});

test('file input preserves UTF-8 BOM, supports --, and leaves original bytes unchanged', t => {
  const dir = mkdtempSync(join(tmpdir(), 'localelint-'));
  const name = '-Übersetzungen 1.csv';
  const path = join(dir, name);
  const contents = '\ufeff' + valid.replace('Spielen', 'Öffnen');
  writeFileSync(path, contents);
  t.after(() => {
    unlinkSync(path);
    rmdirSync(dir);
  });
  const result = run(['--strict', '--', name], '', dir);
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.match(result.stdout, /de 1\/1/);
  assert.match(result.stdout, /fr 1\/1/);
  assert.equal(readFileSync(path, 'utf8'), contents);
});

test('stdin produces a compact JSON report without a copy of the input', () => {
  const result = run(['-', '--json'], valid);
  assert.equal(result.status, 0, result.stderr || result.stdout);
  assert.equal(result.stderr, '');
  assert.doesNotMatch(result.stdout, /Spielen|Jouer/);
  const { entries, errors, warnings, coverage, issues } = JSON.parse(result.stdout);
  assert.equal(entries, 1);
  assert.equal(errors, 0);
  assert.equal(warnings, 0);
  assert.deepEqual(issues, []);
  assert.deepEqual(coverage.map(c => [c.locale, c.filled, c.total]), [['de', 1, 1], ['fr', 1, 1]]);
});

test('missing translation warns by default, fails with strict, and respects locale filters', () => {
  const relaxed = run(['-'], missing);
  assert.equal(relaxed.status, 0, relaxed.stderr);
  assert.match(relaxed.stdout, /stdin:2 \[fr\].*warning/);
  const strict = run(['--strict', '--json', '--locales', 'de, fr', '-'], missing);
  assert.equal(strict.status, 1);
  const report = JSON.parse(strict.stdout);
  assert.equal(report.errors, 0);
  assert.equal(report.warnings, 1);
  assert.equal(report.issues[0].locale, 'fr');
  const filtered = run(['-', '--strict', '--locales=de'], missing);
  assert.equal(filtered.status, 0, filtered.stderr || filtered.stdout);
  assert.doesNotMatch(filtered.stdout, /fr 0\/1/);
});

test('duplicate keys fail without strict, with physical lines after quoted newlines', () => {
  const input = header + 'start,,"one\ntwo",Play,Spielen,Jouer\nstart,,,Back,Zurück,Retour\n';
  const result = run(['--json', '-'], input);
  assert.equal(result.status, 1, result.stdout);
  const report = JSON.parse(result.stdout);
  assert.equal(report.entries, 2);
  assert.ok(report.errors >= 1);
  assert.ok(report.issues.some(issue => issue.line === 4 && issue.severity === 'error'));
});

test('unclosed quoted cells are input errors with a line number', () => {
  const result = run(['--json', '-'], header + 'start,,,"Play,Spielen,Jouer');
  assert.equal(result.status, 2);
  assert.equal(result.stderr, '');
  const { error } = JSON.parse(result.stdout);
  assert.equal(error.line, 2);
  assert.ok(error.message);
});

test('terminal output escapes control characters in untrusted keys', () => {
  const result = run(['-'], missing.replace('start', 'start\x1b[31m'));
  assert.doesNotMatch(result.stdout, /\x1b/);
  assert.match(result.stdout, /start\\u001b/);
});

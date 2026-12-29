'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { execFileSync } = require('node:child_process');
const { analyze } = require('../src/check.js');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('the example fix addresses each finding and only edits flagged cells', () => {
  const demo = analyze(read('examples/skyport.csv'));
  const clean = analyze(read('examples/clean.csv'));
  assert.equal(demo.issues.filter(i => i.severity === 'error').length, 2);
  assert.equal(demo.issues.filter(i => i.severity === 'warning').length, 5);
  assert.deepEqual(clean.issues, []);
  for (const { row, col } of demo.issues) {
    assert.notEqual(demo.rows[row][col], clean.rows[row][col]);
    demo.rows[row][col] = clean.rows[row][col];
  }
  assert.deepEqual(demo.rows, clean.rows);
});

test('the offline build contains a parseable script, the demo and no remote resources', () => {
  execFileSync(process.execPath, [path.join(root, 'scripts', 'build.js')]);
  const html = read('dist/LocaleLint.html');
  assert.match(html, /connect-src 'none'/);
  assert.doesNotMatch(html, /<(?:link|script|img)\b[^>]*(?:href|src)=["'](?!data:)/i);
  assert.ok(html.includes('LocaleLint ' + JSON.parse(read('package.json')).version));
  assert.ok(html.includes('/issues/new?template=feedback.yml'));
  const scripts = [...html.matchAll(/<script>([\s\S]+?)<\/script>/g)];
  assert.equal(scripts.length, 1);
  assert.doesNotThrow(() => new vm.Script(scripts[0][1]));
  assert.ok(html.includes(JSON.stringify(read('examples/skyport.csv'))));
});

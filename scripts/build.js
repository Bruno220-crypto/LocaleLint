'use strict';
// A single portable file. No network, bundler, dependency install or local server.
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const demo = JSON.stringify(read('examples/skyport.csv')).replace(/</g, '\\u003c');
const js = [read('src/csv.js'), read('src/check.js'), 'const demo = ' + demo + ';', read('web/app.js')].join('\n');
const html = read('web/shell.html')
  .replace('/* STYLE */', () => read('web/style.css'))
  .replace('/* SCRIPT */', () => js.replace(/<\/script/gi, '<\\/script'));
fs.mkdirSync(path.join(root, 'dist'), { recursive: true });
fs.writeFileSync(path.join(root, 'dist/LocaleLint.html'), html);
console.log('Built dist/LocaleLint.html');

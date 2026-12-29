// Run identical rules in the CLI and the local HTML editor.
;(function () {
  'use strict';
  const csv = typeof module !== 'undefined' && module.exports ? require('./csv.js') : globalThis.LocaleCSV;
  const formats = new Set([
    'int', 'fixed', 'num', 'HEX', 'hex', 'datetime', 'iso8601',
    'shorttime', 'shortdatetime', 'shortdate', 'translate',
  ]);
  const localeName = /^[a-z]{2,3}(?:[-_][a-z0-9]{2,8})*$/i;
  const fold = name => name.trim().replace(/_/g, '-').toLowerCase();

  // Match exact token counts. The language can change word order freely.
  function parameters(value) {
    const tokens = [];
    const kinds = new Set();
    let unknown = '';
    const rest = value.replace(/\{(\w+)(?::(\w+))?\}/g, (token, name, format) => {
      tokens.push(token);
      kinds.add(/^\d+$/.test(name) ? 'number' : 'name');
      if (format && !formats.has(format) && !unknown) unknown = token;
      return '';
    });
    return { tokens, unknown, mixed: kinds.size > 1, braces: /[{}]/.test(rest) };
  }

  function difference(expected, actual) {
    const counts = new Map();
    for (const token of actual) counts.set(token, (counts.get(token) || 0) + 1);
    return expected.filter(token => {
      if (!counts.get(token)) return true;
      counts.set(token, counts.get(token) - 1);
      return false;
    });
  }

  function schema(header, requested, line) {
    const columns = new Map();
    const available = [];
    header.forEach((name, i) => {
      const field = fold(name);
      if (!field) throw new csv.CsvError('Column ' + (i + 1) + ' has no name.', line);
      if (columns.has(field)) throw new csv.CsvError('Duplicate column "' + name + '".', line);
      columns.set(field, i);
      if (field !== 'key' && localeName.test(field)) available.push(name.trim());
    });
    if (!columns.has('source')) {
      throw new csv.CsvError('Missing Source column. Use a comma-separated UTF-8 table.', line);
    }
    const selected = requested && new Set(requested.map(fold));
    if (selected) {
      for (const locale of selected) {
        if (!available.some(col => fold(col) === locale)) {
          throw new csv.CsvError('No translation column for "' + locale + '".', line);
        }
      }
    }
    return {
      index: key => columns.get(fold(key)),
      locales: available.filter(col => !selected || selected.has(fold(col))),
    };
  }

  // Row is an array index (header = 0). Line is the physical line in the file.
  function analyze(text, { locales: requested } = {}) {
    const table = csv.parse(text);
    const { rows, lines } = table;
    const { index, locales } = schema(rows[0], requested, lines[0]);
    const coverage = locales.map(locale => ({ locale, filled: 0, total: rows.length - 1 }));
    const keys = new Map();
    const pairs = new Map();
    const issues = [];
    const sourceIndex = index('source');
    const keyIndex = index('key');
    const contextIndex = index('context');
    const targets = coverage.map(stat => ({ stat, col: index(stat.locale) }));

    function issue(row, col, code, message, severity = 'error', locale = '', detail = {}) {
      issues.push({
        severity, code, line: lines[row], row, column: rows[0][col] || '', col: col ?? -1,
        locale, key: row ? rows[row][keyIndex] || '' : '', message, ...detail,
      });
    }

    if (rows.length === 1) issue(0, null, 'empty-table', 'Add at least one source entry.', 'warning');
    if (rows.length - 1 > 10000) issue(0, null, 'entry-limit', 'The table exceeds 10,000 entries. Split it before upload.');
    if (new TextEncoder().encode(text).length > 2000000) {
      issue(0, null, 'file-size', 'The CSV exceeds 2 MB. Check the upload size.', 'warning');
    }

    function inspect(p, row, col, locale) {
      if (p.braces) issue(row, col, 'braces', 'Check unmatched or literal braces.', 'warning', locale);
      if (p.unknown) issue(row, col, 'format', 'Check the format in ' + p.unknown + '.', 'warning', locale, { token: p.unknown });
      if (p.mixed) issue(row, col, 'mixed', 'Use either named or numbered parameters in this cell.', 'error', locale);
    }

    for (let r = 1; r < rows.length; r++) {
      const cells = rows[r];
      const key = cells[keyIndex] || '';
      const source = cells[sourceIndex] || '';
      const context = cells[contextIndex] || '';
      if (cells.length !== rows[0].length) {
        issue(r, null, 'width', 'Expected ' + rows[0].length + ' fields, found ' + cells.length + '. Check delimiters and quotes.',
          'error', '', { expected: rows[0].length, actual: cells.length });
      }
      if (key.trim()) {
        const first = keys.get(key);
        if (first) issue(r, keyIndex, 'duplicate-key', 'Key already used on line ' + first + '. Give this entry a unique key.',
          'error', '', { first });
        else keys.set(key, lines[r]);
      }
      if (!source.trim()) {
        issue(r, sourceIndex, 'source', 'Enter the original in-game text in Source.');
      } else {
        const pair = JSON.stringify([source, context]);
        const first = pairs.get(pair);
        if (first) issue(r, contextIndex ?? sourceIndex, 'duplicate-source',
          'Source and Context match line ' + first + '. Check the context or merge the entries.', 'error', '', { first });
        else pairs.set(pair, lines[r]);
      }

      const original = parameters(source);
      inspect(original, r, sourceIndex, '');
      for (const { stat, col } of targets) {
        const { locale } = stat;
        const value = cells[col] || '';
        if (!value.trim()) {
          if (source.trim() && col < cells.length) {
            issue(r, col, 'missing', 'Add a translation or confirm that fallback is intentional.', 'warning', locale);
          }
          continue;
        }
        stat.filled++;
        const translated = parameters(value);
        inspect(translated, r, col, locale);
        if (!source.trim() || original.braces) continue;
        const missing = difference(original.tokens, translated.tokens);
        const extra = difference(translated.tokens, original.tokens);
        if (!missing.length && !extra.length) continue;
        const message = [missing.length && 'Missing ' + missing.join(', '), extra.length && 'Unexpected ' + extra.join(', ')]
          .filter(Boolean).join('. ') + '. Match the source parameters.';
        // Format changes and repeated tokens can be deliberate editorial choices.
        const names = items => new Set(items.map(item => item.slice(1, -1).split(':')[0]));
        const a = names(original.tokens);
        const b = names(translated.tokens);
        const sameNames = a.size === b.size && [...a].every(name => b.has(name));
        issue(r, col, sameNames ? 'parameter-variant' : 'parameters', message,
          sameNames ? 'warning' : 'error', locale, { missing, extra });
      }
    }
    return { ...table, locales, coverage, issues, sourceIndex, keyIndex, contextIndex };
  }

  const api = { analyze, parameters };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else globalThis.LocaleLint = api;
})();

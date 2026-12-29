// The same parser runs in the offline page and the Node CLI.
;(function () {
  'use strict';

  class CsvError extends Error {
    constructor(message, line) {
      super(message);
      this.name = 'CsvError';
      this.line = line;
    }
  }

  function isBreak(ch) {
    return ch === '\n' || ch === '\r';
  }

  // Keep the original cells and physical line numbers. Schema validation is
  // intentionally separate so tools can still inspect rows of uneven width.
  function parse(text) {
    if (typeof text !== 'string') throw new TypeError('Expected CSV text.');
    const bom = text.startsWith('\uFEFF');
    let pos = bom ? 1 : 0;
    let line = 1;
    let newline;
    const rows = [];
    const lines = [];

    function consumeBreak(inQuotes) {
      const start = pos++;
      if (text[start] === '\r' && text[pos] === '\n') pos++;
      if (!inQuotes && !newline) newline = text.slice(start, pos);
      line++;
    }

    function readField() {
      const quoted = text[pos] === '"';
      const openingLine = line;
      if (quoted) pos++;
      const start = pos;
      while (pos < text.length) {
        const ch = text[pos];
        if (ch === '\0') {
          throw new CsvError('Unexpected NUL character. Save the file as UTF-8 CSV.', line);
        }
        if (ch === '"') {
          if (!quoted) throw new CsvError('Unexpected quote in an unquoted field.', line);
          if (text[pos + 1] === '"') {
            pos += 2;
            continue;
          }
          const end = pos++;
          if (pos < text.length && text[pos] !== ',' && !isBreak(text[pos])) {
            throw new CsvError('Expected a comma or line break after the closing quote.', line);
          }
          return text.slice(start, end).replace(/""/g, '"');
        }
        if (!quoted && (ch === ',' || isBreak(ch))) break;
        if (isBreak(ch)) consumeBreak(true);
        else pos++;
      }
      if (quoted) throw new CsvError('Unclosed quoted field.', openingLine);
      return text.slice(start, pos);
    }

    while (pos < text.length) {
      if (isBreak(text[pos])) {
        consumeBreak(false);
        continue;
      }
      lines.push(line);
      const row = [readField()];
      while (text[pos] === ',') {
        pos++;
        row.push(readField());
      }
      rows.push(row);
      if (pos < text.length) consumeBreak(false);
    }
    if (!rows.length) throw new CsvError('The CSV file contains no records.', 1);
    return { rows, lines, bom, newline: newline || '\r\n' };
  }

  function stringify(rows, { bom = false, newline = '\r\n' } = {}) {
    if (!['\r\n', '\n', '\r'].includes(newline)) {
      throw new TypeError('Expected CRLF, LF or CR as the record separator.');
    }
    const records = rows.map(row => {
      if (!Array.isArray(row) || !row.length) {
        throw new TypeError('Each CSV row needs at least one field.');
      }
      return row.map(value => {
        if (typeof value !== 'string' || value.includes('\0')) {
          throw new TypeError('Each CSV field must be a string without NUL characters.');
        }
        // A bare single empty field looks like a blank line. A leading U+FEFF
        // can look like the file signature. Quote both so they round-trip.
        if ((row.length === 1 && !value) || value.startsWith('\uFEFF') || /[",\r\n]/.test(value)) {
          return '"' + value.replace(/"/g, '""') + '"';
        }
        return value;
      }).join(',');
    });
    return (bom ? '\uFEFF' : '') + (records.length ? records.join(newline) + newline : '');
  }

  const api = { parse, stringify, CsvError };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else globalThis.LocaleCSV = api;
})();

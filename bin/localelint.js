#!/usr/bin/env node
'use strict';

const { readFileSync } = require('node:fs');
const { parseArgs } = require('node:util');

const help = `LocaleLint · Check a Roblox localization table offline

Usage
  localelint <file.csv|-> [--locales de,fr] [--strict] [--json]

  -                 Read UTF-8 CSV from standard input
  --locales de,fr   Check only these translation columns
  --strict          Fail on warnings as well as errors
  --json            Write a JSON report to stdout
  -h, --help        Show this help

Exit codes
  0  Checks passed
  1  Errors found, or warnings in strict mode
  2  Invalid arguments, unreadable file or invalid input
`;

// Keep untrusted CSV text on a single line and out of terminal control sequences.
function printable(value) {
  return String(value).replace(/[\x00-\x1f\x7f-\x9f\u2028-\u202e\u2066-\u2069]/g,
    char => '\\u' + char.charCodeAt(0).toString(16).padStart(4, '0'));
}

function readTable(file) {
  const bytes = readFileSync(file === '-' ? 0 : file);
  try {
    // Let the CSV parser detect and record the BOM itself.
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    throw new Error('Cannot decode this CSV. Save the table as UTF-8 and retry.');
  }
}

function formatReport(file, report) {
  const lines = report.issues.map(issue => {
    const column = issue.column ? ' [' + printable(issue.column) + ']' : '';
    const key = issue.key ? ' (' + printable(issue.key) + ')' : '';
    return `${printable(file)}:${issue.line}${column}${key} ${issue.severity} ${issue.code} — ${printable(issue.message)}`;
  });
  if (lines.length) lines.push('');
  if (report.coverage.length) {
    lines.push(report.coverage.map(({ locale, filled, total }) =>
      `${printable(locale)} ${filled}/${total}`).join('   '));
  }
  const { entries, errors, warnings } = report;
  lines.push(`Entries ${entries} · Errors ${errors} · Warnings ${warnings}`);
  return lines.join('\n');
}

function run(args) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      help: { type: 'boolean', short: 'h' },
      json: { type: 'boolean' },
      strict: { type: 'boolean' },
      locales: { type: 'string' },
    },
  });
  if (values.help) {
    process.stdout.write(help);
    return 0;
  }
  if (positionals.length !== 1) {
    throw new Error('Expected one CSV filename or - for stdin. Run localelint --help for usage.');
  }
  const locales = values.locales?.split(',').map(locale => locale.trim());
  if (locales?.includes('')) {
    throw new Error('Expected a comma-separated list after --locales, such as de,fr.');
  }
  const file = positionals[0];
  const text = readTable(file);
  const { analyze } = require('../src/check.js');
  const { rows, coverage, issues } = analyze(text, { locales });
  const errors = issues.filter(issue => issue.severity === 'error').length;
  const warnings = issues.filter(issue => issue.severity === 'warning').length;
  const report = { entries: rows.length - 1, errors, warnings, coverage, issues };
  console.log(values.json ? JSON.stringify(report) : formatReport(file === '-' ? 'stdin' : file, report));
  return errors || (values.strict && warnings) ? 1 : 0;
}

const args = process.argv.slice(2);
try {
  process.exitCode = run(args);
} catch (error) {
  // Option parsing can itself fail. Only inspect arguments before the -- separator.
  const flags = args.includes('--') ? args.slice(0, args.indexOf('--')) : args;
  if (flags.includes('--json')) {
    console.log(JSON.stringify({ error: { message: error.message, line: error.line } }));
  } else {
    const location = error.line ? `line ${error.line} — ` : '';
    console.error('localelint: ' + location + printable(error.message));
  }
  process.exitCode = 2;
}

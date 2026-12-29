# LocaleLint

Catch broken Roblox translations before they reach players. LocaleLint checks the same CSV in a browser, on the command line and in a pull request.

**[Try the interactive demo](https://bruno220-crypto.github.io/LocaleLint/?lang=en)** · [Offline download](https://github.com/Bruno220-crypto/LocaleLint/releases/latest/download/LocaleLint.html) · [GitHub Action](docs/CI.md) · [Deutsch](docs/DE.md)

Suppose `Welcome, {Player_Name}!` becomes `Willkommen!` in German. The cell is filled, but the greeting has lost the player's name. In the demo, click **+ {Player_Name}** and **Apply change**. The error count drops from two to one.

The browser processes the CSV locally. You can try the demo without an account. [Tell us what you tried](https://github.com/Bruno220-crypto/LocaleLint/issues/new?template=feedback.yml) or [report a bug](https://github.com/Bruno220-crypto/LocaleLint/issues/new/choose) on GitHub. Please use invented examples in public reports.

![LocaleLint demo](docs/preview.png)

## Try the editor

If you have the standalone **LocaleLint.html** download, open it directly in a browser. The file includes the editor and a demo table. You can also build it from the project root with Node.js 20 or newer. There are no dependencies to install.

```sh
npm run build
```

Open `dist/LocaleLint.html` and select **EN** for English or **DE** for German.

1. Try the built-in demo or drop your own CSV onto the window.
2. Select a language to filter its issues, then choose a finding. Each progress bar counts filled cells, including those with errors.
3. Edit the cell and choose **Apply change** or press **Ctrl + Enter** to run the checks again. Use **Undo** to revert an edit.
4. Choose **Export → Save CSV copy** before closing the page. The copy includes all languages, even when filtered. You can also export the findings as JSON.

Edits stay in memory until you save a copy. The editor accepts files up to 8 MiB. Fix malformed CSV and inconsistent row widths in the original file, then reopen it.

## Run from the command line

The CLI works directly from the source checkout with Node.js 20 or newer.

```sh
node bin/localelint.js examples/skyport.csv
node bin/localelint.js examples/clean.csv --strict
node bin/localelint.js examples/skyport.csv --locales de,fr --json
```

[Skyport](examples/skyport.csv) deliberately contains **2 errors and 5 warnings**. Compare it with the [corrected table](examples/clean.csv), which passes in strict mode.

| Option | Effect |
| --- | --- |
| `-` in place of a filename | Read UTF-8 CSV from standard input. |
| `--locales de,fr` | Check only those translation columns. Source and table checks still run. |
| `--strict` | Fail on warnings as well as errors. |
| `--json` | Print a report with `entries`, `errors`, `warnings`, `coverage` and `issues` to standard output. Invalid input produces an `error` object instead. |

| Exit code | Meaning |
| --- | --- |
| `0` | Checks passed under the selected policy. |
| `1` | Errors found, or warnings found in strict mode. |
| `2` | Invalid arguments, unreadable file, malformed CSV or invalid header. |

## Check a pull request

Add this step after checking out your own repository. See the [complete workflow and input options](docs/CI.md) for a copyable example. Job logs may include keys, file names and placeholders. Use the local editor or CLI for files you cannot share with your CI runner.

```yaml
- name: Check German and French translations
  uses: Bruno220-crypto/LocaleLint@v0.2.0
  with:
    file: localization/game.csv
    locales: de,fr
    strict: 'true'
```

See the [project workflow](.github/workflows/test.yml) for a complete example that also runs the tests and builds the offline editor.

## Table format and checks

Use comma-separated UTF-8 with a header. Quoted commas, multiline cells, escaped quotes and an optional UTF-8 BOM are supported.

```csv
Key,Context,Example,Source,de,es-MX
nav.back,Menu.Nav,,Back,Zurück,Atrás
avatar.back,Menu.Outfit,,Back,Rücken,Espalda
```

- Only `Source` is required. Each nonempty `Key` and each `Source` plus `Context` pair must be unique. Two entries can share a source when their contexts differ.
- LocaleLint recognizes headers with two or three letters, optionally followed by hyphen- or underscore-separated groups of 2–8 letters or digits. It excludes `Key` and ignores case when matching headers. Short custom columns like `ID` can look like languages. Use `--locales` to target the intended columns.
- Parameters may change order. Missing or extra parameter names and mixed named and numbered parameters are errors. Changes in format or repetition, unfamiliar formats, stray braces and blank translations prompt review.

LocaleLint cannot judge translation quality or predict how your game handles fallback. Keep a backup and review the exported changes before uploading to Roblox. A blank translation can remove an existing translation. Test the result in your game.

Roblox Creator Hub covers [table fields and uniqueness](https://create.roblox.com/docs/production/localization/manual-translations), [dynamic text and formats](https://create.roblox.com/docs/production/localization/translate-dynamic-content) and [upload behavior and limits](https://create.roblox.com/docs/production/localization/add-translations).

## Contributing

Run `npm test` before submitting changes. See [Contributing](CONTRIBUTING.md) for reporting and testing guidance. LocaleLint is an independent project under the MIT license.

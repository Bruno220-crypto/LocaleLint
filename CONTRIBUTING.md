# Contributing to LocaleLint

## Report a problem

Include the steps you took, your browser or Node.js version, and what you expected to see. Reduce the input to a header and the fewest rows that reproduce the problem. Invent names and strings but keep any relevant punctuation, line breaks and placeholders.

For example, the German text below loses the player name.

```csv
Key,Context,Example,Source,de
welcome,,,Hello {player}!,Hallo!
```

Never attach a real game export. Check screenshots and command output for private information too.

## Test a change

Use Node.js 20 or later. Run these commands from the project root.

```sh
npm test
npm run build
node bin/localelint.js examples/clean.csv --strict
```

The clean example should exit with code 0. For a rule change, add tests for both a failing row and a similar valid row. Keep the validation logic shared between the CLI and the offline page. For interface changes, open the rebuilt HTML offline and try the affected workflow in German and English.

Describe the behavior you changed and which checks you ran in your pull request.

# Check Roblox translations in pull requests

LocaleLint can catch a missing `{Player_Name}` before a translation change reaches your game. It reads a CSV from your checkout and prints findings in the job log. It never writes to the table or contacts Roblox.

## Add the check

Commit a localization table that your repository is allowed to contain. Save this workflow as `.github/workflows/translations.yml` and replace `localization/game.csv` with its path. No project dependency installation or Roblox credentials are required.

```yaml
name: Roblox translations
on: [pull_request, push]
permissions:
  contents: read
jobs:
  translations:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
        with:
          persist-credentials: false
      - uses: Bruno220-crypto/LocaleLint@v0.2.0
        with:
          file: localization/game.csv
```

For a reproducible build, replace `v0.2.0` with the full 40-character commit SHA of the release you have reviewed. Use a runner with Bash. The action sets up Node.js 24 and runs the CLI bundled with that release.

## Choose what blocks a merge

The default checks all detected languages. Errors fail the check. Warnings like an empty translation are reported but allowed, so teams using fallback text can adopt the check immediately.

To require complete German and French text, replace the final `with` block with the following.

```yaml
        with:
          file: localization/game.csv
          locales: de,fr
          strict: 'true'
```

The language filter limits translation checks. Source and table checks still cover every row. To block a merge, make the job a required status check in your branch rules.

## Try it safely

Start with the [clean example](../examples/clean.csv). In a test branch, change `"Willkommen, {Player_Name}!"` to `Willkommen!` and keep the source unchanged. The check should report the German placeholder on line 2. Restore the token and run the check again.

The `exit-code` output is `0` for success, `1` for findings that fail the check, or `2` for invalid input such as a missing column or malformed CSV. See [the action self-test](../.github/workflows/action-check.yml) for examples of both expected outcomes.

GitHub runners process your repository files. Job logs may contain keys, file names and placeholders. Keep unpublished strings in a suitably private repository, or use the [local editor or CLI](../README.md) instead.

# Changelog

## Unreleased

## 2.4.1 - 2026-12-13

### Changed

- Dependencies: `chalk` is back on `^5.6.2` (it was `^6`, which requires Node 22). `chalk` 6 made installs on Node 18 and 20 print an engine warning, and fail when engine checks are strict, even though the package supports Node 18 and up. `chalk` 5 has the same API, and the output is unchanged.
- Security: `fast-xml-parser` bumped to `^5.12.1`, and the `qs` override raised to `^6.17.2`, to pick up fixes for moderate advisories.
- CI now runs lint and tests on Node 18, 20 and 22 (it was 20 and 22), so Node 18 support is checked on every PR.

## 2.4.0 - 2026-12-09

### Changed

- Maestro: the flow header now works like a Cypress `describe`. Its `properties: team:`, `properties: category:` and `tags:` are added to every labeled check, and a label can add more teams or categories on top (they combine and repeat tags count once, the same as Cypress and Playwright). The header `caseId` is still only used for flows with no labels. A label cannot remove a header team or category.
- **Visible change for existing Maestro users:** when a flow sets `name:` in its YAML header, that name is now added in front of each labeled check's test name (for example `name: Profile` and the label `shows the avatar [C301]` give "Profile shows the avatar"), like the `describe` text in Cypress names. Flows without `name:` keep the same names as before.
- Test names no longer keep a double space when a `[tag]` sits in the middle of a title (for example `Profile [DataTeam] sends the usage event` is now "Profile sends the usage event"). This applies to Cypress, Playwright and Maestro.

## 2.3.0 - 2026-12-07

### Added

- `--tag <value>` (also `--tag=<value>`) for ticket-specific daily runs. `qa-shadow-report playwright --tag eng-12343` creates the daily tab `Aug 20, 2026 - eng-12343` (and the CSV file `Aug 20, 2026 - eng-12343.csv` with `--csv`). Works with every framework and the `todays-report` command. Only letters, digits, `-`, `_` and `.` are kept in the tag, and the tab title is kept within Google Sheets' 100 character limit.
- A tagged run does not block, or get blocked by, the normal daily report for the same day. If the tagged tab already exists, `--duplicate` adds the usual timestamp suffix.
- A tagged run skips the weekly and monthly summaries, and the weekly and monthly summaries ignore tagged tabs. `--tag` is rejected for `weekly-summary` and `monthly-summary`.

## 2.2.2 - 2026-12-06

### Fixed
- Weekly and monthly summaries work with `googleapis` 174 (`gaxios` 7). The response URL is now a `URL` object, and the old string-only check made the summary fail with "Expected url to be a string" and leave a half-built tab.
- Monthly and weekly summaries no longer leave an empty tab behind. If there are no daily tabs to summarise, no tab is created and the CLI says so. If a step fails after the tab is created, the tab is deleted again (best effort), and the original error is still reported.
- The summary request lists are sent as a flat list, not wrapped in another list, and an empty list is never sent (that caused "Must specify at least one request").
- A failed monthly or weekly summary no longer stops the daily report from uploading. The run still exits with code 1 at the end if any step failed. The weekly summary is skipped when the daily report fails, because it reads the daily tabs.
- A summary tab that already exists under a copy name, such as `Monthly summary Nov 2026-2` or `Monthly summary Nov 2026_153045`, now counts as existing, so a plain run does not create it again. The same applies to weekly summaries.
- A leftover summary tab alone no longer makes the tool think last month has data. Only real daily tabs (for example `Nov 5, 2026`) count.
- `--duplicate` now also applies to summaries in a full run. An existing summary no longer blocks a copy, but a summary is still only made when there are daily tabs to summarise (and, for weekly, at the end of the week).
- `createSummaryTitle` now uses the month and year it is given.

## 2.2.1 - 2026-12-03

### Fixed
- Google Sheets: a report with exactly one result row no longer fails with "Total number of rows must be an integer greater than header row index." (for example one Playwright test, or one Maestro flow with no labels). A run with zero result rows now prints "No test results were found" and creates no tab.
- Google Sheets: the header formulas are built and checked before the daily tab is created, and if anything fails after the tab is created it is deleted again. A failed run no longer leaves an empty dated tab that makes later runs skip the day.
- When today's report already exists, the CLI prints a notice that mentions `--duplicate` instead of silently doing nothing.
- A failed run now exits with code 1 in Sheets mode too (it did only for `--csv`), so CI shows the failure.
- The config file is now looked for starting from the folder you run the command in, then from the package folder. This fixes `npx qa-shadow-report maestro` in projects with no `package.json` (Swift/iOS repos). Relative paths in the config (`testData`, `maestroReport`, `maestroOutputDir`, `maestroFlowsDir`, `csvDownloadsPath`) resolve against the folder the config was found in.
- Error messages for formula problems keep the real reason (`Failed to process header with formulas: <reason>`) and the original error as `cause`.
- A custom `csvDownloadsPath` now prints "custom downloads folder path ..." instead of "Using default downloads folder."

## 2.2.0 - 2026-12-01

### Added
- Unit tests for previously uncovered modules (#126, thanks [maestro-00](https://github.com/maestro-00)).
- Maestro support: `qa-shadow-report maestro` (or `qasr ms`). It reads the JUnit report, the step logs from `--test-output-dir`, and the flow YAML. Each step with a `label:` becomes a row, and its `[tags]` fill Team, Category and Manual Case. A flow with no labels is one row.
- New `not run` state for steps blocked by an earlier failure, with a `# not run tests` header count. The count only appears when such rows exist.
- Optional config fields: `maestroReport`, `maestroOutputDir`, `maestroFlowsDir`. `testData` is not required for Maestro.
- `qasr-setup` offers Maestro (`ms`).
- README: a note that Maestro works with no changes to flows and improves with labels, plus tips for writing flows that report well.

### Changed
- Maestro rows stay in step order inside each flow instead of being sorted by test name, and the extra `unlabeled step failed` row sits where the step failed, before the `not run` rows it blocked. Cypress and Playwright rows are still sorted by test name.
- Maestro Google Sheets get extra formatting: wider test name and error columns, grey italic `not run` rows, orange italic text for failed optional checks, and a thick line between flows. Cypress and Playwright Sheets are unchanged.
- The `# skipped/pending tests` formula excludes `not run`. Cypress and Playwright counts are unchanged.
- Google Sheet conditional formatting now colors `skipped`, `pending`, and `not run` with the same yellow highlight. `flaky` is still uncolored.

### Fixed
- Playwright reports tests at any nesting depth, including file-level tests and tests inside nested `test.describe` blocks. Previously only tests that were exactly one `test.describe` deep were read, which could drop failures and report 100% passed.
- Flaky Playwright tests (failed, then passed on retry) are recorded as `flaky` instead of skipped. The CSV adds a `# flaky tests` line only when there are flaky results, and flaky is not counted as a clean pass. The Google Sheet header layout is unchanged and has no flaky row, so when flaky tests are present, passed + failed + skipped may not add up to the total in the Sheet header or in weekly and monthly summaries. The test rows themselves still show the flaky state.
- Native Playwright tags (`{ tag: ['@billing'] }`) feed Team and Category, alongside `[billing]`-style tags in titles.
- Every distinct team and category tag from a describe and from the test is kept (comma-joined, duplicates removed). One tag does not override another.
- Terminal color codes are stripped from report error messages.
- Setup detection no longer depends only on a flag inside the installed package. A project with a `shadowReportConfig` file (`.js`, `.ts`, or `.mjs`) is treated as configured, so reinstalls and `npx` no longer restart the wizard. The wizard is also skipped when there is no interactive terminal, or when a framework is passed with `--csv`. `CI=1` is no longer required when a config file exists. A first-time interactive run with no config and no arguments still starts the wizard.
- Google Sheet header formulas now match team, category, and type values as exact comma-separated tokens, so a name like `api` no longer also counts `api-gateway`. A cell such as `api,api-gateway` still counts under each name.
- Maestro JUnit `file` paths that use Windows backslashes resolve on Linux (and the reverse), so Area, Type, Spec, and `not run` rows stay correct.
- Malformed Maestro XML fails with a short `Invalid Maestro JUnit report` message instead of a raw parser stack trace.
- A non-JUnit file named `report.xml` (for example HTML) is rejected instead of writing a 0-row CSV. A valid empty JUnit report still produces a 0-row success.

### Docs
- README covers the Playwright fixes, setup detection, exact token matching, and the `playwright-repro/` suite. The previous note that object-style tags are ignored now applies only to Cypress `{ tags: ... }`, not to Playwright `{ tag: ... }`.

## 2.1.9

### Fixed
- `--help` no longer opens Google credentials or validates the config before printing help.
- `--csv` no longer requires a spreadsheet URL or a credentials file.
- `qasr-setup` writes a config the checker accepts: real team lists, a Cypress or Playwright results path, and CommonJS only (no module-type warning). Example team, type, and category names stay in the file as comments.
- Setup prompts only when you run `qasr-setup`, not when another file imports the script.

## 2.1.8

### Fixed
- Windows-safe ESM path resolution via `fileURLToPath` (fixes "Could not determine the project root path" when `import.meta.url.pathname` is used on Win32).
- Shared `findProjectRoot` / `getModulePaths` helpers used by `constants.js` and `qasr-setup`.
- Removed checked-in `.DS_Store` file from `src/google/` (already in `.gitignore`).
- README typos: "defualt" → "default", "Tpye" → "Type", "shdowReportConfig" → "shadowReportConfig", "duplicte" → "duplicate", "dupliactes" → "duplicates".

### Changed
- **Tooling Modernization:**
  - Migrated from ESLint 8 with `.eslintrc.cjs` to ESLint 9 flat config (`eslint.config.js`).
  - Simplified Jest configuration: removed Babel setup and `--experimental-vm-modules` flag (native ESM on Node 18+).
  - Moved `prettier` from `dependencies` to `devDependencies` (no longer installed by consumers).
  - Removed `.babelrc` and Babel-related dev dependencies (`@babel/core`, `@babel/preset-env`, `babel-jest`).
  - Removed obsolete ESLint plugins (`eslint-plugin-import`, `eslint-plugin-n`, `eslint-plugin-promise`).
- **Developer Experience:**
  - Added comprehensive JSDoc type definitions in `types.js` for `shadowReportConfig`.
  - Added startup config validation with clear, actionable error messages (`src/utils/configValidator.js`).
  - Significantly improved CLI `--help` output with better formatting, examples, and framework/flag descriptions.
- Single constants source of truth: root `constants.js`; `src/constants.js` re-exports for backward-compatible import paths.
- Config getters honor `globalThis.shadowConfigDetails` when set (tests) while still loading file config for CLI.
- `package.json`: `engines.node >= 18`, explicit `files` whitelist for npm pack, `prepublishOnly` runs test + lint.
- GitHub Actions CI: lint + test on Node 20 and 22 for PRs and `main`.

# Playwright repro for qa-shadow-report

Repeatable suite used to confirm Playwright reporting bugs in qa-shadow-report 2.1.9 and to verify the fix.

The suite has two projects (`desktop` and `mobile`) and 8 tests, which Playwright reports as 16 results:

- 10 passed
- 2 failed
- 2 flaky (failed, then passed on retry)
- 2 skipped

Tests include file-level cases, a single `test.describe`, nested describes, a describe and test that both carry tags, bracket tags in titles, native Playwright tags (`{ tag: [...] }`), a failure with ANSI-colored errors, and a flaky retry.

A saved Playwright JSON report from this suite is also kept at `__tests__/fixtures/playwright/nested-and-flaky.report.json` (unit tests use that fixture). The CSV produced by unfixed 2.1.9 is saved as `downloads/before-unfixed-2.1.9.csv`. This folder is not included in the published npm package.

## Commands

From this directory:

```bash
npm install
npx playwright test
```

Playwright exits non-zero because of the intentional failure; `test-results/output.json` is still written. Tests do not launch a browser.

Then pack the local qa-shadow-report checkout and install it here (skip setup scripts):

```bash
# from the qa-shadow-report repo root
npm pack

# back in this directory
npm install --ignore-scripts ../qa-shadow-report-*.tgz
npx qa-shadow-report playwright todays-report --csv --duplicate
```

The CSV is written to `downloads/`. This folder already includes `shadowReportConfig.js`, so the setup wizard is skipped and you do not need to set `CI=1`.

Expected Playwright counts are always 10 passed / 2 failed / 2 flaky / 2 skipped (16 results).

On unfixed 2.1.9, a 14-result run of this suite (before the describe+test tag case) produced a CSV with only 2 rows and 100% passed. Failures, file-level tests, nested tests, flaky tests, and skips were missing. That snapshot is saved as `downloads/before-unfixed-2.1.9.csv`.

After the fix, the CSV has 16 rows: 10 passed, 2 failed, 2 flaky, 2 skipped. A test whose describe and title both have tags keeps every team and category (for example `billing,platform` and `smoke,regression`).

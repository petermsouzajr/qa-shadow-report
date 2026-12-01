# Playwright repro for qa-shadow-report

Repeatable suite used to confirm Playwright reporting bugs in qa-shadow-report 2.1.9 and to verify the fix.

The suite has two projects (`desktop` and `mobile`) and 7 tests, which Playwright reports as 14 results:

- 8 passed
- 2 failed
- 2 flaky (failed, then passed on retry)
- 2 skipped

Tests include file-level cases, a single `test.describe`, nested describes, bracket tags in titles, native Playwright tags (`{ tag: [...] }`), a failure with ANSI-colored errors, and a flaky retry.

A saved Playwright JSON report from this suite is also kept at `__tests__/fixtures/playwright/nested-and-flaky.report.json` (unit tests use that fixture). The CSV produced by unfixed 2.1.9 is saved as `downloads/before-unfixed-2.1.9.csv`.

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
CI=1 npx qa-shadow-report playwright todays-report --csv --duplicate
```

The CSV is written to `downloads/`. Use `CI=1` so `isProjectConfigured()` (hard-coded to `false`) does not start the interactive setup prompts.

Expected Playwright counts are always 8 passed / 2 failed / 2 flaky / 2 skipped (14 results).

On unfixed 2.1.9, the CSV has only 2 rows (the one-describe-deep passing test, once per project) and reports 100% passed. Failures, file-level tests, nested tests, flaky tests, and skips are missing.

After the fix, the CSV has 14 rows: 8 passed, 2 failed, 2 flaky, 2 skipped.

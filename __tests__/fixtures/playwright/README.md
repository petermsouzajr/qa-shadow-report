# Playwright report fixture

`nested-and-flaky.report.json` is a real Playwright JSON reporter output from the suite in `playwright-repro/`.

Playwright counts: 8 passed, 2 failed, 2 flaky, 2 skipped (14 results across the `desktop` and `mobile` projects).

`before-unfixed-2.1.9.csv` is the CSV qa-shadow-report 2.1.9 produced from that JSON: 2 rows, 100% passed.

`after-fix.csv` is the CSV from the same JSON after this fix: 14 rows, 8 passed, 2 failed, 2 flaky, 2 skipped.

Regenerate the JSON by running the commands in `playwright-repro/README.md`.

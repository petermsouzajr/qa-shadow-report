# Playwright report fixture

`nested-and-flaky.report.json` is a real Playwright JSON reporter output from the suite in `playwright-repro/`.

Playwright counts: 10 passed, 2 failed, 2 flaky, 2 skipped (16 results across the `desktop` and `mobile` projects). The suite includes file-level tests, nested describes, native tags, and a describe+test that both carry team and category tags.

`before-unfixed-2.1.9.csv` is the CSV qa-shadow-report 2.1.9 produced from an earlier 14-result run of this suite (before the describe+test tag case was added): 2 rows, 100% passed.

`after-fix.csv` is the CSV from the current 16-result JSON after the Playwright fixes: 16 rows, 10 passed, 2 failed, 2 flaky, 2 skipped. The describe+test dual-tag rows show `billing,platform` and `smoke,regression`.

Regenerate the JSON by running the commands in `playwright-repro/README.md`.

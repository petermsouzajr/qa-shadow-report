# Oog Health: synthetic Maestro run

This is **made-up data** for a fictional mobile app ("Oog Health"). It is modeled on real
Maestro 2.12 output (see `__tests__/data/maestro`, which is a real run), but nobody ran these
flows. It exists so QASR's Maestro report can be tested on a bigger, more varied run than the
small real one.

Layout (same as a real project):

```
maestro/mobile/<area>/<flow>.yaml   flows (labels like "[Team][category][C123] title")
maestro/common/*.yaml               shared subflows used through runFlow
maestro-results/report.xml          JUnit report   (maestro test --format junit)
maestro-results/<session>/<flow>/commands.json   step logs (--test-output-dir)
expected-report.csv                 the CSV QASR must produce from this run
```

8 flows in 4 areas, 29 report rows: 19 passed, 4 failed, 5 not run, 1 skipped.

| Flow | What it shows |
| --- | --- |
| `appointments/book-visit` | 4 labeled steps, all pass |
| `appointments/cancel-visit` | login subflow (its label is ignored); a labeled `runFlow` with a `when:` that is not met is SKIPPED |
| `medications/add-medication` | optional check that fails (WARNED, flow still passes) shown as failed |
| `medications/refill-request` | labeled assertion fails (C4202), the 2 steps after it never run |
| `onboarding/login` | labeled `runFlow` row (C3010); subflow label C9002 ignored |
| `onboarding/sign-up` | UNLABELED `tapOn` fails, so C3103 and C3104 never run and an extra "unlabeled step failed" row is added |
| `profile/edit-profile` | no labels: one row from flow `properties` (team, caseId) and `tags` |
| `profile/notification-settings` | labeled `tapOn` fails (C6203), C6204 never runs |

Labeled rows get their flow's `name:` in front of the label text (the flow header works like a Cypress `describe`).

Test: `src/sharedMethods/maestroDummyRun.test.js`.

Honest limits: error texts, field names and the step log shape are copied from the real run,
but durations, timestamps and device ids are invented, and the SKIPPED status of a `when:`
step was written from Maestro's documented status list, not captured from a real run.

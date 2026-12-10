# qa-shadow-report

Generate detailed test reports from Cypress, Playwright or Maestro test results to CSV files or Google Sheets.

**Note:** Cypress is a registered trademark of Cypress.io, Playwright is a registered trademark of Microsoft Corporation, and Google Sheets is a registered trademark of Google Inc. This application is not officially endorsed or certified by Playwright, Microsoft Corporation, Google Inc., or Cypress.io.

## Try it in 5 minutes

Get a CSV report without a Google account.

1. **Install the package:**
   ```bash
   npm i qa-shadow-report
   ```

2. **Run setup:**
   ```bash
   npx qasr-setup
   ```
   Answer `cy` or `pw`. Say yes when it offers to create `shadowReportConfig.js`.
   Cypress can skip the extra package install if you already have mochawesome.
   The config sets `testData` to `./cypress/results/output.json` or `./test-results/output.json`.

3. **Run your tests** so that JSON file exists.
   The file must be real JSON from your reporter. An empty `output.json` will fail.

4. **Generate a CSV report:**
   ```bash
   npx qa-shadow-report cypress --csv
   # or
   npx qa-shadow-report playwright --csv
   ```
   `--csv` does not need a Google spreadsheet or credentials file.

5. **Find your report** in `downloads/`.

Google Sheets is optional. See [Sheets Setup Guide](#sheets-setup-guide).

## Just want to see a demo?

Example Cypress and Playwright projects live on the `demo` branch. Use that branch to browse test structure. To try the published package the way a customer would, follow [Try it in 5 minutes](#try-it-in-5-minutes) in a new folder. Do not point an example at `file:..` if you want the version from npm. A smaller Playwright suite used to verify reporting (nesting, flaky tests, tags, and error text) is in `playwright-repro/`; see that folder's README for commands.

## Table of Contents

1. [Try it in 5 minutes](#try-it-in-5-minutes)
2. [Just want to see a demo?](#just-want-to-see-a-demo)
3. [Samples](#samples)
   - [Daily Report in Sheets](#daily-report-in-sheets)
   - [Weekly Summary in Sheets](#weekly-summary-in-sheets)
   - [Monthly Summary in Sheets](#monthly-summary-in-sheets)
   - [Daily Report in CSV](#daily-report-in-csv)
4. [Sheets Setup Guide](#sheets-setup-guide)
   - [Cypress - with video](#cypress---with-video)
   - [Playwright - with video](#playwright--with-video)
   - [Maestro (mobile)](#maestro-mobile)
   - [Generate Reports in Sheets](#to-generate-reports-in-sheets)
5. [Sheets Enhanced Configuration](#sheets-enhanced-configuration)
   - [Column: Team](#column-team)
   - [Column: Type](#column-type)
   - [Column: Category](#column-category)
   - [Column: Manual Case](#column-manual-case)
   - [Playwright notes](#playwright-notes)
   - ['The Works'](#the-works)
6. [cypress/grep Integration](#cypressgrep-integration)
7. [CI/CD](#cicd)
   - [GitHub](#github-actions-example)
   - [GitLab](#gitlab-ci-example)
   - [AWS](#aws-codebuild-example)
8. [Demo Branch](#demo-branch)

## Samples

### Daily Report in Sheets

The Daily Summary features high-level metrics such as a test quantity and percentage pass rate across multiple categories. Test details are organized into columns that include: the feature area, spec title, test name, test type, test category, team identifiers, test priority, test status, test state, manual case id, error details, and speed of execution (in mm:ss:mmm format).

This structured format enables teams to quickly assess test outcomes on demand, with an example entry in the feature `area` '1-getting-started', in the 'todo' `spec`, the `test name` example to-do app can add new todo items', classified as `type` 'api', with no `category`, 'billing `team` is responsible, `status` 'passing' with a `speed` of '370 milliseconds'. The team may want to type in a `status` of 'billing team adding test category' with a `priority` of 'low'.
![Screenshot of Feature](images/dailyReport.png)

### Weekly Summary in Sheets

The Weekly Summary is optional, and it provides a short term summary of the previous weeks `passed`, `failed`, `skipped`, and `total` test results. This summary is a great tool for teams who have weekly meetings to discuss their progress/status/gameplan
![Screenshot of Feature](images/weeklySummary.png)

### Monthly Summary in Sheets

The Monthly Summary provides a brief overview of historical test execution results, giving long term visibility into `passed`, `failed`, `skipped`, and `total` test results for the previous month, allowing trends to emerge.
![Screenshot of Feature](images/monthlySummary.png)

### Daily Report in CSV

The Daily Report in CSV format delivers hardcoded snapshot of high-level test metrics, mirroring the formulaic insights provided by the Daily Summary in Sheets: feature area, spec title, test name, test type, test category, team identifiers, priority, status, state, manual case ID, error details, and speed of execution (in mm:ss:mmm format). Unlike the Sheets version, which leverages formulas for dynamic calculations, the CSV report contains hardcoded values, ensuring compatibility with static file formats while maintaining the same depth of analysis. When flaky tests are present (failed, then passed on retry), the CSV header includes a `# flaky tests` line, and those tests are not counted as passed or as skipped. The Google Sheet header has no flaky row; see [Playwright notes](#playwright-notes).
![Screenshot of Feature](images/csvDailyReport.png)

## Sheets Setup Guide

### Cypress - with video

Before you begin, ensure you have the following packages and authentication, check the video for Cypress install here: [Installing qa-shadow-report for Cypress](https://www.youtube.com/watch?v=3fhb_fJN1gs). You can run the command `npx qasr-setup`, which initiates a series of Yes or No questions to guide you through setting up the tool for your testing framework and package manager:

- **Mochawesome and Mochawesome Merge:** Usually installed by the setup wizard, these are recommended for Cypress test report generation:

`npm install --save-dev mochawesome mochawesome-merge`

- **Google Spreadsheet URL:** Place the sheet's URL directly in an environment variable: `https://docs.google.com/spreadsheets/d/YOUR_SHEET_ID/edit#gid=0` (replace `YOUR_SHEET_ID` with your actual Google Sheet ID).
- **Service Account Credentials for Google Sheets:** Follow the detailed guide from `node-google-spreadsheet` they have a great document describing Google Service Accounts [node-google-spreadshee: Google Service Account](https://theoephraim.github.io/node-google-spreadsheet/#/guides/authentication?id=authentication-methods)
  to set up and safely store your credentials. update `shadowReportConfig.*` (`js`, or `ts`) with the path to these credentials. Use `.gitignore` to secure your credentials within your project. Allow your service account to Edit the Google Sheet by sharing the google sheet with the service account email address as an Editor.
- **qa-shadow-report configuration file:** Usually installed by the setup wizard in the root of your Cypress project, named: `shadowReportConfig.*` (`js`, or `ts`).

  - `teamNames`: An array of identifiers representing different teams within your organization that may use or contribute to the testing process.

  - `testTypes`: Specifies the types of tests included in your project, such as API tests or UI tests, to help organize and filter test executions.
  - `testCategories`: Defines the categories of tests your project includes, such as smoke tests for quick checks or sanity tests for verifying vital features after builds.
  - `googleSpreadsheetUrl`: The URL of your Google Sheet. This is used to integrate and sync test result data.
  - `googleKeyFilePath`: The file path to your Google service account credentials, which are required to authenticate and interact with Google Sheets API.
  - `testData`: The file path to where your test results in JSON format are stored, typically generated by Cypress or another testing framework.
  - `csvDownloadsPath`: The directory path where the generated CSV files will be saved. This is useful for users who prefer to download and review test results in a CSV format.
  - `weeklySummaryStartDay`: This is where you choose the day that summary week begins, and will include the next 7 days. Uncommenting this line will activate the weekly summary, while keeping it commented will leave it inactive.

  ```js
  // shadowReportConfig.js
  module.exports = {
    teamNames: ['unicorns', 'robots'],
    testTypes: ['api', 'ui'],
    testCategories: ['smoke', 'sanity'],
    googleSpreadsheetUrl:
      'https://docs.google.com/spreadsheets/d/YOUR_SHEET_ID/edit#gid=0',
    googleKeyFilePath: './googleCredentials.json',
    testData: './cypress/results/output.json',
    csvDownloadsPath: './downloads',
    weeklySummaryStartDay: 'Monday',
  };
  ```

#### Recommended `package.json` Scripts

To ensure tests and reports are processed correctly, configure your `package.json` similarly to the following example:

```json
  "scripts": {
    "cypress:prerun": "rm -rf cypress/results",
    "cypress:run": "npm run cypress:prerun && cypress run --headless --reporter mochawesome --reporter-options reportDir=cypress/results,overwrite=false,html=false,json=true --quiet  || true",
    "postcypress:run": "npm run report:merge",
    "report:merge": "mochawesome-merge cypress/results/*.json > cypress/results/output.json && npm run report:generate",
    "report:generate": "qa-shadow-report cypress",
    "cypress-test": "npm run cypress:run"
  },
```

In this example, running `npm run cypress-test` will

- `cypress:prerun` Delete all previous test run data.

- `cypress:run` Run all Cypress tests and add each test result to a `results` folder, in JSON format.
- `postcypress:run` Call `report:merge`.
- `report:merge` Merge individual test results into one large JSON object.
- `report:generate`: Generate a report based on the Cypress test results using qa-shadow-report.

Adjust these scripts as needed for your project's requirements.

### Playwright - with video

Before you begin, ensure you have the following packages and authentication, check the video for playwright install here: [Installing qa-shadow-report for Playwright](https://youtu.be/aJafudHpRtk). You can run the command `npx qasr-setup` which initiates a couple of Yes or No questions to guide you through setting up the tool for your testing framework and package manager:

- **Google Spreadsheet URL:** Place the sheet's URL directly in an environment variable: `https://docs.google.com/spreadsheets/d/YOUR_SHEET_ID/edit#gid=0` (replace `YOUR_SHEET_ID` with your actual Google Sheet ID).
- **Service Account Credentials for Google Sheets:** Follow the detailed guide from `node-google-spreadsheet` they have a great document describing Google Service Accounts [node-google-spreadshee: Google Service Account](https://theoephraim.github.io/node-google-spreadsheet/#/guides/authentication?id=authentication-methods)
  to set up and safely store your credentials. update `shadowReportConfig.*` (`js`, or `ts`) with the path to these credentials. Use `.gitignore` to secure your credentials within your project. Allow your service account to Edit the Google Sheet by sharing the google sheet with the service account email address as an Editor.
- **Playwright Configuration**: In the `playwright.config.js` file, specify the reporter like this:

  ```js
  // playwright.config.js
  reporter: [['json', { outputFile: './test-results/output.json' }]];
  ```

- **qa-shadow-report Configuration File:** `shadowReportConfig.*` (`js`, or `ts`) Can be installed by the setup wizard in the root of your project, you can run the command `npx qasr-setup` which initiates a series of Yes or No questions to guide you through setting up the tool for your testing framework and package manager.

  - `teamNames`: An array of identifiers representing different teams within your organization that may use or contribute to the testing process.

  - `testTypes`: Specifies the types of tests included in your project, such as API tests or UI tests, to help organize and filter test executions.
  - `testCategories`: Defines the categories of tests your project includes, such as smoke tests for quick checks or sanity tests for verifying vital features after builds.
  - `googleSpreadsheetUrl`: The URL of your Google Sheet. This is used to integrate and sync test result data.
  - `googleKeyFilePath`: The file path to your Google service account credentials, which are required to authenticate and interact with Google Sheets API.
  - `testData`: The file path to where your test results in JSON format are stored, typically generated by Playwright or Cypress.
  - `csvDownloadsPath`: The directory path where the generated CSV files will be saved. This is useful for users who prefer to download and review test results in a CSV format.
  - `weeklySummaryStartDay`: This is where you choose the day that summary week begins, and will include the next 7 days. Uncommenting this line will activate the weekly summary, while keeping it commented will leave it inactive.

  ```js
  // shadowReportConfig.js
  module.exports = {
    teamNames: ['unicorns', 'robots'],
    testTypes: ['api', 'ui'],
    testCategories: ['smoke', 'sanity'],
    googleSpreadsheetUrl:
      'https://docs.google.com/spreadsheets/d/YOUR_SHEET_ID/edit#gid=0',
    googleKeyFilePath: './googleCredentials.json',
    testData: './test-results/output.json',
    csvDownloadsPath: './downloads',
    weeklySummaryStartDay: 'Monday',
  };
  ```

#### Recommended `package.json` Scripts

To ensure tests and reports are processed correctly, configure your `package.json` similarly to the following example:

```json
  "scripts": {
    "playwright:prerun": "rm -rf test-results",
    "playwright:run": "npm run playwright:prerun && playwright test || true",
    "report:generate": "qa-shadow-report playwright",
    "playwright-test": "npm run playwright:run && npm run report:generate"
  },
```

In this example, running npm run playwright-test will:

- `playwright:prerun`: Delete all previous Playwright test run data by removing the playwright/test-results folder.

- `playwright:run`: Run all Playwright tests, storing each result in the test-results folder in JSON format.
- `report:generate`: Generate a report based on the Playwright test results using qa-shadow-report.
- `playwright-test`: Combine playwright:run and report:generate to execute the entire process in one step, running the tests and then generating the report.
  Make sure that your qa-shadow-report command works as expected with Playwright data, and adjust any paths or arguments to fit your specific project's setup.

### Maestro (mobile)

qa-shadow-report reads [Maestro](https://maestro.dev) flow results. A Maestro flow is usually one long journey, so by default each **labeled step** becomes its own row. That gives you one row per case ID, the same as a Cypress or Playwright test.

**It works with no changes to your flows, and gets better with labels.** With no labels at all, each flow is one row, so you get a basic report on day one. Every label you add turns one step into its own row with its own team, category and case ID. You can start with none and label only the checks you care about most.

**1. Label the steps you want as rows.** Use Maestro's `label:` field with the same `[tags]` you would put in a Cypress or Playwright title: team, category, and a case ID such as `[C1043]`. Put the team tag at the front, like the team in a Cypress `describe('[Windsor] ...')`, and put the case ID and category at the end.

```yaml
# maestro/mobile/checkout/saved-card.yaml
appId: com.example.shop
---
- launchApp
- assertVisible:
    id: "saved-card"
    label: "[Checkout] shows the saved card [C1042][smoke]"
- tapOn:
    id: "pay"
    label: "[Checkout] completes payment with saved card [C1043][smoke]"
- assertVisible:
    text: "Receipt sent"
    label: "[Checkout] sends a receipt [C1044][regression]"
```

- Steps without a label are not reported, but if one fails the flow still shows a failed row (see below).
- A flow with **no labels** is reported as one row. Tag it with flow `properties:` (`team`, `category`, `caseId`) or `tags:`.
- Labels inside a `runFlow` subflow are ignored, because a shared subflow would repeat its rows in every flow that uses it. To report a subflow, label the `runFlow` step itself.
- Put flows under `maestro/<type>/<area>/flow.yaml`, as with `cypress/e2e/<type>/<area>`. The folder after `maestro/` is the **Type** (add it to `testTypes`, for example `mobile`), and the folders below it are the **Area**.

**Share a team, category and name across the whole flow.** The flow header works like a Cypress `describe`. Its `properties: team:`, `properties: category:`, `tags:` and `name:` apply to **every labeled check** in the flow, and each label can add more on top. Teams and categories combine and repeat tags are counted once, exactly like Cypress and Playwright.

```yaml
# maestro/mobile/profile/profile.yaml
appId: com.example.app
name: Profile
properties:
  team: ProfileCrafters
  category: smoke
---
- assertVisible:
    label: "shows the avatar [C301]"
- assertVisible:
    label: "edit saves the name [C302][usability]"
- assertVisible:
    label: "sends the usage event [C304][DataTeam]"
```

| test name | category | team | manual case |
| --- | --- | --- | --- |
| Profile shows the avatar | smoke | ProfileCrafters | C301 |
| Profile edit saves the name | smoke,usability | ProfileCrafters | C302 |
| Profile sends the usage event | smoke | ProfileCrafters,DataTeam | C304 |

- **Name:** when the flow sets `name:`, it goes in front of each label, like the `describe` text in a Cypress test name. A flow with no `name:` keeps just the label.
- **Header caseId:** `properties: caseId:` is only used for a flow with no labels (one row). It is not copied to labeled checks, because each label has its own case ID.
- **Labels add, they never remove.** A check can add a team or category, but it cannot remove one from the header. If a check should not count for the header team, put it in its own flow.
- Existing labels that repeat the header team or category (for example `[ProfileCrafters]` in the label) still give the same team and category cells.

**2. Run Maestro with a JUnit report and step logs, then run the report:**

```sh
maestro test maestro/ --format junit --output maestro-results/report.xml --test-output-dir maestro-results/
npx qa-shadow-report maestro          # or: npx qasr ms --csv
```

Use `|| true` after `maestro test` in CI so the report still runs when a flow fails.

**3. Config.** `testData` is not needed for Maestro. These settings are optional:

```js
// shadowReportConfig.js
module.exports = {
  teamNames: ['Checkout', 'Profile'],
  testTypes: ['mobile'],
  testCategories: ['smoke', 'regression'],
  maestroReport: './maestro-results/report.xml', // default
  maestroOutputDir: './maestro-results', // default: folder of maestroReport
  // maestroFlowsDir: './maestro', // only if flow files moved since the run
  csvDownloadsPath: './downloads',
};
```

**Tips for writing flows that report well**

- Everything here uses normal Maestro features (`label:`, `optional:`, `runFlow`, folders, the JUnit report). The only extra work is adding `[Team] label text [Case ID][category]` tags to the labels you want as rows, the same tags you would put in a Cypress or Playwright title.
- Keep one flow per behavior, and put shared setup (log in, seed data) in a `runFlow` subflow. Labels inside a subflow are ignored, so keep the checks you want reported in the main flow.
- Label every check you want to track. An unlabeled step that fails still gets a failed row, but it has no case ID, and its category is blank when the flow's labels use different categories.
- Use `optional: true` only for checks that really are optional. A failed optional check is still shown as failed, so a soft check is tracked and not hidden.
- Keep Maestro's output folder (`--test-output-dir`) next to the JUnit report. Both are needed for step-level rows and `not run` rows.
- Windows and Linux paths are both understood, so a report generated on one system can be processed on the other.

**How step states are reported**

| Maestro step | Row state | Error column |
| --- | --- | --- |
| Completed | passed | |
| Failed | failed | Maestro's error message |
| Optional step failed (`optional: true`, flow keeps going) | failed | `optional check failed (non-blocking)` |
| Skipped | skipped | |
| Never ran because an earlier step failed | not run | `blocked by C1043` (or `blocked by unlabeled step`) |
| An **unlabeled** step failed | an extra failed row, `unlabeled step failed in <flow>` | Maestro's error message |

`not run` gets its own `# not run tests` count in the header. It is not counted as skipped. The count only appears when a report has `not run` rows, so Cypress and Playwright reports look the same as before. In the Google Sheet, `not run` uses the same yellow highlight as `skipped`.

Rows stay in the order the steps ran inside each flow (Cypress and Playwright rows are still sorted by test name), so a `not run` row sits right after the failure that blocked it. In the Google Sheet, Maestro reports also get a wider test name and error column, grey italic text on `not run` rows and failed optional checks, and a thick line between flows. Cypress and Playwright Sheets are formatted exactly as before.

If the step logs are missing (no `--test-output-dir`), each flow is reported as one row and a warning is printed. Existing Cypress and Playwright projects need no changes.

### To Generate Reports In Sheets

All commands require that test suite result data is present, in this example, the test suite data is generated by the testing framework, either Cypress or Playwright.

- **To run the root `qa-shadow-report` functionality**

  - **Using NPX:**

    ```
    npx qa-shadow-report [framework]
    ```

  - **Using NPM Scripts:**

    Add to your `package.json`:

    ```json
    "scripts": {
      "report:generate": "npx qa-shadow-report [framework]"
    }
    ```

    Then run:

    ```
    npm run report:generate
    ```

  - This command processes the data from the test results and create a detailed report.
  - A new Sheet Tab will be created with the current day's title (e.g., `Mar 24, 2024`), to which this detailed report will be written.
  - If the Sheet has Tabs for the previous month (e.g., current month is April and sheet tabs exist for `Mar 24, 2024`, `Mar 25, 2024`), then a monthly summary will be generated with that previous month's data (`Summary Mar 2024`).
  - If you have activated the Weekly Summary feature, and the Sheet has Tabs for the previous week, a weekly summary will be generated with that week's data.
  - The reports will fail if test result data is not present in JSON format.
  - Duplicate Sheet Tabs are not created by default, to create a duplicate Tab, use the flag `--duplicate`.

- **To run the daily report only**

  - Run `npx qa-shadow-report [framework] todays-report`.
  - Ensure JSON data is present from framework test results output.
  - Duplicate Sheet Tabs are not created by default, to create a duplicate Tab, use the flag `--duplicate`.

- **To run the weekly summary report only**

  - Run `npx qa-shadow-report [framework] weekly-summary`.
  - Ensure daily reports from the previous week are present, otherwise no summary will be generated.
  - Duplicate Sheet Tabs are not created by default, to create a duplicate Tab, use the flag `--duplicate`.

- **To run the monthly summary report only**

  - Run `npx qa-shadow-report [framework] monthly-summary`.
  - Ensure daily reports from the previous month are present, otherwise no summary will be generated.
  - Duplicate Sheet Tabs are not created by default, to create a duplicate Tab, use the flag `--duplicate`.

### To Generate Duplicates

- Use the base commands with the optional flag `--duplicate`
  - `npx qa-shadow-report [framework] --duplicate`
  - `npx qa-shadow-report [framework] todays-report --duplicate`
  - Monthly summary duplicates must be created directly, using the command `npx qa-shadow-report [framework] monthly-summary --duplicate`.

### To Tag a Run (check one ticket or branch)

Use `--tag <value>` to put a label on the daily tab, so a test run for one ticket gets its own tab and does not mix with the normal daily report.

For example, to check whether the branch for ticket `ENG-12343` breaks any tests:

1. Check out the ticket's branch and run your tests as usual.
2. Run `npx qa-shadow-report playwright --tag eng-12343`.
3. A tab named `Aug 20, 2026 - eng-12343` is created (the date is today's date). Open it to see the results for that branch.

Good to know:

- Both `--tag eng-12343` and `--tag=eng-12343` work, with every framework, with the `todays-report` command, and with `--csv` (the file is named `Aug 20, 2026 - eng-12343.csv`).
- Only letters, digits, `-`, `_` and `.` are kept in the tag. Anything else is removed, and a tag with nothing left is an error. Long tags are shortened so the tab title stays within Google Sheets' 100 character limit.
- A tagged tab and the normal daily tab for the same day do not block each other. You can run both on the same day.
- If the tagged tab already exists, nothing new is created, just like the normal daily report. Add `--duplicate` to create another one (`Aug 20, 2026 - eng-12343_153045`).
- A tagged run skips the weekly and monthly summaries, and the summaries never include tagged tabs.
- `--tag` cannot be used with `weekly-summary` or `monthly-summary`.

### Quick Command Reference

- `npx qa-shadow-report [framework]` or `npx qasr [framework]` - Generates a monthly and daily report in Sheets, if none exist.

- `npx qa-shadow-report [framework] todays-report` - Generates todays report in Sheets, if none exist.
- `npx qa-shadow-report [framework] weekly-summary` - Generates a weekly summary in Sheets, if none exist.
- `npx qa-shadow-report [framework] monthly-summary` - Generates a monthly summary in Sheets, if none exist.
- `npx qasr-setup` - Initiates the setup process for Cypress, Playwright or Maestro.
- `--csv` - Outputs the test results in the downloads folder (as configured in `shadowReportConfig.js`) in CSV format, if none exist.
- `--duplicate` - Allows duplicate daily reports to be created.
- `--tag <value>` - Names the daily tab `<date> - <value>` (for example `Aug 20, 2026 - eng-12343`) and skips the summaries.
- `--help` - Outputs a summary of available commands and their usage.

### Setup and first run

After `npx qasr-setup` creates a `shadowReportConfig` file (`.js`, `.ts`, or `.mjs`), later runs skip the setup wizard. The tool treats that config file as the signal that the project is set up, so reinstalling the package or running it with `npx` does not bring the wizard back.

The wizard is also skipped when there is no interactive terminal, or when you pass a framework together with `--csv` (for example `npx qa-shadow-report playwright --csv`). `CI=1` is not required once a config file exists. A first-time interactive run with no config and no arguments still starts the wizard. To run setup again on purpose, use `npx qasr-setup`.

### Sheets Enhanced Configuration

#### Column: Team

If you have team names or labels indicating ownership of a test or code feature, you need to specify them to ensure visibility on the report sheet. Add them to your `shadowReportConfig.*` (`.js`, or`.ts`) file:

```js
// shadowReportConfig.js
module.exports = {
  teamNames: [
    'oregano',
    'spoofer',
    'juniper',
    'occaecati',
    'wilkins',
    'canonicus',
  ],
  googleSpreadsheetUrl:
    'https://docs.google.com/spreadsheets/d/YOUR_SHEET_ID/edit#gid=0',
  googleKeyFilePath: './googleCredentials.json',
  testData: './[framework]/results/output.json',
  csvDownloadsPath: './downloads',
  weeklySummaryStartDay: 'Monday',
};
```

The **Team Name** column aggregates and displays data based on the team names you define. Include the team name within square brackets in the describe/context/it block string to identify the team responsible for the feature code. For instance, `[Windsor]` is used as the team name in this example:

```js
describe('[Windsor] Unit test our math functions', () => {
  context('math', () => {
    it('can add numbers [C2452][smoke]', () => {
      expect(add(1, 2)).to.eq(3);
    });

    it('can subtract numbers [C24534][smoke]', () => {
      expect(subtract(5, 12)).to.eq(-7);
    });

    it('can divide numbers [C2460]', () => {
      expect(divide(27, 9)).to.eq(3);
    });

    it('can multiply numbers [C2461]', () => {
      expect(multiply(5, 4)).to.eq(20);
    });
  });
});
```

This configuration allows for a more organized and comprehensive report, showcasing test ownership and facilitating team-specific analysis. If you do not specify Team Names, there will be no metrics reported regarding Teams.

You can put team tags on a `describe` block, on the test itself, or both. Every distinct configured team is kept and shown comma-joined (for example `billing,platform`). One tag does not override another. Playwright native tags such as `{ tag: ['@billing'] }` are included as well; see [Playwright notes](#playwright-notes).

Header metrics match each team as a whole name, so a team called `api` is not also given tests from `api-gateway`. A test tagged with both is counted under each team.

### Column: Type

The **Type** column compiles and categorizes data based on predefined categories. To ensure visibility on the report sheet. Add them to your `shadowReportConfig.*` (`.js`, or`.ts`) file. If you do not specify a list of Test Targets, the reporting software will use the default list, and will only compile metrics based on the default list of: `["api", "ui", "unit", "integration", "endToEnd", "performance", "security", "database", "accessibility", "mobile"]`.

```js
// shadowReportConfig.js
module.exports = {
  teamNames: ['oregano'],
  testTypes: [
    'api',
    'ui',
    'unit',
    'integration',
    'endToEnd',
    'performance',
    'security',
    'database',
    'accessibility',
    'mobile',
  ],
  googleSpreadsheetUrl:
    'https://docs.google.com/spreadsheets/d/YOUR_SHEET_ID/edit#gid=0',
  googleKeyFilePath: './googleCredentials.json',
  testData: './[framework]/results/output.json',
  csvDownloadsPath: './downloads',
  weeklySummaryStartDay: 'Monday',
};
```

To incorporate a test Type into your [framework] report, it's essential, and highly recommended, to integrate the test Type into your [framework] file structure. This practice enhances organizational clarity within your team. For instance, in this example, 'api' is added after the e2e directory:

`[framework]/e2e/api/1-getting-started/todo.cy.js`

Similarly, you can structure your files for other types, such as UI or Performance:

`[framework]/ui/1-getting-started/todo.cy.js`

`[framework]/performance/1-getting-started/todo.cy.js`

This method of file organization facilitates easy identification and categorization of tests based on their target type, thereby streamlining the reporting and analysis process.

### Column: Category

The **Category** column compiles data to represent the specific purpose of each test, based on predefined categories. To ensure visibility on the report sheet. Add them to your `shadowReportConfig.*` (`.js`, or`.ts`) file. If you do not specify a list of Categories, the reporting software will use the default list, and will only compile metrics based on the default list of: `["smoke", "regression", "sanity", "exploratory", "functional", "load", "stress", "usability", "compatibility", "alpha", "beta"]`.

```js
// shadowReportConfig.js
module.exports = {
  teamNames: ['oregano'],
  testTypes: ['mobile'],
  testCategories: [
    'smoke',
    'regression',
    'sanity',
    'exploratory',
    'functional',
    'load',
    'stress',
    'usability',
    'compatibility',
    'alpha',
    'beta',
  ],
  googleSpreadsheetUrl:
    'https://docs.google.com/spreadsheets/d/YOUR_SHEET_ID/edit#gid=0',
  googleKeyFilePath: './googleCredentials.json',
  testData: './[framework]/results/output.json',
  csvDownloadsPath: './downloads',
  weeklySummaryStartDay: 'Monday',
};
```

To indicate the purpose of a test within your [framework] suite, add the Test Purpose in square brackets in the describe/context/it block, usually at the end of the string. This annotation specifies the intended coverage of the test. For example, in this snippet, `[smoke]` and `[usability]` are used to denote Test Purposes:

```js
describe('[Windsor] Unit test our math functions', () => {
  context('math', () => {
    it('can add numbers [C2452][smoke]', () => {
      expect(add(1, 2)).to.eq(3);
    });

    it('can subtract numbers [C24534][smoke]', () => {
      expect(subtract(5, 12)).to.eq(-7);
    });

    it('can divide numbers [C2460] [usability]', () => {
      expect(divide(27, 9)).to.eq(3);
    });

    it('can multiply numbers [C2461]', () => {
      expect(multiply(5, 4)).to.eq(20);
    });
  });
});
```

This approach not only categorizes your tests effectively but also adds clarity to the specific objectives they aim to achieve, thereby enhancing the insightfulness of your test reporting.

Category tags work the same way as team tags: every distinct category from the describe and from the test is kept (comma-joined, duplicates removed). Title tags such as `[smoke]` are matched case-insensitively, and the spelling from your config list is what appears in the report. Playwright native tags such as `{ tag: ['@smoke'] }` are included as well.

### Column: Manual Case

The **Manual Case** column is designed to display the Manual Case ID associated to the automated test. Within the describe/context/it block string in your [framework] tests, include the Manual Case in square brackets at the end of the string. This notation specifies the Manual Case linked to each particular test. For instance, [C2452] and [C24534] are examples of manual cases used in this context. You can format identifiers using a prefix of letters (or symbols like # or -), followed by one or more numbers, as in [DEV-345], [TC-34535], and [#356363]. Make sure the identifier is enclosed within square brackets.

```js
describe('[Windsor] Unit test our math functions', () => {
  context('math', () => {
    it('can add numbers [C2452][smoke]', () => {
      expect(add(1, 2)).to.eq(3);
    });

    it('can subtract numbers [C24534][smoke]', () => {
      expect(subtract(5, 12)).to.eq(-7);
    });

    it('can divide numbers [C2460] [usability]', () => {
      expect(divide(27, 9)).to.eq(3);
    });

    it('can multiply numbers [C2461]', () => {
      expect(multiply(5, 4)).to.eq(20);
    });
  });
});
```

This method ensures that each test is accurately linked to its corresponding Manual Case ID, facilitating a more detailed and organized approach to test tracking, reporting, and auditing.

### Playwright notes

Playwright results are reported at any nesting depth, including file-level tests and tests inside nested `test.describe` blocks. Earlier versions only read tests that were exactly one `test.describe` deep, which could drop failing tests and report 100% passed.

A test that failed and then passed on retry is recorded as `flaky`. It is not counted as a clean pass or as skipped. Native Playwright tags, such as `test('name', { tag: ['@billing', '@smoke'] }, ...)`, feed the Team and Category columns along with `[billing]`-style tags in titles. The leading `@` is optional. Tags from a describe and from the test are all kept; nothing overrides another. Terminal color codes are stripped from the error column.

In Playwright reports, the first column is named `browser` and holds the Playwright project name (for example `desktop` or `mobile`). The folder-based Area used in Cypress reports is not used for that column.

The CSV header adds a `# flaky tests` line only when there are flaky results. The Google Sheet header layout is unchanged and has no flaky row, so when flaky tests are present, passed + failed + skipped may not add up to the total in the Sheet header or in weekly and monthly summaries. The test rows themselves still show the flaky state.

A checked-in suite that you can rerun lives in `playwright-repro/`. See `playwright-repro/README.md` for the commands.

### 'The Works'

When specifying your Team Names, Test Targets, and Test Purposes, your `shadowReportConfig.*` (`.js`, or`.ts`) can look like this

```js
// shadowReportConfig.js
module.exports = {
  teamNames: ['oregano', 'wilkins', 'canonicus'],
  testTypes: ['api', 'ui', 'accessibility', 'mobile'],
  testCategories: ['smoke', 'compatibility', 'alpha', 'beta'],
  googleSpreadsheetUrl:
    'https://docs.google.com/spreadsheets/d/YOUR_SHEET_ID/edit#gid=0',
  googleKeyFilePath: './googleCredentials.json',
  testData: './[framework]/results/output.json',
  csvDownloadsPath: './downloads',
  weeklySummaryStartDay: 'Monday',
};
```

## cypress/grep Integration

To enhance your testing workflow and leverage the team name, test type, and test category annotations you've included in your test titles, we recommend integrating the [`cypress/grep`](https://www.npmjs.com/package/@cypress/grep) plugin.

### Benefits of Using cypress/grep

- **Selective Test Execution:** Run only the tests that match certain patterns, such as `[smoke]`, `[api]`, or `[Windsor]`, improving efficiency.

- **Enhanced Filtering:** Easily filter tests by team, type, or category directly from the command line or via environment variables.

### Usage

You can use `cypress/grep` to run tests that match specific patterns:

- **Run all smoke tests:**

`npx cypress run --env grep=[smoke],grepFilterSpecs=true`

- **Run all tests for the 'Windsor' team:**

`npx cypress run --env grep=[Windsor],grepFilterSpecs=true`

- **Run all smoke tests for team Windsor:**

`npx cypress run --env grep=[Windsor];[smoke],grepFilterSpecs=true`

- **cypress/grep `Tags` Feature**

The `cypress/grep` package has a Tags feature, which allows you to add an Object after the test description, like this: `it('verifies X = 2', { tags: 'smoke' }, () => {`. This format does not break the functionality of `qa-shadow-report`, but Cypress object-style tags like `{ tags: 'smoke' }` are still ignored. Only bracket tags in the Cypress test title, such as `[smoke]`, are read. Playwright's native tags (`{ tag: ['@smoke'] }`) are supported and are included in Team and Category; see [Playwright notes](#playwright-notes).

By integrating `cypress/grep`, you can run subsets of tests based on your annotations, which aligns perfectly with your team's naming conventions and test categorization.

### CI/CD

This package is best suited for automated nightly runs where the daily report can help individual contributors or curious supervisors who need immediate and up-to-date insights. The weekly report is great for weekly meetings, providing a short-term summary of the previous week's test results. The monthly report offers a high-level overview, highlighting trends for QA managers or responsible parties to track long-term progress and performance.

**Integrating Google Sheets Credentials with CI/CD:**

For seamless integration into CI/CD pipelines, the Google Sheets credentials need to be appropriately configured. Given the length constraints of most CI/CD environment variables, it may be necessary to compact the Google Sheets key using GPG encryption.

**Steps for Secure Key Management**

1. **Local Encryption of the Secret Key**

   - **Generate a GPG Key Pair:** If not already available, generate a new GPG key pair using the command `gpg --gen-key`.
   - **Encrypt the Secret File:** For a secret file named `google-key.json`, encrypt it by executing `gpg --output google-key.json.gpg --symmetric --cipher-algo AES256 google-key.json`.

2. **Storing Encrypted Secrets in Repository/CI Environmen**

   - **Repository Storage:** Include the encrypted file (`google-key.json.gpg`) in the repository.
   - **Creating a CI/CD Environment Variable:** Generate a secret named `GPG_PASSPHRASE` containing the passphrase used for file encryption.

3. **Decrypting the Secret in CI/CD**
   - **Workflow Modification:** Incorporate steps in your CI/CD workflow to decrypt the secret file using the stored passphrase. The modifications should align with your project's encryption setup.

#### GitHub Actions Example:

```yaml
name: Nightly regression and report

on:
  schedule:
    - cron: '0 1 * * *' # Runs daily at 1 AM UTC
  push:
    branches:
      - main

jobs:
  qa-regression-and-report:
    runs-on: ubuntu-latest

    steps:
      - name: Checkout code
        uses: actions/checkout@v4

      - name: Set up Node.js
        uses: actions/setup-node@v4
        with:
          node-version: '21'

      - name: Install GPG
        run: sudo apt-get install -y gpg

      - name: Decrypt Google Sheets Key
        env:
          GPG_PASSPHRASE: ${{ secrets.GPG_PASSPHRASE }}
        run: |
          echo "$GPG_PASSPHRASE" | gpg --batch --yes --passphrase-fd 0 --output googleCredentials.json --decrypt googleCredentials.json.gpg

      - name: Set Google Key File Path
        run: echo "GOOGLE_KEY_FILE_PATH=$(pwd)/googleCredentials.json" >> $GITHUB_ENV

      - name: Install dependencies
        run: npm install

      - name: Run QA regression tests
        run: npm run cypress:nightly
```

#### GitLab CI Example:

(Note: To schedule nightly runs, set up a pipeline schedule in your GitLab project settings.)

```yaml
stages:
  - test

nightly_regression:
  stage: test
  image: cypress/browsers:22.12.0
  allow_failure: true
  before_script:
    - apt-get update && apt-get install -y gnupg
    - git checkout $CI_COMMIT_REF_NAME
  script:
    - echo "$GPG_PASSPHRASE" | gpg --batch --yes --passphrase-fd 0 --output googleCredentials.json --decrypt googleCredentials.json.gpg
    - export GOOGLE_KEY_FILE_PATH=$(pwd)/googleCredentials.json
    - npm install
    - npm run cypress:nightly
  only:
    - main
```

#### AWS CodeBuild Example:

For AWS CodeBuild, you can set up a comparable configuration using a `buildspec.yml` file:

```yaml
version: 0.2

phases:
  install:
    runtime-versions:
      nodejs: 21
    commands:
      - apt-get update && apt-get install -y gnupg
  pre_build:
    commands:
      - echo "Decrypting Google Sheets Key..."
      - echo $GPG_PASSPHRASE | gpg --batch --yes --passphrase-fd 0 --output googleCredentials.json --decrypt googleCredentials.json.gpg
      - export GOOGLE_KEY_FILE_PATH=$(pwd)/googleCredentials.json
  build:
    commands:
      - npm install
      - npm run cypress:nightly
```

Additional Notes:

- **Security:** Be cautious with the passphrase and the encrypted file. If someone gains access to both, they can decrypt your secret.
- **GPG Version:** Ensure that the GPG version you use locally for encryption is compatible with the version installed in the CI/CD environment.
- **File Paths:** Adjust file paths in the script according to where you store the encrypted file and where the decrypted file is needed.

### Demo Branch

For those who want to see `qa-shadow-report` in action before integrating it into their projects, we have set up a `demo` branch in the repository. This branch includes fully configured example projects where you can run and observe the report generation process.

#### What's in the Demo Branch

The `demo` branch contains:
- **`cypress-example/`** - A complete Cypress project with real test suites
- **`playwright-example/`** - A complete Playwright project with real test suites
- All the package source code from `main`

Both example projects include:
- Current framework versions (Cypress 16.x, Playwright 1.49+)
- Realistic test specs with proper qa-shadow-report annotations
- Full configuration files and documentation
- Scripts for running tests and generating reports

#### How to Use the Demo

1. **Clone and switch to the Demo Branch:**
   ```bash
   git clone https://github.com/petermsouzajr/qa-shadow-report.git
   cd qa-shadow-report
   git checkout demo
   ```

2. **Choose your framework:**
   ```bash
   cd cypress-example    # For Cypress demo
   # OR
   cd playwright-example # For Playwright demo
   ```

3. **Install dependencies:**
   
   Each example uses the local package via `file:..` for seamless integration:
   ```bash
   npm install
   ```
   
   For contributors working on the package itself, you can use npm link:
   ```bash
   # From repository root
   npm link
   cd cypress-example  # or playwright-example
   npm install
   npm link qa-shadow-report
   ```

4. **Run tests:**
   ```bash
   npm test
   ```
   This runs the example tests. Generate the CSV with `npx qa-shadow-report cypress --csv` (or `playwright`) after the results JSON exists.

5. **Optional: Set up Google Sheets reporting:**
   
   Follow the setup instructions in each example's README to configure Google Sheets integration with your own credentials.

#### Demo Branch Maintenance

The `demo` branch is automatically kept in sync with `main` via a GitHub Action that:
- Merges changes from `main` to keep the package source code current
- Preserves demo-specific files and configurations
- Updates the example projects to match the latest versions on `main`

This ensures that the demo always reflects the current state of the package while maintaining working example projects.

#### What You'll See

When you run the demo tests, you'll observe:
- Tests organized by type (API, UI) and annotated with teams, categories, and case IDs
- JSON test results generated by the framework reporters
- qa-shadow-report processing the results
- Report generation (CSV by default, Google Sheets if configured)

Each example's README contains detailed information about the test structure, available scripts, and customization options.

## Copyright

© 2025 Peter Souza. All rights reserved. Users are granted the freedom to use this code according to their needs and preferences.

**Note:** Cypress is a registered trademark of Cypress.io, Playwright is a registered trademark of Microsoft Corporation, and Google Sheets is a registered trademark of Google Inc. This application is not officially endorsed or certified by Playwright, Microsoft Corporation, Google Inc., or Cypress.io.

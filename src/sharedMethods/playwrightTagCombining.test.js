import { transformPlaywrightToFriendlyFormat } from './convertPayloads.js';
import { processTestSuites } from '../dailyReportMethods/processing/processTestSuites.js';

/**
 * Playwright joins describe titles and the test title into one fullTitle, so teams and
 * categories from a describe and from the test combine, the same way as Cypress.
 * These tests run Playwright JSON through the real conversion and report builder.
 */

const result = (status = 'passed') => ({
  workerIndex: 0,
  parallelIndex: 0,
  status,
  duration: 5,
  errors: [],
  stdout: [],
  stderr: [],
  retry: 0,
  startTime: '2026-12-01T02:33:18.024Z',
  annotations: [],
  attachments: [],
});

const spec = (title, tags = []) => ({
  title,
  ok: true,
  tags,
  tests: [
    {
      timeout: 30000,
      annotations: [],
      expectedStatus: 'passed',
      projectId: 'desktop',
      projectName: 'desktop',
      results: [result()],
      status: 'expected',
    },
  ],
  id: title,
  file: 'ui/profile.spec.ts',
  line: 1,
  column: 1,
});

const report = (describeTitle, specs, nestedTitle) => {
  const inner = { title: describeTitle, specs: nestedTitle ? [] : specs, suites: [] };
  if (nestedTitle) {
    inner.suites = [{ title: nestedTitle, specs, suites: [] }];
  }
  return [
    {
      title: 'ui/profile.spec.ts',
      file: 'ui/profile.spec.ts',
      column: 0,
      line: 0,
      specs: [],
      suites: [inner],
    },
  ];
};

const rowsFor = async (suites) => {
  const payload = transformPlaywrightToFriendlyFormat(suites);
  return processTestSuites(payload, true);
};

describe('Playwright describe and test tags combine', () => {
  beforeAll(() => {
    global.shadowConfigDetails = {
      teamNames: ['ProfileCrafters', 'DataTeam'],
      testTypes: ['ui'],
      testCategories: ['smoke', 'regression', 'usability'],
    };
  });
  afterAll(() => {
    global.shadowConfigDetails = {};
  });

  it('adds a team from the test to the team from the describe', async () => {
    const rows = await rowsFor(
      report('[ProfileCrafters][smoke] Profile', [
        spec('sends the usage event [C304][DataTeam]'),
      ])
    );
    expect(rows).toHaveLength(1);
    expect(rows[0].team).toBe('ProfileCrafters,DataTeam');
    expect(rows[0].category).toBe('smoke');
    expect(rows[0].manualTestId).toBe('C304');
    expect(rows[0].testName).toBe('Profile sends the usage event');
  });

  it('adds a category from the test to the category from the describe', async () => {
    const rows = await rowsFor(
      report('[ProfileCrafters][smoke] Profile', [
        spec('edit saves the name [C302][usability]'),
      ])
    );
    expect(rows[0].category).toBe('smoke,usability');
    expect(rows[0].team).toBe('ProfileCrafters');
    expect(rows[0].testName).toBe('Profile edit saves the name');
  });

  it('counts a category once when the describe and the test both name it', async () => {
    const rows = await rowsFor(
      report('[ProfileCrafters][smoke] Profile', [
        spec('shows the badge [C303][smoke]'),
      ])
    );
    expect(rows[0].category).toBe('smoke');
  });

  it('combines native tags with the describe tags', async () => {
    const rows = await rowsFor(
      report('[ProfileCrafters][smoke] Profile', [
        spec('edit saves the name [C302]', ['@usability']),
        spec('shows the badge [C303]', ['@smoke']),
        spec('sends the usage event [C304]', ['@DataTeam']),
      ])
    );
    expect(rows.map((r) => r.category)).toEqual([
      'smoke,usability',
      'smoke',
      'smoke',
    ]);
    expect(rows.map((r) => r.team)).toEqual([
      'ProfileCrafters',
      'ProfileCrafters',
      'ProfileCrafters,DataTeam',
    ]);
  });

  it('combines tags from nested describes in order', async () => {
    const rows = await rowsFor(
      report(
        '[ProfileCrafters][smoke] Profile',
        [spec('sends the usage event [C304][usability]')],
        '[DataTeam] Analytics'
      )
    );
    expect(rows[0].team).toBe('ProfileCrafters,DataTeam');
    expect(rows[0].category).toBe('smoke,usability');
    expect(rows[0].testName).toBe('Profile Analytics sends the usage event');
  });

  it('does not leave a double space when a tag sits in the middle of the title', async () => {
    const rows = await rowsFor(
      report('[ProfileCrafters][smoke] Profile', [
        spec('[DataTeam] sends the usage event [C304]'),
      ])
    );
    expect(rows[0].testName).toBe('Profile sends the usage event');
  });
});

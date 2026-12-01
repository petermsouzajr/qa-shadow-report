import { jest } from '@jest/globals';
import path from 'path';
import { fileURLToPath } from 'url';

/**
 * Records every Google Sheets request `handleDailyReport` sends (no network, no credentials)
 * so we can prove which runs produce which requests.
 */
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES = path.resolve(__dirname, '../../__tests__/fixtures');
const TAB_ID = 4242;

const recorded = [];
const record = (kind) => async (...args) => {
  recorded.push({ kind, args: JSON.parse(JSON.stringify(args)) });
};

jest.unstable_mockModule(
  '../google/googleSheetIntegration/writeToSheet.js',
  () => ({
    writeToSheet: jest.fn(async (title, values) => {
      recorded.push({ kind: 'writeToSheet', args: [title ? '<TAB>' : '', JSON.parse(JSON.stringify(values))] });
    }),
    batchUpdateMasterSheet: jest.fn(async (payload) => {
      recorded.push({ kind: 'batchUpdate', args: [JSON.parse(JSON.stringify(payload))] });
    }),
  })
);
jest.unstable_mockModule('../google/googleSheetIntegration/createNewTab.js', () => ({
  createNewTab: jest.fn(record('createNewTab')),
  createNewWeeklyTab: jest.fn(record('createNewWeeklyTab')),
}));
jest.unstable_mockModule('./dailyReportRequired.js', () => ({
  doesTodaysReportExist: jest.fn(async () => false),
}));
jest.unstable_mockModule('../google/sheetDataMethods/getSheetInfo.js', () => ({
  findTabTitleDataInArray: jest.fn(),
  getExistingTabTitlesInRange: jest.fn(async () => []),
  getExistingTabTitlesInWeeklyRange: jest.fn(async () => []),
  getTabIdFromTitle: jest.fn(async () => TAB_ID),
  getTabIdFromWeeklyTitle: jest.fn(async () => TAB_ID),
  findMatchingColumnByWeeklyTabId: jest.fn(),
  findMatchingColumnByTabId: jest.fn(),
  getHeaderAndFooterDataByTabTitle: jest.fn(),
  getHeaderAndFooterDataByWeeklyTabTitle: jest.fn(),
}));

// TEST_DATA insists on a real shadowReportConfig file on disk. Use the config the test injects.
const actualConstants = await import('../../constants.js');
jest.unstable_mockModule('../../constants.js', () => ({
  ...actualConstants,
  TEST_DATA: () => globalThis.shadowConfigDetails.testData,
}));

const { handleDailyReport } = await import('./dailyReportHandler.js');

const baseConfig = {
  teamNames: ['Cart', 'Auth', 'Onboarding', 'Medications', 'Appointments', 'Profile', 'unicorns'],
  testTypes: ['ui', 'api', 'mobile'],
  testCategories: ['smoke', 'regression'],
};

describe('handleDailyReport Google Sheets requests', () => {
  let previousConfig;
  let infoSpy;
  let warnSpy;

  beforeAll(() => {
    previousConfig = globalThis.shadowConfigDetails;
  });
  afterAll(() => {
    globalThis.shadowConfigDetails = previousConfig;
  });
  beforeEach(() => {
    recorded.length = 0;
    infoSpy = jest.spyOn(console, 'info').mockImplementation(() => {});
    warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => {
    infoSpy.mockRestore();
    warnSpy.mockRestore();
  });

  const run = async (options, config) => {
    recorded.length = 0;
    globalThis.shadowConfigDetails = { ...baseConfig, ...config };
    await handleDailyReport({ csv: false, duplicate: true, ...options });
    // The tab title contains today's date and time; make it stable.
    return JSON.parse(JSON.stringify(recorded).replace(/"createNewTab","args":\[".*?"\]/, '"createNewTab","args":["<TAB>"]'));
  };

  const cypressConfig = { testData: path.join(FIXTURES, 'sheet-requests/cypress-results.json') };
  const playwrightConfig = { testData: path.join(FIXTURES, 'playwright/nested-and-flaky.report.json') };
  const maestroRoot = path.join(FIXTURES, 'maestro-dummy-run');
  const maestroConfig = {
    maestroReport: path.join(maestroRoot, 'maestro-results/report.xml'),
    maestroOutputDir: path.join(maestroRoot, 'maestro-results'),
  };

  // Snapshots for Cypress and Playwright were written from the branch BEFORE any
  // Maestro Sheet styling existed. They must never change because of Maestro work.
  it('Cypress run: sends exactly the same requests as before Maestro styling', async () => {
    expect(await run({ cypress: true, playwright: false }, cypressConfig)).toMatchSnapshot();
  });

  it('Playwright run: sends exactly the same requests as before Maestro styling', async () => {
    expect(await run({ cypress: false, playwright: true }, playwrightConfig)).toMatchSnapshot();
  });

  describe('Maestro run', () => {
    const batchUpdates = (calls) =>
      calls.filter((c) => c.kind === 'batchUpdate').map((c) => c.args[0]);

    it('sends the same requests as any other run, plus one Maestro styling request at the end', async () => {
      const cypress = await run({ cypress: true, playwright: false }, cypressConfig);
      const maestro = await run({ maestro: true, cypress: false, playwright: false }, maestroConfig);

      const cypressKinds = cypress.map((c) => c.kind);
      const maestroKinds = maestro.map((c) => c.kind);
      // Same sequence of calls (new tab, header, rows, footer, every style batch) ...
      expect(maestroKinds.slice(0, -1)).toEqual(cypressKinds);
      // ... and exactly one more batchUpdate, the Maestro styling, at the very end.
      expect(maestroKinds[maestroKinds.length - 1]).toBe('batchUpdate');
      const last = batchUpdates(maestro).at(-1);
      const kindsOfRequests = new Set(last.requests.map((r) => Object.keys(r)[0]));
      expect(kindsOfRequests).toEqual(
        new Set(['updateDimensionProperties', 'addConditionalFormatRule', 'updateBorders'])
      );
    });

    it('Cypress and Playwright runs contain none of the Maestro styling', async () => {
      const text = JSON.stringify([
        await run({ cypress: true, playwright: false }, cypressConfig),
        await run({ cypress: false, playwright: true }, playwrightConfig),
      ]);
      expect(text).not.toContain('SOLID_THICK');
      expect(text).not.toContain('"italic"');
      expect(text).not.toContain('blocked');
    });

    it('Maestro run matches its snapshot (dummy run, all requests)', async () => {
      expect(
        await run({ maestro: true, cypress: false, playwright: false }, maestroConfig)
      ).toMatchSnapshot();
    });
  });
});

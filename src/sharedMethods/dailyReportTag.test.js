import { jest } from '@jest/globals';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

/**
 * handleDailyReport with --tag, using the real "does today's report exist" check
 * against a pretend list of sheet tabs. All Google calls are mocked.
 */
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE = path.resolve(
  __dirname,
  '../../__tests__/fixtures/sheet-requests/cypress-results.json'
);

const tabs = [];
const createNewTab = jest.fn(async (title) => {
  tabs.push(title);
  return {};
});
const deleteTab = jest.fn(async () => {});
const writeToSheet = jest.fn(async () => {});
const batchUpdateMasterSheet = jest.fn(async () => {});
const getTabIdFromTitle = jest.fn(async () => 4242);
const saveCSV = jest.fn();

jest.unstable_mockModule('../google/googleSheetIntegration/writeToSheet.js', () => ({
  writeToSheet,
  batchUpdateMasterSheet,
}));
jest.unstable_mockModule('../google/googleSheetIntegration/createNewTab.js', () => ({
  createNewTab,
  createNewWeeklyTab: jest.fn(),
}));
jest.unstable_mockModule('../google/googleSheetIntegration/deleteTab.js', () => ({
  deleteTab,
}));
jest.unstable_mockModule('../google/sheetDataMethods/getSheetInfo.js', () => ({
  findTabTitleDataInArray: jest.fn(),
  getExistingTabTitlesInRange: jest.fn(async () => [...tabs]),
  getExistingTabTitlesInWeeklyRange: jest.fn(async () => []),
  getTabIdFromTitle,
  getTabIdFromWeeklyTitle: jest.fn(),
  findMatchingColumnByWeeklyTabId: jest.fn(),
  findMatchingColumnByTabId: jest.fn(),
  getHeaderAndFooterDataByTabTitle: jest.fn(),
  getHeaderAndFooterDataByWeeklyTabTitle: jest.fn(),
}));
jest.unstable_mockModule('./csvHandler.js', () => {
  return { saveCSV, calculateDailySummaryMetrics: jest.fn(() => []) };
});

const actualDates = await import('./dateFormatting.js');
jest.unstable_mockModule('./dateFormatting.js', () => ({
  ...actualDates,
  getTodaysFormattedDate: () => 'Aug 20, 2026',
  getCurrentTime: () => '153045',
}));
const actualConstants = await import('../../constants.js');
jest.unstable_mockModule('../../constants.js', () => ({
  ...actualConstants,
  TEST_DATA: () => globalThis.shadowConfigDetails.testData,
}));

const { handleDailyReport } = await import('./dailyReportHandler.js');

describe('handleDailyReport with --tag', () => {
  let tmp;
  let previousConfig;
  let infoSpy;
  let warnSpy;

  const runDaily = (extra = {}) =>
    handleDailyReport({
      csv: false,
      duplicate: false,
      cypress: true,
      playwright: false,
      ...extra,
    });
  const printed = () => infoSpy.mock.calls.flat().join('\n');

  beforeAll(() => {
    previousConfig = globalThis.shadowConfigDetails;
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'qasr-tag-'));
    const file = path.join(tmp, 'results.json');
    fs.copyFileSync(FIXTURE, file);
    globalThis.shadowConfigDetails = {
      teamNames: ['Cart', 'Auth'],
      testTypes: ['ui', 'api'],
      testCategories: ['smoke', 'regression'],
      testData: file,
    };
  });
  afterAll(() => {
    globalThis.shadowConfigDetails = previousConfig;
    fs.rmSync(tmp, { recursive: true, force: true });
  });
  beforeEach(() => {
    tabs.length = 0;
    jest.clearAllMocks();
    infoSpy = jest.spyOn(console, 'info').mockImplementation(() => {});
    warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => {
    infoSpy.mockRestore();
    warnSpy.mockRestore();
  });

  it('creates the tab "<date> - <tag>"', async () => {
    await runDaily({ tag: 'eng-12343' });
    expect(createNewTab).toHaveBeenCalledTimes(1);
    expect(createNewTab).toHaveBeenCalledWith('Aug 20, 2026 - eng-12343');
    expect(writeToSheet.mock.calls[0][0]).toBe('Aug 20, 2026 - eng-12343');
    expect(printed()).toMatch(/Daily Report created for Aug 20, 2026 in tab "Aug 20, 2026 - eng-12343"/);
  });

  it('keeps the normal daily title when there is no tag', async () => {
    await runDaily();
    expect(createNewTab).toHaveBeenCalledWith('Aug 20, 2026');
    expect(printed()).toMatch(/Daily Report created for Aug 20, 2026\./);
  });

  it('does not create the tagged tab twice, and says to use --duplicate', async () => {
    await runDaily({ tag: 'eng-12343' });
    createNewTab.mockClear();
    await runDaily({ tag: 'eng-12343' });
    expect(createNewTab).not.toHaveBeenCalled();
    expect(printed()).toContain('"Aug 20, 2026 - eng-12343" already exists');
    expect(printed()).toContain('--duplicate');
    expect(printed()).toContain('--tag eng-12343 --duplicate');
  });

  it('treats the tag as case-insensitive, as Google Sheets does for tab names', async () => {
    await runDaily({ tag: 'ENG-12343' });
    createNewTab.mockClear();
    await runDaily({ tag: 'eng-12343' });
    expect(createNewTab).not.toHaveBeenCalled();
  });

  it('with --duplicate adds the usual timestamp suffix to the tagged tab', async () => {
    await runDaily({ tag: 'eng-12343' });
    await runDaily({ tag: 'eng-12343', duplicate: true });
    expect(tabs).toEqual([
      'Aug 20, 2026 - eng-12343',
      'Aug 20, 2026 - eng-12343_153045',
    ]);
  });

  it('a tagged run does not block the normal daily report, and the reverse', async () => {
    await runDaily({ tag: 'eng-12343' });
    await runDaily();
    expect(tabs).toEqual(['Aug 20, 2026 - eng-12343', 'Aug 20, 2026']);

    tabs.length = 0;
    await runDaily();
    await runDaily({ tag: 'eng-12343' });
    expect(tabs).toEqual(['Aug 20, 2026', 'Aug 20, 2026 - eng-12343']);
  });

  it('different tags do not block each other', async () => {
    await runDaily({ tag: 'eng-1' });
    await runDaily({ tag: 'eng-2' });
    expect(tabs).toEqual(['Aug 20, 2026 - eng-1', 'Aug 20, 2026 - eng-2']);
  });

  it('shortens a very long tag to fit the 100 character tab limit and warns', async () => {
    await runDaily({ tag: 'a'.repeat(300), duplicate: true });
    const title = tabs[0];
    expect(title.length).toBe(100);
    expect(warnSpy.mock.calls.flat().join(' ')).toMatch(/too long/);
  });

  it('does not warn for a normal tag', async () => {
    await runDaily({ tag: 'eng-12343' });
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it('passes the tag to the CSV writer only when it is used', async () => {
    await runDaily({ csv: true, tag: 'eng-12343' });
    expect(saveCSV).toHaveBeenLastCalledWith(expect.any(Array), false, 'eng-12343');
    await runDaily({ csv: true });
    expect(saveCSV).toHaveBeenLastCalledWith(expect.any(Array), false);
    expect(createNewTab).not.toHaveBeenCalled();
  });
});

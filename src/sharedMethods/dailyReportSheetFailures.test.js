import { jest } from '@jest/globals';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

/**
 * Sheets-mode edge cases for handleDailyReport: one result row, zero rows, and a
 * failure after the tab exists. All Google calls are mocked (no network).
 */
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE = path.resolve(
  __dirname,
  '../../__tests__/fixtures/sheet-requests/cypress-results.json'
);
const TAB_ID = 4242;

const calls = [];
const state = { failOn: null };
const track = (name) =>
  jest.fn(async (...args) => {
    calls.push(name);
    if (state.failOn === name) throw new Error(`boom in ${name}`);
    return args;
  });

const createNewTab = track('createNewTab');
const deleteTab = track('deleteTab');
const writeToSheet = track('writeToSheet');
const batchUpdateMasterSheet = track('batchUpdate');
const getTabIdFromTitle = jest.fn(async () => TAB_ID);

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
jest.unstable_mockModule('./dailyReportRequired.js', () => ({
  doesTodaysReportExist: jest.fn(async () => false),
}));
jest.unstable_mockModule('../google/sheetDataMethods/getSheetInfo.js', () => ({
  findTabTitleDataInArray: jest.fn(),
  getExistingTabTitlesInRange: jest.fn(async () => []),
  getExistingTabTitlesInWeeklyRange: jest.fn(async () => []),
  getTabIdFromTitle,
  getTabIdFromWeeklyTitle: jest.fn(async () => TAB_ID),
  findMatchingColumnByWeeklyTabId: jest.fn(),
  findMatchingColumnByTabId: jest.fn(),
  getHeaderAndFooterDataByTabTitle: jest.fn(),
  getHeaderAndFooterDataByWeeklyTabTitle: jest.fn(),
}));

// Wrap the real formula builder so tests can see when it runs and make it fail.
const actualHeader = await import(
  '../dailyReportMethods/reportGeneration/processHeaderWithFormulas.js'
);
jest.unstable_mockModule(
  '../dailyReportMethods/reportGeneration/processHeaderWithFormulas.js',
  () => ({
    processHeaderWithFormulas: jest.fn((...args) => {
      calls.push('formulas');
      if (state.failOn === 'formulas') throw new Error('formula failure');
      return actualHeader.processHeaderWithFormulas(...args);
    }),
  })
);

const actualConstants = await import('../../constants.js');
jest.unstable_mockModule('../../constants.js', () => ({
  ...actualConstants,
  TEST_DATA: () => globalThis.shadowConfigDetails.testData,
}));

const { handleDailyReport } = await import('./dailyReportHandler.js');

const baseConfig = {
  teamNames: ['Cart', 'Auth'],
  testTypes: ['ui', 'api'],
  testCategories: ['smoke', 'regression'],
};

describe('handleDailyReport Sheets edge cases', () => {
  let tmp;
  let previousConfig;
  let warnSpy;
  let errorSpy;
  let infoSpy;

  const writeResults = (name, keepTests) => {
    const data = JSON.parse(fs.readFileSync(FIXTURE, 'utf8'));
    let kept = 0;
    const prune = (suite) => {
      suite.tests = (suite.tests || []).filter(() => kept++ < keepTests);
      (suite.suites || []).forEach(prune);
    };
    data.results.forEach(prune);
    const file = path.join(tmp, name);
    fs.writeFileSync(file, JSON.stringify(data));
    return file;
  };

  const run = (testData) => {
    globalThis.shadowConfigDetails = { ...baseConfig, testData };
    return handleDailyReport({
      csv: false,
      duplicate: true,
      cypress: true,
      playwright: false,
    });
  };

  beforeAll(() => {
    previousConfig = globalThis.shadowConfigDetails;
    tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'qasr-sheet-'));
  });
  afterAll(() => {
    globalThis.shadowConfigDetails = previousConfig;
    fs.rmSync(tmp, { recursive: true, force: true });
  });
  beforeEach(() => {
    calls.length = 0;
    state.failOn = null;
    jest.clearAllMocks();
    getTabIdFromTitle.mockImplementation(async () => TAB_ID);
    warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    infoSpy = jest.spyOn(console, 'info').mockImplementation(() => {});
  });
  afterEach(() => {
    warnSpy.mockRestore();
    errorSpy.mockRestore();
    infoSpy.mockRestore();
  });

  it('writes a tab for a report with exactly one result row', async () => {
    await run(writeResults('one.json', 1));
    expect(createNewTab).toHaveBeenCalledTimes(1);
    expect(deleteTab).not.toHaveBeenCalled();
    const body = writeToSheet.mock.calls[1][1];
    expect(body).toHaveLength(1);
    // The header formulas must cover a valid single-row range (e.g. G5:G5).
    const header = JSON.stringify(writeToSheet.mock.calls[0][1]);
    expect(header).toMatch(/[A-Z]+\d+:[A-Z]+\d+/);
    expect(header).not.toContain('undefined');
  });

  it('creates no tab and says so when there are zero result rows', async () => {
    await run(writeResults('zero.json', 0));
    expect(createNewTab).not.toHaveBeenCalled();
    expect(writeToSheet).not.toHaveBeenCalled();
    expect(warnSpy.mock.calls.flat().join(' ')).toMatch(/No test results/);
  });

  it('builds the formulas before it creates the tab', async () => {
    await run(writeResults('order.json', 2));
    expect(calls.indexOf('formulas')).toBeGreaterThanOrEqual(0);
    expect(calls.indexOf('formulas')).toBeLessThan(calls.indexOf('createNewTab'));
  });

  it('creates no tab (and has nothing to clean up) when the formulas fail', async () => {
    state.failOn = 'formulas';
    await expect(run(writeResults('badformula.json', 2))).rejects.toThrow(
      'formula failure'
    );
    expect(createNewTab).not.toHaveBeenCalled();
    expect(deleteTab).not.toHaveBeenCalled();
  });

  it('deletes the new tab when a later step fails, and keeps the original error', async () => {
    state.failOn = 'writeToSheet';
    await expect(run(writeResults('fail.json', 2))).rejects.toThrow(
      'boom in writeToSheet'
    );
    expect(createNewTab).toHaveBeenCalledTimes(1);
    expect(deleteTab).toHaveBeenCalledWith(TAB_ID);
    expect(calls.indexOf('deleteTab')).toBeGreaterThan(calls.indexOf('createNewTab'));
  });

  it('keeps the original error even when the cleanup itself fails', async () => {
    state.failOn = 'writeToSheet';
    deleteTab.mockImplementationOnce(async () => {
      throw new Error('cannot delete');
    });
    await expect(run(writeResults('fail2.json', 2))).rejects.toThrow(
      'boom in writeToSheet'
    );
    expect(warnSpy.mock.calls.flat().join(' ')).toMatch(/Could not remove/);
  });
});

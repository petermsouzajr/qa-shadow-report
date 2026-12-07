import { jest } from '@jest/globals';

/**
 * handleSummary / handleWeeklySummary: tab creation, cleanup and request shape.
 * Every Google call is stubbed (no network).
 */
const calls = [];
const state = { failOn: null };

const MONTHLY_TAB_ID = 901;
const WEEKLY_TAB_ID = 902;

const tabResponse = (sheetId, title) => ({
  data: { replies: [{ addSheet: { properties: { sheetId, title } } }] },
});

const createNewTab = jest.fn(async (title) => {
  calls.push('createNewTab');
  return tabResponse(MONTHLY_TAB_ID, title);
});
const createNewWeeklyTab = jest.fn(async (title) => {
  calls.push('createNewWeeklyTab');
  return tabResponse(WEEKLY_TAB_ID, title);
});
const deleteTab = jest.fn(async () => {
  calls.push('deleteTab');
  if (state.failOn === 'deleteTab') throw new Error('delete failed');
});
const nonEmptyPayload = () => ({
  bodyPayload: [
    { copyPaste: { destination: { endRowIndex: 10 } } },
    { copyPaste: { destination: { endRowIndex: 12 } } },
  ],
  headerPayload: [{ range: 'x!A1', values: [['Nov 15, 2026']] }],
  summaryHeaderStylePayload: [
    { mergeCells: { range: {}, mergeType: 'MERGE_ALL' } },
    { repeatCell: { range: {} } },
  ],
});
const constructPayloadForCopyPaste = jest.fn(async () => {
  calls.push('constructPayload');
  if (state.failOn === 'constructPayload') throw new Error('payload failed');
  return nonEmptyPayload();
});
const constructWeeklyPayloadForCopyPaste = jest.fn(async () => {
  calls.push('constructWeeklyPayload');
  return {
    ...nonEmptyPayload(),
    headerPayload: [{ range: 'x!A1', values: [['Dec 8, 2026']] }],
  };
});

const sheets = {
  spreadsheets: {
    batchUpdate: jest.fn(async () => {
      calls.push('batchUpdate');
      if (state.failOn === 'batchUpdate') throw new Error('batch failed');
      return {};
    }),
    values: {
      batchUpdate: jest.fn(async () => {
        calls.push('values.batchUpdate');
        if (state.failOn === 'values.batchUpdate') {
          throw new Error('values failed');
        }
        return {};
      }),
    },
  },
};

const getExistingTabTitlesInRange = jest.fn(async () => [
  'Nov 14, 2026',
  'Nov 15, 2026',
]);
const getExistingTabTitlesInWeeklyRange = jest.fn(async () => ['Dec 8, 2026']);
const getTabIdFromTitle = jest.fn(async () => 777);
const getTabIdFromWeeklyTitle = jest.fn(async () => 778);
const addColumnsAndRowsToTabId = jest.fn(async () => {
  calls.push('addColumnsAndRows');
});
const isSummaryRequired = jest.fn(async () => true);
const isWeeklySummaryRequired = jest.fn(async () => true);

jest.unstable_mockModule('../google/auth.js', () => ({
  auth: {},
  sheets,
  spreadsheetId: 'sheet-123',
}));
jest.unstable_mockModule('../google/googleSheetIntegration/createNewTab.js', () => ({
  createNewTab,
  createNewWeeklyTab,
}));
jest.unstable_mockModule('../google/googleSheetIntegration/deleteTab.js', () => ({
  deleteTab,
}));
jest.unstable_mockModule('../monthlySummaryMethods/buildSummary.js', () => ({
  constructPayloadForCopyPaste,
}));
jest.unstable_mockModule('../weeklySummaryMethods/buildSummary.js', () => ({
  constructWeeklyPayloadForCopyPaste,
}));
jest.unstable_mockModule('./summaryRequired.js', () => ({
  isSummaryRequired,
  isWeeklySummaryRequired,
}));
jest.unstable_mockModule('../google/sheetDataMethods/getSheetInfo.js', () => ({
  getExistingTabTitlesInRange,
  getExistingTabTitlesInWeeklyRange,
  getTabIdFromTitle,
  getTabIdFromWeeklyTitle,
}));
jest.unstable_mockModule('../google/sheetDataMethods/processSheetData.js', () => ({
  addColumnsAndRowsToTabId,
}));

const { handleSummary, handleWeeklySummary } = await import(
  './summaryHandler.js'
);

// A Thursday in December 2026: last month is Nov 2026, this week is Dec 7-13.
const NOW = new Date('2026-12-10T20:00:00.000Z');

describe('summary handlers: tab creation, cleanup and request shape', () => {
  let infoSpy;
  let warnSpy;
  let errorSpy;

  beforeEach(() => {
    jest.useFakeTimers({
      now: NOW,
      doNotFake: [
        'nextTick',
        'setImmediate',
        'clearImmediate',
        'setTimeout',
        'clearTimeout',
        'setInterval',
        'clearInterval',
        'queueMicrotask',
        'performance',
        'hrtime',
      ],
    });
    calls.length = 0;
    state.failOn = null;
    jest.clearAllMocks();
    infoSpy = jest.spyOn(console, 'info').mockImplementation(() => {});
    warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    getExistingTabTitlesInRange.mockResolvedValue(['Nov 14, 2026', 'Nov 15, 2026']);
    getExistingTabTitlesInWeeklyRange.mockResolvedValue(['Dec 8, 2026']);
    constructPayloadForCopyPaste.mockImplementation(async () => {
      calls.push('constructPayload');
      if (state.failOn === 'constructPayload') throw new Error('payload failed');
      return nonEmptyPayload();
    });
    isSummaryRequired.mockResolvedValue(true);
    isWeeklySummaryRequired.mockResolvedValue(true);
  });
  afterEach(() => {
    jest.useRealTimers();
    infoSpy.mockRestore();
    warnSpy.mockRestore();
    errorSpy.mockRestore();
  });

  const printed = (spy) => spy.mock.calls.flat().join('\n');

  describe('monthly summary', () => {
    it('creates the tab, writes the summary and does not delete anything on success', async () => {
      await handleSummary({ csv: false, duplicate: false });

      expect(createNewTab).toHaveBeenCalledWith('Monthly summary Nov 2026');
      expect(deleteTab).not.toHaveBeenCalled();
      expect(printed(infoSpy)).toMatch(/Monthly Summary created/);
    });

    it('sends flat request lists, not a list wrapped in another list', async () => {
      await handleSummary({ csv: false, duplicate: false });

      const bodyCall = sheets.spreadsheets.batchUpdate.mock.calls.find(
        ([args]) => args.resource
      );
      expect(bodyCall[0].resource.requests).toEqual(nonEmptyPayload().bodyPayload);
      expect(Array.isArray(bodyCall[0].resource.requests[0])).toBe(false);

      const styleCall = sheets.spreadsheets.batchUpdate.mock.calls.find(
        ([args]) => args.requestBody
      );
      expect(styleCall[0].requestBody.requests).toEqual(
        nonEmptyPayload().summaryHeaderStylePayload
      );
      expect(Array.isArray(styleCall[0].requestBody.requests[0])).toBe(false);
    });

    it('creates no tab and says so when there are no daily tabs from last month', async () => {
      getExistingTabTitlesInRange.mockResolvedValue([
        'Dec 1, 2026',
        'Monthly summary Nov 2026-2',
      ]);
      await handleSummary({ csv: false, duplicate: true });

      expect(createNewTab).not.toHaveBeenCalled();
      expect(constructPayloadForCopyPaste).not.toHaveBeenCalled();
      expect(sheets.spreadsheets.batchUpdate).not.toHaveBeenCalled();
      expect(deleteTab).not.toHaveBeenCalled();
      expect(printed(infoSpy)).toMatch(
        /No daily report tabs were found for Nov 2026, so no monthly summary tab was created/
      );
    });

    it('removes the tab and sends no empty request when the payload has nothing to write', async () => {
      constructPayloadForCopyPaste.mockResolvedValue({
        bodyPayload: [],
        headerPayload: [],
        summaryHeaderStylePayload: [],
      });
      await handleSummary({ csv: false, duplicate: false });

      expect(createNewTab).toHaveBeenCalledTimes(1);
      expect(deleteTab).toHaveBeenCalledWith(MONTHLY_TAB_ID);
      expect(sheets.spreadsheets.batchUpdate).not.toHaveBeenCalled();
      expect(sheets.spreadsheets.values.batchUpdate).not.toHaveBeenCalled();
      expect(printed(infoSpy)).toMatch(/Nothing to write/);
      expect(printed(infoSpy)).not.toMatch(/Monthly Summary created/);
    });

    it.each([
      ['constructPayload'],
      ['values.batchUpdate'],
      ['batchUpdate'],
    ])('deletes the new tab when %s fails, and keeps the original failure', async (step) => {
      state.failOn = step;
      await expect(handleSummary({ csv: false, duplicate: false })).rejects.toThrow(
        /Failed to handle summary|Failed to send summary/
      );

      expect(createNewTab).toHaveBeenCalledTimes(1);
      expect(deleteTab).toHaveBeenCalledWith(MONTHLY_TAB_ID);
      expect(calls.indexOf('deleteTab')).toBeGreaterThan(calls.indexOf('createNewTab'));
      expect(printed(warnSpy)).toMatch(/Removed the incomplete/);
    });

    it('falls back to looking the tab id up by title when the create response has no id', async () => {
      createNewTab.mockResolvedValueOnce(undefined);
      state.failOn = 'batchUpdate';
      await expect(handleSummary({ csv: false, duplicate: false })).rejects.toThrow();

      expect(getTabIdFromTitle).toHaveBeenCalledWith('Monthly summary Nov 2026');
      expect(deleteTab).toHaveBeenCalledWith(777);
    });

    it('still reports the original failure when the cleanup itself fails', async () => {
      state.failOn = 'constructPayload';
      deleteTab.mockRejectedValueOnce(new Error('delete failed'));
      await expect(handleSummary({ csv: false, duplicate: false })).rejects.toThrow(
        'Failed to handle summary.'
      );

      expect(printed(warnSpy)).toMatch(/Could not remove the incomplete/);
    });

    it('does not try to delete a tab that was never created', async () => {
      createNewTab.mockRejectedValueOnce(new Error('could not add sheet'));
      await expect(handleSummary({ csv: false, duplicate: false })).rejects.toThrow(
        'Failed to handle summary.'
      );

      expect(deleteTab).not.toHaveBeenCalled();
    });

    it('with duplicate, names the tab with a time suffix and still checks for daily tabs', async () => {
      await handleSummary({ csv: false, duplicate: true });

      expect(createNewTab).toHaveBeenCalledWith(
        expect.stringMatching(/^Monthly summary Nov 2026_\d{6}$/)
      );
    });

    it('does nothing for CSV runs', async () => {
      await handleSummary({ csv: true, duplicate: false });

      expect(createNewTab).not.toHaveBeenCalled();
    });
  });

  describe('weekly summary', () => {
    it('creates the tab, writes the summary and does not delete anything on success', async () => {
      await handleWeeklySummary({ csv: false, duplicate: false });

      expect(createNewWeeklyTab).toHaveBeenCalledWith(
        'Weekly Summary Monday Dec 7-13 2026'
      );
      expect(deleteTab).not.toHaveBeenCalled();
      expect(printed(infoSpy)).toMatch(/Weekly Summary created/);
    });

    it('leaves tagged daily tabs out of the weekly summary, even if the engine reads them as dates', async () => {
      getExistingTabTitlesInWeeklyRange.mockResolvedValue([
        'Dec 8, 2026',
        'Dec 8, 2026 - eng-12343',
        'Dec 9, 2026 - eng-12343_153045',
      ]);
      const Base = globalThis.Date;
      // Reads only the date part of a string, like a lenient JavaScript engine.
      globalThis.Date = class LenientDate extends Base {
        constructor(...args) {
          if (typeof args[0] === 'string') {
            const match = args[0].match(/^[A-Z][a-z]{2} \d{1,2}, \d{4}/);
            if (match) args[0] = match[0];
          }
          super(...args);
        }
      };
      try {
        await handleWeeklySummary({ csv: false, duplicate: false });
      } finally {
        globalThis.Date = Base;
      }

      expect(constructWeeklyPayloadForCopyPaste).toHaveBeenCalledTimes(1);
      expect(constructWeeklyPayloadForCopyPaste.mock.calls[0][0]).toEqual([
        'Dec 8, 2026',
      ]);
    });

    it('creates no weekly tab when the only tabs in the week are tagged', async () => {
      getExistingTabTitlesInWeeklyRange.mockResolvedValue([
        'Dec 8, 2026 - eng-12343',
      ]);
      await handleWeeklySummary({ csv: false, duplicate: false });

      expect(createNewWeeklyTab).not.toHaveBeenCalled();
      expect(printed(infoSpy)).toMatch(/No daily report tabs were found/);
    });

    it('sends flat request lists', async () => {
      await handleWeeklySummary({ csv: false, duplicate: false });

      const bodyCall = sheets.spreadsheets.batchUpdate.mock.calls.find(
        ([args]) => args.resource
      );
      expect(Array.isArray(bodyCall[0].resource.requests[0])).toBe(false);
    });

    it('creates no tab and says so when there are no daily tabs in the week', async () => {
      getExistingTabTitlesInWeeklyRange.mockResolvedValue([]);
      await handleWeeklySummary({ csv: false, duplicate: true });

      expect(createNewWeeklyTab).not.toHaveBeenCalled();
      expect(constructWeeklyPayloadForCopyPaste).not.toHaveBeenCalled();
      expect(sheets.spreadsheets.batchUpdate).not.toHaveBeenCalled();
      expect(printed(infoSpy)).toMatch(
        /No daily report tabs were found for week .*no weekly summary tab was created/
      );
    });

    it('removes the tab and sends no empty request when the payload has nothing to write', async () => {
      constructWeeklyPayloadForCopyPaste.mockResolvedValueOnce({
        bodyPayload: [],
        headerPayload: [],
        summaryHeaderStylePayload: [],
      });
      await handleWeeklySummary({ csv: false, duplicate: false });

      expect(deleteTab).toHaveBeenCalledWith(WEEKLY_TAB_ID);
      expect(sheets.spreadsheets.batchUpdate).not.toHaveBeenCalled();
      expect(printed(infoSpy)).toMatch(/Nothing to write/);
    });

    it.each([['values.batchUpdate'], ['batchUpdate']])(
      'deletes the new tab when %s fails',
      async (step) => {
        state.failOn = step;
        await expect(
          handleWeeklySummary({ csv: false, duplicate: false })
        ).rejects.toThrow(/Failed to handle weekly summary/);

        expect(deleteTab).toHaveBeenCalledWith(WEEKLY_TAB_ID);
      }
    );

    it('does nothing for CSV runs', async () => {
      await handleWeeklySummary({ csv: true, duplicate: false });

      expect(createNewWeeklyTab).not.toHaveBeenCalled();
    });
  });
});

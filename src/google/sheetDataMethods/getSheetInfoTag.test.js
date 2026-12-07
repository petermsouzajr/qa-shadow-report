import { jest } from '@jest/globals';

/**
 * Tagged daily tabs ("Aug 20, 2026 - eng-12343") must never be picked up by the
 * monthly or weekly summaries. All Google calls are mocked.
 */
const sheetTitles = [];
const dataObjects = { topLevelSpreadsheetData: {} };

jest.unstable_mockModule('../../index.js', () => ({ dataObjects }));
jest.unstable_mockModule('../googleSheetIntegration/getSheetData.js', () => ({
  getTopLevelSpreadsheetData: jest.fn(async () => ({
    data: {
      sheets: sheetTitles.map((title, i) => ({
        properties: { title, sheetId: i },
      })),
    },
  })),
}));
jest.unstable_mockModule('../../sharedMethods/summaryHandler.js', () => ({
  createWeeklySummaryTitle: jest.fn(() => 'Weekly Summary'),
}));

const { getExistingTabTitlesInRange, getExistingTabTitlesInWeeklyRange } =
  await import('./getSheetInfo.js');
const { getLastMonthTabTitles } = await import('./getLastMonthTabTitles.js');

const FAKE_TIMER_OPTIONS = {
  now: new Date(2026, 11, 9, 12, 0, 0), // Wed Dec 9, 2026 (local time)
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
};

describe('summaries ignore tagged daily tabs', () => {
  const RealDate = globalThis.Date;

  beforeEach(() => {
    jest.useFakeTimers(FAKE_TIMER_OPTIONS);
    dataObjects.topLevelSpreadsheetData = {};
    sheetTitles.length = 0;
  });
  afterEach(() => {
    globalThis.Date = RealDate;
    jest.useRealTimers();
  });

  /**
   * Some JavaScript engines read "Dec 8, 2026 - eng-12343" as the date Dec 8, 2026
   * (they ignore the text after the year). This Date reads only the date part
   * of a string, to prove the filters do not depend on the engine being strict.
   */
  const useLenientDate = () => {
    const Base = globalThis.Date;
    globalThis.Date = class LenientDate extends Base {
      constructor(...args) {
        if (typeof args[0] === 'string') {
          const match = args[0].match(/^[A-Z][a-z]{2} \d{1,2}, \d{4}/);
          if (match) args[0] = match[0];
        }
        super(...args);
      }
    };
    expect(new Date('Dec 8, 2026 - eng-12343').getFullYear()).toBe(2026);
  };

  describe('weekly range (week of Mon Dec 7 - Sun Dec 13, 2026)', () => {
    const titles = [
      'Dec 8, 2026',
      'Dec 8, 2026 - eng-12343',
      'Dec 8, 2026 - eng-12343_153045',
      'Dec 9, 2026',
      'Dec 1, 2026',
      'Dec 1, 2026 - eng-12343',
    ];

    it('keeps only the normal daily tabs of the week', async () => {
      sheetTitles.push(...titles);
      expect(await getExistingTabTitlesInWeeklyRange()).toEqual([
        'Dec 8, 2026',
        'Dec 9, 2026',
      ]);
    });

    it('still excludes tagged tabs when the JavaScript engine reads them as dates', async () => {
      useLenientDate();
      sheetTitles.push(...titles);
      expect(await getExistingTabTitlesInWeeklyRange()).toEqual([
        'Dec 8, 2026',
        'Dec 9, 2026',
      ]);
    });
  });

  describe('last month (November 2026)', () => {
    const titles = [
      'Nov 14, 2026',
      'Nov 15, 2026 - eng-12343',
      'Nov 15, 2026 - eng-12343_153045',
      'Nov 16, 2026',
    ];

    it('getExistingTabTitlesInRange("lastMonth") leaves out tagged tabs', async () => {
      sheetTitles.push(...titles);
      expect(await getExistingTabTitlesInRange('lastMonth')).toEqual([
        'Nov 14, 2026',
        'Nov 16, 2026',
      ]);
    });

    it('getLastMonthTabTitles leaves out tagged tabs', () => {
      expect(getLastMonthTabTitles(titles)).toEqual([
        'Nov 14, 2026',
        'Nov 16, 2026',
      ]);
    });
  });
});

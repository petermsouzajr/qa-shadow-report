import { jest } from '@jest/globals';

// Titles of the tabs in the (fake) spreadsheet for each test.
const getExistingTabTitlesInRange = jest.fn();

jest.unstable_mockModule('../google/sheetDataMethods/getSheetInfo.js', () => ({
  getExistingTabTitlesInRange,
}));
// summaryHandler pulls in the Google client; only the title helper is needed here.
jest.unstable_mockModule('./summaryHandler.js', () => ({
  createWeeklySummaryTitle: () => 'Weekly Summary Monday Dec 7-13 2026',
}));

const { isSummaryRequired, isWeeklySummaryRequired, isSummaryTitleOrCopy } =
  await import('./summaryRequired.js');

// Midday UTC so the local date is the same in every time zone.
const DEC_10_2026 = new Date('2026-12-10T20:00:00.000Z'); // Thursday
const DEC_13_2026 = new Date('2026-12-13T20:00:00.000Z'); // Sunday (end of week)
const JAN_10_2027 = new Date('2027-01-10T20:00:00.000Z');

const setNow = (date) => {
  jest.useFakeTimers({
    now: date,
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
};

describe('isSummaryTitleOrCopy', () => {
  const title = 'Monthly summary Nov 2026';

  it('matches the exact title, ignoring case and surrounding spaces', () => {
    expect(isSummaryTitleOrCopy(title, title)).toBe(true);
    expect(isSummaryTitleOrCopy('  monthly SUMMARY nov 2026 ', title)).toBe(true);
  });

  it('matches copies made with a "-2" or "_HHmmss" suffix', () => {
    expect(isSummaryTitleOrCopy(`${title}-2`, title)).toBe(true);
    expect(isSummaryTitleOrCopy(`${title}_153045`, title)).toBe(true);
    expect(isSummaryTitleOrCopy(`${title} (copy)`, title)).toBe(true);
  });

  it('does not match a different month, year or longer number', () => {
    expect(isSummaryTitleOrCopy('Monthly summary Oct 2026', title)).toBe(false);
    expect(isSummaryTitleOrCopy('Monthly summary Nov 2025', title)).toBe(false);
    expect(isSummaryTitleOrCopy('Monthly summary Nov 20269', title)).toBe(false);
    expect(isSummaryTitleOrCopy('Nov 15, 2026', title)).toBe(false);
  });

  it('does not match when the title is only inside another title', () => {
    expect(isSummaryTitleOrCopy(`Old ${title}`, title)).toBe(false);
  });

  it('handles non-string input and an empty summary title', () => {
    expect(isSummaryTitleOrCopy(undefined, title)).toBe(false);
    expect(isSummaryTitleOrCopy(title, undefined)).toBe(false);
    expect(isSummaryTitleOrCopy(title, '  ')).toBe(false);
  });

  it('treats regex characters in the summary title as plain text', () => {
    expect(isSummaryTitleOrCopy('Weekly (A+B) 1', 'Weekly (A+B) 1')).toBe(true);
    expect(isSummaryTitleOrCopy('Weekly AAB 1', 'Weekly (A+B) 1')).toBe(false);
  });
});

describe('isSummaryRequired: existing summary tabs and daily tabs', () => {
  beforeEach(() => {
    getExistingTabTitlesInRange.mockReset();
    setNow(DEC_10_2026);
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('is required when last month has daily tabs and no summary exists', async () => {
    getExistingTabTitlesInRange.mockResolvedValue(['Nov 15, 2026', 'Dec 1, 2026']);
    expect(await isSummaryRequired({ csv: false })).toBe(true);
  });

  it('is not required when the exact summary tab already exists', async () => {
    getExistingTabTitlesInRange.mockResolvedValue([
      'Nov 15, 2026',
      'Monthly summary Nov 2026',
    ]);
    expect(await isSummaryRequired({ csv: false })).toBe(false);
  });

  it('is not required when only a "-2" copy of the summary exists', async () => {
    getExistingTabTitlesInRange.mockResolvedValue([
      'Nov 15, 2026',
      'Monthly summary Nov 2026-2',
    ]);
    expect(await isSummaryRequired({ csv: false })).toBe(false);
  });

  it('is not required when only a "_HHmmss" duplicate of the summary exists', async () => {
    getExistingTabTitlesInRange.mockResolvedValue([
      'Nov 15, 2026',
      'Monthly summary Nov 2026_153045',
    ]);
    expect(await isSummaryRequired({ csv: false })).toBe(false);
  });

  it('is not required when the only November tab is a leftover summary tab (no daily tabs)', async () => {
    getExistingTabTitlesInRange.mockResolvedValue([
      'Monthly summary Nov 2026-2',
      'Dec 1, 2026',
    ]);
    expect(await isSummaryRequired({ csv: false })).toBe(false);
  });

  it('is not required when there are no tabs from last month', async () => {
    getExistingTabTitlesInRange.mockResolvedValue(['Dec 1, 2026', 'Dec 2, 2026']);
    expect(await isSummaryRequired({ csv: false })).toBe(false);
  });

  it('is not required when the only November tabs are tagged daily tabs', async () => {
    getExistingTabTitlesInRange.mockResolvedValue([
      'Nov 15, 2026 - eng-12343',
      'Nov 16, 2026 - eng-12343_153045',
      'Dec 1, 2026',
    ]);
    expect(await isSummaryRequired({ csv: false })).toBe(false);
  });

  it('is required when there are normal daily tabs next to tagged ones', async () => {
    getExistingTabTitlesInRange.mockResolvedValue([
      'Nov 15, 2026 - eng-12343',
      'Nov 16, 2026',
    ]);
    expect(await isSummaryRequired({ csv: false })).toBe(true);
  });

  it('ignores daily tabs from the same month of another year', async () => {
    getExistingTabTitlesInRange.mockResolvedValue(['Nov 15, 2025']);
    expect(await isSummaryRequired({ csv: false })).toBe(false);
  });

  it('is never required for CSV runs', async () => {
    getExistingTabTitlesInRange.mockResolvedValue(['Nov 15, 2026']);
    expect(await isSummaryRequired({ csv: true })).toBe(false);
    expect(getExistingTabTitlesInRange).not.toHaveBeenCalled();
  });

  it('with duplicate: an existing summary does not block a copy when daily tabs exist', async () => {
    getExistingTabTitlesInRange.mockResolvedValue([
      'Nov 15, 2026',
      'Monthly summary Nov 2026',
      'Monthly summary Nov 2026-2',
    ]);
    expect(await isSummaryRequired({ csv: false, duplicate: true })).toBe(true);
  });

  it('with duplicate: still not required when there are no daily tabs to summarise', async () => {
    getExistingTabTitlesInRange.mockResolvedValue(['Monthly summary Nov 2026-2']);
    expect(await isSummaryRequired({ csv: false, duplicate: true })).toBe(false);
  });

  it('returns false and logs when the tab list cannot be read', async () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    getExistingTabTitlesInRange.mockRejectedValue(new Error('boom'));
    expect(await isSummaryRequired({ csv: false })).toBe(false);
    expect(errorSpy).toHaveBeenCalledWith(
      'Error in isSummaryRequired:',
      expect.any(Error)
    );
    errorSpy.mockRestore();
  });

  it('uses last year for a December summary in January', async () => {
    setNow(JAN_10_2027);
    getExistingTabTitlesInRange.mockResolvedValue(['Dec 20, 2026']);
    expect(await isSummaryRequired({ csv: false })).toBe(true);

    getExistingTabTitlesInRange.mockResolvedValue([
      'Dec 20, 2026',
      'Monthly summary Dec 2026-2',
    ]);
    expect(await isSummaryRequired({ csv: false })).toBe(false);
  });
});

describe('isWeeklySummaryRequired: existing weekly tabs', () => {
  const weeklyTitle = 'Weekly Summary Monday Dec 7-13 2026';

  beforeEach(() => {
    getExistingTabTitlesInRange.mockReset();
    setNow(DEC_13_2026);
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('is required at the end of the week when no weekly summary exists', async () => {
    getExistingTabTitlesInRange.mockResolvedValue(['Dec 8, 2026']);
    expect(await isWeeklySummaryRequired({ csv: false })).toBe(true);
  });

  it('is not required when the exact weekly summary exists', async () => {
    getExistingTabTitlesInRange.mockResolvedValue(['Dec 8, 2026', weeklyTitle]);
    expect(await isWeeklySummaryRequired({ csv: false })).toBe(false);
  });

  it('is not required when a "-2" or "_HHmmss" copy of the weekly summary exists', async () => {
    getExistingTabTitlesInRange.mockResolvedValue([`${weeklyTitle}-2`]);
    expect(await isWeeklySummaryRequired({ csv: false })).toBe(false);
    getExistingTabTitlesInRange.mockResolvedValue([`${weeklyTitle}_153045`]);
    expect(await isWeeklySummaryRequired({ csv: false })).toBe(false);
  });

  it('with duplicate: an existing weekly summary does not block a copy at the end of the week', async () => {
    getExistingTabTitlesInRange.mockResolvedValue(['Dec 8, 2026', weeklyTitle]);
    expect(await isWeeklySummaryRequired({ csv: false, duplicate: true })).toBe(
      true
    );
  });

  it('with duplicate: still not required in the middle of the week', async () => {
    setNow(DEC_10_2026);
    getExistingTabTitlesInRange.mockResolvedValue(['Dec 8, 2026', weeklyTitle]);
    expect(await isWeeklySummaryRequired({ csv: false, duplicate: true })).toBe(
      false
    );
  });
});

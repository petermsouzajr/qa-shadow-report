import { jest } from '@jest/globals';

const titles = [];
jest.unstable_mockModule('../google/sheetDataMethods/getSheetInfo.js', () => ({
  getExistingTabTitlesInRange: jest.fn(async () => [...titles]),
}));
const actualDates = await import('./dateFormatting.js');
jest.unstable_mockModule('./dateFormatting.js', () => ({
  ...actualDates,
  getTodaysFormattedDate: () => 'Aug 20, 2026',
}));

const { doesTodaysReportExist } = await import('./dailyReportRequired.js');

describe('doesTodaysReportExist with --tag', () => {
  beforeEach(() => {
    titles.length = 0;
  });

  it('without a tag, only the plain daily tab counts', async () => {
    titles.push('Aug 20, 2026 - eng-12343');
    expect(await doesTodaysReportExist()).toBe(false);
    titles.push('Aug 20, 2026');
    expect(await doesTodaysReportExist()).toBe(true);
  });

  it('with a tag, only that tagged tab counts', async () => {
    titles.push('Aug 20, 2026');
    expect(await doesTodaysReportExist({ tag: 'eng-12343' })).toBe(false);
    titles.push('Aug 20, 2026 - eng-99999');
    expect(await doesTodaysReportExist({ tag: 'eng-12343' })).toBe(false);
    titles.push('Aug 20, 2026 - eng-12343');
    expect(await doesTodaysReportExist({ tag: 'eng-12343' })).toBe(true);
  });

  it('ignores case, because Google Sheets does not allow tab names that differ only by case', async () => {
    titles.push('Aug 20, 2026 - ENG-12343');
    expect(await doesTodaysReportExist({ tag: 'eng-12343' })).toBe(true);
  });

  it('a duplicate (timestamped) tagged tab alone does not count as the tagged tab', async () => {
    titles.push('Aug 20, 2026 - eng-12343_153045');
    expect(await doesTodaysReportExist({ tag: 'eng-12343' })).toBe(false);
  });

  it('only matches today, not another day with the same tag', async () => {
    titles.push('Aug 19, 2026 - eng-12343');
    expect(await doesTodaysReportExist({ tag: 'eng-12343' })).toBe(false);
  });
});

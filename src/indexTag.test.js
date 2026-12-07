import { jest } from '@jest/globals';

// ESM-safe mocks (jest.mock does not hoist for native ESM).
const handleDailyReport = jest.fn(async () => {});
const handleSummary = jest.fn(async () => {});
const handleWeeklySummary = jest.fn(async () => {});
const doesTodaysReportExist = jest.fn(async () => false);
const isSummaryRequired = jest.fn(async () => true);
const isWeeklySummaryRequired = jest.fn(async () => true);

jest.unstable_mockModule('./sharedMethods/dailyReportHandler.js', () => ({
  handleDailyReport,
}));
jest.unstable_mockModule('./sharedMethods/summaryHandler.js', () => ({
  handleSummary,
  handleWeeklySummary,
}));
jest.unstable_mockModule('./sharedMethods/dailyReportRequired.js', () => ({
  doesTodaysReportExist,
}));
jest.unstable_mockModule('./sharedMethods/summaryRequired.js', () => ({
  isSummaryRequired,
  isWeeklySummaryRequired,
}));
const actualConstants = await import('../constants.js');
jest.unstable_mockModule('../constants.js', () => ({
  ...actualConstants,
  WEEKLY_SUMMARY_ENABLED: () => true,
}));
const actualDates = await import('./sharedMethods/dateFormatting.js');
jest.unstable_mockModule('./sharedMethods/dateFormatting.js', () => ({
  ...actualDates,
  getTodaysFormattedDate: () => 'Aug 20, 2026',
}));

const { main } = await import('./index.js');

describe('main with --tag', () => {
  let exitSpy;
  let infoSpy;
  let errorSpy;
  const printed = () => infoSpy.mock.calls.flat().join('\n');

  beforeEach(() => {
    jest.clearAllMocks();
    exitSpy = jest.spyOn(process, 'exit').mockImplementation(() => {});
    infoSpy = jest.spyOn(console, 'info').mockImplementation(() => {});
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    doesTodaysReportExist.mockResolvedValue(false);
    isSummaryRequired.mockResolvedValue(true);
    isWeeklySummaryRequired.mockResolvedValue(true);
  });
  afterEach(() => {
    exitSpy.mockRestore();
    infoSpy.mockRestore();
    errorSpy.mockRestore();
  });

  it('creates the tagged daily report and passes the tag along', async () => {
    await main({ duplicate: false, playwright: true, tag: 'eng-12343' });
    expect(doesTodaysReportExist).toHaveBeenCalledWith({ tag: 'eng-12343' });
    expect(handleDailyReport).toHaveBeenCalledTimes(1);
    expect(handleDailyReport.mock.calls[0][0]).toMatchObject({
      tag: 'eng-12343',
      playwright: true,
    });
    expect(exitSpy).not.toHaveBeenCalled();
  });

  it('skips the monthly and weekly summaries, and does not even check for them', async () => {
    await main({ duplicate: false, cypress: true, tag: 'eng-12343' });
    expect(isSummaryRequired).not.toHaveBeenCalled();
    expect(isWeeklySummaryRequired).not.toHaveBeenCalled();
    expect(handleSummary).not.toHaveBeenCalled();
    expect(handleWeeklySummary).not.toHaveBeenCalled();
    expect(printed()).toMatch(/Tagged run \(eng-12343\).*summaries are skipped/);
  });

  it('still runs the summaries for a normal run, and calls the daily steps as before', async () => {
    await main({ duplicate: false, cypress: true });
    expect(handleSummary).toHaveBeenCalledTimes(1);
    expect(handleWeeklySummary).toHaveBeenCalledTimes(1);
    expect(doesTodaysReportExist).toHaveBeenCalledWith();
    expect(handleDailyReport.mock.calls[0][0]).not.toHaveProperty('tag');
  });

  it('prints the "already exists, use --duplicate" notice for an existing tagged tab', async () => {
    doesTodaysReportExist.mockResolvedValue(true);
    await main({ duplicate: false, playwright: true, tag: 'eng-12343' });
    expect(handleDailyReport).not.toHaveBeenCalled();
    expect(printed()).toContain('"Aug 20, 2026 - eng-12343" already exists');
    expect(printed()).toContain('--duplicate');
    expect(exitSpy).not.toHaveBeenCalled();
  });

  it('with --duplicate creates the tagged report even if the tagged tab exists', async () => {
    doesTodaysReportExist.mockResolvedValue(true);
    await main({ duplicate: true, playwright: true, tag: 'eng-12343' });
    expect(handleDailyReport).toHaveBeenCalledTimes(1);
    expect(handleDailyReport.mock.calls[0][0]).toMatchObject({
      duplicate: true,
      tag: 'eng-12343',
    });
  });

  it('exits 1 when the tagged daily report fails', async () => {
    handleDailyReport.mockRejectedValueOnce(new Error('sheet down'));
    await main({ duplicate: false, playwright: true, tag: 'eng-12343' });
    expect(exitSpy).toHaveBeenCalledWith(1);
  });

  it('passes the tag to the CSV report and does nothing else', async () => {
    await main({ csv: true, duplicate: false, cypress: true, tag: 'eng-12343' });
    expect(handleDailyReport).toHaveBeenCalledTimes(1);
    expect(handleDailyReport.mock.calls[0][0]).toMatchObject({
      csv: true,
      tag: 'eng-12343',
    });
    expect(doesTodaysReportExist).not.toHaveBeenCalled();
  });
});

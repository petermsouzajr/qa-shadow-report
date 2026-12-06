import { jest } from '@jest/globals';

// ESM-safe mocks (jest.mock does not hoist for native ESM), so these tests really run.
const handleDailyReport = jest.fn(async () => {});
const handleSummary = jest.fn(async () => {});
const handleWeeklySummary = jest.fn(async () => {});
const doesTodaysReportExist = jest.fn(async () => false);
const isSummaryRequired = jest.fn(async () => false);
const isWeeklySummaryRequired = jest.fn(async () => false);
const weeklyEnabled = jest.fn(() => false);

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
  WEEKLY_SUMMARY_ENABLED: weeklyEnabled,
}));

const { main } = await import('./index.js');

describe('main: a failed summary does not stop the daily report', () => {
  let exitSpy;
  let errorSpy;
  let warnSpy;
  let infoSpy;

  beforeEach(() => {
    jest.clearAllMocks();
    exitSpy = jest.spyOn(process, 'exit').mockImplementation(() => {});
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    infoSpy = jest.spyOn(console, 'info').mockImplementation(() => {});
    handleDailyReport.mockResolvedValue(undefined);
    handleSummary.mockResolvedValue(undefined);
    handleWeeklySummary.mockResolvedValue(undefined);
    doesTodaysReportExist.mockResolvedValue(false);
    isSummaryRequired.mockResolvedValue(true);
    isWeeklySummaryRequired.mockResolvedValue(true);
    weeklyEnabled.mockReturnValue(true);
  });
  afterEach(() => {
    exitSpy.mockRestore();
    errorSpy.mockRestore();
    warnSpy.mockRestore();
    infoSpy.mockRestore();
  });

  it('still uploads the daily report when the monthly summary throws, then exits 1', async () => {
    handleSummary.mockRejectedValue(new Error('monthly summary failed'));
    await main({ csv: false, duplicate: false, playwright: true });

    expect(handleSummary).toHaveBeenCalledTimes(1);
    expect(handleDailyReport).toHaveBeenCalledTimes(1);
    expect(errorSpy).toHaveBeenCalledWith(
      'Monthly summary failed:',
      'monthly summary failed'
    );
    expect(exitSpy).toHaveBeenCalledWith(1);
  });

  it('runs the daily report in the right order: monthly, daily, weekly', async () => {
    const order = [];
    handleSummary.mockImplementation(async () => order.push('monthly'));
    handleDailyReport.mockImplementation(async () => order.push('daily'));
    handleWeeklySummary.mockImplementation(async () => order.push('weekly'));
    await main({ csv: false, duplicate: false, playwright: true });

    expect(order).toEqual(['monthly', 'daily', 'weekly']);
    expect(exitSpy).not.toHaveBeenCalled();
  });

  it('still uploads the daily report when the summary check itself throws', async () => {
    isSummaryRequired.mockRejectedValue(new Error('sheet unreachable'));
    await main({ csv: false, duplicate: false, playwright: true });

    expect(handleSummary).not.toHaveBeenCalled();
    expect(handleDailyReport).toHaveBeenCalledTimes(1);
    expect(exitSpy).toHaveBeenCalledWith(1);
  });

  it('exits 1 after a weekly summary failure, and the daily report has already run', async () => {
    handleWeeklySummary.mockRejectedValue(new Error('weekly failed'));
    await main({ csv: false, duplicate: false, playwright: true });

    expect(handleDailyReport).toHaveBeenCalledTimes(1);
    expect(errorSpy).toHaveBeenCalledWith('Weekly summary failed:', 'weekly failed');
    expect(exitSpy).toHaveBeenCalledWith(1);
  });

  it('skips the weekly summary, and exits 1, when the daily report fails', async () => {
    handleDailyReport.mockRejectedValue(new Error('daily failed'));
    await main({ csv: false, duplicate: false, playwright: true });

    expect(handleWeeklySummary).not.toHaveBeenCalled();
    expect(errorSpy).toHaveBeenCalledWith('Error occurred:', 'daily failed');
    expect(exitSpy).toHaveBeenCalledWith(1);
  });

  it('exits once, with 1, when several steps fail', async () => {
    handleSummary.mockRejectedValue(new Error('a'));
    handleDailyReport.mockRejectedValue(new Error('b'));
    await main({ csv: false, duplicate: false, playwright: true });

    expect(exitSpy).toHaveBeenCalledTimes(1);
    expect(exitSpy).toHaveBeenCalledWith(1);
  });

  it('does not exit when every step succeeds', async () => {
    await main({ csv: false, duplicate: false, playwright: true });

    expect(handleSummary).toHaveBeenCalledTimes(1);
    expect(handleDailyReport).toHaveBeenCalledTimes(1);
    expect(handleWeeklySummary).toHaveBeenCalledTimes(1);
    expect(exitSpy).not.toHaveBeenCalled();
  });

  it('does not run the weekly summary when weekly summaries are disabled', async () => {
    weeklyEnabled.mockReturnValue(false);
    await main({ csv: false, duplicate: false, playwright: true });

    expect(handleWeeklySummary).not.toHaveBeenCalled();
    expect(exitSpy).not.toHaveBeenCalled();
  });

  it('passes --duplicate to the summary checks so an existing summary does not block a copy', async () => {
    await main({ csv: false, duplicate: true, playwright: true });

    expect(isSummaryRequired).toHaveBeenCalledWith({ csv: false, duplicate: true });
    expect(isWeeklySummaryRequired).toHaveBeenCalledWith({
      csv: false,
      duplicate: true,
    });
    expect(handleSummary).toHaveBeenCalledWith(
      expect.objectContaining({ duplicate: true })
    );
  });

  it('with --duplicate, still runs the daily report when one already exists for today', async () => {
    doesTodaysReportExist.mockResolvedValue(true);
    await main({ csv: false, duplicate: true, playwright: true });

    expect(handleDailyReport).toHaveBeenCalledTimes(1);
  });

  it('does not run a summary the check says is not required', async () => {
    isSummaryRequired.mockResolvedValue(false);
    isWeeklySummaryRequired.mockResolvedValue(false);
    await main({ csv: false, duplicate: false, playwright: true });

    expect(handleSummary).not.toHaveBeenCalled();
    expect(handleWeeklySummary).not.toHaveBeenCalled();
    expect(handleDailyReport).toHaveBeenCalledTimes(1);
  });
});

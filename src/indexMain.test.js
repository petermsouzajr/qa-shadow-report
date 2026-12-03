import { jest } from '@jest/globals';

// ESM-safe mocks (jest.mock does not hoist for native ESM), so these tests really run.
const handleDailyReport = jest.fn(async () => {});
const doesTodaysReportExist = jest.fn(async () => false);

jest.unstable_mockModule('./sharedMethods/dailyReportHandler.js', () => ({
  handleDailyReport,
}));
jest.unstable_mockModule('./sharedMethods/summaryHandler.js', () => ({
  handleSummary: jest.fn(),
  handleWeeklySummary: jest.fn(),
}));
jest.unstable_mockModule('./sharedMethods/dailyReportRequired.js', () => ({
  doesTodaysReportExist,
}));
jest.unstable_mockModule('./sharedMethods/summaryRequired.js', () => ({
  isSummaryRequired: jest.fn(async () => false),
  isWeeklySummaryRequired: jest.fn(async () => false),
}));
const actualConstants = await import('../constants.js');
jest.unstable_mockModule('../constants.js', () => ({
  ...actualConstants,
  WEEKLY_SUMMARY_ENABLED: () => false,
}));

const { main } = await import('./index.js');

describe('main: skip notice and exit codes', () => {
  let exitSpy;
  let infoSpy;
  let errorSpy;

  beforeEach(() => {
    jest.clearAllMocks();
    exitSpy = jest.spyOn(process, 'exit').mockImplementation(() => {});
    infoSpy = jest.spyOn(console, 'info').mockImplementation(() => {});
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    doesTodaysReportExist.mockResolvedValue(false);
    handleDailyReport.mockResolvedValue(undefined);
  });
  afterEach(() => {
    exitSpy.mockRestore();
    infoSpy.mockRestore();
    errorSpy.mockRestore();
  });

  it("prints a notice that mentions --duplicate when today's report already exists", async () => {
    doesTodaysReportExist.mockResolvedValue(true);
    await main({ duplicate: false, playwright: true });
    expect(handleDailyReport).not.toHaveBeenCalled();
    const printed = infoSpy.mock.calls.flat().join('\n');
    expect(printed).toMatch(/report already exists/);
    expect(printed).toContain('--duplicate');
    expect(exitSpy).not.toHaveBeenCalled();
  });

  it('does not print the notice when the report is created', async () => {
    await main({ duplicate: false, playwright: true });
    expect(handleDailyReport).toHaveBeenCalledTimes(1);
    expect(infoSpy.mock.calls.flat().join('\n')).not.toMatch(/already exists/);
    expect(exitSpy).not.toHaveBeenCalled();
  });

  it('exits 1 when a Sheets-mode run fails', async () => {
    handleDailyReport.mockRejectedValue(new Error('sheet failed'));
    await main({ csv: false, playwright: true });
    expect(errorSpy).toHaveBeenCalledWith('Error occurred:', 'sheet failed');
    expect(exitSpy).toHaveBeenCalledWith(1);
  });

  it('still exits 1 when a CSV-mode run fails', async () => {
    handleDailyReport.mockRejectedValue(new Error('csv failed'));
    await main({ csv: true, playwright: true });
    expect(exitSpy).toHaveBeenCalledWith(1);
  });

  it('does not exit when the run succeeds', async () => {
    await main({ csv: true, playwright: true });
    expect(exitSpy).not.toHaveBeenCalled();
  });
});

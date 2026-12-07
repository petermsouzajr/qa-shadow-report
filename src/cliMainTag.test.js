import { jest } from '@jest/globals';

const originalArgv = process.argv;
const originalCI = process.env.CI;

const throwProcessExit = (code) => {
  throw new Error(`process.exit:${code}`);
};

const loadCli = async (args) => {
  jest.resetModules();
  process.argv = ['node', 'cli.js', ...args];
  delete process.env.CI;
  const exit = jest.spyOn(process, 'exit').mockImplementation(throwProcessExit);
  const daily = jest.fn().mockResolvedValue(undefined);
  const monthly = jest.fn().mockResolvedValue(undefined);
  const weekly = jest.fn().mockResolvedValue(undefined);
  const main = jest.fn().mockResolvedValue(undefined);

  jest.unstable_mockModule('../scripts/configuredStatus.js', () => ({
    isProjectConfigured: jest.fn(() => true),
  }));
  jest.unstable_mockModule('./index.js', () => ({ main }));
  jest.unstable_mockModule('./sharedMethods/dailyReportHandler.js', () => ({
    handleDailyReport: daily,
  }));
  jest.unstable_mockModule('./sharedMethods/summaryHandler.js', () => ({
    handleSummary: monthly,
    handleWeeklySummary: weekly,
  }));
  jest.unstable_mockModule('../constants.js', () => ({
    GOOGLE_KEYFILE_PATH: jest.fn(() => 'key.json'),
    GOOGLE_SHEET_ID: jest.fn(() => 'sheet-id'),
  }));
  jest.unstable_mockModule('child_process', () => ({ spawn: jest.fn() }));

  const { run } = await import('./cliMain.js');
  try {
    await run();
  } catch (error) {
    if (!String(error?.message).startsWith('process.exit:')) throw error;
  }
  return { exit, daily, monthly, weekly, main };
};

describe('cliMain --tag', () => {
  let infoSpy;
  let errorSpy;
  beforeEach(() => {
    infoSpy = jest.spyOn(console, 'info').mockImplementation(() => {});
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => {
    process.argv = originalArgv;
    if (originalCI === undefined) delete process.env.CI;
    else process.env.CI = originalCI;
    jest.restoreAllMocks();
  });

  it.each([
    ['playwright', { playwright: true }],
    ['pw', { playwright: true }],
    ['cypress', { cypress: true }],
    ['cy', { cypress: true }],
    ['maestro', { maestro: true }],
    ['ms', { maestro: true }],
  ])('"%s --tag eng-12343" runs main with the tag', async (framework, flags) => {
    const { main, exit } = await loadCli([framework, '--tag', 'eng-12343']);
    expect(exit).not.toHaveBeenCalled();
    expect(main).toHaveBeenCalledWith(
      expect.objectContaining({ ...flags, tag: 'eng-12343', duplicate: false })
    );
  });

  it('accepts --tag=value', async () => {
    const { main } = await loadCli(['playwright', '--tag=eng-12343']);
    expect(main).toHaveBeenCalledWith(
      expect.objectContaining({ tag: 'eng-12343' })
    );
  });

  it('passes the tag to the todays-report command', async () => {
    const { daily, main } = await loadCli([
      'maestro',
      'todays-report',
      '--tag',
      'eng-12343',
      '--duplicate',
    ]);
    expect(main).not.toHaveBeenCalled();
    expect(daily).toHaveBeenCalledWith(
      expect.objectContaining({
        maestro: true,
        tag: 'eng-12343',
        duplicate: true,
      })
    );
  });

  it('passes the tag with --csv', async () => {
    const { main } = await loadCli(['cypress', '--csv', '--tag', 'eng-1']);
    expect(main).toHaveBeenCalledWith(
      expect.objectContaining({ csv: true, tag: 'eng-1' })
    );
  });

  it('does not add a tag key to a normal run', async () => {
    const { main } = await loadCli(['playwright']);
    expect(main.mock.calls[0][0]).not.toHaveProperty('tag');
  });

  it('does not read the tag value as a framework or command', async () => {
    const { main, exit } = await loadCli(['cypress', '--tag', 'pw']);
    expect(exit).not.toHaveBeenCalled();
    expect(main).toHaveBeenCalledWith(
      expect.objectContaining({ cypress: true, playwright: false, tag: 'pw' })
    );
    const second = await loadCli(['cypress', '--tag', 'todays-report']);
    expect(second.daily).not.toHaveBeenCalled();
    expect(second.main).toHaveBeenCalled();
  });

  it('tells the user when the tag was cleaned', async () => {
    const { main } = await loadCli(['playwright', '--tag', 'eng 123!']);
    expect(main).toHaveBeenCalledWith(expect.objectContaining({ tag: 'eng123' }));
    expect(infoSpy.mock.calls.flat().join(' ')).toMatch(/cleaned to "eng123"/);
  });

  it.each([
    [['playwright', '--tag']],
    [['playwright', '--tag', '--duplicate']],
    [['playwright', '--tag=']],
    [['playwright', '--tag', '!!!']],
  ])('%j exits 1 with a clear error and runs nothing', async (args) => {
    const { exit, main, daily } = await loadCli(args);
    expect(exit).toHaveBeenCalledWith(1);
    expect(main).not.toHaveBeenCalled();
    expect(daily).not.toHaveBeenCalled();
    expect(errorSpy.mock.calls.flat().join(' ')).toMatch(/Error: .*--tag/);
  });

  it.each(['monthly-summary', 'weekly-summary'])(
    'rejects --tag with %s (exit 1)',
    async (command) => {
      const { exit, monthly, weekly } = await loadCli([
        'playwright',
        command,
        '--tag',
        'eng-1',
      ]);
      expect(exit).toHaveBeenCalledWith(1);
      expect(monthly).not.toHaveBeenCalled();
      expect(weekly).not.toHaveBeenCalled();
      expect(errorSpy.mock.calls.flat().join(' ')).toMatch(/only applies to the daily report/);
    }
  );
});

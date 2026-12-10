import { jest } from '@jest/globals';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { transformMaestroToFriendlyFormat } from './convertMaestro.js';
import { buildDailyPayload } from '../dailyReportMethods/reportGeneration/buildDailyPayload.js';
import { calculateDailySummaryMetrics } from './csvHandler.js';
import { handleDailyReport } from './dailyReportHandler.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Synthetic run for a made-up app, modeled on real Maestro 2.12 output (see its README).
const ROOT = path.resolve(__dirname, '../../__tests__/fixtures/maestro-dummy-run');
const REPORT = path.join(ROOT, 'maestro-results/report.xml');
const OUTPUT_DIR = path.join(ROOT, 'maestro-results');

// [area, spec, test name, category, team, state, case ID, error, speed]. Type is always "mobile".
// Rows stay in the order the steps ran inside each flow.
const OPTIONAL_FAILED = 'optional check failed (non-blocking)';
const EXPECTED_ROWS = [
  ['appointments', 'book-visit', 'book a video visit shows available providers', 'smoke', 'Appointments', 'passed', 'C5101', '', "'0:0:612"],
  ['appointments', 'book-visit', 'book a video visit shows open time slots', 'smoke', 'Appointments', 'passed', 'C5102', '', "'0:0:455"],
  ['appointments', 'book-visit', 'book a video visit confirms the visit', 'smoke', 'Appointments', 'passed', 'C5103', '', "'0:0:821"],
  ['appointments', 'book-visit', 'book a video visit offers to add the visit to the calendar', 'regression', 'Appointments', 'passed', 'C5104', '', "'0:0:402"],
  ['appointments', 'cancel-visit', 'cancel a booked visit lists the upcoming visit', 'regression', 'Appointments', 'passed', 'C5201', '', "'0:0:533"],
  ['appointments', 'cancel-visit', 'cancel a booked visit dismisses the reschedule prompt when shown', 'regression', 'Appointments', 'skipped', 'C5202', '', "'0:0:0"],
  ['appointments', 'cancel-visit', 'cancel a booked visit confirms the cancellation', 'smoke', 'Appointments', 'passed', 'C5203', '', "'0:0:702"],
  ['medications', 'add-medication', 'add a medication finds the medication by name', 'smoke', 'Medications', 'passed', 'C4101', '', "'0:0:744"],
  ['medications', 'add-medication', 'add a medication shows dosage options', 'smoke', 'Medications', 'passed', 'C4102', '', "'0:0:391"],
  ['medications', 'add-medication', 'add a medication shows an interaction hint', 'regression', 'Medications', 'failed', 'C4103', OPTIONAL_FAILED, "'0:17:663"],
  ['medications', 'add-medication', 'add a medication lists the new medication', 'smoke', 'Medications', 'passed', 'C4104', '', "'0:0:517"],
  ['medications', 'add-medication', 'add a medication sets a default reminder', 'regression', 'Medications', 'passed', 'C4105', '', "'0:0:366"],
  ['medications', 'refill-request', 'request a refill shows the active prescription', 'smoke', 'Medications', 'passed', 'C4201', '', "'0:0:588"],
  ['medications', 'refill-request', 'request a refill confirms the refill request', 'smoke', 'Medications', 'failed', 'C4202', 'Assertion is false: "Refill requested" is visible', "'0:18:204"],
  ['medications', 'refill-request', 'request a refill shows the pickup pharmacy', 'regression', 'Medications', 'not run', 'C4203', 'blocked by C4202', "'0:0:0"],
  ['medications', 'refill-request', 'request a refill shows the ready time', 'regression', 'Medications', 'not run', 'C4204', 'blocked by C4202', "'0:0:0"],
  ['onboarding', 'login', 'log in with a saved account launches a clean app', 'smoke', 'Onboarding', 'passed', 'C3010', '', "'0:3:560"],
  ['onboarding', 'login', 'log in with a saved account greets the returning user', 'smoke', 'Onboarding', 'passed', 'C3011', '', "'0:0:940"],
  ['onboarding', 'login', 'log in with a saved account offers biometric login', 'regression', 'Onboarding', 'passed', 'C3012', '', "'0:0:377"],
  ['onboarding', 'sign-up', 'sign up with email shows the sign up form', 'smoke', 'Onboarding', 'passed', 'C3101', '', "'0:0:702"],
  ['onboarding', 'sign-up', 'sign up with email shows password strength', 'regression', 'Onboarding', 'passed', 'C3102', '', "'0:0:412"],
  ['onboarding', 'sign-up', 'unlabeled step failed in sign up with email', '', 'Onboarding', 'failed', '', 'Element not found: Id matching regex: continue_button', "'0:17:481"],
  ['onboarding', 'sign-up', 'sign up with email asks to verify the email', 'smoke', 'Onboarding', 'not run', 'C3103', 'blocked by unlabeled step', "'0:0:0"],
  ['onboarding', 'sign-up', 'sign up with email offers to resend the code', 'regression', 'Onboarding', 'not run', 'C3104', 'blocked by unlabeled step', "'0:0:0"],
  ['profile', 'edit-profile', 'edit profile details', 'smoke', 'Profile', 'passed', 'C6100', '', "'0:9:671"],
  ['profile', 'notification-settings', 'change notification settings shows the push notification toggle', 'smoke', 'Profile', 'passed', 'C6201', '', "'0:0:509"],
  ['profile', 'notification-settings', 'change notification settings turns on medication reminders', 'regression', 'Profile', 'passed', 'C6202', '', "'0:1:960"],
  ['profile', 'notification-settings', 'change notification settings accepts the system permission prompt', 'regression', 'Profile', 'failed', 'C6203', 'Element not found: Text matching regex: Allow reminders', "'0:17:722"],
  ['profile', 'notification-settings', 'change notification settings shows reminders enabled', 'smoke', 'Profile', 'not run', 'C6204', 'blocked by C6203', "'0:0:0"],
].map(([area, spec, name, category, team, state, caseId, error, speed]) => [
  area, spec, name, 'mobile', category, team, '', '', state, caseId, error, speed,
]);

const countBy = (rows, index, value) => rows.filter((r) => r[index] === value).length;

describe('Oog Health dummy Maestro run (synthetic, modeled on Maestro 2.12)', () => {
  let previousConfig;
  let infoSpy;
  let warnSpy;

  const config = (extra = {}) => ({
    teamNames: ['Onboarding', 'Medications', 'Appointments', 'Profile'],
    testTypes: ['mobile'],
    testCategories: ['smoke', 'regression'],
    maestroReport: REPORT,
    maestroOutputDir: OUTPUT_DIR,
    ...extra,
  });

  beforeAll(() => {
    previousConfig = globalThis.shadowConfigDetails;
    globalThis.shadowConfigDetails = config();
  });
  afterAll(() => {
    globalThis.shadowConfigDetails = previousConfig;
  });
  beforeEach(() => {
    infoSpy = jest.spyOn(console, 'info').mockImplementation(() => {});
    warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => {
    infoSpy.mockRestore();
    warnSpy.mockRestore();
  });

  const build = async () => {
    const testPayload = transformMaestroToFriendlyFormat({
      reportPath: REPORT,
      outputDir: OUTPUT_DIR,
      flowsDir: null,
      projectRoot: ROOT,
    });
    return { testPayload, ...(await buildDailyPayload(testPayload, false, { keepTestOrder: true })) };
  };

  it('reads all 8 flows with no warnings (every flow file and step log is found)', async () => {
    const { testPayload } = await build();
    expect(testPayload.map((flow) => flow.title)).toEqual([
      'book a video visit',
      'cancel a booked visit',
      'add a medication',
      'request a refill',
      'log in with a saved account',
      'sign up with email',
      'edit profile details',
      'change notification settings',
    ]);
    expect(testPayload.map((flow) => flow.file)).toContain(
      'maestro/mobile/onboarding/sign-up.yaml'
    );
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it('produces exactly the expected 29 rows, in step order inside each flow', async () => {
    const { bodyPayload } = await build();
    expect(bodyPayload).toEqual(EXPECTED_ROWS);
  });

  it('gets team, category, type, area, spec and case ID right for every kind of row', async () => {
    const { bodyPayload } = await build();
    const byTitle = Object.fromEntries(bodyPayload.map((row) => [row[2], row]));
    // Flow with `properties:` and `tags:` but no labels: one row.
    expect(byTitle['edit profile details'].slice(0, 6)).toEqual([
      'profile', 'edit-profile', 'edit profile details', 'mobile', 'smoke', 'Profile',
    ]);
    expect(byTitle['edit profile details'][9]).toBe('C6100');
    // Labeled runFlow gets a row; the label inside the subflow (C9001, C9002) does not.
    expect(byTitle['log in with a saved account launches a clean app'][9]).toBe('C3010');
    expect(bodyPayload.some((row) => ['C9001', 'C9002'].includes(row[9]))).toBe(false);
    // Unlabeled failing step keeps the flow's team and has no case ID.
    expect(byTitle['unlabeled step failed in sign up with email'][5]).toBe('Onboarding');
    expect(byTitle['unlabeled step failed in sign up with email'][9]).toBe('');
    // Areas come from the folder, specs from the file name.
    expect(new Set(bodyPayload.map((row) => row[0]))).toEqual(
      new Set(['appointments', 'medications', 'onboarding', 'profile'])
    );
  });

  it('keeps blocked rows after the failure that caused them', async () => {
    const { bodyPayload } = await build();
    const order = (spec) => bodyPayload.filter((row) => row[1] === spec).map((row) => row[8]);
    expect(order('refill-request')).toEqual(['passed', 'failed', 'not run', 'not run']);
    expect(order('sign-up')).toEqual(['passed', 'passed', 'failed', 'not run', 'not run']);
    expect(order('notification-settings')).toEqual(['passed', 'passed', 'failed', 'not run']);
    expect(order('cancel-visit')).toEqual(['passed', 'skipped', 'passed']);
  });

  it('counts passed, failed, not run, skipped and total correctly', async () => {
    const { bodyPayload, headerPayload } = await build();
    expect(bodyPayload).toHaveLength(29);
    expect(countBy(bodyPayload, 8, 'passed')).toBe(19);
    expect(countBy(bodyPayload, 8, 'failed')).toBe(4);
    expect(countBy(bodyPayload, 8, 'not run')).toBe(5);
    expect(countBy(bodyPayload, 8, 'skipped')).toBe(1);
    expect(19 + 4 + 5 + 1).toBe(29);

    const summary = calculateDailySummaryMetrics(bodyPayload);
    expect(summary.map((row) => [row[7], row[8]]).filter(([k]) => k)).toEqual([
      ['# passed tests', '19 (66%)'],
      ['# failed tests', '4 (14%)'],
      ['# not run tests', '5 (17%)'],
      ['# skipped/pending tests', '1 (3%)'],
      ['# total tests', '29'],
    ]);

    // The Sheet header gets the "# not run tests" metric because this run has not run rows.
    expect(headerPayload.map((row) => row[7]).filter(Boolean)).toEqual([
      '# passed tests',
      '# failed tests',
      '# not run tests',
      '# skipped/pending tests',
      '# total tests',
      'status',
    ]);
  });

  it('breaks counts down by team, category and type and they add up', async () => {
    const { bodyPayload } = await build();
    const summary = calculateDailySummaryMetrics(bodyPayload);
    const cells = summary.flatMap((row) => [[row[0], row[1]], [row[2], row[3]], [row[4], row[5]]]);
    const get = (label) => cells.find(([k]) => k === label)?.[1];

    const teams = { Appointments: 7, Medications: 9, Onboarding: 8, Profile: 5 };
    const teamPassed = { Appointments: 6, Medications: 5, Onboarding: 5, Profile: 3 };
    Object.keys(teams).forEach((team) => {
      expect(countBy(bodyPayload, 5, team)).toBe(teams[team]);
      expect(get(`# ${team} tests passed`)).toBe(
        `${teamPassed[team]} of ${teams[team]} - (${Math.round((teamPassed[team] / teams[team]) * 100)}%)`
      );
    });
    expect(Object.values(teams).reduce((a, b) => a + b, 0)).toBe(29);

    expect(get('# mobile tests passed')).toBe('19 of 29 - (66%)');
    expect(get('# smoke tests passed')).toBe('13 of 16 - (81%)');
    expect(get('# regression tests passed')).toBe('6 of 12 - (50%)');
    // 16 smoke + 12 regression + 1 row with no category (the unlabeled failing step) = 29
    expect(countBy(bodyPayload, 4, 'smoke')).toBe(16);
    expect(countBy(bodyPayload, 4, 'regression')).toBe(12);
    expect(countBy(bodyPayload, 4, '')).toBe(1);
  });

  it('writes the same CSV as the CLI (handleDailyReport with --csv) does', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qasr-oog-csv-'));
    globalThis.shadowConfigDetails = config({ csvDownloadsPath: tmpDir });
    try {
      await handleDailyReport({
        csv: true,
        duplicate: false,
        cypress: false,
        playwright: false,
        maestro: true,
      });
      const files = fs.readdirSync(tmpDir).filter((f) => f.endsWith('.csv'));
      expect(files).toHaveLength(1);
      const csv = fs.readFileSync(path.join(tmpDir, files[0]), 'utf8');
      expect(csv).toBe(fs.readFileSync(path.join(ROOT, 'expected-report.csv'), 'utf8'));
    } finally {
      globalThis.shadowConfigDetails = config();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

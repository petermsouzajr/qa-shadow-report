import { jest } from '@jest/globals';
import path from 'path';
import { fileURLToPath } from 'url';
import { transformMaestroToFriendlyFormat } from './convertMaestro.js';
import { buildDailyPayload } from '../dailyReportMethods/reportGeneration/buildDailyPayload.js';
import { buildMaestroSheetStyles } from './maestroSheetStyles.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../../__tests__/fixtures/maestro-dummy-run');
const SHEET_ID = 99;

describe('buildMaestroSheetStyles', () => {
  let previousConfig;
  let infoSpy;
  let warnSpy;
  let payload;

  beforeAll(async () => {
    previousConfig = globalThis.shadowConfigDetails;
    globalThis.shadowConfigDetails = {
      teamNames: ['Onboarding', 'Medications', 'Appointments', 'Profile'],
      testTypes: ['mobile'],
      testCategories: ['smoke', 'regression'],
    };
    infoSpy = jest.spyOn(console, 'info').mockImplementation(() => {});
    warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
    const tests = transformMaestroToFriendlyFormat({
      reportPath: path.join(ROOT, 'maestro-results/report.xml'),
      outputDir: path.join(ROOT, 'maestro-results'),
      flowsDir: null,
      projectRoot: ROOT,
    });
    payload = await buildDailyPayload(tests, false, { keepTestOrder: true });
  });
  afterAll(() => {
    globalThis.shadowConfigDetails = previousConfig;
    infoSpy.mockRestore();
    warnSpy.mockRestore();
  });

  // Header is 6 rows (5 metric rows + column names), so the 29 report rows are sheet rows 7-35
  // (0-based 6..34). Columns: test name = C (2), state = I (8), error = K (10).
  const requests = () => buildMaestroSheetStyles(SHEET_ID, payload).requests;
  const byType = (type) => requests().filter((r) => r[type]);

  it('widens the test name and error columns', () => {
    const widths = byType('updateDimensionProperties');
    expect(widths).toEqual([
      {
        updateDimensionProperties: {
          range: { sheetId: SHEET_ID, dimension: 'COLUMNS', startIndex: 2, endIndex: 3 },
          properties: { pixelSize: 340 },
          fields: 'pixelSize',
        },
      },
      {
        updateDimensionProperties: {
          range: { sheetId: SHEET_ID, dimension: 'COLUMNS', startIndex: 10, endIndex: 11 },
          properties: { pixelSize: 460 },
          fields: 'pixelSize',
        },
      },
    ]);
  });

  it('greys out the name and error of "not run" rows with text-only formatting', () => {
    const [notRun] = byType('addConditionalFormatRule');
    const { rule } = notRun.addConditionalFormatRule;
    expect(rule.ranges).toEqual([
      { sheetId: SHEET_ID, startRowIndex: 6, endRowIndex: 35, startColumnIndex: 2, endColumnIndex: 3 },
      { sheetId: SHEET_ID, startRowIndex: 6, endRowIndex: 35, startColumnIndex: 10, endColumnIndex: 11 },
    ]);
    expect(rule.booleanRule.condition).toEqual({
      type: 'CUSTOM_FORMULA',
      values: [{ userEnteredValue: '=$I7="not run"' }],
    });
    expect(rule.booleanRule.format).toEqual({
      textFormat: { italic: true, foregroundColor: { red: 0.42, green: 0.42, blue: 0.42 } },
    });
    // Never a background color: the state column colors (green, red, yellow) stay as they are.
    expect(JSON.stringify(requests())).not.toContain('backgroundColor');
  });

  it('marks failed optional checks in the error column', () => {
    const [, optional] = byType('addConditionalFormatRule');
    const { rule } = optional.addConditionalFormatRule;
    expect(rule.ranges).toEqual([
      { sheetId: SHEET_ID, startRowIndex: 6, endRowIndex: 35, startColumnIndex: 10, endColumnIndex: 11 },
    ]);
    expect(rule.booleanRule.condition.values[0].userEnteredValue).toBe(
      '=LEFT($K7,36)="optional check failed (non-blocking)"'
    );
    expect(rule.booleanRule.format.textFormat.italic).toBe(true);
  });

  it('draws a thick line under every flow except the last (7 lines for 8 flows)', () => {
    const borders = byType('updateBorders').map((r) => r.updateBorders);
    // Flows have 4, 3, 5, 4, 3, 5, 1 rows before the last one (4 rows): ends at body rows 3, 6, 11, 15, 18, 23, 24.
    expect(borders.map((b) => b.range.startRowIndex - 6)).toEqual([3, 6, 11, 15, 18, 23, 24]);
    borders.forEach((b) => {
      expect(b.range.endRowIndex - b.range.startRowIndex).toBe(1);
      expect(b.range.startColumnIndex).toBe(0);
      expect(b.range.endColumnIndex).toBe(12);
      expect(Object.keys(b).sort()).toEqual(['bottom', 'range']);
      expect(b.bottom).toEqual({ style: 'SOLID_THICK', color: { red: 0, green: 0, blue: 0 } });
    });
  });

  it('puts each line under the last row of a flow, not inside one', () => {
    const borders = byType('updateBorders').map((r) => r.updateBorders);
    borders.forEach((b) => {
      const bodyIndex = b.range.startRowIndex - 6;
      const here = payload.bodyPayload[bodyIndex];
      const next = payload.bodyPayload[bodyIndex + 1];
      expect([here[0], here[1]]).not.toEqual([next[0], next[1]]);
    });
  });

  it('does nothing when there are no rows or required columns are missing', () => {
    expect(buildMaestroSheetStyles(SHEET_ID, { headerPayload: payload.headerPayload, bodyPayload: [] })).toEqual({ requests: [] });
    const brokenHeader = payload.headerPayload.map((row, i, all) =>
      i === all.length - 1 ? row.map((c) => (c === 'error' ? 'oops' : c)) : row
    );
    expect(buildMaestroSheetStyles(SHEET_ID, { headerPayload: brokenHeader, bodyPayload: payload.bodyPayload })).toEqual({ requests: [] });
  });
});

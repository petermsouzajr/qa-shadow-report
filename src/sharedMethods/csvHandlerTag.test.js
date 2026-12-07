import { jest } from '@jest/globals';
import fs from 'fs';
import os from 'os';
import path from 'path';

/** CSV file names with --tag, written to a real temporary folder. */
let downloads;
const actualConstants = await import('../../constants.js');
jest.unstable_mockModule('../../constants.js', () => ({
  ...actualConstants,
  CSV_DOWNLOADS_PATH: () => downloads,
}));
const actualDates = await import('./dateFormatting.js');
jest.unstable_mockModule('./dateFormatting.js', () => ({
  ...actualDates,
  getTodaysFormattedDate: () => 'Aug 20, 2026',
  getCurrentTime: () => '153045',
}));

const { saveCSV } = await import('./csvHandler.js');

describe('saveCSV with --tag', () => {
  const payload = [['a', 'b'], ['1', '2']];
  let infoSpy;

  beforeEach(() => {
    downloads = fs.mkdtempSync(path.join(os.tmpdir(), 'qasr-csv-'));
    infoSpy = jest.spyOn(console, 'info').mockImplementation(() => {});
  });
  afterEach(() => {
    infoSpy.mockRestore();
    fs.rmSync(downloads, { recursive: true, force: true });
  });

  const files = () => fs.readdirSync(downloads).sort();

  it('keeps the date-only file name without a tag', () => {
    saveCSV(payload, false);
    expect(files()).toEqual(['Aug 20, 2026.csv']);
  });

  it('names the file "<date> - <tag>.csv"', () => {
    saveCSV(payload, false, 'eng-12343');
    expect(files()).toEqual(['Aug 20, 2026 - eng-12343.csv']);
  });

  it('does not overwrite an existing tagged file without --duplicate', () => {
    saveCSV(payload, false, 'eng-12343');
    saveCSV([['changed']], false, 'eng-12343');
    expect(files()).toEqual(['Aug 20, 2026 - eng-12343.csv']);
    expect(
      fs.readFileSync(path.join(downloads, 'Aug 20, 2026 - eng-12343.csv'), 'utf8')
    ).toContain('"a"');
    expect(infoSpy.mock.calls.flat().join(' ')).toMatch(/already exists/);
  });

  it('adds the timestamp for a tagged duplicate', () => {
    saveCSV(payload, false, 'eng-12343');
    saveCSV(payload, true, 'eng-12343');
    expect(files()).toEqual([
      'Aug 20, 2026 - eng-12343.csv',
      'Aug 20, 2026 - eng-12343_153045.csv',
    ]);
  });

  it('a tagged file and the normal daily file do not block each other', () => {
    saveCSV(payload, false, 'eng-12343');
    saveCSV(payload, false);
    expect(files()).toEqual(['Aug 20, 2026 - eng-12343.csv', 'Aug 20, 2026.csv']);
  });
});

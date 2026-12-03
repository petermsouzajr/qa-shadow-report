import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';

/**
 * End to end: run the real CLI from a folder that has shadowReportConfig.mjs and
 * NO package.json (like a Swift/iOS repo), the way npx or a linked install would.
 */
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.resolve(__dirname, '../../cli.js');

describe('CLI config lookup from a folder with no package.json', () => {
  let dir;

  beforeAll(() => {
    dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'qasr-ios-')));
    fs.mkdirSync(path.join(dir, 'results'));
    fs.writeFileSync(
      path.join(dir, 'results', 'report.xml'),
      `<?xml version='1.0' encoding='UTF-8'?>
<testsuites>
  <testsuite name="Test Suite" device="iPhone 15" tests="1" failures="0" time="3.5">
    <testcase id="login" name="login" classname="login" time="3.5" status="SUCCESS"/>
  </testsuite>
</testsuites>
`
    );
    fs.writeFileSync(
      path.join(dir, 'shadowReportConfig.mjs'),
      `export default {
  teamNames: ['Cart', 'Auth'],
  testTypes: ['ios'],
  testCategories: ['smoke'],
  maestroReport: './results/report.xml',
  csvDownloadsPath: './qa-shadow-reports',
};
`
    );
  });
  afterAll(() => {
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it('uses the config in the current folder and resolves paths against it', () => {
    const env = { ...process.env };
    delete env.JEST_WORKER_ID;
    delete env.NODE_OPTIONS;
    const result = spawnSync(process.execPath, [CLI, 'maestro', '--csv'], {
      cwd: dir,
      env,
      encoding: 'utf8',
    });
    const output = `${result.stdout}\n${result.stderr}`;

    expect(output).toContain('Using custom team names list');
    expect(output).not.toContain('Maestro JUnit report not found');
    // One flow without labels is one row, and the CSV lands in the custom folder here.
    expect(output).toContain(
      `custom downloads folder path ${path.join(dir, 'qa-shadow-reports')}`
    );
    expect(output).not.toContain('Using default downloads folder');
    expect(result.status).toBe(0);
    const outDir = path.join(dir, 'qa-shadow-reports');
    expect(fs.existsSync(outDir)).toBe(true);
    const files = fs.readdirSync(outDir);
    expect(files).toHaveLength(1);
    expect(fs.readFileSync(path.join(outDir, files[0]), 'utf8')).toContain('login');
  });
});

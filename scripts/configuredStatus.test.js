import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { isProjectConfigured } from './configuredStatus.js';

const sourcePath = fileURLToPath(new URL('./configuredStatus.js', import.meta.url));

const makeTempProject = (files = {}) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qasr-setup-'));
  fs.writeFileSync(path.join(dir, 'package.json'), '{}');
  for (const [name, content] of Object.entries(files)) {
    fs.writeFileSync(path.join(dir, name), content);
  }
  return dir;
};

describe('Project Configuration Status', () => {
  const temps = [];

  afterEach(() => {
    for (const dir of temps) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
    temps.length = 0;
  });

  describe('isProjectConfigured', () => {
    it('returns false when the setup flag is off and no config file exists', () => {
      const dir = makeTempProject();
      temps.push(dir);

      expect(isProjectConfigured({ startPath: dir, cwd: dir })).toBe(false);
    });

    it('returns true when shadowReportConfig.js exists in the project root', () => {
      const dir = makeTempProject({
        'shadowReportConfig.js': 'export default {};',
      });
      temps.push(dir);

      expect(isProjectConfigured({ startPath: dir, cwd: os.tmpdir() })).toBe(
        true
      );
    });

    it.each(['shadowReportConfig.ts', 'shadowReportConfig.mjs'])(
      'returns true when %s exists in the project root',
      (fileName) => {
        const dir = makeTempProject({ [fileName]: 'export default {};' });
        temps.push(dir);

        expect(
          isProjectConfigured({
            startPath: path.join(dir, 'nested'),
            cwd: os.tmpdir(),
          })
        ).toBe(true);
      }
    );

    it('returns true when the config is in the cwd project, not the package path', () => {
      const packageDir = makeTempProject();
      const projectDir = makeTempProject({
        'shadowReportConfig.js': 'export default {};',
      });
      temps.push(packageDir, projectDir);

      expect(
        isProjectConfigured({ startPath: packageDir, cwd: projectDir })
      ).toBe(true);
    });

    it('keeps a rewritable setup flag so the wizard can still mark the package configured', () => {
      const source = fs.readFileSync(sourcePath, 'utf8');
      expect(source).toContain('return false;');
      expect(source.split('return false;')).toHaveLength(2);

      const enabled = source.replace('return false;', 'return true;');
      expect(enabled).toContain('return true;');
      expect(enabled.split('return true;')).toHaveLength(2);
      expect(enabled.replace('return true;', 'return false;')).toBe(source);
    });
  });
});

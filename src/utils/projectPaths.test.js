import { jest } from '@jest/globals';

describe('projectPaths [sanity]', () => {
  beforeEach(() => {
    jest.unmock('fs');
    jest.unmock('path');
    jest.resetModules();
  });

  it('resolves dirname from import.meta.url without a leading slash drive quirk', async () => {
    const path = await import('path');
    const { getModulePaths } = await import('./projectPaths.js');
    const { filename, dirname } = getModulePaths(import.meta.url);
    expect(path.isAbsolute(filename)).toBe(true);
    expect(path.isAbsolute(dirname)).toBe(true);
    // On Windows, fileURLToPath must not leave a leading "/" before the drive letter
    if (process.platform === 'win32') {
      expect(filename).toMatch(/^[A-Za-z]:\\/);
    }
  });

  it('finds a project root containing package.json outside node_modules', async () => {
    const fs = await import('fs');
    const os = await import('os');
    const path = await import('path');
    const { findProjectRoot } = await import('./projectPaths.js');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qasr-root-'));
    const nested = path.join(dir, 'src', 'utils');
    fs.mkdirSync(nested, { recursive: true });
    fs.writeFileSync(path.join(dir, 'package.json'), '{}');
    const insideModules = path.join(dir, 'node_modules', 'pkg');
    fs.mkdirSync(insideModules, { recursive: true });
    fs.writeFileSync(path.join(insideModules, 'package.json'), '{}');
    try {
      expect(findProjectRoot(nested)).toBe(dir);
      expect(findProjectRoot(insideModules)).toBe(dir);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('findShadowReportConfig', () => {
  it('returns the first matching config file in the project root', async () => {
    const fs = await import('fs');
    const os = await import('os');
    const path = await import('path');
    const { findShadowReportConfig } = await import('./projectPaths.js');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qasr-config-'));
    try {
      expect(findShadowReportConfig(dir)).toBeNull();
      expect(findShadowReportConfig('')).toBeNull();
      fs.writeFileSync(path.join(dir, 'shadowReportConfig.ts'), 'export default {};');
      expect(findShadowReportConfig(dir)).toBe(
        path.join(dir, 'shadowReportConfig.ts')
      );
      fs.writeFileSync(path.join(dir, 'shadowReportConfig.js'), 'export default {};');
      expect(findShadowReportConfig(dir)).toBe(
        path.join(dir, 'shadowReportConfig.js')
      );
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('resolveProjectLayout (config lookup starts in the user\'s folder)', () => {
  const makeTemp = async () => {
    const fs = await import('fs');
    const os = await import('os');
    const path = await import('path');
    const dir = fs.realpathSync(
      fs.mkdtempSync(path.join(os.tmpdir(), 'qasr-layout-'))
    );
    return { fs, path, dir };
  };

  it('finds the config in a folder with no package.json (Swift/iOS style)', async () => {
    const { fs, path, dir } = await makeTemp();
    const { resolveProjectLayout } = await import('./projectPaths.js');
    try {
      const project = path.join(dir, 'ios-app');
      fs.mkdirSync(project);
      fs.writeFileSync(path.join(project, 'shadowReportConfig.mjs'), 'export default {};');
      // The package lives somewhere else, with its own package.json.
      const pkg = path.join(dir, 'pkg', 'src');
      fs.mkdirSync(pkg, { recursive: true });
      fs.writeFileSync(path.join(dir, 'pkg', 'package.json'), '{}');

      const layout = resolveProjectLayout({ cwd: project, packageDir: pkg });
      expect(layout.projectRoot).toBe(project);
      expect(layout.configPath).toBe(path.join(project, 'shadowReportConfig.mjs'));
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('finds the config from a sub-folder of the project', async () => {
    const { fs, path, dir } = await makeTemp();
    const { resolveProjectLayout } = await import('./projectPaths.js');
    try {
      fs.writeFileSync(path.join(dir, 'shadowReportConfig.js'), 'export default {};');
      const sub = path.join(dir, 'a', 'b');
      fs.mkdirSync(sub, { recursive: true });
      const layout = resolveProjectLayout({ cwd: sub, packageDir: sub });
      expect(layout.projectRoot).toBe(dir);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('normal install: project with package.json and node_modules/qa-shadow-report', async () => {
    const { fs, path, dir } = await makeTemp();
    const { resolveProjectLayout } = await import('./projectPaths.js');
    try {
      fs.writeFileSync(path.join(dir, 'package.json'), '{}');
      fs.writeFileSync(path.join(dir, 'shadowReportConfig.js'), 'export default {};');
      const pkgDir = path.join(dir, 'node_modules', 'qa-shadow-report');
      fs.mkdirSync(pkgDir, { recursive: true });
      fs.writeFileSync(path.join(pkgDir, 'package.json'), '{}');

      const fromRoot = resolveProjectLayout({ cwd: dir, packageDir: pkgDir });
      expect(fromRoot.projectRoot).toBe(dir);
      expect(fromRoot.configPath).toBe(path.join(dir, 'shadowReportConfig.js'));
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('falls back to the package folder when nothing is found in the user\'s folder', async () => {
    const { fs, path, dir } = await makeTemp();
    const { resolveProjectLayout } = await import('./projectPaths.js');
    try {
      const empty = path.join(dir, 'empty');
      fs.mkdirSync(empty);
      const pkg = path.join(dir, 'pkg');
      fs.mkdirSync(path.join(pkg, 'src'), { recursive: true });
      fs.writeFileSync(path.join(pkg, 'package.json'), '{}');
      fs.writeFileSync(path.join(pkg, 'shadowReportConfig.js'), 'export default {};');

      const layout = resolveProjectLayout({ cwd: empty, packageDir: path.join(pkg, 'src') });
      expect(layout.projectRoot).toBe(pkg);
      expect(layout.configPath).toBe(path.join(pkg, 'shadowReportConfig.js'));
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('uses the cwd package.json as the root when there is no config anywhere', async () => {
    const { fs, path, dir } = await makeTemp();
    const { resolveProjectLayout } = await import('./projectPaths.js');
    try {
      fs.writeFileSync(path.join(dir, 'package.json'), '{}');
      const layout = resolveProjectLayout({ cwd: dir, packageDir: path.join(dir, 'x') });
      expect(layout.projectRoot).toBe(dir);
      expect(layout.configPath).toBeNull();
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

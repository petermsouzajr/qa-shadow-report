import {
  findProjectRoot,
  findShadowReportConfig,
  getModulePaths,
} from '../src/utils/projectPaths.js';

const { dirname: moduleDir } = getModulePaths(import.meta.url);

// The setup wizard rewrites the boolean in this helper by string replace.
// Keep this as the only such return in this file so that replace stays exact.
const hasSetupFlag = () => {
  return false;
};

/**
 * Whether this project already has a usable setup.
 * True if the in-package setup flag is on, or if a shadowReportConfig
 * file exists in the consumer project root or the current working directory.
 *
 * @param {{ startPath?: string, cwd?: string }} [options] - Optional overrides for tests.
 * @returns {boolean}
 */
export const isProjectConfigured = (options = {}) => {
  const startPath = options.startPath ?? moduleDir;
  const cwd = options.cwd ?? process.cwd();
  const roots = new Set();
  const fromPackage = findProjectRoot(startPath);
  const fromCwd = findProjectRoot(cwd);

  if (fromPackage) {
    roots.add(fromPackage);
  }
  if (fromCwd) {
    roots.add(fromCwd);
  }

  const hasConfig = [...roots].some((root) =>
    Boolean(findShadowReportConfig(root))
  );

  return hasSetupFlag() || hasConfig;
};

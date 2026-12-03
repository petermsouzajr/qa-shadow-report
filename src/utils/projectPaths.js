import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

/**
 * Resolve ESM module directory in a cross-platform way (Windows-safe).
 * Prefer this over `new URL(import.meta.url).pathname`, which breaks on Win32.
 *
 * @param {string | URL} importMetaUrl - Typically `import.meta.url`
 * @returns {{ filename: string, dirname: string }}
 */
export function getModulePaths(importMetaUrl) {
  const filename = fileURLToPath(importMetaUrl);
  return { filename, dirname: path.dirname(filename) };
}

/**
 * Walk upward from startPath until a package.json outside node_modules is found.
 * When this package is installed under node_modules, that yields the consumer project root.
 *
 * @param {string} startPath
 * @returns {string|null}
 */
export function findProjectRoot(startPath) {
  let currentDir = startPath;

  while (currentDir !== path.parse(currentDir).root) {
    const packageJsonPath = path.join(currentDir, 'package.json');

    if (fs.existsSync(packageJsonPath)) {
      // Skip package.json files that live inside node_modules
      if (!currentDir.includes(`${path.sep}node_modules`)) {
        return currentDir;
      }
    }

    currentDir = path.dirname(currentDir);
  }

  return null;
}

export const SHADOW_REPORT_CONFIG_BASENAME = 'shadowReportConfig';
export const SHADOW_REPORT_CONFIG_EXTENSIONS = ['.js', '.ts', '.mjs'];

/**
 * Look for a shadowReportConfig file in a project root.
 * Uses the same extensions already accepted by constants.js.
 *
 * @param {string} projectRoot - Directory that should contain the config file.
 * @returns {string|null} Absolute path to the config file, or null if none exists.
 */
export function findShadowReportConfig(projectRoot) {
  if (!projectRoot) {
    return null;
  }

  for (const ext of SHADOW_REPORT_CONFIG_EXTENSIONS) {
    const filePath = path.join(
      projectRoot,
      `${SHADOW_REPORT_CONFIG_BASENAME}${ext}`
    );
    if (fs.existsSync(filePath)) {
      return filePath;
    }
  }

  return null;
}

/**
 * Walk upward from startPath looking for a shadowReportConfig file.
 * The nearest folder that has one wins.
 *
 * @param {string} startPath
 * @returns {string|null} Absolute path to the config file, or null.
 */
export function findShadowReportConfigUpwards(startPath) {
  let currentDir = startPath;
  while (currentDir !== path.parse(currentDir).root) {
    const found = findShadowReportConfig(currentDir);
    if (found) {
      return found;
    }
    currentDir = path.dirname(currentDir);
  }
  return null;
}

/**
 * Decide which folder is "the project" and which config file belongs to it.
 *
 * The user's current folder is checked first, because that is where they ran the
 * command (including under npx or a linked install, where the package's own folder
 * is NOT the user's project and the project may have no package.json at all).
 * The package's own location is only a fallback when nothing is found there.
 *
 * Relative paths in the config (testData, maestroReport, csvDownloadsPath, ...)
 * resolve against `projectRoot`, which is the folder the config was found in.
 *
 * @param {{ cwd?: string, packageDir: string }} options
 * @returns {{ projectRoot: string|null, configPath: string|null }}
 */
export function resolveProjectLayout({ cwd = process.cwd(), packageDir }) {
  const cwdConfig = findShadowReportConfigUpwards(cwd);
  const packageRoot = findProjectRoot(packageDir);
  const packageConfig = packageRoot
    ? findShadowReportConfigUpwards(packageRoot)
    : null;

  const configPath = cwdConfig || packageConfig || null;
  const projectRoot = configPath
    ? path.dirname(configPath)
    : findProjectRoot(cwd) || packageRoot;

  return { projectRoot, configPath };
}

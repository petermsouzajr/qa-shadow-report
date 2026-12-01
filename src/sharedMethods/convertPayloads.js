/**
 * Playwright-to-Cypress report conversion.
 * Walks suites at any depth, including file-level specs and nested describes.
 */
const FILE_SUITE_TITLE_RE = /\.(spec|test|cy)\.(js|ts|jsx|tsx)$/;

/**
 * True when a Playwright suite is the file wrapper (title is the file path),
 * not a test.describe block.
 * @param {Object} suite - A Playwright suite node.
 * @returns {boolean} Whether the suite title should be omitted from fullTitle.
 */
const isPlaywrightFileSuite = (suite) => {
  if (!suite) {
    return false;
  }
  const title = suite.title || '';
  if (
    suite.file &&
    (title === suite.file || title.endsWith(suite.file) || title === '')
  ) {
    return true;
  }
  return FILE_SUITE_TITLE_RE.test(title);
};

/**
 * Maps Playwright test.status values onto report states.
 * @param {string} status - Playwright status: expected, unexpected, flaky, skipped.
 * @returns {string} Report state: passed, failed, flaky, skipped, or the raw status.
 */
const mapPlaywrightStatus = (status) => {
  if (status === 'expected') {
    return 'passed';
  }
  if (status === 'unexpected') {
    return 'failed';
  }
  return status || '';
};

/**
 * Normalizes Playwright tags, stripping a leading '@' if present.
 * @param {Array<string>|undefined} tags - Tags from the Playwright spec or test.
 * @returns {Array<string>} Tags without a leading '@'.
 */
const normalizePlaywrightTags = (tags) => {
  if (!Array.isArray(tags)) {
    return [];
  }
  return tags
    .filter((tag) => typeof tag === 'string' && tag.trim() !== '')
    .map((tag) => tag.replace(/^@/, ''));
};

/**
 * Builds the describe-block prefix used in fullTitle. File-suite titles are skipped
 * so file-level tests keep just the spec title.
 * @param {Object} suite - The current Playwright suite.
 * @param {string} prefix - The prefix accumulated from parent describes.
 * @returns {string} The prefix to apply to tests in this suite.
 */
const describePrefix = (suite, prefix) => {
  if (!suite?.title || isPlaywrightFileSuite(suite)) {
    return prefix;
  }
  return prefix ? `${prefix} ${suite.title}` : suite.title;
};

/**
 * Converts Playwright specs in one suite into Cypress-like test objects.
 * @param {Object[]} specs - Playwright specs in the current suite.
 * @param {string} titlePrefix - Describe-block titles to prepend to fullTitle.
 * @returns {Object[]} Converted tests.
 */
const convertSpecsToTests = (specs = [], titlePrefix = '') =>
  (specs || []).flatMap((spec) =>
    (spec.tests || []).map((test) => {
      const state = mapPlaywrightStatus(test.status);
      const results = test.results || [];
      const errorMessages = results
        .filter((result) => result.error?.message)
        .map((result) => result.error.message);
      const fullTitle = [titlePrefix, spec.title].filter(Boolean).join(' ');

      return {
        title: spec.title,
        fullTitle,
        timedOut: (test.annotations || []).some(
          (annotation) => annotation.name === 'timeout',
        ),
        duration: results.reduce((acc, curr) => acc + (curr.duration || 0), 0),
        state,
        pass: state === 'passed',
        fail: state === 'failed',
        pending: state === 'skipped',
        context: null,
        code: '',
        err: errorMessages[0] || '',
        uuid: test.id || '',
        parentUUID: '',
        isHook: false,
        skipped: test.status === 'skipped',
        projectName: test.projectName,
        tags: normalizePlaywrightTags(spec.tags || test.tags),
      };
    }),
  );

/**
 * Collects tests from a converted suite and all nested suites.
 * @param {Object} suiteNode - A converted suite.
 * @returns {Object[]} All tests in the tree.
 */
const collectTests = (suiteNode) => {
  const tests = [...(suiteNode.tests || [])];
  for (const child of suiteNode.suites || []) {
    tests.push(...collectTests(child));
  }
  return tests;
};

/**
 * Recursively converts a Playwright suite (file or describe) and its children.
 * @param {Object} suite - A Playwright suite node.
 * @param {string} titlePrefix - Describe titles inherited from parents.
 * @returns {Object} A Cypress-like suite.
 */
const convertSuiteTree = (suite, titlePrefix = '') => {
  const prefix = describePrefix(suite, titlePrefix);
  const converted = {
    uuid: '',
    title: suite.title || '',
    fullFile: suite.file || '',
    file: suite.file || '',
    beforeHooks: [],
    afterHooks: [],
    tests: convertSpecsToTests(suite.specs, prefix),
    suites: (suite.suites || []).map((child) =>
      convertSuiteTree(child, prefix),
    ),
    root: false,
    rootEmpty: false,
    _timeout: 2000,
  };
  const allTests = collectTests(converted);
  converted.passes = allTests
    .filter((test) => test.state === 'passed')
    .map((test) => test.uuid);
  converted.failures = allTests
    .filter((test) => test.state === 'failed')
    .map((test) => test.uuid);
  converted.pending = allTests
    .filter((test) => test.state === 'skipped')
    .map((test) => test.uuid);
  converted.skipped = [];
  converted.duration = allTests.reduce(
    (acc, test) => acc + (test.duration || 0),
    0,
  );
  return converted;
};

/**
 * Transforms a Playwright test report into a format similar to a Cypress test report.
 * @param {Object[]} playwrightReports - The original test reports from Playwright.
 * @returns {Object[]} A list of transformed reports with a structure similar to Cypress.
 */
export const transformPlaywrightToFriendlyFormat = (playwrightReports) => {
  return (playwrightReports || []).map((report) => {
    const converted = convertSuiteTree(report, '');
    converted.root = true;
    converted.rootEmpty = !(converted.tests && converted.tests.length > 0);
    return converted;
  });
};

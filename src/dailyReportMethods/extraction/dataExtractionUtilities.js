
/**
 * Splits a file path into segments.
 * Maestro flow paths (`.yaml` / `.yml`) may contain Windows backslashes when
 * the JUnit report was produced on another OS; those are treated as separators.
 * Cypress and Playwright paths still split only on `/`, because a backslash is
 * a legal filename character on Linux.
 * @param {string} filePath - A full file path.
 * @returns {Array<string>} Path segments.
 */
const segmentsFromPath = (filePath) => {
  const lastSep = Math.max(filePath.lastIndexOf('/'), filePath.lastIndexOf('\\'));
  const fileName = lastSep === -1 ? filePath : filePath.slice(lastSep + 1);
  const isMaestroFlow = /\.ya?ml$/i.test(fileName);
  return (isMaestroFlow ? filePath.replace(/\\/g, '/') : filePath).split('/');
};

/**
 * Asynchronously extracts the area from a full file path string, excluding any segments
 * that are listed in the array of available test target types.
 *
 * @param {string} fullFile The full file path from which to extract the area.
 * @param {Array<string>} testTypesAvailable The array of available test target types to exclude from the area.
 * @returns {Promise<string>} A promise that resolves to the extracted area as a string.
 * @throws {Error} If the input parameters are not valid.
 */
export const extractAreaFromFullFile = async (fullFile, testTypesAvailable) => {
  if (typeof fullFile !== 'string') {
    throw new Error('The "fullFile" argument must be a string.');
  }

  if (
    !Array.isArray(testTypesAvailable) ||
    testTypesAvailable.some((type) => typeof type !== 'string')
  ) {
    throw new Error(
      'The "testTypesAvailable" argument must be an array of strings.'
    );
  }

  const area = segmentsFromPath(fullFile)
    .slice(2, -1) // Assumes the area is between the second and the last segment of the path
    .filter((segment) => !testTypesAvailable.includes(segment))
    .join('/');

  return area;
};


/**
 * Returns native Playwright tags from a converted test, with a leading '@' removed.
 * @param {Object} test - The test object, which may include a tags array.
 * @returns {Array<string>} Normalized tag names.
 */
const nativeTagsFromTest = (test) => {
  if (!test || !Array.isArray(test.tags)) {
    return [];
  }
  return test.tags
    .filter((tag) => typeof tag === 'string' && tag.trim() !== '')
    .map((tag) => tag.replace(/^@/, ''));
};

/**
 * Finds the first configured name that matches a tag, case-insensitive.
 * @param {string} tag - A normalized tag (no leading '@').
 * @param {Array<string>} names - Configured team or category names.
 * @returns {string|undefined} The configured name, or undefined if none match.
 */
const findConfiguredName = (tag, names) =>
  names.find((name) => name.toLowerCase() === tag.toLowerCase());

/**
 * Joins extracted tag values. A single value is unchanged (no extra comma or
 * space) so existing one-tag reports stay byte-identical. Multiple values use
 * the same comma join already used for categories.
 * @param {Array<string>} values - Unique tag values in order of appearance.
 * @returns {string} The joined cell value, or an empty string.
 */
const joinExtractedTags = (values) => values.join(',');

/**
 * Appends values that have not already been seen, compared case-insensitively.
 * The first spelling encountered is kept.
 * @param {Array<string>} values - Existing values in order.
 * @param {Array<string>} incoming - Candidates to append.
 * @returns {Array<string>} The combined unique list.
 */
const appendUniqueTags = (values, incoming) => {
  const result = [...values];
  const seen = new Set(values.map((value) => value.toLowerCase()));
  for (const value of incoming) {
    if (typeof value !== 'string' || value.trim() === '') {
      continue;
    }
    const key = value.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(value);
    }
  }
  return result;
};

/**
 * Extracts the category from the test title based on available purpose types.
 *
 * @param {Object} test - An object with title and fullTitle properties representing the test.
 * @param {Array<string>} testCategoriesAvailable - An array of strings representing available test purpose types.
 * @returns {string} - The extracted category.
 * @throws {TypeError} If the input test is not an object or if the required properties are missing.
 * @throws {TypeError} If the testCategoriesAvailable is not an array.
 */
export const extractCategoryFromTest = (test, testCategoriesAvailable) => {
  if (typeof test !== 'object' || test === null || !test.fullTitle) {
    throw new TypeError(
      'The "test" argument must be an object with a "fullTitle" property.'
    );
  }

  if (
    !Array.isArray(testCategoriesAvailable) ||
    testCategoriesAvailable.some((cat) => typeof cat !== 'string')
  ) {
    throw new TypeError(
      'The "testCategoriesAvailable" argument must be an array of strings.'
    );
  }

  const categoryMatches = test.fullTitle.match(/\[(\w+)\]/g);
  let categories = [];

  if (categoryMatches) {
    for (const match of categoryMatches) {
      const extractedCategory = match.replace(/[[\]]/g, '');
      // Title categories are matched case-insensitively, like teams and
      // native Playwright tags. The configured spelling is kept so the
      // cell matches header metrics built from the config list.
      const configured = findConfiguredName(
        extractedCategory,
        testCategoriesAvailable
      );
      if (configured) {
        categories = appendUniqueTags(categories, [configured]);
      }
    }
  }

  // Native Playwright tags ({ tag: ['@smoke'] }) are stored on test.tags.
  // Title tags come first (describe, then test); new native tags are appended.
  const nativeCategories = [];
  for (const tag of nativeTagsFromTest(test)) {
    const configured = findConfiguredName(tag, testCategoriesAvailable);
    if (configured) {
      nativeCategories.push(configured);
    }
  }
  categories = appendUniqueTags(categories, nativeCategories);

  return joinExtractedTags(categories);
};

/**
 * Extracts the spec name from a full file path, assuming the file name ends with '.spec.ts'.
 *
 * @param {string} fullFilePath The full file path from which to extract the spec name.
 * @returns {string} The extracted spec name without the '.spec.ts', '.cy.js', '.test.jsx', '.yaml', etc. extension.
 * @throws {TypeError} If the fullFilePath is not a string.
 * @throws {Error} If the file name format is unexpected.
 */
export const extractSpecFromFullFile = (fullFilePath) => {
  if (typeof fullFilePath !== 'string') {
    throw new TypeError('The "fullFilePath" must be a string.'); ///update errors, explain that a n empty string is ok
  }
  const segments = segmentsFromPath(fullFilePath);
  const fileName = segments.pop();
  const regex = /\.(spec|cy|test)\.(ts|js|jsx|tsx)$/;
  // Maestro flows are plain YAML files, e.g. saved-card.yaml
  const maestroRegex = /\.ya?ml$/;

  if (!regex.test(fileName) && !maestroRegex.test(fileName)) {
    throw new Error(
      'The file name format is unexpected. It should end with .spec.ts, .cy.js, .test.jsx, .yaml, etc.'
    );
  }

  const spec = fileName.replace(regex, '').replace(maestroRegex, '');
  return spec;
};

/**
 * Helper function to escape special characters in regular expression strings.
 * @param {string} string The input string to escape.
 * @returns {string} The escaped string.
 */
const escapeRegExp = (string) => {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
};

/**
 * Extracts the team name from the test object's full title.
 * Assumes the team name is encapsulated in square brackets [].
 * The word must be an exact match from the list of team names, case insensitive.
 *
 * @param {Object} test The test object containing the fullTitle property.
 * @param {Array<string>} allTeamNames - An array of strings representing available team names.
 * @returns {string} The extracted team name, or an empty string if no valid name found.
 * @throws {TypeError} If the input test object does not have a fullTitle property or it's not a string.
 * @throws {TypeError} If the allTeamNames is not an array of strings.
 */
export const extractTeamNameFromTest = (test, allTeamNames) => {
  if (!test || typeof test.fullTitle !== 'string') {
    throw new TypeError(
      'The "test" object must have a "fullTitle" property of type string.'
    );
  }

  if (
    !Array.isArray(allTeamNames) ||
    !allTeamNames.every((name) => typeof name === 'string')
  ) {
    throw new TypeError('The "allTeamNames" must be an array of strings.');
  }

  if (allTeamNames.length === 0) {
    return '';
  }

  // Longer names first so "[team-1]" is not captured as "team".
  const namesByLength = [...allTeamNames].sort(
    (a, b) => b.length - a.length
  );
  const teamNamesPattern = `\\[(${namesByLength
    .map((name) => escapeRegExp(name))
    .join('|')})\\]`;
  const teamNameRegex = new RegExp(teamNamesPattern, 'gi');

  let teams = [];
  for (const match of test.fullTitle.matchAll(teamNameRegex)) {
    teams = appendUniqueTags(teams, [match[1]]);
  }

  // Native Playwright tags are included too; title matches keep their
  // earlier position when the same team appears in both places.
  const nativeTeams = [];
  for (const tag of nativeTagsFromTest(test)) {
    const configured = findConfiguredName(tag, allTeamNames);
    if (configured) {
      nativeTeams.push(configured);
    }
  }
  teams = appendUniqueTags(teams, nativeTeams);

  return joinExtractedTags(teams);
};

/**
 * Extracts the test name from a full title path string by removing bracketed segments and trailing commas.
 *
 * @param {string} fullTitle - The full title path from which to extract the test name.
 * @returns {string} - The extracted test name.
 * @throws {TypeError} If the fullTitle is not a string.
 * @throws {Error} If the resulting test name is empty after processing.
 */
export const extractTestNameFromFullTitle = (fullTitle = '') => {
  if (typeof fullTitle !== 'string') {
    throw new TypeError('The "fullTitle" argument must be a string.');
  }

  // Remove bracketed content and trailing commas, then trim any whitespace.
  // A tag in the middle of a title ("Profile [DataTeam] sends...") leaves two
  // spaces behind, so runs of whitespace are collapsed to one.
  const testName = fullTitle
    .replace(/\[[^\]]+\]/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
    .replace(/(,\s*)+$/, '')
    .trim();

  if (!testName) {
    throw new Error('The resulting test name is empty after processing.');
  }

  return testName;
};

/**
 * Extracts the Test Case ID from a test's title.
 *
 * @param {Object} test - The test object containing the title property with a Test Case ID.
 * @returns {string|null} - The extracted Test Case ID or null if not present.
 * @throws {TypeError} If the input 'test' is not an object with a string 'title' property.
 */
export const extractManualTestCaseIdFromTest = (test) => {
  if (typeof test !== 'object' || test === null) {
    throw new TypeError(
      'The "test" argument must be a non-null object with a "title" property of type string.'
    );
  }

  if (typeof test.title !== 'string' || test.title.trim() === '') {
    throw new TypeError('The "title" property must be a non-empty string.');
  }

  const manualTestIdMatch = test.title.match(/\[[a-zA-Z#-]+[0-9][^\]]*\]/);
  return manualTestIdMatch ? manualTestIdMatch[0].replace(/[[\]]/g, '') : null;
};

/**
 * Extracts the test target type (type) from a full file path string if available.
 *
 * @param {string} fullFile - The full file path.
 * @param {Array<string>} testTypesAvailable - Available test target types.
 * @returns {string} - The extracted type or an empty string if not found.
 * @throws {TypeError} If the provided arguments are not of expected types.
 */
export const extractTypeFromFullFile = (fullFile, testTypesAvailable) => {
  if (typeof fullFile !== 'string') {
    throw new TypeError('The "fullFile" argument must be a string.');
  }

  if (
    !Array.isArray(testTypesAvailable) ||
    !testTypesAvailable.every((type) => typeof type === 'string')
  ) {
    throw new TypeError(
      'The "testTypesAvailable" argument must be an array of strings.'
    );
  }

  const matchingTypes = testTypesAvailable.filter((targetType) =>
    new RegExp(`\\b${targetType}\\b`).test(fullFile)
  );

  return matchingTypes.join(', ') || '';
};

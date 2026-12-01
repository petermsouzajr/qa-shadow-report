/**
 * Google Sheets formula helpers for exact, comma-delimited token matching.
 *
 * Daily header metrics used to use COUNTIFS wildcards like "*api*", which
 * also matched "api-gateway". These helpers count a value only when it is a
 * whole token in a comma-separated cell (for example "api" or
 * "api,api-gateway"), case-insensitively, with spaces around commas ignored.
 * A multi-value cell still counts once under each of its tokens.
 *
 * The generated formulas use REGEXMATCH + SUMPRODUCT, which Google Sheets
 * supports (RE2, including the (?i) case-insensitive flag). They have not
 * been executed in a live spreadsheet in this change; tests check the
 * formula strings and an equivalent JavaScript matcher.
 */

/**
 * Escapes a string so it can sit inside a double-quoted Google Sheets literal.
 * @param {string} value - Raw text.
 * @returns {string} The escaped text.
 */
export const escapeSheetsFormulaString = (value) =>
  String(value).replace(/"/g, '""');

/**
 * Escapes RE2 / Google Sheets regex special characters in a token.
 * @param {string} value - Raw token, such as a team name.
 * @returns {string} The escaped token.
 */
export const escapeSheetsRegex = (value) =>
  String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * A Google Sheets expression that is TRUE when a cell or range contains
 * `token` as a whole comma-separated value.
 * @param {string} range - A1-style cell or range, such as F8:F20.
 * @param {string} token - The team, category, or type name to match.
 * @returns {string} A REGEXMATCH expression.
 */
export const sheetsExactTokenMatch = (range, token) => {
  const escaped = escapeSheetsFormulaString(escapeSheetsRegex(token));
  return `REGEXMATCH(${range},"(?i)(^|,)\\s*"&"${escaped}"&"\\s*(,|$)")`;
};

/**
 * A Google Sheets formula that counts cells whose comma-separated values
 * include `token` exactly.
 * @param {string} range - A1-style range to search.
 * @param {string} token - The token to count.
 * @returns {string} A SUMPRODUCT formula (without a leading '=').
 */
export const countExactTokenFormula = (range, token) =>
  `SUMPRODUCT(--(${sheetsExactTokenMatch(range, token)}))`;

/**
 * A Google Sheets formula that counts cells whose comma-separated values
 * include `token` exactly and whose corresponding state equals `stateValue`.
 * @param {string} range - A1-style range of team/category/type cells.
 * @param {string} token - The token to count.
 * @param {string} stateRange - A1-style range of state cells.
 * @param {string} stateValue - Required state, such as "passed".
 * @returns {string} A SUMPRODUCT formula (without a leading '=').
 */
export const countExactTokenAndStateFormula = (
  range,
  token,
  stateRange,
  stateValue
) => {
  const state = escapeSheetsFormulaString(stateValue);
  return `SUMPRODUCT(--(${sheetsExactTokenMatch(range, token)}*(${stateRange}="${state}")))`;
};

/**
 * JavaScript equivalent of the Sheets exact-token match: case-insensitive,
 * comma-delimited, with whitespace around tokens ignored.
 * @param {string} cell - A single cell value.
 * @param {string} token - The token to look for.
 * @returns {boolean} True when the cell contains the token exactly.
 */
export const cellHasExactToken = (cell, token) => {
  if (cell == null || token == null) {
    return false;
  }
  const needle = String(token).trim().toLowerCase();
  if (!needle) {
    return false;
  }
  return String(cell)
    .split(',')
    .map((part) => part.trim().toLowerCase())
    .includes(needle);
};

/**
 * Counts how many cells match a token, optionally requiring a state.
 * Used in tests as a stand-in for evaluating the generated Sheets formulas.
 * @param {Array<string>} cells - Subject-column values.
 * @param {string} token - The token to count.
 * @param {Array<string>} [states] - Parallel state-column values.
 * @param {string} [requiredState] - If set, only rows with this state count.
 * @returns {number} The number of matching rows.
 */
export const countExactTokens = (cells, token, states, requiredState) => {
  return cells.filter((cell, index) => {
    if (!cellHasExactToken(cell, token)) {
      return false;
    }
    if (requiredState == null) {
      return true;
    }
    return String(states?.[index] ?? '').toLowerCase() === requiredState.toLowerCase();
  }).length;
};

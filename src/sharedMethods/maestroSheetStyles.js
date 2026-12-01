import { findHeaderRowIndex } from '../monthlySummaryMethods/summaryGenerationHelpers.js';
import { numberToLetter } from './dataHandler.js';
import { WARNED_PREFIX, NOT_RUN_STATE } from './convertMaestro.js';

/**
 * Extra Google Sheet formatting for Maestro reports only.
 *
 * Maestro reports have one row per labeled step, grouped by flow, with long error
 * messages and "not run" rows. The default Sheet layout (narrow columns, same line
 * between every row) makes that hard to read, so a Maestro run sends one more
 * batchUpdate after the normal formatting. Cypress and Playwright never call this.
 *
 * The state column colors (green, red, yellow) are not touched here. These rules only
 * change text (italic, grey or orange), column widths, and borders between flows.
 */

const TEST_NAME_WIDTH = 340;
const ERROR_WIDTH = 460;
const GREY_TEXT = { red: 0.42, green: 0.42, blue: 0.42 };
const ORANGE_TEXT = { red: 0.72, green: 0.35, blue: 0 };
const BLACK = { red: 0, green: 0, blue: 0 };

const columnRange = (sheetId, startRow, endRow, columnIndex) => ({
  sheetId,
  startRowIndex: startRow,
  endRowIndex: endRow,
  startColumnIndex: columnIndex,
  endColumnIndex: columnIndex + 1,
});

const textRule = (ranges, formula, textFormat) => ({
  addConditionalFormatRule: {
    rule: {
      ranges,
      booleanRule: {
        condition: {
          type: 'CUSTOM_FORMULA',
          values: [{ userEnteredValue: formula }],
        },
        format: { textFormat },
      },
    },
  },
});

/**
 * Finds where each flow ends. A flow is a run of rows with the same area and spec.
 * @param {Array<Array<string>>} bodyPayload - Report rows.
 * @returns {Array<number>} Index (in bodyPayload) of the last row of every flow except the final one.
 */
const flowEndIndexes = (bodyPayload) => {
  const ends = [];
  for (let i = 0; i < bodyPayload.length - 1; i++) {
    const [area, spec] = bodyPayload[i];
    const [nextArea, nextSpec] = bodyPayload[i + 1];
    if (area !== nextArea || spec !== nextSpec) ends.push(i);
  }
  return ends;
};

/**
 * Builds the Maestro-only Sheet formatting requests.
 *
 * @param {number} sheetId - The tab the report was written to.
 * @param {Object} fullDailyPayload - The report payload (headerPayload and bodyPayload).
 * @returns {{requests: Array<Object>}} A batchUpdate body (empty requests when there are no rows).
 */
export const buildMaestroSheetStyles = (sheetId, fullDailyPayload) => {
  const { headerPayload, bodyPayload } = fullDailyPayload;
  if (!Array.isArray(bodyPayload) || bodyPayload.length === 0) {
    return { requests: [] };
  }

  const headerRowIndex = findHeaderRowIndex(headerPayload);
  const headerRow = headerPayload[headerRowIndex - 1];
  const testNameIndex = headerRow.indexOf('test name');
  const stateIndex = headerRow.indexOf('state');
  const errorIndex = headerRow.indexOf('error');
  if ([testNameIndex, stateIndex, errorIndex].includes(-1)) {
    return { requests: [] };
  }

  const firstBodyRow = headerRowIndex; // 0-based row index of the first report row
  const endRow = headerRowIndex + bodyPayload.length;
  const firstRowNumber = firstBodyRow + 1; // 1-based, for formulas
  const stateColumn = numberToLetter(stateIndex);
  const errorColumn = numberToLetter(errorIndex);

  const widthRequest = (columnIndex, pixelSize) => ({
    updateDimensionProperties: {
      range: {
        sheetId,
        dimension: 'COLUMNS',
        startIndex: columnIndex,
        endIndex: columnIndex + 1,
      },
      properties: { pixelSize },
      fields: 'pixelSize',
    },
  });

  const requests = [
    // Test names are step titles and error messages are long: give them room.
    widthRequest(testNameIndex, TEST_NAME_WIDTH),
    widthRequest(errorIndex, ERROR_WIDTH),
    // Steps that never ran: grey italic test name and "blocked by ..." text.
    textRule(
      [
        columnRange(sheetId, firstBodyRow, endRow, testNameIndex),
        columnRange(sheetId, firstBodyRow, endRow, errorIndex),
      ],
      `=$${stateColumn}${firstRowNumber}="${NOT_RUN_STATE}"`,
      { italic: true, foregroundColor: GREY_TEXT }
    ),
    // Optional checks that failed but did not stop the flow: orange italic message.
    textRule(
      [columnRange(sheetId, firstBodyRow, endRow, errorIndex)],
      `=LEFT($${errorColumn}${firstRowNumber},${WARNED_PREFIX.length})="${WARNED_PREFIX}"`,
      { italic: true, foregroundColor: ORANGE_TEXT }
    ),
  ];

  // A thick line under the last row of every flow (except the last, which already has the table edge).
  flowEndIndexes(bodyPayload).forEach((rowIndex) => {
    const sheetRow = firstBodyRow + rowIndex;
    requests.push({
      updateBorders: {
        range: {
          sheetId,
          startRowIndex: sheetRow,
          endRowIndex: sheetRow + 1,
          startColumnIndex: 0,
          endColumnIndex: headerRow.length,
        },
        bottom: { style: 'SOLID_THICK', color: BLACK },
      },
    });
  });

  return { requests };
};

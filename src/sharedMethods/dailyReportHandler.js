import { createNewTab } from '../google/googleSheetIntegration/createNewTab.js';
import {
  batchUpdateMasterSheet,
  writeToSheet,
} from '../google/googleSheetIntegration/writeToSheet.js';
import { deleteTab } from '../google/googleSheetIntegration/deleteTab.js';
import { loadJSON } from '../sharedMethods/dataHandler.js';
import { getCurrentTime, getTodaysFormattedDate } from './dateFormatting.js';
import { buildDailyTitle, getMaxTagLength } from './dailyTitles.js';
import { createMergeQueries } from '../dailyReportMethods/reportGeneration/reportGenerationHelpers.js';
import { getTabIdFromTitle } from '../google/sheetDataMethods/getSheetInfo.js';
import {
  BuildTextStyles,
  buildColorStylesPayload,
  buildRowHeightPayload,
  createConditionalFormattingPayload,
  freezeRowsInSheet,
  sendGridStyle,
  setColumnWidths,
  createTextAlignmentPayload,
  setTextWrappingToClip,
} from './styles.js';
import {
  TEST_DATA,
  MAESTRO_REPORT,
  MAESTRO_OUTPUT_DIR,
  MAESTRO_FLOWS_DIR,
  PROJECT_ROOT,
} from '../../constants.js';
import { calculateDailySummaryMetrics, saveCSV } from './csvHandler.js';
import { doesTodaysReportExist } from './dailyReportRequired.js';
import { transformPlaywrightToFriendlyFormat } from './convertPayloads.js';
import { transformMaestroToFriendlyFormat } from './convertMaestro.js';
import { buildMaestroSheetStyles } from './maestroSheetStyles.js';
import chalk from 'chalk';
import { processHeaderWithFormulas } from '../dailyReportMethods/reportGeneration/processHeaderWithFormulas.js';
import { buildDailyPayload } from '../dailyReportMethods/reportGeneration/buildDailyPayload.js';

/**
 * Best-effort cleanup of a daily tab that was created but not completed.
 * Never throws, so the original error is the one the caller sees.
 *
 * @param {number|string|null|undefined} tabId - Id of the tab, if already known.
 * @param {string} title - Tab title, used to look the id up when it is not known.
 */
const removeHalfBuiltTab = async (tabId, title) => {
  try {
    const idToDelete =
      tabId !== undefined && tabId !== null
        ? tabId
        : await getTabIdFromTitle(title);
    if (idToDelete === undefined || idToDelete === null) {
      return;
    }
    await deleteTab(idToDelete);
    console.warn(
      chalk.yellow(`Removed the incomplete "${title}" tab after the error.`)
    );
  } catch (cleanupError) {
    console.warn(
      chalk.yellow(
        `Could not remove the incomplete "${title}" tab; delete it by hand or use --duplicate. (${cleanupError.message || cleanupError})`
      )
    );
  }
};

/**
 * Handles the creation and population of a daily report.
 * Depending on the specified format, it may generate a standard report or a CSV formatted report.
 * The function builds the payload, creates a new tab for the report, processes the header with formulas,
 * and writes the header and body to the sheet. The output format is determined by the 'format' parameter.
 *
 * @async
 * @function handleDailyReport
 * @param {Object} options - Configuration options for generating reports.
 * @param {boolean} options.csv - If true, outputs in CSV format.
 * @param {boolean} options.duplicate - If true, allows creating a duplicate report for the day.
 * @param {boolean} options.cypress - If true, parses test result JSON in cypress format.
 * @param {boolean} options.playwright - If true, parses test result JSON in playwright format.
 * @param {boolean} [options.maestro] - If true, reads Maestro JUnit XML + step logs + flow YAML.
 * @param {string} [options.tag] - Sanitized --tag value. The tab is named "<date> - <tag>".
 * */
export const handleDailyReport = async ({
  csv,
  duplicate,
  cypress,
  playwright,
  maestro = false,
  tag,
}) => {
  try {
    const todaysDate = getTodaysFormattedDate();
    const currentTime = getCurrentTime();
    const todaysTitle = buildDailyTitle({
      date: todaysDate,
      tag,
      duplicate,
      time: currentTime,
    });
    if (tag && tag.length > getMaxTagLength(todaysDate)) {
      console.warn(
        chalk.yellow(
          `The tag is too long for a Google Sheets tab title (100 characters), so it was shortened to "${todaysTitle}".`
        )
      );
    }
    let testPayload;
    if (maestro) {
      // Maestro results are shaped like Cypress results, so the rest of the
      // pipeline runs in its default (non-Playwright) mode.
      testPayload = transformMaestroToFriendlyFormat({
        reportPath: MAESTRO_REPORT(),
        outputDir: MAESTRO_OUTPUT_DIR(),
        flowsDir: MAESTRO_FLOWS_DIR(),
        projectRoot: PROJECT_ROOT(),
      });
    } else {
      const jsonFilePath = TEST_DATA(cypress);
      const dataSet = await loadJSON(jsonFilePath);
      testPayload = cypress ? dataSet.results : dataSet.suites;

      if (playwright) {
        testPayload = transformPlaywrightToFriendlyFormat(testPayload);
      }
    }
    // Maestro rows stay in step order inside each flow, so "blocked by ..." rows follow the failure.
    const fullDailyPayload = maestro
      ? await buildDailyPayload(testPayload, playwright, { keepTestOrder: true })
      : await buildDailyPayload(testPayload, playwright);
    if (csv) {
      const summaryHeader = calculateDailySummaryMetrics(
        fullDailyPayload.bodyPayload
      );
      // Ensure the original header is a 1D array
      const originalHeader = Array.isArray(
        fullDailyPayload.headerPayload[
          fullDailyPayload.headerPayload.length - 1
        ]
      )
        ? fullDailyPayload.headerPayload[
          fullDailyPayload.headerPayload.length - 1
        ]
        : [
          fullDailyPayload.headerPayload[
            fullDailyPayload.headerPayload.length - 1
          ],
        ];

      // Pad the original header to match body row length (12 columns)
      const bodyRowLength = fullDailyPayload.bodyPayload[0]?.length || 12;
      const paddedOriginalHeader = [
        ...originalHeader,
        ...Array(Math.max(0, bodyRowLength - originalHeader.length)).fill(''),
      ];

      const reportPayload = [
        ...summaryHeader, // Multi-row header, each row is 12 columns
        paddedOriginalHeader, // Column names, padded to 12 columns
        ...fullDailyPayload.bodyPayload, // Already 2D, each row is 12 columns
      ];
      // The tag is only passed when used, so untagged runs call saveCSV as before.
      if (tag) {
        saveCSV(reportPayload, duplicate, tag);
      } else {
        saveCSV(reportPayload, duplicate);
      }
    } else {
      const todaysReportExists = await doesTodaysReportExist({ tag });
      const noReportMessage = tag
        ? chalk.yellow(`A report tab named "${todaysTitle}" already exists.
      If you would like to create a duplicate, use the optional flag ${chalk.green(
    '--duplicate'
  )} in your reporting command,e.g. ${chalk.yellow(
  `qa-shadow-report --tag ${tag} --duplicate`
)}.`)
        : chalk.yellow(`Today\`s report already exists.
      If you would like to create a duplicate, use the optional flag ${chalk.green(
    '--duplicate'
  )} in your reporting command,e.g. ${chalk.yellow(
  'qa-shadow-report --duplicate'
)}.`);
      if (todaysReportExists && !duplicate) {
        console.info(noReportMessage);
        return;
      }
      const headerRowIndex = fullDailyPayload.headerPayload.length + 1;
      const bodyRowCount = fullDailyPayload.bodyPayload.length;
      // headerRowIndex is the first body row, so the last body row is
      // headerRowIndex + bodyRowCount - 1 (equal to headerRowIndex for one row).
      const totalNumberOfRows = headerRowIndex + bodyRowCount - 1;

      if (bodyRowCount === 0) {
        // Nothing to report: do not create an empty tab, which would also make
        // later runs today think the report already exists.
        console.warn(
          chalk.yellow(
            'No test results were found, so no Google Sheets tab was created.'
          )
        );
        return;
      }

      // Build and validate the formulas BEFORE creating the tab, so a failure here
      // cannot leave an empty dated tab behind.
      processHeaderWithFormulas(
        fullDailyPayload.headerPayload,
        headerRowIndex,
        totalNumberOfRows,
        bodyRowCount,
        playwright
      );

      await createNewTab(todaysTitle);
      let destinationTabId;
      try {
        destinationTabId = await getTabIdFromTitle(todaysTitle);

        const rowMergePayload = createMergeQueries(
          fullDailyPayload.bodyPayload,
          headerRowIndex - 1,
          destinationTabId
        );

        const failedPayload = createConditionalFormattingPayload(
          destinationTabId,
          fullDailyPayload,
          'failed'
        );
        const passedPayload = createConditionalFormattingPayload(
          destinationTabId,
          fullDailyPayload,
          'passed'
        );
        const skippedPayload = createConditionalFormattingPayload(
          destinationTabId,
          fullDailyPayload,
          'skipped'
        );

        const combinedPayload = {
          requests: [
            ...failedPayload.requests,
            ...passedPayload.requests,
            ...skippedPayload.requests,
          ],
        };

        const frozenRowPayload = await freezeRowsInSheet(
          destinationTabId,
          headerRowIndex - 1
        );

        const colorStylesPayload = await buildColorStylesPayload(
          destinationTabId,
          fullDailyPayload
        );

        const rowHeightPayload = await buildRowHeightPayload(
          destinationTabId,
          fullDailyPayload
        );

        const textStyle = await BuildTextStyles(
          destinationTabId,
          fullDailyPayload
        );
        const wrapStrategyPayload = await setTextWrappingToClip(
          destinationTabId,
          fullDailyPayload
        );

        const textAlignmentPayload = await createTextAlignmentPayload(
          destinationTabId,
          fullDailyPayload
        );

        const columnWidthPayload = await setColumnWidths(
          destinationTabId,
          fullDailyPayload
        );

        await writeToSheet(todaysTitle, fullDailyPayload.headerPayload);
        await writeToSheet(todaysTitle, fullDailyPayload.bodyPayload);
        await writeToSheet(todaysTitle, fullDailyPayload.footerPayload);
        await sendGridStyle(destinationTabId, fullDailyPayload);
        await batchUpdateMasterSheet(combinedPayload);
        await batchUpdateMasterSheet(frozenRowPayload);
        await batchUpdateMasterSheet(colorStylesPayload);
        await batchUpdateMasterSheet(rowHeightPayload);
        await batchUpdateMasterSheet(textStyle);
        await batchUpdateMasterSheet(wrapStrategyPayload);
        await batchUpdateMasterSheet(textAlignmentPayload);
        await batchUpdateMasterSheet(columnWidthPayload);

        await batchUpdateMasterSheet(rowMergePayload);

        if (maestro) {
        // Maestro-only extras: wider test name and error columns, grey "not run" rows,
        // and a thick line between flows. Cypress and Playwright Sheets never get these.
          const maestroStylePayload = buildMaestroSheetStyles(
            destinationTabId,
            fullDailyPayload
          );
          if (maestroStylePayload.requests.length > 0) {
            await batchUpdateMasterSheet(maestroStylePayload);
          }
        }
        console.info(
          chalk.green(
            tag
              ? `Daily Report created for ${todaysDate} in tab "${todaysTitle}".`
              : `Daily Report created for ${todaysDate}.`
          )
        );
      } catch (error) {
        // Best effort: remove the half-built tab so the next run is not blocked by it.
        await removeHalfBuiltTab(destinationTabId, todaysTitle);
        throw error;
      }
    }
  } catch (error) {
    console.error('Error in handleDailyReport:', error.message || error);
    throw error;
  }
};

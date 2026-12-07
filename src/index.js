import {
  handleSummary,
  handleWeeklySummary,
} from './sharedMethods/summaryHandler.js';
import { handleDailyReport } from './sharedMethods/dailyReportHandler.js';
import { doesTodaysReportExist } from './sharedMethods/dailyReportRequired.js';
import {
  isSummaryRequired,
  isWeeklySummaryRequired,
} from './sharedMethods/summaryRequired.js';
import chalk from 'chalk';
import {
  getFormattedMonth,
  getTodaysFormattedDate,
} from './sharedMethods/dateFormatting.js';
import { WEEKLY_SUMMARY_ENABLED } from '../constants.js';
import { buildDailyTitle } from './sharedMethods/dailyTitles.js';

const topLevelSpreadsheetData = {};
const summaryTabData = {};
const todaysReportData = {};
const lastMonthSheetValues = [];
const lastWeekSheetValues = [];
const weeklySummaryTabData = {};

export const dataObjects = {
  topLevelSpreadsheetData,
  summaryTabData,
  weeklySummaryTabData,
  todaysReportData,
  lastMonthSheetValues,
  lastWeekSheetValues,
};

/**
 * @constant {string} lastMonth - Formatted string representing the current month.
 * @constant {string} duplicateInstruction - Formatted string informing the usage of the 'duplicate' flag.
 * @constant {string} noSummaryMessage - Message indicating no summary is required.
 * @constant {string} noReportMessage - Message indicating today's report already exists.
 */
const lastMonth = getFormattedMonth('lastMonth');
const dailyduplicateInstruction = ` e.g. ${chalk.green(
  'qa-shadow-report --duplicate'
)}`;
const summaryDuplicateInstruction = ` ${chalk.green(
  'qa-shadow-report monthly-summary --duplicate'
)}`;
const weeklySummaryDuplicateInstruction = ` ${chalk.green(
  'qa-shadow-report weekly-summary --duplicate'
)}`;
const duplicateInstruction = ` If you would like to create a duplicate, use the optional flag ${chalk.green(
  '--duplicate'
)} in your reporting command,`;
const noSummaryMessage = chalk.yellow(
  `No ${lastMonth} summary required${duplicateInstruction}${summaryDuplicateInstruction}.`
);
const noWeeklySummaryMessage = chalk.yellow(
  `No weekly summary required${duplicateInstruction}${weeklySummaryDuplicateInstruction}.`
);
const noReportMessage = chalk.yellow(
  `Today\`s report already exists${duplicateInstruction}${dailyduplicateInstruction}.`
);
/**
 * Handles report and summary tasks based on pre-existing conditions.
 * - If the CSV option is selected, handles daily report creation immediately.
 * - Otherwise, checks if a summary or today's report is needed and processes accordingly.
 * - Logs informational messages if conditions for creating summaries or reports are not met.
 *
 * @async
 * @function main
 * @param {Object} options - Configuration options for generating reports.
 * @param {boolean} options.csv - If true, outputs in CSV format.
 * @param {boolean} options.duplicate - If true, allows creating a duplicate report for the day.
 * @param {boolean} options.cypress - If true, parses test result JSON in cypress format.
 * @param {boolean} options.playwright - If true, parses test result JSON in playwright format.
 * @param {boolean} [options.maestro] - If true, reads Maestro JUnit XML, step logs and flow YAML.
 * @param {string} [options.tag] - Sanitized --tag value. A tagged run makes only the tagged daily tab and skips the summaries.
 * @returns {Promise<void>} A promise that resolves when the operation completes.
 */
export const main = async ({
  csv,
  duplicate,
  cypress,
  playwright,
  maestro = false,
  tag,
}) => {
  try {
    if (csv) {
      await handleDailyReport({
        csv,
        duplicate,
        cypress,
        playwright,
        maestro,
        ...(tag ? { tag } : {}),
      });
      return;
    }

    // A failed summary must not stop the daily report from uploading. Each step
    // runs on its own, failures are collected, and the process exits 1 at the
    // end if any step failed.
    let failed = false;
    const runStep = async (errorLabel, step) => {
      try {
        return { ok: true, value: await step() };
      } catch (error) {
        failed = true;
        console.error(errorLabel, error.message || error);
        return { ok: false, value: undefined };
      }
    };

    // A tagged run is an experiment (for example "does this ticket's branch break
    // tests?"), so it never creates the official weekly or monthly summaries.
    let monthlyCheck = { ok: true, value: false };
    let weeklyCheck = { ok: true, value: false };
    if (tag) {
      console.info(
        chalk.yellow(
          `Tagged run (${tag}): the weekly and monthly summaries are skipped.`
        )
      );
    } else {
      monthlyCheck = await runStep('Monthly summary check failed:', () =>
        isSummaryRequired({ csv, duplicate })
      );
      weeklyCheck = await runStep('Weekly summary check failed:', () =>
        isWeeklySummaryRequired({ csv, duplicate })
      );
    }

    if (monthlyCheck.value) {
      await runStep('Monthly summary failed:', () =>
        handleSummary({ csv, duplicate, cypress, playwright })
      );
      // } else {
      //   console.info(noSummaryMessage);
    }

    let dailyReportFailed = false;
    const existsCheck = await runStep('Error occurred:', () =>
      tag ? doesTodaysReportExist({ tag }) : doesTodaysReportExist()
    );
    if (!existsCheck.ok) {
      dailyReportFailed = true;
    } else if (existsCheck.value && !duplicate) {
      console.info(
        tag
          ? chalk.yellow(
            `A report tab named "${buildDailyTitle({ date: getTodaysFormattedDate(), tag })}" already exists. If you would like to create a duplicate, use the optional flag ${chalk.green('--duplicate')} in your reporting command, e.g. ${chalk.green(`qa-shadow-report --tag ${tag} --duplicate`)}.`
          )
          : noReportMessage
      );
    } else {
      const daily = await runStep('Error occurred:', () =>
        handleDailyReport({
          csv,
          duplicate,
          cypress,
          playwright,
          maestro,
          ...(tag ? { tag } : {}),
        })
      );
      dailyReportFailed = !daily.ok;
    }

    if (WEEKLY_SUMMARY_ENABLED() && weeklyCheck.value) {
      if (dailyReportFailed) {
        // The weekly summary reads the daily tabs. Without today's tab it would
        // be incomplete, and a later run would see it as already done.
        console.warn(
          chalk.yellow(
            'Skipping the weekly summary because the daily report failed.'
          )
        );
      } else {
        await runStep('Weekly summary failed:', () =>
          handleWeeklySummary({ csv, duplicate, cypress, playwright })
        );
      }
      // } else {
      //   console.info(chalk.yellow(noWeeklySummaryMessage));
    }

    if (failed) {
      process.exit(1);
    }
  } catch (error) {
    console.error('Error occurred:', error.message || error);
    // Fail the process in every mode so CI does not report a failed run as green.
    process.exit(1);
  }
};

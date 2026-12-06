import { createSummaryTitle } from '../google/sheetDataMethods/createTabNames.js';
import { getExistingTabTitlesInRange } from '../google/sheetDataMethods/getSheetInfo.js';
import {
  getDayIndex,
  getFormattedMonth,
  getFormattedYear,
} from './dateFormatting.js';
import { createWeeklySummaryTitle } from '../sharedMethods/summaryHandler.js';
import { WEEK_START } from '../../constants.js';

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Checks whether a tab title is the given summary title or a copy of it.
 * Copies keep the original title and add a suffix that does not start with a
 * letter or digit, for example "-2" (made by hand) or "_153045" (made by
 * --duplicate). Matching ignores case and surrounding spaces.
 *
 * @param {string} title - A tab title from the spreadsheet.
 * @param {string} summaryTitle - The canonical summary title to look for.
 * @returns {boolean} True when the tab is the summary or a copy of it.
 */
export const isSummaryTitleOrCopy = (title, summaryTitle) => {
  if (typeof title !== 'string' || typeof summaryTitle !== 'string') {
    return false;
  }
  const expected = summaryTitle.trim();
  if (expected === '') return false;
  const pattern = new RegExp(`^${escapeRegExp(expected)}(?![A-Za-z0-9])`, 'i');
  return pattern.test(title.trim());
};

/**
 * Checks whether any daily report tab ("Nov 5, 2026") exists for a month and
 * year. Summary tabs such as "Monthly summary Nov 2026" do not count.
 *
 * @param {string[]} tabTitles - Array of existing tab titles.
 * @param {string} month - Short month name, for example "Nov".
 * @param {string|number} year - Four digit year.
 * @returns {boolean} True when at least one daily tab exists for that month.
 */
const hasDailyTabsForMonth = (tabTitles, month, year) => {
  const pattern = new RegExp(
    `^${escapeRegExp(month)} \\d{1,2}, ${escapeRegExp(String(year))}$`,
    'i'
  );
  return tabTitles.some((title) => pattern.test(title.trim()));
};

/**
 * Determines whether a summary is required based on the current day and
 * whether a new collection is needed.
 *
 * @param {Object} options - Configuration options for generating reports.
 * @param {boolean} options.csv - If true, outputs in CSV format.
 * @param {boolean} [options.duplicate] - If true, an existing summary does not block a new copy.
 * @returns {Promise<boolean>} True if a summary is required, false otherwise.
 */
export const isSummaryRequired = async (options = {}) => {
  if (options.csv) return false;
  try {
    const lastMonth = getFormattedMonth('lastMonth');
    const currentMonth = getFormattedMonth();

    let yearForSummary = getFormattedYear();
    if (currentMonth === 'Jan' && lastMonth === 'Dec') {
      yearForSummary = getFormattedYear('lastYear');
    }

    const targetSummaryTitle = createSummaryTitle(
      lastMonth,
      yearForSummary.toString()
    );

    const existingTabTitles = await getExistingTabTitlesInRange();

    if (!existingTabTitles) {
      return false;
    }

    // Only real daily tabs from last month can be summarised. A leftover
    // summary tab (for example an empty "Monthly summary Nov 2026-2") must not
    // make the tool think there is something to summarise.
    const dailyTabsExist = hasDailyTabsForMonth(
      existingTabTitles,
      lastMonth,
      yearForSummary
    );
    if (!dailyTabsExist) {
      return false;
    }

    // --duplicate skips the "already exists" check, like the daily report does.
    if (options.duplicate) {
      return true;
    }

    const summaryExists = existingTabTitles.some((title) =>
      isSummaryTitleOrCopy(title, targetSummaryTitle)
    );

    return !summaryExists;
  } catch (error) {
    console.error('Error in isSummaryRequired:', error);
    return false;
  }
};

/**
 * Determines whether a weekly summary is required based on the current week and
 * whether a new collection is needed.
 *
 * @param {Object} options - Configuration options for generating reports.
 * @param {boolean} options.csv - If true, outputs in CSV format.
 * @param {boolean} [options.duplicate] - If true, an existing summary does not block a new copy.
 * @returns {Promise<boolean>} True if a weekly summary is required, false otherwise.
 */
export const isWeeklySummaryRequired = async ({ csv, duplicate } = {}) => {
  if (csv) {
    return false;
  }
  try {
    const existingTabTitles = await getExistingTabTitlesInRange();

    return isWeeklySummaryNeeded(existingTabTitles, { duplicate });
  } catch (error) {
    console.error('Error in isWeeklySummaryRequired:', error);
    return false;
  }
};

/**
 * Checks if a new weekly summary is needed based on two conditions:
 * 1. If there are any sheets within the last week range
 * 2. If a weekly summary tab already exists for the current week
 *
 * @param {string[]} tabTitles - Array of existing tab titles.
 * @param {Object} [options] - Options.
 * @param {boolean} [options.duplicate] - If true, an existing summary does not block a new copy.
 * @returns {boolean} - True if a new weekly summary is needed, false otherwise.
 */
const isWeeklySummaryNeeded = (tabTitles, { duplicate } = {}) => {
  try {
    if (tabTitles.length === 0) {
      return false;
    }

    const now = new Date();
    const weekStartName = WEEK_START() || 'Monday';
    const startDate = new Date(now);
    startDate.setDate(
      now.getDate() - ((now.getDay() + 7 - getDayIndex(weekStartName)) % 7)
    );
    startDate.setHours(0, 0, 0, 0);

    const daysSinceStart = Math.floor(
      (now - startDate) / (1000 * 60 * 60 * 24)
    );
    const isEndOfWeek = daysSinceStart === 6; // 6 days after start (0-based: Mon=0, Sun=6)

    if (!isEndOfWeek) {
      return false;
    }
    const expectedSummaryTitle = createWeeklySummaryTitle();
    // console.log('[SUT DEBUG] isWeeklySummaryNeeded - expectedSummaryTitle:', expectedSummaryTitle);
    // console.log('[SUT DEBUG] isWeeklySummaryNeeded - tabTitles:', JSON.stringify(tabTitles));

    if (duplicate) {
      return true;
    }

    // A copy such as "<title>-2" or "<title>_153045" counts as existing.
    const summaryExists = tabTitles.some((title) =>
      isSummaryTitleOrCopy(title, expectedSummaryTitle)
    );
    return !summaryExists;
  } catch (error) {
    console.error('Error in isWeeklySummaryNeeded:', error);
    return false;
  }
};

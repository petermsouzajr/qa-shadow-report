import { getExistingTabTitlesInRange } from '../google/sheetDataMethods/getSheetInfo.js';
import { getTodaysFormattedDate } from './dateFormatting.js';
import { buildDailyTitle } from './dailyTitles.js';

/**
 * Asynchronously checks whether a report for today already exists.
 * It fetches all existing sheet titles and checks for a title that matches today's date.
 * With a tag, it looks for today's tagged tab ("Aug 20, 2026 - eng-12343") instead,
 * so a tagged run and the normal daily run never block each other.
 *
 * @async
 * @param {Object} [options] - Options.
 * @param {string} [options.tag] - A sanitized --tag value.
 * @returns {Promise<boolean>} Resolves to true if today's report exists, otherwise false.
 */
export const doesTodaysReportExist = async ({ tag } = {}) => {
  try {
    const existingTabTitles = await getExistingTabTitlesInRange();
    const todaysTitle = buildDailyTitle({
      date: getTodaysFormattedDate(),
      tag,
    });

    if (!tag) {
      return existingTabTitles.includes(todaysTitle);
    }
    // Google Sheets treats tab names as case-insensitive, so compare that way.
    const wanted = todaysTitle.toLowerCase();
    return existingTabTitles.some(
      (title) => title.trim().toLowerCase() === wanted
    );
  } catch (error) {
    console.error('Error checking if today\'s report exists:', error);
    throw error;
  }
};

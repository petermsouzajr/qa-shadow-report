import {
  getFormattedMonth,
  getPreviousMonthsYear,
} from '../../sharedMethods/dateFormatting.js';

/**
 * Creates a title for a summary report based on the previous month and year.
 * @param {string} [lastMonthArg] - Short month name to use. Defaults to last month.
 * @param {string|number} [yearArg] - Year to use. Defaults to last month's year.
 * @returns {string} The title for the summary report.
 */
export const createSummaryTitle = (lastMonthArg, yearArg) => {
  try {
    const lastMonth = lastMonthArg || getFormattedMonth('lastMonth');
    const currentMonth = getFormattedMonth();
    const previousMonthsYear =
      yearArg !== undefined && yearArg !== null && yearArg !== ''
        ? String(yearArg)
        : getPreviousMonthsYear(currentMonth);

    if (!lastMonth || !previousMonthsYear) {
      throw new Error(
        'Could not generate summary title due to date formatting error.'
      );
    }

    return `Monthly summary ${lastMonth} ${previousMonthsYear}`;
  } catch (error) {
    console.error('Error in createSummaryTitle:', error);
    throw error;
  }
};

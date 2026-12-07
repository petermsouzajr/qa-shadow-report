/**
 * Naming rules for daily report tabs (and CSV files), including the optional
 * `--tag <value>` suffix, for example "Aug 20, 2026 - eng-12343".
 */

/** Text between the date and the tag in a tagged daily title. */
export const TAG_SEPARATOR = ' - ';

/** Google Sheets does not allow a tab title longer than this. */
export const MAX_TAB_TITLE_LENGTH = 100;

/** Room kept for the "_HHmmss" suffix that --duplicate adds. */
const DUPLICATE_SUFFIX_RESERVE = '_HHmmss'.length;

const DISALLOWED_TAG_CHARACTERS = /[^A-Za-z0-9._-]/g;

/** A daily title that carries a tag: "Aug 20, 2026 - eng-12343" (plus any suffix). */
const TAGGED_DAILY_TITLE = /^[A-Z][a-z]{2} \d{1,2}, \d{4} - /;

/**
 * Cleans a --tag value: trims it and keeps only letters, digits, "-", "_" and ".".
 *
 * @param {string} rawTag - The value typed after --tag.
 * @returns {string} The cleaned tag.
 * @throws {Error} If nothing usable is left.
 */
export const sanitizeTag = (rawTag) => {
  const cleaned = String(rawTag ?? '')
    .trim()
    .replace(DISALLOWED_TAG_CHARACTERS, '');
  if (cleaned === '') {
    throw new Error(
      `The --tag value "${String(rawTag ?? '').trim()}" has no usable characters. Use letters, digits, "-", "_" or ".", for example --tag eng-12343.`
    );
  }
  return cleaned;
};

/**
 * The longest tag that still fits in a tab title, leaving room for the date,
 * the separator, and the "_HHmmss" suffix that --duplicate adds.
 *
 * @param {string} dateText - The date part of the title, e.g. "Aug 20, 2026".
 * @returns {number} Maximum number of tag characters.
 */
export const getMaxTagLength = (dateText) =>
  MAX_TAB_TITLE_LENGTH -
  dateText.length -
  TAG_SEPARATOR.length -
  DUPLICATE_SUFFIX_RESERVE;

/**
 * Builds the title of a daily tab (or CSV file name without extension).
 * The tag is cut if needed so the whole title, even with the duplicate
 * suffix, stays within Google Sheets' 100 character limit.
 *
 * @param {Object} parts - Title parts.
 * @param {string} parts.date - Today's date text, e.g. "Aug 20, 2026".
 * @param {string} [parts.tag] - A sanitized tag.
 * @param {boolean} [parts.duplicate] - Adds the "_HHmmss" suffix.
 * @param {string} [parts.time] - The HHmmss text used when duplicate is true.
 * @returns {string} The title.
 */
export const buildDailyTitle = ({ date, tag, duplicate = false, time = '' }) => {
  let title = date;
  if (tag) {
    const fittedTag = tag.slice(0, Math.max(1, getMaxTagLength(date)));
    title = `${date}${TAG_SEPARATOR}${fittedTag}`;
  }
  return duplicate ? `${title}_${time}` : title;
};

/**
 * Tells whether a tab title is a tagged daily tab such as
 * "Aug 20, 2026 - eng-12343" or "Aug 20, 2026 - eng-12343_153045".
 * Summaries ignore these tabs.
 *
 * @param {string} title - A tab title.
 * @returns {boolean} True for tagged daily tabs.
 */
export const isTaggedDailyTitle = (title) =>
  typeof title === 'string' && TAGGED_DAILY_TITLE.test(title.trim());

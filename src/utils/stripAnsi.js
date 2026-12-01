/**
 * Removes ANSI/VT escape sequences from a string (for example Playwright
 * expect() color codes in error messages).
 * @param {string} value - The raw string that may contain escape codes.
 * @returns {string} The string with escape sequences removed, or the original
 * value when it is not a string.
 */
export const stripAnsi = (value) => {
  if (typeof value !== 'string' || value.length === 0) {
    return value;
  }

  return value.replace(
    // CSI / OSC / other common terminal escape sequences
    // eslint-disable-next-line no-control-regex
    /[\u001B\u009B][[\]()#;?]*(?:(?:(?:(?:;[-a-zA-Z\d/#&.:=?%@~_]+)*|[a-zA-Z\d]+(?:;[-a-zA-Z\d/#&.:=?%@~_]*)*)?(?:\u0007|\u001B\u005C|\u009C))|(?:\d{1,4}(?:;\d{0,4})*)?[\dA-PR-TZcf-nq-uy=><~])/g,
    '',
  );
};

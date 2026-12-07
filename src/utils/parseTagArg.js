import { sanitizeTag } from '../sharedMethods/dailyTitles.js';

const MISSING_VALUE_MESSAGE =
  'The --tag flag needs a value, for example --tag eng-12343 or --tag=eng-12343.';

/**
 * Finds `--tag <value>` or `--tag=<value>` in the command line arguments.
 * The tag and its value are removed from the returned list, so a value such as
 * "pw" is never mistaken for a framework name.
 *
 * @param {string[]} args - Command line arguments (without node and the script).
 * @returns {{ tag: (string|undefined), rawTag: (string|undefined), args: string[] }}
 *   The cleaned tag (undefined when --tag is not used), the value as typed, and
 *   the remaining arguments.
 * @throws {Error} When the value is missing, empty, used twice, or has no usable characters.
 */
export const parseTagArg = (args) => {
  const rest = [];
  let rawTag;
  let seen = false;

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    const isEqualsForm = typeof arg === 'string' && arg.startsWith('--tag=');
    if (arg !== '--tag' && !isEqualsForm) {
      rest.push(arg);
      continue;
    }
    if (seen) {
      throw new Error('Use --tag only once.');
    }
    seen = true;

    let value;
    if (isEqualsForm) {
      value = arg.slice('--tag='.length);
    } else {
      value = args[i + 1];
      i++;
    }
    if (
      typeof value !== 'string' ||
      value.trim() === '' ||
      value.trim().startsWith('--')
    ) {
      throw new Error(MISSING_VALUE_MESSAGE);
    }
    rawTag = value;
  }

  if (!seen) {
    return { tag: undefined, rawTag: undefined, args: rest };
  }
  return { tag: sanitizeTag(rawTag), rawTag, args: rest };
};

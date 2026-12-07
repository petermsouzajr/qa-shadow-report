import {
  TAG_SEPARATOR,
  MAX_TAB_TITLE_LENGTH,
  sanitizeTag,
  getMaxTagLength,
  buildDailyTitle,
  isTaggedDailyTitle,
} from './dailyTitles.js';

describe('sanitizeTag', () => {
  it('keeps letters, digits, dash, underscore and dot', () => {
    expect(sanitizeTag('eng-12343')).toBe('eng-12343');
    expect(sanitizeTag('ENG_1.2-3')).toBe('ENG_1.2-3');
  });

  it('trims the value', () => {
    expect(sanitizeTag('  eng-1  ')).toBe('eng-1');
  });

  it('removes characters that are not allowed', () => {
    expect(sanitizeTag('eng 123/feature!')).toBe('eng123feature');
    expect(sanitizeTag('a,b;c:d')).toBe('abcd');
  });

  it.each(['', '   ', '!!!', '/ /', '\n'])(
    'rejects %j because nothing usable is left',
    (value) => {
      expect(() => sanitizeTag(value)).toThrow(/no usable characters/);
    }
  );
});

describe('buildDailyTitle', () => {
  const date = 'Aug 20, 2026';

  it('returns just the date without a tag (unchanged daily title)', () => {
    expect(buildDailyTitle({ date })).toBe('Aug 20, 2026');
  });

  it('adds the tag after " - "', () => {
    expect(TAG_SEPARATOR).toBe(' - ');
    expect(buildDailyTitle({ date, tag: 'eng-12343' })).toBe(
      'Aug 20, 2026 - eng-12343'
    );
  });

  it('adds the usual timestamp suffix for duplicates, with and without a tag', () => {
    expect(buildDailyTitle({ date, duplicate: true, time: '153045' })).toBe(
      'Aug 20, 2026_153045'
    );
    expect(
      buildDailyTitle({ date, tag: 'eng-12343', duplicate: true, time: '153045' })
    ).toBe('Aug 20, 2026 - eng-12343_153045');
  });

  it('keeps the whole title within 100 characters, even with the duplicate suffix', () => {
    const longTag = 'x'.repeat(500);
    const plain = buildDailyTitle({ date, tag: longTag });
    const duplicate = buildDailyTitle({
      date,
      tag: longTag,
      duplicate: true,
      time: '153045',
    });
    expect(plain.length).toBeLessThanOrEqual(MAX_TAB_TITLE_LENGTH);
    expect(duplicate.length).toBeLessThanOrEqual(MAX_TAB_TITLE_LENGTH);
    expect(duplicate.length).toBe(MAX_TAB_TITLE_LENGTH);
    expect(duplicate.startsWith(plain)).toBe(true);
  });

  it('cuts the tag the same way with and without --duplicate', () => {
    const longTag = 'y'.repeat(200);
    const cut = getMaxTagLength(date);
    expect(buildDailyTitle({ date, tag: longTag })).toBe(
      `${date}${TAG_SEPARATOR}${'y'.repeat(cut)}`
    );
  });

  it('does not cut a tag that fits', () => {
    const tag = 'z'.repeat(getMaxTagLength(date));
    expect(buildDailyTitle({ date, tag })).toBe(`${date} - ${tag}`);
  });
});

describe('isTaggedDailyTitle', () => {
  it.each([
    'Aug 20, 2026 - eng-12343',
    'Aug 20, 2026 - eng-12343_153045',
    'Dec 7, 2026 - a',
  ])('%j is a tagged daily tab', (title) => {
    expect(isTaggedDailyTitle(title)).toBe(true);
  });

  it.each([
    'Aug 20, 2026',
    'Aug 20, 2026_153045',
    'Aug 20, 2026-2',
    'Monthly summary Aug 2026',
    'Weekly Summary Monday Aug 17-23 2026',
    'Sheet1',
    '',
    undefined,
  ])('%j is not a tagged daily tab', (title) => {
    expect(isTaggedDailyTitle(title)).toBe(false);
  });
});

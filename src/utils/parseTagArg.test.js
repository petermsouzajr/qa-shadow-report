import { parseTagArg } from './parseTagArg.js';

describe('parseTagArg', () => {
  it('returns no tag and the same arguments when --tag is not used', () => {
    expect(parseTagArg(['playwright', '--csv'])).toEqual({
      tag: undefined,
      rawTag: undefined,
      args: ['playwright', '--csv'],
    });
  });

  it('reads "--tag value"', () => {
    const result = parseTagArg(['playwright', '--tag', 'eng-12343']);
    expect(result.tag).toBe('eng-12343');
    expect(result.args).toEqual(['playwright']);
  });

  it('reads "--tag=value"', () => {
    const result = parseTagArg(['--tag=eng-12343', 'cypress']);
    expect(result.tag).toBe('eng-12343');
    expect(result.args).toEqual(['cypress']);
  });

  it('works in any position next to other flags', () => {
    const result = parseTagArg([
      'maestro',
      'todays-report',
      '--duplicate',
      '--tag',
      'eng-1',
      '--csv',
    ]);
    expect(result.tag).toBe('eng-1');
    expect(result.args).toEqual(['maestro', 'todays-report', '--duplicate', '--csv']);
  });

  it('does not leave the tag value in the arguments, so "pw" is never read as a framework', () => {
    const result = parseTagArg(['cypress', '--tag', 'pw']);
    expect(result.tag).toBe('pw');
    expect(result.args).toEqual(['cypress']);
    expect(parseTagArg(['cypress', '--tag=maestro']).args).toEqual(['cypress']);
  });

  it('sanitizes the value and keeps what was typed', () => {
    const result = parseTagArg(['pw', '--tag', ' eng 123! ']);
    expect(result.tag).toBe('eng123');
    expect(result.rawTag).toBe(' eng 123! ');
  });

  it('accepts "--tag=" values that contain "="', () => {
    expect(parseTagArg(['--tag=a=b']).tag).toBe('ab');
  });

  it.each([
    [['pw', '--tag']],
    [['pw', '--tag', '--csv']],
    [['pw', '--tag', '--duplicate', 'x']],
    [['pw', '--tag=']],
    [['pw', '--tag=   ']],
    [['pw', '--tag', '']],
    [['pw', '--tag', '   ']],
    [['pw', '--tag=--csv']],
  ])('%j is a clear "needs a value" error', (args) => {
    expect(() => parseTagArg(args)).toThrow(/--tag flag needs a value/);
  });

  it('rejects a value with no usable characters', () => {
    expect(() => parseTagArg(['pw', '--tag', '!!!'])).toThrow(
      /no usable characters/
    );
  });

  it('rejects --tag used twice', () => {
    expect(() => parseTagArg(['pw', '--tag', 'a', '--tag=b'])).toThrow(
      /only once/
    );
  });

  it('ignores flags that only start with the same letters', () => {
    expect(parseTagArg(['pw', '--tagged']).tag).toBeUndefined();
  });
});

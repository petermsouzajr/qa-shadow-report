import { test, expect } from '@playwright/test';

// File-level tests (no test.describe). These are dropped by qa-shadow-report 2.1.9.
test('passes at file level [smoke] [billing]', async () => {
  expect(1).toBe(1);
});

test('fails at file level', async () => {
  expect(true).toBe(false);
});

test('passes at file level with native tags', {
  tag: ['@regression', '@platform'],
}, async () => {
  expect(1).toBe(1);
});

// Exactly one describe deep. 2.1.9 keeps only these (2 projects => 2 CSV rows).
test.describe('one describe deep', () => {
  test('passes in one describe', async () => {
    expect(1).toBe(1);
  });
});

// Nested describes. These are also dropped by 2.1.9.
test.describe('outer suite', () => {
  test.describe('inner suite', () => {
    test('passes in nested describe [regression] [platform]', async () => {
      expect(1).toBe(1);
    });

    // Fails on the first attempt, passes on retry => Playwright status "flaky".
    test('flaky in nested describe', async () => {
      if (test.info().retry === 0) {
        expect(true).toBe(false);
      }
      expect(1).toBe(1);
    });

    test('skipped in nested describe', async () => {
      test.skip();
    });
  });
});

// Describe and test both carry tags; both team and category values must appear.
test.describe('shared work [billing] [smoke]', () => {
  test('covers both owners [platform] [regression]', async () => {
    expect(1).toBe(1);
  });
});

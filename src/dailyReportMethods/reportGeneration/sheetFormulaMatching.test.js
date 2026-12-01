import {
  buildFormulas,
  generateReport,
} from './reportGenerationHelpers.js';
import {
  cellHasExactToken,
  countExactTokenAndStateFormula,
  countExactTokenFormula,
  countExactTokens,
  escapeSheetsFormulaString,
  escapeSheetsRegex,
  sheetsExactTokenMatch,
} from './sheetFormulaMatching.js';

describe('sheetFormulaMatching', () => {
  describe('escape helpers', () => {
    it('escapes regex special characters', () => {
      expect(escapeSheetsRegex('api.v2')).toBe('api\\.v2');
      expect(escapeSheetsRegex('team+')).toBe('team\\+');
      expect(escapeSheetsRegex('cost($)')).toBe('cost\\(\\$\\)');
    });

    it('escapes double quotes for Sheets string literals', () => {
      expect(escapeSheetsFormulaString('team"x')).toBe('team""x');
    });
  });

  describe('cellHasExactToken', () => {
    it('matches a single tag exactly and is case-insensitive', () => {
      expect(cellHasExactToken('api', 'api')).toBe(true);
      expect(cellHasExactToken('API', 'api')).toBe(true);
      expect(cellHasExactToken('api', 'API')).toBe(true);
    });

    it('does not let api also match api-gateway', () => {
      expect(cellHasExactToken('api-gateway', 'api')).toBe(false);
      expect(cellHasExactToken('api', 'api-gateway')).toBe(false);
    });

    it('counts a multi-team cell under each of its teams', () => {
      expect(cellHasExactToken('api,api-gateway', 'api')).toBe(true);
      expect(cellHasExactToken('api,api-gateway', 'api-gateway')).toBe(true);
      expect(cellHasExactToken(' api , api-gateway ', 'api')).toBe(true);
      expect(cellHasExactToken('billing, platform', 'platform')).toBe(true);
    });

    it('matches team names that contain spaces or regex special characters', () => {
      expect(cellHasExactToken('Team Alpha,Other', 'Team Alpha')).toBe(true);
      expect(cellHasExactToken('cost($),other', 'cost($)')).toBe(true);
      expect(cellHasExactToken('api.v2', 'apiXv2')).toBe(false);
    });

    it('returns false for empty values', () => {
      expect(cellHasExactToken('', 'api')).toBe(false);
      expect(cellHasExactToken('api', '')).toBe(false);
      expect(cellHasExactToken(null, 'api')).toBe(false);
    });
  });

  describe('generated Sheets formulas', () => {
    const range = 'F8:F20';
    const stateRange = 'I8:I20';

    it('builds a REGEXMATCH that anchors the token between commas or ends', () => {
      expect(sheetsExactTokenMatch(range, 'api')).toBe(
        'REGEXMATCH(F8:F20,"(?i)(^|,)\\s*"&"api"&"\\s*(,|$)")'
      );
    });

    it('regex-escapes special characters in the token', () => {
      expect(sheetsExactTokenMatch(range, 'api.v2')).toContain('"api\\.v2"');
      expect(sheetsExactTokenMatch(range, 'team+')).toContain('"team\\+"');
    });

    it('formula-escapes quotes in the token', () => {
      expect(sheetsExactTokenMatch(range, 'team"x')).toContain('"team""x"');
    });

    it('wraps the match in SUMPRODUCT for totals and passed counts', () => {
      expect(countExactTokenFormula(range, 'api')).toBe(
        'SUMPRODUCT(--(REGEXMATCH(F8:F20,"(?i)(^|,)\\s*"&"api"&"\\s*(,|$)")))'
      );
      expect(countExactTokenAndStateFormula(range, 'api', stateRange, 'passed')).toBe(
        'SUMPRODUCT(--(REGEXMATCH(F8:F20,"(?i)(^|,)\\s*"&"api"&"\\s*(,|$)")*(I8:I20="passed")))'
      );
    });
  });

  describe('equivalent JS evaluation of the formula logic', () => {
    // Stand-in for evaluating the generated Sheets formulas. The regex is
    // the same pattern the formula uses (case-insensitive, comma-delimited,
    // optional spaces). This was not run in a live Google Sheet.
    const sheetsStyleMatch = (cell, token) => {
      const escaped = escapeSheetsRegex(token);
      return new RegExp(`(^|,)\\s*${escaped}\\s*(,|$)`, 'i').test(String(cell ?? ''));
    };

    it('agrees with cellHasExactToken for api vs api-gateway and multi-value cells', () => {
      const cases = [
        ['api', 'api', true],
        ['API', 'api', true],
        ['api-gateway', 'api', false],
        ['api,api-gateway', 'api', true],
        ['api,api-gateway', 'api-gateway', true],
        ['api, api-gateway', 'api-gateway', true],
        ['Team Alpha,Other', 'Team Alpha', true],
        ['api.v2', 'api.v2', true],
        ['apiXv2', 'api.v2', false],
        ['cost($)', 'cost($)', true],
      ];

      for (const [cell, token, expected] of cases) {
        expect(sheetsStyleMatch(cell, token)).toBe(expected);
        expect(cellHasExactToken(cell, token)).toBe(expected);
      }
    });

    it('counts a multi-team passed row under each team once, and not under a prefix name', () => {
      const cells = ['api', 'api-gateway', 'api,api-gateway', 'billing'];
      const states = ['passed', 'passed', 'failed', 'passed'];

      expect(countExactTokens(cells, 'api')).toBe(2);
      expect(countExactTokens(cells, 'api-gateway')).toBe(2);
      expect(countExactTokens(cells, 'api', states, 'passed')).toBe(1);
      expect(countExactTokens(cells, 'api-gateway', states, 'passed')).toBe(1);
      expect(countExactTokens(cells, 'billing', states, 'passed')).toBe(1);
    });
  });
});

describe('buildFormulas exact token matching', () => {
  const formulas = buildFormulas('api', 8, 20, 12, 'F', 'I');

  it('replaces the wildcard COUNTIFS team/type/category formula with exact-token SUMPRODUCT', () => {
    const passed = 'SUMPRODUCT(--(REGEXMATCH(F8:F20,"(?i)(^|,)\\s*"&"api"&"\\s*(,|$)")*(I8:I20="passed")))';
    const total = 'SUMPRODUCT(--(REGEXMATCH(F8:F20,"(?i)(^|,)\\s*"&"api"&"\\s*(,|$)")))';
    expect(formulas['formula tests passed']).toBe(
      `=${passed}&" of "&${total}&"  -  "&"("&ROUND(${passed}/(${total}) * 100)&"%)"`
    );
    expect(formulas['formula tests passed']).not.toContain('COUNTIFS');
    expect(formulas['formula tests passed']).not.toContain('*api*');
  });

  it('leaves state formulas (passed, skipped, total) on COUNTIFS of the state column', () => {
    expect(formulas['formula base']).toContain('COUNTIFS(I8:I20, "*api*")');
    expect(formulas['formula skipped/pending']).toContain('<>*passed*');
    expect(formulas['formula total']).toBe('=ROWS(I8:I20)');
  });

  it('keeps the same output shape for a single-tag passed-of-total metric', () => {
    expect(formulas['formula tests passed']).toMatch(
      /^=.+&" of "&.+&"  -  "&"\("&ROUND\(.+\/\(.+\) \* 100\)&"%\)"$/
    );
  });

  it('escapes regex special characters when the token is a team name like api.v2', () => {
    const special = buildFormulas('api.v2', 8, 20, 12, 'F', 'I');
    expect(special['formula tests passed']).toContain('"api\\.v2"');
    expect(special['formula tests passed']).not.toContain('"api.v2"');
  });
});

describe('generateReport exact token membership', () => {
  it('does not create an api metric when only api-gateway is present', () => {
    const report = generateReport(
      ['api', 'api-gateway'],
      [['api-gateway', 'Test 1', 'Passed']],
      0,
      true
    );
    expect(report).toEqual([
      ['# api-gateway tests passed', 'api-gateway formula tests passed'],
    ]);
  });

  it('creates a metric for each team in a comma-joined cell', () => {
    const report = generateReport(
      ['api', 'api-gateway'],
      [['api,api-gateway', 'Test 1', 'Passed']],
      0,
      true
    );
    expect(report).toEqual([
      ['# api tests passed', 'api formula tests passed'],
      ['# api-gateway tests passed', 'api-gateway formula tests passed'],
    ]);
  });

  it('matches a single existing tag the same way as before', () => {
    const report = generateReport(
      ['Unit', 'Integration'],
      [['Unit', 'Test 1', 'Passed']],
      0,
      false
    );
    expect(report).toEqual([
      ['# Unit tests passed', 'Unit formula tests passed'],
    ]);
  });

  it('is case-insensitive when deciding whether a metric row should appear', () => {
    const report = generateReport(
      ['api'],
      [['API', 'Test 1', 'Passed']],
      0,
      true
    );
    expect(report).toEqual([['# api tests passed', 'api formula tests passed']]);
  });
});

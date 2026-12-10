import { jest } from '@jest/globals';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { transformMaestroToFriendlyFormat } from './convertMaestro.js';
import { buildDailyPayload } from '../dailyReportMethods/reportGeneration/buildDailyPayload.js';

/**
 * The Maestro flow header works like a Cypress describe: its team, category, tags
 * and name: apply to every labeled check, and labels add more on top.
 * These tests write tiny flows to a temp folder and run the real conversion.
 */

const COLUMNS = { spec: 1, testName: 2, category: 4, team: 5, state: 8, caseId: 9, error: 10 };

let tmpDir;
let infoSpy;
let warnSpy;
let previousConfig;

const yamlHeader = ({ name, team, category, caseId, tags }) => {
  const lines = ['appId: health.oog.app'];
  if (name) lines.push('name: ' + name);
  if (tags) lines.push('tags:', ...tags.map((t) => '  - ' + t));
  if (team || category || caseId) {
    lines.push('properties:');
    if (team) lines.push('  team: ' + team);
    if (category) lines.push('  category: ' + category);
    if (caseId) lines.push('  caseId: ' + caseId);
  }
  return lines.join('\n');
};

/**
 * Writes one flow (YAML, JUnit report and step log) and returns the report rows.
 * Each step is { label } for a labeled step that passes, { label, fail: true } for
 * a labeled failure, or { unlabeledFail: true } for an unlabeled step that fails.
 */
const run = async ({ header, steps = [], flowFile = 'profile' }) => {
  const flowName = header.name || flowFile;
  const yamlSteps = steps.map((s) =>
    s.label
      ? '- assertVisible:\n    text: "x"\n    label: ' + JSON.stringify(s.label)
      : '- tapOn: "Missing"'
  );
  const flowDir = path.join(tmpDir, 'maestro/mobile/profile');
  fs.mkdirSync(flowDir, { recursive: true });
  fs.writeFileSync(
    path.join(flowDir, flowFile + '.yaml'),
    yamlHeader(header) + '\n---\n' + yamlSteps.join('\n') + '\n'
  );

  const failed = steps.some((s) => s.fail || s.unlabeledFail);
  const props = ['team', 'category', 'caseId']
    .filter((key) => header[key])
    .map((key) => '<property name="' + key + '" value="' + header[key] + '"/>');
  if (header.tags) props.push('<property name="tags" value="' + header.tags.join(',') + '"/>');
  const properties = props.length ? '<properties>' + props.join('') + '</properties>' : '';
  const status = failed ? 'ERROR' : 'SUCCESS';
  const failure = failed ? '<failure>step failed</failure>' : '';
  const results = path.join(tmpDir, 'maestro-results');
  fs.mkdirSync(path.join(results, 'session', flowName), { recursive: true });
  fs.writeFileSync(
    path.join(results, 'report.xml'),
    '<?xml version="1.0"?><testsuites><testsuite name="s"><testcase id="' + flowName +
      '" name="' + flowName + '" file="maestro/mobile/profile/' + flowFile + '.yaml" time="1" status="' +
      status + '">' + properties + failure + '</testcase></testsuite></testsuites>'
  );

  const commands = [];
  for (const step of steps) {
    if (step.unlabeledFail) {
      commands.push({
        command: { tapOnElement: {} },
        metadata: { status: 'FAILED', duration: 10, depth: 0, error: { message: 'step failed' } },
      });
      break;
    }
    commands.push({
      command: { assertConditionCommand: { label: step.label } },
      metadata: step.fail
        ? { status: 'FAILED', duration: 10, depth: 0, error: { message: 'step failed' } }
        : { status: 'COMPLETED', duration: 10, depth: 0 },
    });
    if (step.fail) break;
  }
  fs.writeFileSync(path.join(results, 'session', flowName, 'commands.json'), JSON.stringify(commands));

  const testPayload = transformMaestroToFriendlyFormat({
    reportPath: path.join(results, 'report.xml'),
    outputDir: results,
    flowsDir: null,
    projectRoot: tmpDir,
  });
  const { bodyPayload } = await buildDailyPayload(testPayload, false, { keepTestOrder: true });
  return bodyPayload.map((row) =>
    Object.fromEntries(Object.entries(COLUMNS).map(([key, index]) => [key, row[index]]))
  );
};

describe('Maestro flow header works like a describe', () => {
  beforeAll(() => {
    previousConfig = globalThis.shadowConfigDetails;
    globalThis.shadowConfigDetails = {
      teamNames: ['ProfileCrafters', 'DataTeam', 'AuthGatekeepers'],
      testTypes: ['mobile'],
      testCategories: ['smoke', 'regression', 'usability'],
    };
  });
  afterAll(() => {
    globalThis.shadowConfigDetails = previousConfig;
  });
  beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qasr-maestro-header-'));
    infoSpy = jest.spyOn(console, 'info').mockImplementation(() => {});
    warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => {
    infoSpy.mockRestore();
    warnSpy.mockRestore();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  const header = { name: 'Profile', team: 'ProfileCrafters', category: 'smoke' };

  it('gives a label with no tags of its own the header team, category and name', async () => {
    const rows = await run({ header, steps: [{ label: 'shows the avatar [C301]' }] });
    expect(rows).toEqual([
      expect.objectContaining({
        spec: 'profile',
        testName: 'Profile shows the avatar',
        category: 'smoke',
        team: 'ProfileCrafters',
        caseId: 'C301',
        state: 'passed',
      }),
    ]);
  });

  it('adds a category from the label on top of the header category', async () => {
    const rows = await run({
      header,
      steps: [{ label: 'edit saves the name [C302][usability]' }],
    });
    expect(rows[0].category).toBe('smoke,usability');
    expect(rows[0].team).toBe('ProfileCrafters');
    expect(rows[0].testName).toBe('Profile edit saves the name');
  });

  it('adds a team from the label on top of the header team and never removes it', async () => {
    const rows = await run({
      header,
      steps: [{ label: 'sends the usage event [C304][DataTeam]' }],
    });
    expect(rows[0].team).toBe('ProfileCrafters,DataTeam');
    expect(rows[0].testName).toBe('Profile sends the usage event');
  });

  it('drops the double space when a tag sits in the middle of a label', async () => {
    const rows = await run({
      header,
      steps: [{ label: 'sends [DataTeam] the usage event [C304]' }],
    });
    expect(rows[0].testName).toBe('Profile sends the usage event');
    expect(rows[0].team).toBe('ProfileCrafters,DataTeam');
  });

  it('counts a team or category only once when the label repeats the header', async () => {
    const rows = await run({
      header,
      steps: [
        { label: '[ProfileCrafters][smoke] repeats the header [C305]' },
        { label: '[profilecrafters] repeats it in lower case [C306]' },
      ],
    });
    expect(rows.map((r) => r.team)).toEqual(['ProfileCrafters', 'ProfileCrafters']);
    expect(rows.map((r) => r.category)).toEqual(['smoke', 'smoke']);
  });

  it('leaves existing labels that carry their own team and category unchanged', async () => {
    const rows = await run({
      header: { team: 'ProfileCrafters', category: 'regression' },
      steps: [{ label: '[ProfileCrafters][regression][C1] signs in' }],
    });
    expect(rows[0]).toEqual(
      expect.objectContaining({
        team: 'ProfileCrafters',
        category: 'regression',
        caseId: 'C1',
        testName: 'signs in',
      })
    );
  });

  it('adds flow tags: to every labeled row', async () => {
    const rows = await run({
      header: { name: 'Profile', team: 'ProfileCrafters', tags: ['usability'] },
      steps: [{ label: 'shows the avatar [C301][smoke]' }],
    });
    expect(rows[0].category).toBe('usability,smoke');
  });

  it('does not copy the header caseId to labeled rows', async () => {
    const rows = await run({
      header: { ...header, caseId: 'C100' },
      steps: [{ label: 'has its own id [C301]' }, { label: 'has no id at all' }],
    });
    expect(rows.map((r) => r.caseId)).toEqual(['C301', '']);
  });

  it('prefixes the name only when the YAML sets name:', async () => {
    const named = await run({ header, steps: [{ label: 'shows the avatar [C301]' }] });
    expect(named[0].testName).toBe('Profile shows the avatar');

    // No name: in the header, so the flow's name is just the file name. No prefix.
    const unnamed = await run({
      header: { team: 'ProfileCrafters', category: 'smoke' },
      steps: [{ label: 'shows the avatar [C301]' }],
      flowFile: 'profile-flow',
    });
    expect(unnamed[0].testName).toBe('shows the avatar');
    expect(unnamed[0].team).toBe('ProfileCrafters');
  });

  it('keeps the flow name for a label that is only tags', async () => {
    const rows = await run({ header, steps: [{ label: '[C301]' }] });
    expect(rows[0].testName).toBe('Profile');
    expect(rows[0].caseId).toBe('C301');
  });

  it('does not let a tag like [v2] in flow tags: steal the case ID', async () => {
    const rows = await run({
      header: { ...header, tags: ['v2'] },
      steps: [{ label: 'shows the avatar [C301]' }],
    });
    expect(rows[0].caseId).toBe('C301');
  });

  it('keeps the unlabeled-failure row as before: header team, category and caseId, no name prefix', async () => {
    const rows = await run({
      header: { ...header, caseId: 'C100' },
      steps: [{ label: 'shows the avatar [C301]' }, { unlabeledFail: true }, { label: 'later [C302]' }],
    });
    const failureRow = rows.find((r) => r.testName.startsWith('unlabeled step failed'));
    expect(failureRow).toEqual(
      expect.objectContaining({
        testName: 'unlabeled step failed in Profile',
        team: 'ProfileCrafters',
        category: 'smoke',
        caseId: 'C100',
        state: 'failed',
      })
    );
    // The labeled rows around it still follow the new rule.
    expect(rows.find((r) => r.caseId === 'C302')).toEqual(
      expect.objectContaining({ testName: 'Profile later', state: 'not run' })
    );
  });

  it('keeps flow mode (no labels) as before: one row with header team, category and caseId', async () => {
    const rows = await run({ header: { ...header, caseId: 'C100' }, steps: [] });
    expect(rows).toEqual([
      expect.objectContaining({
        testName: 'Profile',
        team: 'ProfileCrafters',
        category: 'smoke',
        caseId: 'C100',
      }),
    ]);
  });
});

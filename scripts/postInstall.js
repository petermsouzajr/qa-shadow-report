#!/usr/bin/env node

import fs from 'fs';
import { execSync } from 'child_process';
import readline from 'readline';
import chalk from 'chalk';
import path from 'path';
import { isProjectConfigured } from './configuredStatus.js';
import { getModulePaths, findProjectRoot } from '../src/utils/projectPaths.js';

const { dirname: __dirname } = getModulePaths(import.meta.url);

// Get the directory name of the current script
const configFileName = 'shadowReportConfig.js';

const projectRootPath = findProjectRoot(__dirname) || process.cwd() || __dirname;

if (!projectRootPath) {
  console.error('Error: Could not determine the project root path.');
  process.exit(1);
}

const configFilePath = path.join(projectRootPath, configFileName);
const isConfiguredFilePath = path.join(__dirname, 'configuredStatus.js');
const isConfigured = isProjectConfigured();
const packages = ['mochawesome', 'mochawesome-merge'];
const setupLink =
  'https://www.npmjs.com/package/qa-shadow-report#sheets-setup-guide';

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

const promptUser = (message, options, callback) => {
  rl.question(chalk.blue(message), (answer) => {
    answer = answer.trim().toLowerCase();
    if (options.includes(answer)) {
      callback(answer);
    } else {
      confirmExit();
    }
  });
};

const confirmExit = () => {
  rl.question(
    chalk.yellow('Would you like to exit setup? [y/n]: '),
    (answer) => {
      if (answer === 'n') {
        startSetup();
      } else {
        console.info(
          chalk.green('Exiting setup.'),
          chalk.yellow(
            ` Check the setup guide information on dependencies ${setupLink}`
          )
        );
        updateIsConfiguredFile(true);
        rl.close();
        process.exit(0);
      }
    }
  );
};

/**
 * Creates the configuration file with default values.
 * @param {string} configPath - Path to the configuration file.
 * @param {Object} config - Configuration object.
 */

const createConfigFile = (framework = 'cy') => {
  const testData = framework === 'pw'
    ? './test-results/output.json'
    : './cypress/results/output.json';
  // Maestro reads a JUnit report plus step logs instead of testData
  const resultsConfig = framework === 'ms'
    ? `// Maestro JUnit report and step-log folder (from --output and --test-output-dir)
      maestroReport: './maestro-results/report.xml',
      maestroOutputDir: './maestro-results',`
    : `// Results JSON. Cypress: ./cypress/results/output.json  Playwright: ./test-results/output.json
      testData: '${testData}',`;
  console.info(
    chalk.blue('Checking if config file exists at path:'),
    chalk.green(` '${configFilePath}'`)
  );
  if (fs.existsSync(configFilePath)) {
    console.info(
      chalk.yellow('Config file'),
      chalk.green(` '${configFileName}'`),
      chalk.yellow(' already exists.')
    );
    return;
  } else {
    const defaultConfigContent = `
    // Sample Configuration File: Adjust values below to match your project's setup
    
    // TypeScript type definition (will be ignored in JavaScript)
    /** @type {{
      teamNames: string[];
      testTypes: string[];
      testCategories: string[];
      googleSpreadsheetUrl: string;
      googleKeyFilePath: string;
      testData?: string;
      maestroReport?: string;
      maestroOutputDir?: string;
      csvDownloadsPath: string;
      weeklySummaryStartDay: string;
    }} */
    
    const config = {
      // Uncomment the teams you use, or add your own in a describe or it title:
      //  describe('[oregano] Unit test our math functions', () => {
      //    context('math', () => {
      //      it('can add numbers [C2452][smoke]', () => {
      teamNames: [
        'team',
        // 'oregano',
        // 'wilkins',
        // 'canonicus',
      ],
      // Uncomment the types you use, or match them to your folder names:
      // [framework]/ui/1-getting-started/todo.cy.js
      testTypes: [
        'api',
        'ui',
        // 'unit',
        // 'integration',
        // 'endToEnd',
        // 'performance',
        // 'security',
        // 'database',
        // 'accessibility',
        // 'mobile',
      ],
      // Uncomment the categories you use, or add them in a describe or it title:
      //  it('can add numbers [C2452][smoke]', () => {
      testCategories: [
        'smoke',
        'regression',
        // 'sanity',
        // 'exploratory',
        // 'functional',
        // 'load',
        // 'stress',
        // 'usability',
        // 'compatibility',
        // 'alpha',
        // 'beta',
      ],
      // Leave blank for CSV-only reports. Required for Google Sheets.
      googleSpreadsheetUrl: '',
      googleKeyFilePath: './googleCredentials.json',
      ${resultsConfig}

      // Directory for saving CSV downloads (optional). Uncomment and replace with your preferred path or use an environment variable.
      csvDownloadsPath: './downloads',

      // Weekly summary settings (optional). To activate, set a weekly summary start day, summary will include the start day and the following 6 days (7 days total).
      weeklySummaryStartDay: 'Monday',
    };

    // Universal export that works with both CommonJS and ES Modules
    module.exports = config;
    `;
    fs.writeFileSync(configFilePath, defaultConfigContent, {
      encoding: 'utf-8',
    });
    console.info(
      chalk.blue('Config file created at: '),
      chalk.green(`${projectRootPath}/${configFileName}`)
    );
    console.info(
      chalk.yellow('Please update the '),
      chalk.green(framework === 'ms' ? 'maestroReport ' : 'testData '),
      chalk.yellow('sourcepath in '),
      chalk.green(`${configFileName} `),
      chalk.yellow('to match your project\'s setup.')
    );
  }
};

const installPackages = (manager) => {
  try {
    if (manager === 'npm') {
      console.info(
        chalk.green(`Installing packages with npm: ${packages.join(', ')}`)
      );
      execSync(`npm install --save-dev ${packages.join(' ')}`, {
        stdio: 'inherit',
      });
    } else if (manager === 'yarn') {
      console.info(
        chalk.green(`Installing packages with yarn: ${packages.join(', ')}`)
      );
      execSync(`yarn add --dev ${packages.join(' ')}`, { stdio: 'inherit' });
    }
    console.info(chalk.green('Packages installed successfully.'));
  } catch (error) {
    console.error(chalk.red('Failed to install packages:'), error);
  }
};

const handlePostInstallTasks = (framework) => {
  promptUser(
    `A config file is required for qa-shadow-report would you like us to create one now at path ${chalk.green(
      configFilePath
    )}? ${chalk.green('[y/n]')}: `,
    ['y', 'n'],
    (create) => {
      if (create === 'y') {
        createConfigFile(framework);
        proceedWithFrameworkSpecificInstructions(framework);
      } else {
        console.info(
          chalk.green('Skipping config file creation.'),
          chalk.yellow(
            ` Check the setup guide information on dependencies ${setupLink}`
          )
        );
        proceedWithFrameworkSpecificInstructions(framework);
      }
    }
  );
};

const proceedWithFrameworkSpecificInstructions = (framework) => {
  if (framework === 'pw') {
    console.info(
      chalk.yellow('Please ensure'),
      chalk.green('\'playwright.config.js\''),
      chalk.yellow(' is updated to use the JSON reporter,'),
      chalk.green(
        ' reporter: [[\'json\', { outputFile: \'test-results/output.json\' }]]'
      )
    );
    finalizeSetup();
  } else if (framework === 'ms') {
    console.info(
      chalk.yellow('Run Maestro with a JUnit report and step logs, then run qa-shadow-report:'),
      chalk.green(
        '\n  maestro test maestro/ --format junit --output maestro-results/report.xml --test-output-dir maestro-results/' +
        '\n  npx qa-shadow-report maestro'
      )
    );
    console.info(
      chalk.yellow('Give a step a row by labeling it with a case ID, e.g.'),
      chalk.green('- tapOn:\n    id: "pay"\n    label: "[C1043] pay with saved card"')
    );
    finalizeSetup();
  } else if (framework === 'cy') {
    promptUser(
      `Would you like to install ${chalk.green(
        packages.join(', ')
      )} for Cypress test reporting with Yarn or NPM, or skip this step (skip)? ${chalk.green(
        '[yarn/npm/skip]'
      )}: `,
      ['yarn', 'npm', 'skip'],
      (installer) => {
        if (['yarn', 'npm'].includes(installer)) {
          installPackages(installer);
        } else {
          console.info(
            chalk.green('Skipping dependency installation.'),
            chalk.yellow(
              ` Check the setup guide information on dependencies ${setupLink}`
            )
          );
        }
        finalizeSetup();
      }
    );
  }
};

const updateIsConfiguredFile = (isConfigured) => {
  try {
    // Rewrites the first matching return in configuredStatus.js. That file
    // keeps a dedicated flag helper so this string replace stays safe.
    const content = fs.readFileSync(isConfiguredFilePath, 'utf8');
    const searchValue = isConfigured ? 'return false;' : 'return true;';
    const replaceValue = isConfigured ? 'return true;' : 'return false;';
    const updatedContent = content.replace(searchValue, replaceValue);
    fs.writeFileSync(isConfiguredFilePath, updatedContent, 'utf8');
  } catch (err) {
    console.error(
      chalk.red('Failed to update the configuredStatus file:', err)
    );
  }
};

const finalizeSetup = () => {
  console.info(chalk.green('qa-shadow-report setup complete!'));
  updateIsConfiguredFile(true);
  rl.close();
};

const confirmReconfigure = () => {
  if (isConfigured) {
    promptUser(
      `You already ran configuration, would you like to continue with configuration? ${chalk.green(
        '[y/n]'
      )}: `,
      ['y', 'n'],
      (answer) => {
        if (answer === 'y') {
          updateIsConfiguredFile(false);
          startSetup();
        } else {
          confirmExit();
        }
      }
    );
  } else {
    startSetup();
  }
};

const startSetup = () => {
  promptUser(
    `Are you using Playwright (pw), Cypress (cy) or Maestro (ms)? ${chalk.green(
      '[pw/cy/ms]'
    )}: `,
    ['pw', 'cy', 'ms'],
    (framework) => {
      if (['pw', 'cy', 'ms'].includes(framework)) {
        handlePostInstallTasks(framework);
      } else {
        confirmExit();
      }
    }
  );
};

const { filename: thisFile } = getModulePaths(import.meta.url);
const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : '';
let invokedDirectly = false;
try {
  invokedDirectly = invokedPath && fs.realpathSync(invokedPath) === fs.realpathSync(thisFile);
} catch {
  invokedDirectly = invokedPath === thisFile;
}

// Only the setup command should prompt. Importing this file for tests must not.
if (invokedDirectly) {
  try {
    confirmReconfigure();
  } catch (error) {
    console.error(
      chalk.red(
        `An error occurred during the post-installation script. Check the setup guide information on dependencies ${setupLink}`
      ),
      error
    );
    process.exit(1);
  }
}

// Export functions for testing
export {
  findProjectRoot,
  createConfigFile,
  installPackages,
  handlePostInstallTasks,
  proceedWithFrameworkSpecificInstructions,
  startSetup,
};

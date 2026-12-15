/**
 * Usage:
 * cd scripts
 * npm run release
 *
 * or for nightly build, to just update patch version without changelog:
 * NIGHTLY=true npm run release
 */

import fs from 'fs';
import { execSync } from 'child_process';
import path from 'path';
import semver from 'semver';
import prompts from 'prompts';
import color from 'cli-color';

/**
 * COLORS
 */
const logHeadline = (str) => console.log(color.bold.cyan(str));
const logWarning = (str) => console.log(color.yellow.bold(str));
const logError = (str) => console.log(color.redBright.bold(str));
const logStep = (s1, s2, s3) => {
  if (s3) {
    console.log(color.cyan(s1), color.cyan(s2), color.cyan(s3));
  } else if (s2) {
    console.log(color.cyan(s1), color.cyan(s2));
  } else if (s1) {
    console.log(color.cyan(s1));
  }
};

/**
 * PATHS
 */
const base = path.resolve(__dirname, '..', '..', '..');
const pkgJsonPaths = {
  core: path.resolve(base, 'core', 'public', 'package.json'),
  core_public_root: path.resolve(base, 'core', 'public_root', 'package.json'),
  client: path.resolve(base, 'client', 'public', 'package.json'),
  client_public_root: path.resolve(base, 'client', 'public_root', 'package.json'),
  authOAuth2: path.resolve(base, 'plugins', 'auth', 'public', 'auth-oauth2', 'package.json'),
  authOIDC: path.resolve(base, 'plugins', 'auth', 'public', 'auth-oidc', 'package.json'),
  testing_utilities: path.resolve(base, 'client-frameworks-support', 'testing-utilities', 'dist', 'package.json'),
  testing_utilities_src: path.resolve(base, 'client-frameworks-support', 'testing-utilities', 'package.json')
};
const installPaths = {
  core: path.resolve(base, 'core'),
  client: path.resolve(base, 'client'),
  plugins: path.resolve(base, 'plugins'),
  testing_utilities: path.resolve(base, 'client-frameworks-support', 'testing-utilities')
};

if (process.env.NIGHTLY === 'true' && !process.env.NIGHTLY_VERSION) {
  pkgJsonPaths.container = path.resolve(base, 'container', 'public', 'package.json');
  installPaths.container = path.resolve(base, 'container');

  pkgJsonPaths.headless = path.resolve(base, 'core-modular', 'public', 'package.json');
  installPaths.headless = path.resolve(base, 'core-modular');

  pkgJsonPaths.client_support_angular = path.resolve(
    base,
    'client-frameworks-support',
    'client-support-angular',
    'dist',
    'client-support-angular',
    'package.json'
  );
  installPaths.client_support_angular = path.resolve(base, 'client-frameworks-support', 'client-support-angular');

  pkgJsonPaths.client_support_ui5 = path.resolve(
    base,
    'client-frameworks-support',
    'client-support-ui5',
    'dist',
    'package.json'
  );
  installPaths.client_support_ui5 = path.resolve(base, 'client-frameworks-support', 'client-support-ui5');

  pkgJsonPaths.authOIDC_pkce = path.resolve(base, 'plugins', 'auth', 'public', 'auth-oidc-pkce', 'package.json');
}

/**
 * FNS
 */
const GITHUB_REPO = 'luigi-project/luigi';

/**
 * PRs with one of these labels belong to other packages with their own release
 * and are not part of the core changelog.
 */
const EXCLUDED_LABELS = ['headless-core', 'container', 'client-support-ui5', 'client-support-lib-angular'];

/**
 * Runs the GitHub CLI and returns the parsed JSON output.
 * Requires `gh` to be installed and authenticated (`gh auth login`, or GH_TOKEN in CI).
 */
function ghJson(args) {
  try {
    const out = execSync(`gh ${args}`, {
      encoding: 'utf8',
      maxBuffer: 50 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe']
    });
    return JSON.parse(out);
  } catch (error) {
    throw new Error(
      `GitHub CLI call failed (is gh installed and authenticated?): gh ${args}\n${error.stderr || error.message}`
    );
  }
}

/**
 * Latest releases, newest first.
 * @returns {Array<{tagName: string, publishedAt: string}>}
 */
function getReleases() {
  return ghJson(`release list --repo ${GITHUB_REPO} --limit 10 --json tagName,publishedAt`);
}

/**
 * Pull requests merged into the repository, newest first.
 * @returns {Array<Object>} PRs with number, title, url, author, labels, mergedAt
 */
function getMergedPullRequests() {
  return ghJson(
    `pr list --repo ${GITHUB_REPO} --state merged --limit 500 --json number,title,url,author,labels,mergedAt`
  );
}

function getVersion(pkg) {
  return require(pkgJsonPaths[pkg]).version;
}

function getNextVersion() {
  return semver.inc(getVersion('core'), 'patch');
}

/**
 * Get the current Date and return it in a yyy-mm-dd format for the header of a release in the changelog
 * @returns string with current date
 */
function getCurrentDate() {
  const currentDate = new Date();
  const year = currentDate.getFullYear();
  let month = (currentDate.getMonth() + 1).toString();
  let day = currentDate.getDate().toString();

  if (month.length < 2) {
    month = '0' + month;
  }
  if (day.length < 2) {
    day = '0' + day;
  }

  return `${year}-${month}-${day}`;
}

/**
 * getVersionSuffix generates version suffix to make it unique
 * @returns {string} Unique version suffix
 */
function getVersionSuffix() {
  const padLeft = (str, inp) => {
    return str.substring(0, str.length - inp.toString().length) + inp.toString();
  };
  const currentDatetime = new Date();
  const formattedDate = `${currentDatetime.getFullYear()}${padLeft(
    '00',
    currentDatetime.getMonth() + 1
  )}${currentDatetime.getDate()}${padLeft('00', currentDatetime.getHours())}${padLeft(
    '00',
    currentDatetime.getMinutes()
  )}`;

  return '-dev.' + formattedDate;
}

function writeVersion(packagePath, version) {
  const pkgjson = require(packagePath);
  pkgjson.version = version;
  fs.writeFileSync(packagePath, JSON.stringify(pkgjson, null, 2));
}

/**
 * addToChangelog appends the changelog and lastline if it does not exist yet
 * @param {string} versionText the v1.0.0 version string to check if it exists already
 * @param {string} changelog multiline changelog markdown
 * @param {string} lastline version comparison github link
 */
function addToChangelog(versionText, changelog, lastline) {
  const changelogFile = path.resolve(base, 'CHANGELOG.md');
  const searchText = '<!--Generate the changelog using release cli. -->';
  let md = fs.readFileSync(changelogFile).toString();
  if (md.indexOf(versionText) !== -1) {
    logWarning('WARNING: Version already exist in the changelog, not appending.');
    return;
  }
  // remove committers from changelog
  changelog = changelog.slice(0, changelog.indexOf('#### Committers'));
  // add changelog text
  md = md.replace(searchText, `${searchText}\n\n${changelog}`);
  // add github compare link
  md = md += `\n${lastline}`;
  fs.writeFileSync(changelogFile, md);
  logHeadline('Appended changelog');
}

/**
 * Formats a list of pull requests into a Markdown-compatible string.
 * Each pull request is converted into a string containing the PR number,
 * title, and user information, all formatted as a Markdown list item.
 *
 * @param {Array} pullRequests - An array of pull request objects.
 * @returns {string} A formatted string with each pull request as a Markdown list item.
 */
function formatPullRequests(pullRequests) {
  return pullRequests
    .map(
      (pr) => `* [#${pr.number}](${pr.url}) ${pr.title} ([@${pr.author.login}](https://github.com/${pr.author.login}))`
    )
    .join('\n');
}

/**
 * Categorizes a list of pull requests based on their labels and whether they have been merged since the last release.
 * Pull requests with a label from EXCLUDED_LABELS are skipped.
 *
 * @param {Array<Object>} pullRequests - An array of pull request objects to be categorized based on the label.
 * @param {Object} lastRelease - An object representing the last release.
 *
 * @returns {Object} An object containing four arrays that categorize the pull requests:
 *   - `breakingPulls`: An array of pull requests labeled as "breaking" changes.
 *   - `enhancementPulls`: An array of pull requests labeled as "enhancement".
 *   - `bugPulls`: An array of pull requests labeled as "bug".
 *   - `internalPulls`: An array of pull requests labeled as "internal".
 *   - `noLabelPulls`: An array of pull requests without any of the specific labels listed above.
 */
function categorizePullRequests(pullRequests, lastRelease) {
  const categorizedPulls = {
    breakingPulls: [],
    bugPulls: [],
    enhancementPulls: [],
    internalPulls: [],
    noLabelPulls: []
  };

  pullRequests.forEach((pr) => {
    const labels = pr.labels.map((label) => label.name);

    if (labels.some((label) => EXCLUDED_LABELS.includes(label))) {
      return;
    }

    if (pr.mergedAt > lastRelease.publishedAt) {
      if (labels.includes('breaking')) {
        categorizedPulls.breakingPulls.push(pr);
      } else if (labels.includes('bug')) {
        categorizedPulls.bugPulls.push(pr);
      } else if (labels.includes('enhancement')) {
        categorizedPulls.enhancementPulls.push(pr);
      } else if (labels.includes('internal')) {
        categorizedPulls.internalPulls.push(pr);
      } else {
        categorizedPulls.noLabelPulls.push(pr);
      }
    }
  });

  return categorizedPulls;
}

/**
 * PROMPT
 */

(async () => {
  logHeadline('Preparing new release.');

  // releases are only needed for the changelog, which nightly builds skip (no gh/GH_TOKEN needed in CI)
  const allReleases = process.env.NIGHTLY === 'true' ? [] : getReleases();
  const lastRelease = allReleases[0];
  const releases = allReleases.map((r) => r.tagName).filter((_, i) => i <= 8);
  const nextVersion = getNextVersion();

  // NIGHTLY BUILD
  if (process.env.NIGHTLY === 'true') {
    if (process.env.NIGHTLY_VERSION && process.env.NIGHTLY_VERSION.indexOf('-rc') > 0) {
      logHeadline('\nFound custom version in env: ' + process.env.NIGHTLY_VERSION);
      prompts.inject([process.env.NIGHTLY_VERSION, false]);
    } else {
      const versionSuffix = getVersionSuffix();
      prompts.inject([nextVersion + versionSuffix, false]);
    }
  }

  const questions = [
    {
      type: 'text',
      name: 'version',
      message: 'Version you want to release (current: ' + getVersion('core') + ')?',
      validate: (str) => (semver.valid(str) ? true : 'Invalid version (no valid semver)'),
      initial: nextVersion
    },
    {
      type: 'confirm',
      name: 'changelog',
      message: 'Generate the changelog?',
      initial: true
    },
    {
      type: (prev) => (prev == true ? 'select' : null),
      name: 'prevVersion',
      message: 'Previous version to generate from?',
      choices: releases
    }
  ];

  const input = await prompts(questions);

  /**
   * PACKAGE VERSIONS
   */
  for (const name of Object.keys(pkgJsonPaths)) {
    let inputVersion = input.version;

    // handle custom pkg version for nightly release
    if (
      process.env.NIGHTLY === 'true' &&
      ['container', 'client_support_angular', 'headless', 'client_support_ui5', 'authOIDC_pkce'].includes(name)
    ) {
      const currentVersion = getVersion(name);
      const pkgNightlyVersion = semver.inc(currentVersion, 'patch') ?? currentVersion;
      const versionSuffix = getVersionSuffix();

      inputVersion = pkgNightlyVersion + versionSuffix;
      logHeadline('\n' + name + ' updated to v' + inputVersion + ':');
    }

    writeVersion(pkgJsonPaths[name], inputVersion);
  }
  logHeadline('\nPackages updated to v' + input.version + ':');
  logStep(Object.keys(pkgJsonPaths).join(', '));

  /**
   * CHANGELOG
   */
  if (input.changelog) {
    const prevVersion = releases[input.prevVersion];
    const versionText = '## [v' + input.version + ']';
    const pullRequests = getMergedPullRequests();
    const { breakingPulls, enhancementPulls, bugPulls, internalPulls } = categorizePullRequests(
      pullRequests,
      lastRelease
    );
    const breakingChanges = formatPullRequests(breakingPulls);
    const enhancementChanges = formatPullRequests(enhancementPulls);
    const bugChanges = formatPullRequests(bugPulls);
    const internalChanges = formatPullRequests(internalPulls);
    const lastline = `[v${input.version}]: https://github.com/luigi-project/luigi/compare/${prevVersion}...v${input.version}`;
    let changelog = `\n\n## [v${input.version}] (${getCurrentDate()})\n\n${
      breakingChanges ? `#### ":boom: Breaking Change"\n${breakingChanges}\n\n` : ''
    }${enhancementChanges ? `#### :rocket: Added\n\n${enhancementChanges}\n\n` : ''}${
      bugChanges ? `#### :bug: Fixed\n\n${bugChanges}\n\n` : ''
    }${internalChanges ? `#### :house: Internal\n\n${internalChanges}\n\n` : ''}`;

    changelog = changelog.replace('## Unreleased', versionText);

    logHeadline('\nPrepared Changelog:');
    console.log(changelog);

    logHeadline('\nChangelog last line:\n');
    console.log(lastline);
    logStep('\n');

    const changelogQuestions = [
      {
        type: 'confirm',
        name: 'prepend',
        message: 'Prepend it to the changelog.md?',
        initial: true
      }
    ];
    const changeloginput = await prompts(changelogQuestions);
    if (changeloginput.prepend) {
      addToChangelog(versionText, changelog, lastline);
    }
  } // end if changelog

  /**
   * UPDATE PACKAGE-LOCKS
   * Skip when running in ci for nightly.
   */
  if (process.env.NIGHTLY !== 'true') {
    logHeadline('\nInstalling packages to update package-lock.json');
    for (const key in installPaths) {
      logStep(`Installing ${key}`);
      require('child_process').execSync(`cd ${installPaths[key]} && npm install`, { stdio: [0, 1, 2] });
    }
    logHeadline('Package-lock.json files updated.\n');
  }

  logHeadline('\nRelease prepared!');

  if (process.env.NIGHTLY === 'true') {
    console.log(color.bold(`\nNow execute: npm run release:nightly`));
  } else {
    console.log(
      color.bold(`\nThen continue with the following steps:
    1. Run: ./tools/release-cli/replaceInAllFiles.sh "NEXTRELEASE" "${input.version}"
    2. Check and modify CHANGELOG.md entries
    3. Add and commit changed files
    4. Follow the rest of our internal release documentation
    `)
    );
  }
})();

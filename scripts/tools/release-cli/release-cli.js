/**
 * Usage:
 * cd scripts
 * npm run release
 *
 * or for nightly build, to just update the patch version:
 * NIGHTLY=true npm run release
 */

import fs from 'fs';
import path from 'path';
import semver from 'semver';
import prompts from 'prompts';
import color from 'cli-color';

/**
 * COLORS
 */
const logHeadline = (str) => console.log(color.bold.cyan(str));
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
function getVersion(pkg) {
  return require(pkgJsonPaths[pkg]).version;
}

function getNextVersion() {
  return semver.inc(getVersion('core'), 'patch');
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
 * PROMPT
 */

(async () => {
  logHeadline('Preparing new release.');

  const nextVersion = getNextVersion();

  // NIGHTLY BUILD
  if (process.env.NIGHTLY === 'true') {
    if (process.env.NIGHTLY_VERSION && process.env.NIGHTLY_VERSION.indexOf('-rc') > 0) {
      logHeadline('\nFound custom version in env: ' + process.env.NIGHTLY_VERSION);
      prompts.inject([process.env.NIGHTLY_VERSION]);
    } else {
      const versionSuffix = getVersionSuffix();
      prompts.inject([nextVersion + versionSuffix]);
    }
  }

  const questions = [
    {
      type: 'text',
      name: 'version',
      message: 'Version you want to release (current: ' + getVersion('core') + ')?',
      validate: (str) => (semver.valid(str) ? true : 'Invalid version (no valid semver)'),
      initial: nextVersion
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
    2. Generate the changelog (generate-changelog.sh)
    3. Add and commit changed files
    4. Follow the rest of our internal release documentation
    `)
    );
  }
})();

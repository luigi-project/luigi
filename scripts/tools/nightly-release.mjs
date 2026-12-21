/**
 * Nightly release: bump all packages in the release list to dev versions and
 * stage them on npm with the `next` dist-tag, pending approval.
 *
 * Usage:
 *   cd scripts
 *   node tools/nightly-release.mjs            # bump + stage
 *   node tools/nightly-release.mjs --dry-run  # update manifests and print staging commands without running them
 *
 * Requires all package builds to be completed before running. Do not rebuild
 * between version bumping and staging.
 *
 * Stages all packages unconditionally; no changelog, no prompts, no git-diff gating.
 * Dry runs also update the publish manifests, but do not stage any packages.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
import semver from 'semver';
import color from 'cli-color';

const dryRun = process.argv.slice(2).includes('--dry-run');

const logHeadline = (str) => console.log(color.bold.cyan(str));
const logStep = (str) => console.log(color.cyan(str));

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const base = path.resolve(__dirname, '..', '..');

/**
 * Packages published in a nightly run.
 * `versioning: 'common'` packages all share the next core patch version;
 * `versioning: 'own'` packages bump their own patch version independently.
 * `dir` is the publish folder (relative to repo root), whose package.json also
 * holds the version that gets bumped.
 */
const packages = [
  { key: 'core', versioning: 'common', dir: ['core', 'public'] },
  { key: 'client', versioning: 'common', dir: ['client', 'public'] },
  { key: 'oauth2', versioning: 'common', dir: ['plugins', 'auth', 'public', 'auth-oauth2'] },
  { key: 'oidc', versioning: 'common', dir: ['plugins', 'auth', 'public', 'auth-oidc'] },
  { key: 'testing_utilities', versioning: 'common', dir: ['client-frameworks-support', 'testing-utilities', 'dist'] },
  { key: 'container', versioning: 'own', dir: ['container', 'public'] },
  { key: 'headless', versioning: 'own', dir: ['core-modular', 'public'] },
  {
    key: 'client_support_angular',
    versioning: 'own',
    dir: ['client-frameworks-support', 'client-support-angular', 'dist', 'client-support-angular']
  },
  { key: 'client_support_ui5', versioning: 'own', dir: ['client-frameworks-support', 'client-support-ui5', 'dist'] },
  { key: 'oidc_pkce', versioning: 'own', dir: ['plugins', 'auth', 'public', 'auth-oidc-pkce'] }
];

/**
 * getVersionSuffix generates a timestamped dev suffix, e.g. -dev.202612171830
 * @returns {string} version suffix with minute-level precision
 */
function getVersionSuffix() {
  const pad = (n) => n.toString().padStart(2, '0');
  const d = new Date();
  const stamp = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}${pad(d.getHours())}${pad(
    d.getMinutes()
  )}`;
  return '-dev.' + stamp;
}

function dirPath(pkg) {
  return `${base}/${pkg.dir.join('/')}`;
}

function manifestPath(pkg) {
  return `${dirPath(pkg)}/package.json`;
}

function readManifest(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function writeVersion(file, version) {
  const json = readManifest(file);
  json.version = version;
  fs.writeFileSync(file, JSON.stringify(json, null, 2));
}

function execTrim(cmd) {
  return execSync(cmd).toString().trim();
}

logHeadline('Running nightly release.' + (dryRun ? ' (dry run)' : ''));

const suffix = getVersionSuffix();
const coreVersion = readManifest(manifestPath(packages.find((p) => p.key === 'core'))).version;
const commonVersion = semver.inc(coreVersion, 'patch') + suffix;

/**
 * VERSION BUMP
 */
logHeadline('\nBumping versions:\n');
for (const pkg of packages) {
  const file = manifestPath(pkg);
  let version = commonVersion;
  if (pkg.versioning === 'own') {
    const current = readManifest(file).version;
    version = (semver.inc(current, 'patch') ?? current) + suffix;
  }
  writeVersion(file, version);
  logStep(`${pkg.key} -> ${version}`);
}

/**
 * PUBLISH
 */
logHeadline('\nStaging packages with dist-tag next:\n');
for (const pkg of packages) {
  const dir = dirPath(pkg);
  const manifest = readManifest(dir + '/package.json');
  const cmd = `npm stage publish "${dir}" --access public --tag next`;
  logStep(`Staging ${manifest.name}@${manifest.version}`);
  if (dryRun) {
    logStep(`[dry-run] would run: ${cmd}`);
    continue;
  }
  logStep(execTrim(cmd));
  logStep(`Staged ${manifest.name}@${manifest.version} with dist-tag next, pending approval`);
}

logHeadline(
  dryRun
    ? '\nDry run complete: publish manifests updated; no packages staged.'
    : '\nNightly release staged, pending approval.'
);

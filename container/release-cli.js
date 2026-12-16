const fs = require('fs');
const readline = require('readline');
const packageJson = require('./public/package.json');
const color = require('cli-color');

function compareVersions(a, b) {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const na = pa[i] || 0;
    const nb = pb[i] || 0;
    if (na > nb) return 1;
    if (na < nb) return -1;
  }
  return 0;
}

const logWarning = (str) => console.log(color.yellow.bold(str));
const logSuccess = (str) => console.log(color.green.bold(str));

/**
 * Update package.json with new version
 * @param {*} version for the release
 */
function updateVersionInPgkJson(version) {
  packageJson.version = version;
  fs.writeFileSync('./public/package.json', JSON.stringify(packageJson, null, 4));
  logSuccess('Updated container/public/package.json');
}

/**
 * Ask for the new version and update package.json
 */
function prepareRelease() {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  const question = color.bold.cyan(`Version you want to release (current version ${packageJson.version})? `);
  rl.question(question, (version) => {
    if (compareVersions(packageJson.version, version) >= 0) {
      logWarning('Version already exists. Please check.');
      rl.close();
      return;
    } else if (version.startsWith('v')) {
      logWarning('Please type only a number, e.g. 1.3.0');
      rl.close();
      return;
    }

    updateVersionInPgkJson(version);

    console.log(
      color.bold(`\nThen continue with the following steps:
              1. Run: npm run replace-version-in-docu
              2. Generate the changelog (generate-changelog.sh)
              3. Add and commit changed files
              4. Follow the rest of our internal release documentation
              `)
    );
    rl.close();
  });
}

prepareRelease();
